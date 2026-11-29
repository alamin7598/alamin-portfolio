import { HttpError } from '../http.js';
import { getDoc, createDoc } from '../store.js';
import { safeEqual } from '../auth.js';
import { loadSettings } from '../booking.js';
import { loadIntegrations } from '../integrations.js';
import { sendMail } from '../mail.js';
import { queueWhatsApp } from '../whatsapp.js';
import { ownerAlertOn } from '../notify.js';
import { releasePromo, takePromo, validatePromo } from '../promo.js';
import { addPayment, emailReceipt, escHtml, issueDoc, listClients, loadConfig, mailFrame, mutateDoc, receiptLink, saveClient, saveDoc, type Client } from '../billing.js';
import { gatewayOn, startCheckout, type PaidEvent } from '../gateway.js';
import { bookingMethod } from '../../../shared/appointments.js';
import { currencyOf, money, type BillingConfig } from '../../../shared/billing.js';
import {
  STATUS_LABEL, cleanCart, deliveryFor, nextStatuses, orderLapsed, orderPath, priceCart, summarizeOrder, tx, S_LANGS,
  type DeliveryQuote, type DownloadGrant, type Order, type OrderLine, type OrderStatus, type OrderSummary, type PayMode, type SLang, type ShopSettings,
} from '../../../shared/shop.js';
import {
  ORDER_ID, P, clean, cleanEmail, cleanPhone, cleanText, giveStock, loadProducts, loadShopSettings, partsOf, siteSettings, mutate, newId, nextOrderNumber, secret, shopView, takeStock, trackedIds,
  type ShopView,
} from './data.js';

/**
 * Orders: made from the cart (priced again here from the catalog), stock taken in the same step, a number from the
 * counter, then paid one of three ways:
 *  - manual: the buyer pays with a method from Settings → Payments (or the Bangla QR) and sends the transaction ID;
 *    the owner checks it and verifies (Orders page). Always offered.
 *  - online: only when a payment gateway is set up (api/_lib/gateway.ts); paid through onGatewayPaid('order').
 *  - cash on delivery: physical orders, when switched on in Settings → Store; paid when it is delivered.
 * Paid orders get an invoice with its receipt from billing, and digital items get expiring download links.
 * Unpaid orders that sent nothing to check are cancelled after the time in Settings → Store; their stock and promo
 * use go back.
 */

type Index = { orders: OrderSummary[] };
const MAX_ORDERS = 20_000;
const MONEY_HOLD_DAYS = 7; // a sent transaction ID holds the order this long while the owner checks it

export const loadIndex = async (): Promise<OrderSummary[]> => (await getDoc<Index>(P.index))?.data.orders || [];
export const loadOrder = async (id: string): Promise<Order | null> => (ORDER_ID.test(id) ? (await getDoc<Order>(P.order(id)))?.data ?? null : null);
const putSummary = (o: Order) => mutate<Index>(P.index, () => ({ orders: [] }), cur => {
  const s = summarizeOrder(o);
  const has = cur.orders.some(x => x.id === o.id);
  return { orders: has ? cur.orders.map(x => (x.id === o.id ? s : x)) : [s, ...cur.orders].slice(0, MAX_ORDERS) };
});

/** Changes one order with compare-and-set (`fn` may throw to refuse), then its line in the list. */
export const updateOrder = async (id: string, fn: (o: Order) => Order | Promise<Order>): Promise<Order> => {
  if (!ORDER_ID.test(id)) throw new HttpError(404, 'Order not found', 'not_found');
  if (!(await getDoc<Order>(P.order(id)))) throw new HttpError(404, 'Order not found', 'not_found');
  const next = await mutate<Order>(P.order(id), () => { throw new HttpError(404, 'Order not found', 'not_found'); }, async o => {
    const n = await fn(o);
    n.updatedAt = new Date().toISOString();
    return n;
  });
  await putSummary(next);
  return next;
};
const event = (by: Order['history'][number]['by'], status?: OrderStatus, note?: string) => ({ at: new Date().toISOString(), by, ...(status ? { status } : {}), ...(note ? { note } : {}) });

/* ------------------------------------------------------------------ payment options */

const BRAND: [RegExp, string][] = [[/bkash|বিকাশ/i, '#E2136E'], [/nagad|নগদ/i, '#F7941D'], [/rocket|রকেট/i, '#8C3494'], [/upay|উপায়/i, '#00A3E0'], [/bank|ব্যাংক/i, '#2563EB']];
export const brandOf = (label: string) => BRAND.find(([re]) => re.test(label))?.[1] || '#C026D3';

/** The manual ways to pay (Settings → Payments: methods with an account, and the Bangla QR). Always shown. */
export const manualPayment = async (l: SLang, cfg?: BillingConfig) => {
  const [s, c] = await Promise.all([loadSettings(), cfg ? Promise.resolve(cfg) : loadConfig()]);
  const pick = (b: { en?: string; bn?: string; ar?: string } | undefined) => ((b as any)?.[l] || b?.en || b?.bn || '').trim();
  const qr = c.qrs[0];
  return {
    methods: s.payment.methods.filter(bookingMethod).map(m => ({ id: m.id, label: m.label, account: m.account, instructions: pick(m.instructions), color: brandOf(m.label) })),
    note: pick(s.payment.note),
    qr: qr?.image ? { label: qr.label || 'Bangla QR', image: qr.image, caption: qr.caption || '' } : null,
  };
};
export type ManualPayment = Awaited<ReturnType<typeof manualPayment>>;

/* ------------------------------------------------------------------ the cart */

const langOf = (v: unknown): SLang => (S_LANGS.includes(v as SLang) ? (v as SLang) : 'en');

/**
 * What the cart page shows: lines priced from the catalog, problems (gone, out of stock, too many), the promo
 * code's discount, delivery areas and charge, and the total. Nothing is stored or counted.
 */
export const quote = async (body: any, settings: unknown, view?: ShopView) => {
  const v = view || await shopView(settings);
  const q = priceCart(cleanCart(body?.lines), v.items, v.s, v.parts);
  const l = langOf(body?.lang);
  let discount = 0;
  let promo: { code: string; label: string } | null = null;
  let promoError = '';
  const code = clean(body?.promo, 40);
  if (code && v.parts.promos && q.lines.length) {
    const r = await validatePromo(code, promoCtx(q.lines, v.s.currency), { lang: l });
    if (r.valid && r.promo) { discount = Math.min(q.subtotal, r.discount); promo = { code: r.promo.code, label: r.label }; }
    else promoError = r.problem === 'expired' ? 'expired' : r.problem === 'usedUp' ? 'usedUp' : r.problem === 'scope' || r.problem === 'nothing' || r.problem === 'currency' ? 'scope' : 'invalid';
  }
  const value = q.subtotal - discount;
  const areas = q.physical && v.parts.delivery ? v.s.delivery.areas.filter(a => a.active).map(a => deliveryFor(a, value, v.s)) : [];
  const area = areas.find(a => a.areaId === clean(body?.areaId, 40)) || null;
  const charge = area ? area.charge : 0;
  return {
    ...q, areas, area, discount, promo, promoError, delivery: charge, total: value + charge,
    needsArea: areas.length > 0,
    cod: q.physical && v.parts.delivery && v.s.delivery.cod,
    gateway: gatewayOn(settings),
    freeOver: q.physical && v.parts.delivery ? v.s.delivery.freeOver : 0,
  };
};

const promoCtx = (lines: { itemId: string; categoryId: string; amount: number }[], currency: string) =>
  ({ kind: 'invoice' as const, currency, lines: lines.map(x => ({ catalogId: x.itemId, categoryId: x.categoryId || undefined, amount: x.amount })) });

/* ------------------------------------------------------------------ placing an order */

/**
 * A buyer places an order. Everything is checked again here: prices from the catalog, stock (taken in one
 * compare-and-set write), the promo code (one use taken), delivery area and payment choice.
 */
export const createOrder = async (body: any, origin: string, settings: unknown): Promise<{ order: Order; pay: { url: string } | null }> => {
  await sweepLapsed({ force: true }).catch(e => console.error('order sweep failed:', e?.message));
  const v = await shopView(settings);
  const l = langOf(body?.lang);
  const q = await quote(body, settings, v);
  if (!q.lines.length) throw new HttpError(400, 'Your cart is empty.', 'empty');
  if (q.problems.length) throw new HttpError(409, 'Some items in your cart changed. Please check your cart again.', 'cart_changed');
  const name = clean(body?.name, 80);
  const phone = cleanPhone(body?.phone);
  const email = cleanEmail(body?.email);
  if (name.length < 2) throw new HttpError(400, 'Please enter your name.', 'bad_name');
  if (phone.replace(/\D/g, '').length < 6) throw new HttpError(400, 'Please enter your phone number.', 'bad_phone');
  if (clean(body?.email, 120) && !email) throw new HttpError(400, 'Please enter a valid email.', 'bad_email');
  if (q.digital && !email) throw new HttpError(400, 'Please enter your email: your download links are sent there.', 'bad_email');
  const address = cleanText(body?.address, 400);
  if (q.physical && address.length < 6) throw new HttpError(400, 'Please enter the delivery address.', 'bad_address');
  if (q.needsArea && !q.area) throw new HttpError(400, 'Please choose the delivery area.', 'bad_area');
  if (clean(body?.promo, 40) && q.promoError) throw new HttpError(400, 'This promo code cannot be used for this order.', 'bad_promo');
  const choice: PayMode = body?.payment === 'cod' ? 'cod' : body?.payment === 'online' ? 'gateway' : 'manual';
  if (choice === 'cod' && !q.cod) throw new HttpError(400, 'Cash on delivery is not available for this order.', 'no_cod');
  if (choice === 'gateway' && !q.gateway) throw new HttpError(400, 'Online payment is not available right now.', 'no_gateway');

  // A promo code: one use taken now (compare-and-set in api/_lib/promo.ts); given back if the order is not made,
  // and later when it is cancelled or runs out unpaid.
  let promo: Order['promo'];
  if (q.promo) {
    const r = await takePromo(q.promo.code, promoCtx(q.lines, v.s.currency), 'invoices', 'order');
    promo = { code: r.code, off: Math.min(q.subtotal, r.off), taken: true };
  }
  const giveBackPromo = () => (promo ? releasePromo(promo.code, promo.off, v.s.currency, 'invoices').catch(e => console.error('promo release failed:', e?.message)) : undefined);
  const tracked = trackedIds(v.products);
  let held = false;
  try {
    held = await takeStock(q.lines.map(x => ({ itemId: x.itemId, qty: x.qty, title: tx(x.title, l) })), tracked);
  } catch (e) { await giveBackPromo(); throw e; }

  const discount = promo?.off || 0;
  const value = q.subtotal - discount;
  const delivery: DeliveryQuote | null = q.area ? (() => { const a = v.s.delivery.areas.find(x => x.id === q.area!.areaId)!; return deliveryFor(a, value, v.s); })() : null;
  const total = value + (delivery?.charge || 0);
  const now = Date.now();
  const mode: PayMode = total <= 0 ? 'free' : choice;
  const id = newId('or');
  const lines: OrderLine[] = q.lines.map(x => {
    const p = v.products[x.itemId];
    return { itemId: x.itemId, kind: x.kind, title: x.title, qty: x.qty, price: x.price, amount: x.amount, categoryId: x.categoryId || undefined, category: x.category || undefined, unit: x.unit,
      ...(x.kind === 'physical' && p?.weight ? { weight: p.weight } : {}), ...(x.kind === 'physical' && p?.size ? { size: p.size } : {}) };
  });
  let order: Order;
  try {
    order = {
      id, number: await nextOrderNumber(v.s.prefix, new Date(now)), token: `${id}.${secret()}`, lang: l,
      status: mode === 'cod' ? 'processing' : 'pending_payment', createdAt: new Date(now).toISOString(), updatedAt: new Date(now).toISOString(),
      buyer: { name, phone, email, address: q.physical ? address : '', areaId: delivery?.areaId || '' },
      note: cleanText(body?.note, 600), lines, currency: v.s.currency, subtotal: q.subtotal, discount, ...(promo ? { promo } : {}), delivery, total,
      payment: { mode, method: mode === 'cod' ? 'Cash on delivery' : '', txId: '', sender: '', submittedAt: '', paidAt: '', amount: 0 },
      expiresAt: mode === 'manual' || mode === 'gateway' ? new Date(now + v.s.unpaidHours * 3600_000).toISOString() : '',
      stockHeld: held, downloads: [],
      history: [event('buyer', mode === 'cod' ? 'processing' : 'pending_payment', mode === 'cod' ? 'Cash on delivery' : undefined)],
    };
    await createDoc(P.order(id), order);
    await mutate<Index>(P.index, () => ({ orders: [] }), cur => ({ orders: [summarizeOrder(order), ...cur.orders].slice(0, MAX_ORDERS) }));
  } catch (e) {
    if (held) await giveStock(q.lines, tracked).catch(x => console.error('stock give-back failed:', x?.message));
    await giveBackPromo();
    throw e;
  }
  if (mode === 'free') order = await markPaid(id, { method: 'Free', by: 'system' }, origin);
  void alertOwner(order, origin).catch(e => console.error('order alert failed:', e?.message));
  if (mode !== 'free') void notifyBuyer(order, origin, 'placed').catch(() => undefined);
  let pay: { url: string } | null = null;
  if (mode === 'gateway') pay = await checkoutFor(order, origin, settings).catch(e => { console.error('checkout failed:', e?.message); return null; });
  return { order, pay };
};

const checkoutFor = async (o: Order, origin: string, settings: unknown) => {
  if (!gatewayOn(settings)) return null;
  const cur = currencyOf(o.currency, (await loadConfig()).currencies);
  return startCheckout({
    purpose: 'order', refId: o.id, amount: o.total / 10 ** cur.decimals, currency: o.currency, title: `Order ${o.number}`,
    customer: { name: o.buyer.name, email: o.buyer.email || undefined, phone: o.buyer.phone || undefined }, returnUrl: `${origin}${orderPath(o.token, o.lang)}`,
  });
};

/* ------------------------------------------------------------------ the buyer's own page */

export const orderByToken = async (tok: unknown): Promise<Order> => {
  const t = String(tok || '').slice(0, 120);
  const id = t.split('.')[0];
  const o = ORDER_ID.test(id) ? await loadOrder(id) : null;
  if (!o || !safeEqual(o.token, t)) throw new HttpError(404, 'Order not found', 'not_found');
  return o;
};

/** The buyer sends the transaction ID of a manual payment; the owner verifies it in the dashboard. */
export const submitPayment = async (tok: unknown, body: any, origin: string) => {
  const o = await orderByToken(tok);
  if (o.status !== 'pending_payment' || o.payment.paidAt) throw new HttpError(409, 'This order is not waiting for a payment.', 'not_pending');
  if (orderLapsed(o)) throw new HttpError(409, 'The payment time for this order ran out. Please place a new order.', 'lapsed');
  const pay = await manualPayment(o.lang);
  const method = pay.methods.find(m => m.id === body?.method) || (body?.method === 'qr' && pay.qr ? { label: pay.qr.label } : null);
  const txId = clean(body?.txId, 40);
  if (!method) throw new HttpError(400, 'Choose how you paid.', 'bad_method');
  if (txId.length < 4) throw new HttpError(400, 'Enter the transaction ID from your payment message.', 'bad_tx');
  const out = await updateOrder(o.id, x => {
    if (x.status !== 'pending_payment' || x.payment.paidAt) throw new HttpError(409, 'This order is not waiting for a payment.', 'not_pending');
    x.payment = { ...x.payment, mode: 'manual', method: method.label, txId, sender: clean(body?.sender, 40), submittedAt: new Date().toISOString() };
    // Held while the owner checks the payment.
    x.expiresAt = new Date(Date.now() + MONEY_HOLD_DAYS * 86_400_000).toISOString();
    x.history.push(event('buyer', undefined, `Payment sent: ${method.label} · ${txId}`));
    return x;
  });
  const amount = money(o.total, currencyOf(o.currency));
  queueWhatsApp('owner_payment', { values: [o.buyer.name, amount, `${method.label} · ${txId}`, `Order ${o.number}`] });
  const i = await loadIntegrations();
  if (i.resend?.from && await ownerAlertOn('payment', 'email')) {
    void sendMail(i, i.resend.from.replace(/^.*<|>.*$/g, ''), `Order payment to check: ${o.number} (${method.label} ${txId})`,
      `<p>${escHtml(o.buyer.name)} sent <b>${escHtml(amount)}</b> for order <b>${escHtml(o.number)}</b>: ${escHtml(method.label)} · ${escHtml(txId)}.</p><p><a href="${escHtml(origin)}/#admin">Open the dashboard → Orders</a></p>`);
  }
  return out;
};

/** "Pay online" on the order page (only while a gateway is set up). */
export const payOnline = async (tok: unknown, origin: string, settings: unknown) => {
  const o = await orderByToken(tok);
  if (o.status !== 'pending_payment' || o.payment.paidAt || orderLapsed(o)) throw new HttpError(409, 'This order is not waiting for a payment.', 'not_pending');
  const go = await checkoutFor(o, origin, settings);
  if (!go) throw new HttpError(409, 'Online payment is not available right now.', 'no_gateway');
  if (o.payment.mode !== 'gateway') await updateOrder(o.id, x => { x.payment.mode = 'gateway'; return x; });
  return go;
};

/* ------------------------------------------------------------------ paid */

type PaidInput = { method: string; reference?: string; provider?: string; amount?: number; by: 'owner' | 'gateway' | 'system'; txn?: string };

/**
 * Records that the order is paid in full. Idempotent: an order that is already paid is returned as it is (a gateway
 * can report the same payment twice). Then, outside the order's write: the invoice and receipt in billing, the
 * download links, and the email to the buyer.
 */
export const markPaid = async (id: string, p: PaidInput, origin: string): Promise<Order> => {
  const [s, products, settings] = await Promise.all([loadShopSettings(), loadProducts(), siteSettings()]);
  const downloadsOn = partsOf(settings).downloads;
  let already = false;
  let o = await updateOrder(id, x => {
    if (x.payment.paidAt) { already = true; return x; }
    if (x.status === 'cancelled' || x.status === 'refunded') throw new HttpError(409, 'This order was cancelled.', 'closed');
    const now = new Date();
    x.payment = { ...x.payment, method: p.method || x.payment.method || 'Manual', txId: p.reference || x.payment.txId, paidAt: now.toISOString(), amount: x.total, ...(p.provider ? { provider: p.provider, mode: 'gateway' as const } : {}) };
    x.expiresAt = '';
    const allDigital = x.lines.every(l => l.kind === 'digital');
    if (x.status === 'pending_payment') x.status = allDigital && downloadsOn ? 'delivered' : 'paid';
    x.history.push(event(p.by, x.status, `Paid: ${x.payment.method}${x.payment.txId ? ` · ${x.payment.txId}` : ''}`));
    if (downloadsOn) x.downloads = grantsFor(x, products, s, now);
    return x;
  });
  if (already) return o;
  if (o.total > 0) {
    try {
      const r = await receiptFor(o, origin);
      o = await updateOrder(o.id, x => { x.payment = { ...x.payment, invoiceId: r.invoiceId, receipt: r.receipt, receiptLink: r.link }; return x; });
    } catch (e) {
      // The receipt could not be made (a currency missing in billing): the order stays paid, the owner sees no receipt.
      console.error('order receipt failed:', (e as Error)?.message);
    }
  }
  await notifyBuyer(o, origin, 'paid').catch(() => undefined);
  return o;
};

/** Download links for the digital lines (a product without a file gets none: the owner sends it by hand). */
const grantsFor = (o: Order, products: Record<string, { file?: string }>, s: ShopSettings, now: Date): DownloadGrant[] =>
  o.lines.filter(l => l.kind === 'digital' && products[l.itemId]?.file).map(l => {
    const gid = newId('dl', 5);
    return { id: gid, itemId: l.itemId, title: l.title, token: `${o.id}.${gid}.${secret(18)}`, limit: s.downloads.limit, used: 0, expiresAt: new Date(now.getTime() + s.downloads.days * 86_400_000).toISOString(), revoked: false, file: products[l.itemId]!.file };
  });

/** The billing client for the buyer: one with the same email (or phone), else a new one. */
const clientFor = async (o: Order): Promise<Client> => {
  const list = await listClients();
  const digits = o.buyer.phone.replace(/\D/g, '');
  const hit = list.find(c => (o.buyer.email && c.email === o.buyer.email) || (!o.buyer.email && digits.length >= 6 && (c.phone || '').replace(/\D/g, '') === digits));
  if (hit) return hit;
  return saveClient({ name: o.buyer.name, email: o.buyer.email, phone: o.buyer.phone, address: o.buyer.address, currency: o.currency, notes: 'Shop' });
};

/** An invoice for the order (issued at once, its reminders off) with the payment on it, through billing. */
const receiptFor = async (o: Order, origin: string) => {
  const client = await clientFor(o);
  const print = o.lang === 'bn' ? 'bn' : o.lang === 'ar' ? 'ar' : 'en';
  const lines = [
    ...o.lines.map((l, i) => ({ id: `s${i + 1}`, title: l.title.en, titleAlt: o.lang !== 'en' ? tx(l.title, o.lang) : undefined, qty: l.qty, price: l.price, unit: l.unit, catalogId: l.itemId, category: l.category })),
    ...(o.delivery && o.delivery.charge > 0 ? [{ id: 'sd', title: `Delivery — ${o.delivery.name.en}`, qty: 1, price: o.delivery.charge }] : []),
    ...(o.promo && o.discount > 0 ? [{ id: 'sp', title: `Promo ${o.promo.code}`, qty: 1, price: -o.discount, promo: o.promo.code }] : []),
  ];
  const draft = await saveDoc({
    kind: 'invoice', clientId: client.id, currency: o.currency, print, project: { title: `Order ${o.number}`, ref: o.number },
    lines, discount: { type: 'amount', value: 0 }, tax: { rate: 0, label: '' }, showBdt: false,
  });
  const issued = await issueDoc(draft.id);
  await mutateDoc(issued.id, d => { d.remindersOff = true; return d; });
  // The promo use was taken when the order was placed: billing does not count it again.
  const { doc, paymentId } = await addPayment(issued.id, { amount: o.total, method: o.payment.method || 'Manual', reference: o.payment.txId || undefined, note: `Shop order ${o.number}` });
  if (o.buyer.email) await emailReceipt(doc, paymentId, origin).catch(() => false);
  return { invoiceId: doc.id, receipt: doc.payments.find(x => x.id === paymentId)?.number || '', link: receiptLink(origin, doc, paymentId) };
};

/** The owner checks the transaction the buyer sent and confirms it. */
export const verifyPayment = async (id: string, origin: string) => {
  const o = await loadOrder(id);
  if (!o) throw new HttpError(404, 'Order not found', 'not_found');
  if (o.payment.paidAt) throw new HttpError(409, 'Already paid.', 'paid');
  if (!o.payment.txId) throw new HttpError(409, 'No payment was sent for this order yet.', 'no_payment');
  return markPaid(id, { method: o.payment.method, reference: o.payment.txId, by: 'owner' }, origin);
};

/** The owner records a payment by hand (cash on delivery received, a bank transfer, a payment on the phone). */
export const recordPayment = async (id: string, body: any, origin: string) => {
  const o = await loadOrder(id);
  if (!o) throw new HttpError(404, 'Order not found', 'not_found');
  if (o.payment.paidAt) throw new HttpError(409, 'Already paid.', 'paid');
  if (o.status === 'cancelled' || o.status === 'refunded') throw new HttpError(409, 'This order was cancelled.', 'closed');
  const method = clean(body?.method, 40) || (o.payment.mode === 'cod' ? 'Cash on delivery' : 'Cash');
  return markPaid(id, { method, reference: clean(body?.reference, 60) || undefined, by: 'owner' }, origin);
};

/** A verified online payment (api/_lib/gateway.ts). The same event can arrive twice: markPaid is idempotent. */
export const onOrderPaid = async (e: PaidEvent, origin = String(process.env.SITE_URL || '').replace(/\/+$/, '')) => {
  const o = await loadOrder(e.refId);
  if (!o) { console.error('gateway: unknown order', e.refId); return; }
  if (o.payment.paidAt) return;
  const cur = currencyOf(o.currency, (await loadConfig()).currencies);
  const paid = Math.round(e.amount * 10 ** cur.decimals);
  if (e.currency !== o.currency || paid < o.total) {
    await updateOrder(o.id, x => { x.history.push(event('gateway', undefined, `Online payment of ${e.currency} ${e.amount} does not match the order total; check it by hand.`)); return x; });
    return;
  }
  await markPaid(o.id, { method: e.provider, reference: e.txnId, provider: e.provider, by: 'gateway' }, origin);
};

/* ------------------------------------------------------------------ status changes */

/**
 * The owner moves an order on (shared/shop.ts nextStatuses). Cancelling gives back stock and the promo use;
 * a refund records the money given back on the order's invoice, stops its downloads and, when asked, restocks.
 * Delivering a cash-on-delivery order with "cash received" records the payment too.
 */
export const setStatus = async (id: string, body: any, origin: string): Promise<Order> => {
  const to = body?.status as OrderStatus;
  const o = await loadOrder(id);
  if (!o) throw new HttpError(404, 'Order not found', 'not_found');
  if (!nextStatuses(o).includes(to)) throw new HttpError(409, 'This order cannot move to that status.', 'bad_status');
  const note = clean(body?.note, 300);
  const tracking = clean(body?.tracking, 120);
  const restock = to === 'cancelled' || body?.restock === true;
  let giveBack = false;
  let promoBack: Order['promo'] | undefined;
  let refundAmount = 0;
  let out = await updateOrder(id, x => {
    if (!nextStatuses(x).includes(to)) throw new HttpError(409, 'This order changed meanwhile. Reload and try again.', 'changed');
    x.status = to;
    if (tracking) x.tracking = tracking;
    if (restock && x.stockHeld) { x.stockHeld = false; giveBack = true; }
    if (to === 'cancelled') {
      x.expiresAt = '';
      if (x.promo?.taken && !x.payment.paidAt) { promoBack = x.promo; x.promo = { ...x.promo, taken: false }; }
    }
    if (to === 'refunded') {
      refundAmount = Math.max(0, x.payment.amount - (x.payment.refunded || 0));
      x.payment = { ...x.payment, refunded: (x.payment.refunded || 0) + refundAmount };
    }
    if (to === 'cancelled' || to === 'refunded') x.downloads = x.downloads.map(d => ({ ...d, revoked: true }));
    x.history.push(event('owner', to, [note, tracking ? `Tracking: ${tracking}` : '', to === 'refunded' && restock ? 'Items back in stock' : ''].filter(Boolean).join(' · ') || undefined));
    return x;
  });
  if (giveBack) await giveStock(out.lines, trackedIds(await loadProducts())).catch(e => console.error('stock give-back failed:', e?.message));
  if (promoBack) await releasePromo(promoBack.code, promoBack.off, out.currency, 'invoices').catch(e => console.error('promo release failed:', e?.message));
  if (to === 'refunded' && refundAmount > 0 && out.payment.invoiceId) {
    try {
      const { doc, paymentId } = await addPayment(out.payment.invoiceId, { amount: -refundAmount, method: clean(body?.method, 40) || out.payment.method || 'Refund', note: `Refund of shop order ${out.number}` });
      if (out.buyer.email) await emailReceipt(doc, paymentId, origin).catch(() => false);
      const number = doc.payments.find(x => x.id === paymentId)?.number || '';
      out = await updateOrder(id, x => { x.payment = { ...x.payment, refundReceipt: number }; return x; });
    } catch (e) { console.error('refund receipt failed:', (e as Error)?.message); }
  }
  if (to === 'delivered' && body?.cash === true && !out.payment.paidAt && out.payment.mode === 'cod') out = await markPaid(id, { method: 'Cash on delivery', by: 'owner' }, origin);
  if (body?.notify !== false && (to === 'shipped' || to === 'delivered' || to === 'cancelled' || to === 'refunded')) await notifyBuyer(out, origin, to).catch(() => undefined);
  return out;
};

/** The owner's own note and the tracking number (never shown to the buyer except the tracking number). */
export const saveNote = (id: string, body: any) => updateOrder(id, x => {
  x.ownerNote = cleanText(body?.ownerNote, 1500);
  const t = clean(body?.tracking, 120);
  if (t !== (x.tracking || '')) { x.tracking = t || undefined; if (t) x.history.push(event('owner', undefined, `Tracking: ${t}`)); }
  return x;
});

/* ------------------------------------------------------------------ unpaid orders run out */

let lastSweep = 0;
/**
 * Unpaid orders whose payment time ran out (and that sent nothing to check) are cancelled: stock and the promo use go
 * back. Runs when an order is placed, the dashboard lists orders, and at most once a minute from the shop pages.
 */
export const sweepLapsed = async (opts: { force?: boolean; now?: number } = {}) => {
  const now = opts.now ?? Date.now();
  if (!opts.force && now - lastSweep < 60_000) return 0;
  lastSweep = now;
  const due = (await loadIndex()).filter(s => s.status === 'pending_payment' && !s.paid && !s.toCheck && s.expiresAt && Date.parse(s.expiresAt) <= now);
  if (!due.length) return 0;
  const tracked = trackedIds(await loadProducts());
  let n = 0;
  for (const s of due.slice(0, 200)) {
    let stock = false;
    let promo: Order['promo'] | undefined;
    const o = await updateOrder(s.id, x => {
      if (!orderLapsed(x, now)) return x;
      x.status = 'cancelled';
      x.expiresAt = '';
      if (x.stockHeld) { x.stockHeld = false; stock = true; }
      if (x.promo?.taken) { promo = x.promo; x.promo = { ...x.promo, taken: false }; }
      x.history.push(event('system', 'cancelled', 'Payment time ran out'));
      return x;
    }).catch(e => { console.error('order sweep failed:', s.id, e?.message); return null; });
    if (!o || o.status !== 'cancelled') continue;
    n++;
    if (stock) await giveStock(o.lines, tracked).catch(e => console.error('stock give-back failed:', e?.message));
    if (promo) await releasePromo(promo.code, promo.off, o.currency, 'invoices').catch(e => console.error('promo release failed:', e?.message));
  }
  return n;
};

/* ------------------------------------------------------------------ downloads */

/** A buyer's download link: counted, then sent on to the file (the address is never in any page). */
export const useDownload = async (tok: unknown, opts: { dryRun?: boolean } = {}): Promise<string> => {
  const t = String(tok || '').slice(0, 160);
  const [oid, gid] = t.split('.');
  const o = ORDER_ID.test(oid || '') ? await loadOrder(oid) : null;
  const g0 = o?.downloads.find(d => d.id === gid);
  if (!o || !g0 || !safeEqual(g0.token, t)) throw new HttpError(404, 'This download link is not valid.', 'not_found');
  const products = await loadProducts();
  let url = '';
  const check = (x: Order) => {
    const g = x.downloads.find(d => d.id === gid);
    if (!g || g.revoked || !x.payment.paidAt || x.status === 'refunded' || x.status === 'cancelled') throw new HttpError(410, 'This download link was switched off. Please contact us.', 'revoked');
    if (Date.parse(g.expiresAt) <= Date.now()) throw new HttpError(410, 'This download link has expired. Please contact us for a new one.', 'expired');
    if (g.used >= g.limit) throw new HttpError(410, 'This file was downloaded as many times as allowed. Please contact us.', 'used_up');
    url = products[g.itemId]?.file || g.file || '';
    if (!url) throw new HttpError(404, 'This file is not available. Please contact us.', 'no_file');
    return g;
  };
  if (opts.dryRun) { check(o); return url; }
  await updateOrder(o.id, x => {
    const g = check(x);
    g.used += 1;
    g.lastAt = new Date().toISOString();
    return x;
  });
  return url;
};

/** The owner switches a link off, or gives it a fresh start (count from zero, new expiry). */
export const changeDownload = async (id: string, grantId: string, what: 'revoke' | 'reset' | 'add') => {
  const s = await loadShopSettings();
  const products = await loadProducts();
  return updateOrder(id, x => {
    if (what === 'add') {
      if (!x.payment.paidAt) throw new HttpError(409, 'The order is not paid yet.', 'unpaid');
      const fresh = grantsFor(x, products, s, new Date()).filter(g => !x.downloads.some(d => d.itemId === g.itemId && !d.revoked));
      if (!fresh.length) throw new HttpError(409, 'Every file already has a working link (or the product has no file).', 'nothing');
      x.downloads.push(...fresh);
      x.history.push(event('owner', undefined, 'Download links made'));
      return x;
    }
    const g = x.downloads.find(d => d.id === grantId);
    if (!g) throw new HttpError(404, 'Download link not found', 'not_found');
    if (what === 'revoke') { g.revoked = true; x.history.push(event('owner', undefined, `Download link switched off: ${g.title.en}`)); }
    else {
      if (x.status === 'refunded' || x.status === 'cancelled') throw new HttpError(409, 'This order was cancelled.', 'closed');
      g.revoked = false; g.used = 0; g.expiresAt = new Date(Date.now() + s.downloads.days * 86_400_000).toISOString();
      x.history.push(event('owner', undefined, `Download link renewed: ${g.title.en}`));
    }
    return x;
  });
};

/* ------------------------------------------------------------------ messages */

const MAIL: Record<SLang, Record<string, string>> = {
  en: { hello: 'Assalamu alaikum', placed: 'We received your order', paid: 'Payment confirmed — thank you', shipped: 'Your order is on its way', delivered: 'Your order was delivered', cancelled: 'Your order was cancelled', refunded: 'Your money was refunded', order: 'Order', total: 'Total', status: 'Status', view: 'View your order', payHint: 'Pay with one of the methods on your order page and send the transaction ID there.', codHint: 'You pay in cash when it is delivered.', dl: 'Your download links are on your order page.', tracking: 'Tracking' },
  bn: { hello: 'আসসালামু আলাইকুম', placed: 'আপনার অর্ডার পেয়েছি', paid: 'পেমেন্ট নিশ্চিত — ধন্যবাদ', shipped: 'আপনার অর্ডার পাঠানো হয়েছে', delivered: 'আপনার অর্ডার পৌঁছে গেছে', cancelled: 'আপনার অর্ডার বাতিল হয়েছে', refunded: 'আপনার টাকা ফেরত দেওয়া হয়েছে', order: 'অর্ডার', total: 'সর্বমোট', status: 'অবস্থা', view: 'আপনার অর্ডার দেখুন', payHint: 'অর্ডারের পেজে দেওয়া যেকোনো মাধ্যমে পেমেন্ট করে সেখানে ট্রানজেকশন আইডি দিন।', codHint: 'পণ্য হাতে পেয়ে নগদে পরিশোধ করবেন।', dl: 'ডাউনলোড লিংক আপনার অর্ডারের পেজে আছে।', tracking: 'ট্র্যাকিং' },
  ar: { hello: 'السلام عليكم', placed: 'استلمنا طلبك', paid: 'تم تأكيد الدفع — شكرًا لك', shipped: 'طلبك في الطريق', delivered: 'تم تسليم طلبك', cancelled: 'تم إلغاء طلبك', refunded: 'تمت إعادة أموالك', order: 'الطلب', total: 'الإجمالي', status: 'الحالة', view: 'عرض طلبك', payHint: 'ادفع بإحدى الطرق في صفحة طلبك وأرسل رقم العملية هناك.', codHint: 'تدفع نقدًا عند التسليم.', dl: 'روابط التنزيل في صفحة طلبك.', tracking: 'رقم التتبع' },
};

/** Email to the buyer (only when email is set up and they gave an address). */
export const notifyBuyer = async (o: Order, origin: string, kind: 'placed' | 'paid' | OrderStatus) => {
  if (!o.buyer.email) return false;
  const i = await loadIntegrations();
  if (!i.resend?.apiKey) return false;
  const cfg = await loadConfig();
  const l = o.lang;
  const m = MAIL[l];
  const cur = currencyOf(o.currency, cfg.currencies);
  const title = m[kind] || tx(STATUS_LABEL[o.status], l);
  const rows: [string, string, boolean?][] = [[m.order, escHtml(o.number)], [m.total, escHtml(money(o.total, cur)), true], [m.status, escHtml(tx(STATUS_LABEL[o.status], l))], ...(o.tracking ? [[m.tracking, escHtml(o.tracking)] as [string, string]] : [])];
  const foot = kind === 'placed' ? (o.payment.mode === 'cod' ? m.codHint : o.status === 'pending_payment' ? m.payHint : '') : kind === 'paid' && o.downloads.length ? m.dl : '';
  const html = mailFrame(cfg, l, escHtml(title), `${m.hello} ${escHtml(o.buyer.name)},`, rows, [m.view, `${origin}${orderPath(o.token, l)}`], escHtml(foot));
  return sendMail(i, o.buyer.email, `${title} · ${o.number}`, html);
};

/** New order: email and WhatsApp to the owner (Settings → Notifications). The bell reads the orders list. */
const alertOwner = async (o: Order, origin: string) => {
  const cur = currencyOf(o.currency, (await loadConfig()).currencies);
  const total = money(o.total, cur);
  const items = o.lines.map(l => `${l.qty} × ${l.title.en}`).join(', ');
  queueWhatsApp('owner_new_order', { values: [o.buyer.name, o.number, total, items.slice(0, 200)] });
  const i = await loadIntegrations();
  if (i.resend?.from && await ownerAlertOn('order', 'email')) {
    const rows = o.lines.map(l => `<li>${l.qty} × ${escHtml(l.title.en)} — ${escHtml(money(l.amount, cur))}</li>`).join('');
    void sendMail(i, i.resend.from.replace(/^.*<|>.*$/g, ''), `New order ${o.number}: ${o.buyer.name} (${total})`,
      `<p><b>${escHtml(o.buyer.name)}</b> · ${escHtml(o.buyer.phone)}${o.buyer.email ? ` · ${escHtml(o.buyer.email)}` : ''}</p><ul>${rows}</ul><p>Total: <b>${escHtml(total)}</b> · ${escHtml(o.payment.mode === 'cod' ? 'Cash on delivery' : o.payment.mode === 'free' ? 'Free' : 'Waiting for payment')}</p><p><a href="${escHtml(origin)}/#admin">Open the dashboard → Orders</a></p>`);
  }
};

/* ------------------------------------------------------------------ lists */

/** CSV of orders (Excel opens it; a BOM keeps Bangla and Arabic readable). */
export const ordersCsv = (list: OrderSummary[]) => {
  const q = (v: unknown) => { const t = String(v ?? ''); const safe = /^[=+\-@]/.test(t) ? `'${t}` : t; return /[",\n\r]/.test(safe) || safe !== t ? `"${safe.replace(/"/g, '""')}"` : safe; };
  const head = ['Number', 'Date', 'Status', 'Name', 'Phone', 'Email', 'Items', 'Total', 'Currency', 'Payment', 'Paid', 'Delivery area'];
  const rows = list.map(s => [s.number, s.createdAt.slice(0, 16).replace('T', ' '), s.status, s.name, s.phone, s.email, s.items, (s.total / 100).toFixed(2), s.currency,
    s.mode, s.paid ? 'yes' : 'no', s.area]);
  return '﻿' + [head, ...rows].map(r => r.map(q).join(',')).join('\r\n') + '\r\n';
};

/** Overview → Sales → Store orders: orders that need work (to pay, to check, to send) and their value. */
export const openOrdersCount = async () => {
  const list = (await loadIndex()).filter(s => s.status === 'pending_payment' || s.status === 'paid' || s.status === 'processing' || s.status === 'shipped');
  const amounts: Record<string, number> = {};
  for (const s of list) amounts[s.currency] = (amounts[s.currency] || 0) + s.total;
  return { count: list.length, amounts };
};
