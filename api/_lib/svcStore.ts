import { randomBytes } from 'node:crypto';
import { ConflictError, createDoc, getDocForUpdate, putDoc } from './store.js';
import { HttpError } from './http.js';
import { loadSiteDoc } from './booking.js';
import { cleanServicesSettings, type ServicesSettings } from '../../shared/services.js';

/** Small helpers shared by the Services stores (api/_lib/jobs.ts, amc.ts): ids, cleaning, compare-and-set, numbers. */
export const newId = () => randomBytes(10).toString('hex');
export const validId = (id: unknown): id is string => typeof id === 'string' && /^[a-f0-9]{16,32}$/.test(id);
export const clean = (v: unknown, max: number, lines = false) => {
  let t = String(v ?? '').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '');
  t = lines ? t.replace(/\r\n?/g, '\n') : t.replace(/\s+/g, ' ');
  return t.trim().slice(0, max);
};
export const int = (v: unknown, min: number, max: number, d = 0) => { const n = Math.round(Number(v)); return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : d; };
/** https links, or a photo uploaded to this site (/api/gallery?id=…). */
export const cleanUrl = (v: unknown) => { const s = clean(v, 500); return /^(https:\/\/[^\s<>"]+|\/api\/gallery\?id=[a-f0-9]+)$/.test(s) ? s : ''; };

/** Compare-and-set update with retries (same pattern as the rest of the store). */
export const casUpdate = async <T>(path: string, fallback: T, fn: (cur: T) => T): Promise<T> => {
  for (let attempt = 0; attempt < 8; attempt++) {
    const cur = await getDocForUpdate<T>(path);
    const next = fn(cur ? structuredClone(cur.data) : structuredClone(fallback));
    try {
      if (cur) await putDoc(path, next, { ifMatch: cur.etag });
      else await createDoc(path, next);
      return next;
    } catch (e) {
      if (e instanceof ConflictError) { await new Promise(r => setTimeout(r, 30 + Math.random() * 100)); continue; }
      throw e;
    }
  }
  throw new HttpError(409, 'Busy, please try again.', 'busy');
};

/** Change an existing record with compare-and-set; 404 when it does not exist. */
export const casMutate = async <T>(path: string, fn: (cur: T) => T | Promise<T>): Promise<T> => {
  for (let attempt = 0; attempt < 8; attempt++) {
    const cur = await getDocForUpdate<T>(path);
    if (!cur) throw new HttpError(404, 'Not found', 'not_found');
    const next = await fn(structuredClone(cur.data));
    try { await putDoc(path, next, { ifMatch: cur.etag }); return next; }
    catch (e) { if (e instanceof ConflictError) { await new Promise(r => setTimeout(r, 30 + Math.random() * 100)); continue; } throw e; }
  }
  throw new HttpError(409, 'Busy, please try again.', 'busy');
};

/** PREFIX-2026-0001 from a counter document (compare-and-set, so two requests never get the same number). */
export const nextNumber = async (counters: string, prefix: string, now = Date.now()) => {
  const year = new Date(now).getUTCFullYear();
  const c = await casUpdate<Record<string, number>>(counters, {}, cur => ({ ...cur, [year]: (cur[year] || 0) + 1 }));
  return `${prefix}-${year}-${String(c[year]).padStart(4, '0')}`;
};

/** Settings → Services (job stages, AMC defaults) and the whole site settings, read fresh. */
export const loadServicesSettings = async (): Promise<{ services: ServicesSettings; settings: any }> => {
  const settings = (await loadSiteDoc().catch(() => null))?.data?.settings || {};
  return { services: cleanServicesSettings(settings.services), settings };
};
