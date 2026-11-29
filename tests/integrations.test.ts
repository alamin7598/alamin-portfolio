/**
 * Settings → Integrations / Promotions: WhatsApp webhook signature, the "do nothing unless switched on" rule for
 * automatic messages, Facebook auto-post, and the promotion settings the public site reads.
 * Network calls are mocked; the store is the temporary file store from scripts/run-tests.mjs.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { Readable } from 'node:stream';
import { listWaInbox, listWaLog, metaJson, notifyWhatsApp, runWaReminders, verifySignature } from '../api/_lib/whatsapp.js';
import webhook from '../api/whatsapp.js';
import { shareNewPost, saveSocial } from '../api/_lib/social.js';
import { cleanWaSettings, defaultWaSettings, waDigits } from '../shared/whatsapp.js';
import { applyReviewDisplay, cleanPromoSettings, inWindow, promoOf, safeLink } from '../shared/promotions.js';
import { privacyOpts, privacySections } from '../shared/legal.js';
import type { Booking } from '../shared/appointments.js';

const SECRET = 'test-app-secret-123';
const sign = (body: string | Buffer, secret = SECRET) => 'sha256=' + createHmac('sha256', secret).update(body).digest('hex');
const ENV = { WA_TOKEN: 'tok', WA_PHONE_ID: '12345', WA_VERIFY_TOKEN: 'verify-me', WA_APP_SECRET: SECRET };

/** A fetch that records its calls and answers like the Graph API. */
const mockFetch = () => {
  const calls: { url: string; body: any }[] = [];
  const f = (async (url: string, init: any) => {
    calls.push({ url: String(url), body: JSON.parse(init.body) });
    return new Response(JSON.stringify({ messages: [{ id: 'wamid.TEST' + calls.length }] }), { status: 200, headers: { 'Content-Type': 'application/json' } });
  }) as unknown as typeof fetch;
  return { f, calls };
};
const settingsWith = (on: boolean) => { const s = defaultWaSettings(); s.rules.owner_new_lead.on = on; s.rules.booking_confirmed.on = on; s.ownerNumber = '8801711000000'; return s; };

/* ---------- webhook signature ---------- */
test('X-Hub-Signature-256: a good signature passes, a bad or missing one fails', () => {
  const body = Buffer.from('{"object":"whatsapp_business_account","entry":[]}');
  assert.equal(verifySignature(body, sign(body), SECRET), true);
  assert.equal(verifySignature(body, sign(body, 'other-secret'), SECRET), false, 'signed with another secret');
  assert.equal(verifySignature(Buffer.from(body.toString() + ' '), sign(body), SECRET), false, 'body changed by one byte');
  assert.equal(verifySignature(body, undefined, SECRET), false, 'no header');
  assert.equal(verifySignature(body, 'sha256=zz', SECRET), false, 'malformed header');
  assert.equal(verifySignature(body, sign(body), ''), false, 'no app secret configured');
});

test('Meta-style JSON (escaped slashes and non-ASCII) is reproduced for hosts that pass only a parsed body', () => {
  const raw = '{"text":"\\u09b8\\u09be\\u09b2\\u09be\\u09ae","url":"https:\\/\\/x.y"}';
  assert.equal(metaJson(JSON.parse(raw)), raw);
});

/* ---------- webhook handler ---------- */
const call = async (o: { method: string; body?: string; headers?: Record<string, string>; query?: Record<string, string>; parsed?: unknown }) => {
  const req: any = o.body !== undefined ? Readable.from([Buffer.from(o.body)]) : Readable.from([]);
  req.method = o.method; req.headers = Object.fromEntries(Object.entries(o.headers || {}).map(([k, v]) => [k.toLowerCase(), v])); req.query = o.query || {};
  if (o.parsed !== undefined) { await new Promise(r => { req.resume(); req.on('end', r); }); req.body = o.parsed; }
  let status = 200, sent = '';
  const res: any = { headers: {} as Record<string, string>, status(c: number) { status = c; return res; }, setHeader(k: string, v: string) { res.headers[k] = v; }, send(b: string) { sent = String(b); return res; } };
  await (webhook as any)(req, res);
  return { status, sent };
};

test('webhook GET answers the verify challenge only with the right token', async () => {
  Object.assign(process.env, ENV);
  const ok = await call({ method: 'GET', query: { 'hub.mode': 'subscribe', 'hub.verify_token': 'verify-me', 'hub.challenge': '1158201444' } });
  assert.equal(ok.status, 200); assert.equal(ok.sent, '1158201444');
  const bad = await call({ method: 'GET', query: { 'hub.mode': 'subscribe', 'hub.verify_token': 'nope', 'hub.challenge': '1158201444' } });
  assert.equal(bad.status, 403);
});

test('webhook POST stores a signed message, rejects unsigned or tampered ones', async () => {
  Object.assign(process.env, ENV);
  const payload = JSON.stringify({ object: 'whatsapp_business_account', entry: [{ changes: [{ value: {
    contacts: [{ wa_id: '8801711000000', profile: { name: 'Rahim' } }],
    messages: [{ from: '8801711000000', id: 'wamid.IN1', timestamp: '1764400000', type: 'text', text: { body: 'Assalamu alaikum' } }],
  } }] }] });
  assert.equal((await call({ method: 'POST', body: payload, headers: { 'Content-Type': 'application/json' } })).status, 401, 'missing signature');
  assert.equal((await call({ method: 'POST', body: payload, headers: { 'X-Hub-Signature-256': sign(payload, 'wrong') } })).status, 401, 'bad signature');
  assert.equal((await call({ method: 'POST', body: payload.replace('Rahim', 'Karim'), headers: { 'X-Hub-Signature-256': sign(payload) } })).status, 401, 'tampered body');
  assert.equal((await listWaInbox()).length, 0, 'nothing stored from rejected requests');
  assert.equal((await call({ method: 'POST', body: payload, headers: { 'X-Hub-Signature-256': sign(payload) } })).status, 200);
  const inbox = await listWaInbox();
  assert.equal(inbox.length, 1); assert.equal(inbox[0].name, 'Rahim'); assert.equal(inbox[0].text, 'Assalamu alaikum');
  // The same message delivered twice is stored once
  await call({ method: 'POST', body: payload, headers: { 'X-Hub-Signature-256': sign(payload) } });
  assert.equal((await listWaInbox()).length, 1);
  // Only a parsed body available (some hosts): still checked against the signature
  const parsedBad = await call({ method: 'POST', parsed: JSON.parse(payload), headers: { 'X-Hub-Signature-256': sign('{}') } });
  assert.equal(parsedBad.status, 401);
});

test('webhook POST is refused while WA_APP_SECRET is not set', async () => {
  const saved = process.env.WA_APP_SECRET; delete process.env.WA_APP_SECRET;
  try { assert.equal((await call({ method: 'POST', body: '{}', headers: { 'X-Hub-Signature-256': sign('{}') } })).status, 503); }
  finally { process.env.WA_APP_SECRET = saved; }
});

/* ---------- automatic messages ---------- */
test('a switched-off rule makes no network call', async () => {
  const { f, calls } = mockFetch();
  const r = await notifyWhatsApp('owner_new_lead', { values: ['Karim', 'Guide', '8801700000000', 'k@example.com'] }, { fetch: f, env: ENV, settings: settingsWith(false), log: false });
  assert.equal(r, 'off'); assert.equal(calls.length, 0);
});

test('without the WhatsApp keys, or on a test copy, nothing is sent even with the rule on', async () => {
  const { f, calls } = mockFetch();
  assert.equal(await notifyWhatsApp('owner_new_lead', { values: [] }, { fetch: f, env: {}, settings: settingsWith(true), log: false }), 'off');
  assert.equal(await notifyWhatsApp('owner_new_lead', { values: [] }, { fetch: f, env: { ...ENV, TEST_COPY: '1' }, settings: settingsWith(true), log: false }), 'off');
  assert.equal(calls.length, 0);
});

test('a switched-on rule sends its template with the values in order, to the right number', async () => {
  const { f, calls } = mockFetch();
  const r = await notifyWhatsApp('owner_new_lead', { values: ['Karim\nNew line', 'Tajweed guide', '8801700000000', 'k@example.com'] }, { fetch: f, env: ENV, settings: settingsWith(true) });
  assert.equal(r, 'sent');
  assert.equal(calls.length, 1);
  assert.match(calls[0].url, /\/12345\/messages$/);
  assert.equal(calls[0].body.to, '8801711000000', 'owner alerts go to the owner number');
  assert.equal(calls[0].body.template.name, 'owner_new_lead');
  assert.deepEqual(calls[0].body.template.components[0].parameters.map((p: any) => p.text), ['Karim New line', 'Tajweed guide', '8801700000000', 'k@example.com']);
  // Client messages go to the client's number (a Bangladeshi 01… number gets 88)
  await notifyWhatsApp('booking_confirmed', { to: '01811-000000', values: ['A', 'B', 'C', 'D'] }, { fetch: f, env: ENV, settings: settingsWith(true) });
  assert.equal(calls[1].body.to, '8801811000000');
  // A client without a number: nothing is sent
  assert.equal(await notifyWhatsApp('booking_confirmed', { to: '', values: [] }, { fetch: f, env: ENV, settings: settingsWith(true) }), 'no_number');
  assert.equal(calls.length, 2);
  const log = await listWaLog();
  assert.ok(log.some(x => x.template === 'owner_new_lead' && x.status === 'sent'));
  assert.ok(log.every(x => !x.to.includes('1711000')), 'the log never keeps full phone numbers');
});

test('booking reminders go once per booking, only inside the reminder window', async () => {
  const { f, calls } = mockFetch();
  const s = defaultWaSettings(); s.rules.booking_reminder.on = true; s.reminderHours = 24;
  const now = Date.parse('2026-12-01T10:00:00Z');
  const bk = (id: string, hours: number, status: Booking['status'] = 'confirmed') => ({ id, token: id + '.t', status, start: new Date(now + hours * 3600_000).toISOString(), timezone: 'Asia/Dhaka', name: 'N', phone: '01711000000', typeTitle: { en: 'Class', bn: '' }, meeting: { joinUrl: 'https://meet' } } as unknown as Booking);
  const list = async () => [bk('bk_a', 3), bk('bk_b', 30), bk('bk_c', 5, 'cancelled'), bk('bk_d', -2)];
  const deps = { fetch: f, env: ENV, settings: s, log: false };
  assert.equal(await runWaReminders({ now, deps, list, origin: 'https://x' }), 1);
  assert.equal(await runWaReminders({ now, deps, list, origin: 'https://x' }), 0, 'never twice');
  assert.equal(calls.length, 1);
  s.rules.booking_reminder.on = false;
  assert.equal(await runWaReminders({ now, deps, list: async () => [bk('bk_e', 2)], origin: 'https://x' }), 0, 'rule off: nothing');
});

test('WhatsApp settings are validated', () => {
  const s = cleanWaSettings({ rules: { booking_confirmed: { on: true, template: 'Bad Name!', lang: 'xx-yy' }, invoice_sent: { on: 'yes', template: 'invoice_v2', lang: 'en_US' } }, reminderHours: 999, ownerNumber: '+880 1711-000000' });
  assert.equal(s.rules.booking_confirmed.template, 'booking_confirmed'); // invalid name → default
  assert.equal(s.rules.booking_confirmed.lang, 'en');
  assert.equal(s.rules.invoice_sent.on, false); // only true switches on
  assert.equal(s.rules.invoice_sent.template, 'invoice_v2');
  assert.equal(s.rules.invoice_sent.lang, 'en_US');
  assert.equal(s.reminderHours, 72);
  assert.equal(s.ownerNumber, '8801711000000');
  assert.equal(waDigits('12'), '');
});

/* ---------- Facebook auto-post ---------- */
test('a new article is shared to Facebook once, and only when set up and switched on', async () => {
  const env = { META_PAGE_TOKEN: 'pt', FB_PAGE_ID: '999', SITE_URL: 'https://example.com' };
  const { f, calls } = mockFetch();
  const post = { id: 'p_1', slug: 'hello', status: 'published', publishAt: '2026-01-01T00:00:00Z', title: { en: 'Hello' } };
  assert.equal(await shareNewPost(post, { env, fetch: f }), 'off', 'switch is off');
  await saveSocial({ postFacebook: true });
  assert.equal(await shareNewPost(post, { env: {}, fetch: f }), 'off', 'no token');
  assert.equal(await shareNewPost({ ...post, status: 'draft' }, { env, fetch: f }), 'off', 'drafts are not shared');
  assert.equal(await shareNewPost(post, { env, fetch: f }), 'shared');
  assert.equal(await shareNewPost(post, { env, fetch: f }), 'already');
  assert.equal(calls.length, 1);
  assert.equal(calls[0].body.link, 'https://example.com/blog/hello');
});

/* ---------- promotions ---------- */
test('promotion settings: unsafe links dropped, dates checked, sizes limited', () => {
  assert.equal(safeLink('javascript:alert(1)'), '');
  assert.equal(safeLink('//evil.example'), '');
  assert.equal(safeLink('/blog'), '/blog');
  assert.equal(safeLink('#appointment'), '#appointment');
  assert.equal(safeLink('https://x.y/a?b=1'), 'https://x.y/a?b=1');
  const c = cleanPromoSettings({ promo: { ticker: { on: true, text: { en: 'x'.repeat(5000) }, link: 'javascript:x', from: 'tomorrow' }, popup: { on: 'yes', action: 'evil', delay: 999 } } });
  assert.equal(c.promo.ticker.text.en.length, 1200);
  assert.equal(c.promo.ticker.link, '');
  assert.equal(c.promo.ticker.from, '');
  assert.equal(c.promo.popup.on, false);
  assert.equal(c.promo.popup.action, 'book');
  assert.equal(c.promo.popup.delay, 60);
  assert.equal(promoOf({ promo: { ticker: { link: 'htt' } } }, { raw: true }).ticker.link, 'htt', 'the editor keeps a link while it is typed');
  assert.equal(inWindow({ from: '2026-12-01', until: '2026-12-31' }, '2026-11-30'), false);
  assert.equal(inWindow({ from: '2026-12-01', until: '2026-12-31' }, '2026-12-31'), true);
  assert.equal(inWindow({ from: '', until: '' }, '2030-01-01'), true);
});

test('reviews display: rating floor, samples, order and limit', () => {
  const r = (id: string, rating: number, extra: object = {}) => ({ id, visible: true, rating, ...extra });
  const list = [r('a', 5, { createdAt: '2026-01-01' }), r('b', 3, { createdAt: '2026-06-01' }), r('c', 4, { sample: true }), { ...r('d', 5), visible: false }, r('e', 4, { createdAt: '2026-03-01' })];
  assert.deepEqual(applyReviewDisplay(list, { minRating: 4, max: 0, order: 'manual', hideSamples: false, pages: [] }).map(x => x.id), ['a', 'c', 'e']);
  assert.deepEqual(applyReviewDisplay(list, { minRating: 1, max: 2, order: 'newest', hideSamples: true, pages: [] }).map(x => x.id), ['b', 'e']);
  assert.deepEqual(applyReviewDisplay(list, { minRating: 1, max: 0, order: 'rating', hideSamples: true, pages: [] }).map(x => x.id), ['a', 'e', 'b']);
});

test('the privacy policy lists the tracking tags that are on', () => {
  const plain = JSON.stringify(privacySections(privacyOpts({})));
  assert.ok(!plain.includes('Meta Pixel'));
  const withPixel = JSON.stringify(privacySections(privacyOpts({ tracking: { metaPixel: '123456789012345', clarity: 'abcd1234' } })));
  assert.ok(withPixel.includes('Meta Pixel') && withPixel.includes('Microsoft Clarity') && withPixel.includes('Global Privacy Control'));
  const badId = JSON.stringify(privacySections(privacyOpts({ tracking: { metaPixel: 'not-an-id' } })));
  assert.ok(!badId.includes('Meta Pixel'), 'an invalid ID is not loaded, so it is not listed');
});
