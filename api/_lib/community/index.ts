/**
 * Community work: campaigns, donations with a separate zakat fund, donor list, volunteers, impact reports, home section.
 * Plugged in through api/_lib/modulesApi.ts: dashboard actions (com_…) via api/admin.ts, public actions via api/blog.ts.
 */
import { HttpError } from '../http.js';
import type { AdminModule, PublicModule } from '../modulesApi.js';

export const communityAdmin: AdminModule = {
  prefixes: ['com_'],
  run: async () => { throw new HttpError(404, 'Not found', 'not_found'); },
};

export const communityPublic: PublicModule = {
  actions: [],
  route: async (): Promise<void> => { throw new HttpError(404, 'Not found', 'not_found'); },
};
