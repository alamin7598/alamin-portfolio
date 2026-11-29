/**
 * Website look, header, footer, home sections and the booking chooser (Settings → Website: Site look, Header &
 * footer, Home & portfolio). Stored in the site settings as `settings.site`; missing or broken values fall back to the
 * defaults below, which are exactly how the website looked before these settings existed (colours, theme, background,
 * footer) plus the new parts the owner asked for (hero buttons, the Tutoring / Service chooser, the shorter menu).
 *
 * Shared by the website (src/App.tsx), the dashboard editors (src/admin/website/*) and the server, which cleans every
 * save with `cleanSiteLook` (api/_lib/siteLook.ts). Client-safe, no imports from the server.
 */
import { featureOn, type FeatureSettings } from './features.js';
import { typeCategory, type AppointmentType, type BookingCategory } from './appointments.js';

export type Tri = { en: string; bn: string; ar: string };
const TRI0: Tri = { en: '', bn: '', ar: '' };
const tri = (en: string, bn: string, ar: string): Tri => ({ en, bn, ar });

/* ------------------------------------------------------------------ colours */

export type PaletteId = 'brand' | 'violet' | 'berry' | 'rose' | 'ocean' | 'emerald' | 'sunset' | 'midnight' | 'custom';
/** Gradient presets: a main colour (buttons, links, accents) and a second colour (the other end of gradients). */
export const PALETTES: { id: Exclude<PaletteId, 'custom'>; primary: string; secondary: string }[] = [
  { id: 'brand', primary: '#d946ef', secondary: '#9333ea' },
  { id: 'violet', primary: '#8b5cf6', secondary: '#4f46e5' },
  { id: 'berry', primary: '#ec4899', secondary: '#9333ea' },
  { id: 'rose', primary: '#f43f5e', secondary: '#c026d3' },
  { id: 'ocean', primary: '#0ea5e9', secondary: '#4f46e5' },
  { id: 'emerald', primary: '#10b981', secondary: '#0f766e' },
  { id: 'sunset', primary: '#f97316', secondary: '#e11d48' },
  { id: 'midnight', primary: '#6366f1', secondary: '#3730a3' },
];
export const PALETTE_IDS: PaletteId[] = [...PALETTES.map(p => p.id), 'custom'];

export type ThemeChoice = 'dark' | 'light' | 'system';
export const THEME_CHOICES: ThemeChoice[] = ['dark', 'light', 'system'];
/** aurora = today's moving 3D background; plain = one colour; soft = a calm gradient; pattern = soft gradient with dots. */
export type BackgroundStyle = 'aurora' | 'plain' | 'soft' | 'pattern';
export const BACKGROUNDS: BackgroundStyle[] = ['aurora', 'plain', 'soft', 'pattern'];

export type Look = { palette: PaletteId; custom: { primary: string; secondary: string }; theme: ThemeChoice; background: BackgroundStyle };

const HEX = /^#[0-9a-f]{6}$/i;
const rgbOf = (hex: string): [number, number, number] => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16)) as [number, number, number];
const hexOf = (c: number[]) => `#${c.map(v => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, '0')).join('')}`;
/** Mix two colours in sRGB (amount = share of `b`). */
export const mix = (a: string, b: string, amount: number) => { const x = rgbOf(a), y = rgbOf(b); return hexOf(x.map((v, i) => v + (y[i] - v) * amount)); };
const lum = (hex: string) => {
  const [r, g, b] = rgbOf(hex).map(v => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
/** WCAG contrast ratio of two colours (1–21). */
export const contrast = (a: string, b: string) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
const WHITE = '#ffffff', BLACK = '#000000';
/** The darkest page colour of the site in dark mode (light accent text sits on it). */
export const DARK_PAGE = '#07011a';
const until = (hex: string, toward: string, ok: (c: string) => boolean) => {
  let c = hex;
  for (let i = 0; i < 40 && !ok(c); i++) c = mix(c, toward, 0.06);
  return c;
};

export type Shade = 50 | 100 | 200 | 300 | 400 | 500 | 600 | 700 | 800 | 900 | 950;
export const SHADES: Shade[] = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950];
/**
 * A full Tailwind-style scale (50–950) from one colour, with the contrast rules the site's classes rely on:
 * white text on 500 (bold, ≥ 3:1) and on 600 / 700 (≥ 4.5:1), and 300 / 400 text on the dark page (≥ 4.5:1).
 */
export const scaleOf = (base: string): Record<Shade, string> => {
  const b = HEX.test(base) ? base.toLowerCase() : '#d946ef';
  const c500 = until(b, BLACK, c => contrast(c, WHITE) >= 3);
  const c600 = until(mix(c500, BLACK, 0.16), BLACK, c => contrast(c, WHITE) >= 4.5);
  const c700 = until(mix(c600, BLACK, 0.18), BLACK, c => contrast(c, WHITE) >= 6);
  const c400 = until(mix(b, WHITE, 0.32), WHITE, c => contrast(c, DARK_PAGE) >= 4.5);
  const c300 = until(mix(b, WHITE, 0.58), WHITE, c => contrast(c, DARK_PAGE) >= 7);
  return {
    50: mix(b, WHITE, 0.95), 100: mix(b, WHITE, 0.9), 200: mix(b, WHITE, 0.78), 300: c300, 400: c400, 500: c500,
    600: c600, 700: c700, 800: mix(c700, BLACK, 0.22), 900: mix(c700, BLACK, 0.4), 950: mix(c700, BLACK, 0.62),
  };
};

/** The two colours of a look (the preset's, or the owner's own for "custom"). */
export const lookColours = (look: Look): { primary: string; secondary: string } => {
  if (look.palette === 'custom') return { primary: look.custom.primary, secondary: look.custom.secondary };
  const p = PALETTES.find(x => x.id === look.palette) || PALETTES[0];
  return { primary: p.primary, secondary: p.secondary };
};

/** Hue (0–360) of a colour, for the moving background's particles. */
export const hueOf = (hex: string) => {
  const [r, g, b] = rgbOf(HEX.test(hex) ? hex : '#d946ef').map(v => v / 255);
  const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
  if (!d) return 0;
  const h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return Math.round((h * 60 + 360) % 360);
};

/**
 * CSS for the public website: the brand colour scales (Tailwind's fuchsia + pink from the main colour, purple + violet
 * from the second colour) and the page background. The default look (brand colours, moving background) returns '' so
 * the site stays exactly as it was. Scoped by the caller to the public site (the dashboard keeps its own colours).
 */
export const lookCss = (look: Look): string => {
  const out: string[] = [];
  const brand = look.palette === 'brand';
  const { primary, secondary } = lookColours(look);
  const p = scaleOf(primary), s = scaleOf(secondary);
  if (!brand) {
    const vars = SHADES.flatMap(n => [`--color-fuchsia-${n}:${p[n]}`, `--color-pink-${n}:${p[n]}`, `--color-purple-${n}:${s[n]}`, `--color-violet-${n}:${s[n]}`]);
    out.push(`:root{${vars.join(';')};--look-a:${p[500]};--look-b:${s[500]}}`);
    // The dark page's deep gradient, in the second colour instead of purple
    out.push(`.dark body{background-color:${mix(s[950], BLACK, 0.6)};background-image:radial-gradient(1100px 600px at 15% -5%,${s[500]}61,transparent 60%),radial-gradient(900px 520px at 95% 8%,${p[500]}38,transparent 60%),linear-gradient(180deg,${mix(s[900], BLACK, 0.45)} 0%,${mix(s[950], BLACK, 0.35)} 30%,${mix(s[950], BLACK, 0.55)} 65%,${mix(s[950], BLACK, 0.7)} 100%)}`);
    out.push(`.bg3d-face{border-color:${p[500]}73;background:linear-gradient(135deg,${s[500]}38,transparent);box-shadow:inset 0 0 24px ${p[500]}40}`);
    out.push(`.hero-aurora-a{background:radial-gradient(circle,${p[500]},transparent 65%)}.hero-aurora-b{background:radial-gradient(circle,${s[500]},transparent 65%)}`);
    // The hero card's drawn star, grid and spinning border
    out.push(`.hero-star{color:${p[500]}3d}.hero-grid{background-image:linear-gradient(${s[500]}2e 1px,transparent 1px),linear-gradient(90deg,${s[500]}2e 1px,transparent 1px)}.hero-border{background:conic-gradient(from var(--hero-a),transparent 0deg,transparent 250deg,${p[500]} 300deg,#fbbf24 330deg,transparent 360deg)}`);
  }
  const deep = mix(s[950], BLACK, 0.7);
  if (look.background === 'plain') {
    out.push(`body{background-image:none}.dark body{background-image:none;background-color:${brand ? DARK_PAGE : deep}}`);
  } else if (look.background === 'soft' || look.background === 'pattern') {
    const dots = look.background === 'pattern' ? `radial-gradient(${p[500]}2e 1.2px,transparent 1.6px),` : '';
    const size = look.background === 'pattern' ? 'background-size:22px 22px,100% 100%,100% 100%;' : '';
    out.push(`body{background-image:${dots}radial-gradient(900px 520px at 10% -5%,${s[300]}40,transparent 60%),radial-gradient(800px 480px at 95% 0%,${p[300]}33,transparent 60%);${size}background-attachment:fixed}`);
    const darkDots = look.background === 'pattern' ? `radial-gradient(${p[400]}24 1.2px,transparent 1.6px),` : '';
    out.push(`.dark body{background-color:${brand ? DARK_PAGE : deep};background-image:${darkDots}radial-gradient(1000px 560px at 12% -5%,${s[500]}47,transparent 60%),radial-gradient(900px 520px at 95% 6%,${p[500]}29,transparent 60%);${size}background-attachment:fixed}`);
  }
  return out.join('\n');
};

/* ------------------------------------------------------------------ links */

export type LinkKind = 'page' | 'section' | 'url';
/** Pages of the site a menu link can open (src/data/pages.ts plus the blog, contact and legal pages). */
export const LINK_PAGES = ['home', 'about', 'teaching', 'services', 'projects', 'media', 'blog', 'books', 'lectures', 'events', 'questions', 'contact', 'privacy', 'terms'] as const;
export type LinkPage = typeof LINK_PAGES[number];
export const LINK_PAGE_HREF: Record<LinkPage, string> = {
  home: '/', about: '/about', teaching: '/teaching', services: '/services', projects: '/projects', media: '/media', blog: '/blog',
  books: '/books', lectures: '/lectures', events: '/events', questions: '/questions',
  contact: '#contact', privacy: '/privacy', terms: '/terms',
};
/** The module part each page needs (missing = always there). */
export const LINK_PAGE_FEATURE: Partial<Record<LinkPage, string>> = {
  teaching: 'tutoring', services: 'portfolio.services-showcase', projects: 'portfolio.projects', media: 'marketing.media', blog: 'marketing.blog',
  books: 'knowledge.books', lectures: 'knowledge.lectures', events: 'knowledge.events', questions: 'knowledge.qa',
};
/** Sections of the site a link can jump to; the site moves to the page that holds it (src/data/pages.ts). */
export const LINK_SECTIONS = ['contact', 'appointment', 'testimonials', 'faq', 'blog', 'projects', 'services', 'teaching', 'profile', 'resume', 'journey', 'skills', 'media', 'platforms', 'automations'] as const;
const SECTION_FEATURE: Record<string, string> = {
  testimonials: 'reviews', faq: 'portfolio.faq', blog: 'marketing.blog', projects: 'portfolio.projects', services: 'portfolio.services-showcase',
  teaching: 'tutoring', journey: 'portfolio.journey', media: 'marketing.media', platforms: 'portfolio.platforms', automations: 'portfolio.automations',
};

export type MenuLink = { id: string; kind: LinkKind; value: string; label: Tri; newTab?: boolean };
export const MENU_MAX = 5;
export const LABEL_MAX = 40;

/** A link address the site may show: inside the site, https, tel or mailto; never `//host`, `http:` or `javascript:`. */
export const isSafeHref = (v: string) =>
  /^\/(?!\/)[\w\-./?=&#%~+]*$/.test(v) || /^#[\w-]{1,60}$/.test(v) ||
  /^https:\/\/[^\s<>"'\\]+$/.test(v) || /^tel:\+?[\d\s-]{6,20}$/.test(v) || /^mailto:[^\s@<>"']+@[^\s@<>"']+\.[^\s@<>"']+$/.test(v);

const reviewsOn = (s: FeatureSettings) => featureOn(s, 'tutoring.student-reviews') || featureOn(s, 'services.client-reviews');
const onFeature = (s: FeatureSettings, f?: string) => !f || (f === 'reviews' ? reviewsOn(s) : featureOn(s, f));

/** Where a menu link goes, or '' when its module is switched off (the link is then left out). */
export const linkHref = (l: Pick<MenuLink, 'kind' | 'value'>, s: FeatureSettings): string => {
  if (l.kind === 'page') {
    const p = l.value as LinkPage;
    if (!(LINK_PAGES as readonly string[]).includes(p) || !onFeature(s, LINK_PAGE_FEATURE[p])) return '';
    return LINK_PAGE_HREF[p];
  }
  if (l.kind === 'section') return /^[\w-]{1,60}$/.test(l.value) && onFeature(s, SECTION_FEATURE[l.value]) ? `#${l.value}` : '';
  return isSafeHref(l.value) ? l.value : '';
};

/* ------------------------------------------------------------------ buttons */

/** What a button does: open the chooser, go straight to tutoring or service sessions, contact, WhatsApp, call menu, a link. */
export type ButtonAction = 'chooser' | 'tutoring' | 'service' | 'contact' | 'whatsapp' | 'call' | 'link';
export const BUTTON_ACTIONS: ButtonAction[] = ['chooser', 'tutoring', 'service', 'contact', 'whatsapp', 'call', 'link'];
export type ActionButton = { show: boolean; label: Tri; action: ButtonAction; href: string };

export type HeaderSettings = {
  /** The first "Home" link (the logo also goes home). */
  home: boolean;
  links: MenuLink[];
  book: ActionButton;
  call: { show: boolean; label: Tri };
  whatsapp: { show: boolean };
  language: { show: boolean };
  theme: { show: boolean };
  textSize: { show: boolean };
};

export type FooterSettings = {
  links: MenuLink[];
  /** '' = the built-in line. {year} becomes the current year. */
  copyright: Tri;
  showContact: boolean;
  showSocial: boolean;
  showCallMenu: boolean;
};

export type ChooserCard = { title: Tri; desc: Tri };

/* ------------------------------------------------------------------ home sections */

export type HomeSectionMeta = {
  key: string;
  /** Shown in a new site (and where the owner has not chosen yet). */
  on: boolean;
  /** Module part that must be on (shared/features.ts); 'reviews' = student or client reviews. */
  feature?: string;
  /** Always first and on (the hero holds the page's one <h1>). */
  locked?: boolean;
  /** Reserved for a section that is being built: renders nothing until its component is registered. */
  upcoming?: boolean;
};

/**
 * Every home page section, in the default order. Other areas add their section by registering a renderer in
 * src/components/homeSections.tsx (HOME_SECTION_RENDERERS); the `upcoming` ones are already listed here.
 */
export const HOME_SECTIONS: HomeSectionMeta[] = [
  { key: 'hero', on: true, locked: true },
  { key: 'finder', on: true, feature: 'portfolio.services-showcase' },
  { key: 'glance', on: true },
  { key: 'services', on: true, feature: 'portfolio.services-showcase' },
  { key: 'teaching', on: true, feature: 'tutoring' },
  { key: 'programs', on: true, feature: 'tutoring.programs', upcoming: true },
  { key: 'knowledge', on: true, feature: 'knowledge', upcoming: true },
  { key: 'projects', on: true, feature: 'portfolio.projects' },
  { key: 'about', on: false },
  { key: 'journey', on: false, feature: 'portfolio.journey' },
  { key: 'platforms', on: false, feature: 'portfolio.platforms' },
  { key: 'automations', on: false, feature: 'portfolio.automations' },
  { key: 'media', on: false, feature: 'marketing.media' },
  { key: 'reviews', on: true, feature: 'reviews' },
  { key: 'team', on: true, feature: 'team.website', upcoming: true },
  { key: 'community', on: true, feature: 'community.home', upcoming: true },
  { key: 'blog', on: true, feature: 'marketing.blog' },
  { key: 'faq', on: true, feature: 'portfolio.faq' },
  { key: 'leadMagnet', on: true, feature: 'marketing.free-guide' },
  { key: 'contact', on: true },
];
export type HomeSection = { key: string; on: boolean };
const SECTION_META = new Map(HOME_SECTIONS.map(m => [m.key, m]));
export const homeSectionMeta = (key: string) => SECTION_META.get(key);
/** Is a home section's module part on? */
export const sectionFeatureOn = (key: string, s: FeatureSettings) => onFeature(s, SECTION_META.get(key)?.feature);

/** Known sections in the given order, each once; missing ones go back to their default place; the hero stays first. */
export const cleanSections = (v: unknown): HomeSection[] => {
  const seen = new Set<string>();
  const out: HomeSection[] = [];
  for (const x of Array.isArray(v) ? v : []) {
    const key = typeof x?.key === 'string' ? x.key : '';
    const meta = SECTION_META.get(key);
    if (!meta || seen.has(key) || meta.locked) continue;
    seen.add(key);
    out.push({ key, on: typeof x.on === 'boolean' ? x.on : meta.on });
  }
  // Sections the saved list does not know yet (added in a later version) go in after their default neighbour.
  HOME_SECTIONS.forEach((m, i) => {
    if (m.locked || seen.has(m.key)) return;
    const prev = HOME_SECTIONS.slice(0, i).reverse().find(p => out.some(o => o.key === p.key));
    // The last default section (contact & booking) stays last.
    const at = i === HOME_SECTIONS.length - 1 ? out.length : prev ? out.findIndex(o => o.key === prev.key) + 1 : 0;
    out.splice(at, 0, { key: m.key, on: m.on });
    seen.add(m.key);
  });
  return [{ key: 'hero', on: true }, ...out];
};
export const defaultSections = (): HomeSection[] => cleanSections([]);

/** The sections the home page draws, in order: switched on, module on and (for upcoming ones) a renderer exists. */
export const visibleSections = (list: HomeSection[], s: FeatureSettings, has: (key: string) => boolean = () => true) =>
  list.filter(x => x.on && sectionFeatureOn(x.key, s) && (!SECTION_META.get(x.key)?.upcoming || has(x.key))).map(x => x.key);

/* ------------------------------------------------------------------ the whole setting */

export type SiteLook = {
  look: Look;
  header: HeaderSettings;
  footer: FooterSettings;
  /** The two big buttons in the hero. */
  heroButtons: ActionButton[];
  sections: HomeSection[];
  /** Which card the booking chooser shows first (highlighted). */
  bookingFirst: BookingCategory;
  chooser: Record<BookingCategory, ChooserCard>;
  /** Link to the CV / resume ('' = the built-in /Al_Amin_Resume.pdf, else print). */
  cvUrl: string;
};

const link = (id: string, kind: LinkKind, value: string, label: Tri = TRI0): MenuLink => ({ id, kind, value, label });
const btn = (action: ButtonAction, label: Tri = TRI0, show = true): ActionButton => ({ show, label, action, href: '' });

export const DEFAULT_SITE_LOOK: SiteLook = {
  look: { palette: 'brand', custom: { primary: '#d946ef', secondary: '#9333ea' }, theme: 'dark', background: 'aurora' },
  header: {
    home: true,
    links: [
      link('tutoring', 'page', 'teaching', tri('Tutoring', 'টিউটরিং', 'التدريس')),
      link('services', 'page', 'services'),
      link('portfolio', 'page', 'projects', tri('Portfolio', 'পোর্টফোলিও', 'معرض الأعمال')),
      link('blog', 'page', 'blog'),
      link('contact', 'page', 'contact'),
    ],
    book: btn('chooser'),
    call: { show: false, label: TRI0 },
    whatsapp: { show: false },
    language: { show: true },
    theme: { show: true },
    textSize: { show: true },
  },
  footer: {
    links: [
      link('about', 'page', 'about'),
      link('media', 'page', 'media'),
      link('resume', 'section', 'resume', tri('Experience & education', 'অভিজ্ঞতা ও শিক্ষা', 'الخبرة والتعليم')),
      link('testimonials', 'section', 'testimonials', tri('Testimonials', 'মতামত', 'آراء العملاء')),
      link('faq', 'section', 'faq', tri('FAQ', 'প্রশ্নোত্তর', 'الأسئلة الشائعة')),
    ],
    copyright: TRI0,
    showContact: true,
    showSocial: true,
    showCallMenu: false,
  },
  heroButtons: [btn('tutoring'), btn('service')],
  sections: defaultSections(),
  bookingFirst: 'tutoring',
  chooser: { tutoring: { title: TRI0, desc: TRI0 }, service: { title: TRI0, desc: TRI0 } },
  cvUrl: '',
};

/* ------------------------------------------------------------------ cleaning (server) and reading (site) */

const str = (v: unknown, max: number) => (typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, max) : '');
export const cleanTri = (v: any, max = LABEL_MAX): Tri => ({ en: str(v?.en, max), bn: str(v?.bn, max), ar: str(v?.ar, max) });
const bool = (v: unknown, d: boolean) => (typeof v === 'boolean' ? v : d);
const oneOf = <T extends string>(v: unknown, list: readonly T[], d: T): T => ((list as readonly string[]).includes(v as string) ? (v as T) : d);
const hex = (v: unknown, d: string) => (typeof v === 'string' && HEX.test(v) ? v.toLowerCase() : d);
const id = (v: unknown, i: number) => (typeof v === 'string' && /^[\w-]{1,24}$/.test(v) ? v : `l${i + 1}`);

const cleanLink = (v: any, i: number): MenuLink | null => {
  const kind = oneOf<LinkKind>(v?.kind, ['page', 'section', 'url'], 'page');
  const value = str(v?.value, 300);
  if (kind === 'page' && !(LINK_PAGES as readonly string[]).includes(value)) return null;
  if (kind === 'section' && !/^[\w-]{1,60}$/.test(value)) return null;
  const label = cleanTri(v?.label);
  if (kind === 'url' && (!isSafeHref(value) || !label.en)) return null;
  return { id: id(v?.id, i), kind, value, label, ...(v?.newTab === true && kind === 'url' ? { newTab: true } : {}) };
};
const cleanLinks = (v: unknown, d: MenuLink[]) => {
  if (!Array.isArray(v)) return d;
  const out: MenuLink[] = [];
  const ids = new Set<string>();
  v.slice(0, MENU_MAX * 2).forEach((x, i) => { const l = cleanLink(x, i); if (l && !ids.has(l.id) && out.length < MENU_MAX) { ids.add(l.id); out.push(l); } });
  return out;
};
const cleanButton = (v: any, d: ActionButton): ActionButton => {
  const action = oneOf(v?.action, BUTTON_ACTIONS, d.action);
  const href = str(v?.href, 300);
  // A "link" button needs a safe address; without one it falls back to the chooser.
  const okHref = isSafeHref(href);
  return { show: bool(v?.show, d.show), label: cleanTri(v?.label), action: action === 'link' && !okHref ? 'chooser' : action, href: okHref ? href : '' };
};

/** The setting as saved: every field checked and size-limited, unknown fields dropped, missing ones defaulted. */
export const cleanSiteLook = (v: any): SiteLook => {
  const d = DEFAULT_SITE_LOOK;
  const l = v?.look, h = v?.header, f = v?.footer;
  const hero = Array.isArray(v?.heroButtons) ? v.heroButtons : [];
  return {
    look: {
      palette: oneOf(l?.palette, PALETTE_IDS, d.look.palette),
      custom: { primary: hex(l?.custom?.primary, d.look.custom.primary), secondary: hex(l?.custom?.secondary, d.look.custom.secondary) },
      theme: oneOf(l?.theme, THEME_CHOICES, d.look.theme),
      background: oneOf(l?.background, BACKGROUNDS, d.look.background),
    },
    header: {
      home: bool(h?.home, d.header.home),
      links: cleanLinks(h?.links, d.header.links),
      book: cleanButton(h?.book, d.header.book),
      call: { show: bool(h?.call?.show, false), label: cleanTri(h?.call?.label) },
      whatsapp: { show: bool(h?.whatsapp?.show, false) },
      language: { show: bool(h?.language?.show, true) },
      theme: { show: bool(h?.theme?.show, true) },
      textSize: { show: bool(h?.textSize?.show, true) },
    },
    footer: {
      links: cleanLinks(f?.links, d.footer.links),
      copyright: cleanTri(f?.copyright, 160),
      showContact: bool(f?.showContact, true),
      showSocial: bool(f?.showSocial, true),
      showCallMenu: bool(f?.showCallMenu, false),
    },
    heroButtons: [0, 1].map(i => cleanButton(hero[i], d.heroButtons[i])),
    sections: Array.isArray(v?.sections) ? cleanSections(v.sections) : defaultSections(),
    bookingFirst: oneOf<BookingCategory>(v?.bookingFirst, ['tutoring', 'service'], 'tutoring'),
    chooser: {
      tutoring: { title: cleanTri(v?.chooser?.tutoring?.title), desc: cleanTri(v?.chooser?.tutoring?.desc, 140) },
      service: { title: cleanTri(v?.chooser?.service?.title), desc: cleanTri(v?.chooser?.service?.desc, 140) },
    },
    cvUrl: (() => { const u = str(v?.cvUrl, 400); return /^(https:\/\/|\/(?!\/))[^\s<>"'\\]*$/.test(u) ? u : ''; })(),
  };
};

/** The website's setting (defaults where nothing is saved). Same rules as saving, so a hand-edited value is safe too. */
export const siteLookOf = (s: { site?: unknown } | null | undefined): SiteLook => cleanSiteLook(s?.site ?? {});

/** A stored three-language text in a language ('' when empty: the caller shows the built-in text). */
export const pickTri = (t: Tri | undefined, lang: 'en' | 'bn' | 'ar') => (t?.[lang] || (lang !== 'en' ? t?.en : '') || '').trim();

/* ------------------------------------------------------------------ booking chooser */

const CATEGORY_FEATURE: Record<BookingCategory, string> = { tutoring: 'tutoring.class-bookings', service: 'services.service-bookings' };
/** Is booking of this category switched on (Modules Store)? */
export const categoryOn = (s: FeatureSettings, c: BookingCategory) => featureOn(s, CATEGORY_FEATURE[c]);
/** The active session types of one category. */
export const typesOfCategory = <T extends Pick<AppointmentType, 'active' | 'category' | 'trial' | 'id' | 'title'>>(types: T[], c: BookingCategory) =>
  types.filter(t => t.active && typeCategory(t) === c);
/**
 * The chooser's cards, in order (the owner's first choice first): only categories that are switched on and have at
 * least one active session type. One category left = no chooser, the booking list opens straight away.
 */
export const chooserCategories = (types: Pick<AppointmentType, 'active' | 'category' | 'trial' | 'id' | 'title'>[], s: FeatureSettings, first: BookingCategory = 'tutoring'): BookingCategory[] =>
  ([first, first === 'tutoring' ? 'service' : 'tutoring'] as BookingCategory[]).filter(c => categoryOn(s, c) && typesOfCategory(types, c).length > 0);

/* ------------------------------------------------------------------ call menu */

export const CALL_TYPES = ['phone', 'whatsapp', 'telegram', 'viber', 'messenger', 'email'] as const;
export type CallType = typeof CALL_TYPES[number];
export type CallItem = { type: CallType; value: string; label: Tri };
export type CallChannel = CallItem & { href: string };
export const CALL_MAX = 8;

const digits = (v: string) => v.replace(/\D/g, '');
/** The address a call-menu entry opens ('' when the value does not fit its type). */
export const callHref = (type: CallType, value: string): string => {
  const v = value.trim();
  switch (type) {
    case 'phone': return digits(v).length >= 6 ? `tel:${v.startsWith('+') ? '+' : ''}${digits(v)}` : '';
    case 'whatsapp': return digits(v).length >= 6 ? `https://wa.me/${digits(v)}` : '';
    case 'viber': return digits(v).length >= 6 ? `viber://chat?number=%2B${digits(v)}` : '';
    case 'telegram': { const u = v.replace(/^https:\/\/t\.me\//i, '').replace(/^@/, ''); return /^[\w]{4,40}$/.test(u) ? `https://t.me/${u}` : ''; }
    case 'messenger': { const u = v.replace(/^https:\/\/(m\.me|www\.facebook\.com|facebook\.com)\//i, ''); return /^[\w.]{3,60}$/.test(u) ? `https://m.me/${u}` : ''; }
    case 'email': return /^[^\s@<>"']+@[^\s@<>"']+\.[^\s@<>"']+$/.test(v) ? `mailto:${v}` : '';
  }
};
/** For saving: known types with a usable value, at most CALL_MAX. Accepts a list or { items: [...] }. */
export const cleanCallMenu = (v: any): { items: CallItem[] } => {
  const list = Array.isArray(v) ? v : Array.isArray(v?.items) ? v.items : [];
  const items: CallItem[] = [];
  for (const x of list.slice(0, CALL_MAX * 2)) {
    const type = oneOf<CallType>(x?.type, CALL_TYPES, 'phone');
    const value = str(x?.value, 120);
    if (!callHref(type, value) || items.length >= CALL_MAX) continue;
    // Older call menus (Settings → My profile) had one plain-text label
    items.push({ type, value, label: cleanTri(typeof x?.label === 'string' ? { en: x.label } : x?.label) });
  }
  return { items };
};
/** The call menu: the owner's list (Settings → Header & footer → Call menu), else the phone, WhatsApp and email of the profile. */
export const callChannelsOf = (s: { callMenu?: unknown; phone?: string; whatsapp?: string; email?: string } | null | undefined): CallChannel[] => {
  const own = cleanCallMenu(s?.callMenu).items;
  const list: CallItem[] = own.length ? own : [
    { type: 'whatsapp', value: s?.whatsapp || '', label: TRI0 },
    { type: 'phone', value: s?.phone || '', label: TRI0 },
    { type: 'email', value: s?.email || '', label: TRI0 },
  ];
  return list.map(c => ({ ...c, href: callHref(c.type, c.value) })).filter(c => c.href);
};
