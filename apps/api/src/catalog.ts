// Katalog i cene (docs/ADMIN_KATALOG.md §8): the workshop's catalogue items and suppliers, with price history.
// Every query goes through the membership check of the item's workshop (another workshop gets 404, as with projects).
// Members edit; only the owner deletes (archive is the everyday "remove"). A save may carry `base` (the updatedAt it started
// from): someone saved since → 409 with the current item, the client merges and sends again.
// shortcut: no "used in N projects" check on delete yet — the client asks "Arhiviraj umesto brisanja?"; add with the roles in projects.
import { Router } from 'express';
import mongoose from 'mongoose';
import { auth } from './auth';
import { HttpError, str } from './http';
import { CATEGORIES, CatalogItemModel, PriceChangeModel, SupplierModel, UNITS, type UserDoc } from './models';
import { memberOf, oid, ownerOf } from './workshops';

type Body = Record<string, unknown> | undefined;
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- one loop over two schemas; fields are checked by itemFields / supplierFields
type Doc = Record<string, any>;
const has = (b: Body, k: string) => b?.[k] !== undefined;
const text = (b: Body, k: string, max = 200) => {
  const v = b?.[k];
  if (v === null || v === '') return undefined;
  if (typeof v !== 'string' || v.length > max) throw new HttpError(400, `invalid_${k}`);
  return v.trim();
};
const int = (b: Body, k: string) => {
  const v = b?.[k];
  if (v === null || v === '') return undefined;
  if (!Number.isInteger(v) || (v as number) < 0) throw new HttpError(400, `invalid_${k}`);
  return v as number;
};
const oneOf = <T extends string>(b: Body, k: string, list: readonly T[]) => {
  if (!list.includes(b?.[k] as T)) throw new HttpError(400, `invalid_${k}`);
  return b![k] as T;
};
const bool = (b: Body, k: string) => {
  if (typeof b?.[k] !== 'boolean') throw new HttpError(400, `invalid_${k}`);
  return b[k] as boolean;
};
const date = (v: unknown) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);
const plain = (v: unknown) => !!v && typeof v === 'object' && !Array.isArray(v);

/** Fields a client may write to a catalogue item; on create the required ones must be there. */
function itemFields(b: Body, create: boolean) {
  const out: Record<string, unknown> = {};
  if (create || has(b, 'name')) out.name = str(b, 'name');
  if (create || has(b, 'category')) out.category = oneOf(b, 'category', CATEGORIES);
  if (create || has(b, 'unit')) out.unit = oneOf(b, 'unit', UNITS);
  if (create || has(b, 'price')) { const p = int(b, 'price'); if (p === undefined) throw new HttpError(400, 'invalid_price'); out.price = p; }
  for (const k of ['sub', 'code', 'maker', 'role']) if (has(b, k)) out[k] = text(b, k);
  if (has(b, 'attrs')) {
    const a = b!.attrs;
    if (!plain(a) || Object.keys(a as object).length > 100 || !Object.values(a as object).every(v => ['string', 'number', 'boolean'].includes(typeof v) && String(v).length <= 500))
      throw new HttpError(400, 'invalid_attrs');
    out.attrs = a;
  }
  if (has(b, 'look')) { if (b!.look !== null && !plain(b!.look)) throw new HttpError(400, 'invalid_look'); out.look = b!.look ?? undefined; }
  if (has(b, 'supplierPrices')) {
    const l = b!.supplierPrices;
    if (!Array.isArray(l) || l.length > 50 || !l.every(s => plain(s) && mongoose.isValidObjectId(s.supplierId) && Number.isInteger(s.price) && s.price >= 0
      && (s.code === undefined || (typeof s.code === 'string' && s.code.length <= 200)) && (s.validFrom === undefined || date(s.validFrom))))
      throw new HttpError(400, 'invalid_supplierPrices');
    out.supplierPrices = l.map(s => ({ supplierId: s.supplierId, code: s.code, price: s.price, validFrom: s.validFrom }));
  }
  for (const k of ['isDefault', 'archived']) if (has(b, k)) out[k] = bool(b, k);
  return out;
}

function supplierFields(b: Body, create: boolean) {
  const out: Record<string, unknown> = {};
  if (create || has(b, 'name')) out.name = str(b, 'name');
  for (const k of ['address', 'place', 'contact', 'phone']) if (has(b, k)) out[k] = text(b, k);
  if (has(b, 'pib')) { const p = text(b, 'pib'); if (p !== undefined && !/^\d{9}$/.test(p)) throw new HttpError(400, 'invalid_pib'); out.pib = p; }
  if (has(b, 'email')) { const e = text(b, 'email')?.toLowerCase(); if (e !== undefined && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e)) throw new HttpError(400, 'invalid_email'); out.email = e; }
  for (const k of ['leadDays', 'delivery', 'freeFrom']) if (has(b, k)) out[k] = int(b, k);
  if (has(b, 'categories')) {
    const c = b!.categories;
    if (!Array.isArray(c) || !c.every(x => CATEGORIES.includes(x))) throw new HttpError(400, 'invalid_categories');
    out.categories = [...new Set(c)];
  }
  if (has(b, 'archived')) out.archived = bool(b, 'archived');
  return out;
}

const itemOut = (d: Record<string, unknown>) => {
  const { _id, organizationId: _o, __v: _v, ...rest } = d;
  return { id: String(_id), ...rest };
};
const base = (b: Body) => typeof b?.base === 'string' ? new Date(b.base) : null;

export function catalogRouter() {
  const r = Router();
  r.use(['/catalog', '/suppliers', '/organizations/:org/catalog', '/organizations/:org/suppliers'], auth);

  // Both collections share list / create / read / update / delete; items add price history and the one default per role.
  for (const [name, Model, fields] of [['catalog', CatalogItemModel, itemFields], ['suppliers', SupplierModel, supplierFields]] as const) {
    const M = Model as unknown as mongoose.Model<Doc>;
    const find = async (user: UserDoc, id: unknown) => {
      const d = await M.findById(oid(id)).lean();
      if (!d) throw new HttpError(404, 'not_found');
      await memberOf(user, String(d.organizationId));
      return d as Doc;
    };
    /** One default per role: setting it on this item clears it on the others of the workshop. */
    const oneDefault = async (d: Doc) => {
      if (name === 'catalog' && d.isDefault && d.role)
        await M.updateMany({ organizationId: d.organizationId, role: d.role, _id: { $ne: d._id }, isDefault: true }, { $set: { isDefault: false } });
    };

    r.get(`/organizations/:org/${name}`, async (req, res) => {
      const m = await memberOf(req.user!, req.params.org);
      const q: Record<string, unknown> = { organizationId: m.organizationId };
      if (req.query.archived !== '1') q.archived = false;
      if (typeof req.query.category === 'string') q.category = req.query.category;
      // shortcut: the whole list in one answer (a workshop has hundreds, not tens of thousands); page it when one gets there.
      res.send((await M.find(q).sort({ name: 1 }).lean()).map(itemOut));
    });

    r.post(`/organizations/:org/${name}`, async (req, res) => {
      const m = await memberOf(req.user!, req.params.org);
      const d: Doc = (await M.create({ ...fields(req.body, true), organizationId: m.organizationId })).toObject();
      await oneDefault(d);
      if (name === 'catalog') await PriceChangeModel.create({ organizationId: m.organizationId, itemId: d._id, new: d.price, by: req.user!._id, source: 'rucno' });
      res.status(201).send(itemOut(d));
    });

    r.get(`/${name}/:id`, async (req, res) => void res.send(itemOut(await find(req.user!, req.params.id))));

    r.put(`/${name}/:id`, async (req, res) => {
      const old = await find(req.user!, req.params.id), set = fields(req.body, false), b = base(req.body);
      const unset = Object.fromEntries(Object.entries(set).filter(([, v]) => v === undefined).map(([k]) => [k, 1]));
      for (const k of Object.keys(unset)) delete set[k];
      const d = await M.findOneAndUpdate({ _id: old._id, ...(b && { updatedAt: b }) }, { $set: set, ...(Object.keys(unset).length && { $unset: unset }) }, { returnDocument: 'after' }).lean();
      if (!d) return void res.status(409).send({ error: 'conflict', current: itemOut(await find(req.user!, req.params.id)) });
      await oneDefault(d);
      if (name === 'catalog' && set.price !== undefined && set.price !== old.price) {
        const source = ['uvoz', 'masovno'].includes(req.body?.source) ? req.body.source : 'rucno';
        await PriceChangeModel.create({ organizationId: old.organizationId, itemId: old._id, old: old.price, new: set.price as number, by: req.user!._id, source });
      }
      res.send(itemOut(d));
    });

    r.delete(`/${name}/:id`, async (req, res) => {
      const d = await find(req.user!, req.params.id);
      await ownerOf(req.user!, String(d.organizationId));
      await M.deleteOne({ _id: d._id });
      if (name === 'catalog') await PriceChangeModel.deleteMany({ itemId: d._id });
      res.status(204).send();
    });
  }

  r.get('/catalog/:id/prices', async (req, res) => {
    const d = await CatalogItemModel.findById(oid(req.params.id)).lean();
    if (!d) throw new HttpError(404, 'not_found');
    await memberOf(req.user!, String(d.organizationId));
    res.send((await PriceChangeModel.find({ itemId: d._id }).sort({ createdAt: -1, _id: -1 }).limit(200).lean()).map(c => ({ old: c.old, new: c.new, at: (c as { createdAt?: Date }).createdAt, by: String(c.by), source: c.source })));
  });
  return r;
}
