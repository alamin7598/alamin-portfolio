/**
 * Knowledge: books, lectures & talks, events & speaking (with invitation requests), Q&A.
 * Plugged in through api/_lib/modulesApi.ts: dashboard actions (kn_…) via api/admin.ts, public actions via api/blog.ts.
 */
import { HttpError } from '../http.js';
import type { AdminModule, PublicModule } from '../modulesApi.js';

export const knowledgeAdmin: AdminModule = {
  prefixes: ['kn_'],
  run: async () => { throw new HttpError(404, 'Not found', 'not_found'); },
};

export const knowledgePublic: PublicModule = {
  actions: [],
  route: async (): Promise<void> => { throw new HttpError(404, 'Not found', 'not_found'); },
};
