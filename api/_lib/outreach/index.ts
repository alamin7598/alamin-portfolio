/**
 * Newsletter and the website assistant.
 * Plugged in through api/_lib/modulesApi.ts: dashboard actions (nl_, chat_…) via api/admin.ts, public actions via api/blog.ts.
 */
import { HttpError } from '../http.js';
import type { AdminModule, PublicModule } from '../modulesApi.js';

export const outreachAdmin: AdminModule = {
  prefixes: ['nl_', 'chat_'],
  run: async () => { throw new HttpError(404, 'Not found', 'not_found'); },
};

export const outreachPublic: PublicModule = {
  actions: [],
  route: async (): Promise<void> => { throw new HttpError(404, 'Not found', 'not_found'); },
};
