/**
 * Pages manager (Dashboard → Marketing → Pages; module part "marketing.pages"): the owner's own pages at /p/<slug>
 * in English, Bangla and Arabic, and the order of the header menu and the footer links, built-in pages included.
 * Client-safe (the dashboard, the website and the API share it).
 *
 * Storage (api/_lib/pages.ts): pages/index.json { pages: summaries, menus } and one pages/items/<id>.json per page.
 * A menu is a list of keys in order: "b:<built-in id>" or "c:<custom page id>"; missing menus use DEFAULT_MENUS.
 */
import { featureOn, type FeatureSettings } from './features.js';
import { whatsNewOf } from './promotions.js';

export type PageLang = 'en' | 'bn' | 'ar';
export type Tri = { en: string; bn: string; ar: string };
const tri = (en: string, bn: string, ar: string): Tri => ({ en, bn, ar });
export const emptyTri = (): Tri => ({ en: '', bn: '', ar: '' });

export type PageStatus = 'published' | 'hidden';
export type CustomPage = {
  id: string;
  /** Address: /p/<slug>. */
  slug: string;
  status: PageStatus;
  title: Tri;
  /** Markdown, per language (an empty language shows the English text). */
  body: Tri;
  seo: { title: Tri; description: Tri; image: string; noindex: boolean };
  createdAt: string;
  updatedAt: string;
};
/** What lists carry (no body). */
export type PageSummary = Omit<CustomPage, 'body'>;

export type MenuWhere = 'header' | 'footer';
export type Menus = Record<MenuWhere, string[]>;
export type PagesIndex = { pages: PageSummary[]; menus?: Menus };

/* ------------------------------------------------------------------ built-in pages */

export type BuiltinId = 'about' | 'teaching' | 'programs' | 'campaigns' | 'donate' | 'volunteer' | 'shop' | 'courses' | 'books' | 'lectures' | 'events' | 'questions' | 'services' | 'projects' | 'media' | 'blog' | 'contact' | 'whats-new' | 'landing' | 'privacy' | 'terms';
export type BuiltinPage = {
  id: BuiltinId;
  /** Website address; '' when the page has no single address (landing pages live at /lp/<slug>). */
  path: string;
  name: Tri;
  /** The module part that switches the page on and off (Settings → Modules). */
  feature?: string;
  /** Can be put in a menu. */
  linkable: boolean;
  /** Switched on or off here (only What's new: Settings → Version). */
  ownSwitch?: boolean;
};

export const BUILTIN_PAGES: BuiltinPage[] = [
  { id: 'about', path: '/about', name: tri('About', 'পরিচিতি', 'نبذة عني'), linkable: true },
  { id: 'teaching', path: '/teaching', name: tri('Teaching', 'শিক্ষাদান', 'التعليم'), feature: 'tutoring', linkable: true },
  { id: 'programs', path: '/programs', name: tri('Programs & seminars', 'প্রোগ্রাম ও সেমিনার', 'البرامج والندوات'), feature: 'tutoring.programs', linkable: true },
  { id: 'shop', path: '/shop', name: tri('Shop', 'দোকান', 'المتجر'), feature: 'store.orders', linkable: true },
  { id: 'books', path: '/books', name: tri('Books', 'বই', 'الكتب'), feature: 'knowledge.books', linkable: true },
  { id: 'lectures', path: '/lectures', name: tri('Lectures & talks', 'আলোচনা ও বয়ান', 'المحاضرات والدروس'), feature: 'knowledge.lectures', linkable: true },
  { id: 'events', path: '/events', name: tri('Events & speaking', 'অনুষ্ঠান ও দাওয়াত', 'الفعاليات والمحاضرات العامة'), feature: 'knowledge.events', linkable: true },
  { id: 'questions', path: '/questions', name: tri('Questions & answers', 'প্রশ্নোত্তর', 'سؤال وجواب'), feature: 'knowledge.qa', linkable: true },
  { id: 'courses', path: '/courses', name: tri('Online courses', 'অনলাইন কোর্স', 'دورات إلكترونية'), feature: 'store.courses', linkable: true },
  { id: 'campaigns', path: '/campaigns', name: tri('Campaigns', 'কর্মসূচি', 'الحملات'), feature: 'community.campaigns', linkable: true },
  { id: 'donate', path: '/donate', name: tri('Donate', 'অনুদান দিন', 'تبرّع'), feature: 'community.donations', linkable: true },
  { id: 'volunteer', path: '/volunteer', name: tri('Volunteer', 'স্বেচ্ছাসেবক হোন', 'تطوّع'), feature: 'community.volunteers', linkable: true },
  { id: 'services', path: '/services', name: tri('Services', 'সার্ভিস', 'الخدمات'), feature: 'portfolio.services-showcase', linkable: true },
  { id: 'projects', path: '/projects', name: tri('Projects', 'প্রজেক্ট', 'المشاريع'), feature: 'portfolio.projects', linkable: true },
  { id: 'media', path: '/media', name: tri('Videos & photos', 'ভিডিও ও ছবি', 'فيديوهات وصور'), feature: 'marketing.media', linkable: true },
  { id: 'blog', path: '/blog', name: tri('Blog', 'ব্লগ', 'المدونة'), feature: 'marketing.blog', linkable: true },
  { id: 'contact', path: '/contact', name: tri('Contact', 'যোগাযোগ', 'تواصل'), linkable: true },
  { id: 'whats-new', path: '/whats-new', name: tri('What’s new', 'নতুন কী এসেছে', 'ما الجديد'), linkable: true, ownSwitch: true },
  { id: 'landing', path: '', name: tri('Landing pages', 'ক্যাম্পেইন পাতা', 'صفحات الهبوط'), feature: 'marketing.landing', linkable: false },
  { id: 'privacy', path: '/privacy', name: tri('Privacy policy', 'গোপনীয়তা নীতি', 'سياسة الخصوصية'), linkable: true },
  { id: 'terms', path: '/terms', name: tri('Terms & conditions', 'শর্তাবলি', 'الشروط والأحكام'), linkable: true },
];
const BUILTIN = new Map(BUILTIN_PAGES.map(b => [b.id, b]));

export const DEFAULT_MENUS: Menus = {
  header: ['b:about', 'b:teaching', 'b:services', 'b:projects', 'b:blog', 'b:contact'],
  footer: ['b:about', 'b:blog', 'b:whats-new', 'b:privacy', 'b:terms'],
};

/** Is a built-in page on (its module part, and for What's new its own switch)? */
export const builtinOn = (s: (FeatureSettings & { whatsNew?: unknown }) | null | undefined, id: BuiltinId) => {
  const b = BUILTIN.get(id);
  if (!b) return false;
  if (b.id === 'whats-new') return whatsNewOf(s as { whatsNew?: unknown }).website;
  return !b.feature || featureOn(s, b.feature);
};

/* ------------------------------------------------------------------ addresses */

export const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
/** Addresses that would read like a system page even under /p/. */
export const RESERVED_SLUGS = new Set(['admin', 'api', 'dashboard', 'login', 'logout', 'settings', 'p', 'lp', 'i', 'md', 'index', 'sitemap', 'robots', 'rss', 'llms', 'mcp', 'verify', 'new', 'edit', 'preview']);
export const pagePath = (slug: string, l: PageLang = 'en') => `/p/${slug}${l === 'en' ? '' : `?lang=${l}`}`;
/** An address from a title: "Summer offer 2026!" → "summer-offer-2026". */
export const slugFrom = (s: string) => String(s || '').toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '')
  .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60).replace(/-+$/g, '');
export const slugOk = (s: string) => s.length >= 2 && s.length <= 60 && SLUG_RE.test(s) && !RESERVED_SLUGS.has(s);

/** The text in a language, English when that one is empty. */
export const txt = (t: Partial<Tri> | undefined, l: PageLang) => ((t?.[l] || '').trim() || (t?.en || '').trim() || (t?.bn || '').trim());

/* ------------------------------------------------------------------ menus */

export type MenuLink = { key: string; href: string; label: Tri; kind: 'builtin' | 'custom' };

const keyOk = (k: unknown, pageIds: Set<string>) => typeof k === 'string'
  && ((k.startsWith('b:') && !!BUILTIN.get(k.slice(2) as BuiltinId)?.linkable) || (k.startsWith('c:') && pageIds.has(k.slice(2))));
/** Known keys only, once each, at most 30 per menu (for saving). */
export const cleanMenus = (v: unknown, pageIds: Set<string>): Menus => {
  const one = (x: unknown) => [...new Set((Array.isArray(x) ? x : []).filter(k => keyOk(k, pageIds)) as string[])].slice(0, 30);
  const m = (v && typeof v === 'object' ? v : {}) as Partial<Menus>;
  return { header: one(m.header), footer: one(m.footer) };
};
export const menusOf = (idx: Pick<PagesIndex, 'menus'> | null | undefined): Menus => idx?.menus && Array.isArray(idx.menus.header) && Array.isArray(idx.menus.footer) ? idx.menus : DEFAULT_MENUS;

/**
 * The links of the header menu or the footer, in the owner's order: built-in pages whose module is on, and published
 * custom pages while "marketing.pages" is on. Labels in all three languages (the caller picks with txt()).
 */
export const menuPages = (settings: (FeatureSettings & { whatsNew?: unknown }) | null | undefined, idx: PagesIndex | null | undefined, where: MenuWhere): MenuLink[] => {
  const pages = new Map((idx?.pages || []).map(p => [p.id, p]));
  const customOn = featureOn(settings, 'marketing.pages');
  const out: MenuLink[] = [];
  for (const k of menusOf(idx)[where]) {
    if (k.startsWith('b:')) {
      const b = BUILTIN.get(k.slice(2) as BuiltinId);
      if (b?.linkable && builtinOn(settings, b.id)) out.push({ key: k, href: b.path, label: b.name, kind: 'builtin' });
    } else if (k.startsWith('c:') && customOn) {
      const p = pages.get(k.slice(2));
      if (p && p.status === 'published') out.push({ key: k, href: pagePath(p.slug), label: p.title, kind: 'custom' });
    }
  }
  return out;
};
