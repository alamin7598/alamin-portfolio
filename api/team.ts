import { handle, json, origin, HttpError, type Req, type Res } from './_lib/http.js';
import { isConfigured } from './_lib/store.js';
import { loadSiteDoc } from './_lib/booking.js';
import { publicTeam } from './_lib/team.js';
import { loadShell, notFoundPage, pageLang, withBody, withHead, type PageLang } from './_lib/seo.js';
import { toMarkdown } from './_lib/agent.js';
import { keepPrivate, maintenanceGate } from './_lib/maintenance.js';
import { featureOn, identityOf } from '../shared/features.js';
import { triText, type PublicMember } from '../shared/team.js';

/**
 * "My team" page (Modules → Team → "My team on the website"; off until the owner turns it on):
 *   GET ?action=page   /team: the app's HTML with this page's head, one h1 and the members as plain HTML
 *   GET ?action=md     /team.md and "Accept: text/markdown" on /team
 *   GET ?action=list   the members as JSON (the same public fields)
 * Only public fields leave the server: name, photo, role and the short bio. Never a phone number, email or pay.
 * With the part switched off every action answers 404. While maintenance mode is on, the page and the Markdown answer
 * "Back soon" (503) to everyone but the signed-in owner.
 */
const UI: Record<PageLang, { my: string; our: string; desc: (n: number) => string; home: string; empty: string }> = {
  en: { my: 'My team', our: 'Our team', desc: n => `The ${n === 1 ? 'person' : `${n} people`} I work with: their roles and what they do.`, home: 'Home', empty: 'No team members are shown yet.' },
  bn: { my: 'আমার টিম', our: 'আমাদের টিম', desc: n => `যাঁদের সাথে কাজ করি (${n} জন): তাঁদের দায়িত্ব ও কাজ।`, home: 'হোম', empty: 'এখনো কোনো সদস্য দেখানো হয়নি।' },
  ar: { my: 'فريقي', our: 'فريقنا', desc: n => `من أعمل معهم (${n}): أدوارهم وما يقومون به.`, home: 'الرئيسية', empty: 'لا يوجد أعضاء معروضون بعد.' },
};
/** Same site name as the other server-rendered pages (api/_lib/seo.ts). */
const SITE_NAME: Record<PageLang, string> = { en: 'Al Amin', bn: 'আল আমিন', ar: 'الأمين' };
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const abs = (o: string, u: string) => (!u ? '' : /^https?:\/\//i.test(u) ? u : `${o}${u.startsWith('/') ? '' : '/'}${u}`);
const withLang = (url: string, l: PageLang) => (l === 'en' ? url : `${url}?lang=${l}`);

/** `head`: a HEAD request gets the same status and headers, without the body (as api/blog.ts answers HEAD). */
const send = (res: Res, status: number, type: string, body: string, cache: string, head = false) => {
  res.status(status);
  res.setHeader('Content-Type', type);
  res.setHeader('Cache-Control', cache);
  res.send(head ? '' : body);
};

export default handle(async (req: Req, res: Res) => {
  const action = String(req.query.action || 'list');
  if (req.method !== 'GET' && req.method !== 'HEAD') throw new HttpError(405, 'Method not allowed', 'method');
  const site = origin(req);
  const head = req.method === 'HEAD';
  const settings = isConfigured() ? (await loadSiteDoc().catch(() => null))?.data.settings || {} : {};
  // Maintenance mode (api/_lib/maintenance.ts): /team and /team.md answer "Back soon" like the pages api/blog.ts serves
  if (action === 'page' || action === 'md') {
    const gate = await maintenanceGate(req, res, settings, action === 'md' ? 'md' : 'html');
    if (gate.handled) return;
    if (gate.bypass) keepPrivate(res);
  }
  const on = featureOn(settings, 'team.website');
  const members: PublicMember[] = on ? await publicTeam(settings) : [];
  const lang = pageLang(req.query.lang);
  const ui = UI[lang];
  const title = identityOf(settings) === 'organization' ? ui.our : ui.my;
  res.setHeader('Vary', 'Accept');

  if (action === 'list') {
    if (!on) throw new HttpError(404, 'Not found', 'not_found');
    return json(res, 200, { members }, { 'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=300' });
  }

  if (action === 'md') {
    const md = 'text/markdown; charset=utf-8';
    if (!on) return send(res, 404, md, toMarkdown(site, '/', 'Not found', `See the home page: ${site}/index.md`), 'no-store', head);
    // In the language asked for (?lang=bn|ar, the page's Markdown link carries it), English by default
    const body = members.length
      ? members.map(m => [`## ${m.name}`, triText(m.role, lang) && `*${triText(m.role, lang)}*`, triText(m.bio, lang)].filter(Boolean).join('\n\n')).join('\n\n')
      : ui.empty;
    return send(res, 200, md, toMarkdown(site, withLang('/team', lang), title, body), req.query.neg ? 'private, no-store' : 'public, max-age=0, s-maxage=300', head);
  }

  if (action === 'page') {
    const html = await loadShell(site);
    if (!on) return send(res, 404, 'text/html; charset=utf-8', notFoundPage(html, site), 'public, s-maxage=60', head);
    const url = `${site}/team`;
    const description = ui.desc(members.length);
    const ld = {
      '@context': 'https://schema.org', '@type': 'WebPage', name: title, url: withLang(url, lang), inLanguage: lang, description,
      isPartOf: { '@id': `${site}/#website` },
      mainEntity: { '@type': 'ItemList', itemListElement: members.map((m, i) => ({ '@type': 'ListItem', position: i + 1, item: { '@type': 'Person', name: m.name, ...(triText(m.role, lang) ? { jobTitle: triText(m.role, lang) } : {}), ...(m.photo ? { image: abs(site, m.photo) } : {}) } })) },
    };
    const list = members.length
      ? `<ul style="list-style:none;padding:0;display:grid;gap:20px">${members.map(m => `<li>${m.photo ? `<img src="${esc(abs(site, m.photo))}" alt="" width="96" height="96" style="border-radius:50%;object-fit:cover" loading="lazy" />` : ''}<h2>${esc(m.name)}</h2>${triText(m.role, lang) ? `<p><strong>${esc(triText(m.role, lang))}</strong></p>` : ''}${triText(m.bio, lang) ? `<p>${esc(triText(m.bio, lang))}</p>` : ''}</li>`).join('')}</ul>`
      : `<p>${esc(ui.empty)}</p>`;
    const inner = `<nav aria-label="Site"><a href="${esc(withLang('/', lang))}" style="color:#f0abfc">${esc(ui.home)}</a></nav><main${lang === 'en' ? '' : ` lang="${lang}"`}${lang === 'ar' ? ' dir="rtl"' : ''}><h1>${esc(title)}</h1><p>${esc(description)}</p>${list}</main>`;
    const page = withBody(withHead(html, {
      title: `${title} | ${SITE_NAME[lang]}`, description, url, image: `${site}/og-image.jpg`, type: 'website', lang,
      extra: `<link rel="alternate" type="text/markdown" href="${esc(withLang(`${url}.md`, lang))}" />\n    <script type="application/ld+json">${JSON.stringify(ld).replace(/</g, '\\u003c')}</script>`,
    }), inner);
    return send(res, 200, 'text/html; charset=utf-8', page, 'public, max-age=0, must-revalidate', head);
  }

  throw new HttpError(404, 'Not found', 'not_found');
});
