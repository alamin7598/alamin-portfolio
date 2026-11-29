/**
 * Promotions, tracking and display settings kept in the public site settings (config/site.json → settings).
 * Settings → Promotions (announcement ticker, pop-up, how reviews show), Settings → Website (languages)
 * and Settings → Integrations → Tracking (tag IDs) edit them; the public site reads them (src/components/Promotions.tsx,
 * src/components/SiteAnalytics.ts). Everything here is public by nature: nothing secret may be added.
 */
export type Tri = { en: string; bn: string; ar?: string };

export type Ticker = {
  on: boolean;
  /** One notice per line, per language. Empty Bangla/Arabic = the English line is shown. */
  text: Tri;
  /** Optional page or https link the bar opens ("/blog", "#appointment", "https://…"). */
  link: string;
  /** YYYY-MM-DD in the owner's time zone; empty = no limit. */
  from: string;
  until: string;
};
export type PopupAction = 'book' | 'whatsapp' | 'link' | 'none';
export type Popup = {
  on: boolean;
  title: Tri;
  body: Tri;
  action: PopupAction;
  link: string;
  button: Tri;
  from: string;
  until: string;
  /** Seconds after the page opens. */
  delay: number;
};
export type ReviewOrder = 'manual' | 'newest' | 'rating';
export const REVIEW_PAGES = ['home', 'teaching', 'projects'] as const;
export type ReviewPage = typeof REVIEW_PAGES[number];
export type ReviewDisplay = {
  /** Only reviews with at least this many stars are shown. */
  minRating: number;
  /** At most this many (0 = all). */
  max: number;
  order: ReviewOrder;
  hideSamples: boolean;
  /** Pages that show the reviews strip. */
  pages: ReviewPage[];
};
export type Promo = { ticker: Ticker; popup: Popup };

/** Tracking and ads tag IDs (public: they appear in the page source anyway). GA4 stays in settings.gaId. */
export type Tracking = { gtm: string; metaPixel: string; clarity: string; googleAds: string; googleAdsLabel: string };
export const TRACKING_KEYS = ['gtm', 'metaPixel', 'clarity', 'googleAds', 'googleAdsLabel'] as const;
export const TRACKING_FORMATS: Record<keyof Tracking, RegExp> = {
  gtm: /^GTM-[A-Z0-9]{4,12}$/,
  metaPixel: /^\d{8,20}$/,
  clarity: /^[a-z0-9]{6,16}$/,
  googleAds: /^AW-\d{6,14}$/,
  googleAdsLabel: /^[A-Za-z0-9_-]{4,40}$/,
};
export const isTrackingId = (k: keyof Tracking, v: unknown): v is string => typeof v === 'string' && TRACKING_FORMATS[k].test(v.trim());

/** Website languages the visitor can switch to (English is always on). */
export type SiteLangs = { bn: boolean; ar: boolean };

const tri = (): Tri => ({ en: '', bn: '', ar: '' });
export const defaultTicker: Ticker = { on: false, text: tri(), link: '', from: '', until: '' };
export const defaultPopup: Popup = { on: false, title: tri(), body: tri(), action: 'book', link: '', button: tri(), from: '', until: '', delay: 4 };
export const defaultReviewDisplay: ReviewDisplay = { minRating: 1, max: 0, order: 'manual', hideSamples: false, pages: ['home', 'teaching', 'projects'] };
export const defaultTracking: Tracking = { gtm: '', metaPixel: '', clarity: '', googleAds: '', googleAdsLabel: '' };

const str = (v: unknown, max: number) => String(typeof v === 'string' ? v : '').replace(/\r/g, '').slice(0, max);
const cleanTri = (v: any, max: number): Tri => ({ en: str(v?.en, max), bn: str(v?.bn, max), ar: str(v?.ar, max) });
const ymd = (v: unknown) => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : '');
/** A link the site may open: a page path, an in-page #section, or an http(s) address. Anything else (javascript: …) is dropped. */
export const safeLink = (v: unknown) => {
  const s = str(v, 400).trim();
  return /^(\/(?!\/)|#|https?:\/\/)/i.test(s) && !/[\s<>"]/.test(s) ? s : '';
};
const clampN = (v: unknown, lo: number, hi: number, d: number) => { const n = Number(v); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, Math.round(n))) : d; };

/** `raw`: for the editor, links are kept as typed (they are checked when saved). */
export const promoOf = (s: { promo?: any } | null | undefined, o: { raw?: boolean } = {}): Promo => {
  const p = s?.promo || {};
  const link = (v: unknown) => (o.raw ? str(v, 400) : safeLink(v));
  const t = p.ticker || {}, u = p.popup || {};
  return {
    ticker: { on: t.on === true, text: cleanTri(t.text, 1200), link: link(t.link), from: ymd(t.from), until: ymd(t.until) },
    popup: {
      on: u.on === true, title: cleanTri(u.title, 120), body: cleanTri(u.body, 800),
      action: (['book', 'whatsapp', 'link', 'none'] as PopupAction[]).includes(u.action) ? u.action : 'book',
      link: link(u.link), button: cleanTri(u.button, 40), from: ymd(u.from), until: ymd(u.until), delay: clampN(u.delay, 0, 60, 4),
    },
  };
};
export const reviewDisplayOf = (s: { reviewDisplay?: any } | null | undefined): ReviewDisplay => {
  const r = s?.reviewDisplay || {};
  return {
    minRating: clampN(r.minRating, 1, 5, 1), max: clampN(r.max, 0, 50, 0),
    order: (['manual', 'newest', 'rating'] as ReviewOrder[]).includes(r.order) ? r.order : 'manual',
    hideSamples: r.hideSamples === true,
    pages: Array.isArray(r.pages) ? REVIEW_PAGES.filter(p => r.pages.includes(p)) : [...REVIEW_PAGES],
  };
};
export const trackingOf = (s: { tracking?: any } | null | undefined): Tracking => {
  const t = s?.tracking || {};
  return Object.fromEntries(TRACKING_KEYS.map(k => [k, str(t[k], 60).trim()])) as Tracking;
};
export const siteLangsOf = (s: { siteLangs?: any } | null | undefined): SiteLangs => ({ bn: s?.siteLangs?.bn !== false, ar: s?.siteLangs?.ar !== false });
/**
 * Settings → Version: where the version history shows (each on unless switched off).
 *  - website:   the public /whats-new page and the "v0.6.0 · What's new" badge in the website footer
 *  - dashboard: the version link at the foot of the dashboard menu and its timeline page
 *  - badge:     the "new" dot next to that link after an update, until the timeline is opened
 */
export type WhatsNewDisplay = { badge: boolean; website: boolean; dashboard: boolean };
export const whatsNewOf = (s: { whatsNew?: any } | null | undefined): WhatsNewDisplay => ({
  badge: s?.whatsNew?.badge !== false, website: s?.whatsNew?.website !== false, dashboard: s?.whatsNew?.dashboard !== false,
});
/** The languages the visitor's language button cycles through. */
export const siteLangList = (s: { siteLangs?: any } | null | undefined): ('en' | 'bn' | 'ar')[] => { const l = siteLangsOf(s); return ['en', ...(l.bn ? ['bn' as const] : []), ...(l.ar ? ['ar' as const] : [])]; };

/** For site_save: the promotion, tracking and display settings, validated and size-limited. */
export const cleanPromoSettings = (s: any) => ({
  promo: promoOf(s), reviewDisplay: reviewDisplayOf(s), tracking: trackingOf(s), siteLangs: siteLangsOf(s), whatsNew: whatsNewOf(s),
});

/** Today's date (YYYY-MM-DD) in a time zone. */
export const dateIn = (tz: string, now = Date.now()) => {
  try { return new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(now)); }
  catch { return new Date(now).toISOString().slice(0, 10); }
};
/** Inside its from/until dates (both inclusive, empty = open)? */
export const inWindow = (x: { from: string; until: string }, today: string) => (!x.from || today >= x.from) && (!x.until || today <= x.until);

/** The text in a language, with English as the fallback. */
export const pickTri = (v: Tri, lang: 'en' | 'bn' | 'ar') => ((lang !== 'en' && v[lang]?.trim()) || v.en || '').trim();
/** Ticker lines for a language (one notice per line). */
export const tickerLines = (t: Ticker, lang: 'en' | 'bn' | 'ar') => pickTri(t.text, lang).split('\n').map(x => x.trim()).filter(Boolean).slice(0, 8);

/** Short stable fingerprint, so a changed pop-up shows again to visitors who closed the old one. */
export const fingerprint = (v: unknown) => {
  const s = JSON.stringify(v);
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36);
};

/** The reviews the public site shows, after Settings → Promotions → Reviews display. */
export const applyReviewDisplay = <T extends { visible: boolean; rating: number; sample?: boolean; createdAt?: string }>(list: T[], d: ReviewDisplay): T[] => {
  let out = list.filter(x => x.visible && x.rating >= d.minRating && !(d.hideSamples && x.sample));
  if (d.order === 'newest') out = out.map((x, i) => ({ x, i })).sort((a, b) => (b.x.createdAt || '').localeCompare(a.x.createdAt || '') || a.i - b.i).map(y => y.x);
  if (d.order === 'rating') out = out.map((x, i) => ({ x, i })).sort((a, b) => b.x.rating - a.x.rating || a.i - b.i).map(y => y.x);
  return d.max > 0 ? out.slice(0, d.max) : out;
};
