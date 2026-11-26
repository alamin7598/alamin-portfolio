import { renderMarkdown } from '../../shared/markdown.js';
import { pick, type BlogPost, type PostSummary } from '../../shared/blog.js';
import { homeJsonLd, pageMarkdown, type AgentData, type MdPage } from './agent.js';
import { cleanVerify, seoDescription, seoImage, seoTitle } from '../../shared/seo.js';

/**
 * Server-rendered blog pages for search engines and link previews.
 * The browser app still takes over after it loads; these pages give crawlers the real title,
 * description, social preview, structured data and article text without running JavaScript.
 */
const AUTHOR = { name: 'Al Amin', jobTitle: 'Hafez, Quran & Tajweed instructor and AI technologist' };
const SITE_NAME = 'Al Amin · Blog';

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const jsonLd = (o: unknown) => JSON.stringify(o).replace(/</g, '\\u003c');
const abs = (origin: string, u: string) => (!u ? '' : /^https?:\/\//i.test(u) ? u : origin + (u.startsWith('/') ? u : '/' + u));
const en = (b: { en: string; bn: string }) => pick(b, 'en');

/**
 * The built index.html, loaded once per instance: from disk on our own Node server (STATIC_DIR is set by
 * server/index.mjs), otherwise fetched from this same deployment.
 */
let shell: Promise<string> | null = null;
export const loadShell = (origin: string) => {
  const dir = process.env.STATIC_DIR;
  shell ??= (dir
    ? import('node:fs/promises').then(fs => fs.readFile(`${dir}/index.html`, 'utf8'))
    : fetch(`${origin}/index.html`, { headers: { 'x-blog-shell': '1' } }).then(r => {
      if (!r.ok) throw new Error(`index.html ${r.status}`);
      return r.text();
    })).catch(e => { shell = null; throw e; });
  return shell;
};

type Head = { title: string; description: string; url: string; image: string; type: 'website' | 'article'; extra?: string; noindex?: boolean; replaceLd?: boolean };

const withHead = (html: string, h: Head) => {
  // Drop the home page's own tags that this page replaces
  let out = html
    .replace(/<title>[\s\S]*?<\/title>/i, '')
    .replace(/<meta\s+name="description"[^>]*>/gi, '')
    .replace(/<link\s+rel="canonical"[^>]*>/gi, '')
    .replace(/<meta\s+(property="og:[^"]+"|name="twitter:[^"]+")[^>]*>/gi, '');
  // The home page brings its own, complete structured data in place of the shell's short one.
  if (h.replaceLd) out = out.replace(/<script type="application\/ld\+json">[\s\S]*?<\/script>/gi, '');
  const tags = [
    `<title>${esc(h.title)}</title>`,
    `<meta name="description" content="${esc(h.description)}" />`,
    h.noindex ? '<meta name="robots" content="noindex" />' : '<meta name="robots" content="index, follow, max-image-preview:large" />',
    `<link rel="canonical" href="${esc(h.url)}" />`,
    `<link rel="alternate" type="application/rss+xml" title="${esc(SITE_NAME)}" href="${esc(new URL('/rss.xml', h.url).href)}" />`,
    `<meta property="og:site_name" content="${esc(SITE_NAME)}" />`,
    `<meta property="og:type" content="${h.type}" />`,
    `<meta property="og:title" content="${esc(h.title)}" />`,
    `<meta property="og:description" content="${esc(h.description)}" />`,
    `<meta property="og:url" content="${esc(h.url)}" />`,
    h.image && `<meta property="og:image" content="${esc(h.image)}" />`,
    h.image && '<meta property="og:image:width" content="1200" /><meta property="og:image:height" content="630" />',
    '<meta name="twitter:card" content="summary_large_image" />',
    `<meta name="twitter:title" content="${esc(h.title)}" />`,
    `<meta name="twitter:description" content="${esc(h.description)}" />`,
    h.image && `<meta name="twitter:image" content="${esc(h.image)}" />`,
    h.extra || '',
  ].filter(Boolean).join('\n    ');
  return out.replace(/<\/head>/i, `    ${tags}\n  </head>`);
};

// Readable without the app's CSS; replaced by the app as soon as it starts.
const frame = (inner: string) =>
  `<div id="root"><div style="max-width:760px;margin:0 auto;padding:48px 20px;font-family:system-ui,sans-serif;line-height:1.7;color:#e2e8f0;background:#07011a">${inner}</div></div>`;
const withBody = (html: string, inner: string) => html.replace(/<div id="root"><\/div>/i, frame(inner));

const crumbs = (origin: string, items: { name: string; url: string }[]) => ({
  '@type': 'BreadcrumbList',
  itemListElement: items.map((it, i) => ({ '@type': 'ListItem', position: i + 1, name: it.name, item: it.url })),
});

export const articlePage = (html: string, origin: string, post: BlogPost) => {
  const url = `${origin}/blog/${post.slug}`;
  const title = en(post.title);
  const description = (en(post.excerpt) || en(post.body).replace(/[#*_>`[\]()!-]/g, ' ').replace(/\s+/g, ' ').trim()).slice(0, 160);
  const image = abs(origin, post.cover) || `${origin}/og-image.jpg`;
  const ld = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'BlogPosting',
        headline: title.slice(0, 110),
        description,
        image: [image],
        datePublished: post.publishAt,
        dateModified: post.updatedAt || post.publishAt,
        inLanguage: post.body.en.trim() && post.body.bn.trim() ? ['en', 'bn'] : post.body.en.trim() ? 'en' : 'bn',
        articleSection: post.category || undefined,
        keywords: post.tags.join(', ') || undefined,
        author: { '@type': 'Person', name: post.author || AUTHOR.name, jobTitle: AUTHOR.jobTitle, url: origin },
        publisher: { '@type': 'Person', name: AUTHOR.name, url: origin },
        mainEntityOfPage: { '@type': 'WebPage', '@id': url },
        url,
      },
      crumbs(origin, [{ name: 'Home', url: origin }, { name: 'Blog', url: `${origin}/blog` }, { name: title, url }]),
    ],
  };
  const extra = [
    `<meta property="article:published_time" content="${esc(post.publishAt)}" />`,
    `<meta property="article:modified_time" content="${esc(post.updatedAt || post.publishAt)}" />`,
    `<meta property="article:author" content="${esc(post.author || AUTHOR.name)}" />`,
    post.category && `<meta property="article:section" content="${esc(post.category)}" />`,
    ...post.tags.map(t => `<meta property="article:tag" content="${esc(t)}" />`),
    `<script type="application/ld+json">${jsonLd(ld)}</script>`,
  ].filter(Boolean).join('\n    ');
  const langs = (['en', 'bn'] as const).filter(l => post.body[l].trim());
  const inner = `<nav><a href="/" style="color:#f0abfc">Home</a> › <a href="/blog" style="color:#f0abfc">Blog</a></nav>
<article>${langs.map(l => `<section lang="${l}"><h1>${esc(post.title[l] || title)}</h1>${post.excerpt[l] ? `<p><em>${esc(post.excerpt[l])}</em></p>` : ''}${renderMarkdown(post.body[l])}</section>`).join('<hr />')}</article>`;
  return withBody(withHead(html, { title: `${title} | Al Amin`, description, url, image, type: 'article', extra }), inner);
};

export const archivePage = (html: string, origin: string, posts: PostSummary[], category = '') => {
  const list = category ? posts.filter(p => p.category === category) : posts;
  const url = `${origin}/blog${category ? `?category=${encodeURIComponent(category)}` : ''}`;
  const title = category ? `${category} articles | Al Amin · Blog` : 'Blog: Quran & Tajweed, Islamic teaching, AI, web and operations | Al Amin';
  const description = category
    ? `Articles on ${category} by Al Amin: practical, experience-based guides in English and Bangla.`
    : 'Practical articles by Al Amin on Quran recitation and Tajweed, Islamic moral teaching, AI agents and Custom GPTs, web development, digital marketing and office operations, in English and Bangla.';
  const ld = {
    '@context': 'https://schema.org',
    '@graph': [
      { '@type': 'Blog', name: SITE_NAME, url: `${origin}/blog`, description, author: { '@type': 'Person', name: AUTHOR.name, url: origin },
        blogPost: list.slice(0, 30).map(p => ({ '@type': 'BlogPosting', headline: en(p.title), url: `${origin}/blog/${p.slug}`, datePublished: p.publishAt, image: abs(origin, p.cover) || undefined })) },
      crumbs(origin, [{ name: 'Home', url: origin }, { name: 'Blog', url: `${origin}/blog` }]),
    ],
  };
  const inner = `<h1>${esc(category || 'Blog')}</h1><p>${esc(description)}</p><ul>${list.map(p => `<li><a href="/blog/${esc(p.slug)}" style="color:#f0abfc">${esc(en(p.title))}</a> — ${esc(en(p.excerpt))}</li>`).join('')}</ul>`;
  return withBody(withHead(html, { title, description, url, image: `${origin}/og-image.jpg`, type: 'website', extra: `<script type="application/ld+json">${jsonLd(ld)}</script>` }), inner);
};

/** Detail pages of the main site (/about, /teaching …): their own title, description and breadcrumb. */
export const SITE_PAGES: Record<string, { name: string; title: string; description: string }> = {
  about: { name: 'About', title: 'About Al Amin — Hafez, educator and AI technologist', description: 'Al Amin: Hafez of the Quran, Quran & Tajweed instructor and AI-driven web developer in Dhaka. Education, experience, training, skills and tools.' },
  teaching: { name: 'Teaching', title: 'Online Quran & Tajweed classes with a Hafez | Al Amin', description: 'Live online Quran, Tajweed and Islamic studies classes for children and adults — courses, monthly plans and a free trial class.' },
  services: { name: 'Services', title: 'Services: AI websites, AI agents, automation and IT operations | Al Amin', description: 'AI-driven business websites, Custom GPTs and AI agents, automation, IT and admin operations — and the platforms Al Amin works with.' },
  projects: { name: 'Projects', title: 'Projects: live websites and tools | Al Amin', description: 'Live websites and tools built by Al Amin for travel, immigration, consular, real estate and AI content businesses.' },
  contact: { name: 'Contact', title: 'Contact Al Amin — email, phone, WhatsApp and booking', description: 'How to reach Al Amin in Dhaka, Bangladesh: email, phone, WhatsApp, address and online appointment booking.' },
  privacy: { name: 'Privacy policy', title: 'Privacy policy | Al Amin', description: 'What personal information this website collects (bookings, messages, reviews, free-guide requests), why, and your choices.' },
  terms: { name: 'Terms & conditions', title: 'Terms & conditions | Al Amin', description: 'Terms for using this website and booking sessions with Al Amin: appointments, fees, online meetings and content.' },
  media: { name: 'Videos & photos', title: 'Quran recitations, Salah teaching and class videos | Al Amin', description: 'Quran recitations, step-by-step Salah teaching, class recordings and photos from Al Amin.' },
};

const NAV: [string, string][] = [
  ['Home', '/'], ['About', '/about'], ['Teaching', '/teaching'], ['Services', '/services'], ['Projects', '/projects'],
  ['Videos & photos', '/media'], ['Blog', '/blog'], ['Contact', '/contact'], ['Privacy policy', '/privacy'], ['Terms & conditions', '/terms'],
];
const navHtml = `<nav aria-label="Site"><ul style="display:flex;flex-wrap:wrap;gap:6px 16px;list-style:none;padding:0">${NAV.map(([t, u]) => `<li><a href="${u}" style="color:#f0abfc">${esc(t)}</a></li>`).join('')}</ul></nav>`;

/** Contact details as plain links (mailto:, tel:, WhatsApp) so agents can read them without running JavaScript. */
const contactHtml = (d: AgentData) => {
  const s = d.settings;
  const wa = s.whatsapp.replace(/\D/g, '');
  const tel = s.phone.replace(/[^\d+]/g, '');
  const items = [
    s.email && `<li>Email: <a href="mailto:${esc(s.email)}" style="color:#f0abfc">${esc(s.email)}</a></li>`,
    tel && `<li>Phone: <a href="tel:${esc(tel)}" style="color:#f0abfc">${esc(s.phone)}</a></li>`,
    wa && `<li>WhatsApp: <a href="https://wa.me/${wa}" style="color:#f0abfc">${esc(s.phone || wa)}</a></li>`,
    s.address && `<li>Address: ${esc(s.address)}, Bangladesh</li>`,
    ...d.sameAs.map(u => `<li><a href="${esc(u)}" rel="me" style="color:#f0abfc">${esc(u.replace(/^https:\/\/(www\.)?/, ''))}</a></li>`),
  ].filter(Boolean).join('');
  return `<footer><h2>Contact</h2><ul>${items}</ul></footer>`;
};

/** Markdown sections start at ##; shift them so they render as h2/h3 under the page's single h1. */
const bodyHtml = (md: string) => renderMarkdown(md.replace(/^(#{2,4}) /gm, (_, h: string) => `${h.slice(1)} `));

/** Detail pages of the main site (/about, /teaching, /contact, /privacy …): their own head, h1 and readable content. */
export const sitePage = (html: string, origin: string, key: string, d: AgentData) => {
  const m = SITE_PAGES[key];
  const url = `${origin}/${key}`;
  const page = pageMarkdown(origin, key as MdPage, d);
  const ld = { '@context': 'https://schema.org', '@graph': [
    { '@type': 'WebPage', name: m.title, url, description: m.description, isPartOf: { '@id': `${origin}/#website` }, about: { '@id': `${origin}/#person` } },
    crumbs(origin, [{ name: 'Home', url: origin }, { name: m.name, url }]),
  ] };
  return withBody(
    withHead(html, { title: m.title, description: m.description, url, image: seoImage(d.settings.seo, origin), type: 'website', extra: `<link rel="alternate" type="text/markdown" href="${esc(url)}.md" />\n    <script type="application/ld+json">${jsonLd(ld)}</script>` }),
    `${navHtml}<main><h1>${esc(page.title)}</h1>${bodyHtml(page.body)}</main>${key === 'contact' ? '' : contactHtml(d)}`,
  );
};

/** The home page for crawlers and agents: one h1, links to every page, contact details and full structured data. */
export const homePage = (html: string, origin: string, d: AgentData, posts: PostSummary[]) => {
  const page = pageMarkdown(origin, 'home', d, posts);
  const seo = d.settings.seo;
  const title = seoTitle(seo);
  const description = seoDescription(seo);
  // Search Console / Bing ownership checks read these from the home page only.
  const google = cleanVerify(seo?.google), bing = cleanVerify(seo?.bing);
  const verify = [google && `<meta name="google-site-verification" content="${esc(google)}" />`, bing && `<meta name="msvalidate.01" content="${esc(bing)}" />`].filter(Boolean).join('\n    ');
  return withBody(
    withHead(html, {
      title, description, url: `${origin}/`, image: seoImage(seo, origin), type: 'website', replaceLd: true,
      extra: `<link rel="alternate" type="text/markdown" href="${esc(origin)}/index.md" />\n    <script type="application/ld+json">${jsonLd(homeJsonLd(origin, d))}</script>${verify ? `\n    ${verify}` : ''}`,
    }),
    `${navHtml}<main><h1>${esc(page.title)}</h1>${bodyHtml(page.body)}</main>${contactHtml(d)}`,
  );
};

export const notFoundPage = (html: string, origin: string) =>
  withBody(withHead(html, { title: 'Article not found | Al Amin · Blog', description: 'This article could not be found.', url: `${origin}/blog`, image: '', type: 'website', noindex: true }),
    '<h1>Article not found</h1><p><a href="/blog" style="color:#f0abfc">See all articles</a></p>');

const xml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');

export const sitemap = (origin: string, posts: PostSummary[]) => {
  const newest = posts[0]?.updatedAt || new Date().toISOString();
  const urls: { loc: string; lastmod: string; pri: string; img?: string; title?: string }[] = [
    { loc: `${origin}/`, lastmod: newest, pri: '1.0' },
    { loc: `${origin}/blog`, lastmod: newest, pri: '0.9' },
    ...Object.keys(SITE_PAGES).map(k => ({ loc: `${origin}/${k}`, lastmod: newest, pri: k === 'teaching' || k === 'services' ? '0.9' : k === 'privacy' || k === 'terms' ? '0.3' : '0.8' })),
    ...posts.map(p => ({ loc: `${origin}/blog/${p.slug}`, lastmod: p.updatedAt || p.publishAt, pri: p.featured ? '0.8' : '0.7', img: abs(origin, p.cover), title: en(p.title) })),
  ];
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">
${urls.map(u => `  <url><loc>${xml(u.loc)}</loc><lastmod>${xml(u.lastmod)}</lastmod><priority>${u.pri}</priority>${u.img ? `<image:image><image:loc>${xml(u.img)}</image:loc><image:title>${xml(u.title || '')}</image:title></image:image>` : ''}</url>`).join('\n')}
</urlset>`;
};

export const rss = (origin: string, posts: PostSummary[]) => `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
<channel>
  <title>${xml(SITE_NAME)}</title>
  <link>${xml(`${origin}/blog`)}</link>
  <description>Articles on Quran and Tajweed, Islamic teaching, AI, web development and operations.</description>
  <language>en</language>
  <atom:link href="${xml(`${origin}/rss.xml`)}" rel="self" type="application/rss+xml" />
${posts.slice(0, 30).map(p => `  <item>
    <title>${xml(en(p.title))}</title>
    <link>${xml(`${origin}/blog/${p.slug}`)}</link>
    <guid isPermaLink="true">${xml(`${origin}/blog/${p.slug}`)}</guid>
    <pubDate>${new Date(p.publishAt).toUTCString()}</pubDate>
    ${p.category ? `<category>${xml(p.category)}</category>` : ''}
    <description>${xml(en(p.excerpt))}</description>
  </item>`).join('\n')}
</channel>
</rss>`;
