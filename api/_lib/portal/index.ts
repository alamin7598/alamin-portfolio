/**
 * Student portal (tutoring.portal) and online courses (store.courses).
 * Plugged in through api/_lib/modulesApi.ts: dashboard actions (portal_…) via api/admin.ts, public actions via api/blog.ts.
 * Importing ./admin.js also adds the area's events to the dashboard bell; ./courses.js registers the gateway's
 * 'course' payments.
 */
import type { AdminModule, PublicModule } from '../modulesApi.js';
import { portalAction } from './admin.js';
import { PORTAL_ACTIONS, courseLlms, courseSitemapUrls, portalRoute } from './route.js';

export const portalAdmin: AdminModule = {
  prefixes: ['portal_'],
  // A course with many lessons and notes in three languages
  maxBody: 1_000_000,
  run: (req, action, method, body, query) => portalAction(req, action, method, body, query),
};

export const portalPublic: PublicModule = {
  actions: PORTAL_ACTIONS,
  route: portalRoute,
  sitemapUrls: courseSitemapUrls,
  llms: courseLlms,
};
