/**
 * Store: shop pages, cart, orders, delivery, secure downloads, store settings.
 * Plugged in through api/_lib/modulesApi.ts: dashboard actions (shop_…) via api/admin.ts, public actions via api/blog.ts.
 */
import { HttpError } from '../http.js';
import type { AdminModule, PublicModule } from '../modulesApi.js';

export const shopAdmin: AdminModule = {
  prefixes: ['shop_'],
  run: async () => { throw new HttpError(404, 'Not found', 'not_found'); },
};

export const shopPublic: PublicModule = {
  actions: [],
  route: async (): Promise<void> => { throw new HttpError(404, 'Not found', 'not_found'); },
};
