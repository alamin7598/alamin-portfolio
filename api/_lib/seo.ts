import { renderMarkdown } from '../../shared/markdown.js';
import { pick, type BlogPost, type PostSummary } from '../../shared/blog.js';
import { homeJsonLd, ownerId, pageMarkdown, type AgentData, type MdPage } from './agent.js';
import { addressIn, cleanVerify, seoDescription, seoImage, seoTitle } from '../../shared/seo.js';
import { UPDATED_ISO } from '../../shared/legal.js';

/**
 * Server-rendered blog pages for search engines and link previews.
 * The browser app still takes over after it loads; these pages give crawlers the real title,
 * description, social preview, structured data and article text without running JavaScript.
 */
const AUTHOR = { name: 'Al Amin', jobTitle: 'Hafez, Quran & Tajweed instructor and AI technologist' };
/** og:site_name for every page; the blog's own name is only for the RSS feed and the Blog structured data. */
const SITE_NAME = 'Al Amin';
const BLOG_NAME = 'Al Amin · Blog';

/**
 * Every page exists in English (the plain URL), Bangla (?lang=bn) and Arabic (?lang=ar). The language version has
 * its own canonical URL, hreflang links to the others, <html lang/dir>, and its title and description in that
 * language; the browser app opens in the language of the URL.
 */
export type PageLang = 'en' | 'bn' | 'ar';
export const pageLang = (v: unknown): PageLang => (v === 'bn' || v === 'ar' ? v : 'en');
const LANGS: PageLang[] = ['en', 'bn', 'ar'];
const withLang = (url: string, l: PageLang) => (l === 'en' ? url : `${url}${url.includes('?') ? '&' : '?'}lang=${l}`);
const OG_LOCALE: Record<PageLang, string> = { en: 'en_US', bn: 'bn_BD', ar: 'ar_AR' };
/** A description cut at a word boundary (search results show about 155–160 characters). */
const clipWords = (s: string, n = 158) => {
  const t = s.replace(/\s+/g, ' ').trim();
  if (t.length <= n) return t;
  const cut = t.slice(0, n - 1);
  return `${cut.slice(0, Math.max(cut.lastIndexOf(' '), n * 0.6)).replace(/[\s,.;:–—-]+$/, '')}…`;
};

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

export type Head = { title: string; description: string; url: string; image: string; type: 'website' | 'article'; extra?: string; noindex?: boolean; replaceLd?: boolean; lang?: PageLang };

export const withHead = (html: string, h: Head) => {
  // Drop the home page's own tags that this page replaces
  let out = html
    .replace(/<title>[\s\S]*?<\/title>/i, '')
    .replace(/<meta\s+name="description"[^>]*>/gi, '')
    .replace(/<link\s+rel="canonical"[^>]*>/gi, '')
    .replace(/<meta\s+(property="og:[^"]+"|name="twitter:[^"]+")[^>]*>/gi, '')
    .replace(/<link\s+rel="alternate"\s+hreflang="[^"]*"[^>]*>/gi, '');
  const lang = h.lang || 'en';
  out = out.replace(/<html\b[^>]*>/i, `<html lang="${lang}"${lang === 'ar' ? ' dir="rtl"' : ''}>`);
  // The home page brings its own, complete structured data in place of the shell's short one.
  if (h.replaceLd) out = out.replace(/<script type="application\/ld\+json">[\s\S]*?<\/script>/gi, '');
  const tags = [
    `<title>${esc(h.title)}</title>`,
    `<meta name="description" content="${esc(h.description)}" />`,
    h.noindex ? '<meta name="robots" content="noindex" />' : '<meta name="robots" content="index, follow, max-image-preview:large" />',
    `<link rel="canonical" href="${esc(withLang(h.url, lang))}" />`,
    // Language versions of this page (a noindex page has none)
    ...(h.noindex ? [] : [...LANGS.map(l => `<link rel="alternate" hreflang="${l}" href="${esc(withLang(h.url, l))}" />`), `<link rel="alternate" hreflang="x-default" href="${esc(h.url)}" />`]),
    `<link rel="alternate" type="application/rss+xml" title="${esc(BLOG_NAME)}" href="${esc(new URL('/rss.xml', h.url).href)}" />`,
    `<meta property="og:site_name" content="${esc(SITE_NAME)}" />`,
    `<meta property="og:locale" content="${OG_LOCALE[lang]}" />`,
    ...LANGS.filter(l => l !== lang).map(l => `<meta property="og:locale:alternate" content="${OG_LOCALE[l]}" />`),
    `<meta property="og:type" content="${h.type}" />`,
    `<meta property="og:title" content="${esc(h.title)}" />`,
    `<meta property="og:description" content="${esc(h.description)}" />`,
    `<meta property="og:url" content="${esc(withLang(h.url, lang))}" />`,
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
export const withBody = (html: string, inner: string) => html.replace(/<div id="root"><\/div>/i, frame(inner));

const crumbs = (origin: string, items: { name: string; url: string }[]) => ({
  '@type': 'BreadcrumbList',
  itemListElement: items.map((it, i) => ({ '@type': 'ListItem', position: i + 1, name: it.name, item: it.url })),
});

const DIR = (l: PageLang) => (l === 'ar' ? ' dir="rtl"' : '');
const BLOG_UI: Record<PageLang, { home: string; blog: string; blogTitle: string; blogDesc: string; cat: (c: string) => string; catDesc: (c: string) => string }> = {
  en: { home: 'Home', blog: 'Blog', blogTitle: 'Blog: Quran & Tajweed, Islamic teaching, AI and web | Al Amin',
    blogDesc: 'Practical articles by Al Amin on Quran recitation and Tajweed, Islamic teaching, AI agents, web development and office operations.',
    cat: c => `${c} articles | Al Amin`, catDesc: c => `Articles on ${c} by Al Amin: practical, experience-based guides in English, Bangla and Arabic.` },
  bn: { home: 'হোম', blog: 'ব্লগ', blogTitle: 'ব্লগ: কুরআন ও তাজবীদ, ইসলামি শিক্ষা, এআই ও ওয়েব | আল আমিন',
    blogDesc: 'কুরআন তিলাওয়াত ও তাজবীদ, ইসলামি শিক্ষা, এআই এজেন্ট, ওয়েব ডেভেলপমেন্ট ও অফিস পরিচালনা নিয়ে আল আমিনের ব্যবহারিক লেখা।',
    cat: c => `${c} বিষয়ে লেখা | আল আমিন`, catDesc: c => `${c} বিষয়ে আল আমিনের অভিজ্ঞতাভিত্তিক ব্যবহারিক লেখা — বাংলা, ইংরেজি ও আরবিতে।` },
  ar: { home: 'الرئيسية', blog: 'المدونة', blogTitle: 'المدونة: القرآن والتجويد والتربية الإسلامية والذكاء الاصطناعي | الأمين',
    blogDesc: 'مقالات عملية للأمين في تلاوة القرآن والتجويد، والتربية الإسلامية، ووكلاء الذكاء الاصطناعي، وتطوير المواقع، وإدارة المكاتب.',
    cat: c => `مقالات ${c} | الأمين`, catDesc: c => `مقالات عملية للأمين في ${c}، مبنية على الخبرة، بالعربية والإنجليزية والبنغالية.` },
};

export const articlePage = (html: string, origin: string, post: BlogPost, d: AgentData, lang: PageLang = 'en') => {
  const url = `${origin}/blog/${post.slug}`;
  const has = (l: PageLang) => !!(post.body[l] || '').trim();
  // The page's language when the article has it; otherwise the text falls back like the app does.
  const pl: PageLang = has(lang) ? lang : 'en';
  const title = pick(post.title, pl) || en(post.title);
  const plain = (md: string) => md.replace(/[#*_>`[\]()!-]/g, ' ').replace(/\s+/g, ' ').trim();
  const description = clipWords(pick(post.excerpt, pl) || plain(pick(post.body, pl)));
  const image = abs(origin, post.cover) || `${origin}/og-image.jpg`;
  const langs = LANGS.filter(has);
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
        inLanguage: langs.length > 1 ? langs : langs[0] || 'en',
        articleSection: post.category || undefined,
        keywords: post.tags.join(', ') || undefined,
        author: { '@type': 'Person', '@id': `${origin}/#person`, name: post.author || AUTHOR.name, jobTitle: AUTHOR.jobTitle, url: origin },
        publisher: { '@type': 'Person', '@id': `${origin}/#person`, name: AUTHOR.name, url: origin },
        mainEntityOfPage: { '@type': 'WebPage', '@id': withLang(url, lang) },
        url: withLang(url, lang),
      },
      crumbs(origin, [{ name: BLOG_UI[lang].home, url: withLang(origin, lang) }, { name: BLOG_UI[lang].blog, url: withLang(`${origin}/blog`, lang) }, { name: title, url: withLang(url, lang) }]),
    ],
  };
  const extra = [
    `<link rel="alternate" type="text/markdown" href="${esc(url)}.md" />`,
    `<meta property="article:published_time" content="${esc(post.publishAt)}" />`,
    `<meta property="article:modified_time" content="${esc(post.updatedAt || post.publishAt)}" />`,
    `<meta property="article:author" content="${esc(post.author || AUTHOR.name)}" />`,
    post.category && `<meta property="article:section" content="${esc(post.category)}" />`,
    ...post.tags.map(t => `<meta property="article:tag" content="${esc(t)}" />`),
    `<script type="application/ld+json">${jsonLd(ld)}</script>`,
  ].filter(Boolean).join('\n    ');
  // One h1 (the page's language); each language version is a section with its own h2, the page's language first.
  const order = [pl, ...langs.filter(l => l !== pl)].filter(has);
  const inner = `${navHtmlIn(lang)}<nav aria-label="Breadcrumb"><a href="${esc(withLang('/', lang))}" style="color:#f0abfc">${esc(BLOG_UI[lang].home)}</a> › <a href="${esc(withLang('/blog', lang))}" style="color:#f0abfc">${esc(BLOG_UI[lang].blog)}</a></nav>
<article><h1>${esc(title)}</h1>${order.map(l => `<section lang="${l}"${DIR(l)}><h2>${esc(post.title[l] || title)}</h2>${post.excerpt[l] ? `<p><em>${esc(post.excerpt[l])}</em></p>` : ''}${renderMarkdown(post.body[l])}</section>`).join('<hr />')}</article>${contactHtml(d, lang)}`;
  return withBody(withHead(html, { title: `${title} | ${pl === 'en' ? 'Al Amin' : pl === 'bn' ? 'আল আমিন' : 'الأمين'}`, description, url, image, type: 'article', extra, lang }), inner);
};

export const archivePage = (html: string, origin: string, posts: PostSummary[], category = '', d?: AgentData, lang: PageLang = 'en') => {
  const list = category ? posts.filter(p => p.category === category) : posts;
  const url = `${origin}/blog${category ? `?category=${encodeURIComponent(category)}` : ''}`;
  const ui = BLOG_UI[lang];
  const title = category ? ui.cat(category) : ui.blogTitle;
  const description = clipWords(category ? ui.catDesc(category) : ui.blogDesc);
  const ld = {
    '@context': 'https://schema.org',
    '@graph': [
      { '@type': 'Blog', name: BLOG_NAME, url: `${origin}/blog`, description, inLanguage: lang, author: { '@type': 'Person', '@id': `${origin}/#person`, name: AUTHOR.name, url: origin },
        blogPost: list.slice(0, 30).map(p => ({ '@type': 'BlogPosting', headline: pick(p.title, lang) || en(p.title), url: withLang(`${origin}/blog/${p.slug}`, lang), datePublished: p.publishAt, image: abs(origin, p.cover) || undefined })) },
      crumbs(origin, [{ name: ui.home, url: withLang(origin, lang) }, { name: ui.blog, url: withLang(`${origin}/blog`, lang) }]),
    ],
  };
  const inner = `${navHtmlIn(lang)}<main><h1>${esc(category || ui.blog)}</h1><p>${esc(description)}</p><ul>${list.map(p => `<li><a href="${esc(withLang(`/blog/${p.slug}`, lang))}" style="color:#f0abfc">${esc(pick(p.title, lang) || en(p.title))}</a> — ${esc(pick(p.excerpt, lang) || en(p.excerpt))}</li>`).join('')}</ul></main>${d ? contactHtml(d, lang) : ''}`;
  return withBody(withHead(html, { title, description, url, image: `${origin}/og-image.jpg`, type: 'website', lang,
    extra: `<link rel="alternate" type="text/markdown" href="${esc(origin)}/blog.md" />\n    <script type="application/ld+json">${jsonLd(ld)}</script>` }), inner);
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

/** Titles and descriptions of the detail pages in Bangla and Arabic (English is in SITE_PAGES). */
const SITE_PAGES_I18N: Record<'bn' | 'ar', Record<string, { name: string; title: string; description: string }>> = {
  bn: {
    about: { name: 'পরিচিতি', title: 'আল আমিনের পরিচিতি — হাফেজ, শিক্ষক ও এআই প্রযুক্তিবিদ', description: 'আল আমিন: কুরআনের হাফেজ, কুরআন ও তাজবীদ শিক্ষক এবং ঢাকার এআই-চালিত ওয়েব ডেভেলপার। শিক্ষা, অভিজ্ঞতা, প্রশিক্ষণ ও দক্ষতা।' },
    teaching: { name: 'শিক্ষাদান', title: 'হাফেজের কাছে অনলাইনে কুরআন ও তাজবীদ শিক্ষা | আল আমিন', description: 'শিশু ও বড়দের জন্য লাইভ অনলাইন কুরআন, তাজবীদ ও ইসলামি শিক্ষা — কোর্স, মাসিক প্ল্যান এবং একটি ফ্রি ট্রায়াল ক্লাস।' },
    services: { name: 'সার্ভিস', title: 'সার্ভিস: এআই ওয়েবসাইট, এআই এজেন্ট, অটোমেশন ও আইটি | আল আমিন', description: 'এআই-চালিত ব্যবসায়িক ওয়েবসাইট, কাস্টম GPT ও এআই এজেন্ট, অটোমেশন, আইটি ও অফিস পরিচালনা — এবং যেসব প্ল্যাটফর্মে কাজ করি।' },
    projects: { name: 'প্রজেক্ট', title: 'প্রজেক্ট: লাইভ ওয়েবসাইট ও টুল | আল আমিন', description: 'ট্রাভেল, ইমিগ্রেশন, কনস্যুলার, রিয়েল এস্টেট ও এআই কনটেন্ট ব্যবসার জন্য আল আমিনের তৈরি লাইভ ওয়েবসাইট ও টুল।' },
    contact: { name: 'যোগাযোগ', title: 'আল আমিনের সাথে যোগাযোগ — ইমেইল, ফোন, WhatsApp ও বুকিং', description: 'ঢাকা, বাংলাদেশে আল আমিনের সাথে যোগাযোগের উপায়: ইমেইল, ফোন, WhatsApp, ঠিকানা এবং অনলাইনে অ্যাপয়েন্টমেন্ট বুকিং।' },
    privacy: { name: 'গোপনীয়তা নীতি', title: 'গোপনীয়তা নীতি | আল আমিন', description: 'এই ওয়েবসাইট কী ব্যক্তিগত তথ্য নেয় (বুকিং, বার্তা, রিভিউ, ফ্রি গাইডের অনুরোধ), কেন নেয় এবং আপনার কী কী বিকল্প আছে।' },
    terms: { name: 'শর্তাবলি', title: 'শর্তাবলি | আল আমিন', description: 'এই ওয়েবসাইট ব্যবহার ও আল আমিনের সাথে সেশন বুকিংয়ের শর্ত: অ্যাপয়েন্টমেন্ট, ফি, অনলাইন মিটিং ও কনটেন্ট।' },
    media: { name: 'ভিডিও ও ছবি', title: 'কুরআন তিলাওয়াত, সালাত শিক্ষা ও ক্লাসের ভিডিও | আল আমিন', description: 'আল আমিনের কুরআন তিলাওয়াত, ধাপে ধাপে সালাত শিক্ষা, ক্লাসের রেকর্ডিং ও ছবি।' },
  },
  ar: {
    about: { name: 'نبذة عني', title: 'نبذة عن الأمين — حافظ ومعلّم وتقني ذكاء اصطناعي', description: 'الأمين: حافظ للقرآن الكريم، ومعلّم للقرآن والتجويد، ومطوّر مواقع بالذكاء الاصطناعي في دكا. التعليم والخبرة والتدريب والمهارات.' },
    teaching: { name: 'التعليم', title: 'دروس القرآن والتجويد عبر الإنترنت مع حافظ | الأمين', description: 'دروس مباشرة عبر الإنترنت في القرآن والتجويد والدراسات الإسلامية للأطفال والكبار — دورات وخطط شهرية وحصة تجريبية مجانية.' },
    services: { name: 'الخدمات', title: 'الخدمات: مواقع ووكلاء ذكاء اصطناعي وأتمتة وتقنية | الأمين', description: 'مواقع أعمال مدعومة بالذكاء الاصطناعي، ونماذج GPT مخصّصة ووكلاء ذكاء اصطناعي، وأتمتة، وعمليات تقنية وإدارية — والمنصات التي أعمل بها.' },
    projects: { name: 'المشاريع', title: 'المشاريع: مواقع وأدوات حيّة | الأمين', description: 'مواقع وأدوات حيّة بناها الأمين لأعمال السفر والهجرة والخدمات القنصلية والعقارات ومحتوى الذكاء الاصطناعي.' },
    contact: { name: 'تواصل', title: 'تواصل مع الأمين — البريد والهاتف وواتساب والحجز', description: 'طرق التواصل مع الأمين في دكا، بنغلاديش: البريد الإلكتروني والهاتف وواتساب والعنوان وحجز موعد عبر الإنترنت.' },
    privacy: { name: 'سياسة الخصوصية', title: 'سياسة الخصوصية | الأمين', description: 'ما المعلومات الشخصية التي يجمعها هذا الموقع (الحجوزات والرسائل والتقييمات وطلبات الدليل المجاني)، ولماذا، وما خياراتك.' },
    terms: { name: 'الشروط والأحكام', title: 'الشروط والأحكام | الأمين', description: 'شروط استخدام هذا الموقع وحجز الجلسات مع الأمين: المواعيد والرسوم والاجتماعات عبر الإنترنت والمحتوى.' },
    media: { name: 'فيديوهات وصور', title: 'تلاوات القرآن وتعليم الصلاة وفيديوهات الدروس | الأمين', description: 'تلاوات قرآنية للأمين، وتعليم الصلاة خطوة بخطوة، وتسجيلات الدروس والصور.' },
  },
};
const pageMeta = (key: string, l: PageLang) => (l === 'en' ? SITE_PAGES[key] : SITE_PAGES_I18N[l][key] || SITE_PAGES[key]);

const NAV_KEYS = ['home', 'about', 'teaching', 'services', 'projects', 'media', 'blog', 'contact', 'privacy', 'terms'] as const;
const HOME_BLOG: Record<PageLang, { home: string; blog: string }> = { en: { home: 'Home', blog: 'Blog' }, bn: { home: 'হোম', blog: 'ব্লগ' }, ar: { home: 'الرئيسية', blog: 'المدونة' } };
/** The site menu in the page's language, linking to the same language versions. */
const navHtmlIn = (l: PageLang) => {
  const name = (k: (typeof NAV_KEYS)[number]) => (k === 'home' ? HOME_BLOG[l].home : k === 'blog' ? HOME_BLOG[l].blog : pageMeta(k, l).name);
  const href = (k: (typeof NAV_KEYS)[number]) => withLang(k === 'home' ? '/' : `/${k}`, l);
  return `<nav aria-label="Site"><ul style="display:flex;flex-wrap:wrap;gap:6px 16px;list-style:none;padding:0">${NAV_KEYS.map(k => `<li><a href="${esc(href(k))}" style="color:#f0abfc">${esc(name(k))}</a></li>`).join('')}</ul></nav>`;
};

const CONTACT_UI: Record<PageLang, { h: string; email: string; phone: string; wa: string; address: string; country: string }> = {
  en: { h: 'Contact', email: 'Email', phone: 'Phone', wa: 'WhatsApp', address: 'Address', country: 'Bangladesh' },
  bn: { h: 'যোগাযোগ', email: 'ইমেইল', phone: 'ফোন', wa: 'WhatsApp', address: 'ঠিকানা', country: 'বাংলাদেশ' },
  ar: { h: 'تواصل', email: 'البريد الإلكتروني', phone: 'الهاتف', wa: 'واتساب', address: 'العنوان', country: 'بنغلاديش' },
};
/** Contact details as plain links (mailto:, tel:, WhatsApp) so agents can read them without running JavaScript. */
const contactHtml = (d: AgentData, l: PageLang = 'en') => {
  const s = d.settings;
  const u = CONTACT_UI[l];
  const wa = s.whatsapp.replace(/\D/g, '');
  const tel = s.phone.replace(/[^\d+]/g, '');
  const address = addressIn(s, l);
  const items = [
    s.email && `<li>${u.email}: <a href="mailto:${esc(s.email)}" style="color:#f0abfc">${esc(s.email)}</a></li>`,
    tel && `<li>${u.phone}: <a href="tel:${esc(tel)}" style="color:#f0abfc">${esc(s.phone)}</a></li>`,
    wa && `<li>${u.wa}: <a href="https://wa.me/${wa}" style="color:#f0abfc">${esc(s.phone || wa)}</a></li>`,
    address && `<li>${u.address}: ${esc(address)}, ${u.country}</li>`,
    ...d.sameAs.map(x => `<li><a href="${esc(x)}" rel="me" style="color:#f0abfc">${esc(x.replace(/^https:\/\/(www\.)?/, ''))}</a></li>`),
  ].filter(Boolean).join('');
  return `<footer${l === 'en' ? '' : ` lang="${l}"`}><h2>${u.h}</h2><ul>${items}</ul></footer>`;
};

/** Markdown sections start at ##; shift them so they render as h2/h3 under the page's single h1. */
const bodyHtml = (md: string) => renderMarkdown(md.replace(/^(#{2,4}) /gm, (_, h: string) => `${h.slice(1)} `));

/** Detail pages of the main site (/about, /teaching, /contact, /privacy …): their own head, h1 and readable content. */
export const sitePage = (html: string, origin: string, key: string, d: AgentData, lang: PageLang = 'en') => {
  const m = pageMeta(key, lang);
  const url = `${origin}/${key}`;
  const page = pageMarkdown(origin, key as MdPage, d, [], lang);
  const ld = { '@context': 'https://schema.org', '@graph': [
    { '@type': 'WebPage', name: m.title, url: withLang(url, lang), inLanguage: lang, description: m.description, isPartOf: { '@id': `${origin}/#website` }, about: { '@id': ownerId(origin, d.settings) } },
    crumbs(origin, [{ name: HOME_BLOG[lang].home, url: withLang(origin, lang) }, { name: m.name, url: withLang(url, lang) }]),
  ] };
  return withBody(
    withHead(html, { title: m.title, description: clipWords(m.description), url, image: seoImage(d.settings.seo, origin), type: 'website', lang, extra: `<link rel="alternate" type="text/markdown" href="${esc(url)}.md" />\n    <script type="application/ld+json">${jsonLd(ld)}</script>` }),
    // The whole page in its language (?lang=bn|ar); the contact block, with a tel: link, is on every page but /contact.
    `${navHtmlIn(lang)}<main><h1>${esc(page.title)}</h1>${bodyHtml(page.body)}</main>${key === 'contact' ? '' : contactHtml(d, lang)}`,
  );
};

/** The home page for crawlers and agents: one h1, links to every page, contact details and full structured data. */
export const homePage = (html: string, origin: string, d: AgentData, posts: PostSummary[], lang: PageLang = 'en') => {
  const page = pageMarkdown(origin, 'home', d, posts, lang);
  const seo = d.settings.seo;
  const title = seoTitle(seo, lang);
  const description = clipWords(seoDescription(seo, lang));
  // Search Console / Bing ownership checks read these from the home page only.
  const google = cleanVerify(seo?.google), bing = cleanVerify(seo?.bing);
  const verify = [google && `<meta name="google-site-verification" content="${esc(google)}" />`, bing && `<meta name="msvalidate.01" content="${esc(bing)}" />`].filter(Boolean).join('\n    ');
  return withBody(
    withHead(html, {
      title, description, url: `${origin}/`, image: seoImage(seo, origin), type: 'website', replaceLd: true, lang,
      extra: `<link rel="alternate" type="text/markdown" href="${esc(origin)}/index.md" />\n    <script type="application/ld+json">${jsonLd(homeJsonLd(origin, d))}</script>${verify ? `\n    ${verify}` : ''}`,
    }),
    `${navHtmlIn(lang)}<main><h1>${esc(page.title)}</h1>${bodyHtml(page.body)}</main>${contactHtml(d, lang)}`,
  );
};

export const notFoundPage = (html: string, origin: string) =>
  withBody(withHead(html, { title: 'Article not found | Al Amin · Blog', description: 'This article could not be found.', url: `${origin}/blog`, image: '', type: 'website', noindex: true }),
    '<h1>Article not found</h1><p><a href="/blog" style="color:#f0abfc">See all articles</a></p>');

const xml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');

/** Latest of several ISO dates ('' when none is known). */
const latest = (...ds: (string | undefined)[]) => ds.filter((x): x is string => !!x && !Number.isNaN(Date.parse(x))).sort().pop() || '';

/**
 * Each address with the date its own content last changed: a post its own date, the blog list its newest post,
 * the pages built from the dashboard content the last time it was saved (contentAt), the legal pages the date
 * their text was revised. An unknown date is left out rather than guessed.
 */
export type SitemapUrl = { loc: string; lastmod: string; pri: string; img?: string; title?: string };
/** `more`: other pages with their own dates (published landing pages, api/_lib/landingRoute.ts). */
export const sitemap = (origin: string, posts: PostSummary[], contentAt?: string, hidden: string[] = [], more: SitemapUrl[] = []) => {
  const newestPost = latest(...posts.map(p => p.updatedAt || p.publishAt));
  const content = latest(contentAt);
  const urls: SitemapUrl[] = [
    { loc: `${origin}/`, lastmod: latest(content, newestPost), pri: '1.0' },
    // Pages of modules switched off in Settings (blog, teaching, media) are left out.
    ...(hidden.includes('blog') ? [] : [{ loc: `${origin}/blog`, lastmod: newestPost, pri: '0.9' }]),
    ...Object.keys(SITE_PAGES).filter(k => !hidden.includes(k)).map(k => ({
      loc: `${origin}/${k}`,
      lastmod: k === 'privacy' || k === 'terms' ? latest(UPDATED_ISO, content) : content,
      pri: k === 'teaching' || k === 'services' ? '0.9' : k === 'privacy' || k === 'terms' ? '0.3' : '0.8',
    })),
    ...posts.map(p => ({ loc: `${origin}/blog/${p.slug}`, lastmod: latest(p.updatedAt, p.publishAt), pri: p.featured ? '0.8' : '0.7', img: abs(origin, p.cover), title: en(p.title) })),
    ...more.map(u => ({ ...u, lastmod: latest(u.lastmod) })),
  ];
  // Each page in its three language versions, every entry listing the others (hreflang in the sitemap)
  const alts = (loc: string) => [...LANGS.map(l => `<xhtml:link rel="alternate" hreflang="${l}" href="${xml(withLang(loc, l))}"/>`), `<xhtml:link rel="alternate" hreflang="x-default" href="${xml(loc)}"/>`].join('');
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1" xmlns:xhtml="http://www.w3.org/1999/xhtml">
${urls.flatMap(u => LANGS.map(l => `  <url><loc>${xml(withLang(u.loc, l))}</loc>${u.lastmod ? `<lastmod>${xml(u.lastmod)}</lastmod>` : ''}<priority>${u.pri}</priority>${alts(u.loc)}${l === 'en' && u.img ? `<image:image><image:loc>${xml(u.img)}</image:loc><image:title>${xml(u.title || '')}</image:title></image:image>` : ''}</url>`)).join('\n')}
</urlset>`;
};

export const rss = (origin: string, posts: PostSummary[]) => `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
<channel>
  <title>${xml(BLOG_NAME)}</title>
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
