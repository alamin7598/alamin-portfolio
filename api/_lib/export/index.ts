/**
 * Design export: a master prompt and a settings template made from the chosen modules.
 * Plugged in through api/_lib/modulesApi.ts: dashboard actions (exp_…) via api/admin.ts, public actions via api/blog.ts.
 */
import { HttpError } from '../http.js';
import type { AdminModule, PublicModule } from '../modulesApi.js';

export const exportAdmin: AdminModule = {
  prefixes: ['exp_'],
  run: async () => { throw new HttpError(404, 'Not found', 'not_found'); },
};

export const exportPublic: PublicModule = {
  actions: [],
  route: async (): Promise<void> => { throw new HttpError(404, 'Not found', 'not_found'); },
};
