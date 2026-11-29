import { HttpError } from './http.js';
import { getDoc, listDocs, putDoc } from './store.js';

/**
 * Full backup: every stored document (site content, blog posts, bookings, students, leads, pending reviews,
 * uploaded photos, calendar holds, admin login and integration keys). The dashboard reads it in small
 * batches (responses stay far below the platform's size limit) and saves one JSON file in the browser.
 * The same file restores everything, e.g. when moving from Vercel Blob to the Hostinger file store.
 */
export const BACKUP_PREFIXES = ['config/', 'blog/', 'landing/', 'bookings/', 'students/', 'leads/', 'billing/', 'reviews/', 'gallery/', 'locks/', 'private/', 'audit/', 'pages/', 'team/', 'jobs/', 'amc/', 'tutoring/', 'connect/', 'outreach/', 'users/', 'knowledge/', 'shop/', 'portal/', 'courses/', 'community/'] as const;

/** Rebuilt by each server on its own (a restored session key would sign the owner out mid-restore). */
const SKIP = new Set(['private/secrets.json', 'private/ratelimit.json', 'private/backup-meta.json',
  // Users & roles: sign-in attempts, live sessions and set-password links are never restored (an old backup must not bring back an ended session or a used link)
  'users/fails.json', 'users/sessions.json', 'users/invites.json']);

/** When the owner last downloaded a full backup (kept out of backups so a restore never rewinds it). */
const META = 'private/backup-meta.json';
type BackupMeta = { lastAt: string; items: number };
export const backupMeta = async (): Promise<BackupMeta | null> => (await getDoc<BackupMeta>(META))?.data ?? null;
export const markBackup = async (items: unknown) => {
  const meta: BackupMeta = { lastAt: new Date().toISOString(), items: Math.max(0, Math.min(1e6, Number(items) || 0)) };
  await putDoc(META, meta);
  return meta;
};
/** Written last: restoring the login replaces the current password with the one in the file. */
const AUTH = 'private/auth.json';

const validPath = (p: unknown): p is string =>
  typeof p === 'string' && p.length < 200 && /^[a-z]+\/[A-Za-z0-9/_\-.:]+\.json$/.test(p) && !p.includes('..')
  && BACKUP_PREFIXES.some(x => p.startsWith(x)) && !SKIP.has(p);

export const backupList = async () => {
  const all: string[] = [];
  for (const prefix of BACKUP_PREFIXES) all.push(...(await listDocs(prefix)));
  const paths = [...new Set(all)].filter(validPath).sort((a, b) => Number(a === AUTH) - Number(b === AUTH) || a.localeCompare(b));
  return { paths };
};

export const backupRead = async (paths: unknown) => {
  if (!Array.isArray(paths) || paths.length > 25) throw new HttpError(400, 'Ask for at most 25 documents at a time.', 'bad_paths');
  const docs: Record<string, unknown> = {};
  for (const p of paths) {
    if (!validPath(p)) throw new HttpError(400, `Not a backup path: ${String(p).slice(0, 80)}`, 'bad_path');
    const d = await getDoc(p);
    if (d) docs[p] = d.data;
  }
  return { docs };
};

export const backupWrite = async (docs: unknown) => {
  if (!docs || typeof docs !== 'object' || Array.isArray(docs)) throw new HttpError(400, 'Invalid backup data', 'bad_docs');
  const entries = Object.entries(docs as Record<string, unknown>);
  if (entries.length > 25) throw new HttpError(400, 'Send at most 25 documents at a time.', 'bad_docs');
  for (const [p, data] of entries) {
    if (!validPath(p)) throw new HttpError(400, `Not a backup path: ${String(p).slice(0, 80)}`, 'bad_path');
    if (data === null || typeof data !== 'object') throw new HttpError(400, `Empty document: ${p.slice(0, 80)}`, 'bad_doc');
    if (p === AUTH) {
      const a = data as Record<string, unknown>;
      if (typeof a.salt !== 'string' || typeof a.hash !== 'string' || !Number.isInteger(a.epoch)) throw new HttpError(400, 'The login in this file is damaged; it was not restored.', 'bad_auth');
    }
  }
  // Login last, so a failure part-way never leaves the owner locked out with half the data.
  entries.sort(([a], [b]) => Number(a === AUTH) - Number(b === AUTH));
  for (const [p, data] of entries) await putDoc(p, data);
  return { written: entries.length };
};
