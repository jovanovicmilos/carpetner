// Workshop directory and customer requests (Pošalji → Upiti). A customer sends one of their kitchens to up to 3 listed
// workshops; each workshop sees only requests sent to it, and the customer's e-mail only after taking the project.
// "Preuzmi projekat" makes the workshop's working copy (a workshop project) from the kitchen as it was sent.
// Offers: the workshop sends versions for a taken request (a new version supersedes the open one); the customer accepts
// (undo within 10 minutes) or declines. Saradnja: messages per request (`/requests/:id/thread`).
// shortcut: sending is free here; Kroj Plus payment comes with the billing provider (CLAUDE.md, still open).
import crypto from 'node:crypto';
import { Router } from 'express';
import mongoose from 'mongoose';
import { auth } from './auth';
import { HttpError, imageType } from './http';
import { messageMail } from './mail';
import { FileModel, Membership, MessageModel, OfferModel, Organization, ProjectModel, RequestModel, User, type UserDoc } from './models';

const MAX_SHOPS = 3;
const MAX_PHOTOS = 5, MAX_PHOTO = 1_000_000;
/** Image type from the first bytes (the client's word is not trusted); null = not a JPEG / PNG / WebP. */
const UNDO_MS = 10 * 60_000;
const today = () => new Date().toISOString().slice(0, 10);
const SERVICES = ['m', 'mo', 'd', 'e'];
const oid = (v: unknown) => {
  if (typeof v !== 'string' || !mongoose.isValidObjectId(v)) throw new HttpError(404, 'not_found');
  return new mongoose.Types.ObjectId(v);
};
const text = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const int = (v: unknown, min: number, max: number) => (Number.isInteger(v) && (v as number) >= min && (v as number) <= max ? v as number : undefined);

type Org = InstanceType<typeof Organization>;
const card = (o: Org) => ({ id: o.id as string, name: o.name, ...(o.profile ? JSON.parse(JSON.stringify(o.profile)) : {}) });

async function member(user: UserDoc, orgId: unknown) {
  const m = await Membership.findOne({ userId: user._id, organizationId: oid(orgId) });
  if (!m) throw new HttpError(404, 'not_found');
  return m;
}

/** A request the user may see: a member of its workshop, or its customer. Anything else answers 404. */
async function requestFor(user: UserDoc, id: unknown) {
  const r = await RequestModel.findById(oid(id));
  if (!r) throw new HttpError(404, 'not_found');
  if (String(r.customerUserId) === String(user._id)) return { r, asShop: false };
  await member(user, String(r.organizationId));
  return { r, asShop: true };
}

type Offer = InstanceType<typeof OfferModel>;
const offerOut = (o: Offer | null | undefined) => o && ({
  id: o.id as string, version: o.version, total: o.total, vatPct: o.vatPct, validUntil: o.validUntil, advancePct: o.advancePct,
  included: o.included, excluded: o.excluded, leadTime: o.leadTime, note: o.note, status: o.status, decidedAt: o.decidedAt,
  hasPdf: !!o.pdfSize, createdAt: o.get('createdAt'), undoUntil: o.status === 'accepted' && o.decidedAt ? new Date(o.decidedAt.getTime() + UNDO_MS) : undefined,
});
/** The latest offer (any status but superseded) of a request. */
const latest = (requestId: mongoose.Types.ObjectId) => OfferModel.findOne({ requestId, status: { $ne: 'superseded' } }).sort({ version: -1 });

type Req = InstanceType<typeof RequestModel>;
/** Messages of the other side that `side` has not seen (after its read mark). */
/** One conversation per customer + workshop, like two phone numbers (user 2026-12-01): every request between them shares
 * the messages and the read marks; edit entries stay with their own kitchen. */
const pairOf = (x: Req) => RequestModel.distinct('_id', { organizationId: x.organizationId, customerUserId: x.customerUserId }) as Promise<mongoose.Types.ObjectId[]>;
const unread = async (x: Req, side: 'shop' | 'cust') =>
  MessageModel.countDocuments({ requestId: { $in: await pairOf(x) }, side: side === 'shop' ? 'cust' : 'shop', kind: { $ne: 'edit' }, createdAt: { $gt: x[side === 'shop' ? 'shopReadAt' : 'custReadAt'] ?? new Date(0) } });
/** Read mark on the whole conversation, without touching updatedAt (it stands for "taken at"). */
const markRead = (x: Req, side: 'shop' | 'cust') =>
  RequestModel.updateMany({ organizationId: x.organizationId, customerUserId: x.customerUserId }, { $set: { [`${side}ReadAt`]: new Date() } }, { timestamps: false });

/** Lists (newest first): the conversation's unread count shows once, on the pair's newest request, so totals count it once. */
function onePerPair<T extends { unread: number }>(list: { organizationId: unknown; customerUserId: unknown }[], out: T[]) {
  const seen = new Set<string>();
  return out.map((o, i) => {
    const org = list[i].organizationId as { _id?: unknown } | null, k = `${String(org?._id ?? org)}:${String(list[i].customerUserId)}`;
    return seen.has(k) ? { ...o, unread: 0 } : (seen.add(k), o);
  });
}

/** What a workshop sees: no customer e-mail before taking the project; how many other workshops got the same kitchen. */
async function forShop(r: InstanceType<typeof RequestModel>, full: boolean) {
  const customer = await User.findById(r.customerUserId);
  const others = await RequestModel.countDocuments({ batch: r.batch, _id: { $ne: r._id } });
  return {
    id: r.id as string, name: r.name, message: r.message, status: r.status, declineReason: r.declineReason, others,
    customer: customer?.name ?? '', contact: r.status === 'taken' ? customer?.email ?? '' : null,
    workshopProjectId: r.workshopProjectId, photos: r.photos?.length ?? 0, createdAt: r.get('createdAt'), offer: offerOut(await latest(r._id)), unread: await unread(r, 'shop'), ...(full && { data: r.data }),
  };
}

export function requestRouter() {
  const r = Router();

  // Public directory (no sign-in): workshops that filled in their profile.
  r.get('/workshops', async (_req, res) => {
    res.send((await Organization.find({ 'profile.city': { $nin: ['', null] } }).sort({ name: 1 })).map(card));
  });
  r.get('/workshops/:id', async (req, res) => {
    const o = await Organization.findById(oid(req.params.id));
    if (!o?.profile?.city) throw new HttpError(404, 'not_found');
    // Published works: names only (no customer, no project data).
    const works = await ProjectModel.find({ _id: { $in: (o.profile.portfolio ?? []).filter(x => mongoose.isValidObjectId(x)) }, organizationId: o._id }, { name: 1 });
    res.send({ ...card(o), works: works.map(p => ({ id: p.id as string, name: p.name })) });
  });

  r.use(['/organizations', '/me', '/requests', '/offers'], auth);

  r.get('/organizations/:org/profile', async (req, res) => {
    const m = await member(req.user!, req.params.org);
    res.send(card((await Organization.findById(m.organizationId))!));
  });

  r.put('/organizations/:org/profile', async (req, res) => {
    const m = await member(req.user!, req.params.org);
    const o = (await Organization.findById(m.organizationId))!;
    const b = req.body ?? {};
    const name = text(b.name, 200);
    if (name) o.name = name;
    o.set('profile', {
      city: text(b.city, 100), about: text(b.about, 400),
      services: Array.isArray(b.services) ? SERVICES.filter(s => b.services.includes(s)) : [],
      km: int(b.km, 5, 150) ?? 30, leadFrom: int(b.leadFrom, 1, 52), leadTo: int(b.leadTo, 1, 52), open: b.open !== false,
      // only the workshop's own projects may go on the profile
      portfolio: Array.isArray(b.portfolio) ? (await ProjectModel.find({ _id: { $in: b.portfolio.filter((x: unknown) => typeof x === 'string' && mongoose.isValidObjectId(x)) }, organizationId: o._id }, { _id: 1 })).map(p => p.id as string) : [],
    });
    await o.save();
    res.send(card(o));
  });

  // Customer: send one own kitchen to 1–3 listed workshops that take requests.
  r.post('/me/requests', async (req, res) => {
    const user = req.user!;
    const p = await ProjectModel.findById(oid(req.body?.projectId));
    if (!p || String(p.ownerUserId) !== String(user._id)) throw new HttpError(404, 'not_found');
    const ids: unknown[] = Array.isArray(req.body?.workshops) ? [...new Set(req.body.workshops)] : [];
    if (!ids.length) throw new HttpError(400, 'missing_workshops');
    if (ids.length > MAX_SHOPS) throw new HttpError(400, 'too_many_workshops');
    const shops = await Organization.find({ _id: { $in: ids.map(oid) }, 'profile.city': { $nin: ['', null] }, 'profile.open': { $ne: false } });
    if (shops.length !== ids.length) throw new HttpError(400, 'workshop_unavailable');
    const raw: unknown[] = Array.isArray(req.body?.photos) ? req.body.photos : [];
    if (raw.length > MAX_PHOTOS) throw new HttpError(400, 'too_many_photos');
    const bufs = raw.map(v => (typeof v === 'string' && v.length < MAX_PHOTO * 1.4 ? Buffer.from(v, 'base64') : Buffer.alloc(0)));
    if (bufs.some(b => !b.length || b.length > MAX_PHOTO || !imageType(b))) throw new HttpError(400, 'bad_photo');
    const photos = await FileModel.insertMany(bufs.map(b => ({ ownerUserId: user._id, type: imageType(b)!, size: b.length, data: b })));
    const batch = crypto.randomUUID();
    const sent = await RequestModel.insertMany(shops.map(o => ({
      organizationId: o._id, customerUserId: user._id, projectId: p._id, batch, name: p.name, message: text(req.body?.message, 2000), data: p.data,
      photos: photos.map(f => f._id),
    })));
    res.status(201).send(sent.map(s => ({ id: s.id, workshop: shops.find(o => o._id.equals(s.organizationId))!.name, status: s.status })));
  });

  r.get('/me/requests', async (req, res) => {
    const list = await RequestModel.find({ customerUserId: req.user!._id }, { data: 0 }).sort({ createdAt: -1 }).populate<{ organizationId: Org }>('organizationId');
    res.send(await Promise.all(list.map(async x => ({
      id: x.id, name: x.name, status: x.status, declineReason: x.declineReason, workshop: x.organizationId?.name ?? '', workshopId: x.organizationId?.id, projectId: x.projectId?.toString(),
      createdAt: x.get('createdAt'), takenAt: x.status === 'taken' ? x.get('updatedAt') : undefined, offer: offerOut(await latest(x._id)),
      unread: await unread(x as unknown as Req, 'cust'),
    }))).then(out => onePerPair(list, out)));
  });

  // Workshop inbox.
  r.get('/organizations/:org/requests', async (req, res) => {
    const m = await member(req.user!, req.params.org);
    const list = await RequestModel.find({ organizationId: m.organizationId }, { data: 0 }).sort({ createdAt: -1 });
    // the list leaves `data` out (projection); forShop reads it only for the detail
    const out = await Promise.all(list.map(x => forShop(x as unknown as InstanceType<typeof RequestModel>, false)));
    res.send(onePerPair(list, out));
  });

  r.get('/requests/:id', async (req, res) => {
    const { r: x, asShop } = await requestFor(req.user!, req.params.id);
    res.send(asShop ? await forShop(x, true) : { id: x.id, name: x.name, status: x.status, message: x.message, data: x.data });
  });

  r.post('/requests/:id/take', async (req, res) => {
    const { r: x, asShop } = await requestFor(req.user!, req.params.id);
    if (!asShop) throw new HttpError(404, 'not_found');
    if (x.status === 'declined') throw new HttpError(409, 'request_declined');
    // Shared session (user 2026-11-23): the workshop edits the customer's own kitchen, no copy. Requests taken before
    // keep their copy.
    if (!x.workshopProjectId) x.workshopProjectId = x.projectId;
    x.status = 'taken';
    await x.save();
    res.send(await forShop(x, false));
  });

  r.post('/requests/:id/decline', async (req, res) => {
    const { r: x, asShop } = await requestFor(req.user!, req.params.id);
    if (!asShop) throw new HttpError(404, 'not_found');
    if (x.status === 'taken') throw new HttpError(409, 'request_taken');
    x.status = 'declined';
    x.declineReason = text(req.body?.reason, 200);
    await x.save();
    res.send(await forShop(x, false));
  });
  // Workshop: a new offer version for a taken request.
  r.post('/requests/:id/offers', async (req, res) => {
    const { r: x, asShop } = await requestFor(req.user!, req.params.id);
    if (!asShop) throw new HttpError(404, 'not_found');
    if (x.status !== 'taken') throw new HttpError(409, 'request_not_taken');
    const b = req.body ?? {};
    const total = int(b.total, 1, 1e12);
    if (!total) throw new HttpError(400, 'missing_total');
    const prev = await latest(x._id);
    if (prev?.status === 'accepted') throw new HttpError(409, 'offer_accepted');
    if (prev?.status === 'sent') { prev.status = 'superseded'; await prev.save(); }
    const last = await OfferModel.findOne({ requestId: x._id }).sort({ version: -1 });
    const days = int(b.validDays, 1, 365) ?? 15;
    // Optional quote PDF as base64; only a real PDF, at most 4 MB.
    const pdf = typeof b.pdf === 'string' && b.pdf.length < 5.6e6 ? Buffer.from(b.pdf, 'base64') : null;
    const okPdf = pdf && pdf.length > 0 && pdf.subarray(0, 5).toString() === '%PDF-' ? pdf : null;
    const o = await OfferModel.create({
      ...(okPdf && { pdf: okPdf, pdfSize: okPdf.length }),
      requestId: x._id, organizationId: x.organizationId, customerUserId: x.customerUserId, version: (last?.version ?? 0) + 1, total,
      vatPct: int(b.vatPct, 0, 100) ?? 20, validUntil: new Date(Date.now() + days * 86400000).toISOString().slice(0, 10),
      advancePct: int(b.advancePct, 0, 100) ?? 0, included: text(b.included, 500), excluded: text(b.excluded, 500), leadTime: text(b.leadTime, 200), note: text(b.note, 1000),
    });
    res.status(201).send(offerOut(o));
  });

  // Saradnja: everything one request's collaboration screen shows, for its workshop or its customer.
  // Saradnja and the shared session: everything one request's collaboration shows, for its workshop or its customer.
  // `?live=1` (Prostor and the project screens poll every 3 s) also marks this side present: `screen`, `typing=1`;
  // `read=0` leaves the messages unread (the messages tab is not open). `here` = the other side's last sign of life.
  r.get('/requests/:id/thread', async (req, res) => {
    const { r: x, asShop } = await requestFor(req.user!, req.params.id);
    const side = asShop ? 'shop' : 'cust', q = req.query;
    if (q.live === '1') {
      const now = new Date(), was = x.here?.[side] as { at?: string; since?: string } | undefined;
      const fresh = was?.at && now.getTime() - Date.parse(was.at) < 30_000; // a gap longer than that starts a new visit
      await RequestModel.updateOne({ _id: x._id }, { $set: { [`here.${side}`]: {
        at: now, since: fresh ? was!.since : now, typing: q.typing === '1', screen: text(q.screen, 40), name: req.user!.name,
      } } }, { timestamps: false });
    }
    const [org, customer, offers, messages] = await Promise.all([
      Organization.findById(x.organizationId), User.findById(x.customerUserId),
      OfferModel.find({ requestId: x._id }).sort({ version: 1 }), pairOf(x).then(ids => MessageModel.find({ $or: [{ requestId: x._id }, { requestId: { $in: ids }, kind: { $ne: 'edit' } }] }).sort({ createdAt: 1 })),
      q.read !== '0' && markRead(x, side), // an open thread stays read
    ]);
    // Messages written from another kitchen of the same pair carry its name ("o kuhinji …").
    const kitchens = new Map((await RequestModel.find({ _id: { $in: [...new Set(messages.map(m => String(m.requestId)))].filter(id => id !== x.id) } }, { name: 1 })).map(r => [r.id as string, r.name || 'kuhinja']));
    const authors = new Map((await User.find({ _id: { $in: [...new Set(messages.map(m => String(m.authorUserId)))] } }, { name: 1 })).map(u => [String(u._id), u.name]));
    res.send({
      id: x.id, side, name: x.name, status: x.status, createdAt: x.get('createdAt'), takenAt: x.status === 'taken' ? x.get('updatedAt') : undefined,
      workshop: org?.name ?? '', customer: customer?.name ?? '', workshopProjectId: asShop ? x.workshopProjectId : undefined, kitchenId: asShop ? x.workshopProjectId : x.projectId, sent: x.data, photos: x.photos?.length ?? 0,
      here: x.here?.[asShop ? 'cust' : 'shop'] ?? null, unread: q.read === '0' ? await unread(x, side) : 0,
      offers: offers.map(offerOut), messages: messages.map(m => ({ id: m.id, side: m.side, kind: m.kind, text: m.text, pin: m.pin, edit: m.edit, by: authors.get(String(m.authorUserId)) ?? '', kitchen: kitchens.get(String(m.requestId)), createdAt: m.get('createdAt'), at: m.get('updatedAt') })),
    });
  });

  r.post('/requests/:id/messages', async (req, res) => {
    const { r: x, asShop } = await requestFor(req.user!, req.params.id);
    const t = text(req.body?.text, 2000);
    if (!t) throw new HttpError(400, 'missing_text');
    const side = asShop ? 'shop' : 'cust', to = asShop ? 'cust' : 'shop';
    // E-mail only the first message the other side has not seen yet; more wait until they open the thread.
    const first = !await unread(x, to);
    const m = await MessageModel.create({ requestId: x._id, side, authorUserId: req.user!._id, text: t, pin: text(req.body?.pin, 100) || undefined });
    await markRead(x, side);
    if (first) {
      const [org, customer] = await Promise.all([Organization.findById(x.organizationId), User.findById(x.customerUserId)]);
      const mails = asShop ? [customer?.email]
        : (await Membership.find({ organizationId: x.organizationId }).populate<{ userId: UserDoc }>('userId', 'email')).map(ms => ms.userId?.email);
      const from = asShop ? `Radionica ${org?.name ?? ''}` : customer?.name ?? 'Kupac';
      await Promise.all(mails.filter((e): e is string => !!e).map(e => messageMail(e, from, x.name || 'kuhinja', x.id as string)));
    }
    res.status(201).send({ id: m.id, side: m.side, text: m.text, pin: m.pin, createdAt: m.get('createdAt') });
  });

  /** An offer the signed-in customer owns; workshops and other customers get 404. */
  async function myOffer(user: UserDoc, id: unknown) {
    const o = await OfferModel.findById(oid(id));
    if (!o || String(o.customerUserId) !== String(user._id)) throw new HttpError(404, 'not_found');
    return o;
  }

  // The offer's PDF, for its customer or a member of its workshop.
  // A room photo of a request, for its customer or the workshop's members.
  r.get('/requests/:id/photos/:i', async (req, res) => {
    const { r: x } = await requestFor(req.user!, req.params.id);
    const fileId = x.photos?.[Number(req.params.i)];
    const f = fileId && await FileModel.findById(fileId);
    if (!f) throw new HttpError(404, 'not_found');
    res.type(f.type).setHeader('Cache-Control', 'private, max-age=86400');
    res.send(f.data);
  });

  r.get('/offers/:id/pdf', async (req, res) => {
    const o = await OfferModel.findById(oid(req.params.id)).select('+pdf');
    if (!o) throw new HttpError(404, 'not_found');
    await requestFor(req.user!, String(o.requestId));
    if (!o.pdf?.length) throw new HttpError(404, 'not_found');
    res.type('application/pdf').setHeader('Content-Disposition', `inline; filename="ponuda-v${o.version}.pdf"`);
    res.send(o.pdf);
  });

  r.post('/offers/:id/accept', async (req, res) => {
    const o = await myOffer(req.user!, req.params.id);
    if (o.status !== 'sent') throw new HttpError(409, 'offer_closed');
    if (o.validUntil < today()) throw new HttpError(409, 'offer_expired');
    o.status = 'accepted'; o.decidedAt = new Date();
    await o.save();
    res.send(offerOut(o));
  });

  r.post('/offers/:id/undo', async (req, res) => {
    const o = await myOffer(req.user!, req.params.id);
    if (o.status !== 'accepted' || !o.decidedAt || Date.now() - o.decidedAt.getTime() > UNDO_MS) throw new HttpError(409, 'undo_expired');
    o.status = 'sent'; o.decidedAt = undefined;
    await o.save();
    res.send(offerOut(o));
  });

  r.post('/offers/:id/decline', async (req, res) => {
    const o = await myOffer(req.user!, req.params.id);
    if (o.status !== 'sent') throw new HttpError(409, 'offer_closed');
    o.status = 'declined'; o.decidedAt = new Date();
    await o.save();
    res.send(offerOut(o));
  });
  return r;
}
