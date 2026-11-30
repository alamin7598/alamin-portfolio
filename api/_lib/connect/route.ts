/**
 * Public side of online payments and the calendar sync, served by api/blog.ts (vercel.json rewrites):
 *   GET       ?action=pay_offer&purpose=&k=&lang=   may this secret link pay online now? (amount, provider, labels)
 *   POST      ?action=pay_start                      { purpose, k, lang } → { url } of the provider's hosted page
 *   GET|HEAD|POST ?action=pay_page&id=pay_…          /pay/<id>: the result page (SSLCommerz posts back here; Stripe returns
 *                                                    with session_id). Each is checked with the provider before anything changes.
 *   GET|HEAD  ?action=pay_page&id=…&md=1             /pay/<id>.md and "Accept: text/markdown"
 *   POST      ?action=pay_ipn                        /pay/ipn: SSLCommerz IPN (checked with the validation API)
 *   POST      ?action=pay_webhook                    /pay/stripe-webhook: Stripe webhook (signature over the raw body)
 *   POST      ?action=gcal_sync                      cron: Authorization: Bearer <CRON_SECRET> → Google Calendar sync
 */
import { clientIp, HttpError, json, makeThrottle, type Req, type Res } from '../http.js';
import { isConfigured } from '../store.js';
import { safeEqual } from '../auth.js';
import { keepPrivate, maintenanceGate } from '../maintenance.js';
import { apply, gatewayOnImpl, loadPay, markUnpaid, settle, startCheckoutImpl } from './payments.js';
import { payableFor, setPayOrigin } from './payables.js';
import { providersReady, providerTest, sslczEnv, sslczQuery, sslczSignOk, sslczValidate, stripeCheck, stripeEnv, stripeEvent, stripeSession, stripeSignatureOk } from './providers.js';
import { payMarkdown, payPage, pLang, T } from './page.js';
import { runGcalSync } from './gcal.js';
import { PAY_ID, payGatewayOf, payMoney, routeProvider, toMinor, type PayRecord } from '../../../shared/connect.js';

export const CONNECT_ACTIONS = ['pay_offer', 'pay_start', 'pay_page', 'pay_ipn', 'pay_webhook', 'gcal_sync'];

const offers = makeThrottle({ max: 120, windowMs: 10 * 60_000, globalMax: 4000 });
const starts = makeThrottle({ max: 12, windowMs: 10 * 60_000, globalMax: 400, message: 'Too many payment attempts. Please try again later.' });
const pages = makeThrottle({ max: 120, windowMs: 10 * 60_000, globalMax: 4000 });
const hooks = makeThrottle({ max: 600, windowMs: 10 * 60_000, globalMax: 6000 });
const checks = new Map<string, number>(); // a pending page asks the provider at most every 10 s per payment

const MAX = 256_000;
/**
 * The exact request body. Our Node server leaves the stream unread; on Vercel the body may already be buffered (rawBody,
 * a Buffer or a string). null when only a parsed object is left.
 */
export const rawBody = async (req: Req): Promise<Buffer | null> => {
  const r = (req as any).rawBody;
  if (Buffer.isBuffer(r)) return r;
  if (typeof r === 'string') return Buffer.from(r);
  const body = (req as any).body;
  if (Buffer.isBuffer(body)) return body;
  if (typeof body === 'string') return Buffer.from(body);
  if (body && typeof body === 'object') return null;
  if (!(req as any).readableEnded && typeof (req as any)[Symbol.asyncIterator] === 'function') {
    const chunks: Buffer[] = [];
    let size = 0;
    for await (const c of req as any) {
      const b = Buffer.isBuffer(c) ? c : Buffer.from(c);
      size += b.length;
      if (size > MAX) throw new HttpError(413, 'Payload too large');
      chunks.push(b);
    }
    return Buffer.concat(chunks);
  }
  return Buffer.alloc(0);
};
/** A form post (SSLCommerz) or JSON, as flat strings. */
const formBody = async (req: Req): Promise<Record<string, string>> => {
  const body = (req as any).body;
  const flat = (o: any) => Object.fromEntries(Object.entries(o || {}).filter(([, v]) => v != null && typeof v !== 'object').slice(0, 200).map(([k, v]) => [k.slice(0, 60), String(v).slice(0, 2000)]));
  if (body && typeof body === 'object' && !Buffer.isBuffer(body)) return flat(body);
  const raw = (await rawBody(req))?.toString('utf8') || '';
  if (!raw) return {};
  if (/json/i.test(String(req.headers['content-type'] || ''))) { try { return flat(JSON.parse(raw)); } catch { return {}; } }
  return flat(Object.fromEntries(new URLSearchParams(raw)));
};

const send = (res: Res, status: number, type: string, body: string, head = false) => {
  res.status(status);
  res.setHeader('Content-Type', type);
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Robots-Tag', 'noindex, nofollow');
  res.send(head ? '' : body);
};
const want = (r: PayRecord) => ({ tranId: r.id, payId: r.id, minor: r.minor, currency: r.currency });

/** SSLCommerz: a val_id from a callback, checked with the validation API. */
const sslFromCallback = async (rec: PayRecord, b: Record<string, string>, via: string) => {
  if (b.val_id) {
    const v = await sslczValidate(b.val_id, want(rec));
    if (v.ok) return settle(rec.id, { txnId: v.txnId || b.val_id, method: v.method, risky: v.risky, via });
    console.error('SSLCommerz payment refused:', rec.id, v.reason);
    // Only SSLCommerz's own word about OUR transaction marks it unpaid (an unknown val_id changes nothing).
    if (v.tranId === rec.id && ['FAILED', 'CANCELLED', 'UNATTEMPTED', 'EXPIRED'].includes(v.status)) return markUnpaid(rec.id, v.status === 'CANCELLED' ? 'cancelled' : 'failed', v.reason || v.status);
    return rec;
  }
  const st = String(b.status || '').toUpperCase();
  if (st === 'FAILED' || st === 'CANCELLED' || st === 'UNATTEMPTED' || st === 'EXPIRED') return markUnpaid(rec.id, st === 'CANCELLED' ? 'cancelled' : 'failed', `${via}: ${st}`);
  return rec;
};

/** "Is it paid yet?" for a pending record (the page's own refresh): asks the provider, at most every 10 seconds. */
const recheck = async (rec: PayRecord, sessionId = ''): Promise<PayRecord> => {
  if (rec.status !== 'pending') return rec;
  const last = checks.get(rec.id) || 0;
  if (Date.now() - last < 10_000) return rec;
  checks.set(rec.id, Date.now());
  if (checks.size > 2000) checks.clear();
  if (rec.provider === 'stripe') {
    const id = sessionId || rec.providerRef || '';
    if (!id) return rec;
    const s = await stripeSession(id);
    const v = stripeCheck(s, want(rec));
    if (v.ok && v.paid) return settle(rec.id, { txnId: v.txnId, method: v.method, via: 'Stripe check' });
    if (s?.status === 'expired') return markUnpaid(rec.id, 'cancelled', 'checkout expired');
    return rec;
  }
  const v = await sslczQuery(want(rec));
  if (v?.ok) return settle(rec.id, { txnId: v.txnId, method: v.method, risky: v.risky, via: 'SSLCommerz check' });
  return rec;
};
export const recheckPay = recheck;

export const connectRoute = async (req: Req, res: Res, action: string, origin: string, settings: unknown): Promise<void> => {
  const read = req.method === 'GET' || req.method === 'HEAD';
  const head = req.method === 'HEAD';
  if (!isConfigured()) throw new HttpError(503, 'Storage is not connected', 'not_configured');
  setPayOrigin(origin);

  if (action === 'pay_offer' && read) {
    offers(clientIp(req));
    const l = pLang(req.query.lang);
    const purpose = String(req.query.purpose || '');
    const off = () => json(res, 200, { on: false }, { 'X-Robots-Tag': 'noindex' });
    if (!gatewayOnImpl(settings, purpose as any)) return off();
    const p = await payableFor(purpose, String(req.query.k || ''), settings);
    const provider = p && routeProvider(p.currency, payGatewayOf(settings), providersReady());
    if (!p || !provider) return off();
    const u = T[l];
    return json(res, 200, {
      on: true, provider, amount: payMoney(toMinor(p.amount, p.currency), p.currency), currency: p.currency, test: providerTest(provider),
      label: u.payOnline, methods: provider === 'sslcommerz' ? u.bd : u.intl, manual: u.orManual, test_note: u.test, busy: u.redirecting,
    }, { 'X-Robots-Tag': 'noindex' });
  }

  if (action === 'pay_start' && req.method === 'POST') {
    starts(clientIp(req));
    // A custom header: a form on another site cannot start a payment in a visitor's name.
    if (req.headers['x-requested-with'] !== 'portfolio-pay') throw new HttpError(403, 'Forbidden', 'csrf');
    const b = await formBody(req);
    const purpose = String(b.purpose || '');
    if (!gatewayOnImpl(settings, purpose as any)) throw new HttpError(409, 'Online payment is not available. Please use another payment method.', 'gateway_off');
    const p = await payableFor(purpose, String(b.k || ''), settings);
    if (!p) throw new HttpError(409, 'There is nothing to pay online here now.', 'nothing_due');
    const go = await startCheckoutImpl({ purpose: p.purpose, refId: p.refId, amount: p.amount, currency: p.currency, title: p.title, customer: p.customer, returnUrl: origin + p.returnPath, lang: pLang(b.lang) });
    if (!go) throw new HttpError(409, 'Online payment is not available for this currency. Please use another payment method.', 'no_provider');
    return json(res, 200, { url: go.url });
  }

  if (action === 'pay_page' && (read || req.method === 'POST')) {
    pages(clientIp(req));
    const id = String(req.query.id || '');
    let rec = PAY_ID.test(id) ? await loadPay(id) : null;
    const l = pLang(req.query.lang, rec?.lang || 'en');
    if (req.method === 'POST') {
      // SSLCommerz brings the buyer back with a form post: checked with the provider, then a normal page load (no resubmission).
      const b = await formBody(req);
      if (rec && rec.provider === 'sslcommerz' && (rec.status === 'pending' || rec.status === 'failed' || rec.status === 'cancelled')) {
        try { await sslFromCallback(rec, b, 'return'); } catch (e: any) { console.error('SSLCommerz return check failed:', e?.message); }
      }
      res.status(303);
      res.setHeader('Location', `/pay/${rec ? rec.id : ''}${l === 'en' ? '' : `?lang=${l}`}`);
      res.setHeader('Cache-Control', 'no-store');
      res.send('');
      return;
    }
    const md = req.query.md === '1' || /text\/markdown/i.test(String(req.headers.accept || ''));
    res.setHeader('Vary', 'Accept');
    if (rec && rec.status === 'pending') {
      if (req.query.s === 'cancel' && rec.provider === 'stripe') rec = await markUnpaid(rec.id, 'cancelled', 'cancelled on the checkout page');
      else rec = await recheck(rec, String(req.query.session_id || '')).catch(e => { console.error('payment check failed:', e?.message); return rec!; });
    }
    if (rec && rec.status === 'paid' && rec.applied === 'no') rec = await apply(rec.id);
    const gate = await maintenanceGate(req, res, settings, md ? 'md' : 'html');
    if (gate.handled) return;
    if (gate.bypass) keepPrivate(res);
    if (md) return send(res, rec ? 200 : 404, 'text/markdown; charset=utf-8', payMarkdown(rec, l, origin), head);
    // A pending page refreshes itself for about two minutes, then says what to do.
    const n = Math.min(30, Number(req.query.n) || 0);
    const fresh = rec && rec.status === 'pending' && Date.now() - Date.parse(rec.updatedAt) < 2 * 60_000 && n < 24;
    const again = fresh ? `/pay/${rec!.id}?${l === 'en' ? '' : `lang=${l}&`}n=${n + 1}` : '';
    return send(res, rec ? 200 : 404, 'text/html; charset=utf-8', payPage(rec, l, origin, again), head);
  }

  if (action === 'pay_ipn' && req.method === 'POST') {
    hooks(clientIp(req));
    if (!sslczEnv().ok) throw new HttpError(503, 'Not set up', 'not_set_up');
    const b = await formBody(req);
    const rec = await loadPay(b.tran_id || b.value_a);
    if (!rec || rec.provider !== 'sslcommerz') throw new HttpError(404, 'Unknown transaction', 'not_found');
    if (sslczSignOk(b) === false) throw new HttpError(400, 'Bad signature', 'bad_signature');
    await sslFromCallback(rec, b, 'IPN');
    return json(res, 200, { ok: true });
  }

  if (action === 'pay_webhook' && req.method === 'POST') {
    hooks(clientIp(req));
    const e = stripeEnv();
    // Nothing unsigned is ever accepted: switched off until the webhook secret is set.
    if (!e.ok || !e.webhookSecret) throw new HttpError(503, 'Not set up', 'not_set_up');
    const sig = req.headers['stripe-signature'];
    const raw = await rawBody(req);
    let event: any;
    if (raw && raw.length) {
      const v = stripeSignatureOk(raw, sig, e.webhookSecret);
      if (v !== 'ok') throw new HttpError(400, v === 'stale' ? 'Signature too old' : 'Bad signature', 'bad_signature');
      try { event = JSON.parse(raw.toString('utf8')); } catch { throw new HttpError(400, 'Invalid JSON'); }
    } else {
      // The host parsed the body already: the signature is checked over Stripe's own formatting, and when that cannot be
      // rebuilt the event is read back from Stripe with the secret key (only Stripe's own copy is trusted).
      const parsed = (req as any).body;
      if (!parsed || typeof parsed !== 'object' || !sig) throw new HttpError(400, 'Bad signature', 'bad_signature');
      const ok = [JSON.stringify(parsed, null, 2), JSON.stringify(parsed)].some(s => stripeSignatureOk(s, sig, e.webhookSecret) === 'ok');
      event = ok ? parsed : await stripeEvent(String(parsed.id || '')).catch(() => null);
      if (!event) throw new HttpError(400, 'Bad signature', 'bad_signature');
    }
    const type = String(event?.type || '');
    const s = event?.data?.object;
    if (type.startsWith('checkout.session.') && s) {
      const rec = await loadPay(String(s.client_reference_id || s.metadata?.payId || ''));
      if (rec && rec.provider === 'stripe') {
        const v = stripeCheck(s, want(rec));
        if (!v.ok) console.error('Stripe payment refused:', rec.id, v.reason);
        else if ((type === 'checkout.session.completed' || type === 'checkout.session.async_payment_succeeded') && v.paid) await settle(rec.id, { txnId: v.txnId, method: v.method, via: 'Stripe webhook' });
        else if (type === 'checkout.session.async_payment_failed') await markUnpaid(rec.id, 'failed', 'payment failed');
        else if (type === 'checkout.session.expired') await markUnpaid(rec.id, 'cancelled', 'checkout expired');
      }
    }
    return json(res, 200, { received: true });
  }

  if (action === 'gcal_sync' && req.method === 'POST') {
    const secret = String(process.env.CRON_SECRET || '');
    const given = String(req.headers.authorization || '').replace(/^Bearer\s+/i, '').trim();
    if (!secret || secret.length < 16 || !safeEqual(given, secret)) throw new HttpError(401, 'Unauthorized', 'unauthorized');
    const r = await runGcalSync();
    return json(res, 200, { ok: r.ok, created: r.created, updated: r.updated, deleted: r.deleted, skipped: r.skipped });
  }

  throw new HttpError(404, 'Not found', 'not_found');
};
