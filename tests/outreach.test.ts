/**
 * Newsletter and website assistant: double opt-in and unsubscribe tokens, sending in batches (resume, daily limit,
 * never twice), the signup hidden without email, the assistant off without a key, rate limits, no private data in the
 * assistant's context, and a lead made from a chat. The network is replaced by a fake fetch (nothing leaves the test).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
// Integrations are read from the store in this file (a test copy would hide the email set-up): fetch is faked below.
delete process.env.TEST_COPY;
delete process.env.ANTHROPIC_API_KEY;
delete process.env.GEMINI_API_KEY;

import blog from '../api/blog.js';
import { deleteDoc, getDoc, putDoc } from '../api/_lib/store.js';
import { saveIntegrations } from '../api/_lib/integrations.js';
import { insertLead, listLeads } from '../api/_lib/leads.js';
import { saveStudent } from '../api/_lib/students.js';
import { saveAssistantSettings, saveNewsletterSettings } from '../api/_lib/outreach/common.js';
import { savePost } from '../api/_lib/blog.js';
import {
  addSubscriber, autoSendPosts, issueTextFromPost, listSubscribers, loadSend, runBatch, saveIssue, setSendGapForTests, startSend,
} from '../api/_lib/outreach/newsletter.js';
import { assistantKey, assistantProvider, buildContext, chatToLead, loadChat, systemPrompt } from '../api/_lib/outreach/assistant.js';
import { outreachAdmin } from '../api/_lib/outreach/index.js';
import { DEFAULT_GEMINI_MODEL, DEFAULT_OUTREACH, STALE_CLAIM_MS, cleanAssistantSettings, cleanNewsletterSettings, nextBatch, subscribersCsv, type SendRecord } from '../shared/outreach.js';

setSendGapForTests(0);
const ORIGIN = 'https://example.com';

/* ------------------------------------------------------------------ fake network */

type Sent = { url: string; headers: Record<string, string>; body: any };
const sent: Sent[] = [];
let resendStatus = 200;
let claudeReply = 'We have Quran classes for children. Book a free trial here: https://example.com/#appointment';
const realFetch = globalThis.fetch;
globalThis.fetch = (async (input: any, init: any = {}) => {
  const url = String(input?.url || input);
  const headers: Record<string, string> = {};
  for (const [k, v] of Object.entries(init.headers || {})) headers[k.toLowerCase()] = String(v);
  const body = init.body ? JSON.parse(String(init.body)) : null;
  sent.push({ url, headers, body });
  if (url.startsWith('https://api.resend.com/')) {
    return new Response(JSON.stringify(resendStatus === 200 ? { id: `em_${sent.length}` } : { message: 'Too many requests' }), { status: resendStatus, headers: { 'Content-Type': 'application/json' } });
  }
  if (url.startsWith('https://api.anthropic.com/')) {
    return new Response(JSON.stringify({ id: 'msg_1', type: 'message', role: 'assistant', stop_reason: 'end_turn', content: [{ type: 'text', text: claudeReply }] }), { status: 200, headers: { 'Content-Type': 'application/json' } });
  }
  throw new Error(`Unexpected network call in a test: ${url}`);
}) as typeof fetch;
void realFetch;
const mails = () => sent.filter(s => s.url === 'https://api.resend.com/emails');
const mailsTo = (to: string) => mails().filter(m => m.body.to[0] === to);

/* ------------------------------------------------------------------ helpers */

const SITE = 'config/site.json';
const setSite = async (features: unknown = { off: [], v: 3 }) => putDoc(SITE, {
  version: 1,
  settings: { email: 'owner@example.com', phone: '+8801700000000', whatsapp: '8801700000000', brandName: 'Al Amin', features },
  content: { faqs: [{ q: { en: 'Do you teach children?', bn: '' }, a: { en: 'Yes, children from 5 years.', bn: '' } }] },
});
const mailOn = () => saveIntegrations({ resend: { apiKey: 're_test_key', from: 'Al Amin <news@example.com>' } });

type Out = { status: number; headers: Record<string, string>; body: string };
const call = async (query: Record<string, string>, opts: { method?: string; body?: unknown; ip?: string; headers?: Record<string, string> } = {}): Promise<Out> => {
  const out: Out = { status: 200, headers: {}, body: '' };
  const req: any = {
    method: opts.method || 'GET', query,
    headers: { host: 'example.com', ...(opts.ip ? { 'x-forwarded-for': opts.ip } : {}), ...(opts.headers || {}) },
    socket: { remoteAddress: `10.9.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}` }, body: opts.body,
  };
  const res: any = {
    statusCode: 200,
    status(c: number) { out.status = c; this.statusCode = c; return this; },
    setHeader(k: string, v: string) { out.headers[k.toLowerCase()] = String(v); },
    getHeader(k: string) { return out.headers[k.toLowerCase()]; },
    hasHeader(k: string) { return k.toLowerCase() in out.headers; },
    send(b: unknown) { out.body = b === undefined ? '' : String(b); return this; },
    json(b: unknown) { out.body = JSON.stringify(b); return this; },
    end(b?: unknown) { if (b !== undefined) out.body = String(b); return this; },
    redirect() { return this; },
  };
  await blog(req, res);
  return out;
};
const admin = (action: string, body?: unknown, query: Record<string, string> = {}) =>
  outreachAdmin.run({ headers: { host: 'example.com' }, query: {} } as any, action, body === undefined ? 'GET' : 'POST', body ?? {}, query) as Promise<any>;
const tokenIn = (html: string, path: string) => html.match(new RegExp(`${path}\\?t=([a-f0-9]{48})`))?.[1] || '';

/* ------------------------------------------------------------------ the signup needs the part and email */

test('the signup is hidden while email is not set up or the part is off', async () => {
  await setSite();
  await saveIntegrations({});
  let cfg = JSON.parse((await call({ action: 'outreach_config' })).body);
  assert.equal(cfg.newsletter, false, 'no email set up: no signup');
  assert.equal((await call({ action: 'newsletter' })).status, 404);
  assert.equal((await call({ action: 'newsletter_md' })).status, 404);
  assert.equal((await call({ action: 'newsletter_subscribe' }, { method: 'POST', body: { email: 'a@example.com', consent: true } })).status, 404);
  assert.ok(!(await call({ action: 'sitemap' })).body.includes('/newsletter'));

  await mailOn();
  await setSite({ off: [] }); // saved before phase 3: later parts count as off
  cfg = JSON.parse((await call({ action: 'outreach_config' })).body);
  assert.equal(cfg.newsletter, false, 'part off: no signup');
  assert.equal((await call({ action: 'newsletter' })).status, 404);

  await setSite();
  cfg = JSON.parse((await call({ action: 'outreach_config' })).body);
  assert.equal(cfg.newsletter, true);
  const page = await call({ action: 'newsletter', lang: 'ar' });
  assert.equal(page.status, 200);
  assert.match(page.body, /<html lang="ar" dir="rtl"/);
  assert.equal(page.body.match(/<h1/g)?.length, 1, 'one h1');
  assert.match(page.body, /name="website"/, 'honeypot field');
  const head = await call({ action: 'newsletter' }, { method: 'HEAD' });
  assert.equal(head.status, 200);
  assert.equal(head.body, '', 'HEAD has no body');
  assert.match((await call({ action: 'newsletter_md' })).body, /^# Newsletter/);
  assert.ok((await call({ action: 'sitemap' })).body.includes(`${ORIGIN}/newsletter`));
  assert.match((await call({ action: 'llms' })).body, /newsletter\.md/);
});

/* ------------------------------------------------------------------ double opt-in */

test('double opt-in: pending until the emailed link is opened; HEAD does not confirm; an old link expires', async () => {
  await setSite(); await mailOn();
  await saveNewsletterSettings({ ...DEFAULT_OUTREACH.newsletter, dailyLimit: 0 });
  const r = await call({ action: 'newsletter_subscribe' }, { method: 'POST', body: { email: ' Amina@Example.com ', name: 'Amina', consent: true, lang: 'bn', source: 'footer' } });
  assert.equal(r.status, 200, r.body);
  let s = (await listSubscribers()).find(x => x.email === 'amina@example.com')!;
  assert.equal(s.status, 'pending');
  assert.equal(s.lang, 'bn');
  assert.equal(s.source, 'footer');
  assert.ok(s.ipHash && !s.ipHash.includes('.'), 'only a hash of the address is kept');
  const m = mailsTo('amina@example.com');
  assert.equal(m.length, 1, 'one confirmation email');
  const token = tokenIn(m[0].body.html, '/newsletter/confirm');
  assert.equal(token, s.confirmToken);
  assert.ok(!m[0].body.headers, 'the confirmation is not a newsletter: no List-Unsubscribe');

  // Asking again right away sends no second email (and says the same thing).
  assert.equal((await call({ action: 'newsletter_subscribe' }, { method: 'POST', body: { email: 'amina@example.com', consent: true } })).status, 200);
  assert.equal(mailsTo('amina@example.com').length, 1);

  // Without consent or with a bad address the form refuses; a bot (honeypot) gets "ok" and nothing happens.
  assert.equal((await call({ action: 'newsletter_subscribe' }, { method: 'POST', body: { email: 'x@example.com' } })).status, 400);
  assert.equal((await call({ action: 'newsletter_subscribe' }, { method: 'POST', body: { email: 'nope', consent: true } })).status, 400);
  assert.equal((await call({ action: 'newsletter_subscribe' }, { method: 'POST', body: { email: 'bot@example.com', consent: true, website: 'spam' } })).status, 200);
  assert.ok(!(await listSubscribers()).some(x => x.email === 'bot@example.com'));

  const head = await call({ action: 'newsletter_confirm', t: token }, { method: 'HEAD' });
  assert.equal(head.status, 200);
  assert.equal((await listSubscribers()).find(x => x.email === 'amina@example.com')!.status, 'pending', 'link checkers do not confirm');

  const ok = await call({ action: 'newsletter_confirm', t: token });
  assert.equal(ok.status, 200);
  assert.match(ok.body, /noindex/);
  s = (await listSubscribers()).find(x => x.email === 'amina@example.com')!;
  assert.equal(s.status, 'confirmed');
  assert.ok(s.consentAt && s.confirmedAt);
  assert.equal(s.confirmToken, '', 'the confirmation link works once');
  assert.equal((await call({ action: 'newsletter_confirm', t: token })).status, 404);
  assert.equal((await call({ action: 'newsletter_confirm', t: 'x'.repeat(48) })).status, 404);

  // A confirmation link older than 7 days asks to sign up again.
  await call({ action: 'newsletter_subscribe' }, { method: 'POST', body: { email: 'late@example.com', consent: true } });
  const doc = (await getDoc<{ subs: any[] }>('outreach/subscribers.json'))!.data;
  const late = doc.subs.find(x => x.email === 'late@example.com');
  late.confirmSentAt = new Date(Date.now() - 8 * 86_400_000).toISOString();
  await putDoc('outreach/subscribers.json', doc);
  const exp = await call({ action: 'newsletter_confirm', t: late.confirmToken });
  assert.match(exp.body, /expired/i);
  assert.equal((await listSubscribers()).find(x => x.email === 'late@example.com')!.status, 'pending');
});

/* ------------------------------------------------------------------ unsubscribe */

test('unsubscribe: the page asks, the button (or a mail app one-click POST) unsubscribes, and the person can come back', async () => {
  await setSite(); await mailOn();
  const row = await addSubscriber({ email: 'omar@example.com', name: 'Omar', lang: 'en', consentNote: 'Signed the class sheet' });
  assert.equal(row.status, 'confirmed');
  assert.match(row.consentNote, /class sheet/);
  assert.ok(!('token' in row), 'the dashboard never sees tokens');
  await assert.rejects(addSubscriber({ email: 'no-note@example.com', consentNote: '' }), /agreed/);
  const token = (await listSubscribers()).find(x => x.email === 'omar@example.com')!.token;

  const ask = await call({ action: 'newsletter_unsub', t: token });
  assert.equal(ask.status, 200);
  assert.match(ask.body, /omar@example\.com/);
  assert.match(ask.body, /method="post"/);
  assert.equal((await listSubscribers()).find(x => x.email === 'omar@example.com')!.status, 'confirmed', 'opening the link changes nothing');

  // RFC 8058 one-click: a POST to the List-Unsubscribe address with a form body.
  const one = await call({ action: 'newsletter_unsub', t: token }, { method: 'POST', body: 'List-Unsubscribe=One-Click', headers: { 'content-type': 'application/x-www-form-urlencoded' } });
  assert.equal(one.status, 200);
  assert.equal((await listSubscribers()).find(x => x.email === 'omar@example.com')!.status, 'unsubscribed');
  assert.match(one.body, /do=resubscribe/);

  const back = await call({ action: 'newsletter_unsub', t: token, do: 'resubscribe' }, { method: 'POST' });
  assert.equal(back.status, 200);
  const s = (await listSubscribers()).find(x => x.email === 'omar@example.com')!;
  assert.equal(s.status, 'confirmed');
  assert.match(s.consentNote, /again/);

  assert.equal((await call({ action: 'newsletter_unsub', t: 'f'.repeat(48) })).status, 404);
  assert.equal((await call({ action: 'newsletter_unsub', t: '<script>' }, { method: 'POST' })).status, 404);
  // Unsubscribing keeps working while the newsletter is switched off (earlier emails carry the link).
  await setSite({ off: ['marketing.newsletter'], v: 3 });
  assert.equal((await call({ action: 'newsletter_unsub', t: token }, { method: 'POST' })).status, 200);
  assert.equal((await listSubscribers()).find(x => x.email === 'omar@example.com')!.status, 'unsubscribed');
  await setSite();
});

/* ------------------------------------------------------------------ sending */

const addAr = async (n: number, tag: string) => {
  const out: string[] = [];
  for (let k = 0; k < n; k++) out.push((await addSubscriber({ email: `${tag}${k}@example.com`, lang: 'ar', consentNote: 'Test consent' })).email);
  return out;
};

test('sending: batches resume where they stopped, every email has its unsubscribe link, and nobody gets an issue twice', async () => {
  await setSite(); await mailOn();
  await saveNewsletterSettings({ ...DEFAULT_OUTREACH.newsletter, dailyLimit: 0, batchSize: 2, footer: { en: 'Al Amin, Dhaka', bn: '', ar: 'الأمين، دكا' } });
  const emails = await addAr(5, 'batch');
  const issue = await saveIssue({ subject: { en: 'News', bn: '', ar: 'أخبار' }, body: { en: 'Hello', bn: '', ar: 'مرحبًا [اقرأ](/blog)' } });
  await assert.rejects(runBatch(issue.id, ORIGIN), /not started/);

  const a = await startSend(issue.id, 'ar');
  assert.equal(a.resumed, false);
  assert.equal(a.record.recipients.length, 5);
  const b = await startSend(issue.id, 'all');
  assert.equal(b.resumed, true, 'starting again resumes the same send');
  assert.equal(b.record.target, 'ar');
  await assert.rejects(saveIssue({ id: issue.id, subject: issue.subject, body: issue.body }), /already sent/);

  const before = mails().length;
  let r = await runBatch(issue.id, ORIGIN);
  assert.equal(r.counts.sent, 2);
  assert.equal(r.done, false);
  r = await runBatch(issue.id, ORIGIN);
  r = await runBatch(issue.id, ORIGIN);
  assert.equal(r.done, true);
  assert.equal(r.counts.sent, 5);
  const batch = mails().slice(before);
  assert.equal(batch.length, 5);
  assert.deepEqual(batch.map(m => m.body.to[0]).sort(), [...emails].sort());
  for (const m of batch) {
    const s = (await listSubscribers()).find(x => x.email === m.body.to[0])!;
    assert.equal(m.body.subject, 'أخبار', 'the subscriber language');
    assert.match(m.body.html, /dir="rtl"/);
    assert.ok(m.body.html.includes(`${ORIGIN}/newsletter/unsubscribe?t=${s.token}`), 'own unsubscribe link');
    assert.ok(m.body.html.includes(`href="${ORIGIN}/blog"`), 'links made absolute');
    assert.match(m.body.html, /الأمين، دكا/, 'footer with the address');
    assert.equal(m.body.headers['List-Unsubscribe-Post'], 'List-Unsubscribe=One-Click');
    assert.ok(m.body.headers['List-Unsubscribe'].includes(`/newsletter/unsubscribe?t=${s.token}`));
    assert.equal(m.headers['idempotency-key'], `nl-${issue.id}-${s.id}`);
  }
  // Running again (a retry, the cron) sends nothing more.
  r = await runBatch(issue.id, ORIGIN);
  assert.equal(mails().length, before + 5);
  assert.equal((await admin('nl_issue', undefined, { id: issue.id })).issue.status, 'sent');
});

test('a runner that died mid-batch: its fresh claims are left alone, stale ones are sent again with the same idempotency key', async () => {
  await setSite(); await mailOn();
  await saveNewsletterSettings({ ...DEFAULT_OUTREACH.newsletter, dailyLimit: 0, batchSize: 10 });
  await addAr(3, 'crash');
  const issue = await saveIssue({ subject: { en: '', bn: '', ar: 'عدد' }, body: { en: '', bn: '', ar: 'نص' } });
  const { record } = await startSend(issue.id, 'ar');
  const total = record.recipients.length;
  const path = `outreach/sends/${issue.id}.json`;
  const rec = (await getDoc<SendRecord>(path))!.data;
  const now = Date.now();
  rec.recipients[0].st = 'c'; rec.recipients[0].at = new Date(now).toISOString(); // another runner is sending it now
  rec.recipients[1].st = 'c'; rec.recipients[1].at = new Date(now - STALE_CLAIM_MS - 60_000).toISOString(); // that runner died
  await putDoc(path, rec);
  const next = nextBatch(rec, 100, now).map(x => x.id);
  assert.ok(!next.includes(rec.recipients[0].id) && next.includes(rec.recipients[1].id));
  const before = mails().length;
  let r = await runBatch(issue.id, ORIGIN, now);
  while (!r.done && r.counts.waiting > 1) r = await runBatch(issue.id, ORIGIN, now);
  const got = mails().slice(before);
  assert.equal(got.length, total - 1, 'the fresh claim is not touched');
  assert.ok(got.some(m => m.headers['idempotency-key'] === `nl-${issue.id}-${rec.recipients[1].id}`));
  assert.equal(r.done, false, 'still waiting for the other runner');
  // Once that claim is stale too, it is sent (the provider drops a repeat of the same key).
  r = await runBatch(issue.id, ORIGIN, now + STALE_CLAIM_MS + 60_000);
  assert.equal(r.done, true);
  assert.equal(mails().slice(before).filter(m => m.headers['idempotency-key'] === `nl-${issue.id}-${rec.recipients[0].id}`).length, 1);
});

test('the daily limit stops a send and it continues the next day; a busy provider puts the address back in the queue', async () => {
  await setSite(); await mailOn();
  await saveNewsletterSettings({ ...DEFAULT_OUTREACH.newsletter, dailyLimit: 3, batchSize: 10 });
  await addAr(1, 'limit');
  const issue = await saveIssue({ subject: { en: 'L', bn: '', ar: '' }, body: { en: 'L', bn: '', ar: '' } });
  const { record } = await startSend(issue.id, 'ar');
  const total = record.recipients.length;
  assert.ok(total > 3);
  const day1 = Date.parse('2031-03-01T10:00:00Z');
  let r = await runBatch(issue.id, ORIGIN, day1);
  assert.equal(r.counts.sent, 3);
  assert.equal(r.limited, true);
  r = await runBatch(issue.id, ORIGIN, day1 + 60_000);
  assert.equal(r.counts.sent, 3, 'nothing more today');
  assert.equal((await loadSend(issue.id))!.recipients.filter(x => x.st === 'c').length, 0, 'unsent claims are released');

  // Next day: the provider answers 429 first, then accepts.
  resendStatus = 429;
  r = await runBatch(issue.id, ORIGIN, day1 + 86_400_000);
  assert.equal(r.counts.sent, 3);
  assert.ok(r.error);
  assert.equal(r.counts.failed, 0, 'a busy provider is not a failure');
  resendStatus = 200;
  for (let k = 0; k < 10 && !r.done; k++) r = await runBatch(issue.id, ORIGIN, day1 + (k + 2) * 86_400_000);
  assert.equal(r.done, true);
  assert.equal(r.counts.sent, total);
  await saveNewsletterSettings({ ...DEFAULT_OUTREACH.newsletter, dailyLimit: 0 });
});

test('unsubscribed after a send began: skipped, never emailed', async () => {
  await setSite(); await mailOn();
  const [email] = await addAr(1, 'skip');
  const issue = await saveIssue({ subject: { en: 'S', bn: '', ar: '' }, body: { en: 'S', bn: '', ar: '' } });
  await startSend(issue.id, 'ar');
  const s = (await listSubscribers()).find(x => x.email === email)!;
  await call({ action: 'newsletter_unsub', t: s.token }, { method: 'POST' });
  let r = await runBatch(issue.id, ORIGIN);
  while (!r.done) r = await runBatch(issue.id, ORIGIN);
  assert.ok(r.counts.skipped >= 1);
  assert.equal(mails().filter(m => m.body.to[0] === email && m.headers['idempotency-key'] === `nl-${issue.id}-${s.id}`).length, 0);
});

test('helpers: CSV export is safe in spreadsheets; an article becomes an issue with a link; auto-send keeps its start time', () => {
  const csv = subscribersCsv([{ id: 's_1', email: '=cmd@example.com', name: 'A, "B"', lang: 'en', source: 'page', status: 'confirmed', createdAt: '', updatedAt: '', consentAt: '', consentNote: '+x', ipHash: '', confirmSentAt: '', confirmedAt: '', unsubscribedAt: '' }]);
  assert.match(csv, /'=cmd@example\.com/);
  assert.match(csv, /"A, ""B"""/);
  assert.match(csv, /'\+x/);
  const t = issueTextFromPost({ slug: 'tajweed', title: { en: 'Tajweed', bn: 'তাজবীদ' }, excerpt: { en: 'Rules', bn: 'নিয়ম' }, cover: '/c.jpg' }, ORIGIN);
  assert.equal(t.subject.en, 'Tajweed');
  assert.match(t.body.bn, /https:\/\/example\.com\/blog\/tajweed\?lang=bn/);
  assert.match(t.body.en, /!\[Tajweed\]\(https:\/\/example\.com\/c\.jpg\)/);
  assert.equal(t.subject.ar, '', 'no Arabic title: no Arabic version');
  const on = cleanNewsletterSettings({ autoSend: true });
  assert.ok(on.autoSince);
  assert.equal(cleanNewsletterSettings({ autoSend: true, autoSince: '2020-01-01T00:00:00.000Z' }, on).autoSince, on.autoSince, 'kept while on');
  assert.equal(cleanNewsletterSettings({ autoSend: false }, on).autoSince, '');
});

test('the signup form is rate limited per address', async () => {
  await setSite(); await mailOn();
  const ip = '203.0.113.77';
  const codes: number[] = [];
  for (let k = 0; k < 7; k++) codes.push((await call({ action: 'newsletter_subscribe' }, { method: 'POST', ip, body: { email: `rl${k}@example.com`, consent: true } })).status);
  assert.deepEqual(codes.slice(0, 5), [200, 200, 200, 200, 200]);
  assert.equal(codes[5], 429);
});

/* ------------------------------------------------------------------ assistant */

test('the assistant is off (widget hidden, endpoint 404) without a key or with the part off', async () => {
  await setSite();
  delete process.env.ANTHROPIC_API_KEY;
  delete process.env.GEMINI_API_KEY;
  let cfg = JSON.parse((await call({ action: 'outreach_config' })).body);
  assert.equal(cfg.assistant.on, false);
  assert.equal((await call({ action: 'assistant_chat' }, { method: 'POST', body: { message: 'hi' } })).status, 404);
  assert.ok(!sent.some(s => s.url.startsWith('https://api.anthropic.com/')), 'no AI call without a key');

  process.env.ANTHROPIC_API_KEY = 'sk-ant-test';
  cfg = JSON.parse((await call({ action: 'outreach_config' })).body);
  assert.equal(cfg.assistant.on, true);
  assert.ok(cfg.assistant.greeting.en);
  assert.ok(!JSON.stringify(cfg).includes('sk-ant'), 'the key never reaches the browser');
  await setSite({ off: ['communication.assistant'], v: 3 });
  assert.equal(JSON.parse((await call({ action: 'outreach_config' })).body).assistant.on, false);
  assert.equal((await call({ action: 'assistant_chat' }, { method: 'POST', body: { message: 'hi' } })).status, 404);
  await setSite();
  await saveAssistantSettings({ ...DEFAULT_OUTREACH.assistant, on: false });
  assert.equal((await call({ action: 'assistant_chat' }, { method: 'POST', body: { message: 'hi' } })).status, 404);
  await saveAssistantSettings(DEFAULT_OUTREACH.assistant);
});

test('the assistant context holds public information only: no client, student or lead emails and phones', async () => {
  await setSite();
  await insertLead({ name: 'Secret Lead', email: 'secret.lead@private.test', whatsapp: '+8801999000111', guide: 'Guide', lang: 'en', status: 'new', source: 'guide' });
  await saveStudent({ name: 'Hidden Student', email: 'hidden.student@private.test', phone: '+8801888000222', plan: 'Gold', status: 'active', source: 'manual' });
  await putDoc('bookings/bk_secretbooking01.json', { id: 'bk_secretbooking01', name: 'Booked Person', email: 'booked.person@private.test', phone: '+8801777000333' });
  await saveAssistantSettings({ ...DEFAULT_OUTREACH.assistant, facts: { en: 'Open Saturday to Thursday, 9am to 9pm.', bn: '', ar: '' } });
  for (const lang of ['en', 'bn', 'ar'] as const) {
    const ctx = await buildContext(ORIGIN, lang, { features: { off: [], v: 3 } });
    for (const secret of ['private.test', 'Secret Lead', 'Hidden Student', 'Booked Person', '01999000111', '01888000222', '01777000333']) assert.ok(!ctx.includes(secret), `${secret} must not be in the context (${lang})`);
    assert.ok(ctx.includes('owner@example.com'), 'the public contact email is there');
  }
  const ctx = await buildContext(ORIGIN, 'en', { features: { off: [], v: 3 } });
  assert.match(ctx, /Do you teach children\?/, 'the FAQ is there');
  const sys = systemPrompt({ site: 'Al Amin', origin: ORIGIN, lang: 'bn', context: ctx, facts: 'Open Saturday to Thursday', whatsapp: true });
  assert.match(sys, /fatwa/);
  assert.match(sys, /Bangla/);
  assert.match(sys, /Only state a price that appears/i);
  assert.match(sys, /<website_information>/);
  // The store is shared with the other test files: the half-made booking goes again.
  await deleteDoc('bookings/bk_secretbooking01.json');
});

test('a visitor chats (limits apply, the conversation is stored) and the owner makes a lead from it', async () => {
  await setSite();
  process.env.ANTHROPIC_API_KEY = 'sk-ant-test';
  await saveAssistantSettings({ ...DEFAULT_OUTREACH.assistant, perVisitor: 3, facts: { en: 'Classes run online.', bn: '', ar: '' } });
  const ip = '198.51.100.20';
  const first = await call({ action: 'assistant_chat' }, { method: 'POST', ip, body: { message: 'Do you teach children? My email is parent@example.net', lang: 'en', page: '/teaching' } });
  assert.equal(first.status, 200, first.body);
  const a = JSON.parse(first.body);
  assert.match(a.id, /^c_[a-f0-9]{24}$/);
  assert.match(a.reply, /children/);
  const req = sent.filter(s => s.url === 'https://api.anthropic.com/v1/messages').pop()!;
  assert.equal(req.headers['x-api-key'], 'sk-ant-test');
  assert.equal(req.headers['anthropic-version'], '2023-06-01');
  assert.equal(req.body.model, 'claude-haiku-5-5');
  assert.equal(req.body.messages[0].role, 'user');
  assert.match(req.body.system[0].text, /Classes run online\./);
  assert.ok(!req.body.system[0].text.includes('private.test'));

  const second = JSON.parse((await call({ action: 'assistant_chat' }, { method: 'POST', ip, body: { id: a.id, message: 'And adults?', lang: 'en' } })).body);
  assert.equal(second.id, a.id, 'the same conversation');
  const req2 = sent.filter(s => s.url === 'https://api.anthropic.com/v1/messages').pop()!;
  assert.deepEqual(req2.body.messages.map((m: any) => m.role), ['user', 'assistant', 'user'], 'history from the server, alternating');

  // Too long, empty, and the per-visitor daily limit.
  assert.equal((await call({ action: 'assistant_chat' }, { method: 'POST', ip: '198.51.100.21', body: { message: 'x'.repeat(601) } })).status, 400);
  assert.equal((await call({ action: 'assistant_chat' }, { method: 'POST', ip: '198.51.100.21', body: { message: '   ' } })).status, 400);
  assert.equal((await call({ action: 'assistant_chat' }, { method: 'POST', ip, body: { id: a.id, message: 'Third' } })).status, 200);
  const fourth = await call({ action: 'assistant_chat' }, { method: 'POST', ip, body: { id: a.id, message: 'Fourth' } });
  assert.equal(fourth.status, 429);
  // The per-minute limit on one address.
  await saveAssistantSettings({ ...DEFAULT_OUTREACH.assistant, perVisitor: 100 });
  const burst: number[] = [];
  for (let k = 0; k < 14; k++) burst.push((await call({ action: 'assistant_chat' }, { method: 'POST', ip: '198.51.100.99', body: { message: `q${k}` } })).status);
  assert.ok(burst.includes(429), 'a burst from one address is slowed down');

  const chat = (await loadChat(a.id))!;
  assert.equal(chat.page, '/teaching');
  assert.equal(chat.messages.filter(m => m.role === 'user').length, 3);
  const list = await admin('chat_overview');
  assert.ok(list.chats.some((c: any) => c.id === a.id));
  const got = await admin('chat_get', undefined, { id: a.id });
  assert.ok(!('ipHash' in got.chat), 'the dashboard does not get the address hash');

  await assert.rejects(chatToLead({ id: a.id, name: 'P' }), /name/);
  await assert.rejects(chatToLead({ id: a.id, name: 'Parent' }), /email or a WhatsApp/);
  const { lead } = await chatToLead({ id: a.id, name: 'Parent', email: 'parent@example.net', note: 'Wants a trial' });
  const saved = (await listLeads()).find(l => l.id === lead.id)!;
  assert.equal(saved.email, 'parent@example.net');
  assert.equal(saved.source, 'contact');
  assert.match(saved.notes || '', /Wants a trial/);
  assert.match(saved.notes || '', /Visitor: Do you teach children\?/);
  assert.equal((await loadChat(a.id))!.leadId, lead.id);
  await assert.rejects(chatToLead({ id: a.id, name: 'Parent', email: 'parent@example.net' }), /already/);
  await admin('chat_delete', { id: a.id });
  assert.equal(await loadChat(a.id), null);
});

test('a refusal from the model becomes a polite answer; admin actions need their part on', async () => {
  await setSite();
  process.env.ANTHROPIC_API_KEY = 'sk-ant-test';
  claudeReply = '';
  const r = JSON.parse((await call({ action: 'assistant_chat' }, { method: 'POST', body: { message: 'Something', lang: 'bn' } })).body);
  assert.match(r.reply, /দুঃখিত/);
  claudeReply = 'ok';
  await setSite({ off: ['marketing.newsletter', 'communication.assistant'], v: 3 });
  await assert.rejects(admin('nl_overview'), /switched off/);
  await assert.rejects(admin('chat_overview'), /switched off/);
  await setSite();
  const ov = await admin('nl_overview');
  assert.equal(ov.mailReady, true);
  assert.ok(ov.subscribers.every((s: any) => !('token' in s) && !('confirmToken' in s)), 'no tokens in the dashboard');
});

test('auto-send reaches the fourth and later posts: posts already sent do not use up the three per run', async () => {
  await setSite(); await mailOn();
  await saveNewsletterSettings({ autoSend: true });
  const ids: string[] = [];
  for (let k = 0; k < 5; k++) {
    const p = await savePost({ title: { en: `Auto post ${k}` }, slug: `auto-post-${Date.now()}-${k}`, body: { en: 'Text' }, status: 'published', publishAt: new Date(Date.now() + k).toISOString() }, 'manual');
    ids.push(p.id);
  }
  await autoSendPosts(ORIGIN);
  await autoSendPosts(ORIGIN);
  for (const id of ids) assert.ok(await getDoc(`outreach/auto/${id}.json`), `post ${id} was handled`);
  await saveNewsletterSettings({ autoSend: false });
});

test('assistant supports GEMINI_API_KEY and gemini-* model names without leaking keys', async () => {
  await setSite();
  await saveAssistantSettings({ ...DEFAULT_OUTREACH.assistant, on: true, model: DEFAULT_GEMINI_MODEL });
  assert.equal(cleanAssistantSettings({ model: DEFAULT_GEMINI_MODEL }).model, DEFAULT_GEMINI_MODEL);
  assert.equal(assistantProvider({ GEMINI_API_KEY: 'gem-secret' }), 'gemini');
  assert.equal(assistantProvider({ ANTHROPIC_API_KEY: 'sk-ant' }), 'anthropic');
  assert.equal(assistantProvider({ GEMINI_API_KEY: 'gem-secret', ANTHROPIC_API_KEY: 'sk-ant' }, 'claude-haiku-5-5'), 'anthropic');
  assert.equal(assistantProvider({ GEMINI_API_KEY: 'gem-secret', ANTHROPIC_API_KEY: 'sk-ant' }, DEFAULT_GEMINI_MODEL), 'gemini');
  assert.equal(assistantKey({ GEMINI_API_KEY: 'gem-secret' }), 'gem-secret');

  delete process.env.ANTHROPIC_API_KEY;
  process.env.GEMINI_API_KEY = 'gem-secret-test';
  const cfg = JSON.parse((await call({ action: 'outreach_config' })).body);
  assert.equal(cfg.assistant.on, true);
  assert.ok(!JSON.stringify(cfg).includes('gem-secret'), 'Gemini key never reaches the browser');
  delete process.env.GEMINI_API_KEY;
  await saveAssistantSettings(DEFAULT_OUTREACH.assistant);
});
