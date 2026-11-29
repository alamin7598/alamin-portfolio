/**
 * Design export (Settings → Design export): a master prompt and a settings template made from the chosen modules.
 * Plugged in through api/_lib/modulesApi.ts: dashboard actions (exp_…) via api/admin.ts (owner only: requireAdmin,
 * and the CSRF header on POST). No public pages.
 *
 *  - exp_build           POST { brief }    → { prompt, template, files }   the master prompt (Markdown) and the template (JSON)
 *  - exp_template_check  POST { template } → { template, ignored, groups } an uploaded template, checked and cleaned
 *
 * Applying a checked template happens in the dashboard through the normal site save (site_save with baseRev, the
 * compare-and-set every settings change uses), so it can never overwrite newer work from another tab or device.
 */
import { HttpError } from '../http.js';
import { getDoc } from '../store.js';
import { SITE } from '../booking.js';
import type { AdminModule, PublicModule } from '../modulesApi.js';
import { CURRENT_VERSION } from '../../../shared/changelog.js';
import {
  TEMPLATE_MAX_BYTES, TemplateError, buildTemplate, cleanBrief, parseTemplate, privateValues, stringsIn, templateGroups,
} from '../../../shared/export.js';
import { buildPrompt } from './prompt.js';

/** Private documents whose strings must never leak into a prompt or template (keys, WhatsApp, billing details). */
const PRIVATE_DOCS = ['private/integrations.json', 'private/whatsapp.json', 'private/social.json', 'billing/config.json'];

const slugOf = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'new-site';
const today = () => new Date().toISOString().slice(0, 10);

/** The master prompt and the settings template for a brief, from the saved site (never from unsaved browser state). */
export const buildExport = async (rawBrief: unknown) => {
  const brief = cleanBrief(rawBrief);
  const site = (await getDoc<any>(SITE))?.data || null;
  const extra = (await Promise.all(PRIVATE_DOCS.map(p => getDoc<unknown>(p).then(d => stringsIn(d?.data)).catch(() => [] as string[])))).flat();
  const priv = privateValues(site, extra);
  const template = buildTemplate(site, brief, { version: CURRENT_VERSION, priv });
  const prompt = buildPrompt({ brief, template, version: CURRENT_VERSION, date: today(), priv });
  const base = `${slugOf(brief.name || brief.domain)}-${today()}`;
  return { prompt, template, files: { md: `${base}-master-prompt.md`, json: `${base}-template.json` } };
};

export const checkTemplate = (raw: unknown) => {
  try {
    const { template, ignored } = parseTemplate(raw);
    return { template, ignored, groups: templateGroups(template) };
  } catch (e) {
    if (e instanceof TemplateError) throw new HttpError(e.code === 'too_large' ? 413 : 400, e.message, e.code);
    throw e;
  }
};

export const exportAdmin: AdminModule = {
  prefixes: ['exp_'],
  // A template is at most TEMPLATE_MAX_BYTES; the envelope ({ template: … }) needs a little more.
  maxBody: TEMPLATE_MAX_BYTES + 20_000,
  run: async (_req, action, method, body) => {
    if (action === 'exp_build' && method === 'POST') return buildExport(body?.brief);
    if (action === 'exp_template_check' && method === 'POST') return checkTemplate(body?.template);
    throw new HttpError(404, 'Not found', 'not_found');
  },
};

export const exportPublic: PublicModule = {
  actions: [],
  route: async (): Promise<void> => { throw new HttpError(404, 'Not found', 'not_found'); },
};
