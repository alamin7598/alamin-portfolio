/**
 * Knowledge storage. Everything lives under 'knowledge/' (in the full backup, api/_lib/backup.ts):
 *   knowledge/settings.json                   Settings → Knowledge
 *   knowledge/<kind>/index.json               { items: summaries } for lists (books, series, lectures, events,
 *   knowledge/<kind>/<id>.json                invitations, questions) and one document per item with its long texts
 * Every read-modify-write goes through getDocForUpdate + putDoc({ ifMatch }) with retries (CLAUDE.md §2).
 */
import { randomBytes } from 'node:crypto';
import { ConflictError, createDoc, deleteDoc, getDoc, getDocForUpdate, putDoc } from '../store.js';
import { HttpError } from '../http.js';
import { loadSiteDoc, normalizeSettings } from '../booking.js';
import { featureOn } from '../../../shared/features.js';
import { cleanKnowledgeSettings, type KnowledgeSettings } from '../../../shared/knowledge.js';

export const newId = (prefix: string) => `${prefix}_${randomBytes(6).toString('hex')}`;
export const ID_RE = /^[a-z]{1,4}_[a-f0-9]{12}$/;

/** Compare-and-set read-modify-write with retries. `fn` may throw to refuse the change. */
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

export type Kind = 'books' | 'series' | 'lectures' | 'events' | 'invitations' | 'questions';
const indexPath = (k: Kind) => `knowledge/${k}/index.json`;
const itemPath = (k: Kind, id: string) => `knowledge/${k}/${id}.json`;
/** At most this many items of a kind (the index stays one small document). */
export const LIMITS: Record<Kind, number> = { books: 300, series: 200, lectures: 3000, events: 1000, invitations: 2000, questions: 5000 };

type Index<S> = { items: S[] };

/**
 * One kind of item: a list document of summaries (what the lists need) plus one document per item (everything).
 * `summary` drops the long texts.
 */
export const collection = <T extends { id: string }, S extends { id: string }>(kind: Kind, summary: (t: T) => S) => ({
  kind,
  list: async (): Promise<S[]> => (await getDoc<Index<S>>(indexPath(kind)))?.data.items || [],
  get: async (id: string): Promise<T | null> => (ID_RE.test(id) ? (await getDoc<T>(itemPath(kind, id)))?.data ?? null : null),
  /** Saves the item and its summary. `check` sees the other summaries (to refuse a duplicate address …). */
  save: async (item: T, check?: (others: S[]) => void): Promise<T> => {
    await mutate<Index<S>>(indexPath(kind), () => ({ items: [] }), cur => {
      const others = cur.items.filter(x => x.id !== item.id);
      check?.(others);
      if (others.length === cur.items.length && others.length >= LIMITS[kind]) throw new HttpError(400, 'The list is full. Delete old items first.', 'full');
      return { items: [...others, summary(item)] };
    });
    await putDoc(itemPath(kind, item.id), item);
    return item;
  },
  /** Changes one item with compare-and-set on its own document, then refreshes its summary. */
  update: async (id: string, fn: (t: T) => T | Promise<T>): Promise<T> => {
    if (!ID_RE.test(id)) throw new HttpError(404, 'Not found', 'not_found');
    let next: T | null = null;
    for (let attempt = 0; attempt < 8 && !next; attempt++) {
      const cur = await getDocForUpdate<T>(itemPath(kind, id));
      if (!cur) throw new HttpError(404, 'Not found', 'not_found');
      const changed = await fn(structuredClone(cur.data));
      try { await putDoc(itemPath(kind, id), changed, { ifMatch: cur.etag }); next = changed; }
      catch (e) { if (!(e instanceof ConflictError)) throw e; await new Promise(r => setTimeout(r, 30 + Math.random() * 110)); }
    }
    if (!next) throw new HttpError(409, 'Busy, please try again.', 'busy');
    const done = next;
    await mutate<Index<S>>(indexPath(kind), () => ({ items: [] }), cur => ({ items: [...cur.items.filter(x => x.id !== id), summary(done)] }));
    return done;
  },
  remove: async (id: string) => {
    if (!ID_RE.test(id)) throw new HttpError(404, 'Not found', 'not_found');
    await mutate<Index<S>>(indexPath(kind), () => ({ items: [] }), cur => ({ items: cur.items.filter(x => x.id !== id) }));
    await deleteDoc(itemPath(kind, id)).catch(() => undefined);
  },
});

/* ------------------------------------------------------------------ settings and site context */

const SETTINGS = 'knowledge/settings.json';
export const loadKnowledgeSettings = async (): Promise<KnowledgeSettings> => cleanKnowledgeSettings((await getDoc(SETTINGS))?.data ?? {});
/** Saves only the keys sent (each Settings section sends its own), on top of what is stored. */
export const saveKnowledgeSettings = async (patch: unknown): Promise<KnowledgeSettings> => {
  const p = patch && typeof patch === 'object' ? patch as Record<string, unknown> : {};
  const keys = ['intro', 'qaOpen', 'qaNote', 'categories', 'inviteOpen', 'inviteNote'];
  const picked = Object.fromEntries(Object.entries(p).filter(([k]) => keys.includes(k)));
  return mutate<KnowledgeSettings>(SETTINGS, () => cleanKnowledgeSettings({}), cur => {
    const merged: any = { ...cur, ...picked };
    if (picked.intro && typeof picked.intro === 'object') merged.intro = { ...cur.intro, ...(picked.intro as object) };
    return cleanKnowledgeSettings(merged);
  });
};

export type SiteCtx = { settings: any; tz: string; name: string };
/** The site settings (module switches), the owner's timezone and the name shown on the pages. */
export const siteCtx = async (): Promise<SiteCtx> => {
  const doc = (await loadSiteDoc().catch(() => null))?.data as any;
  const s = doc?.settings || {};
  const name = String(s.brandName || '').trim() || String(s.profileName || '').trim() || 'Al Amin';
  return { settings: s, tz: normalizeSettings(doc?.appointments).timezone || 'Asia/Dhaka', name };
};
export const partOn = (settings: unknown, part: string) => featureOn(settings as any, part);
/** Refuses a dashboard action whose part is switched off in the Modules Store. */
export const needPart = (settings: unknown, part: string) => {
  if (!partOn(settings, part)) throw new HttpError(404, 'This part is switched off in Settings → Modules.', 'module_off');
};
