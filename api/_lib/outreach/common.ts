/**
 * Shared server pieces of the newsletter and the website assistant: settings (outreach/settings.json), compare-and-set
 * updates, the hashed visitor address, whether email sending is set up, the site's name and the owner's address.
 * Everything this area stores lives under outreach/ (included in full backups, api/_lib/backup.ts).
 */
import { createHash, randomBytes } from 'node:crypto';
import { ConflictError, createDoc, getDoc, getDocCached, getDocForUpdate, putDoc } from '../store.js';
import { HttpError } from '../http.js';
import { loadIntegrations } from '../integrations.js';
import { cleanAssistantSettings, cleanNewsletterSettings, cleanOutreachSettings, DEFAULT_OUTREACH, type OutreachSettings } from '../../../shared/outreach.js';

export const SETTINGS = 'outreach/settings.json';
const SALT = 'outreach/salt.json';

export const newId = (prefix: string, bytes = 9) => `${prefix}${randomBytes(bytes).toString('hex')}`;
export const newToken = () => randomBytes(24).toString('hex');
export const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));

/**
 * Read-modify-write with compare-and-set: `fn` gets the current value (or `blank` when the document is new) and
 * returns the new one. Retried on a conflict, so two requests at once never lose a change.
 */
export const casUpdate = async <T>(path: string, blank: T, fn: (cur: T) => T | Promise<T>): Promise<T> => {
  for (let attempt = 0; attempt < 10; attempt++) {
    const cur = await getDocForUpdate<T>(path);
    const next = await fn(cur ? cur.data : structuredClone(blank));
    try {
      if (cur) await putDoc(path, next, { ifMatch: cur.etag });
      else await createDoc(path, next);
      return next;
    } catch (e) {
      if (e instanceof ConflictError) { await sleep(30 + Math.random() * 120); continue; }
      throw e;
    }
  }
  throw new HttpError(409, 'Busy, please try again.', 'busy');
};

export const loadOutreachSettings = async (fresh = false): Promise<OutreachSettings> => {
  const doc = fresh ? await getDoc<OutreachSettings>(SETTINGS) : await getDocCached<OutreachSettings>(SETTINGS, 10_000);
  return doc ? cleanOutreachSettings(doc.data) : structuredClone(DEFAULT_OUTREACH);
};
export const saveNewsletterSettings = (v: unknown) =>
  casUpdate<OutreachSettings>(SETTINGS, structuredClone(DEFAULT_OUTREACH), cur => {
    const c = cleanOutreachSettings(cur);
    return { ...c, newsletter: cleanNewsletterSettings(v, c.newsletter) };
  });
export const saveAssistantSettings = (v: unknown) =>
  casUpdate<OutreachSettings>(SETTINGS, structuredClone(DEFAULT_OUTREACH), cur => ({ ...cleanOutreachSettings(cur), assistant: cleanAssistantSettings(v) }));

/** A random salt made once per site, so a stored address hash cannot be reversed by trying every address. */
let saltMemo = '';
const salt = async () => {
  if (saltMemo) return saltMemo;
  const cur = await getDoc<{ salt: string }>(SALT);
  if (cur?.data.salt) return (saltMemo = cur.data.salt);
  const s = randomBytes(16).toString('hex');
  try { await createDoc(SALT, { salt: s }); return (saltMemo = s); } catch (e) {
    if (e instanceof ConflictError) return (saltMemo = (await getDoc<{ salt: string }>(SALT))!.data.salt);
    throw e;
  }
};
export const hashIp = async (ip: string) => createHash('sha256').update(`${await salt()}|${ip}`).digest('hex').slice(0, 24);

/** Email is set up (Settings → Integrations → Email: a Resend key and a From address). */
export const mailConfig = async () => {
  const i = await loadIntegrations().catch(() => ({} as Awaited<ReturnType<typeof loadIntegrations>>));
  const r = i.resend;
  return r?.apiKey && r.from ? { apiKey: r.apiKey, from: r.from } : null;
};
export const mailReady = async () => !!(await mailConfig());

/** The bare address inside "Name <address>". */
export const addressOf = (from: string) => (from.match(/<([^>]+)>/)?.[1] || from).trim();

type SiteSettingsLite = { brandName?: string; profileName?: string; email?: string; whatsapp?: string; phone?: string };
export const siteSettingsOf = (settings: unknown) => (settings || {}) as SiteSettingsLite;
export const siteName = (settings: unknown) => {
  const s = siteSettingsOf(settings);
  return String(s.brandName || '').trim() || String(s.profileName || '').trim() || 'Al Amin';
};
/** The site's own settings document (the same short cache the public pages use). */
export const loadSiteSettings = async (): Promise<SiteSettingsLite> =>
  ((await getDocCached<{ settings?: SiteSettingsLite }>('config/site.json', 10_000).catch(() => null))?.data.settings) || {};

/** Today's date in UTC (daily limits reset at midnight UTC). */
export const today = (now = Date.now()) => new Date(now).toISOString().slice(0, 10);
