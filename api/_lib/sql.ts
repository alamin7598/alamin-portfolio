/**
 * SQL backends for the JSON document store (api/_lib/store.ts):
 *  - DB_DRIVER=mysql     Hostinger MySQL / MariaDB / any MySQL. DATABASE_URL=mysql://user:pass@host:3306/dbname
 *  - DB_DRIVER=postgres  Supabase / Neon / any Postgres (alias: supabase). DATABASE_URL=postgresql://user:pass@host:port/db
 *
 * One table holds every document (path → JSON text + ETag). It is created on first use.
 * Compare-and-set works like the file and Blob backends: an update with ifMatch only succeeds when the
 * stored ETag still matches, otherwise ConflictError, so two saves at once never overwrite each other.
 * On Postgres the table lives in its own schema ("portfolio") with row-level security switched on, so
 * Supabase's public REST API (anon key) cannot read it; only this server's database user can.
 */
import { createHash } from 'node:crypto';

export type SqlKind = 'mysql' | 'postgres';
type Row = { data: string; etag: string };
export type SqlStore = {
  get(path: string): Promise<Row | null>;
  insert(path: string, data: string, etag: string): Promise<boolean>; // false = already exists
  update(path: string, data: string, etag: string, ifMatch?: string): Promise<boolean>; // false = ETag mismatch / missing
  upsert(path: string, data: string, etag: string): Promise<void>;
  remove(path: string): Promise<void>;
  list(prefix: string): Promise<string[]>;
};

export const etagOf = (s: string) => createHash('sha1').update(s).digest('hex');
const likePrefix = (prefix: string) => prefix.replace(/[\\%_]/g, c => '\\' + c) + '%';

const url = () => {
  const u = String(process.env.DATABASE_URL || '').trim();
  if (!u) throw new Error('DATABASE_URL is not set');
  return u;
};

/**
 * Setup failed (no rights to create the table, wrong database …): close this pool before the error goes up.
 * The next request retries with a new pool, so an unclosed one would leave its connections open each time.
 */
const closeOnFailure = async <T>(pool: { end(): Promise<unknown> }, setup: () => Promise<T>) => {
  try { return await setup(); } catch (e) { await pool.end().catch(() => {}); throw e; }
};

/* ---------------- MySQL / MariaDB ---------------- */
const mysqlStore = async (): Promise<SqlStore> => {
  const mysql = await import('mysql2/promise');
  const pool = mysql.createPool({ uri: url(), connectionLimit: 4, charset: 'utf8mb4', supportBigNumbers: true });
  await closeOnFailure(pool, () => pool.query(`CREATE TABLE IF NOT EXISTS documents (
    path VARCHAR(255) CHARACTER SET ascii COLLATE ascii_bin NOT NULL PRIMARY KEY,
    data LONGTEXT CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
    etag CHAR(40) CHARACTER SET ascii NOT NULL,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
  ) ENGINE=InnoDB`));
  const q = async (sql: string, params: unknown[]) => (await pool.query(sql, params))[0] as any;
  return {
    async get(p) { const rows = await q('SELECT data, etag FROM documents WHERE path = ?', [p]); return rows[0] || null; },
    async insert(p, d, e) {
      try { await q('INSERT INTO documents (path, data, etag) VALUES (?, ?, ?)', [p, d, e]); return true; }
      catch (err: any) { if (err?.code === 'ER_DUP_ENTRY') return false; throw err; }
    },
    async update(p, d, e, ifMatch) {
      const r = ifMatch === undefined
        ? await q('UPDATE documents SET data = ?, etag = ? WHERE path = ?', [d, e, p])
        : await q('UPDATE documents SET data = ?, etag = ? WHERE path = ? AND etag = ?', [d, e, p, ifMatch]);
      return r.affectedRows > 0;
    },
    async upsert(p, d, e) { await q('INSERT INTO documents (path, data, etag) VALUES (?, ?, ?) ON DUPLICATE KEY UPDATE data = VALUES(data), etag = VALUES(etag)', [p, d, e]); },
    async remove(p) { await q('DELETE FROM documents WHERE path = ?', [p]); },
    async list(prefix) { return (await q("SELECT path FROM documents WHERE path LIKE ? ESCAPE '\\\\' ORDER BY path", [likePrefix(prefix)])).map((r: any) => r.path); },
  };
};

/* ---------------- Postgres (Supabase, Neon …) ---------------- */
const postgresStore = async (): Promise<SqlStore> => {
  const { default: pg } = await import('pg');
  const u = url();
  const local = /@(localhost|127\.0\.0\.1)(:|\/)/.test(u);
  // Hosted Postgres needs TLS. The server certificate is checked when DATABASE_CA_CERT holds the provider's CA
  // (Supabase: Project Settings → Database → SSL certificate) or the URL asks for sslmode=verify-full; without either,
  // the connection is encrypted but not verified (Supabase's chain is not in Node's store), and a warning is logged once.
  const ca = (process.env.DATABASE_CA_CERT || '').replace(/\\n/g, '\n').trim();
  const verify = !!ca || /sslmode=verify-full/.test(u);
  if (!local && !verify && !/sslmode=disable/.test(u)) console.warn('Postgres: TLS certificate not verified. Set DATABASE_CA_CERT to verify it.');
  // pg's own sslmode handling would override the ssl option below, so the parameter is removed (all of them).
  const plain = (() => { try { const x = new URL(u); x.searchParams.delete('sslmode'); return x.toString(); } catch { return u; } })();
  const pool = new pg.Pool({ connectionString: plain, max: 3, ssl: local || /sslmode=disable/.test(u) ? false : verify ? { rejectUnauthorized: true, ...(ca ? { ca } : {}) } : { rejectUnauthorized: false } });
  await closeOnFailure(pool, () => pool.query(`CREATE SCHEMA IF NOT EXISTS portfolio;
    CREATE TABLE IF NOT EXISTS portfolio.documents (
      path TEXT PRIMARY KEY,
      data TEXT NOT NULL,
      etag TEXT NOT NULL,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );
    ALTER TABLE portfolio.documents ENABLE ROW LEVEL SECURITY;`));
  const q = async (sql: string, params: unknown[]) => pool.query(sql, params);
  return {
    async get(p) { const r = await q('SELECT data, etag FROM portfolio.documents WHERE path = $1', [p]); return r.rows[0] || null; },
    async insert(p, d, e) {
      const r = await q('INSERT INTO portfolio.documents (path, data, etag) VALUES ($1, $2, $3) ON CONFLICT (path) DO NOTHING', [p, d, e]);
      return (r.rowCount || 0) > 0;
    },
    async update(p, d, e, ifMatch) {
      const r = ifMatch === undefined
        ? await q('UPDATE portfolio.documents SET data = $2, etag = $3, updated_at = now() WHERE path = $1', [p, d, e])
        : await q('UPDATE portfolio.documents SET data = $2, etag = $3, updated_at = now() WHERE path = $1 AND etag = $4', [p, d, e, ifMatch]);
      return (r.rowCount || 0) > 0;
    },
    async upsert(p, d, e) { await q('INSERT INTO portfolio.documents (path, data, etag) VALUES ($1, $2, $3) ON CONFLICT (path) DO UPDATE SET data = EXCLUDED.data, etag = EXCLUDED.etag, updated_at = now()', [p, d, e]); },
    async remove(p) { await q('DELETE FROM portfolio.documents WHERE path = $1', [p]); },
    async list(prefix) { return (await q("SELECT path FROM portfolio.documents WHERE path LIKE $1 ESCAPE '\\' ORDER BY path", [likePrefix(prefix)])).rows.map((r: any) => r.path); },
  };
};

/** One connection pool per process, created on first use (a failed start is retried on the next request). */
let ready: Promise<SqlStore> | null = null;
export const sqlStore = (kind: SqlKind) => {
  ready ??= (kind === 'mysql' ? mysqlStore() : postgresStore()).catch(e => { ready = null; throw e; });
  return ready;
};
