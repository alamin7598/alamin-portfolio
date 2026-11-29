/**
 * Users & roles: staff logins, roles and permissions.
 * Plugged in through api/_lib/modulesApi.ts: dashboard actions (usr_…) via api/admin.ts, public actions via api/blog.ts.
 */
import { HttpError } from '../http.js';
import type { AdminModule, PublicModule } from '../modulesApi.js';

export const usersAdmin: AdminModule = {
  prefixes: ['usr_'],
  run: async () => { throw new HttpError(404, 'Not found', 'not_found'); },
};

export const usersPublic: PublicModule = {
  actions: [],
  route: async (): Promise<void> => { throw new HttpError(404, 'Not found', 'not_found'); },
};
