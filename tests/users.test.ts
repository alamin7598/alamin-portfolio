/**
 * Users & roles: staff logins, roles and permissions (run with `npm test`).
 * Runs against the file store in a temporary folder shared with the other test files: the site document is put back
 * afterwards, and the login lockout is cleared first (other files fill the overall limit on purpose).
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import admin from '../api/admin.js';
import billing from '../api/billing.js';
import { COOKIE, createFirstPassword, isAdmin, loadAuth, setPassword, signToken } from '../api/_lib/auth.js';
import { deleteDoc, getDoc, putDoc } from '../api/_lib/store.js';
import { listAudit } from '../api/_lib/audit.js';
import { BACKUP_PREFIXES } from '../api/_lib/backup.js';
import { createAssignment, saveMember } from '../api/_lib/team.js';
import { USERS_PATHS } from '../api/_lib/users/store.js';
import {
  ADMIN_EXACT, AREAS, BUILTIN_ROLES, GRANTABLE, cleanPerms, decide, pageAllowed, rolePerms, ruleFor, tabAllowed, type Perms,
} from '../shared/users.js';
import { NAV_GROUPS } from '../src/admin/shell/nav.js';
import { SETTINGS_TABS } from '../src/admin/settings/registry.js';
import { AR, BN } from '../src/admin/i18n/index.js';

/* ---------- a minimal Vercel-style request / response ---------- */
type Out = { status: number; headers: Record<string, string>; body: string; json: any; cookie: string };
let ipSeq = 0;
const call = async (handler: (req: any, res: any) => Promise<unknown>, query: Record<string, string>, opts: { method?: string; body?: unknown; cookie?: string; ip?: string; csrf?: boolean } = {}): Promise<Out> => {
  const out: Out = { status: 200, headers: {}, body: '', json: null, cookie: '' };
  const method = opts.method || (opts.body !== undefined ? 'POST' : 'GET');
  const headers: Record<string, string> = { host: 'example.com', 'user-agent': 'Mozilla/5.0 (X11; Linux x86_64) Chrome/130.0 Safari/537.36' };
  if (opts.cookie) headers.cookie = opts.cookie;
  if (method !== 'GET' && opts.csrf !== false) headers['x-requested-with'] = 'portfolio-admin';
  const req: any = { method, query, headers, socket: { remoteAddress: opts.ip || `10.77.${Math.floor(ipSeq / 250)}.${ipSeq++ % 250}` }, body: opts.body };
  const res: any = {
    statusCode: 200,
    status(c: number) { out.status = c; this.statusCode = c; return this; },
    setHeader(k: string, v: string | string[]) { out.headers[k.toLowerCase()] = Array.isArray(v) ? v.join('\n') : String(v); },
    getHeader(k: string) { return out.headers[k.toLowerCase()]; },
    send(b: unknown) { out.body = b === undefined ? '' : String(b); return this; },
    json(b: unknown) { out.body = JSON.stringify(b); return this; },
    end(b?: unknown) { if (b !== undefined) out.body = String(b); return this; },
    redirect() { return this; }, once() { return this; }, on() { return this; },
  };
  await handler(req, res);
  try { out.json = JSON.parse(out.body); } catch { out.json = null; }
  const m = new RegExp(`${COOKIE}=([^;]*)`).exec(out.headers['set-cookie'] || '');
  out.cookie = m && m[1] ? `${COOKIE}=${m[1]}` : '';
  return out;
};

const SITE = 'config/site.json';
const OWNER_PW = 'a-long-test-password';
let original: unknown = null;
const setFeatures = async (features: Record<string, unknown> | null) => {
  const cur = (await getDoc<any>(SITE))?.data;
  if (original === null) original = cur ?? false;
  const settings = { ...(cur?.settings || {}) };
  if (features) settings.features = features; else delete settings.features;
  await putDoc(SITE, { version: 1, projects: [], ...(cur || {}), settings });
};
const ON = { off: [], v: 3 };
const ownerCookie = async () => {
  const auth = (await loadAuth())!;
  return `${COOKIE}=${await signToken({ v: 1, epoch: auth.epoch, exp: Math.floor(Date.now() / 1000) + 600 })}`;
};

let ownerAuth: unknown = null;
before(async () => {
  // A known owner password for these tests (the owner's record from other files is put back afterwards)
  const cur = await loadAuth();
  ownerAuth = cur;
  if (!cur) await createFirstPassword(OWNER_PW); else await setPassword(OWNER_PW, cur.epoch);
  await deleteDoc('private/ratelimit.json').catch(() => undefined);
  for (const p of Object.values(USERS_PATHS)) await deleteDoc(p).catch(() => undefined);
});
after(async () => {
  if (ownerAuth) await putDoc('private/auth.json', ownerAuth);
  if (original) await putDoc(SITE, original); else if (original === false) await deleteDoc(SITE).catch(() => undefined);
  await deleteDoc('private/ratelimit.json').catch(() => undefined);
});

/** The owner invites someone and the invitee sets their password from the link; returns their session cookie. */
const invite = async (user: Record<string, unknown>, password = 'staff-password-123') => {
  const owner = await ownerCookie();
  const r = await call(admin, { action: 'usr_invite' }, { body: { user }, cookie: owner });
  assert.equal(r.status, 200, r.body);
  const token = new URL(r.json.link).searchParams.get('invite')!;
  const a = await call(admin, { action: 'usr_invite_accept' }, { body: { token, password } });
  assert.equal(a.status, 200, a.body);
  assert.ok(a.cookie, 'signed in after setting the password');
  return { id: r.json.user.id as string, token, link: r.json.link as string, cookie: a.cookie };
};
const login = (email: string, password: string, ip?: string) => call(admin, { action: 'login' }, { body: { email, password }, ip });

/* ------------------------------------------------------------------ the rules (pure) */

test('permission matrix: built-in roles on representative actions', () => {
  const p = (role: string) => rolePerms(role);
  const ok = (role: string, action: string, method = 'GET', endpoint: 'admin' | 'billing' = 'admin') => decide(p(role), endpoint, action, method).ok;
  // Manager: everything except Users & roles, Security & backup, integration keys and Design export
  for (const a of ['tut_programs', 'svc_jobs', 'team_overview', 'team_pay', 'money_reports', 'blog_list', 'calendar', 'audit_list', 'kn_books', 'shop_orders', 'com_campaigns']) assert.ok(ok('manager', a), `manager GET ${a}`);
  assert.ok(ok('manager', 'site_save', 'POST'));
  assert.ok(ok('manager', 'invoices', 'POST', 'billing'));
  for (const a of ['usr_list', 'backup_read', 'backup_write', 'integrations', 'integrations_save', 'hub_wa_save', 'blog_key', 'exp_prompt', 'pay_settings', 'google_connect']) assert.equal(ok('manager', a, a.endsWith('_save') || a.startsWith('backup') ? 'POST' : 'GET'), false, `manager ${a}`);
  // Teacher: Tutoring + Calendar (+ their own account), never fees, money, site saving or other businesses
  for (const a of ['tut_programs', 'students', 'tut_attendance', 'calendar']) assert.ok(ok('teacher', a), `teacher ${a}`);
  assert.ok(ok('teacher', 'tut_attendance_save', 'POST'));
  for (const [a, m] of [['tut_fees', 'GET'], ['tut_fee_pay', 'POST'], ['svc_jobs', 'GET'], ['money_payments', 'GET'], ['site_save', 'POST'], ['team_pay', 'GET'], ['calendar', 'POST'], ['usr_list', 'GET']]) assert.equal(ok('teacher', a, m), false, `teacher ${m} ${a}`);
  assert.equal(ok('teacher', 'list', 'GET', 'billing'), false);
  // Accountant: money, invoices / receipts / quotations, fees, payouts, reports, orders, donations
  for (const a of ['money_payments', 'money_reports', 'tut_fees', 'team_pay', 'shop_orders', 'com_donations']) assert.ok(ok('accountant', a), `accountant ${a}`);
  assert.ok(ok('accountant', 'tut_fee_pay', 'POST'));
  assert.ok(ok('accountant', 'team_payout_save', 'POST'));
  assert.ok(ok('accountant', 'pay', 'POST', 'billing'));
  for (const a of ['tut_programs', 'svc_jobs', 'team_overview', 'blog_list', 'com_campaigns', 'shop_catalog', 'audit_list']) assert.equal(ok('accountant', a), false, `accountant ${a}`);
  assert.equal(ok('accountant', 'site_save', 'POST'), false);
  // Staff: only "My work"
  assert.ok(ok('staff', 'usr_my_work'));
  assert.ok(ok('staff', 'team_assignments'));
  assert.ok(ok('staff', 'team_assignment_status', 'POST'));
  for (const [a, m] of [['team_assignment_save', 'POST'], ['team_overview', 'GET'], ['team_pay', 'GET'], ['students', 'GET'], ['calendar', 'GET'], ['site_save', 'POST'], ['usr_list', 'GET']]) assert.equal(ok('staff', a, m), false, `staff ${m} ${a}`);
  // Every signed-in user: the shell (answered with their own data)
  for (const a of ['site', 'account', 'notifications', 'search', 'whats_new']) assert.ok(ok('staff', a), a);
});

test('unknown actions are owner-only; the owner is never limited', () => {
  for (const role of ['manager', 'teacher', 'accountant', 'staff']) {
    assert.equal(decide(rolePerms(role), 'admin', 'brand_new_action', 'GET').ok, false, role);
    assert.equal(decide(rolePerms(role), 'admin', 'zz_', 'POST').ok, false, role);
  }
  assert.equal(ruleFor('admin', 'something_nobody_mapped'), null);
  assert.ok(decide('all', 'admin', 'something_nobody_mapped', 'POST').ok);
  assert.ok(decide('all', 'admin', 'usr_list', 'GET').ok);
});

test('every action of the admin API is mapped to an area (deny by default stays the exception)', async () => {
  const { readFileSync } = await import('node:fs');
  const path = await import('node:path');
  const src = readFileSync(path.resolve(process.cwd(), 'api/admin.ts'), 'utf8');
  const names = [...new Set([...src.matchAll(/(?<![.\w])action === '([a-z_]+)'/g)].map(m => m[1]))];
  assert.ok(names.length > 60);
  const pre = new Set(['status', 'google_callback', 'setup', 'login', 'logout', 'usr_invite_info', 'usr_invite_accept']);
  assert.deepEqual(names.filter(n => !pre.has(n) && !ruleFor('admin', n)), []);
  const bill = readFileSync(path.resolve(process.cwd(), 'api/billing.ts'), 'utf8');
  for (const m of bill.matchAll(/case '([a-z_]+)':/g)) assert.ok(ruleFor('billing', m[1]), m[1]);
});

test('custom roles: only grantable areas, website at most "view"; pages and settings tabs follow the role', () => {
  const perms = cleanPerms({ tutoring: 'edit', website: 'edit', users: 'edit', security: 'view', integrations: 'edit', export: 'edit', bogus: 'edit', fees: 'yes' });
  assert.deepEqual(perms, { tutoring: 'edit', website: 'view' });
  assert.ok(!GRANTABLE.some(a => ['users', 'security', 'integrations', 'export'].includes(a.id)));
  const teacher = rolePerms('teacher');
  assert.ok(pageAllowed(teacher, 'programs'));
  assert.ok(pageAllowed(teacher, 'calendar'));
  assert.ok(pageAllowed(teacher, 'account'));
  assert.equal(pageAllowed(teacher, 'fees'), false);
  assert.equal(pageAllowed(teacher, 'users'), false);
  assert.equal(pageAllowed(teacher, 'overview'), false);
  assert.ok(tabAllowed(teacher, 'tutoring'));
  assert.equal(tabAllowed(teacher, 'security'), false);
  assert.ok(pageAllowed(teacher, 'settings'), 'the Tutoring settings tab');
  assert.equal(pageAllowed(rolePerms('staff'), 'settings'), false);
  assert.ok(pageAllowed(rolePerms('staff'), 'my-work'));
  assert.equal(pageAllowed('all', 'my-work'), false, 'the owner has no "My work" page');
  for (const t of ['users', 'security', 'integrations', 'design-export']) assert.equal(tabAllowed(rolePerms('manager'), t), false, t);
  assert.ok(tabAllowed(rolePerms('manager'), 'modules'));
  assert.deepEqual(rolePerms('r_000000000000'), {}, 'a deleted role gives nothing');
});

test('every menu page and Settings tab belongs to an area (or is a core page)', () => {
  const core = new Set(['settings']);
  const pages = NAV_GROUPS.flatMap(g => g.items.map(i => i.id)).filter(p => !core.has(p));
  const mapped = new Set(AREAS.flatMap(a => a.pages));
  assert.deepEqual(pages.filter(p => !mapped.has(p)), []);
  const tabs = new Set(AREAS.flatMap(a => a.tabs));
  assert.deepEqual(SETTINGS_TABS.map(t => t.id).filter(t => !tabs.has(t)), []);
  assert.ok(BACKUP_PREFIXES.includes('users/' as never));
  assert.ok(Object.keys(ADMIN_EXACT).length > 50);
});

test('every Users & roles dashboard string has Bangla and Arabic', async () => {
  const { readFileSync, readdirSync } = await import('node:fs');
  const path = await import('node:path');
  const dir = path.resolve(process.cwd(), 'src/admin/users');
  const keys = new Set<string>();
  for (const f of readdirSync(dir).filter(x => /\.tsx?$/.test(x))) for (const m of readFileSync(path.join(dir, f), 'utf8').matchAll(/\bt\('((?:[^'\\]|\\.)+)'/g)) keys.add(m[1].replace(/\\'/g, "'"));
  for (const a of AREAS) { keys.add(a.label); keys.add(a.hint); }
  for (const r of Object.values(BUILTIN_ROLES)) { keys.add(r.label); keys.add(r.hint); }
  assert.ok(keys.size > 40);
  assert.deepEqual([...keys].filter(k => !BN[k]), [], 'Bangla');
  assert.deepEqual([...keys].filter(k => !AR[k]), [], 'Arabic');
});

/* ------------------------------------------------------------------ Staff logins off: exactly as before */

test('Staff logins off: only the owner signs in, staff cookies are refused, the status is unchanged', async () => {
  await setFeatures(ON);
  const t = await invite({ name: 'Off Test', email: 'off@example.com', role: 'manager' });
  await setFeatures(null); // a site saved before phase 3: team.logins counts as off
  const st = await call(admin, { action: 'status' }, { cookie: t.cookie });
  assert.deepEqual(Object.keys(st.json).sort(), ['authed', 'configured', 'setupKeySet', 'setupRequired'], 'no new fields while off');
  assert.equal(st.json.authed, false);
  assert.equal((await call(admin, { action: 'site' }, { cookie: t.cookie })).status, 401);
  // An email in the form is ignored: the owner's password still works, the staff password does not
  assert.equal((await login('off@example.com', 'staff-password-123')).status, 401);
  const o = await login('off@example.com', OWNER_PW);
  assert.equal(o.status, 200);
  assert.ok(await isAdmin({ headers: { cookie: o.cookie } } as any), 'an owner session');
  // The owner's own flow: password login, status, a write with and without the CSRF header
  const owner = await call(admin, { action: 'login' }, { body: { password: OWNER_PW } });
  assert.equal(owner.status, 200);
  const s2 = await call(admin, { action: 'status' }, { cookie: owner.cookie });
  assert.equal(s2.json.authed, true);
  assert.equal(s2.json.user, undefined);
  assert.equal((await call(admin, { action: 'account_save' }, { body: { displayName: 'Al Amin' }, cookie: owner.cookie, csrf: false })).status, 403);
  assert.equal((await call(admin, { action: 'account_save' }, { body: { displayName: 'Al Amin' }, cookie: owner.cookie })).status, 200);
  assert.equal((await call(admin, { action: 'usr_list' }, { cookie: owner.cookie })).status, 404, 'Users & roles actions are off too');
  assert.equal((await call(admin, { action: 'usr_invite_accept' }, { body: { token: t.token, password: 'whatever-123456' } })).status, 404);
  // Wrong owner password still answers as before
  assert.equal((await call(admin, { action: 'login' }, { body: { password: 'nope' } })).json.code, 'bad_password');
});

/* ------------------------------------------------------------------ Staff logins on */

test('a staff token is never the owner session; the owner is unaffected by staff logins', async () => {
  await setFeatures(ON);
  const t = await invite({ name: 'Mira Manager', email: 'mira@example.com', role: 'manager' });
  assert.equal(await isAdmin({ headers: { cookie: t.cookie } } as any), false);
  const st = await call(admin, { action: 'status' }, { cookie: t.cookie });
  assert.equal(st.json.authed, true);
  assert.equal(st.json.staffLogins, true);
  assert.equal(st.json.user.kind, 'staff');
  assert.equal(st.json.user.roleLabel, 'Manager');
  assert.equal(st.json.user.canSaveSite, true);
  const owner = await ownerCookie();
  const os = await call(admin, { action: 'status' }, { cookie: owner });
  assert.equal(os.json.authed, true);
  assert.equal(os.json.user, undefined, 'the owner is the owner, as before');
  assert.equal((await call(admin, { action: 'usr_list' }, { cookie: owner })).status, 200);
  assert.equal((await call(admin, { action: 'backup_meta' }, { cookie: owner })).status, 200);
  // A forged staff token (no session record) is refused
  const forged = `${COOKIE}=${await signToken({ v: 1, uid: t.id, sid: 'ss_000000000000', exp: Math.floor(Date.now() / 1000) + 600 })}`;
  assert.equal((await call(admin, { action: 'site' }, { cookie: forged })).status, 401);
});

test('server enforces roles: 403 with a clear message, site_save only for the owner and managers', async () => {
  await setFeatures(ON);
  const teacher = await invite({ name: 'Tania Teacher', email: 'tania@example.com', role: 'teacher' });
  const acc = await invite({ name: 'Arif Accounts', email: 'arif@example.com', role: 'accountant' });
  const mgr = (await login('mira@example.com', 'staff-password-123')).cookie;
  assert.ok(mgr);
  const site = (await call(admin, { action: 'site' }, { cookie: await ownerCookie() })).json.site;
  const denied = await call(admin, { action: 'site_save' }, { body: { site, baseRev: site.rev }, cookie: teacher.cookie });
  assert.equal(denied.status, 403);
  assert.equal(denied.json.code, 'forbidden');
  assert.match(denied.json.error, /Teacher/);
  assert.equal((await call(admin, { action: 'site_save' }, { body: { site, baseRev: site.rev }, cookie: acc.cookie })).status, 403);
  const saved = await call(admin, { action: 'site_save' }, { body: { site, baseRev: site.rev }, cookie: mgr });
  assert.equal(saved.status, 200, saved.body);
  assert.equal((await call(admin, { action: 'backup_list' }, { cookie: mgr })).status, 403);
  assert.equal((await call(admin, { action: 'integrations' }, { cookie: mgr })).status, 403);
  assert.equal((await call(admin, { action: 'usr_list' }, { cookie: mgr })).status, 403);
  assert.equal((await call(admin, { action: 'made_up_action' }, { cookie: mgr })).json.error, 'Only the owner can do this.');
  // Teacher: tutoring yes, billing / money no; Accountant the other way round
  assert.equal((await call(admin, { action: 'tut_programs' }, { cookie: teacher.cookie })).status, 200);
  assert.equal((await call(admin, { action: 'money_payments' }, { cookie: teacher.cookie })).status, 403);
  assert.equal((await call(billing, { action: 'list' }, { cookie: teacher.cookie })).status, 403);
  assert.equal((await call(billing, { action: 'list' }, { cookie: acc.cookie })).status, 200);
  assert.equal((await call(admin, { action: 'money_payments' }, { cookie: acc.cookie })).status, 200);
  assert.equal((await call(admin, { action: 'tut_programs' }, { cookie: acc.cookie })).status, 403);
  // A teacher's copy of the site leaves out the owner-only settings; the manager's is whole (they save it)
  const ts = (await call(admin, { action: 'site' }, { cookie: teacher.cookie })).json.site;
  assert.equal(ts.settings.team, undefined);
  assert.equal(ts.settings.notify, undefined);
  // Their own account, not the owner's
  const acct = (await call(admin, { action: 'account' }, { cookie: teacher.cookie })).json.account;
  assert.equal(acct.displayName, 'Tania Teacher');
  assert.equal(acct.role, 'Teacher');
});

test('CSRF header is still required for staff writes', async () => {
  await setFeatures(ON);
  const t = (await login('tania@example.com', 'staff-password-123')).cookie;
  const r = await call(admin, { action: 'tut_attendance_save' }, { body: { marks: [] }, cookie: t, csrf: false });
  assert.equal(r.status, 403);
  assert.equal(r.json.code, 'csrf');
  assert.equal((await call(admin, { action: 'usr_invite_accept' }, { body: { token: 'x'.repeat(43), password: 'abcdefghijkl' }, csrf: false })).json.code, 'csrf');
});

test('invite link: single use, expires, and the old links end when a new one is made', async () => {
  await setFeatures(ON);
  const owner = await ownerCookie();
  const r = await call(admin, { action: 'usr_invite' }, { body: { user: { name: 'Sami Staff', email: 'Sami@Example.com', role: 'staff' } }, cookie: owner });
  assert.equal(r.status, 200, r.body);
  assert.equal(r.json.user.email, 'sami@example.com');
  assert.equal(r.json.user.hasPassword, false);
  assert.equal(r.json.emailed, false, 'no email set up: the owner shares the link');
  assert.match(r.json.link, /^https:\/\/example\.com\/index\.html\?invite=[A-Za-z0-9_-]{43}#admin$/);
  const token = new URL(r.json.link).searchParams.get('invite')!;
  // Only the hash of the token is stored
  assert.ok(!JSON.stringify((await getDoc(USERS_PATHS.invites))!.data).includes(token));
  assert.equal((await call(admin, { action: 'usr_invite_info' }, { body: { token } })).json.name, 'Sami Staff');
  assert.equal((await call(admin, { action: 'usr_invite_accept' }, { body: { token, password: 'short' } })).json.code, 'weak_password');
  const ok = await call(admin, { action: 'usr_invite_accept' }, { body: { token, password: 'sami-password-123' } });
  assert.equal(ok.status, 200);
  const again = await call(admin, { action: 'usr_invite_accept' }, { body: { token, password: 'another-password-1' } });
  assert.equal(again.status, 410);
  assert.equal(again.json.code, 'invite_invalid');
  assert.equal((await login('sami@example.com', 'sami-password-123')).status, 200);
  assert.equal((await login('sami@example.com', 'another-password-1')).status, 401);
  // Reset: the password stops working, sessions end, a new link; the previous unused link dies
  const reset = await call(admin, { action: 'usr_reset' }, { body: { id: r.json.user.id }, cookie: owner });
  const reset2 = await call(admin, { action: 'usr_reset' }, { body: { id: r.json.user.id }, cookie: owner });
  const t1 = new URL(reset.json.link).searchParams.get('invite')!;
  const t2 = new URL(reset2.json.link).searchParams.get('invite')!;
  assert.equal((await call(admin, { action: 'site' }, { cookie: ok.cookie })).status, 401, 'sessions ended by the reset');
  assert.equal((await login('sami@example.com', 'sami-password-123')).status, 401);
  assert.equal((await call(admin, { action: 'usr_invite_accept' }, { body: { token: t1, password: 'sami-password-456' } })).status, 410);
  // An expired link
  const inv = (await getDoc<any>(USERS_PATHS.invites))!.data;
  await putDoc(USERS_PATHS.invites, { items: inv.items.map((i: any) => (i.uid === r.json.user.id && !i.usedAt ? { ...i, exp: Date.now() - 1000 } : i)) });
  assert.equal((await call(admin, { action: 'usr_invite_accept' }, { body: { token: t2, password: 'sami-password-456' } })).status, 410);
  const fresh = await call(admin, { action: 'usr_reset' }, { body: { id: r.json.user.id }, cookie: owner });
  const t3 = new URL(fresh.json.link).searchParams.get('invite')!;
  assert.equal((await call(admin, { action: 'usr_invite_accept' }, { body: { token: t3, password: 'sami-password-456' } })).status, 200);
  assert.equal((await login('sami@example.com', 'sami-password-456')).status, 200);
  // Validation
  assert.equal((await call(admin, { action: 'usr_invite' }, { body: { user: { name: 'Dup', email: 'sami@example.com', role: 'staff' } }, cookie: owner })).json.code, 'email_taken');
  assert.equal((await call(admin, { action: 'usr_invite' }, { body: { user: { name: 'X', email: 'nope', role: 'staff' } }, cookie: owner })).status, 400);
  assert.equal((await call(admin, { action: 'usr_invite' }, { body: { user: { name: 'Owner', email: 'o@example.com', role: 'owner' } }, cookie: owner })).json.code, 'bad_role', 'nobody can be made owner');
});

test('lockout per account: 6 wrong passwords lock that login even from new addresses', async () => {
  await setFeatures(ON);
  for (let i = 0; i < 6; i++) assert.equal((await login('arif@example.com', `wrong-${i}`, `10.88.0.${i + 1}`)).status, 401);
  const locked = await login('arif@example.com', 'staff-password-123', '10.88.0.99');
  assert.equal(locked.status, 429);
  assert.equal(locked.json.code, 'locked');
  // Other accounts are not locked
  assert.equal((await login('tania@example.com', 'staff-password-123', '10.88.0.98')).status, 200);
  // The failed attempts show in the user's sign-in history
  const act = await call(admin, { action: 'usr_activity', id: (await call(admin, { action: 'usr_list' }, { cookie: await ownerCookie() })).json.users.find((u: any) => u.email === 'arif@example.com').id }, { cookie: await ownerCookie() });
  assert.ok(act.json.signIns.filter((s: any) => !s.ok).length >= 6);
  await deleteDoc(USERS_PATHS.fails);
});

test('a disabled user is blocked at once (sessions end) and can be enabled again', async () => {
  await setFeatures(ON);
  const owner = await ownerCookie();
  const cookie = (await login('tania@example.com', 'staff-password-123')).cookie;
  const id = (await call(admin, { action: 'usr_list' }, { cookie: owner })).json.users.find((u: any) => u.email === 'tania@example.com').id;
  assert.equal((await call(admin, { action: 'usr_sessions', id }, { cookie: owner })).json.sessions.length >= 1, true);
  await call(admin, { action: 'usr_status' }, { body: { id, status: 'disabled' }, cookie: owner });
  assert.equal((await call(admin, { action: 'tut_programs' }, { cookie })).status, 401);
  assert.equal((await call(admin, { action: 'usr_sessions', id }, { cookie: owner })).json.sessions.length, 0);
  const l = await login('tania@example.com', 'staff-password-123');
  assert.equal(l.status, 403);
  assert.equal(l.json.code, 'disabled');
  await call(admin, { action: 'usr_status' }, { body: { id, status: 'active' }, cookie: owner });
  assert.equal((await login('tania@example.com', 'staff-password-123')).status, 200);
  // Changing the role ends the sessions too (the new rights apply at the next sign-in)
  const c2 = (await login('tania@example.com', 'staff-password-123')).cookie;
  await call(admin, { action: 'usr_save' }, { body: { user: { id, name: 'Tania Teacher', email: 'tania@example.com', role: 'accountant' } }, cookie: owner });
  assert.equal((await call(admin, { action: 'site' }, { cookie: c2 })).status, 401);
  await call(admin, { action: 'usr_save' }, { body: { user: { id, name: 'Tania Teacher', email: 'tania@example.com', role: 'teacher' } }, cookie: owner });
});

test('custom roles: per-area view / edit, enforced by the server; a role in use cannot be deleted', async () => {
  await setFeatures(ON);
  const owner = await ownerCookie();
  const r = await call(admin, { action: 'usr_role_save' }, { body: { role: { name: 'Blog writer', perms: { marketing: 'edit', services: 'view', users: 'edit' } } }, cookie: owner });
  assert.equal(r.status, 200, r.body);
  assert.deepEqual(r.json.role.perms, { marketing: 'edit', services: 'view' });
  const w = await invite({ name: 'Wahid Writer', email: 'wahid@example.com', role: r.json.role.id });
  assert.equal((await call(admin, { action: 'blog_list' }, { cookie: w.cookie })).status, 200);
  assert.equal((await call(admin, { action: 'svc_jobs' }, { cookie: w.cookie })).status, 200);
  assert.equal((await call(admin, { action: 'svc_job_save' }, { body: { job: {} }, cookie: w.cookie })).status, 403);
  assert.equal((await call(admin, { action: 'tut_programs' }, { cookie: w.cookie })).status, 403);
  assert.equal((await call(admin, { action: 'usr_role_delete' }, { body: { id: r.json.role.id }, cookie: owner })).json.code, 'role_in_use');
  assert.equal((await call(admin, { action: 'usr_role_save' }, { body: { role: { name: 'Manager', perms: { marketing: 'view' } } }, cookie: owner })).json.code, 'name_taken');
  assert.equal((await call(admin, { action: 'usr_role_save' }, { body: { role: { name: 'Empty', perms: {} } }, cookie: owner })).json.code, 'no_perms');
});

test('staff "My work": only their own assignments, without pay; status and notes on their own tasks only', async () => {
  await setFeatures(ON);
  const owner = await ownerCookie();
  const me = await saveMember(null, { name: 'Rafi Helper', phone: '01700000001' });
  const other = await saveMember(null, { name: 'Other Person', phone: '01700000002' });
  const mine = (await createAssignment(null, { memberId: me.id, title: 'Fix the router', amount: 50000, currency: 'BDT' })).assignment;
  const theirs = (await createAssignment(null, { memberId: other.id, title: 'Secret task', amount: 90000, currency: 'BDT' })).assignment;
  const s = await invite({ name: 'Rafi Helper', email: 'rafi@example.com', role: 'staff', memberId: me.id });
  // The same member cannot get a second login
  assert.equal((await call(admin, { action: 'usr_invite' }, { body: { user: { name: 'Rafi 2', email: 'rafi2@example.com', role: 'staff', memberId: me.id } }, cookie: owner })).json.code, 'member_taken');
  const list = await call(admin, { action: 'team_assignments' }, { cookie: s.cookie });
  assert.equal(list.status, 200);
  assert.deepEqual(list.json.assignments.map((a: any) => a.id), [mine.id]);
  assert.equal(list.json.assignments[0].amount, 0, 'no pay');
  assert.deepEqual(list.json.members.map((m: any) => m.id), [me.id]);
  assert.ok(!list.body.includes('Secret task'));
  assert.ok(!list.body.includes('01700000002'));
  const work = await call(admin, { action: 'usr_my_work' }, { cookie: s.cookie });
  assert.deepEqual(work.json.tasks.map((a: any) => a.id), [mine.id]);
  assert.equal(work.json.tasks[0].amount, undefined);
  // Status: own task yes; someone else's no; "cancelled" no
  assert.equal((await call(admin, { action: 'usr_my_status' }, { body: { id: mine.id, status: 'in_progress' }, cookie: s.cookie })).json.task.status, 'in_progress');
  assert.equal((await call(admin, { action: 'team_assignment_status' }, { body: { id: theirs.id, status: 'done' }, cookie: s.cookie })).status, 404);
  assert.equal((await call(admin, { action: 'usr_my_status' }, { body: { id: mine.id, status: 'cancelled' }, cookie: s.cookie })).status, 400);
  assert.equal((await call(admin, { action: 'team_assignment_status' }, { body: { id: mine.id, status: 'done' }, cookie: s.cookie })).json.assignment.status, 'done');
  // Notes
  const n = await call(admin, { action: 'usr_my_note' }, { body: { id: mine.id, text: 'Replaced the cable, works now.' }, cookie: s.cookie });
  assert.equal(n.status, 200);
  assert.equal((await call(admin, { action: 'usr_my_note' }, { body: { id: theirs.id, text: 'Sneaky' }, cookie: s.cookie })).status, 404);
  assert.equal((await call(admin, { action: 'usr_my_work' }, { cookie: s.cookie })).json.notes[0].text, 'Replaced the cable, works now.');
  // Never pay, members, or other areas
  for (const a of ['team_pay', 'team_overview', 'team_list', 'students', 'calendar', 'money_payments', 'bookings']) assert.equal((await call(admin, { action: a }, { cookie: s.cookie })).status, 403, a);
  assert.equal((await call(admin, { action: 'team_assignment_save' }, { body: { assignment: { memberId: me.id, title: 'x' } }, cookie: s.cookie })).status, 403);
  // The owner sees the notes; the audit log names the staff member
  assert.equal((await call(admin, { action: 'usr_notes', assignment: mine.id }, { cookie: owner })).json.notes.length, 1);
  const log = await listAudit({ who: 'Rafi Helper · Staff' });
  assert.ok(log.rows.some(e => e.action === 'team.assignment_note'), 'note audited');
  assert.ok(log.rows.some(e => e.action === 'team.assignment_status'), 'status audited');
  assert.ok(log.rows.some(e => e.action === 'auth.password_set'));
  // Owner actions stay "owner"
  const ownerLog = await listAudit({ action: 'user.invite' });
  assert.ok(ownerLog.rows.every(e => e.who === 'owner'));
});

test('staff bell and search show only what the role may open; the owner\'s "read" marker is untouched', async () => {
  await setFeatures(ON);
  const s = (await login('rafi@example.com', 'staff-password-123')).cookie;
  const before = (await getDoc<any>('private/notifications-seen.json'))?.data;
  const feed = await call(admin, { action: 'notifications' }, { cookie: s });
  assert.equal(feed.status, 200);
  assert.ok(feed.json.items.every((i: any) => i.page === 'my-work'), 'staff sees no client, student or invoice events');
  await call(admin, { action: 'notifications_read' }, { body: {}, cookie: s });
  assert.deepEqual((await getDoc<any>('private/notifications-seen.json'))?.data, before);
  const search = await call(admin, { action: 'search', q: 'client' }, { cookie: s });
  assert.deepEqual(search.json.groups, []);
});

/* ------------------------------------------------------------------ review fixes */

test('portal actions follow their own area: fee claims need Fees, courses need the Store', () => {
  const teacher = rolePerms('teacher');
  const accountant = rolePerms('accountant');
  assert.equal(decide(teacher, 'admin', 'portal_claim_verify', 'POST').ok, false, 'a Teacher cannot record fee payments');
  assert.equal(decide(accountant, 'admin', 'portal_claim_verify', 'POST').ok, true, 'an Accountant can');
  assert.equal(decide(accountant, 'admin', 'portal_claims', 'GET').ok, true);
  const storeEditor = { store: 'edit' } as const;
  assert.equal(decide(storeEditor, 'admin', 'portal_course_save', 'POST').ok, true, 'a Store editor manages online courses');
  assert.equal(decide(storeEditor, 'admin', 'portal_courses', 'GET').ok, true);
  assert.equal(decide(teacher, 'admin', 'portal_link_create', 'POST').ok, true, 'portal links stay with Tutoring');
});

test('Team access without Pay & payouts: no pay terms or amounts, and a save keeps the pay terms', async () => {
  await setFeatures(ON);
  const owner = await ownerCookie();
  const m = await call(admin, { action: 'team_member_save' }, { body: { member: { name: 'Paid Person', pay: { types: ['salary'], currency: 'BDT', salary: 25_000_00 } } }, cookie: owner });
  assert.equal(m.status, 200, m.body);
  const id = m.json.member.id;
  const role = await call(admin, { action: 'usr_role_save' }, { body: { role: { name: 'Team editor', perms: { team: 'edit' } } }, cookie: owner });
  const s = await invite({ name: 'Tahmid Team', email: 'tahmid@example.com', role: role.json.role.id });
  const ov = await call(admin, { action: 'team_overview' }, { cookie: s.cookie });
  assert.equal(ov.status, 200, ov.body);
  const seen = ov.json.members.find((x: any) => x.id === id);
  assert.equal(seen.pay.salary, 0, 'salary hidden');
  assert.equal(seen.due, undefined, 'amount due hidden');
  const save = await call(admin, { action: 'team_member_save' }, { body: { member: { id, name: 'Paid Person Renamed', pay: { types: ['salary'], currency: 'BDT', salary: 1 } } }, cookie: s.cookie });
  assert.equal(save.status, 200, save.body);
  const after = (await call(admin, { action: 'team_overview' }, { cookie: owner })).json.members.find((x: any) => x.id === id);
  assert.equal(after.name, 'Paid Person Renamed');
  assert.equal(after.pay.salary, 25_000_00, 'pay terms unchanged by someone without payout rights');
});
