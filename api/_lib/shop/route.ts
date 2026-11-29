import { clientIp, HttpError, json, makeThrottle, readBody, type Req, type Res } from '../http.js';
import { isConfigured } from '../store.js';
import { loadSettings } from '../booking.js';
import { maintenanceGate, keepPrivate } from '../maintenance.js';
import { toMarkdown } from '../agent.js';
import { price } from '../landingPage.js';
import { gatewayOn } from '../gateway.js';
import { loadConfig } from '../billing.js';
import { S_LANGS, orderPath, productPath, tx, type SLang, type Tri } from '../../../shared/shop.js';
import type { BillingConfig } from '../../../shared/billing.js';
import { partsOf, shopOn, shopView, itemBySlug } from './data.js';
import { createOrder, manualPayment, orderByToken, payOnline, quote, submitPayment, sweepLapsed, useDownload } from './orders.js';
import { productMarkdown, renderCart, renderDownloadProblem, renderNotFound, renderOrder, renderProduct, renderShop, shopMarkdown, type Brand } from './pages.js';

/**
 * Public side of the store, served by api/blog.ts through api/_lib/modulesApi.ts (vercel.json maps the addresses):
 *   GET|HEAD shop[&category=&q=&lang=]      /shop              the products
 *   GET|HEAD shop_md                         /shop.md and "Accept: text/markdown"
 *   GET|HEAD shop_item&slug=…                /shop/<slug>       one product (JSON-LD Product)
 *   GET|HEAD shop_item_md&slug=…             /shop/<slug>.md
 *   GET|HEAD shop_cart / shop_checkout       /shop/cart, /shop/checkout (never indexed; the cart lives in the browser)
 *   GET|HEAD shop_order_page&token=…         /shop/order/<token>  the buyer's own order page (never indexed)
 *   POST     shop_quote                      prices a cart (nothing stored)
 *   POST     shop_order                      places an order
 *   POST     shop_pay / shop_pay_online      the buyer sends a transaction ID / starts an online payment
 *   GET|HEAD shop_download&token=…           /download/<token>  counts the download and sends the buyer on to the file
 * Everything answers 404 while Store → Orders is switched off (Settings → Modules).
 */
export const SHOP_ACTIONS = ['shop', 'shop_md', 'shop_item', 'shop_item_md', 'shop_cart', 'shop_checkout', 'shop_order_page', 'shop_quote', 'shop_order', 'shop_pay', 'shop_pay_online', 'shop_download'];
const PAGES = new Set(['shop', 'shop_md', 'shop_item', 'shop_item_md', 'shop_cart', 'shop_checkout', 'shop_order_page']);

const HTML = 'text/html; charset=utf-8';
const MD = 'text/markdown; charset=utf-8';
const send = (res: Res, status: number, type: string, body: string, cache: string, head = false) => {
  res.status(status);
  res.setHeader('Content-Type', type);
  res.setHeader('Cache-Control', cache);
  res.send(head ? '' : body);
};
const langOf = (v: unknown): SLang => (S_LANGS.includes(v as SLang) ? (v as SLang) : 'en');
const orders = makeThrottle({ max: 10, windowMs: 60 * 60_000, globalMax: 400, message: 'Too many orders from here. Please try again later.' });
const pays = makeThrottle({ max: 12, windowMs: 60 * 60_000, globalMax: 400, message: 'Too many tries. Please try again later.' });
const reads = makeThrottle({ max: 150, windowMs: 60_000, globalMax: 5000 });
const downloads = makeThrottle({ max: 40, windowMs: 10 * 60_000, globalMax: 2000, message: 'Too many downloads. Please try again later.' });

/** The seller's name on the pages: the business name from Settings → Invoices & documents. */
export const brandOf = (cfg: BillingConfig): Brand => ({
  name: { en: cfg.company.name || 'Shop', bn: cfg.company.nameAlt || '', ar: cfg.company.nameAr || '' },
  initials: (cfg.company.initials || cfg.company.name.slice(0, 2) || 'S').slice(0, 3),
});

const DL_MSG: Record<string, Tri> = {
  not_found: { en: 'This download link is not valid.', bn: 'এই ডাউনলোড লিংকটি সঠিক নয়।', ar: 'رابط التنزيل هذا غير صالح.' },
  revoked: { en: 'This download link was switched off. Please contact us.', bn: 'এই ডাউনলোড লিংকটি বন্ধ করা হয়েছে। আমাদের সাথে যোগাযোগ করুন।', ar: 'تم إيقاف رابط التنزيل هذا. يُرجى التواصل معنا.' },
  expired: { en: 'This download link has expired. Please contact us for a new one.', bn: 'এই ডাউনলোড লিংকের মেয়াদ শেষ। নতুন লিংকের জন্য যোগাযোগ করুন।', ar: 'انتهت صلاحية رابط التنزيل. تواصل معنا للحصول على رابط جديد.' },
  used_up: { en: 'This file was downloaded as many times as allowed. Please contact us.', bn: 'এই ফাইলটি অনুমোদিত সংখ্যক বার ডাউনলোড হয়ে গেছে। আমাদের সাথে যোগাযোগ করুন।', ar: 'تم تنزيل هذا الملف بالعدد المسموح. يُرجى التواصل معنا.' },
  no_file: { en: 'This file is not available. Please contact us.', bn: 'ফাইলটি পাওয়া যাচ্ছে না। আমাদের সাথে যোগাযোগ করুন।', ar: 'هذا الملف غير متاح. يُرجى التواصل معنا.' },
};

/** The cart priced for the browser: names in the buyer's language and every amount already written out. */
const quoteForBrowser = async (body: any, settings: unknown) => {
  const l = langOf(body?.lang);
  const q = await quote(body, settings);
  const m = (x: number) => price(x, q.currency);
  return {
    currency: q.currency, physical: q.physical, digital: q.digital, problems: q.problems, needsArea: q.needsArea, cod: q.cod, gateway: q.gateway,
    lines: q.lines.map(x => ({ itemId: x.itemId, kind: x.kind, qty: x.qty, max: x.max, name: tx(x.title, l), href: productPath(x.slug, l), image: x.image, priceText: m(x.price), amountText: m(x.amount) })),
    subtotal: q.subtotal, subtotalText: m(q.subtotal), discount: q.discount, discountText: m(q.discount), promo: q.promo, promoError: q.promoError,
    areas: q.areas.map(a => ({ areaId: a.areaId, charge: a.charge, label: `${tx(a.name, l)} — ${a.charge ? m(a.charge) : ({ en: 'Free', bn: 'ফ্রি', ar: 'مجانًا' } as Tri)[l]}${a.days ? ` (${a.days})` : ''}` })),
    area: q.area ? { areaId: q.area.areaId, charge: q.area.charge, chargeText: m(q.area.charge) } : null,
    delivery: q.delivery, total: q.total, totalText: m(q.total), freeOverText: q.freeOver ? m(q.freeOver) : '',
  };
};

export const shopRoute = async (req: Req, res: Res, action: string, origin: string, settings: unknown): Promise<void> => {
  const read = req.method === 'GET' || req.method === 'HEAD';
  const head = req.method === 'HEAD';
  const l = langOf(req.query.lang);
  const on = isConfigured() && shopOn(settings);

  if (PAGES.has(action) && read) {
    res.setHeader('Vary', 'Accept');
    const gate = await maintenanceGate(req, res, settings, action.endsWith('_md') ? 'md' : 'html');
    if (gate.handled) return;
    if (gate.bypass) keepPrivate(res);
  }

  if (!on) {
    if (action.endsWith('_md') && read) return send(res, 404, MD, toMarkdown(origin, '/', 'Not found', `See the home page: ${origin}/index.md`), 'no-store', head);
    if (PAGES.has(action) && read) {
      const cfg = isConfigured() ? await loadConfig().catch(() => null) : null;
      return send(res, 404, HTML, renderNotFound({ origin, l, brand: cfg ? brandOf(cfg) : { name: { en: 'Shop', bn: '', ar: '' }, initials: 'S' } }), 'public, s-maxage=60', head);
    }
    throw new HttpError(404, 'Not found', 'not_found');
  }

  const cache = 'public, max-age=0, s-maxage=60, stale-while-revalidate=120';

  if ((action === 'shop' || action === 'shop_md') && read) {
    await sweepLapsed().catch(() => 0);
    const v = await shopView(settings, { cached: true });
    if (action === 'shop_md') return send(res, 200, MD, shopMarkdown(v.items, v.s, origin), req.query.neg ? 'private, no-store' : cache, head);
    const category = String(req.query.category || '').slice(0, 40).replace(/[^a-z0-9-]/g, '');
    const q = String(req.query.q || '').slice(0, 60);
    return send(res, 200, HTML, renderShop({ items: v.items, s: v.s, origin, l, brand: brandOf(v.cfg), category, q }), cache, head);
  }

  if ((action === 'shop_item' || action === 'shop_item_md') && read) {
    await sweepLapsed().catch(() => 0);
    const v = await shopView(settings, { cached: true });
    const slug = String(req.query.slug || '').toLowerCase().slice(0, 60);
    const item = itemBySlug(v, slug);
    if (action === 'shop_item_md') {
      if (!item) return send(res, 404, MD, toMarkdown(origin, '/shop', 'Product not found', `See all products: ${origin}/shop.md`), 'no-store', head);
      return send(res, 200, MD, productMarkdown(item, origin), req.query.neg ? 'private, no-store' : cache, head);
    }
    if (!item) return send(res, 404, HTML, renderNotFound({ origin, l, brand: brandOf(v.cfg) }), 'public, s-maxage=60', head);
    const related = v.items.filter(x => x.categoryId === item.categoryId && x.id !== item.id);
    return send(res, 200, HTML, renderProduct({ item, related, origin, l, brand: brandOf(v.cfg) }), cache, head);
  }

  if ((action === 'shop_cart' || action === 'shop_checkout') && read) {
    const v = await shopView(settings, { cached: true });
    const pay = await manualPayment(l, v.cfg);
    res.setHeader('X-Robots-Tag', 'noindex, nofollow');
    return send(res, 200, HTML, renderCart({ step: action === 'shop_cart' ? 'cart' : 'checkout', origin, l, brand: brandOf(v.cfg), s: v.s, pay, gateway: gatewayOn(settings), promos: v.parts.promos }), 'private, no-store', head);
  }

  if (action === 'shop_order_page' && read) {
    reads(clientIp(req));
    res.setHeader('X-Robots-Tag', 'noindex, nofollow');
    res.setHeader('Referrer-Policy', 'no-referrer');
    await sweepLapsed().catch(() => 0);
    const v = await shopView(settings, { cached: true });
    const order = await orderByToken(req.query.token).catch(() => null);
    if (!order) return send(res, 404, HTML, renderNotFound({ origin, l, brand: brandOf(v.cfg) }), 'private, no-store', head);
    const lang = req.query.lang ? l : order.lang;
    const [pay, s] = await Promise.all([manualPayment(lang, v.cfg), loadSettings()]);
    return send(res, 200, HTML, renderOrder({ order, origin, l: lang, brand: brandOf(v.cfg), pay, gateway: gatewayOn(settings), tz: s.timezone, downloadsOn: v.parts.downloads, s: v.s }), 'private, no-store', head);
  }

  if (action === 'shop_quote' && req.method === 'POST') {
    reads(clientIp(req));
    await sweepLapsed().catch(() => 0);
    const body = await readBody(req, 20_000);
    return json(res, 200, await quoteForBrowser(body, settings));
  }

  if (action === 'shop_order' && req.method === 'POST') {
    orders(clientIp(req));
    const body = await readBody(req, 30_000);
    // Honeypot: a bot that fills the hidden field gets a polite answer and nothing is stored.
    if (String(body?.website || '').trim()) return json(res, 200, { ok: true, url: '/shop' });
    if (body?.agree === false) throw new HttpError(400, 'Please agree to the terms.', 'no_terms');
    const { order, pay } = await createOrder(body, origin, settings);
    return json(res, 200, { ok: true, number: order.number, status: order.status, url: orderPath(order.token, order.lang), pay });
  }

  if (action === 'shop_pay' && req.method === 'POST') {
    pays(clientIp(req));
    const body = await readBody(req, 10_000);
    const o = await submitPayment(body?.token, body, origin);
    return json(res, 200, { ok: true, status: o.status });
  }

  if (action === 'shop_pay_online' && req.method === 'POST') {
    pays(clientIp(req));
    const body = await readBody(req, 5_000);
    return json(res, 200, await payOnline(body?.token, origin, settings));
  }

  if (action === 'shop_download' && read) {
    downloads(clientIp(req));
    res.setHeader('X-Robots-Tag', 'noindex, nofollow');
    res.setHeader('Referrer-Policy', 'no-referrer');
    if (!partsOf(settings).downloads) throw new HttpError(404, 'Not found', 'not_found');
    try {
      const url = await useDownload(req.query.token, { dryRun: head });
      if (head) return send(res, 200, 'text/plain; charset=utf-8', '', 'private, no-store', true);
      res.status(302);
      res.setHeader('Location', url);
      res.setHeader('Cache-Control', 'private, no-store');
      res.send('');
      return;
    } catch (e) {
      if (!(e instanceof HttpError)) throw e;
      const v = await shopView(settings, { cached: true });
      return send(res, e.status, HTML, renderDownloadProblem({ origin, l, brand: brandOf(v.cfg), message: tx(DL_MSG[e.code] || DL_MSG.not_found, l) }), 'private, no-store', head);
    }
  }

  throw new HttpError(404, 'Not found', 'not_found');
};

/** /shop and the published products for the sitemap (none while the shop is off). */
export const shopSitemapUrls = async (origin: string, settings: unknown) => {
  if (!isConfigured() || !shopOn(settings)) return [];
  const v = await shopView(settings, { cached: true });
  const last = v.items.map(i => i.updatedAt).sort().pop() || new Date().toISOString();
  return [{ loc: `${origin}/shop`, lastmod: last, pri: '0.6' },
    ...v.items.map(i => ({ loc: `${origin}/shop/${i.slug}`, lastmod: i.updatedAt, pri: '0.5', ...(i.images[0] ? { img: /^https?:/i.test(i.images[0]) ? i.images[0] : origin + i.images[0] } : {}), title: tx(i.title, 'en') }))];
};
/** The same for llms.txt. */
export const shopLlms = async (origin: string, settings: unknown) => {
  if (!isConfigured() || !shopOn(settings)) return [];
  const v = await shopView(settings, { cached: true });
  return [{ title: tx(v.s.title, 'en') || 'Shop', url: `${origin}/shop.md`, about: `${v.items.length} products: ${tx(v.s.intro, 'en')}`.slice(0, 200) },
    ...v.items.slice(0, 50).map(i => ({ title: tx(i.title, 'en'), url: `${origin}/shop/${i.slug}.md`, about: `${price(i.price, i.currency)} · ${tx(i.detail, 'en') || tx(i.category, 'en')}`.slice(0, 200) }))];
};
