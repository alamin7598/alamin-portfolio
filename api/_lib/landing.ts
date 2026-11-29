import { randomBytes } from 'node:crypto';
import { ConflictError, createDoc, deleteDoc, getDoc, getDocCached, getDocForUpdate, putDoc } from './store.js';
import { HttpError } from './http.js';
import { DEFAULT_CURRENCIES } from '../../shared/billing.js';
import {
  LP_CTA_KINDS, LP_SLUG, blankLanding, cleanPromo, emptyStats, lpSlugify,
  type L3, type L3List, type LandingPage, type LandingStats, type LandingSummary, type LpCtaKind,
} from '../../shared/landing.js';

/**
 * Landing pages are stored one per document, plus a small index the dashboard list, the public lookup by slug,
 * the sitemap and llms.txt read in one request (like the blog). Visits and clicks live in their own small
 * document per page, so counting never touches the page itself.
 */
const INDEX = 'landing/index.json';
const pagePath = (id: string) => `landing/pages/${id}.json`;
const statsPath = (id: string) => `landing/stats/${id}.json`;
const ID = /^lp_[a-f0-9]{12}$/;
const MAX_PAGES = 200;
type Index = { pages: LandingSummary[] };

const clean = (v: unknown, max: number) => String(v ?? '').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim().slice(0, max);
const line = (v: unknown, max: number) => clean(v, max).replace(/\s+/g, ' ');
const l3 = (v: any, max: number, multi = false): L3 => {
  const f = multi ? clean : line;
  return { en: f(v?.en, max), bn: f(v?.bn, max), ar: f(v?.ar, max) };
};
const list3 = (v: any, items: number, max: number): L3List => {
  const one = (a: unknown) => (Array.isArray(a) ? a : typeof a === 'string' ? a.split('\n') : []).map(x => line(x, max)).filter(Boolean).slice(0, items);
  return { en: one(v?.en), bn: one(v?.bn), ar: one(v?.ar) };
};
const ids = (v: unknown, n: number) => [...new Set((Array.isArray(v) ? v : []).map(x => line(x, 60)).filter(x => /^[A-Za-z0-9_.:-]{1,60}$/.test(x)))].slice(0, n);
const int = (v: unknown, max: number) => { const n = Math.round(Number(v)); return Number.isFinite(n) ? Math.min(max, Math.max(0, n)) : 0; };
const rowId = (v: unknown, i: number) => { const s = line(v, 24); return /^[A-Za-z0-9_-]{1,24}$/.test(s) ? s : `r${i + 1}`; };
/** An uploaded photo or an https image (never javascript:, data: or another site's http). */
export const okImage = (u: string) => !u || /^\/api\/gallery\?id=[a-f0-9]{24}$/.test(u) || /^https:\/\/[^\s"'<>]{4,500}$/i.test(u);

/**
 * Everything the dashboard sends goes through here: lengths are capped, unknown fields dropped,
 * links and codes checked. Returns the page without id/dates (the caller adds them).
 */
export const sanitizeLanding = (input: any): Omit<LandingPage, 'id' | 'createdAt' | 'updatedAt' | 'publishedAt'> => {
  const b = blankLanding();
  const hero = clean(input?.hero, 500);
  if (!okImage(hero)) throw new HttpError(400, 'The hero image must be an uploaded photo or an https link.', 'bad_image');
  const ogImage = clean(input?.seo?.image, 500);
  if (!okImage(ogImage)) throw new HttpError(400, 'The share image must be an uploaded photo or an https link.', 'bad_image');
  const o = input?.offer || {};
  const deadline = Date.parse(String(o.deadline || '')) ? new Date(String(o.deadline)).toISOString() : '';
  const currency = DEFAULT_CURRENCIES.some(c => c.code === o.currency) ? String(o.currency) : 'BDT';
  const c = input?.cta || {};
  const kind: LpCtaKind = LP_CTA_KINDS.includes(c.kind) ? c.kind : 'book';
  const page = {
    ...b,
    slug: lpSlugify(line(input?.slug, 80)),
    status: input?.status === 'published' ? 'published' as const : 'draft' as const,
    title: l3(input?.title, 80),
    headline: l3(input?.headline, 140),
    subheadline: l3(input?.subheadline, 320, true),
    hero,
    sections: (Array.isArray(input?.sections) ? input.sections : []).slice(0, 12)
      .map((s: any, i: number) => ({ id: rowId(s?.id, i), heading: l3(s?.heading, 120), body: l3(s?.body, 6000, true) })),
    offer: {
      enabled: !!o.enabled,
      label: l3(o.label, 60),
      currency,
      price: int(o.price, 1e12),
      oldPrice: int(o.oldPrice, 1e12),
      note: l3(o.note, 80),
      deadline,
      included: list3(o.included, 20, 160),
    },
    services: ids(input?.services, 12),
    plans: ids(input?.plans, 12),
    promo: cleanPromo(input?.promo),
    cta: {
      kind,
      label: l3(c.label, 40),
      bookType: /^[a-z0-9-]{1,40}$/.test(String(c.bookType || '')) ? String(c.bookType) : '',
      waText: l3(c.waText, 400, true),
      showWhatsApp: c.showWhatsApp !== false,
    },
    faq: (Array.isArray(input?.faq) ? input.faq : []).slice(0, 20)
      .map((f: any, i: number) => ({ id: rowId(f?.id, i), q: l3(f?.q, 200), a: l3(f?.a, 1500, true) })),
    testimonials: ids(input?.testimonials, 12),
    seo: { title: l3(input?.seo?.title, 70), description: l3(input?.seo?.description, 170), image: ogImage },
    noindex: !!input?.noindex,
  };
  // Empty rows the editor left behind are dropped.
  page.sections = page.sections.filter((s: { heading: L3; body: L3 }) => [s.heading, s.body].some(x => x.en || x.bn || x.ar));
  page.faq = page.faq.filter((f: { q: L3; a: L3 }) => [f.q, f.a].some(x => x.en || x.bn || x.ar));
  return page;
};

const summary = (p: LandingPage): LandingSummary => ({
  id: p.id, slug: p.slug, status: p.status, title: p.title, headline: p.headline, updatedAt: p.updatedAt,
  ...(p.publishedAt ? { publishedAt: p.publishedAt } : {}), noindex: p.noindex, promo: p.promo, hero: p.hero, deadline: p.offer.enabled ? p.offer.deadline : '',
});

export const loadLandingIndex = async (): Promise<LandingSummary[]> => (await getDoc<Index>(INDEX))?.data.pages || [];
/** Visitor-facing reads share a short cache (like the blog); the dashboard uses the fresh ones. */
export const loadPublicLandingIndex = async (): Promise<LandingSummary[]> => (await getDocCached<Index>(INDEX, 15_000))?.data.pages || [];
export const loadLanding = async (id: string): Promise<LandingPage | null> => (ID.test(id) ? (await getDoc<LandingPage>(pagePath(id)))?.data ?? null : null);
const loadLandingCached = async (id: string): Promise<LandingPage | null> => (ID.test(id) ? (await getDocCached<LandingPage>(pagePath(id), 15_000))?.data ?? null : null);

/** A page by its address. Drafts only with `drafts` (the signed-in owner's preview). */
export const landingBySlug = async (slug: string, opts: { drafts?: boolean; fresh?: boolean } = {}): Promise<LandingPage | null> => {
  const s = String(slug || '').toLowerCase();
  if (!LP_SLUG.test(s)) return null;
  const hit = (await (opts.fresh ? loadLandingIndex() : loadPublicLandingIndex())).find(p => p.slug === s);
  if (!hit || (hit.status !== 'published' && !opts.drafts)) return null;
  const page = await (opts.fresh ? loadLanding(hit.id) : loadLandingCached(hit.id));
  return page && (page.status === 'published' || opts.drafts) ? page : null;
};

/** Published pages for the sitemap and llms.txt (noindex ones left out). */
export const listedLandingPages = async (): Promise<LandingSummary[]> =>
  (await loadPublicLandingIndex()).filter(p => p.status === 'published' && !p.noindex);

/** Compare-and-set update of the index so two saves at once never drop a page. */
const updateIndex = async (fn: (pages: LandingSummary[]) => LandingSummary[]) => {
  for (let attempt = 0; attempt < 8; attempt++) {
    const cur = await getDocForUpdate<Index>(INDEX);
    const pages = fn(cur?.data.pages || []).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    try {
      if (cur) await putDoc(INDEX, { pages }, { ifMatch: cur.etag });
      else await createDoc(INDEX, { pages });
      return pages;
    } catch (e) {
      if (e instanceof ConflictError) { await new Promise(r => setTimeout(r, 40 + Math.random() * 120)); continue; }
      throw e;
    }
  }
  throw new HttpError(409, 'Busy, please try again.', 'busy');
};

/** A free address: the wanted one, or the same with -2, -3 … */
export const freeSlug = (want: string, taken: Set<string>) => {
  const base = want || 'offer';
  let slug = base;
  for (let n = 2; taken.has(slug); n++) slug = `${base.slice(0, 55).replace(/-+$/, '')}-${n}`;
  return slug;
};

/** Validate and store. `input.id` updates that page; otherwise a new one (a draft unless published on purpose). */
export const saveLanding = async (input: any): Promise<LandingPage> => {
  const now = new Date().toISOString();
  const existing = input?.id ? await loadLanding(String(input.id)) : null;
  if (input?.id && !existing) throw new HttpError(404, 'Landing page not found', 'not_found');
  const clean = sanitizeLanding(input);
  if (!clean.headline.en && !clean.headline.bn && !clean.headline.ar) throw new HttpError(400, 'Write a headline first.', 'no_headline');
  const index = await loadLandingIndex();
  if (!existing && index.length >= MAX_PAGES) throw new HttpError(400, 'You have reached the limit of 200 landing pages. Delete old ones first.', 'too_many');
  const taken = new Set(index.filter(p => p.id !== existing?.id).map(p => p.slug));
  const wanted = clean.slug || lpSlugify(clean.title.en || clean.headline.en) || existing?.slug || '';
  const slug = freeSlug(wanted, taken);
  const page: LandingPage = {
    ...clean,
    slug,
    id: existing?.id || `lp_${randomBytes(6).toString('hex')}`,
    createdAt: existing?.createdAt || now,
    updatedAt: now,
    ...(existing?.publishedAt || clean.status === 'published' ? { publishedAt: existing?.publishedAt || now } : {}),
  };
  if (JSON.stringify(page).length > 400_000) throw new HttpError(413, 'This page is too large.', 'too_large');
  await putDoc(pagePath(page.id), page);
  await updateIndex(pages => [...pages.filter(p => p.id !== page.id), summary(page)]);
  return page;
};

/** A copy to change for another campaign: a draft at a new address, with no visits. */
export const duplicateLanding = async (id: string): Promise<LandingPage> => {
  const src = await loadLanding(id);
  if (!src) throw new HttpError(404, 'Landing page not found', 'not_found');
  const { id: _id, createdAt: _c, updatedAt: _u, publishedAt: _p, ...rest } = src;
  return saveLanding({ ...rest, status: 'draft', slug: `${src.slug.replace(/-copy(-\d+)?$/, '').slice(0, 50)}-copy` });
};

export const removeLanding = async (id: string) => {
  if (!ID.test(id) || !(await loadLandingIndex()).some(p => p.id === id)) throw new HttpError(404, 'Landing page not found', 'not_found');
  // Off the list first: if deleting the files then fails, nothing visible is left behind.
  await updateIndex(pages => pages.filter(p => p.id !== id));
  await deleteDoc(pagePath(id));
  await deleteDoc(statsPath(id));
};

/* ---------- visits and clicks ---------- */

const KEEP_DAYS = 120;
/** The day in the owner's timezone (the booking timezone; Dhaka when unset or invalid). */
export const dayKey = (at: Date, tz = 'Asia/Dhaka') => {
  try { return new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(at); }
  catch { return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Dhaka', year: 'numeric', month: '2-digit', day: '2-digit' }).format(at); }
};
const SOURCE = /^[a-z0-9_.-]{1,32}$/;

export const loadStats = async (id: string): Promise<LandingStats> => {
  const d = ID.test(id) ? (await getDoc<LandingStats>(statsPath(id)))?.data : null;
  const e = emptyStats();
  return d ? { ...e, ...d, clicks: { ...e.clicks, ...(d.clicks || {}) } } : e;
};

/** Count one visit or one button click (public, rate-limited by the caller). Unknown events are ignored. */
export const recordHit = async (id: string, event: string, source: string, tz?: string, now = new Date()) => {
  const isView = event === 'view';
  if (!ID.test(id) || (!isView && !LP_CTA_KINDS.includes(event as LpCtaKind))) return;
  const day = dayKey(now, tz);
  const oldest = dayKey(new Date(now.getTime() - KEEP_DAYS * 86_400_000), tz);
  for (let attempt = 0; attempt < 6; attempt++) {
    const cur = await getDocForUpdate<LandingStats>(statsPath(id));
    const s: LandingStats = cur ? { ...emptyStats(), ...cur.data, clicks: { ...emptyStats().clicks, ...(cur.data.clicks || {}) } } : emptyStats();
    const days = Object.fromEntries(Object.entries(s.days || {}).filter(([k]) => k >= oldest));
    const d = days[day] || { v: 0, c: 0 };
    if (isView) {
      s.views += 1;
      d.v += 1;
      const src = SOURCE.test(source) ? source : 'direct';
      const sources = { ...(s.sources || {}) };
      // At most 40 named sources; the rest are counted together.
      const key = src in sources || Object.keys(sources).length < 40 ? src : 'other';
      sources[key] = (sources[key] || 0) + 1;
      s.sources = sources;
    } else {
      s.clicks[event as LpCtaKind] += 1;
      d.c += 1;
    }
    days[day] = d;
    s.days = days;
    try {
      if (cur) await putDoc(statsPath(id), s, { ifMatch: cur.etag });
      else await createDoc(statsPath(id), s);
      return;
    } catch (e) {
      if (e instanceof ConflictError) { await new Promise(r => setTimeout(r, 30 + Math.random() * 90)); continue; }
      throw e;
    }
  }
  // Very busy: dropping one count is better than failing the visitor's page.
};

/** For the dashboard list: each page with its totals and the last 30 days. */
export const listWithStats = async (tz?: string) => {
  const pages = await loadLandingIndex();
  const today = new Date();
  const last = Array.from({ length: 30 }, (_, i) => dayKey(new Date(today.getTime() - (29 - i) * 86_400_000), tz));
  const stats = await Promise.all(pages.map(p => loadStats(p.id)));
  return pages.map((p, i) => {
    const s = stats[i];
    return {
      ...p,
      stats: {
        views: s.views,
        clicks: s.clicks,
        days: last.map(d => ({ day: d, v: s.days[d]?.v || 0, c: s.days[d]?.c || 0 })),
        sources: Object.entries(s.sources).sort((a, b) => b[1] - a[1]).slice(0, 8),
      },
    };
  });
};
