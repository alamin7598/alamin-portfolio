import { handle, json, origin, readBody, HttpError, type Req, type Res } from './_lib/http.js';
import { isConfigured } from './_lib/store.js';
import { checkApiKey, loadPublicIndex, loadPublicPost, savePost } from './_lib/blog.js';
import { isLive } from '../shared/blog.js';
import { SITE_PAGES, archivePage, articlePage, loadShell, notFoundPage, rss, sitemap, sitePage } from './_lib/seo.js';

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
  const site = origin(req);

  // Main-site detail pages (/about, /teaching …): the app's HTML with that page's own head.
  if (action === 'site' && req.method === 'GET') {
    const key = String(req.query.p || '');
    if (!SITE_PAGES[key]) throw new HttpError(404, 'Not found', 'not_found');
    return send(res, 200, 'text/html; charset=utf-8', sitePage(await loadShell(site), site, key));
  }

  if ((action === 'page' || action === 'sitemap' || action === 'rss') && req.method === 'GET') {
    const now = Date.now();
    const posts = isConfigured() ? (await loadPublicIndex()).filter(p => isLive(p, now)) : [];
    if (action === 'sitemap') return send(res, 200, 'application/xml; charset=utf-8', sitemap(site, posts));
    if (action === 'rss') return send(res, 200, 'application/rss+xml; charset=utf-8', rss(site, posts));
    const html = await loadShell(site);
    const slug = String(req.query.slug || '').toLowerCase();
    if (!slug || slug === 'all') return send(res, 200, 'text/html; charset=utf-8', archivePage(html, site, posts, String(req.query.category || '')));
    const hit = posts.find(p => p.slug === slug);
    const post = hit ? await loadPublicPost(hit.id) : null;
    if (!post || !isLive(post, now)) return send(res, 404, 'text/html; charset=utf-8', notFoundPage(html, site), 'public, s-maxage=60');
    return send(res, 200, 'text/html; charset=utf-8', articlePage(html, site, post));
  }
  if (!isConfigured()) {
    if (req.method === 'GET') return json(res, 200, { posts: [] }, { 'Cache-Control': 'public, s-maxage=30' });
    throw new HttpError(503, 'Storage is not connected', 'not_configured');
  }

  if (action === 'list' && req.method === 'GET') {
    const now = Date.now();
    const posts = (await loadPublicIndex()).filter(p => isLive(p, now));
    return json(res, 200, { posts }, { 'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=300' });
  }

  if (action === 'post' && req.method === 'GET') {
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
