import { randomBytes } from 'node:crypto';
import { ConflictError, createDoc, getDoc, getDocCached, getDocForUpdate, putDoc } from '../store.js';
import { HttpError } from '../http.js';
import { loadSiteDoc, normalizeSettings } from '../booking.js';
import { loadConfig } from '../billing.js';
import { featureOn } from '../../../shared/features.js';
import { cleanCommunitySettings, type CLang, type CommunitySettings } from '../../../shared/community.js';

/**
 * Community storage. Everything lives under 'community/' (in the full backup, api/_lib/backup.ts):
 *   community/settings.json                 Settings → Community
 *   community/campaigns/index.json          campaign summaries (lists, sitemap)
 *   community/campaigns/<id>.json           one campaign with its impact report
 *   community/donations/<id|general>.json   the donations of a campaign (or not tied to one)
 *   community/spending/<id>.json            a campaign's spending entries
 *   community/totals.json                   verified totals per campaign, currency and fund (rebuilt from donations)
 *   community/counter.json                  receipt numbers per series and year
 *   community/volunteers.json               volunteers and their tasks
 */
export const P = {
  settings: 'community/settings.json',
  index: 'community/campaigns/index.json',
  campaign: (id: string) => `community/campaigns/${id}.json`,
  donations: (key: string) => `community/donations/${key}.json`,
  spending: (id: string) => `community/spending/${id}.json`,
  totals: 'community/totals.json',
  counter: 'community/counter.json',
  volunteers: 'community/volunteers.json',
};
export const CAMPAIGN_ID = /^cp_[a-f0-9]{12}$/;
export const DONATION_ID = /^dn_[a-f0-9]{12}$/;
export const VOLUNTEER_ID = /^vl_[a-f0-9]{12}$/;
/** A donations document key: a campaign id or 'general'. */
export const okKey = (k: unknown): k is string => k === 'general' || CAMPAIGN_ID.test(String(k || ''));

export const newId = (prefix: string, bytes = 6) => `${prefix}_${randomBytes(bytes).toString('hex')}`;
export const rowId = (v: unknown, prefix: string) => (/^[a-z0-9_-]{1,24}$/i.test(String(v || '')) ? String(v) : `${prefix}${randomBytes(4).toString('hex')}`);
export const secret = () => randomBytes(18).toString('base64url');

/** One line of text: no control characters, single spaces, capped. */
export const clean = (v: unknown, max: number) => String(v ?? '').replace(/[\u0000-\u001F\u007F]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
/** Text that keeps its line breaks. */
export const cleanText = (v: unknown, max: number) => String(v ?? '').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').replace(/\r\n?/g, '\n').replace(/\n{3,}/g, '\n\n').trim().slice(0, max);
export const cleanTri = (v: any, max: number, lines = false) => {
  const f = lines ? cleanText : clean;
  return { en: f(v?.en, max), bn: f(v?.bn, max), ar: f(v?.ar, max) };
};
export const cleanEmail = (v: unknown) => { const e = clean(v, 120).toLowerCase(); return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e) ? e : ''; };
export const cleanPhone = (v: unknown) => clean(v, 30).replace(/[^\d+\-() ]/g, '');
export const ymd = (v: unknown) => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && new Date(`${v}T00:00:00Z`).toISOString().slice(0, 10) === v ? v : '');
/** An uploaded photo (/api/gallery?id=…) or an https link. */
export const okImage = (u: unknown) => { const x = clean(u, 500); return /^\/api\/gallery\?id=[a-f0-9]{24}$/.test(x) || /^https:\/\/[^\s"'<>]{4,490}$/i.test(x) ? x : ''; };
export const langOf = (v: unknown): CLang => (v === 'bn' || v === 'ar' ? v : 'en');
export const int = (v: unknown, lo: number, hi: number, d = 0) => { const n = Number(v); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, Math.round(n))) : d; };

/** Compare-and-set read-modify-write with retries (CLAUDE.md §2). `fn` may throw to refuse the change. */
export const mutate = async <T>(path: string, fallback: () => T, fn: (cur: T) => T | Promise<T>): Promise<T> => {
  for (let attempt = 0; attempt < 10; attempt++) {
    const cur = await getDocForUpdate<T>(path);
    const next = await fn(cur ? structuredClone(cur.data) : fallback());
    try {
      if (cur) await putDoc(path, next, { ifMatch: cur.etag });
      else await createDoc(path, next);
      return next;
    } catch (e) {
      if (e instanceof ConflictError) { await new Promise(r => setTimeout(r, 25 + Math.random() * 120)); continue; }
      throw e;
    }
  }
  throw new HttpError(409, 'Busy, please try again.', 'busy');
};

/* ------------------------------------------------------------------ site context */

export type Ctx = { settings: any; tz: string; today: string; name: string };
const localDay = (ms: number, tz: string) => {
  try { return new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(ms)); } catch { return new Date(ms).toISOString().slice(0, 10); }
};
export const siteCtx = async (now = Date.now()): Promise<Ctx> => {
  const doc = (await loadSiteDoc().catch(() => null))?.data as any;
  const tz = normalizeSettings(doc?.appointments).timezone || 'Asia/Dhaka';
  const s = doc?.settings || {};
  return { settings: s, tz, today: localDay(now, tz), name: String(s.brandName || '').trim() || String(s.profileName || '').trim() };
};
export const ownerDay = localDay;
export const partOn = (settings: unknown, part: string) => featureOn(settings as any, part);
/** Refuses an action whose part is switched off in the Modules Store. */
export const needPart = (settings: unknown, part: string) => {
  if (!partOn(settings, part)) throw new HttpError(404, 'This part is switched off in Settings → Modules.', 'module_off');
};

/* ------------------------------------------------------------------ settings */

export const loadCommunitySettings = async (cached = false): Promise<CommunitySettings> =>
  cleanCommunitySettings((cached ? await getDocCached<CommunitySettings>(P.settings, 15_000) : await getDoc<CommunitySettings>(P.settings))?.data ?? {});
export const saveCommunitySettings = async (input: unknown) =>
  mutate<CommunitySettings>(P.settings, () => cleanCommunitySettings({}), cur => cleanCommunitySettings({ ...cur, ...(input && typeof input === 'object' ? input : {}) }));

/* ------------------------------------------------------------------ how people pay */

export type PayMethod = { id: string; label: string; account: string; instructions: { en: string; bn: string } };
export type PayInfo = { methods: PayMethod[]; qr: { image: string; caption: string; label: string } | null };
/**
 * The manual ways to pay from Settings → Payments: the payment methods (bKash, bank …) and the Bangla QR that prints
 * on invoices. Always shown on the donate and status pages; online payment (when a gateway is set up) is only added.
 */
export const payInfo = async (): Promise<PayInfo> => {
  const site = (await loadSiteDoc().catch(() => null))?.data as any;
  const methods: PayMethod[] = (Array.isArray(site?.appointments?.payment?.methods) ? site.appointments.payment.methods : [])
    .filter((m: any) => m && typeof m.account === 'string' && m.account.trim())
    .map((m: any) => ({ id: clean(m.id, 40), label: clean(m.label, 60), account: clean(m.account, 200), instructions: { en: cleanText(m.instructions?.en, 400), bn: cleanText(m.instructions?.bn, 400) } }))
    .filter((m: PayMethod) => m.id && m.label);
  let qr: PayInfo['qr'] = null;
  try {
    const q = (await loadConfig()).qrs?.[0];
    if (q?.image) qr = { image: q.image, caption: clean(q.caption, 60), label: clean(q.label, 40) || 'Bangla QR' };
  } catch { /* billing not set up */ }
  return { methods, qr };
};
/** The id the QR is chosen by in the "How you paid" list. */
export const QR_METHOD = 'bangla-qr';
export const methodLabel = (info: PayInfo, id: unknown) => {
  if (id === QR_METHOD && info.qr) return info.qr.label;
  return info.methods.find(m => m.id === id)?.label || '';
};
