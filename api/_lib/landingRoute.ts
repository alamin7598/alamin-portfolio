import { clientIp, HttpError, json, makeThrottle, readBody, type Req, type Res } from './http.js';
import { isConfigured } from './store.js';
import { isAdmin } from './auth.js';
import { moduleOn } from '../../shared/modules.js';
import { lpPath, tx, type LpLang } from '../../shared/landing.js';
import { landingBySlug, listedLandingPages, recordHit } from './landing.js';
import { landingMarkdown, landingNotFound, loadLandingCtx, renderLanding } from './landingPage.js';
import { addLead, parseLead } from './leads.js';
import { toMarkdown } from './agent.js';

/**
 * Public side of the landing pages, served by api/blog.ts (one function for all the server-rendered pages):
 *   GET|HEAD ?action=landing&slug=…[&lang=bn|ar][&preview=1]   /lp/<slug> (vercel.json rewrite)
 *   GET|HEAD ?action=landing_md&slug=…                          /lp/<slug>.md and "Accept: text/markdown"
 *   POST     ?action=landing_hit&slug=…&e=view|book|whatsapp|contact[&src=…]   visit and click counter (sendBeacon)
 *   POST     ?action=landing_enquiry                            the page's enquiry form → the leads list
 * Drafts answer 404 to everyone but the signed-in owner, who opens /api/blog?action=landing&slug=…&preview=1
 * (the sign-in cookie is only sent to /api paths); a preview is never cached.
 */
const send = (res: Res, status: number, type: string, body: string, cache: string, head = false) => {
  res.status(status);
  res.setHeader('Content-Type', type);
  res.setHeader('Cache-Control', cache);
  res.send(head ? '' : body);
};
const lang = (v: unknown): LpLang => (v === 'bn' || v === 'ar' ? v : 'en');
const hits = makeThrottle({ max: 60, windowMs: 60_000, globalMax: 3000 });
const enquiries = makeThrottle({ max: 5, windowMs: 60 * 60_000, globalMax: 60, message: 'Too many messages. Please try again later or use WhatsApp.' });

type Settings = { modulesOff?: unknown } | undefined;

export const landingRoute = async (req: Req, res: Res, action: string, origin: string, settings: Settings) => {
  const read = req.method === 'GET' || req.method === 'HEAD';
  const head = req.method === 'HEAD';
  const l = lang(req.query.lang);
  const slug = String(req.query.slug || '').toLowerCase();
  const off = !moduleOn(settings, 'landing');

  if ((action === 'landing' || action === 'landing_md') && read) {
    // Pages answer Markdown too (Accept: text/markdown): shared caches keep the two apart. The owner's preview
    // (?preview=1, its own cache key) is never stored.
    res.setHeader('Vary', 'Accept');
    const preview = req.query.preview === '1' && isConfigured() && (await isAdmin(req).catch(() => false));
    const page = isConfigured() && !off ? await landingBySlug(slug, preview ? { drafts: true, fresh: true } : {}).catch(() => null) : null;
    if (action === 'landing_md') {
      const md = 'text/markdown; charset=utf-8';
      if (!page || page.status !== 'published') return send(res, 404, md, toMarkdown(origin, '/', 'Not found', `See the home page: ${origin}/index.md`), 'no-store', head);
      const cache = req.query.neg ? 'private, no-store' : 'public, max-age=0, s-maxage=300';
      return send(res, 200, md, landingMarkdown(page, await loadLandingCtx(), origin, l), cache, head);
    }
    if (!page) return send(res, 404, 'text/html; charset=utf-8', landingNotFound(origin, l), 'public, s-maxage=60', head);
    if (page.noindex || preview) res.setHeader('X-Robots-Tag', 'noindex, nofollow');
    const html = renderLanding(page, await loadLandingCtx(), origin, l, preview ? { preview: 'owner' } : {});
    // A countdown on the page: the shared copy must not outlive a minute, so "ended" shows on time.
    const cache = preview ? 'private, no-store' : page.offer.enabled && page.offer.deadline ? 'public, max-age=0, s-maxage=60, stale-while-revalidate=60' : 'public, max-age=0, s-maxage=300, stale-while-revalidate=600';
    return send(res, 200, 'text/html; charset=utf-8', html, cache, head);
  }

  if (action === 'landing_hit' && req.method === 'POST') {
    // Counting must never bother the visitor: every problem answers 204 too.
    res.setHeader('Cache-Control', 'no-store');
    try {
      hits(clientIp(req));
      if (isConfigured() && !off) {
        const page = await landingBySlug(slug);
        if (page) {
          const ctx = await loadLandingCtx();
          await recordHit(page.id, String(req.query.e || ''), String(req.query.src || '').toLowerCase().slice(0, 32), ctx.tz);
        }
      }
    } catch { /* rate-limited or storage busy: not counted */ }
    res.status(204);
    res.send('');
    return;
  }

  if (action === 'landing_enquiry' && req.method === 'POST') {
    if (!isConfigured()) throw new HttpError(503, 'Not available yet.', 'not_configured');
    enquiries(clientIp(req));
    const body = await readBody(req, 20_000);
    const page = off ? null : await landingBySlug(String(body?.slug || ''));
    if (!page || !moduleOn(settings, 'leads')) throw new HttpError(404, 'This offer is not available right now.', 'not_found');
    const lead = parseLead(body);
    if (!lead) return json(res, 200, { ok: true }); // a bot filled the hidden field
    const msg = String(body?.message ?? '').replace(/[\u0000-\u001F\u007F]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 600);
    const what = `Landing page: ${tx(page.title, 'en') || tx(page.headline, 'en')}${page.promo ? ` · code ${page.promo}` : ''} (${origin}${lpPath(page.slug)})`;
    await addLead(lead, msg ? `${what} — ${msg}` : what, origin);
    return json(res, 200, { ok: true });
  }

  throw new HttpError(404, 'Not found', 'not_found');
};

/** Published, indexable landing pages for the sitemap (empty when the module is off or storage is not set up). */
export const landingSitemapUrls = async (origin: string, settings: Settings) => {
  if (!isConfigured() || !moduleOn(settings, 'landing')) return [];
  const pages = await listedLandingPages().catch(() => []);
  return pages.map(p => ({ loc: `${origin}/lp/${p.slug}`, lastmod: p.updatedAt, pri: '0.6', img: p.hero ? (/^https?:/i.test(p.hero) ? p.hero : origin + p.hero) : undefined, title: tx(p.headline, 'en') }));
};

/** The same pages for llms.txt (title, Markdown link, one line). */
export const landingLlms = async (origin: string, settings: Settings) => {
  if (!isConfigured() || !moduleOn(settings, 'landing')) return [];
  const pages = await listedLandingPages().catch(() => []);
  return pages.map(p => ({ title: tx(p.title, 'en') || tx(p.headline, 'en'), url: `${origin}/lp/${p.slug}.md`, about: tx(p.headline, 'en') }));
};
