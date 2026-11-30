/**
 * Store: shop pages, cart pricing on the server, orders (stock taken atomically, numbers, statuses, expiry), manual,
 * cash-on-delivery and online payments, receipts through billing, secure downloads, settings and the switches.
 * Runs against the shared file store in a temporary folder (other tests' data may be there too).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import blog from '../api/blog.js';
import mcp from '../api/mcp.js';
import { putDoc } from '../api/_lib/store.js';
import { loadConfig, loadDoc, saveConfig } from '../api/_lib/billing.js';
import { savePromo, listPromos } from '../api/_lib/promo.js';
import { loadStock, saveProduct, saveShopSettings } from '../api/_lib/shop/data.js';
import { changeDownload, createOrder, loadOrder, onOrderPaid, orderByToken, quote, setStatus, submitPayment, sweepLapsed, useDownload, verifyPayment, recordPayment, loadIndex } from '../api/_lib/shop/orders.js';
import { shopAction } from '../api/_lib/shop/actions.js';
import { gatewayHandler } from '../api/_lib/gateway.js';
import { PIPELINE_HOOKS } from '../api/_lib/pipeline.js';
import { collectEvents } from '../api/_lib/notifications.js';
import { cleanCart, cleanShopSettings, nextStatuses, priceCart, type ShopItem, type ShopParts } from '../shared/shop.js';

const SITE = 'config/site.json';
const ORIGIN = 'https://example.com';
const setSite = async (off: string[] = [], v: number | null = 3, extra: Record<string, unknown> = {}) => putDoc(SITE, {
  version: 1, settings: { email: 'me@example.com', phone: '', whatsapp: '', features: { off, ...(v ? { v } : {}) }, ...extra },
  appointments: { timezone: 'Asia/Dhaka', payment: { enabled: true, holdHours: 24, methods: [{ id: 'bkash', label: 'bKash', account: '01700000000', instructions: { en: 'Send money', bn: '' } }], note: { en: '', bn: '' } } },
});
const SETTINGS = { features: { off: [], v: 3 } };

type Out = { status: number; headers: Record<string, string>; body: string };
const call = async (query: Record<string, string>, opts: { method?: string; body?: unknown; headers?: Record<string, string>; handler?: any } = {}): Promise<Out> => {
  const out: Out = { status: 200, headers: {}, body: '' };
  const req: any = { method: opts.method || 'GET', query, headers: { host: 'example.com', ...(opts.headers || {}) }, socket: { remoteAddress: '10.9.0.' + Math.floor(Math.random() * 250) }, body: opts.body };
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
  await (opts.handler || blog)(req, res);
  return out;
};
const adminReq: any = { method: 'POST', query: {}, headers: { host: 'example.com' }, socket: { remoteAddress: '127.0.0.1' } };
const admin = (action: string, body?: any, query: Record<string, unknown> = {}) => shopAction(adminReq, action, body === undefined ? 'GET' : 'POST', body, query);
const rejects = async (p: Promise<unknown>, code: string) => assert.rejects(p, (e: any) => { assert.equal(e.code, code, e.message); return true; });

/** A catalog with a book (physical, 3 in stock), an e-book (digital, with a private file) and a service. */
const setup = async () => {
  await setSite();
  await saveConfig({
    categories: [{ id: 'books', kind: 'physical', name: { en: 'Books', bn: 'বই' } }, { id: 'ebooks', kind: 'digital', name: { en: 'E-books' } }, { id: 'web', kind: 'service', name: { en: 'Web' } }],
    catalog: [
      { id: 'sh-book', categoryId: 'books', kind: 'physical', title: 'Tajweed book', titleAlt: 'তাজবীদ বই', detail: 'Printed, 120 pages', price: 500_00, currency: 'BDT', active: true },
      { id: 'sh-ebook', categoryId: 'ebooks', kind: 'digital', title: 'Tajweed e-book', price: 200_00, currency: 'BDT', active: true },
      { id: 'sh-svc', categoryId: 'web', kind: 'service', title: 'Website', price: 35000_00, currency: 'BDT', active: true },
      { id: 'sh-draft', categoryId: 'books', kind: 'physical', title: 'Draft book', price: 100_00, currency: 'BDT', active: true },
    ],
  });
  await saveShopSettings({ currency: 'BDT', unpaidHours: 24, delivery: { areas: [{ id: 'dhaka', name: { en: 'Inside Dhaka' }, charge: 60_00, days: '1-2' }, { id: 'out', name: { en: 'Outside Dhaka' }, charge: 120_00, days: '3-5' }], freeOver: 1000_00, cod: true }, downloads: { limit: 2, days: 7 } });
  await saveProduct({ itemId: 'sh-book', published: true, slug: 'tajweed-book', trackStock: true, stock: 3, maxPerOrder: 5, weight: 300, description: { en: 'A **clear** guide.', bn: '', ar: '' } });
  await saveProduct({ itemId: 'sh-ebook', published: true, slug: 'tajweed-ebook', file: 'https://files.example.net/secret/ebook.pdf' });
  await saveProduct({ itemId: 'sh-draft', published: false, slug: 'draft-book' });
};
const buyer = { name: 'Rahim Uddin', phone: '01711111111', email: 'rahim@example.com', address: 'House 1, Road 2, Uttara', areaId: 'dhaka', lang: 'en' };

/* ------------------------------------------------------------------ pure rules */

test('settings clean up: unknown currency, bad areas and limits fall back', () => {
  const s = cleanShopSettings({ currency: 'XYZ', prefix: 'or-d!', unpaidHours: 99999, delivery: { areas: [{ name: { en: '' } }, { id: 'a', name: { en: 'A' }, charge: -5 }] }, downloads: { limit: 0, days: 1000 } }, ['BDT', 'USD']);
  assert.equal(s.currency, 'BDT');
  assert.equal(s.prefix, 'ORD');
  assert.equal(s.unpaidHours, 720);
  assert.equal(s.delivery.areas.length, 1);
  assert.equal(s.delivery.areas[0].charge, 0);
  assert.deepEqual(s.downloads, { limit: 1, days: 365 });
});

test('the cart is priced from the products: only ids and quantities count; digital is one copy; stock and limits', () => {
  const item = (p: Partial<ShopItem>): ShopItem => ({ id: 'x', slug: 'x', kind: 'physical', title: { en: 'X', bn: '', ar: '' }, detail: { en: '', bn: '', ar: '' }, description: { en: '', bn: '', ar: '' }, categoryId: 'c', category: { en: 'C', bn: '', ar: '' }, price: 100_00, currency: 'BDT', images: [], inStock: true, left: null, maxPerOrder: 10, featured: false, updatedAt: '', ...p });
  const parts: ShopParts = { physical: true, digital: true, delivery: true, downloads: true, promos: true };
  const s = cleanShopSettings({ delivery: { areas: [{ id: 'd', name: { en: 'D' }, charge: 50_00 }], freeOver: 300_00 } });
  const items = [item({ id: 'a', left: 2 }), item({ id: 'b', kind: 'digital', price: 70_00 })];
  const cart = cleanCart([{ id: 'a', qty: 5, price: 1 }, { id: 'b', qty: 3 }, { id: 'gone', qty: 1 }, { id: '<x>', qty: 1 }]);
  const q = priceCart(cart, items, s, parts);
  assert.deepEqual(q.lines.map(l => [l.itemId, l.qty, l.amount]), [['a', 2, 200_00], ['b', 1, 70_00]]);
  assert.deepEqual(q.problems.map(p => p.problem).sort(), ['gone', 'gone', 'stock']);
  assert.equal(q.subtotal, 270_00);
  assert.equal(q.areas[0].charge, 50_00);
  assert.equal(priceCart([{ id: 'a', qty: 2 }, { id: 'b', qty: 2 }], [item({ id: 'a' }), item({ id: 'b', price: 200_00 })], s, parts).areas[0].free, true, 'free from the threshold');
  assert.equal(priceCart([{ id: 'b', qty: 1 }], items, s, parts).areas.length, 0, 'digital only: no delivery');
});

test('statuses: unpaid orders only cancel, paid ones refund, cash on delivery moves on unpaid', () => {
  const p = (mode: any, paidAt = '') => ({ mode, method: '', txId: '', sender: '', submittedAt: '', paidAt, amount: 0 });
  assert.deepEqual(nextStatuses({ status: 'pending_payment', payment: p('manual') }), ['cancelled']);
  assert.ok(nextStatuses({ status: 'paid', payment: p('manual', 'x') }).includes('refunded'));
  assert.ok(!nextStatuses({ status: 'paid', payment: p('manual', 'x') }).includes('cancelled'));
  assert.deepEqual(nextStatuses({ status: 'processing', payment: p('cod') }), ['shipped', 'delivered', 'cancelled']);
  assert.deepEqual(nextStatuses({ status: 'refunded', payment: p('manual', 'x') }), []);
});

/* ------------------------------------------------------------------ switches and pages */

test('the shop is off without the phase 2 switch (no v:3) and while Orders is off', async () => {
  await setup();
  await setSite([], null);
  assert.equal((await call({ action: 'shop' })).status, 404);
  assert.equal((await call({ action: 'shop_quote' }, { method: 'POST', body: { lines: [] } })).status, 404);
  await setSite(['store.orders']);
  assert.equal((await call({ action: 'shop' })).status, 404);
  assert.equal((await call({ action: 'shop_md' })).status, 404);
  const sm = await call({ action: 'sitemap' });
  assert.ok(!sm.body.includes('/shop'), 'not in the sitemap');
  await rejects(admin('shop_orders'), 'module_off');
  await setSite();
});

test('shop pages: only published physical/digital items with a price, one h1, JSON-LD Product, Markdown, HEAD, languages', async () => {
  await setup();
  const list = await call({ action: 'shop' });
  assert.equal(list.status, 200);
  assert.match(list.body, /Tajweed book/);
  assert.match(list.body, /Tajweed e-book/);
  assert.ok(!list.body.includes('Draft book'), 'unpublished stays out');
  assert.ok(!list.body.includes('Website'), 'services are never sold in the shop');
  assert.ok(!list.body.includes('secret/ebook.pdf'), 'the private file never shows');
  assert.equal((list.body.match(/<h1/g) || []).length, 1);
  const item = await call({ action: 'shop_item', slug: 'tajweed-book', lang: 'bn' });
  assert.equal(item.status, 200);
  assert.match(item.body, /<html lang="bn"/);
  assert.match(item.body, /তাজবীদ বই/);
  assert.match(item.body, /"@type":"Product"/);
  assert.match(item.body, /"availability":"https:\/\/schema.org\/InStock"/);
  assert.match(item.body, /<strong>clear<\/strong>/);
  assert.equal((item.body.match(/<h1/g) || []).length, 1);
  const ar = await call({ action: 'shop_item', slug: 'tajweed-ebook', lang: 'ar' });
  assert.match(ar.body, /dir="rtl"/);
  assert.ok(!ar.body.includes('secret/ebook.pdf'));
  const md = await call({ action: 'shop_item_md', slug: 'tajweed-book' });
  assert.match(md.headers['content-type'], /markdown/);
  assert.match(md.body, /# Tajweed book/);
  assert.match((await call({ action: 'shop_md' })).body, /tajweed-ebook\.md/);
  const head = await call({ action: 'shop' }, { method: 'HEAD' });
  assert.equal(head.status, 200);
  assert.equal(head.body, '');
  assert.equal((await call({ action: 'shop_item', slug: 'draft-book' })).status, 404);
  assert.equal((await call({ action: 'shop_item', slug: 'nope' })).status, 404);
  const sm = await call({ action: 'sitemap' });
  assert.match(sm.body, /\/shop\/tajweed-book/);
  assert.match((await call({ action: 'llms' })).body, /\/shop\.md/);
  const cart = await call({ action: 'shop_cart' });
  assert.equal(cart.status, 200);
  assert.match(cart.headers['x-robots-tag'], /noindex/);
  const co = await call({ action: 'shop_checkout', lang: 'bn' });
  assert.match(co.body, /bKash/, 'manual payment methods are offered at checkout');
});

test('maintenance mode hides the shop pages', async () => {
  await setup();
  await setSite([], 3, { maintenance: { on: true, message: { en: 'Back soon', bn: '', ar: '' } } });
  assert.equal((await call({ action: 'shop' })).status, 503);
  await setSite();
});

/* ------------------------------------------------------------------ orders */

test('an order is priced by the server, takes stock atomically and gets a number; the last piece goes to one buyer', async () => {
  await setup();
  const q = await quote({ lines: [{ id: 'sh-book', qty: 2, price: 1 }], areaId: 'dhaka' }, SETTINGS);
  assert.equal(q.subtotal, 1000_00);
  assert.equal(q.delivery, 0, 'free delivery from ৳1,000');
  const { order } = await createOrder({ ...buyer, lines: [{ id: 'sh-book', qty: 2, price: 1, amount: 1 }], total: 5 }, ORIGIN, SETTINGS);
  assert.equal(order.total, 1000_00, 'never the browser’s price');
  assert.match(order.number, /^ORD-\d{4}-\d{4}$/);
  assert.equal(order.status, 'pending_payment');
  assert.equal((await loadStock())['sh-book'], 1);
  // Two buyers race for the last book: exactly one gets it
  const two = await Promise.allSettled([1, 2].map(i => createOrder({ ...buyer, email: `r${i}@example.com`, lines: [{ id: 'sh-book', qty: 1 }] }, ORIGIN, SETTINGS)));
  assert.equal(two.filter(r => r.status === 'fulfilled').length, 1);
  assert.equal((await loadStock())['sh-book'], 0);
  const out = await call({ action: 'shop_item', slug: 'tajweed-book' });
  assert.match(out.body, /OutOfStock/);
  // Distinct numbers
  const nums = (await loadIndex()).map(o => o.number);
  assert.equal(new Set(nums).size, nums.length);
});

test('checkout validation: address and area for physical items, email for digital ones, honeypot, COD only with physical', async () => {
  await setup();
  await rejects(createOrder({ ...buyer, address: '', lines: [{ id: 'sh-book', qty: 1 }] }, ORIGIN, SETTINGS), 'bad_address');
  await rejects(createOrder({ ...buyer, areaId: '', lines: [{ id: 'sh-book', qty: 1 }] }, ORIGIN, SETTINGS), 'bad_area');
  await rejects(createOrder({ ...buyer, email: '', lines: [{ id: 'sh-ebook', qty: 1 }] }, ORIGIN, SETTINGS), 'bad_email');
  await rejects(createOrder({ ...buyer, payment: 'cod', lines: [{ id: 'sh-ebook', qty: 1 }] }, ORIGIN, SETTINGS), 'no_cod');
  await rejects(createOrder({ ...buyer, payment: 'online', lines: [{ id: 'sh-ebook', qty: 1 }] }, ORIGIN, SETTINGS), 'no_gateway');
  await rejects(createOrder({ ...buyer, lines: [] }, ORIGIN, SETTINGS), 'empty');
  const before = (await loadIndex()).length;
  const r = await call({ action: 'shop_order' }, { method: 'POST', body: { ...buyer, website: 'spam', lines: [{ id: 'sh-ebook', qty: 1 }] } });
  assert.equal(r.status, 200);
  assert.equal((await loadIndex()).length, before, 'a bot fills the hidden field: nothing stored');
});

test('manual payment: the buyer sends the transaction ID, the owner verifies, a receipt is made in billing and download links work', async () => {
  await setup();
  const { order } = await createOrder({ ...buyer, lines: [{ id: 'sh-ebook', qty: 3 }] }, ORIGIN, SETTINGS);
  assert.equal(order.lines[0].qty, 1, 'one copy of a file');
  assert.equal(order.delivery, null);
  // The buyer's page: payment methods (manual path always), never the private file
  const page = await call({ action: 'shop_order_page', token: order.token });
  assert.equal(page.status, 200);
  assert.match(page.body, /bKash/);
  assert.match(page.body, /01700000000/);
  assert.match(page.headers['x-robots-tag'], /noindex/);
  assert.equal((await call({ action: 'shop_order_page', token: order.token + 'x' })).status, 404);
  await rejects(submitPayment(order.token, { method: 'nope', txId: 'TX123456' }, ORIGIN), 'bad_method');
  const paidReq = await call({ action: 'shop_pay' }, { method: 'POST', body: { token: order.token, method: 'bkash', txId: 'TX123456' } });
  assert.equal(paidReq.status, 200);
  const sent = (await loadIndex()).find(o => o.id === order.id)!;
  assert.equal(sent.toCheck, true);
  // The bell shows the payment to check
  assert.ok((await collectEvents()).some(e => e.kind === 'order_payment' && e.ref === order.number));
  const paid = await verifyPayment(order.id, ORIGIN);
  assert.equal(paid.status, 'delivered', 'digital only: delivered by the download links');
  assert.ok(paid.payment.receipt, 'receipt number');
  const inv = await loadDoc(paid.payment.invoiceId);
  assert.equal(inv.status, 'paid');
  assert.equal(inv.lines[0].catalogId, 'sh-ebook');
  await rejects(verifyPayment(order.id, ORIGIN), 'paid');
  // Download: counted, redirect to the private file, limit 2
  const g = paid.downloads[0];
  assert.ok(g);
  const head = await call({ action: 'shop_download', token: g.token }, { method: 'HEAD' });
  assert.equal(head.status, 200, 'HEAD checks without counting');
  const d1 = await call({ action: 'shop_download', token: g.token });
  assert.equal(d1.status, 302);
  assert.equal(d1.headers.location, 'https://files.example.net/secret/ebook.pdf');
  assert.equal(d1.headers['referrer-policy'], 'no-referrer');
  assert.equal((await call({ action: 'shop_download', token: g.token })).status, 302);
  const d3 = await call({ action: 'shop_download', token: g.token });
  assert.equal(d3.status, 410, 'used up');
  assert.ok(!d3.body.includes('secret/ebook.pdf'));
  assert.equal((await call({ action: 'shop_download', token: g.token.slice(0, -2) + 'zz' })).status, 404);
  // Renew, then switch off
  await changeDownload(order.id, g.id, 'reset');
  assert.equal((await call({ action: 'shop_download', token: g.token })).status, 302);
  await changeDownload(order.id, g.id, 'revoke');
  assert.equal((await call({ action: 'shop_download', token: g.token })).status, 410);
  // The buyer's page lists the download and the receipt
  const after = await call({ action: 'shop_order_page', token: order.token });
  assert.match(after.body, /Receipt/);
});

test('cash on delivery: confirmed at once, paid on delivery with a receipt; refunds give money back on the invoice and restock', async () => {
  await setup();
  const { order } = await createOrder({ ...buyer, payment: 'cod', lines: [{ id: 'sh-book', qty: 1 }] }, ORIGIN, SETTINGS);
  assert.equal(order.status, 'processing');
  assert.equal(order.payment.mode, 'cod');
  assert.equal(order.total, 500_00 + 60_00, 'delivery inside Dhaka');
  assert.equal((await loadStock())['sh-book'], 2);
  await setStatus(order.id, { status: 'shipped', tracking: 'PATHAO-1' }, ORIGIN);
  const done = await setStatus(order.id, { status: 'delivered', cash: true }, ORIGIN);
  assert.ok(done.payment.paidAt);
  assert.equal(done.payment.method, 'Cash on delivery');
  assert.equal(done.status, 'delivered');
  assert.equal(done.tracking, 'PATHAO-1');
  await rejects(setStatus(order.id, { status: 'cancelled' }, ORIGIN), 'bad_status');
  const back = await setStatus(order.id, { status: 'refunded', restock: true }, ORIGIN);
  assert.equal(back.payment.refunded, 560_00);
  assert.ok(back.payment.refundReceipt);
  const inv = await loadDoc(back.payment.invoiceId);
  assert.equal(inv.payments.reduce((s, p) => s + p.amount, 0), 0);
  assert.equal((await loadStock())['sh-book'], 3, 'restocked');
});

test('unpaid orders run out: cancelled, stock and the promo use go back; a sent transaction ID keeps the order', async () => {
  // Earlier tests' unpaid orders run out first, so the stock counted below is this test's own.
  await sweepLapsed({ force: true, now: Date.now() + 1000 * 3600_000 });
  await setup();
  await savePromo(null, { code: 'SHOP10', kind: 'percent', percent: 10, scope: 'all', active: true });
  const used0 = (await listPromos()).find(p => p.code === 'SHOP10')!.used;
  const { order } = await createOrder({ ...buyer, promo: 'shop10', lines: [{ id: 'sh-book', qty: 2 }] }, ORIGIN, SETTINGS);
  assert.equal(order.discount, 100_00);
  assert.equal(order.total, 900_00 + 60_00, 'below the free-delivery value after the discount');
  assert.equal((await listPromos()).find(p => p.code === 'SHOP10')!.used, used0 + 1);
  const { order: kept } = await createOrder({ ...buyer, email: 'k@example.com', lines: [{ id: 'sh-book', qty: 1 }] }, ORIGIN, SETTINGS);
  await submitPayment(kept.token, { method: 'bkash', txId: 'TX999999' }, ORIGIN);
  assert.equal((await loadStock())['sh-book'], 0);
  const n = await sweepLapsed({ force: true, now: Date.now() + 25 * 3600_000 });
  assert.ok(n >= 1);
  const gone = (await loadOrder(order.id))!;
  assert.equal(gone.status, 'cancelled');
  assert.equal(gone.stockHeld, false);
  assert.equal((await loadOrder(kept.id))!.status, 'pending_payment', 'waits for the owner to check');
  assert.equal((await loadStock())['sh-book'], 2);
  assert.equal((await listPromos()).find(p => p.code === 'SHOP10')!.used, used0);
  await rejects(submitPayment(order.token, { method: 'bkash', txId: 'TX1234' }, ORIGIN), 'not_pending');
});

test('online payment: the gateway handler marks the order paid once, even when the event arrives twice', async () => {
  await setup();
  const { order } = await createOrder({ ...buyer, lines: [{ id: 'sh-ebook', qty: 1 }] }, ORIGIN, SETTINGS);
  const h = gatewayHandler('order');
  assert.ok(h, 'registered with onGatewayPaid');
  const e = { purpose: 'order' as const, refId: order.id, amount: 100, currency: 'BDT', provider: 'TestPay', txnId: 'T-1', at: new Date().toISOString() };
  await onOrderPaid(e, ORIGIN);
  assert.equal((await loadOrder(order.id))!.payment.paidAt, '', 'too little money: not paid');
  await h!({ ...e, amount: 200 });
  await h!({ ...e, amount: 200 });
  const o = (await loadOrder(order.id))!;
  assert.ok(o.payment.paidAt);
  assert.equal(o.payment.provider, 'TestPay');
  const inv = await loadDoc(o.payment.invoiceId);
  assert.equal(inv.payments.length, 1, 'one receipt');
});

test('dashboard: products, settings, orders list, CSV, record payment; the overview counts open orders', async () => {
  await setup();
  const p = await admin('shop_products') as any;
  assert.deepEqual(p.rows.map((r: any) => r.item.id).sort(), ['sh-book', 'sh-draft', 'sh-ebook']);
  await rejects(admin('shop_product_save', { itemId: 'sh-svc', published: true }), 'bad_kind');
  await rejects(admin('shop_product_save', { itemId: 'sh-draft', slug: 'tajweed-book' }), 'slug_taken');
  await rejects(admin('shop_product_save', { itemId: 'sh-ebook', slug: 'cart' }), 'bad_slug');
  await rejects(admin('shop_product_save', { itemId: 'sh-ebook', slug: 'tajweed-ebook', file: 'http://plain.example/x' }), 'bad_file');
  const s = await admin('shop_settings_save', { patch: { unpaidHours: 12 } }) as any;
  assert.equal(s.settings.unpaidHours, 12);
  assert.equal(s.settings.delivery.areas.length, 2, 'other parts kept');
  const { order } = await createOrder({ ...buyer, phone: '01822222222', lines: [{ id: 'sh-book', qty: 1 }] }, ORIGIN, SETTINGS);
  const list = await admin('shop_orders') as any;
  assert.ok(list.orders.some((o: any) => o.id === order.id));
  const one = await admin('shop_order', undefined, { id: order.id }) as any;
  assert.match(one.statusUrl, /\/shop\/order\//);
  const csv = await admin('shop_orders_csv', undefined, { q: '01822222222' }) as any;
  assert.match(csv.csv, new RegExp(order.number));
  const counted = await PIPELINE_HOOKS.orders!('2026-11-29');
  assert.ok(counted && counted.count >= 1);
  const paid = await recordPayment(order.id, { method: 'Bank transfer' }, ORIGIN);
  assert.equal(paid.status, 'paid');
  assert.ok((await collectEvents()).some(e => e.kind === 'order' && e.ref === order.number));
  assert.equal((await orderByToken(order.token)).id, order.id);
});

test('MCP: the shop tools list only published products and never private data', async () => {
  await setup();
  const r = await call({}, { handler: mcp, method: 'POST', body: { jsonrpc: '2.0', id: 1, method: 'tools/list' } });
  assert.ok(JSON.parse(r.body).result.tools.some((t: any) => t.name === 'list_products'));
  const c = await call({}, { handler: mcp, method: 'POST', body: { jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name: 'get_product', arguments: { slug: 'tajweed-ebook' } } } });
  const text = JSON.parse(c.body).result.content[0].text;
  assert.match(text, /Tajweed e-book/);
  assert.ok(!text.includes('secret'));
  await setSite(['store.orders']);
  const off = await call({}, { handler: mcp, method: 'POST', body: { jsonrpc: '2.0', id: 3, method: 'tools/list' } });
  assert.ok(!JSON.parse(off.body).result.tools.some((t: any) => t.name === 'list_products'));
  await setSite();
  void loadConfig;
});
