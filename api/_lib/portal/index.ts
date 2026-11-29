/**
 * Student portal and online courses.
 * Plugged in through api/_lib/modulesApi.ts: dashboard actions (portal_…) via api/admin.ts, public actions via api/blog.ts.
 */
import { HttpError } from '../http.js';
import type { AdminModule, PublicModule } from '../modulesApi.js';

export const portalAdmin: AdminModule = {
  prefixes: ['portal_'],
  run: async () => { throw new HttpError(404, 'Not found', 'not_found'); },
};

export const portalPublic: PublicModule = {
  actions: [],
  route: async (): Promise<void> => { throw new HttpError(404, 'Not found', 'not_found'); },
};
