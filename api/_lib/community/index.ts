/**
 * Community work: campaigns, donations with a separate zakat fund, donor list, volunteers, impact reports, home section.
 * Plugged in through api/_lib/modulesApi.ts: dashboard actions (com_…) via api/admin.ts, public actions via api/blog.ts.
 */
import type { AdminModule, PublicModule } from '../modulesApi.js';
import { communityAction } from './actions.js';
import { COMMUNITY_ACTIONS, communityLlms, communityRoute, communitySitemapUrls } from './route.js';
import './hooks.js'; // calendar and bell sources

export const communityAdmin: AdminModule = {
  prefixes: ['com_'],
  maxBody: 200_000,
  run: communityAction,
};

export const communityPublic: PublicModule = {
  actions: COMMUNITY_ACTIONS,
  route: communityRoute,
  sitemapUrls: communitySitemapUrls,
  llms: communityLlms,
};
