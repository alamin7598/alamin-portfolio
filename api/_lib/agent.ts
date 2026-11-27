/**
 * Everything the site tells machines (search engines, AI agents, MCP clients) about itself, built from the
 * same data the pages show: dashboard settings and content when storage works, built-in defaults otherwise.
 *  - JSON-LD for the home page (Person, ProfessionalService, services, courses, FAQ …)
 *  - Markdown versions of the pages (Accept: text/markdown or /<page>.md)
 *  - /llms.txt
 *  - the read-only tools behind /mcp and the in-browser WebMCP tools (shared/agentTools.ts)
 */
import { isConfigured } from './store.js';
import { loadSettings, loadSiteDoc, takenForOwnerRange } from './booking.js';
import { loadPublicIndex, loadPublicPost } from './blog.js';
import { ownerDateOf, slotsForDate } from './schedule.js';
import { isLive, pick, type BlogPost, type PostSummary } from '../../shared/blog.js';
import { applySeeds } from '../../shared/projectSeeds.js';
import { TERMS, UPDATED, isGaId, privacySections, type Section } from '../../shared/legal.js';
import { AGENT_TOOLS } from '../../shared/agentTools.js';
import { mergeContent, withServiceExtras, type SiteContent } from '../../src/data/content.js';
import { defaultSiteData, defaultSettings, type Project, type SiteSettings } from '../../src/data/siteData.js';
import { hasOwnDescription, seoDescription, seoImage, seoTitle } from '../../shared/seo.js';

const NAME = 'Al Amin';
const TAGLINE = 'Hafez, Quran & Tajweed instructor and AI technologist';
const SUMMARY_DEFAULT = 'Hafez of the Quran, Quran & Tajweed instructor and AI-driven web developer in Dhaka, Bangladesh. Online Quran classes, AI-driven websites, AI agents and automation, and IT & admin operations. Works in English, Bangla and Arabic.';
/** The short summary agents and structured data read: the owner's own description (Site settings & SEO), else the built-in one. */
const summaryOf = (s: SiteSettings) => (hasOwnDescription(s.seo) ? seoDescription(s.seo) : SUMMARY_DEFAULT);

/* ---------------- data ---------------- */

export type AgentData = { settings: SiteSettings; content: SiteContent; projects: Project[]; sameAs: string[] };

/** A read that fails (storage down, not connected) must never break a public page: fall back to defaults. */
const safe = async <T>(label: string, fn: () => Promise<T>, fallback: T): Promise<T> => {
  try { return await fn(); } catch (e: any) { console.error(`agent: ${label} unavailable:`, e?.message || e); return fallback; }
};

const https = (u: unknown) => (typeof u === 'string' && /^https:\/\/[^\s"<>]+$/i.test(u.trim()) ? u.trim() : '');

export const loadAgentData = async (): Promise<AgentData> => {
  const doc = isConfigured() ? await safe('site content', () => loadSiteDoc(), null) : null;
  const saved = doc ? applySeeds({ ...doc.data }) : null;
  const settings: SiteSettings = { ...defaultSettings, ...(saved?.settings || {}) };
  const content = mergeContent(saved?.content);
  const projects = (Array.isArray(saved?.projects) ? (saved!.projects as Project[]) : defaultSiteData.projects).filter(p => p.visible);
  // Profiles that confirm this is the same person: the social links set in the dashboard and the tutor profile.
  const sameAs = [...new Set([
    settings.linkedin, settings.facebook, settings.youtube, settings.github, settings.instagram, settings.twitter,
    content.teaching.settings.profileUrl,
  ].map(https).filter(Boolean))];
  return { settings, content, projects, sameAs };
};

export const loadLivePosts = async (): Promise<PostSummary[]> =>
  isConfigured() ? (await safe('blog', () => loadPublicIndex(), [] as PostSummary[])).filter(p => isLive(p)) : [];

const waLink = (s: SiteSettings) => (s.whatsapp.replace(/\D/g, '') ? `https://wa.me/${s.whatsapp.replace(/\D/g, '')}` : '');
const telOf = (s: SiteSettings) => s.phone.replace(/[^\d+]/g, '');
const en = (b: { en: string; bn: string } | undefined) => (b ? pick(b, 'en') : '');

/* ---------------- JSON-LD ---------------- */

export const homeJsonLd = (origin: string, d: AgentData) => {
  const s = d.settings;
  const id = (k: string) => `${origin}/#${k}`;
  const address = { '@type': 'PostalAddress', streetAddress: s.address || undefined, addressLocality: 'Dhaka', addressCountry: 'BD' };
  const sameAs = d.sameAs.length ? d.sameAs : undefined;
  const services = d.content.services.map(withServiceExtras);
  const courses = d.content.teaching.courses.filter(c => c.visible);
  const faqs = d.content.faqs.filter(f => en(f.q) && en(f.a));
  const graph: Record<string, unknown>[] = [
    {
      '@type': 'Person', '@id': id('person'), name: NAME, alternateName: 'আল আমিন', url: `${origin}/`, image: `${origin}/profile.jpg`,
      jobTitle: 'Hafez, Quran & Tajweed Instructor and AI Technologist', description: summaryOf(s),
      email: s.email ? `mailto:${s.email}` : undefined, telephone: telOf(s) || undefined, address,
      knowsAbout: ['Quran recitation', 'Tajweed', 'Islamic education', 'AI agents', 'Custom GPTs', 'Web development', 'Digital marketing', 'IT operations'],
      knowsLanguage: ['bn', 'en', 'ar'], worksFor: { '@id': id('business') }, sameAs,
    },
    {
      '@type': 'ProfessionalService', '@id': id('business'), name: `${NAME} — Quran teaching, AI web & IT services`, url: `${origin}/`,
      image: seoImage(s.seo, origin), logo: `${origin}/icon-512.png`, description: summaryOf(s),
      email: s.email || undefined, telephone: telOf(s) || undefined, address,
      areaServed: [{ '@type': 'Country', name: 'Bangladesh' }, { '@type': 'Place', name: 'Worldwide (online)' }],
      founder: { '@id': id('person') }, knowsLanguage: ['bn', 'en', 'ar'], sameAs,
      contactPoint: [{
        '@type': 'ContactPoint', contactType: 'customer service', email: s.email || undefined, telephone: telOf(s) || undefined,
        url: `${origin}/contact`, availableLanguage: ['English', 'Bengali', 'Arabic'],
      }],
      hasOfferCatalog: {
        '@type': 'OfferCatalog', name: 'Services',
        itemListElement: services.map(sv => ({
          '@type': 'Offer',
          itemOffered: { '@type': 'Service', '@id': id(`service-${sv.id}`), name: en(sv.title), description: en(sv.desc), url: abs(origin, sv.link || '/services'), provider: { '@id': id('business') } },
        })),
      },
    },
    { '@type': 'WebSite', '@id': id('website'), name: NAME, url: `${origin}/`, inLanguage: ['en', 'bn', 'ar'], publisher: { '@id': id('person') } },
    {
      '@type': 'WebPage', '@id': `${origin}/#webpage`, url: `${origin}/`, name: seoTitle(s.seo), description: seoDescription(s.seo),
      isPartOf: { '@id': id('website') }, about: { '@id': id('business') }, mainEntity: { '@id': id('person') },
      primaryImageOfPage: seoImage(s.seo, origin), inLanguage: 'en',
    },
    ...courses.map(c => ({
      '@type': 'Course', '@id': id(`course-${c.id}`), name: c.name, description: `${en(c.level)} level: ${c.points.en.join('; ')}`,
      provider: { '@id': id('business') }, inLanguage: ['bn', 'en', 'ar'], url: `${origin}/teaching`,
      hasCourseInstance: { '@type': 'CourseInstance', courseMode: 'online' },
    })),
  ];
  if (faqs.length) graph.push({
    '@type': 'FAQPage', '@id': id('faq'), url: `${origin}/`,
    mainEntity: faqs.map(f => ({ '@type': 'Question', name: en(f.q), acceptedAnswer: { '@type': 'Answer', text: en(f.a) } })),
  });
  return { '@context': 'https://schema.org', '@graph': graph };
};

/* ---------------- Markdown ---------------- */

export const MD_PAGES = ['home', 'about', 'teaching', 'services', 'projects', 'media', 'contact', 'privacy', 'terms'] as const;
export type MdPage = (typeof MD_PAGES)[number];

const abs = (origin: string, u: string) => (/^https?:\/\//i.test(u) ? u : `${origin}${u.startsWith('/') ? u : '/' + u}`);
const PAGE_LINKS: [string, string, string][] = [
  ['Home', '/', 'overview, services and contact'],
  ['About', '/about', 'profile, experience, training and skills'],
  ['Teaching', '/teaching', 'online Quran & Tajweed courses and plans'],
  ['Services', '/services', 'web, AI automation and IT services'],
  ['Projects', '/projects', 'live websites and tools'],
  ['Videos & photos', '/media', 'recitations, Salah teaching and classes'],
  ['Blog', '/blog', 'articles in English and Bangla'],
  ['Contact', '/contact', 'email, phone, WhatsApp and booking'],
  ['Privacy policy', '/privacy', 'what personal data is collected and why'],
  ['Terms & conditions', '/terms', 'terms for using the site and booking sessions'],
];
const mdPath = (path: string) => (path === '/' ? '/index.md' : `${path}.md`);

const contactLines = (origin: string, s: SiteSettings, sameAs: string[]) => [
  s.email && `- Email: [${s.email}](mailto:${s.email})`,
  s.phone && `- Phone: [${s.phone}](tel:${s.phone.replace(/[^\d+]/g, '')})`,
  waLink(s) && `- WhatsApp: [${s.phone || s.whatsapp}](${waLink(s)})`,
  s.address && `- Address: ${s.address}, Bangladesh`,
  `- Book an appointment: [${origin}/#appointment](${origin}/#appointment)`,
  ...sameAs.map(u => `- Profile: [${u.replace(/^https:\/\/(www\.)?/, '')}](${u})`),
].filter(Boolean) as string[];

const servicesMd = (origin: string, d: AgentData) => d.content.services.map(withServiceExtras).map(sv =>
  `### ${en(sv.title)}\n\n${en(sv.desc)}\n\n${sv.points.en.map(p => `- ${p}`).join('\n')}\n\nMore: [${abs(origin, sv.link || '/services')}](${abs(origin, sv.link || '/services')})`).join('\n\n');

const coursesMd = (d: AgentData) => {
  const t = d.content.teaching;
  const courses = t.courses.filter(c => c.visible).map(c => `### ${c.name} (${en(c.level)})\n\n${c.points.en.map(p => `- ${p}`).join('\n')}`);
  const plans = t.plans.filter(p => p.visible).map(p => `- **${p.name}**: ${t.settings.currency}${p.price} per month, ${p.days} days a week, ${p.lessons} lessons`);
  return [
    `Enrolment: ${t.settings.open ? 'open' : 'paused (you can still request a slot)'}. A free trial class can be booked on the website.`,
    en(t.settings.courseNote) && `\n${en(t.settings.courseNote)}`,
    courses.length ? `\n## Courses\n\n${courses.join('\n\n')}` : '',
    plans.length ? `\n## Monthly plans\n\n${plans.join('\n')}${en(t.settings.planSubNote) ? `\n\n${en(t.settings.planSubNote)}` : ''}${en(t.settings.planNote) ? `\n\n${en(t.settings.planNote)}` : ''}` : '',
    t.settings.profileUrl ? `\nTutor profile: [${t.settings.profileUrl}](${t.settings.profileUrl})` : '',
  ].filter(Boolean).join('\n');
};

const legalMd = (sections: Section[]) => sections.map(sec => `## ${sec.h[0]}\n\n${sec.p[0].join('\n\n')}`).join('\n\n');

/** Title (h1 text) and Markdown body (sections start at ##) of a page. */
export const pageMarkdown = (origin: string, page: MdPage, d: AgentData, posts: PostSummary[] = []): { title: string; body: string } => {
  const s = d.settings;
  switch (page) {
    case 'home': return {
      title: `${NAME} — ${TAGLINE}`,
      body: [
        summaryOf(s),
        `## Services\n\n${d.content.services.map(withServiceExtras).map(sv => `- [${en(sv.title)}](${abs(origin, sv.link || '/services')}): ${en(sv.desc)}`).join('\n')}`,
        `## Online Quran classes\n\nLive one-to-one and small-group Quran, Tajweed and Islamic studies classes for children and adults, with a free trial class. Details: [${origin}/teaching](${origin}/teaching)`,
        posts.length ? `## Latest articles\n\n${posts.slice(0, 6).map(p => `- [${en(p.title)}](${origin}/blog/${p.slug})`).join('\n')}` : '',
        `## Contact\n\n${contactLines(origin, s, d.sameAs).join('\n')}`,
        `## Pages\n\n${PAGE_LINKS.map(([t, p, why]) => `- [${t}](${origin}${p === '/' ? '/' : p}): ${why}`).join('\n')}`,
        d.content.faqs.length ? `## Frequently asked questions\n\n${d.content.faqs.map(f => `### ${en(f.q)}\n\n${en(f.a)}`).join('\n\n')}` : '',
      ].filter(Boolean).join('\n\n'),
    };
    case 'about': return {
      title: `About ${NAME}`,
      body: [
        summaryOf(s),
        `## Roles\n\n${d.content.heroRoles.en.map(r => `- ${r}`).join('\n')}`,
        d.content.journey.skills.length ? `## Skills\n\n${d.content.journey.skills.map(k => `- ${en(k.name)}${en(k.stack) ? ` (${en(k.stack)})` : ''}`).join('\n')}` : '',
        `## Languages\n\nBangla (native), English and Arabic.`,
        `## Location\n\nUttara, Dhaka, Bangladesh (UTC+6). Works with clients and students online worldwide.`,
        `## Contact\n\n${contactLines(origin, s, d.sameAs).join('\n')}`,
      ].filter(Boolean).join('\n\n'),
    };
    case 'teaching': return { title: 'Online Quran & Tajweed classes', body: coursesMd(d) };
    case 'services': return {
      title: 'Services',
      body: `${servicesMd(origin, d)}\n\n## Book a consultation\n\nPick a time on the website: [${origin}/#appointment](${origin}/#appointment)`,
    };
    case 'projects': return {
      title: 'Projects',
      body: d.projects.map(p => [
        `## ${en(p.title)}`, en(p.tagline) && `*${en(p.tagline)}*`, en(p.desc),
        p.highlights.en.length ? p.highlights.en.map(h => `- ${h}`).join('\n') : '',
        p.tech.length ? `Technology: ${p.tech.join(', ')}` : '',
        https(p.live) ? `Live site: [${p.live}](${p.live})` : '',
      ].filter(Boolean).join('\n\n')).join('\n\n') || 'Projects are listed on the website.',
    };
    case 'media': {
      const m = d.content.media;
      return {
        title: 'Quran recitations, Salah teaching and class videos',
        body: [en(m.text), ...m.categories.map(c => {
          const items = m.items.filter(i => i.category === c.id);
          return items.length ? `## ${en(c.name)}\n\n${items.map(i => `- ${https(i.url) ? `[${en(i.title)}](${i.url})` : en(i.title)}${i.duration ? ` (${i.duration})` : ''}: ${en(i.desc)}`).join('\n')}` : '';
        })].filter(Boolean).join('\n\n'),
      };
    }
    case 'contact': return {
      title: `Contact ${NAME}`,
      body: `Reach Al Amin for Quran classes, websites, AI automation or IT help. Replies in English, Bangla or Arabic.\n\n${contactLines(origin, s, d.sameAs).join('\n')}\n\n## Hours\n\nBangladesh time (UTC+6). Online sessions by appointment.`,
    };
    case 'privacy': return { title: 'Privacy policy', body: `Last updated: ${UPDATED}\n\n${legalMd(privacySections({ ga: isGaId(s.gaId) }))}\n\n## Contact\n\n${contactLines(origin, s, []).join('\n')}` };
    case 'terms': return { title: 'Terms & conditions', body: `Last updated: ${UPDATED}\n\n${legalMd(TERMS)}\n\n## Contact\n\n${contactLines(origin, s, []).join('\n')}` };
  }
};

/** A full Markdown document: title, body, and where the HTML page is. */
export const toMarkdown = (origin: string, path: string, title: string, body: string) =>
  `# ${title}\n\n${body.trim()}\n\n---\n\nWeb page: ${origin}${path}\n`;

export const blogIndexMarkdown = (origin: string, posts: PostSummary[]) => toMarkdown(origin, '/blog', 'Blog',
  posts.length
    ? posts.map(p => `- [${en(p.title)}](${origin}/blog/${p.slug}) (${p.publishAt.slice(0, 10)}${p.category ? `, ${p.category}` : ''}): ${en(p.excerpt)}`).join('\n')
    : 'No articles are published yet.');

export const postMarkdown = (origin: string, post: BlogPost) => {
  const langs = (['en', 'bn', 'ar'] as const).filter(l => post.body[l]?.trim());
  const body = [
    `Published ${post.publishAt.slice(0, 10)}${post.category ? ` · ${post.category}` : ''} · by ${post.author || NAME}`,
    en(post.excerpt) ? `> ${en(post.excerpt)}` : '',
    ...langs.map(l => (langs.length > 1 ? `## ${l === 'en' ? 'English' : l === 'bn' ? 'বাংলা' : 'العربية'}\n\n` : '') + (post.body[l] || '').trim()),
  ].filter(Boolean).join('\n\n');
  return toMarkdown(origin, `/blog/${post.slug}`, en(post.title), body);
};

/* ---------------- llms.txt ---------------- */

export const llmsTxt = (origin: string, d: AgentData, posts: PostSummary[]) => [
  `# ${NAME}`,
  `> ${summaryOf(d.settings)}`,
  `This site is available in English, Bangla and Arabic. Every page below also has a Markdown version (append .md, or send "Accept: text/markdown"). Read-only tools for agents are served over MCP at ${origin}/mcp (server card: ${origin}/.well-known/mcp/server-card.json).`,
  `## Pages\n\n${PAGE_LINKS.map(([t, p, why]) => `- [${t}](${origin}${mdPath(p)}): ${why}`).join('\n')}`,
  `## Services\n\n${d.content.services.map(withServiceExtras).map(sv => `- [${en(sv.title)}](${abs(origin, sv.link || '/services')}): ${en(sv.desc)}`).join('\n')}`,
  `## Contact\n\n${contactLines(origin, d.settings, d.sameAs).join('\n')}`,
  posts.length ? `## Blog\n\n${posts.slice(0, 50).map(p => `- [${en(p.title)}](${origin}/blog/${p.slug}.md): ${en(p.excerpt)}`).join('\n')}` : '',
  `## Optional\n\n- [Sitemap](${origin}/sitemap.xml)\n- [RSS feed](${origin}/rss.xml)\n- [MCP server card](${origin}/.well-known/mcp/server-card.json)`,
].filter(Boolean).join('\n\n') + '\n';

/* ---------------- read-only tools (MCP + WebMCP) ---------------- */

export class ToolInputError extends Error {}

const str = (v: unknown, max = 200) => (typeof v === 'string' ? v.trim().slice(0, max) : '');

export const runTool = async (origin: string, name: string, args: Record<string, unknown>): Promise<unknown> => {
  if (!AGENT_TOOLS.some(t => t.name === name)) throw new ToolInputError(`Unknown tool: ${name}`);
  const d = await loadAgentData();
  const s = d.settings;
  switch (name) {
    case 'get_profile': return {
      name: NAME, alternateName: 'আল আমিন', summary: summaryOf(s), roles: d.content.heroRoles.en,
      location: 'Uttara, Dhaka, Bangladesh (UTC+6)', languages: ['Bangla', 'English', 'Arabic'],
      contact: { email: s.email, phone: s.phone, whatsapp: waLink(s), address: s.address, contactPage: `${origin}/contact`, booking: `${origin}/#appointment` },
      website: `${origin}/`, profiles: d.sameAs,
    };
    case 'list_services': return d.content.services.map(withServiceExtras).map(sv => ({
      id: sv.id, title: en(sv.title), description: en(sv.desc), includes: sv.points.en, url: abs(origin, sv.link || '/services'),
    }));
    case 'list_courses': {
      const t = d.content.teaching;
      return {
        enrolmentOpen: t.settings.open, freeTrial: true, notes: [en(t.settings.courseNote), en(t.settings.planSubNote), en(t.settings.planNote)].filter(Boolean),
        courses: t.courses.filter(c => c.visible).map(c => ({ name: c.name, level: en(c.level), covers: c.points.en, popular: c.popular })),
        plans: t.plans.filter(p => p.visible).map(p => ({ name: p.name, pricePerMonth: `${t.settings.currency}${p.price}`, daysPerWeek: p.days, lessons: p.lessons })),
        page: `${origin}/teaching`, tutorProfile: t.settings.profileUrl || undefined,
      };
    }
    case 'get_faqs': return d.content.faqs.map(f => ({ question: en(f.q), answer: en(f.a) }));
    case 'search_blog_posts': {
      const q = str(args.query).toLowerCase();
      const cat = str(args.category, 80);
      const limit = Math.min(50, Math.max(1, Number.isInteger(args.limit) ? Number(args.limit) : 10));
      const words = q.split(/\s+/).filter(Boolean);
      const hits = (await loadLivePosts()).filter(p => (!cat || p.category === cat) && words.every(w =>
        [p.title.en, p.title.bn, p.excerpt.en, p.excerpt.bn, p.category, ...p.tags].join(' ').toLowerCase().includes(w)));
      return hits.slice(0, limit).map(p => ({
        slug: p.slug, title: en(p.title), summary: en(p.excerpt), category: p.category, tags: p.tags,
        published: p.publishAt.slice(0, 10), url: `${origin}/blog/${p.slug}`, markdown: `${origin}/blog/${p.slug}.md`,
      }));
    }
    case 'get_blog_post': {
      const slug = str(args.slug, 100).toLowerCase();
      if (!slug) throw new ToolInputError('slug is required');
      const hit = (await loadLivePosts()).find(p => p.slug === slug);
      const post = hit ? await safe('post', () => loadPublicPost(hit.id), null) : null;
      if (!post || !isLive(post)) throw new ToolInputError(`No published post with slug "${slug}"`);
      return { slug, url: `${origin}/blog/${slug}`, markdown: postMarkdown(origin, post) };
    }
    case 'get_available_slots': {
      const st = await loadSettings();
      const types = st.types.filter(t => t.active).map(t => ({
        id: t.id, title: en(t.title), description: en(t.desc), durationMinutes: t.duration,
        price: t.priceText?.en || (t.price ? `৳${t.price}` : 'free'), freeTrial: !!t.trial,
      }));
      const base = { bookingOpen: st.enabled, timezone: st.timezone, bookAt: `${origin}/#appointment` };
      const typeId = str(args.type_id, 60);
      if (!typeId) return { ...base, types };
      const type = st.types.find(t => t.id === typeId && t.active);
      if (!type) throw new ToolInputError(`Unknown appointment type "${typeId}". Call without type_id to list the types.`);
      const now = Date.now();
      const today = ownerDateOf(now, st.timezone);
      const month = /^\d{4}-\d{2}$/.test(str(args.month, 7)) ? str(args.month, 7) : today.slice(0, 7);
      const [y, m] = month.split('-').map(Number);
      const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
      const dates = Array.from({ length: last }, (_, i) => `${month}-${String(i + 1).padStart(2, '0')}`).filter(ds => ds >= today);
      const slots: Record<string, string[]> = {};
      if (st.enabled && dates.length) {
        const taken = await takenForOwnerRange(st, dates[0], dates[dates.length - 1]);
        for (const ds of dates) {
          const list = slotsForDate(st, type, ds, now, taken);
          if (list.length) slots[ds] = list.map(ms => new Date(ms).toISOString());
        }
      }
      return { ...base, type: types.find(t => t.id === typeId), month, slots };
    }
  }
  throw new ToolInputError(`Unknown tool: ${name}`);
};

/* ---------------- MCP server card ---------------- */

export const MCP_SERVER = { name: 'al-amin-portfolio', title: `${NAME} — portfolio, courses and services`, version: '1.0.0' };
export const MCP_PROTOCOL_VERSIONS = ['2025-06-18', '2025-03-26', '2024-11-05'];

export const serverCard = (origin: string) => ({
  name: MCP_SERVER.name,
  title: MCP_SERVER.title,
  version: MCP_SERVER.version,
  description: `Read-only tools about ${NAME}: profile and contact details, services, online Quran courses, FAQs, blog search and articles, and free appointment times. No sign-in; nothing can be changed or booked through it.`,
  serverInfo: MCP_SERVER,
  protocolVersion: MCP_PROTOCOL_VERSIONS[0],
  endpoint: `${origin}/mcp`,
  url: `${origin}/mcp`,
  transport: { type: 'streamable-http', endpoint: `${origin}/mcp` },
  remotes: [{ type: 'streamable-http', url: `${origin}/mcp` }],
  capabilities: { tools: { listChanged: false } },
  authentication: { required: false, schemes: [] },
  tools: AGENT_TOOLS.map(t => ({ name: t.name, title: t.title, description: t.description })),
  websiteUrl: `${origin}/`,
  documentation: `${origin}/llms.txt`,
  contact: { email: defaultSettings.email },
});
