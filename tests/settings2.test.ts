/**
 * Settings Control Center (phase 1): maintenance mode on every public route, the owner's view cookie, notification
 * filtering (bell, email, WhatsApp), AI-agent switches, legal pages and the cleaning of every new setting.
 * Runs against the file store in a temporary folder (see scripts/run-tests.mjs).
 */
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import blog from '../api/blog.js';
import site from '../api/site.js';
import mcp from '../api/mcp.js';
import admin from '../api/admin.js';
import { COOKIE, VIEW_COOKIE, createFirstPassword, isAdmin, isAdminViewer, loadAuth, signToken } from '../api/_lib/auth.js';
import { getDoc, putDoc } from '../api/_lib/store.js';
import { bellFilter } from '../api/_lib/notifications.js';
import { ownerAlertOn } from '../api/_lib/notify.js';
import { maintenanceHtml } from '../api/_lib/maintenance.js';
import { pageMarkdown, loadAgentData } from '../api/_lib/agent.js';
import {
  CALL_MAX, MAINTENANCE_DEFAULT, NOTE_KIND_EVENT, agentsOf, callHref, callMenuOf, cleanCallMenu, cleanControlSettings, cleanMaintenance,
  cleanNotify, notifyOn, robotsTxt,
} from '../shared/controls.js';
import { builtInLegalText, cleanLegal, customLegal, legalBlocks, textToBlocks } from '../shared/legal.js';
import { BUILTIN, COMING, LATER_CARDS, OLD_PAGE_TAB, SETTINGS_GROUPS, SETTINGS_SECTIONS, SETTINGS_TABS, normalizeSettingsTab } from '../src/admin/settings/registry.js';
import { AR, BN } from '../src/admin/i18n/index.js';

/* ---------- a minimal Vercel-style request / response ---------- */
type Out = { status: number; headers: Record<string, string>; body: string };
const call = async (handler: (req: any, res: any) => Promise<unknown>, query: Record<string, string>, opts: { method?: string; body?: unknown; headers?: Record<string, string> } = {}): Promise<Out> => {
  const out: Out = { status: 200, headers: {}, body: '' };
  const req: any = { method: opts.method || 'GET', query, headers: { host: 'example.com', ...(opts.headers || {}) }, socket: { remoteAddress: '10.9.0.' + Math.floor(Math.random() * 250) }, body: opts.body };
  const res: any = {
    statusCode: 200,
    status(c: number) { out.status = c; this.statusCode = c; return this; },
    setHeader(k: string, v: string | string[]) { out.headers[k.toLowerCase()] = Array.isArray(v) ? v.join('\n') : String(v); },
    getHeader(k: string) { return out.headers[k.toLowerCase()]; },
    hasHeader(k: string) { return k.toLowerCase() in out.headers; },
    send(b: unknown) { out.body = b === undefined ? '' : String(b); return this; },
    json(b: unknown) { out.body = JSON.stringify(b); return this; },
    end(b?: unknown) { if (b !== undefined) out.body = String(b); if (out.status === 200 && this.statusCode !== 200) out.status = this.statusCode; return this; },
    redirect() { return this; },
    once() { return this; },
    on() { return this; },
  };
  await handler(req, res);
  if (res.statusCode !== out.status && res.statusCode !== 200) out.status = res.statusCode;
  return out;
};

const SITE = 'config/site.json';
let original: unknown = null;
const setSettings = async (settings: Record<string, unknown>) => {
  const cur = (await getDoc<any>(SITE))?.data;
  if (original === null) original = cur ?? false;
  await putDoc(SITE, { version: 1, projects: [], ...(cur || {}), settings: { email: 'me@example.com', phone: '+8801711111111', ...settings } });
};
after(async () => { if (original) await putDoc(SITE, original); });

const cookies = async () => {
  if (!(await loadAuth())) await createFirstPassword('a-long-test-password');
  const auth = (await loadAuth())!;
  const exp = Math.floor(Date.now() / 1000) + 600;
  return {
    admin: `${COOKIE}=${await signToken({ v: 1, epoch: auth.epoch, exp })}`,
    view: `${VIEW_COOKIE}=${await signToken({ v: 1, epoch: auth.epoch, exp, use: 'view' })}`,
    oldView: `${VIEW_COOKIE}=${await signToken({ v: 1, epoch: auth.epoch - 1, exp, use: 'view' })}`,
  };
};

/* ---------------------------------------------------------------- maintenance */

test('maintenance on: public pages answer 503 "Back soon" with Retry-After, in the visitor\'s language', async () => {
  await setSettings({ maintenance: { on: true, message: { en: 'Polishing the <site>.', bn: '', ar: '' } } });
  for (const q of [{ action: 'site', p: 'home' }, { action: 'site', p: 'about' }, { action: 'page' }, { action: 'landing', slug: 'any-offer' }]) {
    const r = await call(blog, q);
    assert.equal(r.status, 503, JSON.stringify(q));
    assert.equal(r.headers['retry-after'], '3600');
    assert.match(r.headers['cache-control'], /no-store/);
    assert.match(r.body, /Back soon/);
    assert.match(r.body, /Polishing the &lt;site&gt;\./, 'the owner\'s message, escaped');
    assert.match(r.body, new RegExp(MAINTENANCE_DEFAULT.bn.slice(0, 20)), 'an empty language falls back to the built-in text');
    assert.match(r.body, /location\.replace\('\/index\.html'\+location\.hash\)/, '/#admin still opens the dashboard');
  }
  const bn = await call(blog, { action: 'site', p: 'home', lang: 'bn' });
  assert.match(bn.body, /<html lang="bn"/);
  const ar = await call(blog, { action: 'site', p: 'home' }, { headers: { 'accept-language': 'ar-QA,ar;q=0.9' } });
  assert.match(ar.body, /<html lang="ar" dir="rtl"/);
  const md = await call(blog, { action: 'md', p: 'about' });
  assert.equal(md.status, 503);
  assert.match(md.headers['content-type'], /markdown/);
  const head = await call(blog, { action: 'site', p: 'home' }, { method: 'HEAD' });
  assert.equal(head.status, 503);
  assert.equal(head.body, '');
});

test('maintenance on: robots.txt, the sitemap, RSS and llms.txt stay reachable', async () => {
  await setSettings({ maintenance: { on: true, message: { en: '', bn: '', ar: '' } } });
  assert.equal((await call(blog, { action: 'robots' })).status, 200);
  assert.equal((await call(blog, { action: 'sitemap' })).status, 200);
  assert.equal((await call(blog, { action: 'llms' })).status, 200);
  assert.notEqual((await call(blog, { action: 'rss' })).status, 503);
});

test('maintenance on: the signed-in owner (view cookie or session) sees the site, never from a shared cache', async () => {
  await setSettings({ maintenance: { on: true, message: { en: '', bn: '', ar: '' } } });
  const c = await cookies();
  for (const cookie of [c.view, c.admin]) {
    const r = await call(blog, { action: 'md', p: 'about' }, { headers: { cookie } });
    assert.equal(r.status, 200, cookie.split('=')[0]);
    assert.equal(r.headers['cache-control'], 'private, no-store');
  }
  assert.equal((await call(blog, { action: 'md', p: 'about' }, { headers: { cookie: c.oldView } })).status, 503, 'a cookie from before a password change is refused');
  assert.equal((await call(blog, { action: 'md', p: 'about' }, { headers: { cookie: `${VIEW_COOKIE}=forged.token` } })).status, 503);
});

test('the view cookie is never an admin session', async () => {
  const c = await cookies();
  const req = (cookie: string) => ({ headers: { cookie } }) as any;
  assert.equal(await isAdmin(req(c.view.replace(VIEW_COOKIE, COOKIE))), false, 'a view token in the session cookie');
  assert.equal(await isAdmin(req(c.admin)), true);
  assert.equal(await isAdminViewer(req(c.view)), true);
  assert.equal(await isAdminViewer(req(c.admin.replace(COOKIE, VIEW_COOKIE))), false, 'a session token in the view cookie');
});

test('maintenance: the app data (api/site) tells visitors, not the owner; nothing is shared-cached', async () => {
  await setSettings({ maintenance: { on: true, message: { en: 'Back at 6 pm', bn: '', ar: '' } }, notify: { off: ['booking.email'] }, setup: { done: ['legal'] } });
  const v = await call(site, {});
  const j = JSON.parse(v.body);
  assert.equal(j.site, null);
  assert.equal(j.maintenance.message.en, 'Back at 6 pm');
  assert.match(v.headers['cache-control'], /no-store/);
  const o = await call(site, {}, { headers: { cookie: (await cookies()).admin } });
  const jo = JSON.parse(o.body);
  assert.ok(jo.site, 'the owner gets the site');
  assert.equal(jo.maintenance, undefined);
  assert.equal(o.headers['cache-control'], 'private, no-store');
  assert.equal(jo.site.settings.notify, undefined, 'the owner\'s alert choices are not public');
  assert.equal(jo.site.settings.setup, undefined);
});

test('maintenance off: pages render as usual and are cacheable again', async () => {
  await setSettings({ maintenance: { on: false, message: { en: 'x', bn: '', ar: '' } } });
  const r = await call(blog, { action: 'md', p: 'about' });
  assert.equal(r.status, 200);
  assert.doesNotMatch(r.headers['cache-control'], /private/);
  const s = await call(site, {});
  assert.ok(JSON.parse(s.body).site);
  assert.match(s.headers['cache-control'], /no-cache/);
});

test('the "Back soon" page shows every language and escapes the name', () => {
  const html = maintenanceHtml({ on: true, message: { en: 'Soon', bn: 'শিগগির', ar: 'قريبًا' } }, 'en', 'A <b>');
  assert.match(html, /<h1>Back soon<\/h1>/);
  assert.match(html, /lang="bn"/);
  assert.match(html, /dir="rtl"/);
  assert.match(html, /A &lt;b&gt;/);
  assert.equal((html.match(/<h1[\s>]/g) || []).length, 1);
});

/* ---------------------------------------------------------------- notifications */

test('notify: every alert is on by default; switched-off pairs are kept, unknown ones dropped', () => {
  assert.equal(notifyOn(undefined, 'booking', 'email'), true);
  assert.equal(notifyOn({ notify: { off: ['booking.email'] } }, 'booking', 'email'), false);
  assert.equal(notifyOn({ notify: { off: ['booking.email'] } }, 'booking', 'bell'), true);
  assert.equal(notifyOn({}, 'overdue', 'whatsapp'), false, 'a channel the event does not have');
  assert.deepEqual(cleanNotify({ off: ['booking.email', 'booking.email', 'nope.bell', 'overdue.whatsapp', 7] }), { off: ['booking.email'] });
  assert.deepEqual(cleanNotify('junk'), { off: [] });
});

test('notify: the bell feed leaves out events whose bell is off and keeps unknown kinds', () => {
  const items = [{ kind: 'booking' }, { kind: 'lead' }, { kind: 'quote_accepted' }, { kind: 'booking_payment' }, { kind: 'something_new' }];
  const kept = bellFilter(items, { notify: { off: ['lead.bell', 'payment.bell'] } }).map(i => i.kind);
  assert.deepEqual(kept, ['booking', 'quote_accepted', 'something_new']);
  assert.equal(bellFilter(items, undefined).length, items.length);
  for (const k of ['booking', 'booking_payment', 'lead', 'review', 'overdue', 'payment', 'quote_accepted']) assert.ok(NOTE_KIND_EVENT[k], `bell kind ${k} has an event`);
});

test('notify: owner email and WhatsApp alerts follow the stored settings', async () => {
  await setSettings({ notify: { off: ['lead.email', 'booking.whatsapp'] } });
  assert.equal(await ownerAlertOn('lead', 'email'), false);
  assert.equal(await ownerAlertOn('lead', 'whatsapp'), true);
  assert.equal(await ownerAlertOn('booking', 'whatsapp'), false);
  assert.equal(await ownerAlertOn('booking', 'email'), true);
  await setSettings({ notify: { off: [] } });
  assert.equal(await ownerAlertOn('lead', 'email'), true);
});

/* ---------------------------------------------------------------- AI agents */

test('agents: llms.txt and the MCP server switch off; robots.txt carries the training signal', async () => {
  await setSettings({ agents: { llms: false, mcp: false, aiTrain: true } });
  assert.equal((await call(blog, { action: 'llms' })).status, 404);
  assert.equal((await call(mcp, { action: 'card' })).status, 404);
  assert.equal((await call(mcp, {}, { method: 'POST', body: { jsonrpc: '2.0', id: 1, method: 'ping' } })).status, 404);
  const robots = await call(blog, { action: 'robots' });
  assert.match(robots.body, /ai-train=yes/);
  assert.match(robots.body, /Sitemap: https:\/\/example\.com\/sitemap\.xml/);

  await setSettings({ agents: { llms: true, mcp: true } });
  const l = await call(blog, { action: 'llms' });
  assert.equal(l.status, 200);
  assert.match(l.body, /MCP server card/);
  assert.equal((await call(mcp, { action: 'card' })).status, 200);
  assert.match((await call(blog, { action: 'robots' })).body, /ai-train=no/);
  assert.deepEqual(agentsOf(undefined), { llms: true, mcp: true, aiTrain: false }, 'defaults: on, no training');
  assert.match(robotsTxt('https://x.example', null), /Content-Signal: search=yes, ai-input=yes, ai-train=no/);
});

/* ---------------------------------------------------------------- legal pages */

test('legal: the owner\'s text per language, else the built-in text', async () => {
  const blocks = textToBlocks('Intro line\none.\n\n## Who we are\nWe teach.\n\nSecond para.\n# Data\n  \nNone kept.');
  assert.deepEqual(blocks, [{ h: '', p: ['Intro line one.'] }, { h: 'Who we are', p: ['We teach.', 'Second para.'] }, { h: 'Data', p: ['None kept.'] }]);
  const s = { legal: { privacy: { en: '## Ours\nOur own words.', bn: '', ar: '' }, terms: { en: '', bn: '', ar: '' }, updated: '2026-12-01' } };
  assert.equal(legalBlocks(s, 'privacy', 'en')[0].h, 'Ours');
  assert.notEqual(legalBlocks(s, 'privacy', 'bn')[0].h, 'Ours', 'Bangla still uses the built-in text');
  assert.equal(customLegal(s, 'terms', 'en'), '');
  assert.ok(builtInLegalText('terms', 'ar').startsWith('## '));

  await setSettings(s);
  const md = pageMarkdown('https://x.example', 'privacy', await loadAgentData(), [], 'en');
  assert.match(md.body, /## Ours\n\nOur own words\./);
  assert.match(md.body, /1 December 2026/, 'the owner\'s date');
  assert.doesNotMatch(pageMarkdown('https://x.example', 'terms', await loadAgentData(), [], 'en').body, /Our own words/);
});

test('legal: cleaned (size, control characters, date format)', () => {
  const c = cleanLegal({ privacy: { en: 'a\u0007b\r\nc', bn: 5, ar: 'x'.repeat(50_000) }, terms: null, updated: 'tomorrow' });
  assert.equal(c.privacy.en, 'ab\nc');
  assert.equal(c.privacy.bn, '');
  assert.equal(c.privacy.ar.length, 40_000);
  assert.deepEqual(c.terms, { en: '', bn: '', ar: '' });
  assert.equal(c.updated, undefined);
});

/* ---------------------------------------------------------------- the other cleaners */

test('call menu: known types, cleaned numbers, rows kept while typed, at most CALL_MAX', () => {
  const rows = cleanCallMenu([
    { id: 'a', label: 'Office', type: 'phone', value: '+880 1711-111 111' },
    { id: 'a', label: 'Same id', type: 'whatsapp', value: '01711111111' },
    { id: 'b', label: 'TG', type: 'telegram', value: '@al_amin' },
    { id: 'c', label: 'Draft', type: 'evil', value: '' },
    'junk',
  ]);
  assert.deepEqual(rows.map(r => [r.id, r.type, r.value]), [['a', 'phone', '+8801711111111'], ['ax', 'whatsapp', '01711111111'], ['b', 'telegram', 'al_amin'], ['c', 'phone', '']]);
  assert.equal(callMenuOf({ callMenu: rows }).length, 3, 'the empty row is not shown on the website');
  assert.equal(cleanCallMenu(Array.from({ length: 20 }, (_, i) => ({ id: `x${i}`, type: 'phone', value: '+8801711111111' }))).length, CALL_MAX);
  assert.equal(callHref(rows[0]), 'tel:+8801711111111');
  assert.equal(callHref(rows[1]), 'https://wa.me/01711111111');
  assert.equal(callHref(rows[2]), 'https://t.me/al_amin');
});

test('maintenance keeps the moment it was switched on; off forgets it', () => {
  const on1 = cleanMaintenance({ on: true, message: { en: 'a'.repeat(900) } });
  assert.ok(on1.since && Date.parse(on1.since) > 0);
  assert.equal(on1.message.en.length, 600);
  assert.equal(on1.message.bn, '');
  const on2 = cleanMaintenance({ on: true, since: '2000-01-01T00:00:00.000Z' }, on1);
  assert.equal(on2.since, on1.since, 'a browser cannot move the start');
  assert.equal(cleanMaintenance({ on: false }, on1).since, undefined);
  assert.equal(cleanMaintenance({ on: 'yes' }).on, false);
});

test('site_save cleans the Control Center settings', async () => {
  await setSettings({});
  const c = await cookies();
  const cur = (await getDoc<any>(SITE))!.data;
  const body = { site: { ...cur, version: 1, projects: cur.projects || [], settings: {
    ...cur.settings, profileName: 'Al Amin\u0000', profileTitle: { en: 'Teacher', bn: 7 }, brandName: 'x'.repeat(200),
    callMenu: [{ id: 'q', type: 'viber', value: '+971 50 123 4567', label: 'Viber' }], notify: { off: ['lead.bell', 'hack'] },
    maintenance: { on: true, message: { en: 'Hi' } }, agents: { llms: 'no', mcp: false }, setup: { done: ['legal', 'everything'] },
    legal: { terms: { en: '## T\nx' } }, features: { off: ['tutoring', 'tutoring.students', 'bogus'] }, identity: 'alien',
  } } };
  const r = await call(admin, { action: 'site_save' }, { method: 'POST', body, headers: { cookie: c.admin, 'x-requested-with': 'portfolio-admin', 'content-type': 'application/json' } });
  assert.equal(r.status, 200, r.body);
  const s = (await getDoc<any>(SITE))!.data.settings;
  assert.equal(s.profileName, 'Al Amin');
  assert.deepEqual(s.profileTitle, { en: 'Teacher', bn: '', ar: '' });
  assert.equal(s.brandName.length, 80);
  // One call menu for the profile and the website (shared/siteLook.ts); an older list with plain labels is read too
  assert.deepEqual(s.callMenu, { items: [{ type: 'viber', value: '+971 50 123 4567', label: { en: 'Viber', bn: '', ar: '' } }] });
  assert.deepEqual(s.notify, { off: ['lead.bell'] });
  assert.equal(s.maintenance.on, true);
  assert.ok(s.maintenance.since);
  assert.deepEqual(s.agents, { llms: true, mcp: false, aiTrain: false });
  assert.deepEqual(s.setup, { done: ['legal'] });
  assert.equal(s.legal.terms.en, '## T\nx');
  assert.deepEqual(s.features, { off: ['tutoring'] });
  assert.equal(s.identity, 'person');
  await setSettings({ maintenance: { on: false } });
});

test('cleanControlSettings only touches the keys that are sent', () => {
  const s = cleanControlSettings({ email: 'a@b.c' });
  assert.deepEqual(s, { email: 'a@b.c' });
});

/* ---------------------------------------------------------------- tabs and registry */

test('settings tabs: old ids still open the right tab; every label has Bangla and Arabic', () => {
  assert.equal(normalizeSettingsTab('branding'), 'header-footer');
  assert.equal(normalizeSettingsTab('website'), 'header-footer');
  assert.equal(normalizeSettingsTab('bookings'), 'tutoring');
  assert.equal(normalizeSettingsTab('promotions'), 'marketing');
  assert.equal(normalizeSettingsTab('profile'), 'profile');
  assert.equal(normalizeSettingsTab('documents'), 'documents');
  assert.equal(normalizeSettingsTab('nonsense'), 'home');
  for (const id of ['profile', 'branding', 'documents', 'payments', 'bookings', 'reminders', 'website', 'promotions', 'integrations', 'security']) {
    assert.ok(SETTINGS_TABS.some(x => x.id === normalizeSettingsTab(id)), id);
  }
  for (const v of Object.values(OLD_PAGE_TAB)) assert.ok(SETTINGS_TABS.some(x => x.id === v), v);
  for (const tab of SETTINGS_TABS) assert.ok(tab.id in SETTINGS_SECTIONS && tab.id in BUILTIN, tab.id);
  const strings = new Set<string>();
  SETTINGS_TABS.forEach(x => { strings.add(x.label); strings.add(x.desc); });
  SETTINGS_GROUPS.forEach(x => strings.add(x.label));
  LATER_CARDS.forEach(x => { strings.add(x.label); strings.add(x.desc); });
  Object.values(COMING).forEach(a => a!.forEach(x => strings.add(x)));
  Object.values(BUILTIN).forEach(a => a.forEach(x => { strings.add(x.label); if (x.hint) strings.add(x.hint); }));
  Object.values(SETTINGS_SECTIONS).forEach(a => a.forEach(x => { strings.add(x.label); if (x.hint) strings.add(x.hint); }));
  for (const k of strings) { assert.ok(k in BN, `Bangla for "${k}"`); assert.ok(k in AR, `Arabic for "${k}"`); }
});
