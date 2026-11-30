/**
 * Pure payload sanitization and validation helpers for Firebase Firestore documents.
 * Kept free of Firebase SDK imports so all bounds and sanitization invariants can be
 * directly unit-tested with node:test against firebase-blueprint.json & firestore.rules.
 */

export const DOC_ID_RE = /^[a-zA-Z0-9_-]{1,128}$/;

export const LIMITS = {
  brandName: 120,
  label: 120,
  appVersion: 32,
  settingsKeys: 80,
  projects: 200,
  testimonials: 200,
  categories: 50,
  contentKeys: 60,
  appointmentsKeys: 40,
  snapshotKeys: 20,
} as const;

const PRIVATE_SETTINGS_KEYS = new Set(['sky', 'notify', 'setup']);
const PRIVATE_APPOINTMENT_KEYS = new Set(['staticLink']);

/** Recursively removes undefined values (which Firestore rejects) while preserving Maps and Lists. */
export function stripUndefined<T>(value: T): T {
  if (Array.isArray(value)) {
    return value
      .filter((item) => item !== undefined)
      .map((item) => stripUndefined(item)) as unknown as T;
  }
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v !== undefined) out[k] = stripUndefined(v);
    }
    return out as T;
  }
  return value;
}

function capObjectKeys(
  obj: unknown,
  maxKeys: number,
  omitKeys: Set<string> = new Set(),
): Record<string, unknown> {
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return {};
  const out: Record<string, unknown> = {};
  let count = 0;
  for (const [k, v] of Object.entries(obj as Record<string, unknown>)) {
    if (v === undefined || omitKeys.has(k)) continue;
    if (count >= maxKeys) break;
    out[k] = stripUndefined(v);
    count++;
  }
  return out;
}

function capObjectList(arr: unknown, maxItems: number): Record<string, unknown>[] {
  if (!Array.isArray(arr)) return [];
  const out: Record<string, unknown>[] = [];
  for (const item of arr) {
    if (out.length >= maxItems) break;
    if (item && typeof item === 'object' && !Array.isArray(item)) {
      out.push(stripUndefined(item as Record<string, unknown>));
    }
  }
  return out;
}

function cleanText(v: unknown, maxLen: number, fallback: string): string {
  const s = String(v ?? '')
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
  return s || fallback;
}

export interface SiteLikeDoc {
  version?: number;
  settings?: Record<string, unknown>;
  projects?: unknown[];
  testimonials?: unknown[];
  categories?: unknown[];
  content?: Record<string, unknown>;
  appointments?: Record<string, unknown>;
}

export interface SanitizedPublicConfigPayload {
  version: 1;
  brandName: string;
  updatedBy: string;
  settings: Record<string, unknown>;
  projects: Record<string, unknown>[];
  testimonials: Record<string, unknown>[];
  categories: Record<string, unknown>[];
  content: Record<string, unknown>;
  appointments: Record<string, unknown>;
}

/**
 * Produces a strictly sanitized, bounded native-Map payload matching
 * firebase-blueprint.json (PublicSiteConfig) and firestore.rules (isValidPublicConfig).
 */
export function sanitizePublicSitePayload(
  siteDoc: SiteLikeDoc,
  updatedBy: string,
): SanitizedPublicConfigPayload {
  const uid = String(updatedBy || '').trim();
  if (!DOC_ID_RE.test(uid)) {
    throw new Error('Invalid administrator UID for Firestore write.');
  }
  const settings = capObjectKeys(siteDoc.settings, LIMITS.settingsKeys, PRIVATE_SETTINGS_KEYS);
  const brandName = cleanText(settings.brandName, LIMITS.brandName, 'Al Amin');
  const appointments = capObjectKeys(siteDoc.appointments, LIMITS.appointmentsKeys, PRIVATE_APPOINTMENT_KEYS);

  return {
    version: 1,
    brandName,
    updatedBy: uid,
    settings,
    projects: capObjectList(siteDoc.projects, LIMITS.projects),
    testimonials: capObjectList(siteDoc.testimonials, LIMITS.testimonials),
    categories: capObjectList(siteDoc.categories, LIMITS.categories),
    content: capObjectKeys(siteDoc.content, LIMITS.contentKeys),
    appointments,
  };
}

export interface SanitizedCloudBackupPayload {
  ownerId: string;
  label: string;
  appVersion: string;
  siteSnapshot: Record<string, unknown>;
}

/**
 * Produces a strictly bounded native-Map payload matching
 * firebase-blueprint.json (CloudBackup) and firestore.rules (isValidCloudBackup).
 */
export function buildCloudBackupPayload(
  label: string,
  appVersion: string,
  siteDoc: SiteLikeDoc,
  ownerId: string,
): SanitizedCloudBackupPayload {
  const uid = String(ownerId || '').trim();
  if (!DOC_ID_RE.test(uid)) {
    throw new Error('Invalid owner UID for cloud backup.');
  }
  const cleanLabel = cleanText(label, LIMITS.label, `Snapshot ${new Date().toISOString().slice(0, 16)}`);
  const cleanVersion = cleanText(appVersion, LIMITS.appVersion, '0.7.0');
  const siteSnapshot = capObjectKeys(
    {
      version: 1,
      settings: siteDoc.settings || {},
      projects: Array.isArray(siteDoc.projects) ? siteDoc.projects : [],
      testimonials: Array.isArray(siteDoc.testimonials) ? siteDoc.testimonials : [],
      categories: Array.isArray(siteDoc.categories) ? siteDoc.categories : [],
      content: siteDoc.content || {},
      appointments: siteDoc.appointments || {},
    },
    LIMITS.snapshotKeys,
  );

  return {
    ownerId: uid,
    label: cleanLabel,
    appVersion: cleanVersion,
    siteSnapshot,
  };
}

/** Generates a valid Firestore document ID matching ^[a-zA-Z0-9_-]{1,128}$. */
export function makeBackupDocId(nowMs = Date.now(), suffix?: string): string {
  const rand = (suffix || Math.random().toString(36).slice(2, 10)).replace(/[^a-zA-Z0-9]/g, '').slice(0, 12) || 'snap';
  return `bk_${Math.max(0, Math.floor(nowMs))}_${rand}`;
}
