// Workshops (organizations), their plan (grants → engine entitlements) and their projects; customers' own projects (/me).
// Isolation rule: every project query goes through `memberOf` / `projectFor`, which check the signed-in user's membership;
// a project of another workshop answers 404 exactly like a missing one.
import { DEFAULT_PRODUCTS, entitlements, limit, workshopSignup } from 'engine';
import { randomBytes } from 'node:crypto';
import { Router } from 'express';
import mongoose from 'mongoose';
import { auth } from './auth';
import { HttpError, email, str } from './http';
import { logEdits, edits } from './live';
import { inviteMail } from './mail';
import { GrantModel, InviteModel, Membership, Organization, ProjectModel, RequestModel, StoreModel, User, type UserDoc } from './models';

const today = () => new Date().toISOString().slice(0, 10);
export const oid = (v: unknown) => {
  if (typeof v !== 'string' || !mongoose.isValidObjectId(v)) throw new HttpError(404, 'not_found');
  return new mongoose.Types.ObjectId(v);
};

export async function memberOf(user: UserDoc, orgId: unknown) {
  const m = await Membership.findOne({ userId: user._id, organizationId: oid(orgId) });
  if (!m) throw new HttpError(404, 'not_found');
  return m;
}

/** A customer's kitchen shared with the user's workshop: a request of it that the workshop took (shared session). */
async function sharedWith(user: UserDoc, projectId: mongoose.Types.ObjectId) {
  const orgs = await RequestModel.distinct('organizationId', { workshopProjectId: projectId, status: 'taken' });
  return orgs.length > 0 && !!await Membership.exists({ userId: user._id, organizationId: { $in: orgs } });
}

/** The project if the user may see it: a member of its workshop, its customer owner, or the workshop sharing it. */
async function projectFor(user: UserDoc, id: unknown) {
  const p = await ProjectModel.findById(oid(id));
  if (!p) throw new HttpError(404, 'not_found');
  if (p.organizationId) await memberOf(user, String(p.organizationId));
  else if (String(p.ownerUserId) !== String(user._id) && !await sharedWith(user, p._id)) throw new HttpError(404, 'not_found');
  return p;
}

export async function ownerOf(user: UserDoc, orgId: unknown) {
  const m = await memberOf(user, orgId);
  if (m.role !== 'owner') throw new HttpError(403, 'owner_only');
  return m;
}

const grantsOf = async (orgId: mongoose.Types.ObjectId) => (await GrantModel.find({ organizationId: orgId }).lean())
  .map(({ product, from, to, quantity, trial }) => ({ product, from, ...(to && { to }), ...(quantity && { quantity }), ...(trial && { trial }) }));

async function plan(orgId: mongoose.Types.ObjectId) {
  const grants = await grantsOf(orgId);
  const e = entitlements(grants, today());
  return { grants, features: [...e.features], limits: e.limits };
}

/** Fields of a project a client may write; `data` is the engine Project (validated by the app, stored as is). */
function projectFields(body: Record<string, unknown> | undefined, create: boolean) {
  const out: Record<string, unknown> = {};
  if (body?.data !== undefined || create) {
    if (!body?.data || typeof body.data !== 'object' || Array.isArray(body.data)) throw new HttpError(400, 'missing_data');
    out.data = body.data;
    const id = (body.data as { id?: unknown }).id;
    if (typeof id === 'string') out.clientId = id;
  }
  for (const k of ['name', 'customer', 'status'] as const) if (typeof body?.[k] === 'string') out[k] = (body[k] as string).slice(0, 200);
  for (const k of ['resume', 'progress'] as const) if (body?.[k] !== undefined) out[k] = body[k];
  return out;
}
/** A project name may not be blank (design ProjekatNaziv); `was` = the stored name: older projects already blank still sync. */
function nameOk(fields: Record<string, unknown>, was = 'new') {
  if (typeof fields.name === 'string' && !fields.name.trim() && was.trim()) throw new HttpError(400, 'empty_name');
  return fields;
}

const listItem = (p: { id: string; clientId?: string | null; name: string; customer: string; status: string; resume?: unknown; progress?: unknown; updatedAt?: Date }) => ({ id: p.id, clientId: p.clientId, name: p.name, customer: p.customer, status: p.status, resume: p.resume, progress: p.progress, updatedAt: p.updatedAt });

/** New workshop: the user is its owner; Start for good + Pro for the 30-day trial (billing.ts workshopSignup). */
export async function createWorkshop(user: UserDoc, name: string) {
  const org = await Organization.create({ name });
  await Membership.create({ userId: user._id, organizationId: org._id, role: 'owner' });
  await GrantModel.insertMany(workshopSignup(today()).map(g => ({ ...g, organizationId: org._id })));
  return { id: org.id as string, name: org.name, role: 'owner', ...await plan(org._id) };
}

/** Open invitations for this (proven) address become memberships; called whenever a session starts. */
export async function claimInvites(user: UserDoc) {
  if (!user.verified) return;
  const open = await InviteModel.find({ email: user.email });
  for (const i of open) await Membership.updateOne({ userId: user._id, organizationId: i.organizationId }, { $setOnInsert: { role: i.role } }, { upsert: true });
  if (open.length) await InviteModel.deleteMany({ _id: { $in: open.map(i => i._id) } });
}

/** Role from a request body; anything but "designer" needs the plan's roles feature (Premium). */
function roleOf(body: Record<string, unknown> | undefined, roles: boolean) {
  const r = body?.role ?? 'designer';
  if (r !== 'owner' && r !== 'designer') throw new HttpError(400, 'invalid_role');
  if (r === 'owner' && !roles) throw new HttpError(403, 'feature_locked');
  return r;
}

/** A workshop always keeps at least one owner. */
async function keepOwner(t: { role?: string | null; organizationId: mongoose.Types.ObjectId }) {
  if (t.role === 'owner' && await Membership.countDocuments({ organizationId: t.organizationId, role: 'owner' }) <= 1) throw new HttpError(409, 'last_owner');
}

export function workshopRouter() {
  const r = Router();
  r.use(['/organizations', '/projects', '/me'], auth);

  r.post('/organizations', async (req, res) => void res.status(201).send(await createWorkshop(req.user!, str(req.body, 'name'))));

  r.get('/organizations', async (req, res) => {
    const ms = await Membership.find({ userId: req.user!._id }).populate<{ organizationId: InstanceType<typeof Organization> }>('organizationId');
    res.send(await Promise.all(ms.filter(m => m.organizationId).map(async m => ({ id: m.organizationId.id, name: m.organizationId.name, role: m.role, ...await plan(m.organizationId._id) }))));
  });

  // Korisnici i uloge: every member sees the team; only owners change it.
  r.get('/organizations/:org/members', async (req, res) => {
    const m = await memberOf(req.user!, req.params.org);
    const ms = await Membership.find({ organizationId: m.organizationId }).populate<{ userId: UserDoc }>('userId', 'name email');
    const invites = await InviteModel.find({ organizationId: m.organizationId }).sort({ createdAt: 1 });
    res.send({
      members: ms.filter(x => x.userId).map(x => ({ id: String(x.userId._id), name: x.userId.name, email: x.userId.email, role: x.role })),
      invites: invites.map(i => ({ id: i.id as string, email: i.email, role: i.role })),
    });
  });

  // An existing account joins at once; a new address gets an invitation that its first sign-in claims (claimInvites).
  // Seats (plan limit "users") count members and open invitations.
  r.post('/organizations/:org/invites', async (req, res) => {
    const m = await ownerOf(req.user!, req.params.org);
    const org = m.organizationId, mail = email(req.body);
    const e = entitlements(await grantsOf(org), today());
    const role = roleOf(req.body, e.features.has('users.roles'));
    const [members, open] = await Promise.all([Membership.countDocuments({ organizationId: org }), InviteModel.countDocuments({ organizationId: org })]);
    const seats = limit(e, 'users'), invites = limit(e, 'invites.active');
    if (seats !== null && members + open >= seats) throw new HttpError(403, 'users_limit');
    const name = (await Organization.findById(org))!.name;
    const user = await User.findOne({ email: mail }) as UserDoc | null;
    if (user) {
      if (await Membership.exists({ userId: user._id, organizationId: org })) throw new HttpError(409, 'already_member');
      await Membership.create({ userId: user._id, organizationId: org, role });
      await inviteMail(mail, name, true);
      return void res.status(201).send({ member: { id: String(user._id), name: user.name, email: user.email, role } });
    }
    if (await InviteModel.exists({ organizationId: org, email: mail })) throw new HttpError(409, 'already_invited');
    if (invites !== null && open >= invites) throw new HttpError(403, 'invites_limit');
    const i = await InviteModel.create({ organizationId: org, email: mail, role });
    await inviteMail(mail, name, false);
    res.status(201).send({ invite: { id: i.id as string, email: i.email, role: i.role } });
  });

  r.delete('/organizations/:org/invites/:id', async (req, res) => {
    const m = await ownerOf(req.user!, req.params.org);
    await InviteModel.deleteOne({ _id: oid(req.params.id), organizationId: m.organizationId });
    res.status(204).send();
  });

  r.patch('/organizations/:org/members/:user', async (req, res) => {
    const m = await ownerOf(req.user!, req.params.org);
    const role = roleOf(req.body, entitlements(await grantsOf(m.organizationId), today()).features.has('users.roles'));
    const t = await Membership.findOne({ organizationId: m.organizationId, userId: oid(req.params.user) });
    if (!t) throw new HttpError(404, 'not_found');
    if (role !== 'owner') await keepOwner(t);
    t.role = role; await t.save();
    res.send({ id: req.params.user, role });
  });

  // Owners remove anyone; a member may leave by themselves.
  r.delete('/organizations/:org/members/:user', async (req, res) => {
    const m = await memberOf(req.user!, req.params.org);
    if (m.role !== 'owner' && String(req.user!._id) !== req.params.user) throw new HttpError(403, 'owner_only');
    const t = await Membership.findOne({ organizationId: m.organizationId, userId: oid(req.params.user) });
    if (!t) throw new HttpError(404, 'not_found');
    await keepOwner(t);
    await t.deleteOne();
    res.status(204).send();
  });

  r.get('/organizations/:org/projects', async (req, res) => {
    const m = await memberOf(req.user!, req.params.org);
    // its own projects + customers' kitchens it took (edited together with the customer)
    const shared = await RequestModel.distinct('workshopProjectId', { organizationId: m.organizationId, status: 'taken' });
    res.send((await ProjectModel.find({ $or: [{ organizationId: m.organizationId }, { _id: { $in: shared } }] }, { data: 0 }).sort({ updatedAt: -1 }))
      .map(p => ({ ...listItem(p), ...(String(p.organizationId) !== String(m.organizationId) && { fromCustomer: true }) })));
  });

  r.post('/organizations/:org/projects', async (req, res) => {
    const m = await memberOf(req.user!, req.params.org);
    const p = await ProjectModel.create({ ...nameOk(projectFields(req.body, true)), organizationId: m.organizationId });
    res.status(201).send({ ...listItem(p), data: p.data });
  });

  // A customer's own kitchens (any signed-in user may keep them; workshops use their organization's list).
  r.get('/me/projects', async (req, res) => {
    res.send((await ProjectModel.find({ ownerUserId: req.user!._id }, { data: 0 }).sort({ updatedAt: -1 })).map(listItem));
  });

  r.post('/me/projects', async (req, res) => {
    const p = await ProjectModel.create({ ...nameOk(projectFields(req.body, true)), ownerUserId: req.user!._id });
    res.status(201).send({ ...listItem(p), data: p.data });
  });

  r.get('/projects/:id', async (req, res) => {
    const p = await projectFor(req.user!, req.params.id);
    if (req.query.since === p.updatedAt?.toISOString()) return void res.status(204).send(); // live polling: unchanged
    res.send({ ...listItem(p), data: p.data });
  });

  r.put('/projects/:id', async (req, res) => {
    const p = await projectFor(req.user!, req.params.id);
    const fields = projectFields(req.body, false);
    nameOk(fields, p.name ?? '');
    if (!p.organizationId && String(p.ownerUserId) !== String(req.user!._id)) delete fields.resume; // the workshop's last screen is not the customer's
    // `base` = the updatedAt this edit started from: saved only if nobody saved since (shared session), else 409 and the
    // client merges (engine merge3) and sends again. Atomic, so two saves at once cannot both pass.
    const base = typeof req.body?.base === 'string' ? new Date(req.body.base) : null;
    const saved = await ProjectModel.findOneAndUpdate({ _id: p._id, ...(base && { updatedAt: base }) }, { $set: fields }, { returnDocument: 'after' });
    if (!saved) throw new HttpError(409, 'conflict');
    if (!p.organizationId && fields.data) { // a customer's kitchen: if shared, the other side sees what changed (live.ts)
      const side = String(p.ownerUserId) === String(req.user!._id) ? 'cust' : 'shop';
      await logEdits(p._id, side, req.user!, edits(p.data as Record<string, unknown>, saved.data as Record<string, unknown>));
    }
    res.send(listItem(saved));
  });

  // "Link za kupca" (user 2026-11-25): anyone with the link sees the kitchen read-only, without an account. Only the kitchen's
  // owner makes or removes it; the token is written without touching updatedAt (the live session's save base).
  const ownerOnly = async (user: UserDoc, id: unknown) => {
    const p = await projectFor(user, id);
    if (!p.organizationId && String(p.ownerUserId) !== String(user._id)) throw new HttpError(403, 'owner_only');
    return p;
  };
  r.get('/projects/:id/share', async (req, res) => void res.send({ token: (await ownerOnly(req.user!, req.params.id)).shareToken ?? null }));
  r.post('/projects/:id/share', async (req, res) => {
    const p = await ownerOnly(req.user!, req.params.id);
    const token = p.shareToken ?? randomBytes(18).toString('base64url');
    if (!p.shareToken) await ProjectModel.updateOne({ _id: p._id }, { $set: { shareToken: token } }, { timestamps: false });
    res.send({ token });
  });
  r.delete('/projects/:id/share', async (req, res) => {
    const p = await ownerOnly(req.user!, req.params.id);
    await ProjectModel.updateOne({ _id: p._id }, { $unset: { shareToken: 1 } }, { timestamps: false });
    res.status(204).send();
  });
  // Public (no auth): the shared kitchen. Same 404 for a wrong and a removed link.
  r.get('/share/:token', async (req, res) => {
    const token = String(req.params.token);
    const p = /^[\w-]{20,40}$/.test(token) ? await ProjectModel.findOne({ shareToken: token }) : null;
    if (!p) throw new HttpError(404, 'not_found');
    const org = p.organizationId ? await Organization.findById(p.organizationId, { name: 1 }) : null;
    res.send({ name: p.name, customer: p.customer, workshop: org?.name ?? null, updatedAt: p.updatedAt, data: p.data });
  });

  r.delete('/projects/:id', async (req, res) => {
    const p = await projectFor(req.user!, req.params.id);
    if (!p.organizationId && String(p.ownerUserId) !== String(req.user!._id)) throw new HttpError(403, 'owner_only'); // a shared kitchen stays the customer's
    // Delete is confirmed again (user 2026-11-24): the account password; accounts without one (Google, customer e-mail link) type the project name.
    const u = req.user!;
    const ok = u.password ? await u.checkPassword(String(req.body?.password ?? '')) : String(req.body?.name ?? '').trim() === p.name;
    if (!ok) throw new HttpError(400, u.password ? 'wrong_password' : 'wrong_name');
    await p.deleteOne();
    res.status(204).send();
  });

  // Plan: "Aktiviraj" / add-ons write the workshop's grants (owner only).
  // shortcut: trusts the owner (no payment) until a billing provider issues grants; then this route goes.
  r.put('/organizations/:org/grants', async (req, res) => {
    const m = await ownerOf(req.user!, req.params.org);
    const list = req.body?.grants;
    const date = (v: unknown) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);
    if (!Array.isArray(list) || list.length > 50 || !list.every(g => DEFAULT_PRODUCTS.some(p => p.id === g?.product) && date(g.from) && (g.to === undefined || date(g.to))))
      throw new HttpError(400, 'invalid_grants');
    await GrantModel.deleteMany({ organizationId: m.organizationId });
    await GrantModel.insertMany(list.map((g: Record<string, unknown>) => ({ organizationId: m.organizationId, product: g.product, from: g.from,
      ...(g.to !== undefined && { to: g.to }), ...(typeof g.quantity === 'number' && { quantity: g.quantity }), ...(g.trial === true && { trial: true }) })));
    res.send(await plan(m.organizationId));
  });

  // Store (models.ts StoreModel): the workshop's keys for its members, the user's own keys under /me.
  const owner = async (req: { user?: UserDoc; params: Record<string, unknown> }) =>
    req.params.org ? { organizationId: (await memberOf(req.user!, req.params.org)).organizationId } : { userId: req.user!._id };
  const key = (v: unknown) => {
    if (typeof v !== 'string' || !/^[a-zA-Z][\w:.\-]{0,200}$/.test(v)) throw new HttpError(400, 'invalid_key');
    return v;
  };
  for (const base of ['/organizations/:org/store', '/me/store']) {
    r.get(base, async (req, res) => void res.send((await StoreModel.find(await owner(req), 'key updatedAt version').lean()).map(d => ({ key: d.key, updatedAt: d.updatedAt, version: d.version ?? 0 }))));
    r.get(`${base}/:key`, async (req, res) => {
      const d = await StoreModel.findOne({ ...await owner(req), key: key(req.params.key) }).lean();
      if (!d) throw new HttpError(404, 'not_found');
      res.send({ key: d.key, data: d.data, updatedAt: d.updatedAt, version: d.version ?? 0 });
    });
    // `base` (docs/BACKEND_MIGRATION.md step 1): the version this write started from (0 = the key did not exist). Someone
    // wrote since → 409 with the current value, the client merges and sends again (remote.ts). Without `base` the write
    // always wins: texture uploads and one-time flags (materialLooks.ts, catalogData.ts) — values with one writer.
    r.put(`${base}/:key`, async (req, res) => {
      if (req.body?.data === undefined) throw new HttpError(400, 'missing_data');
      const o = await owner(req), k = key(req.params.key), b = req.body.base;
      if (b !== undefined && (!Number.isInteger(b) || b < 0)) throw new HttpError(400, 'invalid_base');
      let d;
      try {
        d = await StoreModel.findOneAndUpdate({ ...o, key: k, ...(b !== undefined && { version: b === 0 ? { $in: [0, null] } : b }) },
          { $set: { data: req.body.data }, $inc: { version: 1 } }, { upsert: true, returnDocument: 'after' }).lean();
      } catch (e) { if ((e as { code?: number }).code !== 11000) throw e; } // the key exists at another version: upsert hit the unique index
      if (!d) {
        const cur = await StoreModel.findOne({ ...o, key: k }).lean();
        return void res.status(409).send({ error: 'conflict', current: cur && { key: cur.key, data: cur.data, updatedAt: cur.updatedAt, version: cur.version ?? 0 } });
      }
      res.send({ key: k, updatedAt: d.updatedAt, version: d.version });
    });
    r.delete(`${base}/:key`, async (req, res) => {
      await StoreModel.deleteOne({ ...await owner(req), key: key(req.params.key) });
      res.status(204).send();
    });
  }
  return r;
}
