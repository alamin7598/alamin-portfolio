/**
 * Users & roles: staff logins, roles and permissions (Modules → Team → Staff logins, `team.logins`).
 * Plugged in through api/_lib/modulesApi.ts: dashboard actions (usr_…) via api/admin.ts. The set-password link
 * (usr_invite_info, usr_invite_accept) is answered before sign-in by usersPreAuth, also from api/admin.ts.
 *
 * Owner-only (Users & roles area): usr_list, usr_invite, usr_save, usr_status, usr_reset, usr_delete, usr_sessions,
 * usr_session_end, usr_activity, usr_role_save, usr_role_delete.
 * My work (a login linked to a team member): usr_my_work, usr_my_status, usr_my_note.
 */
import { randomBytes } from 'node:crypto';
import { HttpError, clientIp, origin, type Req, type Res } from '../http.js';
import type { AdminModule, PublicModule } from '../modulesApi.js';
import { assertNotLocked, clearFails, makePasswordHash, recordFail } from '../auth.js';
import { audit, listAudit } from '../audit.js';
import { loadIntegrations } from '../integrations.js';
import { sendMail } from '../mail.js';
import { loadSiteDoc } from '../booking.js';
import { listMembers } from '../team.js';
import {
  BUILTIN_ROLES, BUILTIN_ROLE_IDS, CUSTOM_ROLE_ID, INVITE_HOURS, MAX_CUSTOM_ROLES, MIN_PASSWORD, USER_ID, cleanEmail, cleanName, cleanPerms,
  cleanRoleName, isBuiltInRole, roleLabelOf, type CustomRole, type UserView,
} from '../../../shared/users.js';
import { actorOf, loginsOn, ownTasks, setOwnStatus, staffFromRequest, type StaffActor } from './access.js';
import {
  endSessionsOf, listAccounts, listInvites, listNotes, listRoles, listSessions, mutate, newId, pruneSessions, sha256, updateAccount,
  type Account, type Invite, type Session, type WorkNote,
} from './store.js';
import { startUserSession, SESSION_TTL } from '../auth.js';
import { maskIp } from '../account.js';

const esc = (s: string) => s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
const off = () => new HttpError(404, 'Staff logins are switched off (Settings → Modules Store → Team).', 'feature_off');
const idOf = (v: unknown) => (typeof v === 'string' && USER_ID.test(v) ? v : '');

/* ------------------------------------------------------------------ views */

const viewOf = (a: Account, invites: Invite[], sessions: Session[], now = Date.now()): UserView => {
  const inv = invites.filter(i => i.uid === a.id && !i.usedAt && i.exp > now).sort((x, y) => y.exp - x.exp)[0];
  return {
    id: a.id, name: a.name, email: a.email, role: a.role, memberId: a.memberId, status: a.status, hasPassword: !!a.hash,
    lastSignIn: a.lastSignIn, createdAt: a.createdAt, updatedAt: a.updatedAt, inviteExpires: inv ? new Date(inv.exp).toISOString() : '',
    sessions: sessions.filter(s => s.uid === a.id && s.exp > now).length,
  };
};

export const listUsersData = async () => {
  const [accounts, roles, invites, sessions, members] = await Promise.all([listAccounts(), listRoles(), listInvites(), listSessions(), listMembers().catch(() => [])]);
  return {
    users: accounts.map(a => viewOf(a, invites, sessions)).sort((x, y) => x.name.localeCompare(y.name)),
    roles,
    builtIn: BUILTIN_ROLE_IDS.map(id => ({ id, label: BUILTIN_ROLES[id].label, hint: BUILTIN_ROLES[id].hint, perms: BUILTIN_ROLES[id].perms })),
    members: members.map(m => ({ id: m.id, name: m.name, active: m.status !== 'left' })),
    inviteHours: INVITE_HOURS,
  };
};

/* ------------------------------------------------------------------ invites */

const linkFor = (req: Req, token: string) => `${origin(req)}/index.html?invite=${token}#admin`;

/** A new one-time set-password link for the user (older unused links stop working). Returns the link and whether it was emailed. */
const issueLink = async (req: Req, u: Account, kind: Invite['kind']) => {
  const token = randomBytes(32).toString('base64url');
  const now = Date.now();
  await mutate<Invite>('invites', list => [
    { tokenHash: sha256(token), uid: u.id, kind, createdAt: new Date(now).toISOString(), exp: now + INVITE_HOURS * 3600_000, usedAt: '' },
    // Older links of this user end; used and run-out links are kept 30 days, then dropped
    ...list.filter(i => !(i.uid === u.id && !i.usedAt)).filter(i => now - i.exp < 30 * 86_400_000),
  ]);
  const link = linkFor(req, token);
  const site = (await loadSiteDoc().catch(() => null))?.data.settings as Record<string, any> | undefined;
  const siteName = typeof site?.name === 'string' ? site.name : typeof site?.name?.en === 'string' ? site.name.en : '';
  const subject = kind === 'invite' ? `You are invited to the ${siteName || 'website'} dashboard` : `Set a new password for the ${siteName || 'website'} dashboard`;
  const html = `
<div style="font-family:Arial,sans-serif;max-width:520px;margin:auto;padding:24px;border:1px solid #e5e7eb;border-radius:12px">
  <h2 style="margin:0 0 8px">${esc(kind === 'invite' ? 'Welcome to the dashboard' : 'Set a new password')}</h2>
  <p style="color:#475569">${esc(`Hello ${u.name}, open this link to set your password. It works once and runs out in ${INVITE_HOURS} hours.`)}</p>
  <p><a href="${esc(link)}" style="display:inline-block;background:#9333ea;color:#fff;padding:12px 20px;border-radius:8px;text-decoration:none">${esc('Set my password')}</a></p>
  <p style="color:#64748b;font-size:13px">${esc(`Your login: ${u.email}`)}</p>
</div>`;
  const emailed = await sendMail(await loadIntegrations(), u.email, subject, html).catch(() => false);
  return { link, emailed, expires: new Date(now + INVITE_HOURS * 3600_000).toISOString() };
};

const findInvite = async (token: unknown) => {
  const t = typeof token === 'string' && /^[A-Za-z0-9_-]{40,60}$/.test(token) ? token : '';
  if (!t) return null;
  const h = sha256(t);
  const inv = (await listInvites()).find(i => i.tokenHash === h);
  if (!inv || inv.usedAt || inv.exp <= Date.now()) return null;
  const u = (await listAccounts()).find(a => a.id === inv.uid);
  return u ? { inv, u } : null;
};
const deadLink = () => new HttpError(410, 'This link has expired or was already used. Ask the owner for a new one.', 'invite_invalid');

/**
 * Before sign-in: the set-password page (AdminApp reads ?invite=… once, then removes it from the address bar).
 * usr_invite_info tells whose link it is; usr_invite_accept sets the password once, ends the user's other
 * sessions and signs them in. Both are rate limited like the login and need the CSRF header.
 */
export const usersPreAuth = async (req: Req, res: Res, action: string, body: any) => {
  if (req.method !== 'POST') throw new HttpError(405, 'Method not allowed', 'method');
  if (req.headers['x-requested-with'] !== 'portfolio-admin') throw new HttpError(403, 'Forbidden', 'csrf');
  if (!(await loginsOn())) throw off();
  const ip = clientIp(req);
  await assertNotLocked(ip);
  const hit = await findInvite(body?.token);
  if (!hit) { await recordFail(); throw deadLink(); }
  if (hit.u.status !== 'active') throw new HttpError(403, 'This login is switched off. Ask the owner.', 'disabled');
  if (action === 'usr_invite_info') { await clearFails(ip, false); return { name: hit.u.name, email: hit.u.email, kind: hit.inv.kind }; }
  if (action !== 'usr_invite_accept') throw new HttpError(404, 'Not found', 'not_found');
  const pw = String(body?.password || '');
  if (pw.length < MIN_PASSWORD) throw new HttpError(400, `Use a password of at least ${MIN_PASSWORD} characters.`, 'weak_password');
  if (pw.length > 500) throw new HttpError(400, 'This password is too long.', 'weak_password');
  // Single use: the link is marked used with compare-and-set before the password is stored
  const now = new Date().toISOString();
  await mutate<Invite>('invites', list => {
    const i = list.find(x => x.tokenHash === hit.inv.tokenHash);
    if (!i || i.usedAt || i.exp <= Date.now()) throw deadLink();
    return list.map(x => (x.tokenHash === i.tokenHash ? { ...x, usedAt: now } : x));
  });
  const h = await makePasswordHash(pw);
  const u = await updateAccount(hit.u.id, a => ({ ...a, ...h, passwordSetAt: now, lastSignIn: now, updatedAt: now, signIns: [{ at: now, ip: maskIp(ip), ok: true }, ...(a.signIns || [])].slice(0, 20) }));
  if (!u) throw deadLink();
  await endSessionsOf(u.id);
  await clearFails(ip, false);
  const sid = newId('ss');
  await mutate<Session>('sessions', list => pruneSessions([{ id: sid, uid: u.id, createdAt: now, lastSeen: now, exp: Date.now() + SESSION_TTL * 1000, ip: maskIp(ip), ua: '' }, ...list]));
  const token = await startUserSession(res, u.id, sid, req);
  (req as Req & { auditWho?: string }).auditWho = `${u.name} · ${roleLabelOf(u.role, await listRoles())}`.slice(0, 40);
  await audit(req, 'auth.password_set', { entity: 'user', id: u.id, summary: hit.inv.kind === 'invite' ? 'Invitation accepted; password set' : 'New password set from the reset link' });
  return { ok: true, token };
};

/* ------------------------------------------------------------------ owner: users */

const roleOk = async (role: unknown) => {
  if (isBuiltInRole(role)) return role;
  if (typeof role === 'string' && CUSTOM_ROLE_ID.test(role) && (await listRoles()).some(r => r.id === role)) return role;
  throw new HttpError(400, 'Choose a role.', 'bad_role');
};
const memberOk = async (v: unknown) => {
  if (!v) return '';
  const m = (await listMembers()).find(x => x.id === v);
  if (!m) throw new HttpError(400, 'That team member was not found.', 'bad_member');
  return m.id;
};

const inviteUser = async (req: Req, input: any) => {
  const name = cleanName(input?.name);
  if (name.length < 2) throw new HttpError(400, 'Enter the person’s name.', 'bad_name');
  const email = cleanEmail(input?.email);
  if (!email) throw new HttpError(400, 'This email address does not look right.', 'bad_email');
  const role = await roleOk(input?.role);
  const memberId = await memberOk(input?.memberId);
  const now = new Date().toISOString();
  const u: Account = {
    id: newId('u'), name, email, role, memberId, status: 'active', salt: '', hash: '', passwordSetAt: '', lastSignIn: '', signIns: [], seenAt: '', createdAt: now, updatedAt: now,
  };
  await mutate<Account>('accounts', list => {
    if (list.some(a => a.email === email)) throw new HttpError(409, 'Someone already signs in with this email.', 'email_taken');
    if (memberId && list.some(a => a.memberId === memberId)) throw new HttpError(409, 'This team member already has a login.', 'member_taken');
    return [...list, u];
  });
  const out = await issueLink(req, u, 'invite');
  await audit(req, 'user.invite', { entity: 'user', id: u.id, summary: `${name} <${email}> · ${roleLabelOf(role, await listRoles())}`, emailed: out.emailed });
  return { user: viewOf(u, [], []), ...out };
};

const saveUser = async (req: Req, input: any) => {
  const id = idOf(input?.id);
  if (!id) throw new HttpError(404, 'User not found', 'not_found');
  const name = cleanName(input?.name);
  if (name.length < 2) throw new HttpError(400, 'Enter the person’s name.', 'bad_name');
  const email = cleanEmail(input?.email);
  if (!email) throw new HttpError(400, 'This email address does not look right.', 'bad_email');
  const role = await roleOk(input?.role);
  const memberId = await memberOk(input?.memberId);
  let before: Account | null = null;
  let after: Account | null = null;
  await mutate<Account>('accounts', list => {
    before = list.find(a => a.id === id) || null;
    if (!before) throw new HttpError(404, 'User not found', 'not_found');
    if (list.some(a => a.id !== id && a.email === email)) throw new HttpError(409, 'Someone already signs in with this email.', 'email_taken');
    if (memberId && list.some(a => a.id !== id && a.memberId === memberId)) throw new HttpError(409, 'This team member already has a login.', 'member_taken');
    after = { ...before, name, email, role, memberId, updatedAt: new Date().toISOString() };
    return list.map(a => (a.id === id ? after! : a));
  });
  const b = before as unknown as Account, a = after as unknown as Account;
  const roles = await listRoles();
  // A new email or role takes effect at once: the user signs in again
  if (b.email !== a.email || b.role !== a.role) await endSessionsOf(id);
  await audit(req, b.role !== a.role ? 'user.role_change' : 'user.update', {
    entity: 'user', id, summary: `${a.name} · ${roleLabelOf(a.role, roles)}`,
    before: { name: b.name, email: b.email, role: roleLabelOf(b.role, roles), memberId: b.memberId }, after: { name: a.name, email: a.email, role: roleLabelOf(a.role, roles), memberId: a.memberId },
  });
  return { user: viewOf(a, await listInvites(), await listSessions()) };
};

const setStatus = async (req: Req, input: any) => {
  const id = idOf(input?.id);
  const status = input?.status === 'disabled' ? 'disabled' : input?.status === 'active' ? 'active' : '';
  if (!id || !status) throw new HttpError(400, 'Choose a user and a status.', 'bad_status');
  const u = await updateAccount(id, a => ({ ...a, status, updatedAt: new Date().toISOString() }));
  if (!u) throw new HttpError(404, 'User not found', 'not_found');
  // Disabling ends every session at once
  if (status === 'disabled') await endSessionsOf(id);
  await audit(req, status === 'disabled' ? 'user.disable' : 'user.enable', { entity: 'user', id, summary: u.name });
  return { user: viewOf(u, await listInvites(), await listSessions()) };
};

const resetUser = async (req: Req, input: any) => {
  const id = idOf(input?.id);
  const cur = (await listAccounts()).find(a => a.id === id);
  if (!cur) throw new HttpError(404, 'User not found', 'not_found');
  // The old password stops working and every session ends; the new link sets a fresh one
  const u = (await updateAccount(id, a => ({ ...a, salt: '', hash: '', updatedAt: new Date().toISOString() })))!;
  await endSessionsOf(id);
  const out = await issueLink(req, u, cur.hash ? 'reset' : 'invite');
  await audit(req, 'user.password_reset', { entity: 'user', id, summary: `${u.name}: new set-password link`, emailed: out.emailed });
  return { user: viewOf(u, await listInvites(), await listSessions()), ...out };
};

const deleteUser = async (req: Req, input: any) => {
  const id = idOf(input?.id);
  let gone: Account | null = null;
  await mutate<Account>('accounts', list => { gone = list.find(a => a.id === id) || null; if (!gone) throw new HttpError(404, 'User not found', 'not_found'); return list.filter(a => a.id !== id); });
  await endSessionsOf(id);
  await mutate<Invite>('invites', list => list.filter(i => i.uid !== id));
  await audit(req, 'user.delete', { entity: 'user', id, summary: `${(gone as unknown as Account).name} <${(gone as unknown as Account).email}>` });
  return { ok: true };
};

const sessionsOf = async (id: string) => {
  const now = Date.now();
  return (await listSessions()).filter(s => s.uid === id && s.exp > now).sort((a, b) => b.lastSeen.localeCompare(a.lastSeen))
    .map(s => ({ id: s.id, createdAt: s.createdAt, lastSeen: s.lastSeen, ip: s.ip, ua: s.ua, expires: new Date(s.exp).toISOString() }));
};

const endSession = async (req: Req, input: any) => {
  const id = idOf(input?.id);
  const u = (await listAccounts()).find(a => a.id === id);
  if (!u) throw new HttpError(404, 'User not found', 'not_found');
  const sid = typeof input?.sid === 'string' ? input.sid.slice(0, 40) : '';
  if (sid) await mutate<Session>('sessions', list => pruneSessions(list).filter(s => !(s.uid === id && s.id === sid)));
  else await endSessionsOf(id);
  await audit(req, 'user.session_end', { entity: 'user', id, summary: `${u.name}: ${sid ? 'one session' : 'all sessions'} ended` });
  return { sessions: await sessionsOf(id) };
};

/** One user: sign-ins (and failed attempts), live sessions, what they did lately (audit log) and their work notes. */
const activity = async (id: string) => {
  const u = (await listAccounts()).find(a => a.id === id);
  if (!u) throw new HttpError(404, 'User not found', 'not_found');
  const roles = await listRoles();
  const log = await listAudit({ who: `${u.name} · ${roleLabelOf(u.role, roles)}`.slice(0, 40) }).catch(() => ({ rows: [] as any[] }));
  return {
    signIns: u.signIns || [], sessions: await sessionsOf(id),
    log: log.rows.slice(0, 30).map((e: any) => ({ at: e.at, action: e.action, summary: e.summary || '' })),
    notes: (await listNotes()).filter(n => n.uid === id).slice(0, 30),
  };
};

/* ------------------------------------------------------------------ owner: custom roles */

const saveRole = async (req: Req, input: any) => {
  const name = cleanRoleName(input?.name);
  if (name.length < 2) throw new HttpError(400, 'Give the role a name.', 'bad_name');
  if (BUILTIN_ROLE_IDS.some(id => BUILTIN_ROLES[id].label.toLowerCase() === name.toLowerCase())) throw new HttpError(409, 'A built-in role already has this name.', 'name_taken');
  const perms = cleanPerms(input?.perms);
  if (!Object.keys(perms).length) throw new HttpError(400, 'Tick at least one area the role may see.', 'no_perms');
  const id = typeof input?.id === 'string' && CUSTOM_ROLE_ID.test(input.id) ? input.id : '';
  if (input?.id && !id) throw new HttpError(404, 'Role not found', 'not_found');
  const now = new Date().toISOString();
  let saved: CustomRole | null = null;
  let before: CustomRole | null = null;
  await mutate<CustomRole>('roles', list => {
    if (list.some(r => r.id !== id && r.name.toLowerCase() === name.toLowerCase())) throw new HttpError(409, 'Another role already has this name.', 'name_taken');
    before = id ? list.find(r => r.id === id) || null : null;
    if (id && !before) throw new HttpError(404, 'Role not found', 'not_found');
    if (!id && list.length >= MAX_CUSTOM_ROLES) throw new HttpError(413, 'This list is full. Remove old entries first.', 'too_many');
    saved = { id: id || newId('r'), name, perms, createdAt: before?.createdAt || now, updatedAt: now };
    return id ? list.map(r => (r.id === id ? saved! : r)) : [...list, saved!];
  });
  await audit(req, before ? 'user.role_update' : 'user.role_create', { entity: 'role', id: (saved as unknown as CustomRole).id, summary: name, before: before ? (before as CustomRole).perms : undefined, after: perms });
  return { role: saved, roles: await listRoles() };
};

const deleteRole = async (req: Req, input: any) => {
  const id = typeof input?.id === 'string' && CUSTOM_ROLE_ID.test(input.id) ? input.id : '';
  if (!id) throw new HttpError(404, 'Role not found', 'not_found');
  const users = (await listAccounts()).filter(a => a.role === id);
  if (users.length) throw new HttpError(409, `This role is still given to ${users.length} user(s). Give them another role first.`, 'role_in_use');
  let gone: CustomRole | null = null;
  await mutate<CustomRole>('roles', list => { gone = list.find(r => r.id === id) || null; if (!gone) throw new HttpError(404, 'Role not found', 'not_found'); return list.filter(r => r.id !== id); });
  await audit(req, 'user.role_delete', { entity: 'role', id, summary: (gone as unknown as CustomRole).name });
  return { roles: await listRoles() };
};

/* ------------------------------------------------------------------ my work */

const myWork = async (a: StaffActor) => {
  const [tasks, notes, members] = await Promise.all([ownTasks(a), listNotes(), listMembers().catch(() => [])]);
  const ids = new Set(tasks.map(x => x.id));
  const m = members.find(x => x.id === a.user.memberId);
  return { member: m ? { id: m.id, name: m.name, photo: m.photo } : null, tasks, notes: notes.filter(n => ids.has(n.assignmentId)) };
};

const addNote = async (req: Req, a: StaffActor, input: any) => {
  const text = String(typeof input?.text === 'string' ? input.text : '').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim().slice(0, 1000);
  if (text.length < 2) throw new HttpError(400, 'Write the note first.', 'bad_note');
  const task = (await ownTasks(a)).find(x => x.id === input?.id);
  if (!task) throw new HttpError(404, 'Task not found', 'not_found');
  const note: WorkNote = { id: newId('wn'), assignmentId: task.id, uid: a.user.id, memberId: a.user.memberId, name: a.user.name, text, at: new Date().toISOString() };
  await mutate<WorkNote>('notes', list => [note, ...list].slice(0, 5000));
  await audit(req, 'team.assignment_note', { entity: 'assignment', id: task.id, summary: `${task.title}: ${text.slice(0, 120)}` });
  return { note };
};

/** Owner and anyone who sees Assignments: the notes staff added to tasks (newest first). */
export const notesFor = async (assignmentId?: string) => (await listNotes()).filter(n => !assignmentId || n.assignmentId === assignmentId).slice(0, 200);

/* ------------------------------------------------------------------ the module */

export const usersAdmin: AdminModule = {
  prefixes: ['usr_'],
  maxBody: 20_000,
  run: async (req, action, method, body, query) => {
    if (!(await loginsOn())) throw off();
    const get = method === 'GET' || method === 'HEAD';
    const actor = actorOf(req);
    if (action.startsWith('usr_my_')) {
      // Only a staff login linked to a team member has "My work" (the owner sees everything on Assignments)
      const a = actor.kind === 'staff' ? actor : await staffFromRequest(req);
      if (!a) throw new HttpError(404, 'My work is for staff logins linked to a team member.', 'not_staff');
      switch (action) {
        case 'usr_my_work': if (get) return myWork(a); break;
        case 'usr_my_status': if (!get) return { task: await setOwnStatus(req, a, body?.id, body?.status) }; break;
        case 'usr_my_note': if (!get) return addNote(req, a, body); break;
      }
      throw new HttpError(404, 'Not found', 'not_found');
    }
    // Everything else here is the owner's (shared/users.ts: the Users & roles area is never given to a role)
    if (actor.kind !== 'owner') throw new HttpError(403, 'Only the owner can do this.', 'forbidden');
    switch (action) {
      case 'usr_list': if (get) return listUsersData(); break;
      case 'usr_invite': if (!get) return inviteUser(req, body?.user); break;
      case 'usr_save': if (!get) return saveUser(req, body?.user); break;
      case 'usr_status': if (!get) return setStatus(req, body); break;
      case 'usr_reset': if (!get) return resetUser(req, body); break;
      case 'usr_delete': if (!get) return deleteUser(req, body); break;
      case 'usr_sessions': if (get) return { sessions: await sessionsOf(idOf(query.id)) }; break;
      case 'usr_session_end': if (!get) return endSession(req, body); break;
      case 'usr_activity': if (get) return activity(idOf(query.id)); break;
      case 'usr_role_save': if (!get) return saveRole(req, body?.role); break;
      case 'usr_role_delete': if (!get) return deleteRole(req, body); break;
      case 'usr_notes': if (get) return { notes: await notesFor(typeof query.assignment === 'string' ? query.assignment : undefined) }; break;
    }
    throw new HttpError(404, 'Not found', 'not_found');
  },
};

export const usersPublic: PublicModule = {
  actions: [],
  route: async (): Promise<void> => { throw new HttpError(404, 'Not found', 'not_found'); },
};
