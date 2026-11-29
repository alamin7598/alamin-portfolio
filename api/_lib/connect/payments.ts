/**
 * Online payment records and the one place a verified payment is handed to its purpose (invoice, registration …).
 *
 *   startCheckoutImpl: a pending record (connect/pay/<id>.json) is written first, then the provider's hosted page is
 *                      opened for it. The amount always comes from the server's own data, never from the browser.
 *   settle:            called only after the provider confirmed the payment server to server (SSLCommerz validation API,
 *                      a signed Stripe webhook or a Stripe API read). Compare-and-set moves the record to "paid" and
 *                      claims it; only the caller that won the claim runs gatewayHandler(purpose) — once per txnId,
 *                      even when the IPN, the redirect and a retry arrive together.
 */
import { randomBytes } from 'node:crypto';
import { ConflictError, createDoc, getDoc, getDocForUpdate, putDoc } from '../store.js';
import { HttpError } from '../http.js';
import { loadSiteDoc } from '../booking.js';
import { loadIntegrations } from '../integrations.js';
import { sendMail } from '../mail.js';
import { ownerAlertOn } from '../notify.js';
import { queueWhatsApp } from '../whatsapp.js';
import { gatewayHandler, type GatewayPurpose } from './registry.js';
import type { CheckoutInput } from '../gateway.js';
import { providersReady, providerTest, sslczInit, stripeCreate } from './providers.js';
import {
  PAY_ID, PAY_PURPOSES, payGatewayOf, payMoney, routeProvider, summaryOf, toMajor, toMinor, validCurrency,
  type PayProvider, type PayRecord, type PaySummary,
} from '../../../shared/connect.js';

export const P = {
  pay: (id: string) => `connect/pay/${id}.json`,
  index: 'connect/pay-index.json',
  txn: (provider: string, txn: string) => `connect/txn/${provider}-${txn.replace(/[^A-Za-z0-9_-]/g, '').slice(0, 80)}.json`,
};
const INDEX_MAX = 2000;
const now = () => new Date().toISOString();
const clean = (v: unknown, max: number) => String(v ?? '').replace(/[\u0000-\u001F\u007F]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);

/** Is online payment on (keys present AND switched on in Settings → Payments), optionally for one purpose? */
export const gatewayOnImpl = (settings?: unknown, purpose?: GatewayPurpose): boolean => {
  const ready = providersReady();
  if (!ready.sslcommerz && !ready.stripe) return false;
  const s = payGatewayOf(settings);
  return s.on && (!purpose || s.purposes.includes(purpose));
};

/* ------------------------------------------------------------------ records */

export const loadPay = async (id: unknown): Promise<PayRecord | null> => (typeof id === 'string' && PAY_ID.test(id) ? (await getDoc<PayRecord>(P.pay(id)))?.data ?? null : null);

const indexPut = async (r: PayRecord) => {
  for (let i = 0; i < 10; i++) {
    const cur = await getDocForUpdate<{ items: PaySummary[] }>(P.index);
    const items = [summaryOf(r), ...(cur?.data.items || []).filter(x => x.id !== r.id)].slice(0, INDEX_MAX);
    try {
      if (cur) await putDoc(P.index, { items }, { ifMatch: cur.etag });
      else await createDoc(P.index, { items });
      return;
    } catch (e) { if (!(e instanceof ConflictError)) throw e; await new Promise(res => setTimeout(res, 20 + Math.random() * 60)); }
  }
};
export const listPays = async (): Promise<PaySummary[]> => (await getDoc<{ items: PaySummary[] }>(P.index))?.data.items || [];

/**
 * Read-modify-write of one record with compare-and-set. `fn` returns null to leave it as it is. Returns the record
 * after the change and whether this call made it.
 */
export const mutatePay = async (id: string, fn: (r: PayRecord) => PayRecord | null): Promise<{ rec: PayRecord; changed: boolean }> => {
  for (let i = 0; i < 10; i++) {
    const cur = await getDocForUpdate<PayRecord>(P.pay(id));
    if (!cur) throw new HttpError(404, 'Payment not found', 'not_found');
    const next = fn(structuredClone(cur.data));
    if (!next) return { rec: cur.data, changed: false };
    next.updatedAt = now();
    next.log = next.log.slice(-40);
    try { await putDoc(P.pay(id), next, { ifMatch: cur.etag }); }
    catch (e) { if (e instanceof ConflictError) { await new Promise(res => setTimeout(res, 20 + Math.random() * 80)); continue; } throw e; }
    await indexPut(next).catch(e => console.error('pay index failed:', e?.message));
    return { rec: next, changed: true };
  }
  throw new HttpError(409, 'Busy, please try again.', 'busy');
};

/* ------------------------------------------------------------------ start */

const sameSite = (url: string): URL | null => {
  try {
    const u = new URL(url);
    if (!/^https?:$/.test(u.protocol)) return null;
    const fixed = String(process.env.SITE_URL || '').trim().replace(/\/+$/, '');
    if (fixed && /^https?:\/\/[^/\s]+$/i.test(fixed) && new URL(fixed).host !== u.host && !/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(u.host)) return null;
    return u;
  } catch { return null; }
};

export type StartOpts = CheckoutInput & { lang?: 'en' | 'bn' | 'ar' };

/** The real startCheckout (api/_lib/gateway.ts): null when online payment is off for this purpose or no provider takes the currency. */
export const startCheckoutImpl = async (input: StartOpts): Promise<{ url: string; payId: string } | null> => {
  const settings = (await loadSiteDoc().catch(() => null))?.data.settings;
  if (!PAY_PURPOSES.includes(input?.purpose) || !gatewayOnImpl(settings, input.purpose)) return null;
  const currency = String(input.currency || '').toUpperCase();
  if (!validCurrency(currency)) throw new HttpError(400, 'Unknown currency', 'bad_currency');
  const minor = toMinor(Number(input.amount), currency);
  if (!Number.isFinite(minor) || minor <= 0 || minor > 1e12) throw new HttpError(400, 'Nothing to pay.', 'bad_amount');
  const provider = routeProvider(currency, payGatewayOf(settings), providersReady());
  if (!provider) return null;
  const back = sameSite(String(input.returnUrl || ''));
  if (!back) throw new HttpError(400, 'Bad return address', 'bad_return');
  const site = back.origin;
  const id = `pay_${randomBytes(10).toString('hex')}`;
  const lang = input.lang === 'bn' || input.lang === 'ar' ? input.lang : 'en';
  const customer = { name: clean(input.customer?.name, 80) || undefined, email: /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(input.customer?.email || '')) ? clean(input.customer?.email, 120) : undefined, phone: clean(input.customer?.phone, 30).replace(/[^\d+]/g, '') || undefined };
  const rec: PayRecord = {
    id, purpose: input.purpose, refId: clean(input.refId, 120), title: clean(input.title, 160) || 'Payment', minor, currency, provider,
    status: 'pending', applied: 'no', customer, returnUrl: back.href, lang, test: providerTest(provider),
    createdAt: now(), updatedAt: now(), log: [{ at: now(), what: `started (${provider})` }],
  };
  await createDoc(P.pay(id), rec);
  await indexPut(rec).catch(() => undefined);
  const page = `${site}/pay/${id}`;
  try {
    const go = provider === 'sslcommerz'
      ? await sslczInit({ tranId: id, minor, currency, title: rec.title, purpose: rec.purpose, customer, successUrl: `${page}?s=ok`, failUrl: `${page}?s=fail`, cancelUrl: `${page}?s=cancel`, ipnUrl: `${site}/pay/ipn` })
      : await stripeCreate({ payId: id, minor, currency, title: rec.title, purpose: rec.purpose, email: customer.email, successUrl: `${page}?s=ok&session_id={CHECKOUT_SESSION_ID}`, cancelUrl: `${page}?s=cancel`, lang });
    await mutatePay(id, r => ({ ...r, providerRef: go.ref, log: [...r.log, { at: now(), what: 'checkout page opened' }] }));
    return { url: go.url, payId: id };
  } catch (e: any) {
    const msg = clean(e?.message, 200);
    console.error('checkout failed:', msg);
    await mutatePay(id, r => ({ ...r, status: 'failed', note: msg, log: [...r.log, { at: now(), what: `could not open: ${msg}` }] })).catch(() => undefined);
    throw new HttpError(502, 'Online payment is not available right now. Please use another payment method or try again later.', 'gateway_error');
  }
};

/* ------------------------------------------------------------------ settle */

export type Verified = { txnId: string; method: string; risky?: boolean; via: string };

/**
 * A payment the provider confirmed. Claims the record (pending/failed/cancelled → paid, compare-and-set) and, for the
 * caller that made the change, runs the purpose's handler once. A risky payment (SSLCommerz risk_level 1) waits for
 * the owner's approval instead. A second confirmation of the same transaction changes nothing.
 */
export const settle = async (id: string, v: Verified): Promise<PayRecord> => {
  const txnId = clean(v.txnId, 100) || id;
  const first = await loadPay(id);
  if (!first) throw new HttpError(404, 'Payment not found', 'not_found');
  // One transaction id can pay one record only (a replayed or reused id never pays a second thing).
  try { await createDoc(P.txn(first.provider, txnId), { payId: id, at: now() }); }
  catch (e) {
    if (!(e instanceof ConflictError)) throw e;
    const owner = (await getDoc<{ payId: string }>(P.txn(first.provider, txnId)))?.data.payId;
    if (owner !== id) throw new HttpError(409, 'This transaction was already used.', 'txn_used');
  }
  const { rec, changed } = await mutatePay(id, r => {
    if (r.status === 'paid' || r.status === 'review') return null;
    return { ...r, status: v.risky ? 'review' : 'paid', txnId, method: clean(v.method, 60) || undefined, paidAt: now(), log: [...r.log, { at: now(), what: `${v.risky ? 'paid, held for review' : 'paid'} (${v.via})` }] };
  });
  if (!changed) return rec;
  void alertOwner(rec).catch(() => undefined);
  if (rec.status === 'review') return rec;
  return apply(rec.id);
};

/** Runs the purpose's handler for a paid record that is not applied yet (claimed first, so it runs once). */
export const apply = async (id: string, opts: { retry?: boolean } = {}): Promise<PayRecord> => {
  const { rec, changed } = await mutatePay(id, r => {
    if (r.status !== 'paid') return null;
    if (r.applied === 'yes') return null;
    // A claim left by a crashed run can be taken over by the owner's "Try again" after a few minutes.
    if (r.applied === 'applying' && !(opts.retry && Date.now() - Date.parse(r.updatedAt) > 5 * 60_000)) return null;
    if (r.applied === 'error' && !opts.retry) return null;
    return { ...r, applied: 'applying', applyError: undefined };
  });
  if (!changed) return rec;
  const fn = gatewayHandler(rec.purpose);
  let error = '';
  if (!fn) error = `Nothing handles “${rec.purpose}” payments yet.`;
  else {
    try {
      await fn({ purpose: rec.purpose, refId: rec.refId, amount: toMajor(rec.minor, rec.currency), currency: rec.currency, provider: rec.provider, txnId: rec.txnId || rec.id, at: rec.paidAt || now() });
    } catch (e: any) { error = clean(e?.message, 200) || 'failed'; console.error('payment handler failed:', rec.purpose, error); }
  }
  return (await mutatePay(id, r => ({ ...r, applied: error ? 'error' : 'yes', applyError: error || undefined, log: [...r.log, { at: now(), what: error ? `not applied: ${error}` : 'applied' }] }))).rec;
};

/** The provider said no (or the buyer cancelled): only a pending record changes. */
export const markUnpaid = async (id: string, status: 'failed' | 'cancelled', why: string) =>
  (await mutatePay(id, r => (r.status !== 'pending' ? null : { ...r, status, note: clean(why, 200) || undefined, log: [...r.log, { at: now(), what: `${status}: ${clean(why, 120)}` }] }))).rec;

/** The owner hears about each online payment (dashboard bell lists the receipt; email and WhatsApp per Settings → Notifications). */
const alertOwner = async (r: PayRecord) => {
  const amount = payMoney(r.minor, r.currency);
  queueWhatsApp('owner_payment', { values: [r.customer.name || '—', amount, `${r.provider === 'stripe' ? 'Stripe' : 'SSLCommerz'} · ${r.txnId || ''}`, r.title] });
  const i = await loadIntegrations();
  const site = (await loadSiteDoc().catch(() => null))?.data.settings as { email?: string } | undefined;
  const to = site?.email || i.resend?.from?.replace(/^.*<|>.*$/g, '');
  if (!i.resend?.apiKey || !to || !(await ownerAlertOn('payment', 'email'))) return;
  const esc = (s: string) => s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
  const review = r.status === 'review';
  await sendMail(i, to, `${review ? 'Check this payment' : 'Paid online'}: ${amount} · ${r.title}`,
    `<div style="font-family:Arial,sans-serif;max-width:560px;margin:auto"><h2>${review ? 'An online payment needs your check' : 'Online payment received'}</h2>
<p><b>${esc(amount)}</b> · ${esc(r.title)}<br>${esc(r.provider === 'stripe' ? 'Stripe' : 'SSLCommerz')} · ${esc(r.txnId || '')}${r.test ? ' · TEST' : ''}</p>
${review ? '<p>The provider marked it as risky. Open Dashboard → Settings → Payments → Online payments to approve it after checking.</p>' : ''}</div>`);
};
