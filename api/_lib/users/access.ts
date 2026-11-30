import { COOKIE, assertNotLocked, clearFails, isAdmin, makePasswordHash, recordFail, startUserSession, verifyPassword, verifyToken, SESSION_TTL } from '../auth.js';
import { clientIp, getCookie, HttpError, type Req, type Res } from '../http.js';
import { getDoc } from '../store.js';
import { audit } from '../audit.js';
import { maskIp } from '../account.js';
import { SITE, listBookings, loadBookingById, loadSiteDoc, normalizeSettings, type SiteDoc } from '../booking.js';
import { calendarData } from '../calendar.js';
import { notificationFeed, splitUnread } from '../notifications.js';
import { searchEverything } from '../search.js';
import { listPending } from '../reviews.js';
import { assignmentsData, listAssignments, listMembers, saveMember, setAssignmentStatus, teamOverview } from '../team.js';
import { featureOn, type FeatureSettings } from '../../../shared/features.js';
import { applySeeds } from '../../../shared/projectSeeds.js';
import { bookingCategory } from '../../../shared/appointments.js';
import {
  MIN_PASSWORD, can, canSaveSite, cleanEmail, cleanName, decide, pageAllowed, roleLabelOf, rolePerms, type CustomRole, type Endpoint, type Me, type Perms,
} from '../../../shared/users.js';
import {
  assertAccountNotLocked, clearAccountFails, endSessionsOf, listAccounts, listRoles, listSessions, mutate, newId, pruneSessions, updateAccount,
  type Account, type Session, type SignIn,
} from './store.js';

/**
 * Users & roles: who is signed in, and what they may do.
 *
 * The owner keeps the existing single login exactly as before (api/_lib/auth.ts isAdmin: password epoch, view cookie,
 * lockout). A staff login holds the same HttpOnly SameSite=Strict cookie with a token naming the user and the session;
 * it counts only while Modules → Team → Staff logins (`team.logins`) is on, the user is active and the session exists
 * (disabling a user or a password reset deletes their sessions).
 *
 * authorizeRequest() is the one central check after sign-in in api/admin.ts and api/billing.ts: owner → everything;
 * staff → shared/users.ts decide() (unknown actions are owner-only), 403 with a clear message otherwise.
 */
export type StaffActor = { kind: 'staff'; user: Account; sid: string; perms: Perms; roleLabel: string; roles: CustomRole[] };
export type Actor = { kind: 'owner' } | StaffActor;
export const OWNER: Actor = { kind: 'owner' };

const ACTORS = new WeakMap<object, Actor>();
/** The signed-in user of this request (set by authorizeRequest; the owner when nothing is set). */
export const actorOf = (req: Req): Actor => ACTORS.get(req) || OWNER;
const setActor = (req: Req, a: Actor) => {
  ACTORS.set(req, a);
  // The audit log names the staff member (api/_lib/audit.ts reads it; the owner stays 'owner')
  if (a.kind === 'staff') (req as Req & { auditWho?: string }).auditWho = `${a.user.name} · ${a.roleLabel}`.slice(0, 40);
};

const siteSettings = async (): Promise<FeatureSettings & Record<string, any>> => (await loadSiteDoc().catch(() => null))?.data.settings || {};
/** Is Modules → Team → Staff logins on? Off (the default for a site saved before phase 3): only the owner signs in. */
export const loginsOn = async (settings?: FeatureSettings) => featureOn(settings ?? await siteSettings(), 'team.logins');

const shortUa = (ua: string) => {
  const os = /Android/.test(ua) ? 'Android' : /iPhone|iPad/.test(ua) ? 'iOS' : /Windows/.test(ua) ? 'Windows' : /Mac OS/.test(ua) ? 'macOS' : /Linux/.test(ua) ? 'Linux' : '';
  const br = /Edg\//.test(ua) ? 'Edge' : /OPR\//.test(ua) ? 'Opera' : /Chrome\//.test(ua) ? 'Chrome' : /Firefox\//.test(ua) ? 'Firefox' : /Safari\//.test(ua) ? 'Safari' : ua ? 'Other' : '';
  return [br, os].filter(Boolean).join(' · ');
};

const staffActor = async (u: Account, sid: string): Promise<StaffActor> => {
  const roles = await listRoles();
  return { kind: 'staff', user: u, sid, perms: rolePerms(u.role, roles), roleLabel: roleLabelOf(u.role, roles), roles };
};

/** How often a session's "last seen" is written (not on every request). */
const SEEN_EVERY = 10 * 60 * 1000;

/** The staff member signed in on this request, or null (no staff cookie, logins off, disabled, session ended). */
export const staffFromRequest = async (req: Req): Promise<StaffActor | null> => {
  const token = getCookie(req, COOKIE);
  if (!token) return null;
  const p = await verifyToken<{ uid?: unknown; sid?: unknown; use?: unknown }>(token);
  if (!p || typeof p.uid !== 'string' || typeof p.sid !== 'string' || p.use !== undefined) return null;
  if (!(await loginsOn())) return null;
  const now = Date.now();
  const [sessions, accounts] = await Promise.all([listSessions(), listAccounts()]);
  const s = sessions.find(x => x.id === p.sid && x.uid === p.uid);
  if (!s || s.exp <= now) return null;
  const u = accounts.find(x => x.id === p.uid);
  if (!u || u.status !== 'active' || !u.hash) return null;
  if (now - Date.parse(s.lastSeen || s.createdAt) > SEEN_EVERY) {
    await mutate<Session>('sessions', list => list.map(x => (x.id === s.id ? { ...x, lastSeen: new Date(now).toISOString() } : x))).catch(() => undefined);
  }
  return staffActor(u, s.id);
};

const csrf = (req: Req) => {
  if (req.method && req.method !== 'GET' && req.headers['x-requested-with'] !== 'portfolio-admin') throw new HttpError(403, 'Forbidden', 'csrf');
};

/** Signed in as the owner (exactly as requireAdmin) or as an active staff member; 401 otherwise. Writes need the CSRF header. */
export const requireActor = async (req: Req): Promise<Actor> => {
  if (await isAdmin(req)) { csrf(req); setActor(req, OWNER); return OWNER; }
  const staff = await staffFromRequest(req);
  if (!staff) throw new HttpError(401, 'Not signed in', 'unauthorized');
  csrf(req);
  setActor(req, staff);
  return staff;
};

/**
 * The central permission check for every signed-in admin request. Owner: everything. Staff: the action's area must
 * be in their role (view for reading, edit for changes); actions that are not mapped are owner-only.
 */
export const authorizeRequest = async (req: Req, endpoint: Endpoint, action: string): Promise<Actor> => {
  const actor = await requireActor(req);
  if (actor.kind === 'owner') return actor;
  const d = decide(actor.perms, endpoint, action, String(req.method || 'GET'));
  if (d.ok !== true) {
    const reason = (d as { reason?: string }).reason;
    if (req.method !== 'GET' && req.method !== 'HEAD') await audit(req, 'auth.denied', { entity: 'user', id: actor.user.id, summary: `${endpoint}:${action.slice(0, 40)}` });
    throw new HttpError(403, reason !== 'denied'
      ? 'Only the owner can do this.'
      : `Your role (${actor.roleLabel}) cannot ${d.level === 'edit' ? 'change' : 'open'} this part of the dashboard.`, 'forbidden');
  }
  return actor;
};

export const meOf = (a: Actor): Me => (a.kind === 'owner' ? { kind: 'owner' } : {
  kind: 'staff', id: a.user.id, name: a.user.name, email: a.user.email, role: a.user.role, roleLabel: a.roleLabel, perms: a.perms,
  memberId: a.user.memberId, canSaveSite: canSaveSite(a.perms),
});

/* ------------------------------------------------------------------ sign-in */

let dummy: { salt: string; hash: string } | null = null;
const dummyHash = async () => (dummy ||= await makePasswordHash(`no-user-${Math.random()}`));

const pushSignIn = (list: SignIn[], s: SignIn) => [s, ...(list || [])].slice(0, 20);

/** Starts a session for the user (a new session record + the cookie). */
const startSession = async (req: Req, res: Res, u: Account): Promise<string> => {
  const sid = newId('ss');
  const now = new Date().toISOString();
  const exp = Date.now() + SESSION_TTL * 1000;
  await mutate<Session>('sessions', list => pruneSessions([{ id: sid, uid: u.id, createdAt: now, lastSeen: now, exp, ip: maskIp(clientIp(req)), ua: shortUa(String(req.headers['user-agent'] || '')) }, ...list]));
  await startUserSession(res, u.id, sid);
  return sid;
};

/**
 * A staff member signs in with email + password. The same limits as the owner (per address and overall, api/_lib/auth.ts)
 * plus a limit per account; every attempt is counted before the password is checked. Unknown emails take as long as
 * known ones and answer the same.
 */
export const staffLogin = async (req: Req, res: Res, rawEmail: unknown, rawPassword: unknown) => {
  const ip = clientIp(req);
  await assertNotLocked(ip);
  const email = cleanEmail(rawEmail) || String(rawEmail || '').trim().toLowerCase().slice(0, 120);
  await assertAccountNotLocked(email);
  const password = String(rawPassword || '').slice(0, 500);
  const u = (await listAccounts()).find(a => a.email === email);
  const ok = u && u.hash ? await verifyPassword(password, u) : (await verifyPassword(password, await dummyHash()), false);
  const at = new Date().toISOString();
  if (!u || !ok) {
    if (u) await updateAccount(u.id, a => ({ ...a, signIns: pushSignIn(a.signIns, { at, ip: maskIp(ip), ok: false }) })).catch(() => null);
    await recordFail();
    throw new HttpError(401, 'Wrong email or password.', 'bad_password');
  }
  if (u.status !== 'active') throw new HttpError(403, 'This login is switched off. Ask the owner.', 'disabled');
  await clearAccountFails(email);
  await clearFails(ip, false);
  const fresh = await updateAccount(u.id, a => ({ ...a, lastSignIn: at, signIns: pushSignIn(a.signIns, { at, ip: maskIp(ip), ok: true }) })) || u;
  const sid = await startSession(req, res, fresh);
  setActor(req, await staffActor(fresh, sid));
  return { ok: true };
};

/** Sign out: the staff session record is deleted too (the owner's sign-out is unchanged). */
export const endStaffSession = async (req: Req) => {
  const token = getCookie(req, COOKIE);
  if (!token) return;
  const p = await verifyToken<{ uid?: unknown; sid?: unknown }>(token);
  if (!p || typeof p.uid !== 'string' || typeof p.sid !== 'string') return;
  const u = (await listAccounts()).find(a => a.id === p.uid);
  if (u) setActor(req, await staffActor(u, p.sid));
  await mutate<Session>('sessions', list => pruneSessions(list).filter(s => s.id !== p.sid));
};

/* ------------------------------------------------------------------ the staff member's own account (Dashboard → Account) */

const ownAccountInfo = (a: StaffActor, ip: string) => ({
  displayName: a.user.name, passwordSetAt: a.user.passwordSetAt,
  signIns: (a.user.signIns || []).filter(s => s.ok).map(s => ({ at: s.at, ip: s.ip, current: !!ip && s.ip === maskIp(ip) })),
  role: a.roleLabel, email: a.user.email,
});

/* ------------------------------------------------------------------ filtered answers for staff */

/** The site document for a staff member who cannot save it: without the owner-only settings and meeting links. */
const siteForStaff = (site: any) => {
  if (!site || typeof site !== 'object') return site;
  const { team: _t, notify: _n, setup: _s, ...settings } = site.settings || {};
  const appointments = site.appointments ? { ...site.appointments, types: (site.appointments.types || []).map((x: any) => ({ ...x, staticLink: '' })) } : site.appointments;
  return { ...site, settings, appointments };
};

/** Page ids of old links (bookings by category, reviews by role) → may this user see the item? */
const itemAllowed = (perms: Perms, page: string, category?: string) => {
  if (page === 'appointments') return category === 'tutoring' ? pageAllowed(perms, 'class-bookings') : category === 'service' ? pageAllowed(perms, 'service-bookings') : pageAllowed(perms, 'appointments');
  return pageAllowed(perms, page);
};
const reviewArea = (role?: string) => (role === 'student' || role === 'parent' ? 'tutoring' : 'services');

/** Tasks of the member linked to this login, without pay (the "My work" view of team_assignments). */
export const ownTasks = async (a: StaffActor) => {
  const all = a.user.memberId ? (await listAssignments()).filter(x => x.memberId === a.user.memberId) : [];
  return all.map(({ amount: _a, currency: _c, ...x }) => x);
};
const OWN_STATUSES = ['assigned', 'in_progress', 'done'];
/** A status change on one of the user's own tasks (never someone else's, never "cancelled"). */
export const setOwnStatus = async (req: Req, a: StaffActor, id: unknown, status: unknown) => {
  const task = a.user.memberId ? (await listAssignments()).find(x => x.id === id && x.memberId === a.user.memberId) : undefined;
  if (!task) throw new HttpError(404, 'Task not found', 'not_found');
  if (typeof status !== 'string' || !OWN_STATUSES.includes(status)) throw new HttpError(400, 'Choose a status.', 'bad_status');
  const { amount: _a, currency: _c, ...rest } = await setAssignmentStatus(req, id, status);
  return rest;
};

/**
 * Actions every signed-in staff member may call, answered with their own data or filtered to the pages their role
 * can see, and checks that need the record (a booking's or review's business). Returns undefined to let
 * api/admin.ts run the action as usual.
 */
/** Pay terms without amounts, dates or notes (the kind and currency only, so the Team page still renders). */
const hidePay = (p: any) => ({ types: [], currency: p?.currency || '', salary: 0, hourlyRate: 0, commissionPct: 0, payoutDay: 0, contractStart: '', contractEnd: '', note: '' });

export const staffAdminAction = async (req: Req, res: Res, a: StaffActor, action: string, body: () => Promise<any>): Promise<unknown> => {
  const get = req.method === 'GET' || req.method === 'HEAD';
  const ip = clientIp(req);
  switch (action) {
    // Team members without Pay & payouts: no one's pay terms or amount due, and a save keeps the pay terms as they are.
    case 'team_overview': if (get && !can(a.perms, 'payouts', 'view')) {
      const data = await teamOverview();
      return { ...data, members: data.members.map(({ due: _due, ...m }) => ({ ...m, pay: hidePay(m.pay) })) };
    } break;
    case 'team_member_save': if (!get && !can(a.perms, 'payouts', 'edit')) {
      const input = (await body())?.member || {};
      const prev = input.id ? (await listMembers()).find(m => m.id === input.id) : undefined;
      const member = await saveMember(req, { ...input, pay: prev ? prev.pay : undefined });
      return { member: can(a.perms, 'payouts', 'view') ? member : { ...member, pay: hidePay(member.pay) } };
    } break;
    case 'site': if (get) {
      const doc = await getDoc<SiteDoc>(SITE);
      const site = doc ? applySeeds({ ...doc.data, rev: doc.data.rev || 0, appointments: normalizeSettings(doc.data.appointments) }) : null;
      return { site: canSaveSite(a.perms) ? site : siteForStaff(site) };
    } break;
    case 'account': if (get) return { account: ownAccountInfo(a, ip) }; break;
    case 'account_save': if (!get) {
      const name = cleanName((await body())?.displayName);
      if (name.length < 2) throw new HttpError(400, 'Enter a name.', 'bad_name');
      await updateAccount(a.user.id, u => ({ ...u, name, updatedAt: new Date().toISOString() }));
      await audit(req, 'user.name_change', { entity: 'user', id: a.user.id, summary: name });
      return { displayName: name };
    } break;
    case 'password_change': if (!get) {
      const b = await body();
      if (!(await verifyPassword(String(b?.current || ''), a.user))) throw new HttpError(401, 'Current password is wrong.', 'bad_password');
      const pw = String(b?.password || '');
      if (pw.length < MIN_PASSWORD) throw new HttpError(400, `Use a password of at least ${MIN_PASSWORD} characters.`, 'weak_password');
      const h = await makePasswordHash(pw.slice(0, 500));
      await updateAccount(a.user.id, u => ({ ...u, ...h, passwordSetAt: new Date().toISOString(), updatedAt: new Date().toISOString() }));
      await endSessionsOf(a.user.id, a.sid);
      await audit(req, 'user.password_change', { entity: 'user', id: a.user.id, summary: 'Password changed; other devices signed out' });
      return { ok: true };
    } break;
    case 'sessions_revoke': if (!get) {
      await endSessionsOf(a.user.id, a.sid);
      await audit(req, 'user.sessions_revoke', { entity: 'user', id: a.user.id, summary: 'Other sessions ended' });
      return { ok: true };
    } break;
    case 'notifications': case 'notifications_read': {
      const feed = await notificationFeed();
      let seenAt = a.user.seenAt || '';
      if (action === 'notifications_read' && !get) {
        seenAt = new Date().toISOString();
        await updateAccount(a.user.id, u => ({ ...u, seenAt }));
      } else if (!get) break;
      const items = splitUnread(feed.items.filter(i => itemAllowed(a.perms, i.page)).map(({ unread: _u, ...i }) => i), { seenAt, keys: [] });
      return { items, unread: items.filter(i => i.unread).length, seenAt };
    }
    case 'search': if (get) {
      const groups = await searchEverything(req.query.q, { limit: Number(req.query.limit) || 6 });
      return { groups: groups.map(g => ({ ...g, hits: g.hits.filter(h => itemAllowed(a.perms, h.page)) })).filter(g => g.hits.length) };
    } break;
    case 'calendar': if (get) {
      const data = await calendarData({ from: String(req.query.from || ''), to: String(req.query.to || '') });
      return { ...data, events: data.events.filter(e => itemAllowed(a.perms, e.page, e.category)) };
    } break;
    case 'bookings': if (get) {
      const [list, site] = await Promise.all([listBookings(), loadSiteDoc().catch(() => null)]);
      const types = normalizeSettings(site?.data.appointments).types;
      return { bookings: list.filter(b => itemAllowed(a.perms, 'appointments', bookingCategory(b, types))) };
    } break;
    case 'booking_update': if (!get) {
      const b = await loadBookingById((await body())?.id);
      const types = normalizeSettings((await loadSiteDoc().catch(() => null))?.data.appointments).types;
      if (!can(a.perms, bookingCategory(b, types) === 'tutoring' ? 'tutoring' : 'services', 'edit')) throw new HttpError(403, `Your role (${a.roleLabel}) cannot change this booking.`, 'forbidden');
      return undefined;
    } break;
    case 'reviews_pending': if (get) return { reviews: (await listPending()).filter(r => can(a.perms, reviewArea((r as { role?: string }).role))) }; break;
    case 'review_approve': case 'review_reject': if (!get) {
      const id = String((await body())?.id || '');
      const r = (await listPending()).find(x => x.id === id);
      if (r && !can(a.perms, reviewArea((r as { role?: string }).role), 'edit')) throw new HttpError(403, `Your role (${a.roleLabel}) cannot change this review.`, 'forbidden');
      return undefined;
    } break;
    // "My work": a login that sees only its own tasks (no Assignments area) gets only those, without pay
    case 'team_assignments': if (get && !can(a.perms, 'assignments')) {
      const d = await assignmentsData();
      const me = d.members.find(m => m.id === a.user.memberId);
      return { today: d.today, settings: d.settings, currencies: [], defaultCurrency: d.defaultCurrency, members: me ? [{ ...me, phone: '', currency: '', taskPay: false }] : [], assignments: (await ownTasks(a)).map(x => ({ ...x, amount: 0, currency: '', overdue: d.assignments.find(y => y.id === x.id)?.overdue || false })) };
    } break;
    case 'team_assignment_status': if (!get && !can(a.perms, 'assignments', 'edit')) {
      const b = await body();
      return { assignment: await setOwnStatus(req, a, b?.id, b?.status) };
    } break;
  }
  return undefined;
};
