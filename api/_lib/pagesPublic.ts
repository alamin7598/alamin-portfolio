/**
 * Public side of the Pages manager and the version history, served by api/blog.ts (one function for every
 * server-rendered page), each as one self-contained HTML page in the site's look (like the landing pages):
 *   GET|HEAD ?action=whatsnew[&lang=bn|ar]          /whats-new        customer-facing changes, grouped by day
 *   GET|HEAD ?action=whatsnew_md                    /whats-new.md and "Accept: text/markdown"
 *   GET|HEAD ?action=cpage&slug=…[&lang=bn|ar]      /p/<slug>         an owner's page (404 while hidden)
 *   GET|HEAD ?action=cpage_md&slug=…                /p/<slug>.md and "Accept: text/markdown"
 *   GET|HEAD ?action=menu                           the header and footer links for the website (JSON)
 *   GET|HEAD ?action=version                        { version } (uptime checks; also records when it went live)
 * One <h1> per page, JSON-LD, hreflang language versions, right-to-left in Arabic, Link headers from vercel.json.
 */
import { renderMarkdown } from '../../shared/markdown.js';
import { featureOn } from '../../shared/features.js';
import { whatsNewOf } from '../../shared/promotions.js';
import { CURRENT_VERSION, byDay, publicChanges, triIn, type Change, type ChangeKind } from '../../shared/changelog.js';
import { menuPages, pagePath, txt, type CustomPage, type MenuLink, type PageLang, type PagesIndex } from '../../shared/pages.js';
import { HttpError, json, type Req, type Res } from './http.js';
import { isConfigured } from './store.js';
import { loadPublicPagesIndex, publishedBySlug } from './pages.js';
import { toMarkdown } from './agent.js';
import { stampLive } from './deploys.js';

type Settings = Record<string, any> | undefined;

const LANGS: PageLang[] = ['en', 'bn', 'ar'];
const lang = (v: unknown): PageLang => (v === 'bn' || v === 'ar' ? v : 'en');
const withLang = (url: string, l: PageLang) => (l === 'en' ? url : `${url}${url.includes('?') ? '&' : '?'}lang=${l}`);
const esc = (s: string) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
const jsonLd = (o: unknown) => JSON.stringify(o).replace(/</g, '\\u003c');
const abs = (origin: string, u: string) => (!u ? '' : /^https?:\/\//i.test(u) ? u : origin + (u.startsWith('/') ? u : '/' + u));
const plain = (md: string) => md.replace(/```[\s\S]*?```/g, ' ').replace(/!\[[^\]]*\]\([^)]*\)/g, ' ').replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').replace(/[#*_>`~|-]/g, ' ').replace(/\s+/g, ' ').trim();
const clip = (s: string, n: number) => (s.length <= n ? s : `${s.slice(0, n - 1).replace(/\s+\S*$/, '')}…`);

const SITE_NAME: Record<PageLang, string> = { en: 'Al Amin', bn: 'আল আমিন', ar: 'الأمين' };
const OG_LOCALE: Record<PageLang, string> = { en: 'en_US', bn: 'bn_BD', ar: 'ar_AR' };
const LANG_NAME: Record<PageLang, string> = { en: 'English', bn: 'বাংলা', ar: 'العربية' };
const DATE_LOCALE: Record<PageLang, string> = { en: 'en-GB', bn: 'bn-BD', ar: 'ar-u-nu-latn' };

const UI = {
  en: { skip: 'Skip to content', home: 'Home', menu: 'Site', langs: 'Languages', whatsNew: 'What’s new', intro: 'New features and improvements on this website, newest first.',
    current: (v: string) => `Current version: v${v}`, latest: 'Latest', none: 'Nothing to show yet.', notFound: 'Page not found', notFoundText: 'This page does not exist or is not public.',
    updated: 'Updated', footer: 'Pages', rule: 'Every update that goes live is one version.' },
  bn: { skip: 'মূল অংশে যান', home: 'হোম', menu: 'সাইট', langs: 'ভাষা', whatsNew: 'নতুন কী এসেছে', intro: 'এই ওয়েবসাইটের নতুন ফিচার আর উন্নতি, সবচেয়ে নতুনটা আগে।',
    current: (v: string) => `বর্তমান ভার্সন: v${v}`, latest: 'সর্বশেষ', none: 'এখনো দেখানোর মতো কিছু নেই।', notFound: 'পেজটি পাওয়া যায়নি', notFoundText: 'এই পেজটি নেই অথবা সবার জন্য খোলা নয়।',
    updated: 'হালনাগাদ', footer: 'পাতা', rule: 'লাইভ হওয়া প্রতিটি আপডেট একটি ভার্সন।' },
  ar: { skip: 'انتقل إلى المحتوى', home: 'الرئيسية', menu: 'الموقع', langs: 'اللغات', whatsNew: 'ما الجديد', intro: 'الميزات والتحسينات الجديدة في هذا الموقع، الأحدث أولًا.',
    current: (v: string) => `الإصدار الحالي: v${v}`, latest: 'الأحدث', none: 'لا شيء لعرضه بعد.', notFound: 'الصفحة غير موجودة', notFoundText: 'هذه الصفحة غير موجودة أو ليست عامة.',
    updated: 'آخر تحديث', footer: 'الصفحات', rule: 'كل تحديث يصبح مباشرًا هو إصدار واحد.' },
} satisfies Record<PageLang, Record<string, unknown>>;

export const KIND_LABEL: Record<ChangeKind, Record<PageLang, string>> = {
  feature: { en: 'New', bn: 'নতুন', ar: 'جديد' },
  improved: { en: 'Improved', bn: 'উন্নত', ar: 'تحسين' },
  fix: { en: 'Fixed', bn: 'সমাধান', ar: 'إصلاح' },
  internal: { en: 'Behind the scenes', bn: 'ভেতরের কাজ', ar: 'خلف الكواليس' },
  removed: { en: 'Removed', bn: 'বাদ দেওয়া', ar: 'أُزيل' },
};

const CSS = `
:root{--bg:#030014;--card:rgba(18,4,43,.78);--line:rgba(255,255,255,.1);--ink:#fff;--ink2:#e2e8f0;--muted:#a5a3c4;--f:#d946ef;--p:#9333ea}
*{box-sizing:border-box}html{-webkit-text-size-adjust:100%}
body{margin:0;background:var(--bg);color:var(--ink2);font:400 17px/1.7 "Plus Jakarta Sans",system-ui,sans-serif;overflow-x:hidden}
body:lang(bn){font-family:"Hind Siliguri","Plus Jakarta Sans",system-ui,sans-serif}
body:lang(ar),body:lang(ar) h1,body:lang(ar) h2,body:lang(ar) h3{font-family:"Noto Kufi Arabic",system-ui,sans-serif;letter-spacing:0!important}
body::before{content:"";position:fixed;inset:0;z-index:-1;background:radial-gradient(60rem 36rem at 85% -10%,rgba(147,51,234,.32),transparent 60%),radial-gradient(48rem 30rem at -10% 20%,rgba(217,70,239,.2),transparent 60%)}
a{color:#f0abfc}a:hover{color:#fff}img{max-width:100%;height:auto;border-radius:14px}
h1,h2,h3{font-family:Outfit,"Plus Jakarta Sans",system-ui,sans-serif;color:var(--ink);line-height:1.2;letter-spacing:-.02em}
h1{font-size:clamp(2rem,5vw,3.1rem);font-weight:800;margin:.4rem 0 .6rem}
.wrap{width:min(860px,100% - 2rem);margin-inline:auto}
.skip{position:absolute;inset-inline-start:-999px;top:8px;background:#fff;color:#000;padding:8px 12px;border-radius:8px;z-index:99}.skip:focus{inset-inline-start:8px}
.top{position:sticky;top:0;z-index:30;backdrop-filter:blur(14px);-webkit-backdrop-filter:blur(14px);background:rgba(3,0,20,.75);border-bottom:1px solid var(--line)}
.top .wrap{width:min(1160px,100% - 2rem);display:flex;flex-wrap:wrap;align-items:center;gap:8px 16px;min-height:62px;padding:8px 0}
.brand{display:inline-flex;align-items:center;gap:10px;color:#fff;text-decoration:none;font:700 1.05rem Outfit,sans-serif}
.brand b{display:grid;place-items:center;width:34px;height:34px;border-radius:11px;background:linear-gradient(135deg,var(--f),#f59e0b);font-size:.8rem}
.nav{display:flex;flex-wrap:wrap;gap:2px 14px;list-style:none;margin:0;padding:0;font-size:.88rem;font-weight:700}
.nav a{color:var(--muted);text-decoration:none}.nav a:hover,.nav a[aria-current]{color:#fff}
.langs{margin-inline-start:auto;display:flex;gap:2px;border:1px solid var(--line);border-radius:999px;padding:3px}
.langs a{padding:3px 10px;border-radius:999px;font-size:.78rem;font-weight:700;color:var(--muted);text-decoration:none}
.langs a[aria-current]{background:rgba(217,70,239,.2);color:#fff}
main{padding:clamp(2rem,6vw,4rem) 0}
.lead{color:var(--muted);font-size:1.08rem;max-width:40rem}
.pill{display:inline-flex;align-items:center;gap:6px;border-radius:999px;padding:3px 11px;font-size:.78rem;font-weight:800}
.ver{background:rgba(255,255,255,.08);color:#fff;font-family:ui-monospace,SFMono-Regular,Menlo,monospace}
.k-feature{background:rgba(52,211,153,.14);color:#6ee7b7}.k-improved{background:rgba(56,189,248,.14);color:#7dd3fc}.k-fix{background:rgba(251,191,36,.14);color:#fcd34d}
.k-internal{background:rgba(148,163,184,.16);color:#cbd5e1}.k-removed{background:rgba(244,63,94,.14);color:#fda4af}
.cur{background:rgba(217,70,239,.16);color:#f5d0fe}
.day{margin:2.2rem 0 .8rem;color:var(--muted);font-size:.78rem;font-weight:800;letter-spacing:.12em;text-transform:uppercase}
:lang(ar) .day,:lang(bn) .day{letter-spacing:0}
.tl{list-style:none;margin:0;padding:0 0 0 0;padding-inline-start:22px;border-inline-start:2px solid var(--line)}
.tl>li{position:relative;margin-bottom:14px}
.dot{position:absolute;inset-inline-start:-31px;top:20px;width:14px;height:14px;border-radius:50%;box-shadow:0 0 0 4px var(--bg)}
.d-feature{background:#10b981}.d-improved{background:#0ea5e9}.d-fix{background:#f59e0b}.d-internal{background:#94a3b8}.d-removed{background:#f43f5e}
.card{background:var(--card);border:1px solid var(--line);border-radius:20px;padding:18px 20px}
.card.now{border-color:rgba(217,70,239,.55);box-shadow:0 0 0 4px rgba(217,70,239,.12)}
.card h2{font-size:1.15rem;margin:.6rem 0 .3rem}.card p{margin:.2rem 0;color:var(--muted)}.card ul{margin:.5rem 0 0;padding-inline-start:1.2rem;color:var(--muted);font-size:.95rem}
.chips{display:flex;flex-wrap:wrap;align-items:center;gap:6px}
.prose{background:var(--card);border:1px solid var(--line);border-radius:22px;padding:clamp(1.2rem,4vw,2.4rem)}
.prose h2{font-size:1.5rem;margin:1.6rem 0 .6rem}.prose h3{font-size:1.2rem;margin:1.3rem 0 .5rem}.prose blockquote{margin:1rem 0;padding:.4rem 1rem;border-inline-start:3px solid var(--f);color:var(--muted)}
.prose iframe{width:100%;aspect-ratio:16/9;border:0;border-radius:14px}
.meta{color:var(--muted);font-size:.85rem}
footer{border-top:1px solid var(--line);padding:26px 0 40px;color:var(--muted);font-size:.88rem}
footer .wrap{width:min(1160px,100% - 2rem);display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:12px}
footer ul{display:flex;flex-wrap:wrap;gap:4px 16px;list-style:none;margin:0;padding:0}footer a{color:var(--muted);text-decoration:none}footer a:hover{color:#fff}
.vbadge{display:inline-flex;align-items:center;gap:6px;border:1px solid var(--line);border-radius:999px;padding:2px 11px;font-size:.76rem;font-weight:700;font-variant-numeric:tabular-nums}
a:focus-visible{outline:3px solid #f0abfc;outline-offset:2px}
`;
const FONTS = '<link rel="preconnect" href="https://fonts.googleapis.com" /><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin /><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Outfit:wght@700;800&family=Plus+Jakarta+Sans:wght@400;600;700&family=Hind+Siliguri:wght@400;600&family=Noto+Kufi+Arabic:wght@400;700&display=swap" />';

type Layout = {
  l: PageLang; origin: string; path: string; title: string; description: string; image?: string;
  ld?: unknown; noindex?: boolean; body: string; header: MenuLink[]; footer: MenuLink[]; showVersion: boolean; current?: string;
};
const layout = (x: Layout) => {
  const u = UI[x.l];
  const url = `${x.origin}${x.path}`;
  const link = (m: MenuLink) => `<li><a href="${esc(withLang(m.href, x.l))}"${m.href === x.current ? ' aria-current="page"' : ''}>${esc(txt(m.label, x.l))}</a></li>`;
  const image = x.image || `${x.origin}/og-image.jpg`;
  return `<!doctype html>
<html lang="${x.l}"${x.l === 'ar' ? ' dir="rtl"' : ''}>
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
<title>${esc(x.title)}</title>
<meta name="description" content="${esc(x.description)}" />
<meta name="robots" content="${x.noindex ? 'noindex, nofollow' : 'index, follow, max-image-preview:large'}" />
<meta name="theme-color" content="#030014" />
<link rel="canonical" href="${esc(withLang(url, x.l))}" />
${x.noindex ? '' : [...LANGS.map(l => `<link rel="alternate" hreflang="${l}" href="${esc(withLang(url, l))}" />`), `<link rel="alternate" hreflang="x-default" href="${esc(url)}" />`].join('\n')}
<link rel="alternate" type="text/markdown" href="${esc(url)}.md" />
<link rel="icon" href="/favicon.ico" sizes="any" /><link rel="apple-touch-icon" href="/apple-touch-icon.png" />
<meta property="og:site_name" content="${esc(SITE_NAME[x.l])}" />
<meta property="og:type" content="website" />
<meta property="og:locale" content="${OG_LOCALE[x.l]}" />
<meta property="og:title" content="${esc(x.title)}" />
<meta property="og:description" content="${esc(x.description)}" />
<meta property="og:url" content="${esc(withLang(url, x.l))}" />
<meta property="og:image" content="${esc(image)}" />
<meta name="twitter:card" content="summary_large_image" />
${FONTS}
<style>${CSS}</style>
${x.ld ? `<script type="application/ld+json">${jsonLd(x.ld)}</script>` : ''}
</head>
<body>
<a class="skip" href="#main">${esc(u.skip)}</a>
<header class="top"><div class="wrap">
<a class="brand" href="${esc(withLang('/', x.l))}"><b aria-hidden="true">AA</b>${esc(SITE_NAME[x.l])}</a>
<nav aria-label="${esc(u.menu)}"><ul class="nav">${[{ key: 'home', href: '/', label: { en: UI.en.home, bn: UI.bn.home, ar: UI.ar.home }, kind: 'builtin' } as MenuLink, ...x.header].map(link).join('')}</ul></nav>
<nav class="langs" aria-label="${esc(u.langs)}">${LANGS.map(l => `<a href="${esc(withLang(x.path, l))}" hreflang="${l}" lang="${l}"${l === x.l ? ' aria-current="true"' : ''}>${esc(LANG_NAME[l])}</a>`).join('')}</nav>
</div></header>
<main id="main"><div class="wrap">${x.body}</div></main>
<footer><div class="wrap">
<span>© ${new Date().getFullYear()} ${esc(SITE_NAME[x.l])}</span>
<nav aria-label="${esc(u.footer)}"><ul>${x.footer.map(link).join('')}</ul></nav>
${x.showVersion ? `<a class="vbadge" href="${esc(withLang('/whats-new', x.l))}" data-testid="footer-version">v${esc(CURRENT_VERSION)} · ${esc(u.whatsNew)}</a>` : ''}
</div></footer>
</body>
</html>`;
};

const notFound = (origin: string, l: PageLang) => `<!doctype html><html lang="${l}"${l === 'ar' ? ' dir="rtl"' : ''}><head><meta charset="utf-8" /><meta name="viewport" content="width=device-width, initial-scale=1" /><meta name="robots" content="noindex" /><title>${esc(UI[l].notFound)} | ${esc(SITE_NAME[l])}</title><style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#030014;color:#e2e8f0;font:17px/1.6 system-ui,sans-serif;text-align:center;padding:24px}h1{color:#fff;font-size:2rem;margin:0 0 .5rem}a{display:inline-block;margin-top:1rem;padding:12px 22px;border-radius:999px;background:linear-gradient(90deg,#9333ea,#c026d3);color:#fff;text-decoration:none;font-weight:700}</style></head><body><main><h1>${esc(UI[l].notFound)}</h1><p>${esc(UI[l].notFoundText)}</p><a href="${esc(withLang(`${origin}/`, l))}">${esc(UI[l].home)}</a></main></body></html>`;

/* ------------------------------------------------------------------ What's new */

const dayName = (d: string, l: PageLang) => new Intl.DateTimeFormat(DATE_LOCALE[l], { dateStyle: 'long', timeZone: 'UTC' }).format(new Date(`${d}T12:00:00Z`));

/** The timeline's HTML (public entries only): days, then each version with its number, kind, title and details. */
export const whatsNewBody = (l: PageLang, list: Change[] = publicChanges()) => {
  const u = UI[l];
  const latest = list[0]?.version;
  const days = byDay(list).map(g => `<h2 class="day">${esc(dayName(g.date, l))}</h2>
<ol class="tl">${g.changes.map(c => `<li data-version="${esc(c.version)}"><span class="dot d-${c.kind}" aria-hidden="true"></span><article class="card${c.version === latest ? ' now' : ''}">
<div class="chips"><span class="pill ver">v${esc(c.version)}</span><span class="pill k-${c.kind}">${esc(KIND_LABEL[c.kind][l])}</span>${c.version === latest ? `<span class="pill cur">${esc(u.latest)}</span>` : ''}</div>
<h3>${esc(triIn(c.title, l))}</h3><p>${esc(triIn(c.summary, l))}</p>${c.items?.length ? `<ul>${c.items.map(i => `<li>${esc(triIn(i, l))}</li>`).join('')}</ul>` : ''}
</article></li>`).join('')}</ol>`).join('');
  return `<span class="pill ver">${esc(u.current(CURRENT_VERSION))}</span>
<h1>${esc(u.whatsNew)}</h1><p class="lead">${esc(u.intro)}</p>
${days || `<p>${esc(u.none)}</p>`}
<p class="meta" style="margin-top:2rem">${esc(u.rule)}</p>`;
};

export const whatsNewMarkdown = (origin: string, list: Change[] = publicChanges()) => toMarkdown(origin, '/whats-new', 'What’s new',
  `Current version: v${CURRENT_VERSION}. New features and improvements on this website, newest first.\n\n` +
  (byDay(list).map(g => `## ${g.date}\n\n${g.changes.map(c => `### v${c.version} · ${KIND_LABEL[c.kind].en}: ${c.title.en}\n\n${c.summary.en}${c.items?.length ? `\n\n${c.items.map(i => `- ${i.en}`).join('\n')}` : ''}`).join('\n\n')}`).join('\n\n') || 'Nothing to show yet.'));

const whatsNewLd = (origin: string, l: PageLang, list: Change[]) => ({
  '@context': 'https://schema.org',
  '@graph': [
    { '@type': 'WebPage', '@id': `${withLang(`${origin}/whats-new`, l)}#page`, name: UI[l].whatsNew, description: UI[l].intro, url: withLang(`${origin}/whats-new`, l), inLanguage: l,
      dateModified: list[0] ? `${list[0].date}T${list[0].time || '12:00'}:00+06:00` : undefined, isPartOf: { '@id': `${origin}/#website` },
      mainEntity: { '@type': 'ItemList', itemListOrder: 'https://schema.org/ItemListOrderDescending', numberOfItems: list.length,
        itemListElement: list.slice(0, 50).map((c, i) => ({ '@type': 'ListItem', position: i + 1, name: `v${c.version}: ${triIn(c.title, l)}`, description: triIn(c.summary, l) })) } },
    { '@type': 'BreadcrumbList', itemListElement: [{ '@type': 'ListItem', position: 1, name: UI[l].home, item: withLang(origin, l) }, { '@type': 'ListItem', position: 2, name: UI[l].whatsNew, item: withLang(`${origin}/whats-new`, l) }] },
  ],
});

/* ------------------------------------------------------------------ custom pages */

export const customPageBody = (p: CustomPage, l: PageLang) => {
  const md = txt(p.body, l).replace(/^(#{1}) /gm, '## ');
  return `<article class="prose"><h1>${esc(txt(p.title, l))}</h1>${renderMarkdown(md)}<p class="meta">${esc(UI[l].updated)}: <time datetime="${esc(p.updatedAt)}">${esc(new Intl.DateTimeFormat(DATE_LOCALE[l], { dateStyle: 'long' }).format(new Date(p.updatedAt)))}</time></p></article>`;
};
export const customPageMarkdown = (origin: string, p: CustomPage) => toMarkdown(origin, `/p/${p.slug}`, txt(p.title, 'en'), txt(p.body, 'en') || txt(p.seo.description, 'en'));

const customDesc = (p: CustomPage, l: PageLang) => clip(txt(p.seo.description, l) || plain(txt(p.body, l)) || txt(p.title, l), 158);
const customLd = (origin: string, p: CustomPage, l: PageLang) => {
  const url = withLang(`${origin}/p/${p.slug}`, l);
  return { '@context': 'https://schema.org', '@graph': [
    { '@type': 'WebPage', '@id': `${url}#page`, name: txt(p.title, l), description: customDesc(p, l), url, inLanguage: l, datePublished: p.createdAt, dateModified: p.updatedAt,
      isPartOf: { '@id': `${origin}/#website` }, ...(p.seo.image ? { primaryImageOfPage: abs(origin, p.seo.image) } : {}) },
    { '@type': 'BreadcrumbList', itemListElement: [{ '@type': 'ListItem', position: 1, name: UI[l].home, item: withLang(origin, l) }, { '@type': 'ListItem', position: 2, name: txt(p.title, l), item: url }] },
  ] };
};

/* ------------------------------------------------------------------ route */

const send = (res: Res, status: number, type: string, body: string, cache: string, head: boolean) => {
  res.status(status);
  res.setHeader('Content-Type', type);
  res.setHeader('Cache-Control', cache);
  res.send(head ? '' : body);
};
const loadIdx = async (): Promise<PagesIndex> => (isConfigured() ? loadPublicPagesIndex().catch(() => ({ pages: [] })) : { pages: [] });

export const PAGES_ACTIONS = ['whatsnew', 'whatsnew_md', 'cpage', 'cpage_md', 'menu', 'version'];

export const pagesRoute = async (req: Req, res: Res, action: string, origin: string, settings: Settings) => {
  const head = req.method === 'HEAD';
  if (req.method !== 'GET' && !head) throw new HttpError(405, 'Method not allowed', 'method');
  const l = lang(req.query.lang);
  const md = 'text/markdown; charset=utf-8';
  const html = 'text/html; charset=utf-8';
  const page = 'public, max-age=0, s-maxage=300, stale-while-revalidate=600';
  const mdCache = req.query.neg ? 'private, no-store' : 'public, max-age=0, s-maxage=300';

  if (action === 'version') {
    await stampLive(origin);
    return json(res, 200, { version: CURRENT_VERSION }, { 'Cache-Control': 'no-store' });
  }
  const idx = await loadIdx();
  if (action === 'menu') {
    return json(res, 200, { header: menuPages(settings, idx, 'header'), footer: menuPages(settings, idx, 'footer'), version: CURRENT_VERSION, whatsNew: whatsNewOf(settings).website },
      { 'Cache-Control': 'public, max-age=0, s-maxage=60, stale-while-revalidate=300' });
  }
  const chrome = { header: menuPages(settings, idx, 'header'), footer: menuPages(settings, idx, 'footer'), showVersion: whatsNewOf(settings).website };
  res.setHeader('Vary', 'Accept');

  if (action === 'whatsnew' || action === 'whatsnew_md') {
    if (!whatsNewOf(settings).website) {
      return action === 'whatsnew_md' ? send(res, 404, md, toMarkdown(origin, '/', 'Not found', `See the home page: ${origin}/index.md`), 'no-store', head) : send(res, 404, html, notFound(origin, l), 'public, s-maxage=60', head);
    }
    const list = publicChanges();
    if (action === 'whatsnew_md') return send(res, 200, md, whatsNewMarkdown(origin, list), mdCache, head);
    return send(res, 200, html, layout({ ...chrome, l, origin, path: '/whats-new', current: '/whats-new', title: `${UI[l].whatsNew} · v${CURRENT_VERSION} | ${SITE_NAME[l]}`, description: UI[l].intro, ld: whatsNewLd(origin, l, list), body: whatsNewBody(l, list) }), page, head);
  }

  if (action === 'cpage' || action === 'cpage_md') {
    const slug = String(req.query.slug || '').toLowerCase();
    const p = isConfigured() && featureOn(settings, 'marketing.pages') ? await publishedBySlug(slug).catch(() => null) : null;
    if (action === 'cpage_md') {
      if (!p) return send(res, 404, md, toMarkdown(origin, '/', 'Not found', `See the home page: ${origin}/index.md`), 'no-store', head);
      return send(res, 200, md, customPageMarkdown(origin, p), mdCache, head);
    }
    if (!p) return send(res, 404, html, notFound(origin, l), 'public, s-maxage=60', head);
    if (p.seo.noindex) res.setHeader('X-Robots-Tag', 'noindex, nofollow');
    const title = txt(p.seo.title, l) || `${txt(p.title, l)} | ${SITE_NAME[l]}`;
    return send(res, 200, html, layout({ ...chrome, l, origin, path: `/p/${p.slug}`, current: pagePath(p.slug), title, description: customDesc(p, l), image: abs(origin, p.seo.image), noindex: p.seo.noindex, ld: customLd(origin, p, l), body: customPageBody(p, l) }), page, head);
  }
  throw new HttpError(404, 'Not found', 'not_found');
};

/** Sitemap entries: /whats-new while it is on, and published, indexable custom pages while "Pages" is on. */
export const pagesSitemapUrls = async (origin: string, settings: Settings) => {
  const out: { loc: string; lastmod: string; pri: string; img?: string; title?: string }[] = [];
  const latest = publicChanges()[0];
  if (whatsNewOf(settings).website) out.push({ loc: `${origin}/whats-new`, lastmod: latest ? `${latest.date}T${latest.time || '12:00'}:00+06:00` : '', pri: '0.4' });
  if (isConfigured() && featureOn(settings, 'marketing.pages')) {
    for (const p of (await loadIdx()).pages) if (p.status === 'published' && !p.seo?.noindex) out.push({ loc: `${origin}/p/${p.slug}`, lastmod: p.updatedAt, pri: '0.6', ...(p.seo?.image ? { img: abs(origin, p.seo.image), title: txt(p.title, 'en') } : {}) });
  }
  return out;
};

/** The same pages for llms.txt (title, Markdown link, one line). */
export const pagesLlms = async (origin: string, settings: Settings) => {
  const out: { title: string; url: string; about: string }[] = [];
  if (isConfigured() && featureOn(settings, 'marketing.pages')) {
    for (const p of (await loadIdx()).pages) if (p.status === 'published' && !p.seo?.noindex) out.push({ title: txt(p.title, 'en'), url: `${origin}/p/${p.slug}.md`, about: clip(txt(p.seo?.description, 'en') || txt(p.title, 'en'), 140) });
  }
  if (whatsNewOf(settings).website) out.push({ title: 'What’s new', url: `${origin}/whats-new.md`, about: `Changes to this website, newest first (current version v${CURRENT_VERSION}).` });
  return out;
};
