/**
 * Online payment gateway and Google Calendar sync.
 * Plugged in through api/_lib/modulesApi.ts: dashboard actions (pay_, gcal_…) via api/admin.ts, public actions via api/blog.ts.
 */
import { HttpError } from '../http.js';
import type { AdminModule, PublicModule } from '../modulesApi.js';

export const connectAdmin: AdminModule = {
  prefixes: ['pay_', 'gcal_'],
  run: async () => { throw new HttpError(404, 'Not found', 'not_found'); },
};

export const connectPublic: PublicModule = {
  actions: [],
  route: async (): Promise<void> => { throw new HttpError(404, 'Not found', 'not_found'); },
};
