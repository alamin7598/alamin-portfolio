/**
 * Tiny JSON document store with one interface and four backends, chosen by DB_DRIVER:
 *  - file      a folder on disk (LOCAL_STORE_DIR). Own server (Hostinger) and local dev. Run a single Node process.
 *  - blob      private Vercel Blob store (BLOB_READ_WRITE_TOKEN).
 *  - mysql     Hostinger MySQL / any MySQL or MariaDB (DATABASE_URL), see sql.ts.
 *  - postgres  Supabase / Neon / any Postgres (DATABASE_URL); "supabase" is accepted as an alias.
 * Without DB_DRIVER the old rule applies: LOCAL_STORE_DIR → file, else BLOB_READ_WRITE_TOKEN → blob.
 * Moving between backends: Dashboard → Backup → Download full backup, change DB_DRIVER, Restore full backup.
 */
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { createHash, randomBytes } from 'node:crypto';
import { sqlStore, type SqlKind } from './sql.js';

export type Doc<T> = { data: T; etag: string };

export class ConflictError extends Error {}
export class NotConfiguredError extends Error {}

const localDir = () => process.env.LOCAL_STORE_DIR || '';
export type Driver = 'file' | 'blob' | 'mysql' | 'postgres';
/** The backend in use, or '' when none is set up. */
export const driver = (): Driver | '' => {
  const d = String(process.env.DB_DRIVER || '').trim().toLowerCase();
  if (d === 'mysql' || d === 'mariadb') return process.env.DATABASE_URL ? 'mysql' : '';
  if (d === 'postgres' || d === 'postgresql' || d === 'supabase') return process.env.DATABASE_URL ? 'postgres' : '';
  if (d === 'file') return localDir() ? 'file' : '';
  if (d === 'blob') return process.env.BLOB_READ_WRITE_TOKEN ? 'blob' : '';
  return localDir() ? 'file' : process.env.BLOB_READ_WRITE_TOKEN ? 'blob' : '';
};
export const isConfigured = () => !!driver();
const need = () => { if (!isConfigured()) throw new NotConfiguredError('Storage is not connected'); };

const etagOf = (s: string) => createHash('sha1').update(s).digest('hex');
const safe = (p: string) => p.replace(/[^a-zA-Z0-9/_\-.:]/g, '_').replace(/\.\.+/g, '_');

/* ---------- local backend (serialised so ETag checks behave like Blob's atomic conditional writes) ---------- */
let chain: Promise<unknown> = Promise.resolve();
const serial = <T>(fn: () => Promise<T>): Promise<T> => { const run = chain.then(fn, fn); chain = run.catch(() => undefined); return run; };
const lpath = (p: string) => path.join(localDir(), safe(p).replace(/:/g, '_'));

const lget = async <T>(p: string): Promise<Doc<T> | null> => {
  try {
    const raw = await fs.readFile(lpath(p), 'utf8');
    return { data: JSON.parse(raw) as T, etag: etagOf(raw) };
  } catch (e: any) {
    if (e.code === 'ENOENT') return null;
    throw e;
  }
};
/**
 * Write to a temporary file, flush it to disk, then rename over the target. A rename is atomic, so a crash
 * or a full disk mid-write leaves the previous version intact instead of a half-written (unreadable) file.
 */
const atomicWrite = async (file: string, raw: string) => {
  const tmp = `${file}.${process.pid}.${randomBytes(4).toString('hex')}.tmp`;
  try {
    const fh = await fs.open(tmp, 'wx');
    try { await fh.writeFile(raw); await fh.sync(); } finally { await fh.close(); }
    await fs.rename(tmp, file);
  } catch (e) {
    await fs.unlink(tmp).catch(() => {});
    throw e;
  }
};
const exists = (file: string) => fs.access(file).then(() => true, () => false);

const lput = async (p: string, data: unknown, opts: { create?: boolean; ifMatch?: string }) => {
  const file = lpath(p);
  await fs.mkdir(path.dirname(file), { recursive: true });
  const raw = JSON.stringify(data);
  // Writes are serialised (see `serial`), so check-then-write cannot race inside this process.
  if (opts.create && (await exists(file))) throw new ConflictError(p);
  if (opts.ifMatch) {
    const cur = await lget(p);
    if (!cur || cur.etag !== opts.ifMatch) throw new ConflictError(p);
  }
  await atomicWrite(file, raw);
};
const ldel = async (p: string) => { try { await fs.unlink(lpath(p)); } catch (e: any) { if (e.code !== 'ENOENT') throw e; } };
const llist = async (prefix: string): Promise<string[]> => {
  const dir = lpath(prefix.endsWith('/') ? prefix : prefix + '/');
  try {
    const out: string[] = [];
    const walk = async (d: string, rel: string) => {
      for (const ent of await fs.readdir(d, { withFileTypes: true })) {
        if (ent.isDirectory()) await walk(path.join(d, ent.name), rel + ent.name + '/');
        else if (!ent.name.endsWith('.tmp')) out.push(prefix.replace(/\/?$/, '/') + rel + ent.name);
      }
    };
    await walk(dir, '');
    return out;
  } catch (e: any) {
    if (e.code === 'ENOENT') return [];
    throw e;
  }
};

/* ---------- blob backend ---------- */
const blob = async () => import('@vercel/blob');

/**
 * Always authenticate with the store's read-write token when it is set. Without it, @vercel/blob 2.x
 * prefers the deployment's OIDC token whenever BLOB_STORE_ID is also set (Vercel adds it when a store
 * is connected), and that path was refused with 403 on every read from 1 November 2026.
 */
const auth = () => (process.env.BLOB_READ_WRITE_TOKEN ? { token: process.env.BLOB_READ_WRITE_TOKEN } : {});

/**
 * get() only reports "403 Forbidden". Log what the store itself says: head() names a suspended store or an
 * access problem; if head() works, download the blob again with and without the uncached flag and log the
 * status and error text (never the content of a successful download).
 */
const explain = async (p: string, e: unknown) => {
  try {
    const { head } = await blob();
    const meta = await head(p, auth());
    const token = process.env.BLOB_READ_WRITE_TOKEN;
    for (const [label, url] of [['uncached', `${meta.url}?cache=0`], ['cached', meta.url]] as const) {
      const r = await fetch(url, token ? { headers: { authorization: `Bearer ${token}` } } : {});
      const why = r.ok ? '' : (await r.text()).replace(/\s+/g, ' ').slice(0, 300);
      console.error(`Blob download of ${p} (${label}): ${r.status} ${r.headers.get('x-vercel-error') || ''} ${why}`);
    }
  } catch (h: any) {
    console.error(`Blob read of ${p} failed: ${h?.name || 'Error'}: ${h?.message || h}`);
  }
  return e;
};

const bget = async <T>(p: string): Promise<Doc<T> | null> => {
  const { get } = await blob();
  let r: Awaited<ReturnType<typeof get>>;
  try { r = await get(p, { access: 'private', useCache: false, ...auth() }); } catch (e) { throw await explain(p, e); }
  if (!r || r.statusCode !== 200 || !r.stream) return null;
  const text = await new Response(r.stream).text();
  return { data: JSON.parse(text) as T, etag: r.blob.etag };
};

/**
 * Read a document together with an ETag that `put({ ifMatch })` accepts.
 * The ETag header of a blob download is not the one conditional writes compare against
 * (only head()/put() results are documented for ifMatch), so take it from head() before
 * and after reading the content. If both agree, nobody wrote in between and the content
 * belongs to that version.
 */
const bgetForUpdate = async <T>(p: string): Promise<Doc<T> | null> => {
  const { head, BlobNotFoundError } = await blob();
  const version = async () => {
    try { return (await head(p, auth())).etag; } catch (e) { if (e instanceof BlobNotFoundError) return null; throw e; }
  };
  for (let attempt = 0; attempt < 5; attempt++) {
    const before = await version();
    if (before === null) return null;
    const doc = await bget<T>(p);
    if (!doc) return null;
    if ((await version()) === before) return { data: doc.data, etag: before };
  }
  throw new ConflictError(p);
};
const bput = async (p: string, data: unknown, opts: { create?: boolean; ifMatch?: string }) => {
  const { put } = await blob();
  try {
    await put(p, JSON.stringify(data), {
      access: 'private',
      contentType: 'application/json',
      addRandomSuffix: false,
      allowOverwrite: !opts.create,
      ...(opts.ifMatch ? { ifMatch: opts.ifMatch } : {}),
      ...auth(),
    } as any);
  } catch (e: any) {
    const n = String(e?.name || '') + String(e?.message || '');
    if (/AlreadyExists|already exists|PreconditionFailed|precondition/i.test(n)) throw new ConflictError(p);
    throw e;
  }
};
const bdel = async (p: string) => { const { del } = await blob(); try { await del(p, auth()); } catch { /* already gone */ } };
const blist = async (prefix: string): Promise<string[]> => {
  const { list } = await blob();
  const out: string[] = [];
  let cursor: string | undefined;
  do {
    const r: any = await list({ prefix, cursor, limit: 1000, ...auth() });
    for (const b of r.blobs) out.push(b.pathname);
    cursor = r.hasMore ? r.cursor : undefined;
  } while (cursor);
  return out;
};

/* ---------- short read cache for public pages ---------- */
/**
 * Every visitor request used to read the same documents again (the site, the blog list, a month of
 * calendar days), and each read counts against the Blob plan's operation and transfer limits.
 * Public reads go through this cache for a few seconds instead. Writes from this instance clear
 * their entry at once; other instances see a change after the TTL at the latest.
 * Never use it for anything a compare-and-set update depends on (use getDocForUpdate).
 */
const memo = new Map<string, { at: number; doc: Doc<unknown> | null }>();
const MEMO_MAX = 400;
/** Bumped by every write, so a read that overlapped a write is never cached. */
const writes = new Map<string, number>();
const forget = (p: string) => { memo.delete(p); writes.set(p, (writes.get(p) || 0) + 1); };

/* ---------- SQL backends (mysql / postgres) ---------- */
const sql = () => sqlStore(driver() as SqlKind);
const sget = async <T>(p: string): Promise<Doc<T> | null> => {
  const row = await (await sql()).get(p);
  return row ? { data: JSON.parse(row.data) as T, etag: row.etag } : null;
};
const sput = async (p: string, data: unknown, opts: { create?: boolean; ifMatch?: string }) => {
  const db = await sql();
  const raw = JSON.stringify(data);
  const etag = etagOf(raw);
  if (opts.create) { if (!(await db.insert(p, raw, etag))) throw new ConflictError(p); return; }
  if (opts.ifMatch) { if (!(await db.update(p, raw, etag, opts.ifMatch))) throw new ConflictError(p); return; }
  await db.upsert(p, raw, etag);
};

/** Each backend behind one shape; file writes are serialised inside the process. */
const backend = () => {
  const d = driver();
  if (d === 'file') return {
    get: <T>(p: string) => serial(() => lget<T>(p)), getForUpdate: <T>(p: string) => serial(() => lget<T>(p)),
    put: (p: string, data: unknown, o: { create?: boolean; ifMatch?: string }) => serial(() => lput(p, data, o)),
    del: (p: string) => serial(() => ldel(p)), list: (prefix: string) => serial(() => llist(prefix)),
  };
  if (d === 'mysql' || d === 'postgres') return {
    get: sget, getForUpdate: sget, put: sput,
    del: async (p: string) => { await (await sql()).remove(p); }, list: async (prefix: string) => (await sql()).list(prefix),
  };
  return { get: bget, getForUpdate: bgetForUpdate, put: bput, del: bdel, list: blist };
};

/* ---------- public API ---------- */
export const getDoc = async <T>(p: string): Promise<Doc<T> | null> => { need(); return backend().get<T>(p); };
/** getDoc through the short cache. Returns a copy, so callers may change it freely. */
export const getDocCached = async <T>(p: string, ttlMs = 15_000): Promise<Doc<T> | null> => {
  need();
  const hit = memo.get(p);
  if (hit && Date.now() - hit.at < ttlMs) return hit.doc ? structuredClone(hit.doc as Doc<T>) : null;
  const before = writes.get(p) || 0;
  const doc = await getDoc<T>(p);
  if ((writes.get(p) || 0) === before) {
    memo.delete(p);
    memo.set(p, { at: Date.now(), doc });
    if (memo.size > MEMO_MAX) memo.delete(memo.keys().next().value as string);
  }
  return doc ? structuredClone(doc) : null;
};
/** Like getDoc, but the returned etag is safe to pass to putDoc({ ifMatch }). Use it for compare-and-set updates. */
export const getDocForUpdate = async <T>(p: string): Promise<Doc<T> | null> => { need(); return backend().getForUpdate<T>(p); };
export const putDoc = async (p: string, data: unknown, opts: { ifMatch?: string } = {}) => {
  need(); forget(p);
  try { return await backend().put(p, data, opts); } finally { forget(p); }
};
/** Create only if it does not exist yet. Throws ConflictError otherwise. */
export const createDoc = async (p: string, data: unknown) => {
  need(); forget(p);
  try { return await backend().put(p, data, { create: true }); } finally { forget(p); }
};
export const deleteDoc = async (p: string) => {
  need(); forget(p);
  try { return await backend().del(p); } finally { forget(p); }
};
export const listDocs = async (prefix: string) => { need(); return backend().list(prefix); };
