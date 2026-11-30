// Katalog i cene (docs/ADMIN_KATALOG.md §8): the workshop's catalogue items and suppliers, with price history.
// Every query goes through the membership check of the item's workshop (another workshop gets 404, as with projects).
// Members edit; only the owner deletes (archive is the everyday "remove"). A save may carry `base` (the updatedAt it started
// from): someone saved since → 409 with the current item, the client merges and sends again.
// shortcut: no "used in N projects" check on delete yet — the client asks "Arhiviraj umesto brisanja?"; add with the roles in projects.
import { SECTIONS, type ImportSection } from 'engine';
import { Router } from 'express';
import mongoose from 'mongoose';
import { auth } from './auth';
import { HttpError, imageType, str } from './http';
import { CATEGORIES, CatalogItemModel, FileModel, PriceChangeModel, RequestModel, SupplierModel, UNITS, type UserDoc } from './models';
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
  if (has(b, 'price')) out.price = int(b, 'price');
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
  if (has(b, 'images')) {
    const l = b!.images;
    if (!Array.isArray(l) || l.length > 10 || !l.every(x => typeof x === 'string' && mongoose.isValidObjectId(x))) throw new HttpError(400, 'invalid_images');
    out.images = [...new Set(l)];
  }
  for (const k of ['isDefault', 'archived']) if (has(b, k)) out[k] = bool(b, k);
  return out;
}

/** Pictures named by an item (images) or a supplier (logo) must be this workshop's own files. */
async function ownFiles(org: mongoose.Types.ObjectId, f: Record<string, unknown>) {
  const ids = [...(Array.isArray(f.images) ? f.images : []), ...(f.logo ? [f.logo] : [])] as string[];
  if (ids.length && await FileModel.countDocuments({ _id: { $in: ids }, organizationId: org }) !== ids.length) throw new HttpError(400, 'invalid_images');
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
  if (has(b, 'logo')) {
    if (b!.logo !== null && (typeof b!.logo !== 'string' || !mongoose.isValidObjectId(b!.logo))) throw new HttpError(400, 'invalid_images');
    out.logo = b!.logo ?? undefined;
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
  r.use(['/catalog', '/suppliers', '/organizations/:org/catalog', '/organizations/:org/suppliers', '/organizations/:org/import'], auth);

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
      const f = fields(req.body, true);
      await ownFiles(m.organizationId, f);
      const d: Doc = (await M.create({ ...f, organizationId: m.organizationId })).toObject();
      await oneDefault(d);
      if (name === 'catalog' && d.price !== undefined) await PriceChangeModel.create({ organizationId: m.organizationId, itemId: d._id, new: d.price, by: req.user!._id, source: 'rucno' });
      res.status(201).send(itemOut(d));
    });

    r.get(`/${name}/:id`, async (req, res) => void res.send(itemOut(await find(req.user!, req.params.id))));

    r.put(`/${name}/:id`, async (req, res) => {
      const old = await find(req.user!, req.params.id), set = fields(req.body, false), b = base(req.body);
      await ownFiles(old.organizationId, set);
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

  // Pictures (§7): the browser sends the original (≤ 2000 px long side) and a 400 px WebP thumbnail, base64 in JSON.
  // shortcut: pixel sizes are the browser's job (no image decoder here); only type and bytes are checked. Files of a deleted
  // item stay (a duplicated item may share them); sweep unreferenced workshop files when storage moves to object storage.
  r.use(['/organizations/:org/files', '/me/files', '/files'], auth);
  const MAX_IMAGE = 5 * 1024 * 1024, MAX_THUMB = 300 * 1024;
  const bytes = (v: unknown, max: number) => {
    const b = typeof v === 'string' && v.length <= Math.ceil(max / 3) * 4 + 4 ? Buffer.from(v, 'base64') : Buffer.alloc(0);
    if (!b.length || b.length > max || !imageType(b)) throw new HttpError(400, 'bad_image');
    return b;
  };
  // A customer without a workshop keeps their own files (offer image, plan underlay: docs/BACKEND_MIGRATION.md step 5).
  for (const path of ['/organizations/:org/files', '/me/files']) r.post(path, async (req, res) => {
    const org = req.params.org ? (await memberOf(req.user!, req.params.org)).organizationId : undefined;
    const data = bytes(req.body?.data, MAX_IMAGE), thumb = req.body?.thumb === undefined ? undefined : bytes(req.body.thumb, MAX_THUMB);
    const f = await FileModel.create({ ownerUserId: req.user!._id, ...(org && { organizationId: org }), type: imageType(data)!, size: data.length, data, thumb });
    res.status(201).send({ id: f.id as string, type: f.type, size: f.size });
  });
  r.get('/files/:id', async (req, res) => {
    const f = await FileModel.findById(oid(req.params.id));
    if (!f) throw new HttpError(404, 'not_found');
    if (f.organizationId) await memberOf(req.user!, String(f.organizationId));
    // A user's own file; request photos (sent to workshops) have their own route (requests.ts).
    else if (String(f.ownerUserId) !== String(req.user!._id) || await RequestModel.exists({ photos: f._id })) throw new HttpError(404, 'not_found');
    const small = req.query.thumb === '1' && f.thumb?.length;
    res.type(small ? imageType(f.thumb!)! : f.type).setHeader('Cache-Control', 'private, max-age=31536000, immutable'); // a file never changes
    res.send(small ? f.thumb : f.data);
  });

  r.get('/catalog/:id/prices', async (req, res) => {
    const d = await CatalogItemModel.findById(oid(req.params.id)).lean();
    if (!d) throw new HttpError(404, 'not_found');
    await memberOf(req.user!, String(d.organizationId));
    res.send((await PriceChangeModel.find({ itemId: d._id }).sort({ createdAt: -1, _id: -1 }).limit(200).lean()).map(c => ({ old: c.old, new: c.new, at: (c as { createdAt?: Date }).createdAt, by: String(c.by), source: c.source })));
  });
  // Uvezi (§6): rows already read by the engine (catalogImport.ts) in the browser; every row is checked again here.
  // Without `apply` nothing is written: the answer is the Provera step (new / update / same / error per row). With `apply`
  // the same rows are written. Items match by code, else by name + maker, within the section's category; suppliers by PIB,
  // else name; supplier prices by the supplier's code, else our code. An unknown supplier name is created on apply.
  // shortcut: no single undo of a whole import yet (Poništi in the toast); add an import id on the written docs when the UI needs it.
  r.post('/organizations/:org/import', async (req, res) => {
    const CI = CatalogItemModel as unknown as mongoose.Model<Doc>, SU = SupplierModel as unknown as mongoose.Model<Doc>, PC = PriceChangeModel as unknown as mongoose.Model<Doc>, FI = FileModel;
    const org = (await memberOf(req.user!, req.params.org)).organizationId;
    const section = req.body?.section as ImportSection, rows = req.body?.rows;
    if (typeof section !== 'string' || !Object.hasOwn(SECTIONS, section)) throw new HttpError(400, 'invalid_section');
    if (!Array.isArray(rows) || rows.length > 5000 || !rows.every(plain)) throw new HttpError(400, 'invalid_rows');
    const sec = SECTIONS[section], apply = req.body.apply === true, by = req.user!._id;
    const out: Record<string, unknown>[] = [], counts = { new: 0, update: 0, same: 0, error: 0, archived: 0 };
    const add = (line: number, status: 'new' | 'update' | 'same' | 'error', more: Record<string, unknown> = {}) => { counts[status]++; out.push({ line, status, ...more }); };
    const lower = (v: unknown) => String(v ?? '').trim().toLowerCase();
    const same = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
    const clean = (o: Record<string, unknown>) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined));

    const sups = new Map((await SU.find({ organizationId: org }).lean()).map(s => [lower(s.name), s as Doc]));
    const supplierOf = async (name: unknown) => {
      if (typeof name !== 'string' || !name.trim() || name.length > 200) return { id: undefined, fresh: false };
      let s = sups.get(lower(name));
      const fresh = !s;
      if (!s && apply) sups.set(lower(name), s = (await SU.create({ organizationId: org, name: name.trim() })).toObject());
      return { id: s?._id as mongoose.Types.ObjectId | undefined, fresh };
    };
    const checked = (fn: () => Record<string, unknown>) => { try { return clean(fn()); } catch (e) { if (e instanceof HttpError) return e.code; throw e; } };
    const keys = new Set<string>();
    const once = (k: string) => !keys.has(k) && !!keys.add(k);

    if (sec.kind === 'items') {
      const items = (await CI.find({ organizationId: org, category: sec.category }).lean()) as Doc[];
      const byCode = new Map(items.filter(i => i.code).map(i => [lower(i.code), i])), byName = new Map(items.map(i => [`${lower(i.name)}|${lower(i.maker)}`, i]));
      const seen = new Set<string>();
      for (const row of rows) {
        const line = Number(row.line) || 0;
        if (typeof row.error === 'string') { add(line, 'error', { error: row.error }); continue; }
        const { supplier, ...data } = (plain(row.data) ? row.data : {}) as Record<string, unknown>;
        const f = checked(() => itemFields({ ...data, category: sec.category }, true));
        if (typeof f === 'string') { add(line, 'error', { error: f }); continue; }
        if (f.images && await FI.countDocuments({ _id: { $in: f.images }, organizationId: org }) !== (f.images as string[]).length) { add(line, 'error', { error: 'invalid_images' }); continue; }
        const nameKey = `${lower(f.name)}|${lower(f.maker)}`;
        if (!once(f.code ? `c:${lower(f.code)}` : `n:${nameKey}`)) { add(line, 'error', { error: 'duplicate_row' }); continue; }
        const old = (f.code ? byCode.get(lower(f.code)) : undefined) ?? byName.get(nameKey);
        const sup = await supplierOf(supplier);
        if (sup.id && f.price !== undefined) {
          const list = ((old?.supplierPrices ?? []) as Doc[]).filter(x => String(x.supplierId) !== String(sup.id));
          const prev = ((old?.supplierPrices ?? []) as Doc[]).find(x => String(x.supplierId) === String(sup.id));
          f.supplierPrices = [...list, clean({ ...prev, supplierId: sup.id, price: f.price })];
        }
        const more = { ...(sup.fresh && { newSupplier: String(supplier).trim() }) };
        if (!old) {
          add(line, 'new', more);
          if (apply) {
            const d = await CI.create({ ...f, organizationId: org });
            if (f.price !== undefined) await PC.create({ organizationId: org, itemId: d._id, new: f.price, by, source: 'uvoz' });
          }
          continue;
        }
        seen.add(String(old._id));
        if (!old.archived && Object.entries(f).every(([k, v]) => same(v, old[k]))) { add(line, 'same', { id: String(old._id) }); continue; }
        add(line, 'update', { id: String(old._id), oldPrice: old.price, newPrice: f.price, ...more });
        if (apply) {
          await CI.updateOne({ _id: old._id }, { $set: { ...f, archived: false } });
          if (f.price !== undefined && f.price !== old.price) await PC.create({ organizationId: org, itemId: old._id, old: old.price, new: f.price, by, source: 'uvoz' });
        }
      }
      // "Artikle kojih nema u fajlu: arhiviraj"
      if (req.body.missing === 'archive') for (const i of items) if (!seen.has(String(i._id)) && !i.archived) {
        counts.archived++;
        if (apply) await CI.updateOne({ _id: i._id }, { $set: { archived: true } });
      }
    } else if (sec.kind === 'suppliers') {
      const list = [...sups.values()];
      for (const row of rows) {
        const line = Number(row.line) || 0;
        if (typeof row.error === 'string') { add(line, 'error', { error: row.error }); continue; }
        // logo: a file id once the browser uploaded it from the ZIP; a bare file name (no ZIP) is dropped.
        const { logo, ...data } = (plain(row.data) ? row.data : {}) as Record<string, unknown>;
        if (typeof logo === 'string' && mongoose.isValidObjectId(logo)) data.logo = logo;
        const f = checked(() => supplierFields(data, true));
        if (typeof f === 'string') { add(line, 'error', { error: f }); continue; }
        if (f.logo && !await FI.exists({ _id: f.logo, organizationId: org })) { add(line, 'error', { error: 'invalid_images' }); continue; }
        if (!once(lower(f.name))) { add(line, 'error', { error: 'duplicate_row' }); continue; }
        const old: Doc | undefined = (f.pib && list.find(s => s.pib === f.pib)) || sups.get(lower(f.name));
        if (!old) { add(line, 'new'); if (apply) await SU.create({ ...f, organizationId: org }); continue; }
        if (!old.archived && Object.entries(f).every(([k, v]) => same(v, old[k]))) { add(line, 'same', { id: String(old._id) }); continue; }
        add(line, 'update', { id: String(old._id) });
        if (apply) await SU.updateOne({ _id: old._id }, { $set: { ...f, archived: false } });
      }
    } else {
      const items = (await CI.find({ organizationId: org }).lean()) as Doc[];
      for (const row of rows) {
        const line = Number(row.line) || 0;
        if (typeof row.error === 'string') { add(line, 'error', { error: row.error }); continue; }
        const d = (plain(row.data) ? row.data : {}) as Record<string, unknown>;
        if (typeof d.supplier !== 'string' || !d.supplier.trim()) { add(line, 'error', { error: 'missing_supplier' }); continue; }
        if (!Number.isInteger(d.price) || (d.price as number) < 0) { add(line, 'error', { error: 'invalid_price' }); continue; }
        if (d.validFrom !== undefined && !date(d.validFrom)) { add(line, 'error', { error: 'invalid_validFrom' }); continue; }
        const known = sups.get(lower(d.supplier));
        const item: Doc | undefined = (known && d.supplierCode && items.find(i => (i.supplierPrices as Doc[]).some(x => String(x.supplierId) === String(known._id) && lower(x.code) === lower(d.supplierCode))))
          || (d.code ? items.find(i => lower(i.code) === lower(d.code)) : undefined);
        if (!item) { add(line, 'error', { error: 'unknown_item' }); continue; }
        if (!once(String(item._id) + '|' + lower(d.supplier))) { add(line, 'error', { error: 'duplicate_row' }); continue; }
        const sup = await supplierOf(d.supplier);
        const prev = (item.supplierPrices as Doc[]).find(x => known && String(x.supplierId) === String(known._id));
        const entry = clean({ supplierId: sup.id, code: typeof d.supplierCode === 'string' ? d.supplierCode.slice(0, 200) : prev?.code, price: d.price, validFrom: d.validFrom });
        const more = { id: String(item._id), oldPrice: prev?.price, newPrice: d.price, ...(sup.fresh && { newSupplier: d.supplier.trim() }) };
        if (prev && prev.price === entry.price && prev.code === entry.code && prev.validFrom === entry.validFrom) { add(line, 'same', more); continue; }
        add(line, 'update', more);
        if (apply) {
          item.supplierPrices = [...(item.supplierPrices as Doc[]).filter(x => x !== prev), entry];
          await CI.updateOne({ _id: item._id }, { $set: { supplierPrices: item.supplierPrices } });
        }
      }
    }
    res.send({ rows: out, counts });
  });
  return r;
}
