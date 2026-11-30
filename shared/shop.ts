/**
 * Store → shop, orders, delivery and secure downloads: pure types and rules shared by the server (api/_lib/shop),
 * the dashboard (src/admin/shop) and the tests. The product list is the Catalog (Billing config → catalog): a shop
 * product is a physical or digital catalog item plus the shop details kept here (published, address, photos, stock,
 * private file). Amounts are minor units (poisha, cents) like the rest of billing. The server always prices a cart
 * itself from the catalog; what a browser sends is only item ids and quantities.
 */
import { catalogCategories, itemCategory, itemKind, itemPriceIn, type BillingConfig, type CatalogItem } from './billing.js';

export type SLang = 'en' | 'bn' | 'ar';
export const S_LANGS: SLang[] = ['en', 'bn', 'ar'];
export type Tri = { en: string; bn: string; ar: string };
export const tri = (en = '', bn = '', ar = ''): Tri => ({ en, bn, ar });
/** The text in a language, else English, else whatever exists. */
export const tx = (t: Partial<Tri> | undefined, l: SLang) => ((t?.[l] || '').trim() || (t?.en || '').trim() || (t?.bn || '').trim() || (t?.ar || '').trim());

/* ------------------------------------------------------------------ settings */

export type DeliveryArea = { id: string; name: Tri; charge: number; days: string; active: boolean };
export type ShopSettings = {
  /** Heading and intro of /shop. */
  title: Tri;
  intro: Tri;
  /** Prices, carts and orders are in this currency (an item needs a price in it to be sold). */
  currency: string;
  /** Order numbers: PREFIX-YYYY-0001. */
  prefix: string;
  /** Shown at checkout and on the order page. */
  terms: Tri;
  delivery: {
    areas: DeliveryArea[];
    /** Free delivery from this order value (minor units, after discounts); 0 = never free. */
    freeOver: number;
    /** Cash on delivery offered for orders with physical items. */
    cod: boolean;
    codNote: Tri;
  };
  /** Unpaid orders (no transaction ID sent) are cancelled after this many hours and their stock goes back. */
  unpaidHours: number;
  downloads: {
    /** Downloads per file and order. */
    limit: number;
    /** Days a download link works after payment. */
    days: number;
  };
  /** Stock at or below this shows "low stock" in the dashboard. */
  lowStock: number;
};

export const DEFAULT_SHOP_SETTINGS: ShopSettings = {
  title: tri('Shop', 'দোকান', 'المتجر'),
  intro: tri('Products and digital downloads, delivered to you.', 'পণ্য ও ডিজিটাল ডাউনলোড, আপনার কাছে পৌঁছে দেওয়া হয়।', 'منتجات وتنزيلات رقمية تصل إليك.'),
  currency: 'BDT',
  prefix: 'ORD',
  terms: tri('', '', ''),
  delivery: {
    areas: [
      { id: 'inside-dhaka', name: tri('Inside Dhaka', 'ঢাকার ভেতরে', 'داخل دكا'), charge: 60_00, days: '1-2', active: true },
      { id: 'outside-dhaka', name: tri('Outside Dhaka', 'ঢাকার বাইরে', 'خارج دكا'), charge: 120_00, days: '3-5', active: true },
    ],
    freeOver: 0,
    cod: true,
    codNote: tri('', '', ''),
  },
  unpaidHours: 48,
  downloads: { limit: 5, days: 7 },
  lowStock: 3,
};

const str = (v: unknown, max: number) => String(v ?? '').replace(/[\u0000-\u001F\u007F]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
const text = (v: unknown, max: number) => String(v ?? '').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').replace(/\r\n?/g, '\n').replace(/\n{3,}/g, '\n\n').trim().slice(0, max);
const int = (v: unknown, lo: number, hi: number, d: number) => { const n = Number(v); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, Math.round(n))) : d; };
export const cleanTri = (v: any, max: number, lines = false): Tri => {
  const f = lines ? text : str;
  return { en: f(v?.en, max), bn: f(v?.bn, max), ar: f(v?.ar, max) };
};
const idOf = (v: unknown, i: number) => { const s = str(v, 40).toLowerCase().replace(/[^a-z0-9-]/g, ''); return s || `area-${i + 1}`; };

/** Saved settings over the defaults; anything odd is dropped. `codes`: the currencies billing knows. */
export const cleanShopSettings = (v: any, codes: string[] = ['BDT', 'USD', 'QAR']): ShopSettings => {
  const d = DEFAULT_SHOP_SETTINGS;
  const s = v && typeof v === 'object' ? v : {};
  const seen = new Set<string>();
  const areas = (Array.isArray(s.delivery?.areas) ? s.delivery.areas : d.delivery.areas).slice(0, 30).map((a: any, i: number): DeliveryArea => ({
    id: idOf(a?.id, i), name: cleanTri(a?.name, 60), charge: int(a?.charge, 0, 1e10, 0), days: str(a?.days, 20), active: a?.active !== false,
  })).filter((a: DeliveryArea) => a.name.en && !seen.has(a.id) && !!seen.add(a.id));
  const cur = str(s.currency, 3).toUpperCase();
  return {
    title: s.title ? cleanTri(s.title, 80) : d.title,
    intro: s.intro ? cleanTri(s.intro, 400, true) : d.intro,
    currency: codes.includes(cur) ? cur : codes.includes(d.currency) ? d.currency : codes[0] || 'BDT',
    prefix: str(s.prefix, 8).toUpperCase().replace(/[^A-Z0-9]/g, '') || d.prefix,
    terms: s.terms ? cleanTri(s.terms, 2000, true) : d.terms,
    delivery: {
      areas,
      freeOver: int(s.delivery?.freeOver, 0, 1e12, d.delivery.freeOver),
      cod: s.delivery ? s.delivery.cod !== false : d.delivery.cod,
      codNote: s.delivery?.codNote ? cleanTri(s.delivery.codNote, 300) : d.delivery.codNote,
    },
    unpaidHours: int(s.unpaidHours, 1, 720, d.unpaidHours),
    downloads: { limit: int(s.downloads?.limit, 1, 100, d.downloads.limit), days: int(s.downloads?.days, 1, 365, d.downloads.days) },
    lowStock: int(s.lowStock, 0, 1000, d.lowStock),
  };
};

/* ------------------------------------------------------------------ products */

/** The shop details of one catalog item (physical or digital). Name, details, category and price come from the catalog. */
export type ShopProduct = {
  itemId: string;
  published: boolean;
  /** Address: /shop/<slug>. */
  slug: string;
  /** Uploaded photos (/api/gallery?id=…) or https links; the first is the main photo. */
  images: string[];
  /** Longer text (Markdown) in three languages; the catalog's detail is the short line. */
  description: Tri;
  /** Physical: count the stock (the number lives in shop/stock.json). */
  trackStock: boolean;
  /** Most one order may take of it. */
  maxPerOrder: number;
  /** Physical: weight in grams and size, shown on the page and the packing slip. */
  weight?: number;
  size?: string;
  /** Digital: the private file address, never shown publicly (buyers get expiring links that redirect to it). */
  file?: string;
  fileName?: string;
  featured?: boolean;
  updatedAt: string;
};

export const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const slugFrom = (s: string) => String(s || '').toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '')
  .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60).replace(/-+$/g, '');
/** Words that are pages of the shop itself. */
export const RESERVED_SHOP_SLUGS = new Set(['cart', 'checkout', 'order', 'orders', 'download', 'category', 'search', 'md']);
export const slugOk = (s: string) => s.length >= 2 && s.length <= 60 && SLUG_RE.test(s) && !RESERVED_SHOP_SLUGS.has(s);

export const okImage = (u: unknown) => { const x = str(u, 500); return /^\/api\/gallery\?id=[a-f0-9]{24}$/.test(x) || /^https:\/\/[^\s"'<>]{4,490}$/i.test(x) ? x : ''; };
/** A private file address: https only (Google Drive, Dropbox, your own storage …). */
export const okFile = (u: unknown) => { const x = str(u, 1000); return /^https:\/\/[^\s"'<>]{4,990}$/i.test(x) ? x : ''; };

/** A product as people see it (no private file, no stock number unless it is low). */
export type ShopItem = {
  id: string;
  slug: string;
  kind: 'physical' | 'digital';
  title: Tri;
  detail: Tri;
  description: Tri;
  categoryId: string;
  category: Tri;
  /** Price in the shop's currency (minor units). */
  price: number;
  currency: string;
  unit?: string;
  images: string[];
  inStock: boolean;
  /** Left in stock when counted (null = not counted). */
  left: number | null;
  maxPerOrder: number;
  weight?: number;
  size?: string;
  featured: boolean;
  updatedAt: string;
};

/** Which parts are on (shared/features.ts store.*). */
export type ShopParts = { physical: boolean; digital: boolean; delivery: boolean; downloads: boolean; promos: boolean };

/**
 * The published, sellable products: a physical or digital catalog item that is active, published in the shop, whose
 * kind's part is on, and that has a price above 0 in the shop's currency.
 */
export const shopItems = (cfg: Pick<BillingConfig, 'catalog' | 'categories'>, products: Record<string, ShopProduct>, stock: Record<string, number>, s: ShopSettings, parts: ShopParts): ShopItem[] => {
  const cats = catalogCategories(cfg);
  const out: ShopItem[] = [];
  for (const it of cfg.catalog) {
    const p = products[it.id];
    if (!p?.published || !it.active || !p.slug) continue;
    const cat = itemCategory(it, cats);
    const kind = itemKind(it, cat);
    if (kind === 'service' || (kind === 'physical' && !parts.physical) || (kind === 'digital' && !parts.digital)) continue;
    const price = itemPriceIn(it, s.currency);
    if (!price || price <= 0) continue;
    const left = kind === 'physical' && p.trackStock ? Math.max(0, stock[it.id] ?? 0) : null;
    out.push({
      id: it.id, slug: p.slug, kind, title: tri(it.title, it.titleAlt || '', it.titleAr || ''), detail: tri(it.detail || '', it.detailAlt || '', it.detailAr || ''),
      description: p.description, categoryId: cat?.id || '', category: cat ? tri(cat.name.en, cat.name.bn || '', cat.name.ar || '') : tri('Other', 'অন্যান্য', 'أخرى'),
      price, currency: s.currency, unit: it.unit, images: p.images, inStock: left === null || left > 0, left, maxPerOrder: p.maxPerOrder,
      weight: kind === 'physical' ? p.weight : undefined, size: kind === 'physical' ? p.size : undefined, featured: !!p.featured, updatedAt: p.updatedAt,
    });
  }
  return out.sort((a, b) => Number(b.featured) - Number(a.featured));
};

/** A catalog item's shop kind (services are never sold in the shop). */
export const productKind = (it: CatalogItem, cfg: Pick<BillingConfig, 'catalog' | 'categories'>) => itemKind(it, itemCategory(it, catalogCategories(cfg)));

/* ------------------------------------------------------------------ cart pricing */

export type CartLineIn = { id: string; qty: number };
export type PricedLine = { itemId: string; slug: string; kind: 'physical' | 'digital'; title: Tri; qty: number; price: number; amount: number; categoryId: string; category: string; unit?: string; image: string; max: number };
export type CartProblem = { id: string; problem: 'gone' | 'stock' | 'max'; left?: number };
export type DeliveryQuote = { areaId: string; name: Tri; days: string; charge: number; free: boolean };
export type CartQuote = {
  currency: string;
  lines: PricedLine[];
  problems: CartProblem[];
  subtotal: number;
  physical: boolean;
  digital: boolean;
  /** Areas the buyer can choose (physical items and the delivery part on). */
  areas: DeliveryQuote[];
};

/** Cart input from a browser: known ids, whole quantities 1–99, each item once. */
export const cleanCart = (v: unknown): CartLineIn[] => {
  const seen = new Map<string, number>();
  for (const x of (Array.isArray(v) ? v : []).slice(0, 50)) {
    const id = str((x as any)?.id, 30).replace(/[^\w-]/g, '');
    const qty = int((x as any)?.qty, 0, 99, 0);
    if (id && qty > 0) seen.set(id, Math.min(99, (seen.get(id) || 0) + qty));
  }
  return [...seen].map(([id, qty]) => ({ id, qty }));
};

/** Prices a cart from the products (never from the browser). Lines that cannot be sold become problems. */
export const priceCart = (input: CartLineIn[], items: ShopItem[], s: ShopSettings, parts: ShopParts): CartQuote => {
  const byId = new Map(items.map(i => [i.id, i]));
  const lines: PricedLine[] = [];
  const problems: CartProblem[] = [];
  for (const l of input) {
    const it = byId.get(l.id);
    if (!it) { problems.push({ id: l.id, problem: 'gone' }); continue; }
    if (!it.inStock) { problems.push({ id: l.id, problem: 'stock', left: 0 }); continue; }
    let qty = l.qty;
    if (it.kind === 'digital') qty = 1; // one copy of a file is enough
    if (qty > it.maxPerOrder) { problems.push({ id: l.id, problem: 'max', left: it.maxPerOrder }); qty = it.maxPerOrder; }
    if (it.left !== null && qty > it.left) { problems.push({ id: l.id, problem: 'stock', left: it.left }); qty = it.left; }
    lines.push({ itemId: it.id, slug: it.slug, kind: it.kind, title: it.title, qty, price: it.price, amount: it.price * qty, categoryId: it.categoryId, category: it.category.en, unit: it.unit, image: it.images[0] || '', max: Math.min(it.maxPerOrder, it.left ?? 99) });
  }
  const physical = lines.some(l => l.kind === 'physical');
  const subtotal = lines.reduce((sum, l) => sum + l.amount, 0);
  const areas = physical && parts.delivery ? s.delivery.areas.filter(a => a.active).map(a => deliveryFor(a, subtotal, s)) : [];
  return { currency: s.currency, lines, problems, subtotal, physical, digital: lines.some(l => l.kind === 'digital'), areas };
};

/** An area's charge for an order of this value (after discounts): free from the threshold on. */
export const deliveryFor = (a: DeliveryArea, value: number, s: ShopSettings): DeliveryQuote => {
  const free = s.delivery.freeOver > 0 && value >= s.delivery.freeOver;
  return { areaId: a.id, name: a.name, days: a.days, charge: free ? 0 : a.charge, free };
};

/* ------------------------------------------------------------------ orders */

export type OrderStatus = 'pending_payment' | 'paid' | 'processing' | 'shipped' | 'delivered' | 'cancelled' | 'refunded';
export const ORDER_STATUSES: OrderStatus[] = ['pending_payment', 'paid', 'processing', 'shipped', 'delivered', 'cancelled', 'refunded'];
export type PayMode = 'manual' | 'gateway' | 'cod' | 'free';

export type OrderLine = { itemId: string; kind: 'physical' | 'digital'; title: Tri; qty: number; price: number; amount: number; categoryId?: string; category?: string; unit?: string; weight?: number; size?: string };
export type OrderPayment = {
  mode: PayMode;
  /** Method label (bKash, Nagad, Cash on delivery, the gateway's name …). */
  method: string;
  txId: string;
  sender: string;
  submittedAt: string;
  /** Paid in full: when, how much, and the receipt from billing. */
  paidAt: string;
  amount: number;
  provider?: string;
  invoiceId?: string;
  receipt?: string;
  receiptLink?: string;
  /** Given back (minor units) and the refund's receipt number. */
  refunded?: number;
  refundReceipt?: string;
};
export type DownloadGrant = { id: string; itemId: string; title: Tri; token: string; limit: number; used: number; expiresAt: string; revoked: boolean; lastAt?: string; file?: string };
export type OrderEvent = { at: string; status?: OrderStatus; note?: string; by: 'buyer' | 'owner' | 'system' | 'gateway' };
export type Buyer = { name: string; phone: string; email: string; address: string; areaId: string };

export type Order = {
  id: string;
  number: string;
  token: string;
  lang: SLang;
  status: OrderStatus;
  createdAt: string;
  updatedAt: string;
  buyer: Buyer;
  note: string;
  lines: OrderLine[];
  currency: string;
  subtotal: number;
  discount: number;
  promo?: { code: string; off: number; taken: boolean };
  delivery: DeliveryQuote | null;
  total: number;
  payment: OrderPayment;
  /** Unpaid orders without a transaction ID are cancelled at this time. */
  expiresAt: string;
  /** Stock was taken for this order and not given back yet. */
  stockHeld: boolean;
  downloads: DownloadGrant[];
  tracking?: string;
  ownerNote?: string;
  history: OrderEvent[];
};

export type OrderSummary = {
  id: string; number: string; status: OrderStatus; createdAt: string; updatedAt: string;
  name: string; phone: string; email: string; total: number; currency: string; mode: PayMode;
  /** A transaction ID waits for checking. */
  toCheck: boolean;
  paid: boolean; physical: boolean; digital: boolean; items: number; expiresAt: string; area: string;
};

export const summarizeOrder = (o: Order): OrderSummary => ({
  id: o.id, number: o.number, status: o.status, createdAt: o.createdAt, updatedAt: o.updatedAt,
  name: o.buyer.name, phone: o.buyer.phone, email: o.buyer.email, total: o.total, currency: o.currency, mode: o.payment.mode,
  toCheck: !o.payment.paidAt && !!o.payment.txId && o.status === 'pending_payment', paid: !!o.payment.paidAt,
  physical: o.lines.some(l => l.kind === 'physical'), digital: o.lines.some(l => l.kind === 'digital'),
  items: o.lines.reduce((s, l) => s + l.qty, 0), expiresAt: o.expiresAt, area: o.delivery ? o.delivery.name.en : '',
});

/** Is an unpaid order past its payment time (and nothing was sent to check)? */
export const orderLapsed = (o: Pick<Order, 'status' | 'payment' | 'expiresAt'>, now = Date.now()) =>
  o.status === 'pending_payment' && !o.payment.paidAt && !o.payment.txId && !!o.expiresAt && Date.parse(o.expiresAt) <= now;

/**
 * The statuses an owner may move an order to. Payment is recorded with its own action (verify, cash received):
 * an unpaid order can only move on when it is cash on delivery. Paid orders are refunded, not cancelled.
 */
export const nextStatuses = (o: Pick<Order, 'status' | 'payment'>): OrderStatus[] => {
  const paid = !!o.payment.paidAt;
  const cod = o.payment.mode === 'cod';
  switch (o.status) {
    case 'pending_payment': return ['cancelled'];
    case 'paid': return ['processing', 'shipped', 'delivered', 'refunded'];
    case 'processing': return paid ? ['shipped', 'delivered', 'refunded'] : cod ? ['shipped', 'delivered', 'cancelled'] : ['cancelled'];
    case 'shipped': return paid ? ['delivered', 'refunded'] : cod ? ['delivered', 'cancelled'] : ['cancelled'];
    case 'delivered': return paid ? ['refunded'] : cod ? ['cancelled'] : [];
    default: return [];
  }
};

export const STATUS_LABEL: Record<OrderStatus, Tri> = {
  pending_payment: tri('Waiting for payment', 'পেমেন্টের অপেক্ষায়', 'بانتظار الدفع'),
  paid: tri('Paid', 'পরিশোধিত', 'مدفوع'),
  processing: tri('Processing', 'প্রস্তুত হচ্ছে', 'قيد التجهيز'),
  shipped: tri('Shipped', 'পাঠানো হয়েছে', 'تم الشحن'),
  delivered: tri('Delivered', 'পৌঁছে গেছে', 'تم التسليم'),
  cancelled: tri('Cancelled', 'বাতিল', 'ملغى'),
  refunded: tri('Refunded', 'টাকা ফেরত', 'مُسترد'),
};

/** Public address of the order status page (the token is the buyer's secret). */
export const orderPath = (token: string, l: SLang = 'en') => `/shop/order/${encodeURIComponent(token)}${l === 'en' ? '' : `?lang=${l}`}`;
export const productPath = (slug: string, l: SLang = 'en') => `/shop/${slug}${l === 'en' ? '' : `?lang=${l}`}`;
export const shopPath = (l: SLang = 'en', extra = '') => `/shop${extra}${l === 'en' ? '' : `?lang=${l}`}`;

/** "ORD-2026-0042". */
export const formatOrderNumber = (prefix: string, year: number, n: number) => `${prefix}-${year}-${String(n).padStart(4, '0')}`;
