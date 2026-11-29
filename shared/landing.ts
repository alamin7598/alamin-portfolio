/**
 * Campaign landing pages (/lp/<slug>): one page per offer, linked from ads, social posts and QR codes.
 * Shared by the dashboard editor (src/admin/landingAdmin.tsx), the API (api/_lib/landing.ts) and the
 * server-rendered page (api/_lib/landingPage.ts). Modelled on the owner's other site; the content is this site's own.
 */
export type LpLang = 'en' | 'bn' | 'ar';
export const LP_LANGS: LpLang[] = ['en', 'bn', 'ar'];
/** Text in the three site languages; an empty language falls back to English (then Bangla). */
export type L3 = { en: string; bn: string; ar: string };
export type L3List = { en: string[]; bn: string[]; ar: string[] };

export type LpStatus = 'draft' | 'published';
export type LpCtaKind = 'book' | 'whatsapp' | 'contact';
export const LP_CTA_KINDS: LpCtaKind[] = ['book', 'whatsapp', 'contact'];

export type LpSection = { id: string; heading: L3; body: L3 };
export type LpFaq = { id: string; q: L3; a: L3 };

export type LpOffer = {
  /** false = no price box on the page. */
  enabled: boolean;
  /** Small label above the price ("Launch offer"). */
  label: L3;
  /** ISO code from the billing currencies (BDT, USD, QAR …). */
  currency: string;
  /** Integer minor units (poisha, cents). 0 = "price on request" text only. */
  price: number;
  /** Price before the offer, minor units; 0 = none (no strike-through). */
  oldPrice: number;
  /** Under the price ("one-time", "per month"). */
  note: L3;
  /** ISO time the offer ends ('' = no countdown). */
  deadline: string;
  /** What the price includes, one item per line. */
  included: L3List;
};

export type LpCta = {
  /** The main button: book a session, WhatsApp click-to-chat, or the enquiry form on the page. */
  kind: LpCtaKind;
  /** Button text ('' = the built-in one for the kind). */
  label: L3;
  /** Booking type opened by "Book" ('' = the visitor picks). */
  bookType: string;
  /** Prefilled WhatsApp message ('' = a built-in greeting naming the offer). */
  waText: L3;
  /** Also show a WhatsApp button next to the main one (when a number is set). */
  showWhatsApp: boolean;
};

export type LandingPage = {
  id: string;
  slug: string;
  status: LpStatus;
  createdAt: string;
  updatedAt: string;
  /** First time it went live (kept when unpublished and published again). */
  publishedAt?: string;
  /** Short name: the badge above the headline and the name in the dashboard list. */
  title: L3;
  /** The page's one <h1>. */
  headline: L3;
  subheadline: L3;
  /** Uploaded photo (/api/gallery?id=…) or an https image. */
  hero: string;
  sections: LpSection[];
  offer: LpOffer;
  /** Linked items from the site's own content: services (content.services ids) and teaching plans (ids). */
  services: string[];
  plans: string[];
  /** Promo code appended to the booking and contact links (?promo=CODE). Upper case, '' = none. */
  promo: string;
  cta: LpCta;
  faq: LpFaq[];
  /** Ids of reviews (site testimonials) shown on the page. */
  testimonials: string[];
  seo: { title: L3; description: L3; image: string };
  /** Kept out of search engines, the sitemap and llms.txt (an ad-only page). */
  noindex: boolean;
};

/** What the dashboard list and the public lookup read. */
export type LandingSummary = Pick<LandingPage, 'id' | 'slug' | 'status' | 'title' | 'headline' | 'updatedAt' | 'publishedAt' | 'noindex' | 'promo' | 'hero'> & { deadline: string };

/** Visits and button clicks, per day (owner's timezone) and in total. */
export type LpDay = { v: number; c: number };
export type LandingStats = {
  views: number;
  clicks: Record<LpCtaKind, number>;
  days: Record<string, LpDay>;
  /** utm_source (or "direct") → visits. */
  sources: Record<string, number>;
};

export const emptyL3 = (): L3 => ({ en: '', bn: '', ar: '' });
export const emptyList = (): L3List => ({ en: [], bn: [], ar: [] });
export const emptyStats = (): LandingStats => ({ views: 0, clicks: { book: 0, whatsapp: 0, contact: 0 }, days: {}, sources: {} });

export const blankLanding = (): Omit<LandingPage, 'id' | 'createdAt' | 'updatedAt'> => ({
  slug: '', status: 'draft', title: emptyL3(), headline: emptyL3(), subheadline: emptyL3(), hero: '', sections: [],
  offer: { enabled: false, label: emptyL3(), currency: 'BDT', price: 0, oldPrice: 0, note: emptyL3(), deadline: '', included: emptyList() },
  services: [], plans: [], promo: '',
  cta: { kind: 'book', label: emptyL3(), bookType: '', waText: emptyL3(), showWhatsApp: true },
  faq: [], testimonials: [], seo: { title: emptyL3(), description: emptyL3(), image: '' }, noindex: false,
});

/** Text in a language, falling back to English, then Bangla, then Arabic. */
export const tx = (b: Partial<L3> | undefined, l: LpLang): string => {
  if (!b) return '';
  const own = (b[l] || '').trim();
  return own || (b.en || '').trim() || (b.bn || '').trim() || (b.ar || '').trim();
};
/** List in a language: its own lines, else English, then Bangla. */
export const txList = (b: Partial<L3List> | undefined, l: LpLang): string[] => {
  if (!b) return [];
  const clean = (a?: string[]) => (a || []).map(s => s.trim()).filter(Boolean);
  const own = clean(b[l]);
  return own.length ? own : clean(b.en).length ? clean(b.en) : clean(b.bn).length ? clean(b.bn) : clean(b.ar);
};

/** Lower-case letters, digits and dashes, 2–60 characters. */
export const LP_SLUG = /^[a-z0-9](?:[a-z0-9-]{0,58}[a-z0-9])?$/;
export const lpSlugify = (s: string) =>
  s.toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60).replace(/-+$/, '');
/** Promo codes: A–Z, 0–9, dash and underscore, up to 24 characters. */
export const cleanPromo = (v: unknown) => String(v ?? '').toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 24);

export const lpPath = (slug: string, l: LpLang = 'en') => `/lp/${slug}${l === 'en' ? '' : `?lang=${l}`}`;

/** Percent saved, rounded down (0 when there is no old price). */
export const savePercent = (o: Pick<LpOffer, 'price' | 'oldPrice'>) =>
  o.oldPrice > o.price && o.oldPrice > 0 ? Math.floor(((o.oldPrice - o.price) / o.oldPrice) * 100) : 0;

/** Is the offer's deadline in the past? */
export const offerEnded = (o: Pick<LpOffer, 'deadline'>, now = Date.now()) => !!o.deadline && Date.parse(o.deadline) <= now;

/** Address with UTM tags for an ad, a post or a QR code (the slug is the campaign unless one is given). */
export const utmLink = (base: string, source: string, medium: string, campaign: string) => {
  const u = new URL(base);
  if (source) u.searchParams.set('utm_source', source);
  if (medium) u.searchParams.set('utm_medium', medium);
  if (campaign) u.searchParams.set('utm_campaign', campaign);
  return u.toString();
};
