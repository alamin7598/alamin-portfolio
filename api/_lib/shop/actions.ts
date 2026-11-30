import { HttpError, origin as originOf, type Req } from '../http.js';
import { audit } from '../audit.js';
import { loadConfig } from '../billing.js';
import { gatewayOn } from '../gateway.js';
import { isProductKind } from '../../../shared/billing.js';
import { nextStatuses, orderPath, productKind, ORDER_STATUSES, type OrderStatus } from '../../../shared/shop.js';
import { clean, loadProducts, loadShopSettings, loadStock, needShop, partsOf, saveProduct, saveShopSettings, siteSettings } from './data.js';
import {
  changeDownload, loadIndex, loadOrder, manualPayment, notifyBuyer, ordersCsv, recordPayment, saveNote, setStatus, sweepLapsed, verifyPayment,
} from './orders.js';

/**
 * Dashboard actions of the store (prefix shop_, admin only, CSRF-checked on writes by api/admin.ts):
 *   GET  shop_settings · POST shop_settings_save {patch}
 *   GET  shop_products · GET shop_product&id= · POST shop_product_save
 *   GET  shop_orders · GET shop_order&id= · GET shop_orders_csv[&status=&q=]
 *   POST shop_order_status {id,status,note,tracking,restock,cash,notify} · shop_order_verify {id}
 *        shop_order_paid {id,method,reference} · shop_order_note {id,ownerNote,tracking}
 *        shop_download {id,grantId,what: revoke|reset|add} · shop_order_resend {id}
 * Everything is refused while Store → Orders is switched off (Settings → Modules).
 */
const idOf = (v: unknown) => clean(v, 40);

export const shopAction = async (req: Req, action: string, method: string, body: any, query: Record<string, unknown>) => {
  const get = method === 'GET' || method === 'HEAD';
  const post = method === 'POST';
  const settings = await siteSettings();
  needShop(settings);
  const site = originOf(req);
  const parts = partsOf(settings);

  switch (action) {
    case 'shop_settings': if (get) {
      const cfg = await loadConfig();
      const pay = await manualPayment('en', cfg);
      return { settings: await loadShopSettings(cfg), currencies: cfg.currencies.map(c => ({ code: c.code, symbol: c.symbol, decimals: c.decimals })), parts, gateway: gatewayOn(settings), payMethods: pay.methods.length, qr: !!pay.qr };
    } break;
    case 'shop_settings_save': if (post) {
      const s = await saveShopSettings(body?.patch);
      await audit(req, 'shop.settings_save', { entity: 'shop', summary: `Store settings saved: ${Object.keys(body?.patch || {}).join(', ') || '—'}` });
      return { settings: s };
    } break;

    case 'shop_products': if (get) {
      const [cfg, products, stock] = await Promise.all([loadConfig(), loadProducts(), loadStock()]);
      const s = await loadShopSettings(cfg);
      const rows = cfg.catalog.map(it => ({ it, kind: productKind(it, cfg) })).filter(x => isProductKind(x.kind)).map(({ it, kind }) => ({
        item: { id: it.id, title: it.title, titleAlt: it.titleAlt, titleAr: it.titleAr, category: it.category, price: it.price, currency: it.currency, prices: it.prices, active: it.active },
        kind, product: products[it.id] || null, stock: products[it.id]?.trackStock ? stock[it.id] ?? 0 : null,
      }));
      return { rows, currency: s.currency, lowStock: s.lowStock, parts };
    } break;
    case 'shop_product': if (get) {
      const id = clean(query.id, 30);
      const cfg = await loadConfig();
      const it = cfg.catalog.find(x => x.id === id);
      const [products, stock, s] = await Promise.all([loadProducts(), loadStock(), loadShopSettings(cfg)]);
      const kind = it ? productKind(it, cfg) : null;
      return { exists: !!it, kind, product: products[id] || null, stock: products[id]?.trackStock ? stock[id] ?? 0 : null, parts, currency: s.currency,
        hasPrice: !!it && ((it.currency === s.currency && it.price > 0) || (it.prices?.[s.currency] ?? 0) > 0), shopUrl: `${site}/shop` };
    } break;
    case 'shop_product_save': if (post) {
      const r = await saveProduct(body);
      await audit(req, 'shop.product_save', { entity: 'shop', id: r.product.itemId, summary: `Shop details saved: ${r.product.slug}${r.product.published ? ' (published)' : ''}` });
      return r;
    } break;

    case 'shop_orders': if (get) {
      await sweepLapsed({ force: true }).catch(e => console.error('order sweep failed:', e?.message));
      const list = await loadIndex();
      const counts: Record<string, number> = { all: list.length, to_check: list.filter(o => o.toCheck).length };
      for (const st of ORDER_STATUSES) counts[st] = list.filter(o => o.status === st).length;
      return { orders: list, counts };
    } break;
    case 'shop_order': if (get) {
      const o = await loadOrder(idOf(query.id));
      if (!o) throw new HttpError(404, 'Order not found', 'not_found');
      return { order: { ...o, downloads: o.downloads.map(({ file: _f, ...g }) => ({ ...g, url: `${site}/download/${encodeURIComponent(g.token)}` })) }, statusUrl: `${site}${orderPath(o.token, o.lang)}`, next: nextStatuses(o), parts };
    } break;
    case 'shop_orders_csv': if (get) {
      const st = String(query.status || '');
      const q = String(query.q || '').trim().toLowerCase().slice(0, 60);
      const list = (await loadIndex()).filter(o => (!st || st === 'all' || o.status === st || (st === 'to_check' && o.toCheck))
        && (!q || `${o.number} ${o.name} ${o.phone} ${o.email}`.toLowerCase().includes(q)));
      return { name: `orders-${new Date().toISOString().slice(0, 10)}.csv`, csv: ordersCsv(list) };
    } break;
    case 'shop_order_status': if (post) {
      if (!ORDER_STATUSES.includes(body?.status as OrderStatus)) throw new HttpError(400, 'Unknown status', 'bad_status');
      const o = await setStatus(idOf(body?.id), body, site);
      await audit(req, 'shop.order_status', { entity: 'order', id: o.id, summary: `${o.number} → ${o.status}`, step: o.status });
      return { order: o };
    } break;
    case 'shop_order_verify': if (post) {
      const o = await verifyPayment(idOf(body?.id), site);
      await audit(req, 'shop.order_paid', { entity: 'order', id: o.id, summary: `${o.number}: payment verified (${o.payment.method} ${o.payment.txId})` });
      return { order: o };
    } break;
    case 'shop_order_paid': if (post) {
      const o = await recordPayment(idOf(body?.id), body, site);
      await audit(req, 'shop.order_paid', { entity: 'order', id: o.id, summary: `${o.number}: payment recorded (${o.payment.method})` });
      return { order: o };
    } break;
    case 'shop_order_note': if (post) return { order: await saveNote(idOf(body?.id), body) }; break;
    case 'shop_download': if (post) {
      const what = body?.what === 'revoke' ? 'revoke' : body?.what === 'add' ? 'add' : 'reset';
      if (!parts.downloads) throw new HttpError(404, 'This part is switched off in Settings → Modules.', 'module_off');
      const o = await changeDownload(idOf(body?.id), clean(body?.grantId, 20), what);
      await audit(req, 'shop.download', { entity: 'order', id: o.id, summary: `${o.number}: download link ${what}` });
      return { order: o };
    } break;
    case 'shop_order_resend': if (post) {
      const o = await loadOrder(idOf(body?.id));
      if (!o) throw new HttpError(404, 'Order not found', 'not_found');
      const sent = await notifyBuyer(o, site, o.payment.paidAt ? (o.status === 'paid' ? 'paid' : o.status) : 'placed');
      if (!sent) throw new HttpError(409, o.buyer.email ? 'Email is not set up (Settings → Integrations → Email).' : 'This buyer gave no email.', 'not_sent');
      return { ok: true };
    } break;
    default: throw new HttpError(404, 'Not found', 'not_found');
  }
  throw new HttpError(405, 'Method not allowed', 'bad_method');
};

