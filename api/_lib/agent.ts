/**
 * Everything the site tells machines (search engines, AI agents, MCP clients) about itself, built from the
 * same data the pages show: dashboard settings and content when storage works, built-in defaults otherwise.
 *  - JSON-LD for the home page (Person, ProfessionalService, services, courses, FAQ …)
 *  - Markdown versions of the pages (Accept: text/markdown or /<page>.md)
 *  - /llms.txt
 *  - the read-only tools behind /mcp and the in-browser WebMCP tools (shared/agentTools.ts)
 */
import { moduleOn, type ModuleId } from '../../shared/modules.js';
import { identityOf } from '../../shared/features.js';
import { isConfigured } from './store.js';
import { loadSettings, loadSiteDoc, takenForOwnerRange } from './booking.js';
import { loadPublicIndex, loadPublicPost } from './blog.js';
import { ownerDateOf, slotsForDate } from './schedule.js';
import { isLive, pick, type BlogPost, type PostSummary } from '../../shared/blog.js';
import { applySeeds } from '../../shared/projectSeeds.js';
import { UPDATED, UPDATED_AR, UPDATED_BN, isGaId, customLegal, legalBlocks, type LegalBlock, type LegalKind } from '../../shared/legal.js';
import { agentsOf } from '../../shared/controls.js';
import { AR } from '../../src/i18n/ar.js';
import { AGENT_TOOLS } from '../../shared/agentTools.js';
import { mergeContent, withServiceExtras, type SiteContent } from '../../src/data/content.js';
import { defaultSiteData, defaultSettings, type Project, type SiteSettings } from '../../src/data/siteData.js';
import { addressIn, hasOwnDescription, seoDescription, seoImage, seoTitle } from '../../shared/seo.js';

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

/**
 * The site's owner in structured data: a Person (this site, a scholar, a teacher) or, when Settings → Modules says the
 * site is for an organisation, an Organization. Other nodes point at it by this id.
 */
export const ownerId = (origin: string, s: Pick<SiteSettings, 'identity'> | null | undefined) => `${origin}/#${identityOf(s) === 'organization' ? 'organization' : 'person'}`;

export const homeJsonLd = (origin: string, d: AgentData) => {
  const s = d.settings;
  const id = (k: string) => `${origin}/#${k}`;
  const org = identityOf(s) === 'organization';
  const owner = ownerId(origin, s);
  const address = { '@type': 'PostalAddress', streetAddress: s.address || undefined, addressLocality: 'Dhaka', addressCountry: 'BD' };
  const sameAs = d.sameAs.length ? d.sameAs : undefined;
  const services = d.content.services.map(withServiceExtras);
  const courses = d.content.teaching.courses.filter(c => c.visible);
  const faqs = d.content.faqs.filter(f => en(f.q) && en(f.a));
  const graph: Record<string, unknown>[] = [
    org ? {
      '@type': 'Organization', '@id': owner, name: NAME, alternateName: 'আল আমিন', url: `${origin}/`, logo: `${origin}/icon-512.png`, image: seoImage(s.seo, origin),
      description: summaryOf(s), email: s.email || undefined, telephone: telOf(s) || undefined, address, knowsLanguage: ['bn', 'en', 'ar'], sameAs,
    } : {
      '@type': 'Person', '@id': owner, name: NAME, alternateName: 'আল আমিন', url: `${origin}/`, image: `${origin}/profile.jpg`,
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
      ...(org ? { parentOrganization: { '@id': owner } } : { founder: { '@id': owner } }), knowsLanguage: ['bn', 'en', 'ar'], sameAs,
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
    { '@type': 'WebSite', '@id': id('website'), name: NAME, url: `${origin}/`, inLanguage: ['en', 'bn', 'ar'], publisher: { '@id': owner } },
    {
      '@type': 'WebPage', '@id': `${origin}/#webpage`, url: `${origin}/`, name: seoTitle(s.seo), description: seoDescription(s.seo),
      isPartOf: { '@id': id('website') }, about: { '@id': id('business') }, mainEntity: { '@id': owner },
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
/* The Markdown pages in three languages. English is what /<page>.md and llms.txt serve; the HTML pages for
 * ?lang=bn and ?lang=ar use the same builder, so crawlers and agents read the page in the language it is in. */
export type MdLang = 'en' | 'bn' | 'ar';
/** Arabic for built-in English text: the same dictionary the app uses (src/i18n/ar.ts), else the English. */
const toAr = (s: string) => (s ? AR[s] ?? AR[s.trim()] ?? s : s);
/** Stored text in a language: its own, else (Arabic) the dictionary for the English, else English, else Bangla. */
const tx = (b: { en: string; bn: string; ar?: string } | undefined, l: MdLang): string => {
  if (!b) return '';
  if (l === 'ar') return b.ar?.trim() || toAr(b.en || '') || b.bn || '';
  return b[l]?.trim() ? b[l] : b.en?.trim() ? b.en : b.bn || '';
};
const txs = (b: { en: string[]; bn: string[]; ar?: string[] } | undefined, l: MdLang): string[] => {
  if (!b) return [];
  if (l === 'ar') return b.ar?.length ? b.ar : (b.en?.length ? b.en : b.bn || []).map(toAr);
  return b[l]?.length ? b[l] : b.en?.length ? b.en : b.bn || [];
};
/** The same page in another language (?lang=bn|ar); English keeps the plain address. */
const inLang = (url: string, l: MdLang) => {
  if (l === 'en') return url;
  const [base, hash] = url.split('#');
  return `${base}${base.includes('?') ? '&' : '?'}lang=${l}${hash !== undefined ? `#${hash}` : ''}`;
};

const NAME_L: Record<MdLang, string> = { en: NAME, bn: 'আল আমিন', ar: 'الأمين' };
const SUMMARY_L: Record<MdLang, string> = {
  en: SUMMARY_DEFAULT,
  bn: 'কুরআনের হাফেজ, কুরআন ও তাজবীদ শিক্ষক এবং ঢাকা, বাংলাদেশের এআই-চালিত ওয়েব ডেভেলপার। অনলাইনে কুরআন ক্লাস, এআই-চালিত ওয়েবসাইট, এআই এজেন্ট ও অটোমেশন, এবং আইটি ও অফিস পরিচালনা। বাংলা, ইংরেজি ও আরবিতে কাজ করেন।',
  ar: 'حافظ للقرآن الكريم، ومعلّم للقرآن والتجويد، ومطوّر مواقع بالذكاء الاصطناعي في دكا، بنغلاديش. دروس قرآن عبر الإنترنت، ومواقع مدعومة بالذكاء الاصطناعي، ووكلاء ذكاء اصطناعي وأتمتة، وعمليات تقنية وإدارية. يعمل بالعربية والإنجليزية والبنغالية.',
};
/** The page summary: the owner's own description (Site settings & SEO) in that language, else the built-in one. */
const summaryIn = (s: SiteSettings, l: MdLang) => (hasOwnDescription(s.seo) ? seoDescription(s.seo, l) : SUMMARY_L[l]);

/** Fixed text of the Markdown pages. */
const MT = {
  en: {
    tagline: TAGLINE, services: 'Services', classes: 'Online Quran classes',
    classesText: 'Live one-to-one and small-group Quran, Tajweed and Islamic studies classes for children and adults, with a free trial class. Details:',
    latest: 'Latest articles', contact: 'Contact', pages: 'Pages', faq: 'Frequently asked questions',
    about: `About ${NAME}`, roles: 'Roles', skills: 'Skills', languages: 'Languages', languagesText: 'Bangla (native), English and Arabic.',
    location: 'Location', locationText: 'Uttara, Dhaka, Bangladesh (UTC+6). Works with clients and students online worldwide.',
    teaching: 'Online Quran & Tajweed classes', book: 'Book a consultation', bookText: 'Pick a time on the website:', more: 'More',
    projects: 'Projects', noProjects: 'Projects are listed on the website.', tech: 'Technology', live: 'Live site',
    media: 'Quran recitations, Salah teaching and class videos',
    contactTitle: `Contact ${NAME}`, contactText: 'Reach Al Amin for Quran classes, websites, AI automation or IT help. Replies in English, Bangla or Arabic.',
    hours: 'Hours', hoursText: 'Bangladesh time (UTC+6). Online sessions by appointment.',
    privacy: 'Privacy policy', terms: 'Terms & conditions', updated: `Last updated: ${UPDATED}`,
    email: 'Email', phone: 'Phone', wa: 'WhatsApp', address: 'Address', country: 'Bangladesh', bookLine: 'Book an appointment', profile: 'Profile',
    enrolOpen: 'Enrolment: open. A free trial class can be booked on the website.',
    enrolPaused: 'Enrolment: paused (you can still request a slot). A free trial class can be booked on the website.',
    courses: 'Courses', plans: 'Monthly plans', tutor: 'Tutor profile',
    plan: (cur: string, price: number | string, days: number | string, lessons: number | string) => `${cur}${price} per month, ${days} days a week, ${lessons} lessons`,
  },
  bn: {
    tagline: 'হাফেজ, কুরআন ও তাজবীদ শিক্ষক এবং এআই প্রযুক্তিবিদ', services: 'সার্ভিস', classes: 'অনলাইন কুরআন ক্লাস',
    classesText: 'শিশু ও বড়দের জন্য একক ও ছোট দলে লাইভ কুরআন, তাজবীদ ও ইসলামি শিক্ষার ক্লাস, সাথে একটি ফ্রি ট্রায়াল ক্লাস। বিস্তারিত:',
    latest: 'সাম্প্রতিক লেখা', contact: 'যোগাযোগ', pages: 'পাতাসমূহ', faq: 'সচরাচর জিজ্ঞাসা',
    about: 'আল আমিনের পরিচিতি', roles: 'ভূমিকা', skills: 'দক্ষতা', languages: 'ভাষা', languagesText: 'বাংলা (মাতৃভাষা), ইংরেজি ও আরবি।',
    location: 'অবস্থান', locationText: 'উত্তরা, ঢাকা, বাংলাদেশ (UTC+6)। অনলাইনে বিশ্বের যেকোনো জায়গার ক্লায়েন্ট ও শিক্ষার্থীর সাথে কাজ করেন।',
    teaching: 'অনলাইন কুরআন ও তাজবীদ ক্লাস', book: 'পরামর্শের জন্য বুক করুন', bookText: 'ওয়েবসাইটে একটি সময় বেছে নিন:', more: 'আরও',
    projects: 'প্রজেক্ট', noProjects: 'প্রজেক্টগুলো ওয়েবসাইটে দেখানো আছে।', tech: 'প্রযুক্তি', live: 'লাইভ সাইট',
    media: 'কুরআন তিলাওয়াত, সালাত শিক্ষা ও ক্লাসের ভিডিও',
    contactTitle: 'আল আমিনের সাথে যোগাযোগ', contactText: 'কুরআন ক্লাস, ওয়েবসাইট, এআই অটোমেশন বা আইটি সহায়তার জন্য আল আমিনের সাথে যোগাযোগ করুন। উত্তর পাবেন বাংলা, ইংরেজি বা আরবিতে।',
    hours: 'সময়', hoursText: 'বাংলাদেশ সময় (UTC+6)। অনলাইন সেশন অ্যাপয়েন্টমেন্ট নিয়ে।',
    privacy: 'গোপনীয়তা নীতি', terms: 'শর্তাবলি', updated: `সর্বশেষ হালনাগাদ: ${UPDATED_BN}`,
    email: 'ইমেইল', phone: 'ফোন', wa: 'WhatsApp', address: 'ঠিকানা', country: 'বাংলাদেশ', bookLine: 'অ্যাপয়েন্টমেন্ট বুক করুন', profile: 'প্রোফাইল',
    enrolOpen: 'ভর্তি: চলছে। ওয়েবসাইট থেকে একটি ফ্রি ট্রায়াল ক্লাস বুক করা যায়।',
    enrolPaused: 'ভর্তি: আপাতত বন্ধ (তবু সময়ের অনুরোধ করতে পারেন)। ওয়েবসাইট থেকে একটি ফ্রি ট্রায়াল ক্লাস বুক করা যায়।',
    courses: 'কোর্স', plans: 'মাসিক প্ল্যান', tutor: 'শিক্ষকের প্রোফাইল',
    plan: (cur: string, price: number | string, days: number | string, lessons: number | string) => `মাসে ${cur}${price}, সপ্তাহে ${days} দিন, ${lessons}টি পাঠ`,
  },
  ar: {
    tagline: 'حافظ ومعلّم للقرآن والتجويد وتقني ذكاء اصطناعي', services: 'الخدمات', classes: 'دروس القرآن عبر الإنترنت',
    classesText: 'دروس مباشرة فردية وفي مجموعات صغيرة في القرآن والتجويد والدراسات الإسلامية للأطفال والكبار، مع حصة تجريبية مجانية. التفاصيل:',
    latest: 'أحدث المقالات', contact: 'تواصل', pages: 'الصفحات', faq: 'الأسئلة الشائعة',
    about: 'نبذة عن الأمين', roles: 'الأدوار', skills: 'المهارات', languages: 'اللغات', languagesText: 'البنغالية (اللغة الأم) والإنجليزية والعربية.',
    location: 'الموقع', locationText: 'أوتارا، دكا، بنغلاديش (UTC+6). يعمل عبر الإنترنت مع العملاء والطلاب في كل مكان.',
    teaching: 'دروس القرآن والتجويد عبر الإنترنت', book: 'احجز استشارة', bookText: 'اختر موعدًا على الموقع:', more: 'المزيد',
    projects: 'المشاريع', noProjects: 'المشاريع معروضة على الموقع.', tech: 'التقنيات', live: 'الموقع المباشر',
    media: 'تلاوات القرآن وتعليم الصلاة وفيديوهات الدروس',
    contactTitle: 'تواصل مع الأمين', contactText: 'تواصل مع الأمين لدروس القرآن أو المواقع أو أتمتة الذكاء الاصطناعي أو الدعم التقني. يردّ بالعربية أو الإنجليزية أو البنغالية.',
    hours: 'الأوقات', hoursText: 'بتوقيت بنغلاديش (UTC+6). الجلسات عبر الإنترنت بموعد مسبق.',
    privacy: 'سياسة الخصوصية', terms: 'الشروط والأحكام', updated: `آخر تحديث: ${UPDATED_AR}`,
    email: 'البريد الإلكتروني', phone: 'الهاتف', wa: 'واتساب', address: 'العنوان', country: 'بنغلاديش', bookLine: 'احجز موعدًا', profile: 'الملف الشخصي',
    enrolOpen: 'التسجيل: مفتوح. يمكن حجز حصة تجريبية مجانية على الموقع.',
    enrolPaused: 'التسجيل: متوقف مؤقتًا (يمكنك مع ذلك طلب موعد). يمكن حجز حصة تجريبية مجانية على الموقع.',
    courses: 'الدورات', plans: 'الخطط الشهرية', tutor: 'ملف المعلّم',
    plan: (cur: string, price: number | string, days: number | string, lessons: number | string) => `${cur}${price} شهريًا، ${days} أيام في الأسبوع، ${lessons} درسًا`,
  },
} satisfies Record<MdLang, Record<string, unknown>>;

const PAGE_LINKS_L: Record<MdLang, [string, string, string][]> = {
  en: [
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
  ],
  bn: [
    ['হোম', '/', 'সারসংক্ষেপ, সার্ভিস ও যোগাযোগ'],
    ['পরিচিতি', '/about', 'প্রোফাইল, অভিজ্ঞতা, প্রশিক্ষণ ও দক্ষতা'],
    ['শিক্ষাদান', '/teaching', 'অনলাইন কুরআন ও তাজবীদ কোর্স ও প্ল্যান'],
    ['সার্ভিস', '/services', 'ওয়েব, এআই অটোমেশন ও আইটি সার্ভিস'],
    ['প্রজেক্ট', '/projects', 'লাইভ ওয়েবসাইট ও টুল'],
    ['ভিডিও ও ছবি', '/media', 'তিলাওয়াত, সালাত শিক্ষা ও ক্লাস'],
    ['ব্লগ', '/blog', 'বাংলা ও ইংরেজিতে লেখা'],
    ['যোগাযোগ', '/contact', 'ইমেইল, ফোন, WhatsApp ও বুকিং'],
    ['গোপনীয়তা নীতি', '/privacy', 'কী ব্যক্তিগত তথ্য নেওয়া হয় এবং কেন'],
    ['শর্তাবলি', '/terms', 'সাইট ব্যবহার ও সেশন বুকিংয়ের শর্ত'],
  ],
  ar: [
    ['الرئيسية', '/', 'نظرة عامة والخدمات والتواصل'],
    ['نبذة عني', '/about', 'الملف الشخصي والخبرة والتدريب والمهارات'],
    ['التعليم', '/teaching', 'دورات وخطط القرآن والتجويد عبر الإنترنت'],
    ['الخدمات', '/services', 'خدمات الويب وأتمتة الذكاء الاصطناعي وتقنية المعلومات'],
    ['المشاريع', '/projects', 'مواقع وأدوات حيّة'],
    ['فيديوهات وصور', '/media', 'التلاوات وتعليم الصلاة والدروس'],
    ['المدونة', '/blog', 'مقالات بالإنجليزية والبنغالية'],
    ['تواصل', '/contact', 'البريد والهاتف وواتساب والحجز'],
    ['سياسة الخصوصية', '/privacy', 'ما البيانات الشخصية التي تُجمع ولماذا'],
    ['الشروط والأحكام', '/terms', 'شروط استخدام الموقع وحجز الجلسات'],
  ],
};
const PAGE_LINKS = PAGE_LINKS_L.en;

/** Pages of modules switched off in the dashboard (shared/modules.ts) are not advertised to agents or crawlers. */
const PATH_MODULE: Record<string, ModuleId> = { '/teaching': 'teaching', '/media': 'media', '/blog': 'blog' };
const shown = (d: AgentData, path: string) => !PATH_MODULE[path] || moduleOn(d.settings, PATH_MODULE[path]);
const mdPath = (path: string) => (path === '/' ? '/index.md' : `${path}.md`);

const contactLines = (origin: string, s: SiteSettings, sameAs: string[], l: MdLang = 'en') => {
  const t = MT[l];
  const address = addressIn(s, l);
  const book = inLang(`${origin}/#appointment`, l);
  return [
    s.email && `- ${t.email}: [${s.email}](mailto:${s.email})`,
    s.phone && `- ${t.phone}: [${s.phone}](tel:${s.phone.replace(/[^\d+]/g, '')})`,
    waLink(s) && `- ${t.wa}: [${s.phone || s.whatsapp}](${waLink(s)})`,
    address && `- ${t.address}: ${address}, ${t.country}`,
    `- ${t.bookLine}: [${book}](${book})`,
    ...sameAs.map(u => `- ${t.profile}: [${u.replace(/^https:\/\/(www\.)?/, '')}](${u})`),
  ].filter(Boolean) as string[];
};
const servicesMd = (origin: string, d: AgentData, l: MdLang = 'en') => d.content.services.map(withServiceExtras).map(sv => {
  const more = abs(origin, sv.link || '/services');
  const link = /^https?:\/\//i.test(sv.link || '') ? more : inLang(more, l);
  return `### ${tx(sv.title, l)}\n\n${tx(sv.desc, l)}\n\n${txs(sv.points, l).map(p => `- ${p}`).join('\n')}\n\n${MT[l].more}: [${link}](${link})`;
}).join('\n\n');
const coursesMd = (d: AgentData, l: MdLang = 'en') => {
  const t = d.content.teaching;
  const m = MT[l];
  const courses = t.courses.filter(c => c.visible).map(c => `### ${c.name} (${tx(c.level, l)})\n\n${txs(c.points, l).map(p => `- ${p}`).join('\n')}`);
  const plans = t.plans.filter(p => p.visible).map(p => `- **${p.name}**: ${m.plan(t.settings.currency, p.price, p.days, p.lessons)}`);
  const sub = tx(t.settings.planSubNote, l), note = tx(t.settings.planNote, l), cnote = tx(t.settings.courseNote, l);
  return [
    t.settings.open ? m.enrolOpen : m.enrolPaused,
    cnote && `\n${cnote}`,
    courses.length ? `\n## ${m.courses}\n\n${courses.join('\n\n')}` : '',
    plans.length ? `\n## ${m.plans}\n\n${plans.join('\n')}${sub ? `\n\n${sub}` : ''}${note ? `\n\n${note}` : ''}` : '',
    t.settings.profileUrl ? `\n${m.tutor}: [${t.settings.profileUrl}](${t.settings.profileUrl})` : '',
  ].filter(Boolean).join('\n');
};
/** Settings → Legal pages: the owner's own text in this language, else the built-in policy (shared/legal.ts). */
/** "Last updated": the date the owner set with their own text, else the built-in text's date. */
const legalUpdated = (s: SiteSettings, kind: LegalKind, l: MdLang, fallback: string) => {
  const d = (s as { legal?: { updated?: string } }).legal?.updated;
  if (!d || !customLegal(s, kind, l) || !/^\d{4}-\d{2}-\d{2}$/.test(d)) return fallback;
  const day = new Intl.DateTimeFormat(l === 'bn' ? 'bn-BD' : l === 'ar' ? 'ar-u-nu-latn' : 'en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${d}T00:00:00Z`));
  return fallback.replace(/:\s.*$/, `: ${day}`);
};
const legalMd = (blocks: LegalBlock[]) => blocks.map(b => [b.h && `## ${b.h}`, b.p.join('\n\n')].filter(Boolean).join('\n\n')).join('\n\n');

export const pageMarkdown = (origin: string, page: MdPage, d: AgentData, posts: PostSummary[] = [], l: MdLang = 'en'): { title: string; body: string } => {
  const s = d.settings;
  const m = MT[l];
  const contact = `## ${m.contact}\n\n${contactLines(origin, s, d.sameAs, l).join('\n')}`;
  switch (page) {
    case 'home': {
      const teaching = inLang(`${origin}/teaching`, l);
      return {
        title: `${NAME_L[l]} — ${m.tagline}`,
        body: [
          summaryIn(s, l),
          `## ${m.services}\n\n${d.content.services.map(withServiceExtras).map(sv => {
            const u = abs(origin, sv.link || '/services');
            return `- [${tx(sv.title, l)}](${/^https?:\/\//i.test(sv.link || '') ? u : inLang(u, l)}): ${tx(sv.desc, l)}`;
          }).join('\n')}`,
          moduleOn(d.settings, 'teaching') ? `## ${m.classes}\n\n${m.classesText} [${teaching}](${teaching})` : '',
          posts.length && moduleOn(d.settings, 'blog') ? `## ${m.latest}\n\n${posts.slice(0, 6).map(p => `- [${pick(p.title, l)}](${inLang(`${origin}/blog/${p.slug}`, l)})`).join('\n')}` : '',
          contact,
          `## ${m.pages}\n\n${PAGE_LINKS_L[l].filter(([, p]) => shown(d, p)).map(([t, p, why]) => `- [${t}](${inLang(`${origin}${p}`, l)}): ${why}`).join('\n')}`,
          d.content.faqs.length ? `## ${m.faq}\n\n${d.content.faqs.map(f => `### ${tx(f.q, l)}\n\n${tx(f.a, l)}`).join('\n\n')}` : '',
        ].filter(Boolean).join('\n\n'),
      };
    }
    case 'about': {
      const roles = txs(d.content.heroRoles, l);
      return {
        title: m.about,
        body: [
          summaryIn(s, l),
          roles.length ? `## ${m.roles}\n\n${roles.map(r => `- ${r}`).join('\n')}` : '',
          d.content.journey.skills.length ? `## ${m.skills}\n\n${d.content.journey.skills.map(k => `- ${tx(k.name, l)}${tx(k.stack, l) ? ` (${tx(k.stack, l)})` : ''}`).join('\n')}` : '',
          `## ${m.languages}\n\n${m.languagesText}`,
          `## ${m.location}\n\n${m.locationText}`,
          contact,
        ].filter(Boolean).join('\n\n'),
      };
    }
    case 'teaching': return { title: m.teaching, body: coursesMd(d, l) };
    case 'services': {
      const book = inLang(`${origin}/#appointment`, l);
      return { title: m.services, body: `${servicesMd(origin, d, l)}\n\n## ${m.book}\n\n${m.bookText} [${book}](${book})` };
    }
    case 'projects': return {
      title: m.projects,
      body: d.projects.map(p => {
        const highlights = txs(p.highlights, l);
        return [
          `## ${tx(p.title, l)}`, tx(p.tagline, l) && `*${tx(p.tagline, l)}*`, tx(p.desc, l),
          highlights.length ? highlights.map(h => `- ${h}`).join('\n') : '',
          p.tech.length ? `${m.tech}: ${p.tech.join(', ')}` : '',
          https(p.live) ? `${m.live}: [${p.live}](${p.live})` : '',
        ].filter(Boolean).join('\n\n');
      }).join('\n\n') || m.noProjects,
    };
    case 'media': {
      const md = d.content.media;
      return {
        title: m.media,
        body: [tx(md.text, l), ...md.categories.map(c => {
          const items = md.items.filter(i => i.category === c.id);
          return items.length ? `## ${tx(c.name, l)}\n\n${items.map(i => `- ${https(i.url) ? `[${tx(i.title, l)}](${i.url})` : tx(i.title, l)}${i.duration ? ` (${i.duration})` : ''}: ${tx(i.desc, l)}`).join('\n')}` : '';
        })].filter(Boolean).join('\n\n'),
      };
    }
    case 'contact': return { title: m.contactTitle, body: `${m.contactText}\n\n${contactLines(origin, s, d.sameAs, l).join('\n')}\n\n## ${m.hours}\n\n${m.hoursText}` };
    case 'privacy': return { title: m.privacy, body: `${legalUpdated(s, 'privacy', l, m.updated)}\n\n${legalMd(legalBlocks(s, 'privacy', l))}\n\n## ${m.contact}\n\n${contactLines(origin, s, [], l).join('\n')}` };
    case 'terms': return { title: m.terms, body: `${legalUpdated(s, 'terms', l, m.updated)}\n\n${legalMd(legalBlocks(s, 'terms', l))}\n\n## ${m.contact}\n\n${contactLines(origin, s, [], l).join('\n')}` };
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

/** `offers`: published landing pages (api/_lib/landingRoute.ts), each with its Markdown address; `pages`: the owner's own pages and What's new (api/_lib/pagesPublic.ts). */
export const llmsTxt = (origin: string, d: AgentData, posts: PostSummary[], offers: { title: string; url: string; about: string }[] = [], pages: { title: string; url: string; about: string }[] = []) => [
  `# ${NAME}`,
  `> ${summaryOf(d.settings)}`,
  `This site is available in English, Bangla and Arabic. Every page below also has a Markdown version (append .md, or send "Accept: text/markdown").${agentsOf(d.settings).mcp ? ` Read-only tools for agents are served over MCP at ${origin}/mcp (server card: ${origin}/.well-known/mcp/server-card.json).` : ''}`,
  `## Pages\n\n${PAGE_LINKS.filter(([, p]) => shown(d, p)).map(([t, p, why]) => `- [${t}](${origin}${mdPath(p)}): ${why}`).join('\n')}`,
  `## Services\n\n${d.content.services.map(withServiceExtras).map(sv => `- [${en(sv.title)}](${abs(origin, sv.link || '/services')}): ${en(sv.desc)}`).join('\n')}`,
  `## Contact\n\n${contactLines(origin, d.settings, d.sameAs).join('\n')}`,
  pages.length ? `## More pages\n\n${pages.slice(0, 50).map(o => `- [${o.title}](${o.url}): ${o.about}`).join('\n')}` : '',
  offers.length ? `## Offers\n\n${offers.slice(0, 50).map(o => `- [${o.title}](${o.url}): ${o.about}`).join('\n')}` : '',
  posts.length && moduleOn(d.settings, 'blog') ? `## Blog\n\n${posts.slice(0, 50).map(p => `- [${en(p.title)}](${origin}/blog/${p.slug}.md): ${en(p.excerpt)}`).join('\n')}` : '',
  `## Optional\n\n- [Sitemap](${origin}/sitemap.xml)${moduleOn(d.settings, 'blog') ? `\n- [RSS feed](${origin}/rss.xml)` : ''}${agentsOf(d.settings).mcp ? `\n- [MCP server card](${origin}/.well-known/mcp/server-card.json)` : ''}`,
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
