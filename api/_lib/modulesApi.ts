/**
 * Phase 2 and 3 modules plug into the two existing handlers here, so no new file is added under api/ (every file there
 * is one serverless function; keep the count as it is):
 *  - ADMIN_MODULES: dashboard actions. api/admin.ts sends every action that starts with one of a module's `prefixes`
 *    to its `run`, after requireAdmin (and the CSRF check on writes). Return plain data; it is sent as JSON.
 *  - PUBLIC_MODULES: public pages and forms. api/blog.ts sends every action in `actions` to `route` (vercel.json
 *    rewrites map the public URLs to /api/blog?action=…). A route that serves pages applies maintenanceGate itself
 *    (api/_lib/maintenance.ts), answers HEAD like GET without a body, and checks its module part with featureOn.
 *    `sitemapUrls` and `llms` add its public pages to /sitemap.xml and /llms.txt.
 * Each area owns its own index file below; this list only collects them.
 */
import type { Req, Res } from './http.js';
import type { SitemapUrl } from './seo.js';
import { knowledgeAdmin, knowledgePublic } from './knowledge/index.js';
import { communityAdmin, communityPublic } from './community/index.js';
import { shopAdmin, shopPublic } from './shop/index.js';
import { usersAdmin, usersPublic } from './users/index.js';
import { portalAdmin, portalPublic } from './portal/index.js';
import { connectAdmin, connectPublic } from './connect/index.js';
import { outreachAdmin, outreachPublic } from './outreach/index.js';
import { exportAdmin, exportPublic } from './export/index.js';

export type AdminModule = {
  /** Action prefixes this module answers, e.g. ['kn_']. */
  prefixes: string[];
  /** Largest POST body in bytes (default 200 000). */
  maxBody?: number;
  run: (req: Req, action: string, method: string, body: any, query: Record<string, unknown>) => Promise<unknown>;
};

export type PublicModule = {
  /** Exact action names this module answers on /api/blog. */
  actions: string[];
  route: (req: Req, res: Res, action: string, origin: string, settings: unknown) => Promise<void>;
  sitemapUrls?: (origin: string, settings: unknown) => Promise<SitemapUrl[]>;
  llms?: (origin: string, settings: unknown) => Promise<{ title: string; url: string; about: string }[]>;
};

export const ADMIN_MODULES: AdminModule[] = [knowledgeAdmin, communityAdmin, shopAdmin, usersAdmin, portalAdmin, connectAdmin, outreachAdmin, exportAdmin];
export const PUBLIC_MODULES: PublicModule[] = [knowledgePublic, communityPublic, shopPublic, usersPublic, portalPublic, connectPublic, outreachPublic, exportPublic];

export const adminModuleFor = (action: string) => ADMIN_MODULES.find(m => m.prefixes.some(p => action.startsWith(p)));
export const publicModuleFor = (action: string) => PUBLIC_MODULES.find(m => m.actions.includes(action));

/** Every module's public pages for /sitemap.xml (a module that fails is left out, never the whole sitemap). */
export const moduleSitemapUrls = async (origin: string, settings: unknown): Promise<SitemapUrl[]> =>
  (await Promise.all(PUBLIC_MODULES.map(m => (m.sitemapUrls ? m.sitemapUrls(origin, settings).catch(() => []) : [])))).flat();
/** Every module's public pages for /llms.txt. */
export const moduleLlms = async (origin: string, settings: unknown) =>
  (await Promise.all(PUBLIC_MODULES.map(m => (m.llms ? m.llms(origin, settings).catch(() => []) : [])))).flat();
