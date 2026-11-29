/**
 * Connect: the online payment gateway (SSLCommerz, Stripe) and the Google Calendar sync, with mocked fetch.
 * Runs against the shared temporary file store (never assumes it is empty).
 */
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import blog from '../api/blog.js';
import { deleteDoc, getDoc, putDoc } from '../api/_lib/store.js';
import { issueDoc, loadDoc, publicView, saveClient, saveConfig, saveDoc } from '../api/_lib/billing.js';
import { listRegs, publicReg, registerForProgram, regByToken, saveProgram } from '../api/_lib/tutoring/programs.js';
import { toPublic } from '../api/_lib/booking.js';
import { gatewayOn, onGatewayPaid, startCheckout } from '../api/_lib/gateway.js';
import { loadPay, settle, startCheckoutImpl } from '../api/_lib/connect/payments.js';
import { sslczCheck, stripeSignatureOk } from '../api/_lib/connect/providers.js';
import { connectAdminRun } from '../api/_lib/connect/admin.js';
import { runGcalSync, saveGcal, setGcalDeps, toItem } from '../api/_lib/connect/gcal.js';
import { googleBusy } from '../api/_lib/connect/gcalBusy.js';
import { BACKUP_PREFIXES } from '../api/_lib/backup.js';
import { routeProvider, cleanPayGateway } from '../shared/connect.js';
import type { Booking } from '../shared/appointments.js';

/* ------------------------------------------------------------------ set-up */

const KEYS = { SSLCZ_STORE_ID: 'teststore01', SSLCZ_STORE_PASSWORD: 'sslcz-secret-pw', SSLCZ_SANDBOX: '1', STRIPE_SECRET_KEY: 'sk_test_SECRETabcdef123456', STRIPE_WEBHOOK_SECRET: 'whsec_SECRETwebhook' };
const setKeys = (on = true) => { for (const [k, v] of Object.entries(KEYS)) { if (on) process.env[k] = v; else delete process.env[k]; } };
setKeys();

const SITE = 'config/site.json';
// The other test files share this store: the site document is put back as it was when this file is done.
// The invoices and receipts made here are removed again too (they would crowd the dashboard bell other tests read).
let siteBefore: unknown = null;
let docsBefore = new Set<string>();
const INDEX = 'billing/index.json';
before(async () => {
  siteBefore = (await getDoc(SITE))?.data ?? null;
  docsBefore = new Set(((await getDoc<{ docs: { id: string }[] }>(INDEX))?.data.docs || []).map(d => d.id));
});
after(async () => {
  if (siteBefore) await putDoc(SITE, siteBefore); else await deleteDoc(SITE).catch(() => undefined);
  const idx = (await getDoc<{ docs: { id: string }[] }>(INDEX))?.data;
  if (!idx) return;
  for (const d of idx.docs) if (!docsBefore.has(d.id)) await deleteDoc(`billing/docs/${d.id}.json`).catch(() => undefined);
  await putDoc(INDEX, { ...idx, docs: idx.docs.filter(d => docsBefore.has(d.id)) });
});
const setSite = async (payGateway: unknown = { on: true }) => putDoc(SITE, {
  version: 1, settings: { email: 'me@example.com', phone: '', whatsapp: '', features: { off: [], v: 3 }, payGateway },
  appointments: { timezone: 'Asia/Dhaka', payment: { enabled: true, holdHours: 24, methods: [{ id: 'bkash', label: 'bKash', account: '01700000000', instructions: { en: 'Send money', bn: '' } }], note: { en: '', bn: '' } } },
});

type Call = { url: string; method: string; body: string };
let calls: Call[] = [];
let route: (c: Call) => { status?: number; json: unknown } = () => ({ status: 404, json: {} });
globalThis.fetch = (async (url: any, init: any = {}) => {
  const c: Call = { url: String(url), method: String(init.method || 'GET'), body: init.body ? String(init.body) : '' };
  calls.push(c);
  const r = route(c);
  const status = r.status || 200;
  return new Response(status === 204 ? null : JSON.stringify(r.json), { status, headers: { 'Content-Type': 'application/json' } });
}) as typeof fetch;

type Out = { status: number; headers: Record<string, string>; body: string };
const call = async (query: Record<string, string>, opts: { method?: string; body?: unknown; raw?: string; headers?: Record<string, string> } = {}): Promise<Out> => {
  const out: Out = { status: 200, headers: {}, body: '' };
  const req: any = { method: opts.method || 'GET', query, headers: { host: 'example.com', ...(opts.headers || {}) }, socket: { remoteAddress: '10.9.0.' + Math.floor(Math.random() * 250) }, body: opts.body };
  if (opts.raw !== undefined) req.rawBody = Buffer.from(opts.raw);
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
const adminReq: any = { headers: { host: 'example.com' }, socket: { remoteAddress: '127.0.0.1' }, query: {} };

let n = 0;
const newInvoice = async (price: number, currency = 'BDT') => {
  const client = await saveClient({ name: `Client ${++n}`, email: `client${n}@example.com` });
  const d = await saveDoc({ kind: 'invoice', clientId: client.id, currency, fx: { rates: { USD: 120, QAR: 33 }, cardFeePct: 0 }, lines: [{ title: 'Website', qty: 1, price }] });
  const issued = await issueDoc(d.id);
  return { doc: issued, key: `${issued.id}.${issued.token}` };
};

/** SSLCommerz mock: session init, and a validation answer per val_id. */
const valids = new Map<string, Record<string, unknown>>();
const sslRoute = (c: Call) => {
  if (c.url.includes('/gwprocess/v4/api.php')) {
    const p = new URLSearchParams(c.body);
    return { json: { status: 'SUCCESS', GatewayPageURL: `https://sandbox.sslcommerz.com/EasyCheckOut/${p.get('tran_id')}`, sessionkey: 'SESS' + p.get('tran_id') } };
  }
  if (c.url.includes('validationserverAPI.php')) {
    const v = valids.get(new URL(c.url).searchParams.get('val_id') || '');
    return { json: v || { status: 'INVALID_TRANSACTION' } };
  }
  return { status: 404, json: {} };
};

/* ------------------------------------------------------------------ switches and routing */

test('gatewayOn: false without keys, false until the owner switches it on, per purpose', async () => {
  setKeys(false);
  assert.equal(gatewayOn({ payGateway: { on: true } }), false, 'no keys → off');
  assert.equal(await startCheckout({ purpose: 'order', refId: 'o1', amount: 10, currency: 'BDT', title: 'x', customer: {}, returnUrl: 'https://example.com/' }), null);
  setKeys();
  assert.equal(gatewayOn({}), false, 'keys but not switched on');
  assert.equal(gatewayOn({ payGateway: { on: true } }), true);
  assert.equal(gatewayOn({ payGateway: { on: true, purposes: ['invoice'] } }, 'order'), false);
  assert.equal(gatewayOn({ payGateway: { on: true, purposes: ['invoice'] } }, 'invoice'), true);
  // A live Stripe key alone on a test copy (TEST_COPY=1 in tests) does not count
  const was = process.env.STRIPE_SECRET_KEY;
  process.env.STRIPE_SECRET_KEY = 'sk_live_abcdefghijklmnop'; delete process.env.SSLCZ_STORE_ID;
  assert.equal(gatewayOn({ payGateway: { on: true } }), false);
  process.env.STRIPE_SECRET_KEY = was; setKeys();
});

test('routing: taka to SSLCommerz, others to Stripe, owner override and fallback', () => {
  const s = cleanPayGateway({ on: true });
  assert.equal(routeProvider('BDT', s, { sslcommerz: true, stripe: true }), 'sslcommerz');
  assert.equal(routeProvider('USD', s, { sslcommerz: true, stripe: true }), 'stripe');
  assert.equal(routeProvider('BDT', { ...s, routeBdt: 'stripe' }, { sslcommerz: true, stripe: true }), 'stripe');
  assert.equal(routeProvider('USD', s, { sslcommerz: true, stripe: false }), 'sslcommerz', 'falls back when it takes the currency');
  assert.equal(routeProvider('JPY', s, { sslcommerz: true, stripe: false }), null);
  assert.equal(routeProvider('BDT', s, { sslcommerz: false, stripe: false }), null);
});

/* ------------------------------------------------------------------ provider checks */

test('SSLCommerz validation: accepted only with VALID status, our tran_id, exact amount and currency', () => {
  const want = { tranId: 'pay_aaaaaaaaaaaaaaaaaaaa', minor: 150050, currency: 'BDT' };
  const ok = { status: 'VALID', tran_id: want.tranId, amount: '1500.50', currency: 'BDT', bank_tran_id: 'BTX1', card_type: 'BKASH-BKash', risk_level: '0' };
  assert.equal(sslczCheck(ok, want).ok, true);
  assert.equal(sslczCheck({ ...ok, status: 'VALIDATED' }, want).ok, true);
  assert.equal(sslczCheck({ ...ok, amount: '1500.00' }, want).ok, false, 'amount mismatch');
  assert.equal(sslczCheck({ ...ok, currency: 'USD' }, want).ok, false, 'currency mismatch');
  assert.equal(sslczCheck({ ...ok, tran_id: 'pay_other' }, want).ok, false, 'other transaction');
  assert.equal(sslczCheck({ ...ok, status: 'FAILED' }, want).ok, false);
  assert.equal(sslczCheck({ ...ok, store_id: 'someone-else' }, want).ok, false, 'other store');
  assert.equal(sslczCheck({ ...ok, risk_level: '1' }, want).risky, true);
  // A dollar payment: SSLCommerz reports taka in amount, the original in currency_type / currency_amount
  const usd = { tranId: want.tranId, minor: 2500, currency: 'USD' };
  assert.equal(sslczCheck({ ...ok, amount: '3000.00', currency: 'BDT', currency_type: 'USD', currency_amount: '25.00' }, usd).ok, true);
  assert.equal(sslczCheck({ ...ok, amount: '3000.00', currency: 'BDT', currency_type: 'USD', currency_amount: '24.00' }, usd).ok, false);
});

test('Stripe webhook signature: valid, invalid, stale', () => {
  const secret = 'whsec_x';
  const body = '{"id":"evt_1"}';
  const t = Math.floor(Date.now() / 1000);
  const sig = (ts: number, s = secret) => `t=${ts},v1=${createHmac('sha256', s).update(`${ts}.${body}`).digest('hex')}`;
  assert.equal(stripeSignatureOk(body, sig(t), secret), 'ok');
  assert.equal(stripeSignatureOk(body, sig(t, 'whsec_wrong'), secret), 'bad');
  assert.equal(stripeSignatureOk(body + ' ', sig(t), secret), 'bad', 'body changed');
  assert.equal(stripeSignatureOk(body, sig(t - 600), secret), 'stale');
  assert.equal(stripeSignatureOk(body, 'garbage', secret), 'bad');
});

/* ------------------------------------------------------------------ invoice through SSLCommerz */

test('invoice: Pay online → SSLCommerz → IPN validated → payment recorded through billing, once', async () => {
  await setSite({ on: true });
  route = sslRoute; calls = [];
  const { doc, key } = await newInvoice(1500_50);
  const offer = JSON.parse((await call({ action: 'pay_offer', purpose: 'invoice', k: key })).body);
  assert.equal(offer.on, true);
  assert.equal(offer.amount, '৳1,500.50');
  assert.match(offer.methods, /bKash/);
  assert.equal((JSON.parse((await call({ action: 'pay_offer', purpose: 'invoice', k: `${doc.id}.wrong` })).body)).on, false, 'a wrong key pays nothing');

  assert.equal((await call({ action: 'pay_start' }, { method: 'POST', body: { purpose: 'invoice', k: key } })).status, 403, 'needs the custom header');
  const start = await call({ action: 'pay_start' }, { method: 'POST', body: { purpose: 'invoice', k: key, amount: 1 }, headers: { 'x-requested-with': 'portfolio-pay' } });
  assert.equal(start.status, 200, start.body);
  const url = JSON.parse(start.body).url as string;
  assert.match(url, /^https:\/\/sandbox\.sslcommerz\.com\//);
  const payId = url.split('/').pop()!;
  const init = new URLSearchParams(calls.find(c => c.url.includes('api.php'))!.body);
  assert.equal(init.get('total_amount'), '1500.50', 'the amount comes from the server, not the browser');
  assert.equal(init.get('ipn_url'), 'https://example.com/pay/ipn');
  assert.equal(init.get('success_url'), `https://example.com/pay/${payId}?s=ok`);

  // A forged IPN with a val_id SSLCommerz does not know is refused; nothing is recorded
  await call({ action: 'pay_ipn' }, { method: 'POST', body: { tran_id: payId, val_id: 'FAKE123', status: 'VALID', amount: '1500.50' } });
  assert.equal((await loadDoc(doc.id)).payments.length, 0);
  // SSLCommerz says the amount was different: refused
  valids.set('VALSHORT', { status: 'VALID', tran_id: payId, amount: '100.00', currency: 'BDT', bank_tran_id: 'BT-SHORT' });
  await call({ action: 'pay_ipn' }, { method: 'POST', body: { tran_id: payId, val_id: 'VALSHORT', status: 'VALID' } });
  assert.equal((await loadDoc(doc.id)).payments.length, 0, 'amount mismatch → not paid');
  assert.equal((await loadPay(payId))!.status, 'pending');

  valids.set('VALOK1', { status: 'VALID', tran_id: payId, amount: '1500.50', currency: 'BDT', bank_tran_id: 'BT-12345', card_type: 'BKASH-BKash' });
  const ipn = await call({ action: 'pay_ipn' }, { method: 'POST', body: { tran_id: payId, val_id: 'VALOK1', status: 'VALID' } });
  assert.equal(ipn.status, 200, ipn.body);
  // The buyer's redirect (a form post) and a repeated IPN arrive too: still one payment
  const back = await call({ action: 'pay_page', id: payId, s: 'ok' }, { method: 'POST', body: { tran_id: payId, val_id: 'VALOK1', status: 'VALID' } });
  assert.equal(back.status, 303);
  await call({ action: 'pay_ipn' }, { method: 'POST', body: { tran_id: payId, val_id: 'VALOK1', status: 'VALID' } });
  const after = await loadDoc(doc.id);
  assert.equal(after.payments.length, 1);
  assert.equal(after.payments[0].amount, 1500_50);
  assert.equal(after.payments[0].reference, 'BT-12345');
  assert.match(after.payments[0].method, /Online · SSLCommerz/);
  assert.equal(after.status, 'paid');
  const rec = (await loadPay(payId))!;
  assert.equal(rec.status, 'paid');
  assert.equal(rec.applied, 'yes');

  const page = await call({ action: 'pay_page', id: payId });
  assert.equal(page.status, 200);
  assert.match(page.body, /<h1>Payment received<\/h1>/);
  assert.equal((page.body.match(/<h1/g) || []).length, 1);
  assert.match(page.headers['x-robots-tag'], /noindex/);
  assert.match((await call({ action: 'pay_page', id: payId, lang: 'ar' })).body, /dir="rtl"/);
  assert.match((await call({ action: 'pay_page', id: payId, md: '1' })).body, /1,500\.50/);
  assert.equal((await call({ action: 'pay_page', id: payId }, { method: 'HEAD' })).body, '');
  // Nothing is left to pay: no more offer
  assert.equal(JSON.parse((await call({ action: 'pay_offer', purpose: 'invoice', k: key })).body).on, false);
});

/* ------------------------------------------------------------------ Stripe webhook */

test('Stripe: a dollar invoice is paid by a signed webhook; bad and stale signatures are refused', async () => {
  await setSite({ on: true });
  const { doc, key } = await newInvoice(25_00, 'USD');
  route = c => (c.url.includes('/v1/checkout/sessions') && c.method === 'POST'
    ? { json: { id: 'cs_test_abcdefghijklmnop', url: 'https://checkout.stripe.com/c/pay/cs_test_abcdefghijklmnop' } } : { status: 404, json: {} });
  calls = [];
  const start = await call({ action: 'pay_start' }, { method: 'POST', body: { purpose: 'invoice', k: key }, headers: { 'x-requested-with': 'portfolio-pay' } });
  assert.equal(start.status, 200, start.body);
  assert.match(JSON.parse(start.body).url, /checkout\.stripe\.com/);
  const form = new URLSearchParams(calls[0].body);
  assert.equal(form.get('line_items[0][price_data][unit_amount]'), '2500');
  assert.equal(form.get('line_items[0][price_data][currency]'), 'usd');
  const payId = form.get('client_reference_id')!;
  assert.match(calls[0].url, /api\.stripe\.com/);

  const event = (amount = 2500) => JSON.stringify({ id: 'evt_test123456', type: 'checkout.session.completed', data: { object: { id: 'cs_test_abcdefghijklmnop', client_reference_id: payId, amount_total: amount, currency: 'usd', payment_status: 'paid', payment_intent: 'pi_TEST777' } } }, null, 2);
  const sign = (body: string, t = Math.floor(Date.now() / 1000), secret = KEYS.STRIPE_WEBHOOK_SECRET) => `t=${t},v1=${createHmac('sha256', secret).update(`${t}.${body}`).digest('hex')}`;

  const bad = await call({ action: 'pay_webhook' }, { method: 'POST', raw: event(), headers: { 'stripe-signature': sign(event(), undefined, 'whsec_wrong') } });
  assert.equal(bad.status, 400);
  const stale = await call({ action: 'pay_webhook' }, { method: 'POST', raw: event(), headers: { 'stripe-signature': sign(event(), Math.floor(Date.now() / 1000) - 3600) } });
  assert.equal(stale.status, 400);
  // Signed, but the amount is not what this checkout asked for: not paid
  await call({ action: 'pay_webhook' }, { method: 'POST', raw: event(1), headers: { 'stripe-signature': sign(event(1)) } });
  assert.equal((await loadDoc(doc.id)).payments.length, 0);

  const good = await call({ action: 'pay_webhook' }, { method: 'POST', raw: event(), headers: { 'stripe-signature': sign(event()) } });
  assert.equal(good.status, 200, good.body);
  await call({ action: 'pay_webhook' }, { method: 'POST', raw: event(), headers: { 'stripe-signature': sign(event()) } }); // retried by Stripe
  const after = await loadDoc(doc.id);
  assert.equal(after.payments.length, 1);
  assert.equal(after.payments[0].reference, 'pi_TEST777');
  assert.equal(after.payments[0].amount, 25_00);
  assert.equal(after.status, 'paid');
});

/* ------------------------------------------------------------------ idempotency */

test('the handler runs once per transaction, even when confirmations race', async () => {
  await setSite({ on: true });
  route = sslRoute;
  const seen: string[] = [];
  onGatewayPaid('course', async e => { seen.push(`${e.refId}:${e.txnId}:${e.amount}:${e.currency}`); await new Promise(r => setTimeout(r, 20)); });
  const go = await startCheckoutImpl({ purpose: 'course', refId: 'course-1', amount: 499, currency: 'BDT', title: 'Course', customer: { name: 'A' }, returnUrl: 'https://example.com/courses/x' });
  assert.ok(go);
  await Promise.all([1, 2, 3, 4].map(() => settle(go!.payId, { txnId: 'TXN-RACE', method: 'bKash', via: 'test' })));
  await settle(go!.payId, { txnId: 'TXN-RACE', method: 'bKash', via: 'again' });
  assert.deepEqual(seen, ['course-1:TXN-RACE:499:BDT']);
  // The same transaction id can never pay a second checkout
  const other = await startCheckoutImpl({ purpose: 'course', refId: 'course-2', amount: 499, currency: 'BDT', title: 'Course', customer: {}, returnUrl: 'https://example.com/courses/x' });
  await assert.rejects(settle(other!.payId, { txnId: 'TXN-RACE', method: 'bKash', via: 'replay' }), (e: any) => e.code === 'txn_used');
  assert.equal(seen.length, 1);
  // A return address on another site is refused
  await assert.rejects(startCheckoutImpl({ purpose: 'course', refId: 'c3', amount: 1, currency: 'BDT', title: 'x', customer: {}, returnUrl: 'javascript:alert(1)' }));
  // Off for a purpose the owner did not allow
  await setSite({ on: true, purposes: ['invoice'] });
  assert.equal(await startCheckout({ purpose: 'course', refId: 'c4', amount: 1, currency: 'BDT', title: 'x', customer: {}, returnUrl: 'https://example.com/' }), null);
});

test('a risky SSLCommerz payment waits for the owner, who approves it once', async () => {
  await setSite({ on: true });
  route = sslRoute;
  const { doc, key } = await newInvoice(300_00);
  const start = await call({ action: 'pay_start' }, { method: 'POST', body: { purpose: 'invoice', k: key }, headers: { 'x-requested-with': 'portfolio-pay' } });
  const payId = (JSON.parse(start.body).url as string).split('/').pop()!;
  valids.set('VALRISK', { status: 'VALID', tran_id: payId, amount: '300.00', currency: 'BDT', bank_tran_id: 'BT-RISK', risk_level: '1' });
  await call({ action: 'pay_ipn' }, { method: 'POST', body: { tran_id: payId, val_id: 'VALRISK' } });
  assert.equal((await loadPay(payId))!.status, 'review');
  assert.equal((await loadDoc(doc.id)).payments.length, 0);
  await connectAdminRun(adminReq, 'pay_approve', 'POST', { id: payId }, {});
  await connectAdminRun(adminReq, 'pay_approve', 'POST', { id: payId }, {}); // a second click changes nothing
  await assert.rejects(connectAdminRun(adminReq, 'pay_reject', 'POST', { id: payId }, {}), (e: any) => e.code === 'not_review');
  assert.equal((await loadDoc(doc.id)).payments.length, 1);
});

/* ------------------------------------------------------------------ program registration */

test('program registration paid online: confirmed with a receipt like the owner’s verification', async () => {
  await setSite({ on: true });
  route = sslRoute;
  const day = (o: number) => new Date(Date.now() + o * 86_400_000).toISOString();
  await saveProgram({
    kind: 'course', status: 'published', slug: 'online-pay-batch', title: { en: 'Online pay batch', bn: '', ar: '' }, summary: { en: '', bn: '', ar: '' }, description: { en: '', bn: '', ar: '' },
    teacher: { en: '', bn: '', ar: '' }, free: false, prices: [{ currency: 'BDT', amount: 120000 }], opensAt: '', closesAt: '', seats: 5, waitlist: false,
    location: { mode: 'link', link: 'https://meet.example/x', address: { en: '', bn: '', ar: '' } }, cover: '', faq: [], community: false, certificate: { mode: 'manual', threshold: 50, hours: 0 },
    sessions: [{ id: 's1', start: day(4), minutes: 60, title: { en: '', bn: '', ar: '' } }],
  } as any);
  const r = await registerForProgram('online-pay-batch', { name: 'Online Payer', email: 'onlinepayer@example.com', phone: '01799999999', currency: 'BDT' }, 'https://example.com');
  assert.equal(r.reg.status, 'pending_payment');
  const offer = JSON.parse((await call({ action: 'pay_offer', purpose: 'program', k: r.reg.token, lang: 'bn' })).body);
  assert.equal(offer.on, true);
  assert.equal(offer.label, 'অনলাইনে পরিশোধ করুন');
  const start = await call({ action: 'pay_start' }, { method: 'POST', body: { purpose: 'program', k: r.reg.token }, headers: { 'x-requested-with': 'portfolio-pay' } });
  const payId = (JSON.parse(start.body).url as string).split('/').pop()!;
  const rec = (await loadPay(payId))!;
  assert.match(rec.returnUrl, /\/programs\/online-pay-batch\?r=/);
  valids.set('VALPROG', { status: 'VALID', tran_id: payId, amount: '1200.00', currency: 'BDT', bank_tran_id: 'BT-PROG' });
  await call({ action: 'pay_ipn' }, { method: 'POST', body: { tran_id: payId, val_id: 'VALPROG' } });
  const reg = (await listRegs(r.program.id)).find(x => x.id === r.reg.id)!;
  assert.equal(reg.status, 'confirmed');
  assert.equal(reg.payment?.txId, 'BT-PROG');
  assert.ok(reg.payment?.verifiedAt);
  assert.ok(reg.payment?.receipt, 'a receipt was made through billing');
  assert.equal((await loadPay(payId))!.applied, 'yes');
});

/* ------------------------------------------------------------------ the manual path stays */

test('manual payment methods and the Bangla QR still show when online payment is on', async () => {
  await setSite({ on: true });
  await saveConfig({ ...(await (await import('../api/_lib/billing.js')).loadConfig()), qrs: [{ id: 'q1', label: 'Bangla QR', image: 'https://example.com/qr.png' }], methods: [{ id: 'bkash', label: 'bKash', active: true }] });
  const { key } = await newInvoice(99_00);
  assert.equal(JSON.parse((await call({ action: 'pay_offer', purpose: 'invoice', k: key })).body).on, true, 'online payment is on');
  const view = await publicView(key);
  assert.equal(view.cfg.qrs.length, 1, 'the Bangla QR is still on the invoice');
  assert.ok(view.cfg.methods.some(m => m.id === 'bkash'), 'the manual methods are still on the invoice');
  // Program registration: the manual methods and the transaction-ID form stay
  const day = (o: number) => new Date(Date.now() + o * 86_400_000).toISOString();
  await saveProgram({
    kind: 'course', status: 'published', slug: 'manual-stays', title: { en: 'Manual stays', bn: '', ar: '' }, summary: { en: '', bn: '', ar: '' }, description: { en: '', bn: '', ar: '' },
    teacher: { en: '', bn: '', ar: '' }, free: false, prices: [{ currency: 'BDT', amount: 50000 }], opensAt: '', closesAt: '', seats: 5, waitlist: false,
    location: { mode: 'link', link: 'https://meet.example/y', address: { en: '', bn: '', ar: '' } }, cover: '', faq: [], community: false, certificate: { mode: 'manual', threshold: 50, hours: 0 },
    sessions: [{ id: 's1', start: day(5), minutes: 60, title: { en: '', bn: '', ar: '' } }],
  } as any);
  const r = await registerForProgram('manual-stays', { name: 'Manual Payer', email: 'manualpayer@example.com', phone: '01788888888', currency: 'BDT' }, 'https://example.com');
  const { reg, program } = await regByToken(r.reg.token);
  const pub = await publicReg(reg, program);
  assert.equal(pub.payment?.methods.length, 1, 'bKash is still offered for the manual payment');
  const page = await call({ action: 'program', slug: 'manual-stays' });
  assert.match(page.body, /program_pay/, 'the transaction-ID form is still on the page');
  assert.match(page.body, /pay_offer/, 'and Pay online is added next to it');
  // Bookings: the manual methods stay in what the guest sees
  const b = { id: 'bk_manualstays01', token: 't', status: 'pending_payment', payment: { amount: '৳500', method: '', txId: '', sender: '', submittedAt: '', verifiedAt: '', expiresAt: day(1), price: 500 }, meeting: { provider: 'jitsi', joinUrl: '' } } as unknown as Booking;
  const s = { payment: { methods: [{ id: 'bkash', label: 'bKash', account: '017', instructions: { en: '', bn: '' } }], note: { en: '', bn: '' } } } as any;
  assert.equal(toPublic(b, s).payment?.methods.length, 1);
});

/* ------------------------------------------------------------------ nothing secret leaks */

test('no key or password appears in any response', async () => {
  await setSite({ on: true });
  route = () => ({ status: 400, json: { error: { message: `Invalid API Key provided: ${KEYS.STRIPE_SECRET_KEY}` } } });
  const { key } = await newInvoice(10_00, 'USD');
  const failed = await call({ action: 'pay_start' }, { method: 'POST', body: { purpose: 'invoice', k: key }, headers: { 'x-requested-with': 'portfolio-pay' } });
  assert.equal(failed.status, 502);
  const outs = [
    failed.body,
    JSON.stringify(await connectAdminRun(adminReq, 'pay_status', 'GET', {}, {})),
    JSON.stringify(await connectAdminRun(adminReq, 'pay_list', 'GET', {}, {})),
    (await call({ action: 'pay_offer', purpose: 'invoice', k: key })).body,
  ];
  const ids = (await connectAdminRun(adminReq, 'pay_list', 'GET', {}, {}) as any).items.map((x: any) => x.id);
  for (const id of ids.slice(0, 5)) outs.push((await call({ action: 'pay_page', id })).body, JSON.stringify(await connectAdminRun(adminReq, 'pay_get', 'GET', {}, { id })));
  for (const o of outs) for (const secret of [KEYS.SSLCZ_STORE_PASSWORD, KEYS.STRIPE_SECRET_KEY, KEYS.STRIPE_WEBHOOK_SECRET, 'SECRET']) assert.ok(!o.includes(secret), `leaked in: ${o.slice(0, 200)}`);
  const st = await connectAdminRun(adminReq, 'pay_status', 'GET', {}, {}) as any;
  assert.deepEqual(st.ready, { sslcommerz: true, stripe: true });
  assert.ok(BACKUP_PREFIXES.includes('connect/' as any), 'payments are in the full backup');
});

/* ------------------------------------------------------------------ Google Calendar */

test('Google Calendar sync: create, update when rescheduled, delete when gone; busy times', async () => {
  await setSite({ on: false });
  const events = new Map<string, any>();
  let next = 1;
  calls = [];
  route = c => {
    if (!c.url.startsWith('https://www.googleapis.com/calendar/v3/calendars/')) return { status: 404, json: {} };
    const u = new URL(c.url);
    const m = /\/calendars\/([^/]+)\/events(?:\/([^/?]+))?/.exec(u.pathname)!;
    if (c.method === 'POST') { const id = `ev${next++}`; events.set(id, JSON.parse(c.body)); return { json: { id } }; }
    if (c.method === 'PATCH') { if (!events.has(m[2])) return { status: 404, json: {} }; events.set(m[2], JSON.parse(c.body)); return { json: { id: m[2] } }; }
    if (c.method === 'DELETE') { events.delete(m[2]); return { status: 204, json: {} }; }
    return { json: { summary: 'Main', timeZone: 'Asia/Dhaka', items: [
      { id: 'busy1', status: 'confirmed', start: { dateTime: '2030-01-01T10:00:00Z' }, end: { dateTime: '2030-01-01T11:00:00Z' } },
      { id: 'free1', status: 'confirmed', transparency: 'transparent', start: { dateTime: '2030-01-01T12:00:00Z' }, end: { dateTime: '2030-01-01T13:00:00Z' } },
      { id: 'ours', status: 'confirmed', extendedProperties: { private: { pfSync: '1' } }, start: { dateTime: '2030-01-01T14:00:00Z' }, end: { dateTime: '2030-01-01T15:00:00Z' } },
    ] } };
  };
  setGcalDeps(null);
  assert.equal((await runGcalSync()).skipped, 'off', 'off by default');
  await saveGcal({ on: true, calendarId: 'primary', sources: ['programs'] });
  assert.equal((await runGcalSync()).skipped, 'google_not_connected', 'off silently without Google (test copy)');
  setGcalDeps({ token: async () => 'test-access-token' });

  const day = (o: number) => new Date(Date.now() + o * 86_400_000).toISOString();
  const { program: p } = await saveProgram({
    kind: 'seminar', status: 'published', slug: 'gcal-seminar', title: { en: 'Calendar seminar', bn: '', ar: '' }, summary: { en: '', bn: '', ar: '' }, description: { en: '', bn: '', ar: '' },
    teacher: { en: '', bn: '', ar: '' }, free: true, prices: [], opensAt: '', closesAt: '', seats: 0, waitlist: false,
    location: { mode: 'link', link: 'https://meet.example/z', address: { en: '', bn: '', ar: '' } }, cover: '', faq: [], community: false, certificate: { mode: 'manual', threshold: 50, hours: 0 },
    sessions: [{ id: 'g1', start: day(6), minutes: 90, title: { en: '', bn: '', ar: '' } }, { id: 'g2', start: day(13), minutes: 90, title: { en: '', bn: '', ar: '' } }],
  } as any);
  const mine = () => [...events.values()].filter(e => String(e.extendedProperties?.private?.pfKey || '').startsWith(`p:${p.id}:`));
  const r1 = await runGcalSync();
  assert.equal(r1.ok, true, r1.error);
  assert.equal(mine().length, 2);
  assert.ok(calls.every(c => !c.url.includes('sendUpdates=all')), 'nobody else is emailed');
  const first = mine().find(e => e.extendedProperties.private.pfKey.endsWith(':g1'))!;
  assert.equal(Date.parse(first.end.dateTime) - Date.parse(first.start.dateTime), 90 * 60_000);
  // Unchanged: nothing written
  calls = [];
  await runGcalSync();
  assert.equal(calls.filter(c => c.method !== 'GET').length, 0);
  // Rescheduled: updated in place
  const moved = day(7);
  await saveProgram({ ...p, sessions: [{ ...p.sessions[0], start: moved }, p.sessions[1]] } as any);
  const r2 = await runGcalSync();
  assert.ok(r2.updated >= 1, JSON.stringify(r2));
  assert.equal(mine().length, 2);
  assert.ok(mine().some(e => Math.abs(Date.parse(e.start.dateTime) - Date.parse(moved)) < 60_000), 'the event moved');
  // A session removed: its event is deleted
  await saveProgram({ ...p, sessions: [{ ...p.sessions[0], start: moved }] } as any);
  const r3 = await runGcalSync();
  assert.ok(r3.deleted >= 1, JSON.stringify(r3));
  assert.equal(mine().length, 1);
  // Switching off and "Remove synced events" clears them
  await connectAdminRun(adminReq, 'gcal_remove', 'POST', {}, {});
  assert.equal(mine().length, 0);

  // Busy times: opaque events only, never our own
  await saveGcal({ on: true, calendarId: 'primary', sources: ['programs'], blockBusy: true });
  const busy = await googleBusy(Date.parse('2030-01-01T00:00:00Z'), Date.parse('2030-01-02T00:00:00Z'));
  assert.deepEqual(busy.map(b => b.id), ['gcal:busy1']);
  await saveGcal({ on: true, calendarId: 'primary', sources: ['programs'], blockBusy: false });
  assert.deepEqual(await googleBusy(Date.parse('2030-01-01T00:00:00Z'), Date.parse('2030-01-02T00:00:00Z')), []);

  // Status for the dashboard: no token or secret
  const st = JSON.stringify(await connectAdminRun(adminReq, 'gcal_status', 'GET', {}, {}));
  assert.ok(!st.includes('test-access-token'));
  setGcalDeps(null);
  // An all-day item becomes an all-day event
  const all = toItem({ id: 'x:1', source: 'renewals', date: '2030-02-03', title: 'Renewal', tone: 'renewal', page: 'renewals' }, 'Asia/Dhaka');
  assert.deepEqual((all.body as any).start, { date: '2030-02-03' });
  assert.deepEqual((all.body as any).end, { date: '2030-02-04' });
});
