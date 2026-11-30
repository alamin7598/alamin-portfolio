import { handle, json, origin, readBody, HttpError, type Req, type Res } from './_lib/http.js';
import { isConfigured } from './_lib/store.js';
import { loadSiteDoc } from './_lib/booking.js';
import { checkApiKey, loadPublicIndex, loadPublicPost, loadPublicPost as loadPost, savePost } from './_lib/blog.js';
import { isLive } from '../shared/blog.js';
import { moduleOn, type ModuleId } from '../shared/modules.js';
import { SITE_PAGES, archivePage, articlePage, homePage, loadShell, notFoundPage, pageLang, rss, sitemap, sitePage } from './_lib/seo.js';
import { MD_PAGES, blogIndexMarkdown, llmsTxt, loadAgentData, loadLivePosts, pageMarkdown, postMarkdown, toMarkdown, type MdPage } from './_lib/agent.js';
import { landingRoute, landingSitemapUrls, landingLlms } from './_lib/landingRoute.js';
import { PAGES_ACTIONS, pagesLlms, pagesRoute, pagesSitemapUrls } from './_lib/pagesPublic.js';
import { stampLive } from './_lib/deploys.js';
import { areaOf, isArea } from '../shared/areas.js';
import { teamSitemapUrls } from './_lib/team.js';
import { keepPrivate, maintenanceGate } from './_lib/maintenance.js';
import { agentsOf, robotsTxt } from '../shared/controls.js';
import { isTutoringAction, programLlms, programSitemapUrls, tutoringRoute } from './_lib/tutoring/route.js';
import { moduleLlms, moduleSitemapUrls, publicModuleFor } from './_lib/modulesApi.js';

/**
 * Public blog:
 *   GET  ?action=list             live posts (summaries, newest first)
 *   GET  ?action=post&slug=...    one live post with its body
 *   GET  ?action=page[&slug=]     /blog and /blog/<slug> (vercel.json rewrites): the app's HTML with this
 *                                 page's title, description, social preview, structured data and article text
 *   GET  ?action=sitemap|rss      /sitemap.xml and /rss.xml
 * Automation (AI agents, Make/Zapier/n8n):
 *   POST ?action=publish          Authorization: Bearer <blog API key>; body = post fields.
 *                                 Without status:"published" the post is saved as a draft for review.
 */
const send = (res: Res, status: number, type: string, body: string, cache = 'public, s-maxage=300, stale-while-revalidate=86400') => {
  res.status(status);
  res.setHeader('Content-Type', type);
  res.setHeader('Cache-Control', cache);
  res.send(body);
};

export default handle(async (req: Req, res: Res) => {
  const action = String(req.query.action || '');
  // Read-only actions answer HEAD like GET (uptime checks, link validators); the body is dropped for HEAD.
  const read = req.method === 'GET' || req.method === 'HEAD';
  const site = origin(req);

  // Pages that also have a Markdown version: browsers must never get one from a shared cache for the other.
  const NEGOTIATED = 'public, max-age=0, must-revalidate';
  // Modules switched off in Settings (shared/modules.ts): their pages answer 404 and leave the sitemap and feeds.
  const settings = isConfigured() ? (await loadSiteDoc().catch(() => null))?.data.settings : undefined;
  const on = (m: ModuleId) => moduleOn(settings, m);
  const PAGE_MODULE: Record<string, ModuleId> = { teaching: 'teaching', media: 'media', blog: 'blog', post: 'blog' };
  const pageOff = (key: string) => !!PAGE_MODULE[key] && !on(PAGE_MODULE[key]);

  /* ---- Settings → Maintenance mode and AI agents (api/_lib/maintenance.ts, shared/controls.ts) ---- */
  // Public pages answer "Back soon" (503) while maintenance is on, except for the signed-in owner; robots.txt,
  // the sitemap, RSS and llms.txt stay reachable. That covers the Tutoring pages too (/programs, /programs/<slug> and
  // their Markdown) and the certificate check page (/certificates/<number>): the maintenance code exempts no
  // verification pages, so it is hidden like every other public page while the site is down (the owner still sees it).
  // /team is served by api/team.ts, which applies the same gate. JSON and form endpoints are not pages and are not gated.
  if (read && ['site', 'page', 'md', 'landing', 'landing_md', 'whatsnew', 'whatsnew_md', 'cpage', 'cpage_md', 'programs', 'programs_md', 'program', 'program_md', 'certificate'].includes(action)) {
    const gate = await maintenanceGate(req, res, settings, action.endsWith('md') ? 'md' : 'html');
    if (gate.handled) return;
    if (gate.bypass) keepPrivate(res);
  }
  if (action === 'robots' && read) return send(res, 200, 'text/plain; charset=utf-8', robotsTxt(site, settings), 'public, max-age=0, s-maxage=300');
  if (action === 'llms' && read && !agentsOf(settings).llms) return send(res, 404, 'text/plain; charset=utf-8', 'Not found', 'public, max-age=0, s-maxage=60');

  // Version history: the first request this version answers records when it went live (once per version).
  void stampLive(site);

  /* ---- pages manager and version history: /p/<slug>, /whats-new, the website's menus (api/_lib/pagesPublic.ts) ---- */
  if (PAGES_ACTIONS.includes(action)) return pagesRoute(req, res, action, site, settings);

  /* ---- landing pages: /lp/<slug>, /lp/<slug>.md, visit counting and the enquiry form (api/_lib/landingRoute.ts) ---- */
  if (action.startsWith('landing')) return landingRoute(req, res, action, site, settings);
  /* ---- tutoring: /programs, /programs/<slug>, registration, /certificates/<number> (api/_lib/tutoring/route.ts) ---- */
  if (isTutoringAction(action)) return tutoringRoute(req, res, action, site, settings);
  /* ---- phase 2 and 3 modules: knowledge, community, shop, portal, newsletter, assistant, payments … (api/_lib/modulesApi.ts) ---- */
  const pub = publicModuleFor(action);
  if (pub) return pub.route(req, res, action, site, settings);

  // Home and detail pages (/, /about, /contact, /privacy …): the app's HTML with the page's own head, h1 and content.
  if (action === 'site' && read) {
    const key = String(req.query.p || '');
    if (key !== 'home' && !SITE_PAGES[key]) throw new HttpError(404, 'Not found', 'not_found');
    res.setHeader('Vary', 'Accept');
    if (pageOff(key)) return send(res, 404, 'text/html; charset=utf-8', notFoundPage(await loadShell(site), site), 'public, s-maxage=60');
    const [html, data] = await Promise.all([loadShell(site), loadAgentData()]);
    const lang = pageLang(req.query.lang);
    if (key === 'home') return send(res, 200, 'text/html; charset=utf-8', homePage(html, site, data, on('blog') ? await loadLivePosts() : [], lang), NEGOTIATED);
    return send(res, 200, 'text/html; charset=utf-8', sitePage(html, site, key, data, lang), NEGOTIATED);
  }

  // Markdown for agents: "Accept: text/markdown" on a page (neg=1, never cached by shared caches) or /<page>.md
  if (action === 'md' && read) {
    const key = String(req.query.p || '');
    const cache = req.query.neg ? 'private, no-store' : 'public, max-age=0, s-maxage=300';
    res.setHeader('Vary', 'Accept');
    const md = 'text/markdown; charset=utf-8';
    if (pageOff(key)) return send(res, 404, md, toMarkdown(site, '/', 'Not found', `See the home page: ${site}/index.md`), 'no-store');
    if (key === 'blog' || key === 'post') {
      const posts = await loadLivePosts();
      if (key === 'blog') return send(res, 200, md, blogIndexMarkdown(site, posts), cache);
      const hit = posts.find(p => p.slug === String(req.query.slug || '').toLowerCase());
      const post = hit ? await loadPost(hit.id).catch(() => null) : null;
      if (!post || !isLive(post)) return send(res, 404, md, toMarkdown(site, '/blog', 'Article not found', `See all articles: ${site}/blog.md`), 'no-store');
      return send(res, 200, md, postMarkdown(site, post), cache);
    }
    if (!(MD_PAGES as readonly string[]).includes(key)) throw new HttpError(404, 'Not found', 'not_found');
    const data = await loadAgentData();
    const page = pageMarkdown(site, key as MdPage, data, key === 'home' && on('blog') ? await loadLivePosts() : []);
    return send(res, 200, md, toMarkdown(site, key === 'home' ? '/' : `/${key}`, page.title, page.body), cache);
  }

  if (action === 'llms' && read) {
    const [data, posts, offers, pages, programs, modules] = await Promise.all([loadAgentData(), on('blog') ? loadLivePosts() : Promise.resolve([]), landingLlms(site, settings), pagesLlms(site, settings), programLlms(site, settings), moduleLlms(site, settings)]);
    return send(res, 200, 'text/plain; charset=utf-8', llmsTxt(site, data, posts, [...programs, ...modules, ...offers], pages), 'public, max-age=0, s-maxage=300');
  }

  if ((action === 'page' || action === 'sitemap' || action === 'rss') && read) {
    const now = Date.now();
    const posts = isConfigured() && on('blog') ? (await loadPublicIndex()).filter(p => isLive(p, now)) : [];
    if (action === 'sitemap') {
      // When the dashboard content was last saved: the date of the pages built from it.
      const contentAt = isConfigured() ? (await loadSiteDoc().catch(() => null))?.data.savedAt : undefined;
      const hidden = Object.keys(PAGE_MODULE).filter(pageOff);
      const more = [...await landingSitemapUrls(site, settings), ...await pagesSitemapUrls(site, settings), ...teamSitemapUrls(site, settings, contentAt), ...await programSitemapUrls(site, settings), ...await moduleSitemapUrls(site, settings)];
      return send(res, 200, 'application/xml; charset=utf-8', sitemap(site, posts, contentAt, hidden, more));
    }
    if (action === 'rss' && !on('blog')) return send(res, 404, 'text/plain; charset=utf-8', 'Not found', 'public, s-maxage=60');
    if (action === 'rss') return send(res, 200, 'application/rss+xml; charset=utf-8', rss(site, posts));
    if (!on('blog')) return send(res, 404, 'text/html; charset=utf-8', notFoundPage(await loadShell(site), site), 'public, s-maxage=60');
    const [html, data] = await Promise.all([loadShell(site), loadAgentData()]);
    const lang = pageLang(req.query.lang);
    // /blog and /blog/<slug> also answer Markdown (Accept: text/markdown): shared caches must keep the two apart.
    res.setHeader('Vary', 'Accept');
    const slug = String(req.query.slug || '').toLowerCase();
    // Blog by business (?area=tutoring|service|portfolio|general, shared/areas.ts)
    const area = isArea(req.query.area) ? req.query.area : '';
    if (!slug || slug === 'all') return send(res, 200, 'text/html; charset=utf-8', archivePage(html, site, area ? posts.filter(p => areaOf(p) === area) : posts, String(req.query.category || ''), data, lang), NEGOTIATED);
    const hit = posts.find(p => p.slug === slug);
    const post = hit ? await loadPublicPost(hit.id) : null;
    if (!post || !isLive(post, now)) return send(res, 404, 'text/html; charset=utf-8', notFoundPage(html, site), 'public, s-maxage=60');
    return send(res, 200, 'text/html; charset=utf-8', articlePage(html, site, post, data, lang), NEGOTIATED);
  }
  if (!isConfigured()) {
    if (read) return json(res, 200, { posts: [] }, { 'Cache-Control': 'public, s-maxage=30' });
    throw new HttpError(503, 'Storage is not connected', 'not_configured');
  }

  if (action === 'list' && read) {
    const now = Date.now();
    const posts = on('blog') ? (await loadPublicIndex()).filter(p => isLive(p, now)) : [];
    return json(res, 200, { posts }, { 'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=300' });
  }

  if (action === 'post' && read) {
    const slug = String(req.query.slug || '');
    const hit = (await loadPublicIndex()).find(p => p.slug === slug);
    const post = hit && isLive(hit) ? await loadPublicPost(hit.id) : null;
    if (!post || !isLive(post)) throw new HttpError(404, 'Post not found', 'not_found');
    return json(res, 200, { post }, { 'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=300' });
  }

  if (action === 'publish' && req.method === 'POST') {
    await checkApiKey(String(req.headers.authorization || ''));
    const body = await readBody(req);
    const post = await savePost({ ...body, id: undefined }, 'api');
    return json(res, 201, { id: post.id, slug: post.slug, status: post.status, publishAt: post.publishAt });
  }

  throw new HttpError(404, 'Not found', 'not_found');
});
