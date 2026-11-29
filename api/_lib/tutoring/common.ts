import { randomBytes } from 'node:crypto';
import { ConflictError, createDoc, getDoc, getDocForUpdate, putDoc } from '../store.js';
import { HttpError } from '../http.js';
import { loadSiteDoc, normalizeSettings } from '../booking.js';
import { featureOn } from '../../../shared/features.js';
import { cleanTutoringSettings, localDate, type L3, type TutoringSettings } from '../../../shared/tutoring.js';

/**
 * Tutoring storage helpers. Everything lives under the 'tutoring/' prefix (in the full backup), except the students
 * list, which stays at students/index.json where it always was.
 */
export const P = {
  settings: 'tutoring/settings.json',
  enquiries: 'tutoring/enquiries.json',
  programIndex: 'tutoring/programs/index.json',
  program: (id: string) => `tutoring/programs/${id}.json`,
  regs: (programId: string) => `tutoring/registrations/${programId}.json`,
  attendance: (month: string) => `tutoring/attendance/${month}.json`,
  fees: 'tutoring/fees.json',
  certs: 'tutoring/certificates.json',
  reminders: 'tutoring/reminders.json',
};

export const newId = (prefix: string, bytes = 6) => `${prefix}_${randomBytes(bytes).toString('hex')}`;
export const token = (id: string) => `${id}.${randomBytes(18).toString('base64url')}`;

/** One line of text: no control characters, single spaces, capped. */
export const clean = (v: unknown, max: number) => String(v ?? '').replace(/[\u0000-\u001F\u007F]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
/** Text that keeps its line breaks. */
export const cleanText = (v: unknown, max: number) => String(v ?? '').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').replace(/\r\n?/g, '\n').replace(/\n{3,}/g, '\n\n').trim().slice(0, max);
export const cleanL3 = (v: any, max: number, lines = false): L3 => {
  const f = lines ? cleanText : clean;
  return { en: f(v?.en, max), bn: f(v?.bn, max), ar: f(v?.ar, max) };
};
export const cleanEmail = (v: unknown) => { const e = clean(v, 120).toLowerCase(); return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e) ? e : ''; };
export const cleanPhone = (v: unknown) => clean(v, 30).replace(/[^\d+\-() ]/g, '');
export const isoOrEmpty = (v: unknown) => (typeof v === 'string' && v && Number.isFinite(Date.parse(v)) ? new Date(v).toISOString() : '');
export const okImage = (u: unknown) => { const x = clean(u, 500); return /^\/api\/gallery\?id=[a-f0-9]{24}$/.test(x) || /^https:\/\/[^\s"'<>]{4,490}$/i.test(x) ? x : ''; };

/** Compare-and-set read-modify-write with retries (CLAUDE.md §2). `fn` may throw to refuse the change. */
export const mutate = async <T>(path: string, fallback: () => T, fn: (cur: T) => T | Promise<T>): Promise<T> => {
  for (let attempt = 0; attempt < 8; attempt++) {
    const cur = await getDocForUpdate<T>(path);
    const next = await fn(cur ? structuredClone(cur.data) : fallback());
    try {
      if (cur) await putDoc(path, next, { ifMatch: cur.etag });
      else await createDoc(path, next);
      return next;
    } catch (e) {
      if (e instanceof ConflictError) { await new Promise(r => setTimeout(r, 30 + Math.random() * 110)); continue; }
      throw e;
    }
  }
  throw new HttpError(409, 'Busy, please try again.', 'busy');
};

/* ------------------------------------------------------------------ site context */

export type SiteCtx = { settings: any; tz: string; today: string; doc: any };
export const siteCtx = async (now = Date.now()): Promise<SiteCtx> => {
  const doc = (await loadSiteDoc().catch(() => null))?.data;
  const tz = normalizeSettings(doc?.appointments).timezone || 'Asia/Dhaka';
  return { settings: doc?.settings, tz, today: localDate(now, tz), doc };
};
export const partOn = (settings: unknown, part: string) => featureOn(settings as any, part);
/** Refuses a dashboard action whose part is switched off in the Modules Store. */
export const needPart = (settings: unknown, part: string) => {
  if (!partOn(settings, part)) throw new HttpError(404, 'This part is switched off in Settings → Modules.', 'module_off');
};

/* ------------------------------------------------------------------ settings */

export const loadTutoringSettings = async (): Promise<TutoringSettings> => {
  const d = await getDoc<TutoringSettings>(P.settings);
  if (d) return cleanTutoringSettings(d.data);
  // First read: fees are counted from this month on (older months were settled before), so store it once.
  const today = (await siteCtx()).today;
  const fresh = cleanTutoringSettings({}, today);
  await createDoc(P.settings, fresh).catch(() => undefined);
  return cleanTutoringSettings((await getDoc<TutoringSettings>(P.settings))?.data ?? fresh, today);
};
export const saveTutoringSettings = async (input: unknown): Promise<TutoringSettings> =>
  mutate<TutoringSettings>(P.settings, () => cleanTutoringSettings({}), cur => cleanTutoringSettings({ ...cur, ...(input as object), trackFrom: (input as any)?.trackFrom || cur.trackFrom }));
