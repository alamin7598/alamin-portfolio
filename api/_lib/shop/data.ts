import { randomBytes } from 'node:crypto';
import { ConflictError, createDoc, getDoc, getDocCached, getDocForUpdate, putDoc } from '../store.js';
import { HttpError } from '../http.js';
import { loadSiteDoc } from '../booking.js';
import { loadConfig } from '../billing.js';
import { featureOn } from '../../../shared/features.js';
import { isProductKind, type BillingConfig } from '../../../shared/billing.js';
import {
  cleanShopSettings, cleanTri, formatOrderNumber, okFile, okImage, productKind, shopItems, slugFrom, slugOk,
  type ShopItem, type ShopParts, type ShopProduct, type ShopSettings,
} from '../../../shared/shop.js';

/**
 * Store storage. Everything lives under 'shop/' (in the full backup):
 *   shop/settings.json         Settings → Store
 *   shop/products.json         the shop details of catalog items ({ items: { [catalogId]: ShopProduct } })
 *   shop/stock.json            counted stock ({ items: { [catalogId]: number } }), changed only by compare-and-set
 *   shop/counter.json          order numbers per year (compare-and-set, so two orders never share a number)
 *   shop/orders/index.json     order summaries (the dashboard list)
 *   shop/orders/<id>.json      one order
 */
export const P = {
  settings: 'shop/settings.json',
  products: 'shop/products.json',
  stock: 'shop/stock.json',
  counter: 'shop/counter.json',
  index: 'shop/orders/index.json',
  order: (id: string) => `shop/orders/${id}.json`,
};

export const ORDER_ID = /^or_[a-f0-9]{12}$/;
export const newId = (prefix: string, bytes = 6) => `${prefix}_${randomBytes(bytes).toString('hex')}`;
export const secret = (bytes = 18) => randomBytes(bytes).toString('base64url');

export const clean = (v: unknown, max: number) => String(v ?? '').replace(/[\u0000-\u001F\u007F]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
export const cleanText = (v: unknown, max: number) => String(v ?? '').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').replace(/\r\n?/g, '\n').replace(/\n{3,}/g, '\n\n').trim().slice(0, max);
export const cleanEmail = (v: unknown) => { const e = clean(v, 120).toLowerCase(); return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e) ? e : ''; };
export const cleanPhone = (v: unknown) => clean(v, 30).replace(/[^\d+\-() ]/g, '');
const int = (v: unknown, lo: number, hi: number, d: number) => { const n = Number(v); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, Math.round(n))) : d; };

/** Compare-and-set read-modify-write with retries (CLAUDE.md §2). `fn` may throw to refuse the change. */
export const mutate = async <T>(path: string, fallback: () => T, fn: (cur: T) => T | Promise<T>): Promise<T> => {
  for (let attempt = 0; attempt < 10; attempt++) {
    const cur = await getDocForUpdate<T>(path);
    const next = await fn(cur ? structuredClone(cur.data) : fallback());
    try {
      if (cur) await putDoc(path, next, { ifMatch: cur.etag });
      else await createDoc(path, next);
      return next;
    } catch (e) {
      if (e instanceof ConflictError) { await new Promise(r => setTimeout(r, 25 + Math.random() * 110)); continue; }
      throw e;
    }
  }
  throw new HttpError(409, 'Busy, please try again.', 'busy');
};

/* ------------------------------------------------------------------ switches */

export const siteSettings = async (): Promise<any> => (await loadSiteDoc().catch(() => null))?.data?.settings;
export const partsOf = (settings: unknown): ShopParts => ({
  physical: featureOn(settings as any, 'store.physical'),
  digital: featureOn(settings as any, 'store.digital'),
  delivery: featureOn(settings as any, 'store.delivery'),
  downloads: featureOn(settings as any, 'store.downloads'),
  promos: featureOn(settings as any, 'marketing.promos'),
});
/** The shop (its pages, cart and orders) is on with the Orders part. */
export const shopOn = (settings: unknown) => featureOn(settings as any, 'store.orders');
export const needShop = (settings: unknown) => {
  if (!shopOn(settings)) throw new HttpError(404, 'This part is switched off in Settings → Modules.', 'module_off');
};

/* ------------------------------------------------------------------ settings */

export const loadShopSettings = async (cfg?: BillingConfig): Promise<ShopSettings> => {
  const codes = (cfg || (await loadConfig())).currencies.map(c => c.code);
  return cleanShopSettings((await getDoc<ShopSettings>(P.settings))?.data, codes);
};
/** Saves the parts that are sent (each Settings section sends only its own). */
export const saveShopSettings = async (patch: any): Promise<ShopSettings> => {
  const codes = (await loadConfig()).currencies.map(c => c.code);
  const p = patch && typeof patch === 'object' ? patch : {};
  const keys = ['title', 'intro', 'currency', 'prefix', 'terms', 'delivery', 'unpaidHours', 'downloads', 'lowStock'];
  return mutate<ShopSettings>(P.settings, () => cleanShopSettings({}, codes), cur => {
    const next: any = { ...cur };
    for (const k of keys) if (p[k] !== undefined) next[k] = k === 'delivery' || k === 'downloads' ? { ...(cur as any)[k], ...p[k] } : p[k];
    return cleanShopSettings(next, codes);
  });
};

/* ------------------------------------------------------------------ products and stock */

type Products = { items: Record<string, ShopProduct> };
type Stock = { items: Record<string, number> };

export const loadProducts = async (cached = false): Promise<Record<string, ShopProduct>> =>
  (cached ? await getDocCached<Products>(P.products, 10_000) : await getDoc<Products>(P.products))?.data.items || {};
export const loadStock = async (): Promise<Record<string, number>> => (await getDoc<Stock>(P.stock))?.data.items || {};

/** Everything the public pages need: settings, catalog, products and stock, and the sellable items. */
export const shopView = async (settings: unknown, opts: { cached?: boolean } = {}) => {
  const cfg = await loadConfig();
  const [s, products, stock] = await Promise.all([loadShopSettings(cfg), loadProducts(opts.cached), loadStock()]);
  const parts = partsOf(settings);
  return { cfg, s, products, stock, parts, items: shopItems(cfg, products, stock, s, parts) };
};
export type ShopView = Awaited<ReturnType<typeof shopView>>;
export const itemBySlug = (v: Pick<ShopView, 'items'>, slug: string): ShopItem | undefined => v.items.find(i => i.slug === slug);

/** The owner saves an item's shop details. `stock` is only changed when it is sent (orders change it meanwhile). */
export const saveProduct = async (body: any): Promise<{ product: ShopProduct; stock: number | null }> => {
  const cfg = await loadConfig();
  const itemId = clean(body?.itemId, 30).replace(/[^\w-]/g, '');
  const it = cfg.catalog.find(x => x.id === itemId);
  if (!it) throw new HttpError(404, 'Save the catalog first, then set the shop details.', 'not_found');
  const kind = productKind(it, cfg);
  if (!isProductKind(kind)) throw new HttpError(400, 'Only physical and digital products can be sold in the shop.', 'bad_kind');
  const slug = clean(body?.slug, 60).toLowerCase() || slugFrom(it.title);
  if (!slugOk(slug)) throw new HttpError(400, 'The address can use small letters, digits and dashes (2–60).', 'bad_slug');
  const rawImages = Array.isArray(body?.images) ? body.images.slice(0, 8) : [];
  const images = rawImages.map(okImage).filter(Boolean) as string[];
  if (images.length !== rawImages.filter((x: unknown) => clean(x, 500)).length) throw new HttpError(400, 'Photos must be uploaded photos or https links.', 'bad_image');
  const file = kind === 'digital' ? okFile(body?.file) : '';
  if (kind === 'digital' && clean(body?.file, 1000) && !file) throw new HttpError(400, 'The file address must start with https://', 'bad_file');
  // A digital product without a file can still be sold: the owner sends it by hand.
  const published = body?.published === true;
  let product: ShopProduct | null = null;
  await mutate<Products>(P.products, () => ({ items: {} }), cur => {
    if (Object.values(cur.items).some(p => p.slug === slug && p.itemId !== itemId)) throw new HttpError(409, 'Another product already uses this address.', 'slug_taken');
    const old = cur.items[itemId];
    product = {
      itemId, published, slug, images, description: cleanTri(body?.description, 6000, true),
      trackStock: kind === 'physical' && body?.trackStock === true,
      maxPerOrder: int(body?.maxPerOrder, 1, 99, old?.maxPerOrder || 10),
      ...(kind === 'physical' && Number(body?.weight) > 0 ? { weight: int(body.weight, 1, 1e6, 0) } : {}),
      ...(kind === 'physical' && clean(body?.size, 60) ? { size: clean(body.size, 60) } : {}),
      ...(file ? { file, fileName: clean(body?.fileName, 120) || undefined } : {}),
      ...(body?.featured ? { featured: true } : {}),
      updatedAt: new Date().toISOString(),
    };
    return { items: { ...cur.items, [itemId]: product } };
  });
  let stock: number | null = null;
  if (product!.trackStock) {
    const s = await mutate<Stock>(P.stock, () => ({ items: {} }), cur => {
      if (body?.stock !== undefined && body.stock !== null && body.stock !== '') cur.items[itemId] = int(body.stock, 0, 1e7, 0);
      else if (cur.items[itemId] === undefined) cur.items[itemId] = 0;
      return cur;
    });
    stock = s.items[itemId];
  }
  return { product: product!, stock };
};

/**
 * Takes stock for the lines of an order in one compare-and-set write: all or nothing, so two buyers can never take
 * the last piece. Lines of items whose stock is not counted pass. Throws 409 naming what ran out.
 */
export const takeStock = async (lines: { itemId: string; qty: number; title: string }[], tracked: Set<string>) => {
  const counted = lines.filter(l => tracked.has(l.itemId));
  if (!counted.length) return false;
  await mutate<Stock>(P.stock, () => ({ items: {} }), cur => {
    for (const l of counted) {
      const left = cur.items[l.itemId] ?? 0;
      if (left < l.qty) throw new HttpError(409, left > 0 ? `Only ${left} left of “${l.title}”.` : `“${l.title}” is out of stock.`, 'out_of_stock');
    }
    for (const l of counted) cur.items[l.itemId] = (cur.items[l.itemId] ?? 0) - l.qty;
    return cur;
  });
  return true;
};
/** Gives stock back (a cancelled or expired order, a refund with restock). Only counted items. */
export const giveStock = async (lines: { itemId: string; qty: number }[], tracked: Set<string>) => {
  const back = lines.filter(l => tracked.has(l.itemId));
  if (!back.length) return;
  await mutate<Stock>(P.stock, () => ({ items: {} }), cur => {
    for (const l of back) cur.items[l.itemId] = (cur.items[l.itemId] ?? 0) + l.qty;
    return cur;
  });
};
export const trackedIds = (products: Record<string, ShopProduct>) => new Set(Object.values(products).filter(p => p.trackStock).map(p => p.itemId));

/* ------------------------------------------------------------------ order numbers */

/** The next order number of the year (compare-and-set: a number is never given twice). */
export const nextOrderNumber = async (prefix: string, now = new Date()) => {
  const year = now.getUTCFullYear();
  let n = 0;
  await mutate<{ years: Record<string, number> }>(P.counter, () => ({ years: {} }), cur => {
    n = (cur.years[year] || 0) + 1;
    return { years: { ...cur.years, [year]: n } };
  });
  return formatOrderNumber(prefix, year, n);
};
