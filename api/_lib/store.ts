/**
 * Tiny JSON document store.
 *  - Production: private Vercel Blob store (needs BLOB_READ_WRITE_TOKEN, created by connecting a Blob store to the project).
 *  - Tests / local dev: a folder on disk when LOCAL_STORE_DIR is set.
 */
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';

export type Doc<T> = { data: T; etag: string };

export class ConflictError extends Error {}
export class NotConfiguredError extends Error {}

const localDir = () => process.env.LOCAL_STORE_DIR || '';
export const isConfigured = () => !!(localDir() || process.env.BLOB_READ_WRITE_TOKEN);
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
const lput = async (p: string, data: unknown, opts: { create?: boolean; ifMatch?: string }) => {
  const file = lpath(p);
  await fs.mkdir(path.dirname(file), { recursive: true });
  const raw = JSON.stringify(data);
  if (opts.create) {
    try { await fs.writeFile(file, raw, { flag: 'wx' }); } catch (e: any) { if (e.code === 'EEXIST') throw new ConflictError(p); throw e; }
    return;
  }
  if (opts.ifMatch) {
    const cur = await lget(p);
    if (!cur || cur.etag !== opts.ifMatch) throw new ConflictError(p);
  }
  await fs.writeFile(file, raw);
};
const ldel = async (p: string) => { try { await fs.unlink(lpath(p)); } catch (e: any) { if (e.code !== 'ENOENT') throw e; } };
const llist = async (prefix: string): Promise<string[]> => {
  const dir = lpath(prefix.endsWith('/') ? prefix : prefix + '/');
  try {
    const out: string[] = [];
    const walk = async (d: string, rel: string) => {
      for (const ent of await fs.readdir(d, { withFileTypes: true })) {
        if (ent.isDirectory()) await walk(path.join(d, ent.name), rel + ent.name + '/');
        else out.push(prefix.replace(/\/?$/, '/') + rel + ent.name);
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

const bget = async <T>(p: string): Promise<Doc<T> | null> => {
  const { get } = await blob();
  const r = await get(p, { access: 'private', useCache: false });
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
    try { return (await head(p)).etag; } catch (e) { if (e instanceof BlobNotFoundError) return null; throw e; }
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
    } as any);
  } catch (e: any) {
    const n = String(e?.name || '') + String(e?.message || '');
    if (/AlreadyExists|already exists|PreconditionFailed|precondition/i.test(n)) throw new ConflictError(p);
    throw e;
  }
};
const bdel = async (p: string) => { const { del } = await blob(); try { await del(p); } catch { /* already gone */ } };
const blist = async (prefix: string): Promise<string[]> => {
  const { list } = await blob();
  const out: string[] = [];
  let cursor: string | undefined;
  do {
    const r: any = await list({ prefix, cursor, limit: 1000 });
    for (const b of r.blobs) out.push(b.pathname);
    cursor = r.hasMore ? r.cursor : undefined;
  } while (cursor);
  return out;
};

/* ---------- public API ---------- */
export const getDoc = async <T>(p: string): Promise<Doc<T> | null> => { need(); return localDir() ? serial(() => lget<T>(p)) : bget<T>(p); };
/** Like getDoc, but the returned etag is safe to pass to putDoc({ ifMatch }). Use it for compare-and-set updates. */
export const getDocForUpdate = async <T>(p: string): Promise<Doc<T> | null> => { need(); return localDir() ? serial(() => lget<T>(p)) : bgetForUpdate<T>(p); };
export const putDoc = async (p: string, data: unknown, opts: { ifMatch?: string } = {}) => { need(); return localDir() ? serial(() => lput(p, data, opts)) : bput(p, data, opts); };
/** Create only if it does not exist yet. Throws ConflictError otherwise. */
export const createDoc = async (p: string, data: unknown) => { need(); return localDir() ? serial(() => lput(p, data, { create: true })) : bput(p, data, { create: true }); };
export const deleteDoc = async (p: string) => { need(); return localDir() ? serial(() => ldel(p)) : bdel(p); };
export const listDocs = async (prefix: string) => { need(); return localDir() ? serial(() => llist(prefix)) : blist(prefix); };
