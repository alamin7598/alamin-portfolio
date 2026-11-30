/**
 * Store: shop pages, cart, orders, delivery, secure downloads, store settings.
 * Plugged in through api/_lib/modulesApi.ts: dashboard actions (shop_…) via api/admin.ts, public actions via api/blog.ts.
 * Loading this file also wires the store into the rest of the site: online payments (gateway), the Overview's
 * "Store orders" number, and new orders and payments to check in the dashboard bell.
 */
import type { AdminModule, PublicModule } from '../modulesApi.js';
import { onGatewayPaid } from '../gateway.js';
import { PIPELINE_HOOKS } from '../pipeline.js';
import { BELL_SOURCES } from '../notifications.js';
import { isConfigured } from '../store.js';
import { shopAction } from './actions.js';
import { SHOP_ACTIONS, shopLlms, shopRoute, shopSitemapUrls } from './route.js';
import { loadIndex, onOrderPaid, openOrdersCount } from './orders.js';
import { shopOn, siteSettings } from './data.js';

export const shopAdmin: AdminModule = {
  prefixes: ['shop_'],
  maxBody: 100_000,
  run: (req, action, method, body, query) => shopAction(req, action, method, body, query),
};

export const shopPublic: PublicModule = {
  actions: SHOP_ACTIONS,
  route: shopRoute,
  sitemapUrls: shopSitemapUrls,
  llms: shopLlms,
};

/** A verified online payment for an order (idempotent: the same event may come twice). */
onGatewayPaid('order', e => onOrderPaid(e));

/** Overview → Sales → Store orders: orders still being worked on (to pay, to check, to send). */
PIPELINE_HOOKS.orders = async () => (isConfigured() && shopOn(await siteSettings()) ? openOrdersCount() : null);

/** The bell: new orders, and payments sent for orders that wait to be checked. */
BELL_SOURCES.push(async since => {
  if (!isConfigured() || !shopOn(await siteSettings())) return [];
  const list = await loadIndex();
  return [
    ...list.filter(o => o.createdAt >= since).map(o => ({ key: `so:${o.id}`, kind: 'order' as const, name: o.name, ref: o.number, page: 'orders', amount: o.total, currency: o.currency, at: o.createdAt })),
    ...list.filter(o => o.toCheck && o.updatedAt >= since).map(o => ({ key: `sp:${o.id}`, kind: 'order_payment' as const, name: o.name, ref: o.number, page: 'orders', amount: o.total, currency: o.currency, at: o.updatedAt })),
  ];
});
