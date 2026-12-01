import { scrypt, randomBytes, timingSafeEqual, createHmac } from 'node:crypto';
import { promisify } from 'node:util';
import { createDoc, getDoc, getDocForUpdate, putDoc, ConflictError } from './store.js';
import { getCookie, HttpError, type Req, type Res } from './http.js';

const scryptAsync = promisify(scrypt) as (pw: string, salt: Buffer, len: number, opts: object) => Promise<Buffer>;

export type AuthDoc = { salt: string; hash: string; epoch: number; createdAt: string };
const AUTH = 'private/auth.json';
const SECRETS = 'private/secrets.json';
const RATE = 'private/ratelimit.json';
export const COOKIE = 'pf_admin';
const TTL = 7 * 24 * 3600;

export const loadAuth = async () => (await getDoc<AuthDoc>(AUTH))?.data ?? null;

const hashWith = async (password: string, salt: Buffer) =>
  (await scryptAsync(password, salt, 64, { N: 16384, r: 8, p: 1, maxmem: 64 * 1024 * 1024 })).toString('hex');

export const setPassword = async (password: string, epoch = 1) => {
  const salt = randomBytes(16);
  const doc: AuthDoc = { salt: salt.toString('hex'), hash: await hashWith(password, salt), epoch, createdAt: new Date().toISOString() };
  await putDoc(AUTH, doc);
  return doc;
};

export const createFirstPassword = async (password: string) => {
  const salt = randomBytes(16);
  const doc: AuthDoc = { salt: salt.toString('hex'), hash: await hashWith(password, salt), epoch: 1, createdAt: new Date().toISOString() };
  await createDoc(AUTH, doc); // throws ConflictError if an admin already exists
  return doc;
};

/** A new salted scrypt hash (staff logins use the same hashing as the owner, api/_lib/users). */
export const makePasswordHash = async (password: string) => {
  const salt = randomBytes(16);
  return { salt: salt.toString('hex'), hash: await hashWith(password, salt) };
};

export const verifyPassword = async (password: string, doc: Pick<AuthDoc, 'salt' | 'hash'>) => {
  const h = Buffer.from(await hashWith(password, Buffer.from(doc.salt, 'hex')), 'hex');
  const ref = Buffer.from(doc.hash, 'hex');
  return h.length === ref.length && timingSafeEqual(h, ref);
};

export const safeEqual = (a: string, b: string) => {
  const x = Buffer.from(a); const y = Buffer.from(b);
  const len = Math.max(x.length, y.length, 1);
  const xa = Buffer.alloc(len); const ya = Buffer.alloc(len);
  x.copy(xa); y.copy(ya);
  return timingSafeEqual(xa, ya) && x.length === y.length;
};

let secretCache = '';
export const sessionSecret = async (): Promise<string> => {
  if (secretCache) return secretCache;
  const cur = await getDoc<{ sessionSecret: string }>(SECRETS);
  if (cur) return (secretCache = cur.data.sessionSecret);
  const fresh = randomBytes(32).toString('hex');
  try { await createDoc(SECRETS, { sessionSecret: fresh }); return (secretCache = fresh); }
  catch (e) {
    if (e instanceof ConflictError) { const again = await getDoc<{ sessionSecret: string }>(SECRETS); if (again) return (secretCache = again.data.sessionSecret); }
    throw e;
  }
};

const b64 = (b: Buffer | string) => Buffer.from(b).toString('base64url');

export const signToken = async (payload: Record<string, unknown>) => {
  const body = b64(JSON.stringify(payload));
  const sig = createHmac('sha256', await sessionSecret()).update(body).digest('base64url');
  return `${body}.${sig}`;
};

export const verifyToken = async <T = Record<string, any>>(token: string): Promise<T | null> => {
  const [body, sig] = (token || '').split('.');
  if (!body || !sig) return null;
  const expect = createHmac('sha256', await sessionSecret()).update(body).digest('base64url');
  if (!safeEqual(sig, expect)) return null;
  try {
    const p = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
    if (typeof p.exp === 'number' && p.exp < Date.now() / 1000) return null;
    return p as T;
  } catch { return null; }
};

/** Detects whether the client reached the app over HTTPS (including behind Cloud Run / AI Studio / Vercel / Hostinger proxies). */
export const isHttpsRequest = (req?: Req): boolean => {
  if (!req) return !process.env.INSECURE_COOKIES;
  const proto = String(req.headers?.['x-forwarded-proto'] || '').split(',')[0].trim().toLowerCase();
  if (proto === 'https') return true;
  const originHeader = String(req.headers?.origin || '').trim().toLowerCase();
  if (originHeader.startsWith('https://')) return true;
  const referer = String(req.headers?.referer || '').trim().toLowerCase();
  if (referer.startsWith('https://')) return true;
  if ((req.socket as { encrypted?: boolean } | undefined)?.encrypted) return true;
  if (proto === 'http') return false;
  return !process.env.INSECURE_COOKIES;
};

/**
 * Reads the admin/staff session token from the HttpOnly cookie first, falling back to an
 * in-memory Authorization: Bearer token when browsers block cookies inside embedded iframes.
 */
export const readSessionToken = (req: Req): string => {
  const cookie = getCookie(req, COOKIE);
  if (cookie) return cookie;
  const header = String(req.headers?.authorization || '').trim();
  const match = /^Bearer\s+([A-Za-z0-9_-]+\.[A-Za-z0-9_-]+)$/i.exec(header);
  return match ? match[1] : '';
};

/**
 * Cookie attributes for admin/staff sessions:
 * - Over HTTPS (AI Studio preview iframe, Cloud Run, Vercel, Hostinger): HttpOnly; Secure; SameSite=None; Partitioned
 *   so logins work both in embedded HTTPS iframes and first-party domains.
 * - Over plain HTTP localhost dev: HttpOnly; SameSite=Lax (browsers reject SameSite=None without Secure).
 */
export const sessionCookieFlags = (req?: Req): string =>
  isHttpsRequest(req)
    ? '; HttpOnly; Secure; SameSite=None; Partitioned'
    : '; HttpOnly; SameSite=Lax';

/**
 * Verifies CSRF defenses for cookie-authenticated mutations:
 * 1) Custom X-Requested-With: portfolio-admin header (forces CORS preflight cross-site).
 * 2) When Origin is sent by the browser, its host must match X-Forwarded-Host or Host.
 */
export const assertAdminCsrf = (req: Req) => {
  if (!req.method || req.method === 'GET' || req.method === 'HEAD') return;
  if (req.headers['x-requested-with'] !== 'portfolio-admin') throw new HttpError(403, 'Forbidden', 'csrf');
  const originHeader = String(req.headers.origin || '').trim();
  if (!originHeader) return;
  const expectedHost = String(req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0].trim().toLowerCase();
  if (!expectedHost) return;
  try {
    if (new URL(originHeader).host.toLowerCase() !== expectedHost) {
      throw new HttpError(403, 'Forbidden', 'csrf');
    }
  } catch (err) {
    if (err instanceof HttpError) throw err;
    throw new HttpError(403, 'Forbidden', 'csrf');
  }
};

/**
 * The admin session cookie lives on /api only. A second cookie (VIEW_COOKIE, the whole site) lets the signed-in owner
 * see the public pages while maintenance mode is on (api/_lib/maintenance.ts); it carries `use: 'view'`, is checked
 * like the session (signature, expiry, password epoch) and can never be used as the session itself.
 */
export const VIEW_COOKIE = 'pf_view';
export const startSession = async (res: Res, epoch: number, req?: Req): Promise<string> => {
  const exp = Math.floor(Date.now() / 1000) + TTL;
  const token = await signToken({ v: 1, epoch, exp });
  const view = await signToken({ v: 1, epoch, exp, use: 'view' });
  const flags = sessionCookieFlags(req);
  res.setHeader('Set-Cookie', [
    `${COOKIE}=${token}; Path=/api; Max-Age=${TTL}${flags}`,
    `${VIEW_COOKIE}=${view}; Path=/; Max-Age=${TTL}${flags}`,
  ]);
  return token;
};
/**
 * A staff login (api/_lib/users): the same HttpOnly session cookie on /api, holding a token with the
 * user and session id. The owner's view cookie is cleared, so a staff member never passes maintenance mode with it.
 */
export const startUserSession = async (res: Res, uid: string, sid: string, req?: Req): Promise<string> => {
  const exp = Math.floor(Date.now() / 1000) + TTL;
  const token = await signToken({ v: 1, uid, sid, exp });
  const flags = sessionCookieFlags(req);
  res.setHeader('Set-Cookie', [
    `${COOKIE}=${token}; Path=/api; Max-Age=${TTL}${flags}`,
    `${VIEW_COOKIE}=; Path=/; Max-Age=0${flags}`,
  ]);
  return token;
};
export const SESSION_TTL = TTL;
export const endSession = (res: Res, req?: Req) => {
  const flags = sessionCookieFlags(req);
  res.setHeader('Set-Cookie', [
    `${COOKIE}=; Path=/api; Max-Age=0${flags}`,
    `${VIEW_COOKIE}=; Path=/; Max-Age=0${flags}`,
  ]);
};

/** Verifies a signed, unexpired owner token of this kind (`use`) from the current password epoch. */
const validOwnerToken = async (token: string, use?: string): Promise<boolean> => {
  if (!token) return false;
  const p = await verifyToken<{ epoch: number; use?: string; uid?: unknown }>(token);
  // A staff login's token (it carries `uid`) is never the owner's session
  if (!p || p.use !== use || p.uid !== undefined) return false;
  const auth = await loadAuth();
  return !!auth && auth.epoch === p.epoch;
};

export const isAdmin = (req: Req): Promise<boolean> => validOwnerToken(readSessionToken(req));

/** The signed-in owner looking at the website (the session cookie/token on /api, or the view cookie on the pages). */
export const isAdminViewer = async (req: Req): Promise<boolean> => (await validOwnerToken(getCookie(req, VIEW_COOKIE), 'view')) || isAdmin(req);

/** Throws 401 unless the caller holds a valid admin session. Mutations also need CSRF verification. */
export const requireAdmin = async (req: Req) => {
  if (!(await isAdmin(req))) throw new HttpError(401, 'Not signed in', 'unauthorized');
  assertAdminCsrf(req);
};

/* ---------- brute-force protection ---------- */
const WINDOW = 15 * 60 * 1000;
const MAX_FAILS = 6; // per IP address in WINDOW
const MAX_GLOBAL = 30; // from all addresses together in WINDOW (slows a spread-out attack without locking the owner out at once)
type Attempt = { t: number; ip: string };
/** `trusted`: addresses that signed in correctly in the last 30 days (newest 5). */
type RateDoc = { fails: (number | Attempt)[]; trusted?: Attempt[] };
const TRUST_MS = 30 * 24 * 3600 * 1000;
const trustedOf = (doc: RateDoc | undefined, now: number) => (doc?.trusted || []).filter(x => x && x.ip && now - x.t < TRUST_MS);
const recentOf = (doc: RateDoc | undefined, now: number): Attempt[] =>
  (doc?.fails || []).map(f => (typeof f === 'number' ? { t: f, ip: '' } : f)).filter(f => f && now - f.t < WINDOW);

/**
 * Counts this attempt BEFORE the password is checked, with compare-and-set, so parallel guesses cannot slip past
 * the limit (each one is stored before scrypt runs). A correct password then calls clearFails, which forgets this
 * address's attempts.
 */
export const assertNotLocked = async (ip = '') => {
  for (let i = 0; i < 20; i++) {
    const cur = await getDocForUpdate<RateDoc>(RATE);
    const now = Date.now();
    const recent = recentOf(cur?.data, now);
    const mine = recent.filter(f => f.ip === ip);
    // The overall limit slows a spread-out attack, but must not lock the owner out: an address that signed in
    // correctly recently is held only to its own limit.
    const known = !!ip && trustedOf(cur?.data, now).some(x => x.ip === ip);
    const over = mine.length >= MAX_FAILS ? mine : recent.length >= MAX_GLOBAL && !known ? recent : null;
    if (over) {
      const wait = Math.ceil((WINDOW - (now - over[0].t)) / 60000);
      throw new HttpError(429, `Too many attempts. Try again in ${wait} minute(s).`, 'locked');
    }
    const next: RateDoc = { fails: [...recent, { t: now, ip }], trusted: trustedOf(cur?.data, now) };
    try {
      if (cur) await putDoc(RATE, next, { ifMatch: cur.etag }); else await createDoc(RATE, next);
      return;
    } catch (e) {
      if (!(e instanceof ConflictError)) throw e;
      await new Promise(r => setTimeout(r, 20 + Math.random() * 60));
    }
  }
  throw new HttpError(429, 'Too many attempts at once. Try again in a minute.', 'locked');
};
/** A wrong password or key: the attempt is already counted; just slow the caller down. */
export const recordFail = async () => { await new Promise(r => setTimeout(r, 500)); };
/**
 * A correct password: forget this address's attempts (others' stay counted) and remember it as the owner's.
 * `trust: false` (a staff login) forgets the attempts but does not add the address to the owner's trusted list.
 */
export const clearFails = async (ip = '', trust = true) => {
  for (let i = 0; i < 10; i++) {
    const cur = await getDocForUpdate<RateDoc>(RATE);
    const now = Date.now();
    const fails = recentOf(cur?.data, now).filter(f => f.ip !== ip);
    const trusted = ip && trust ? [{ t: now, ip }, ...trustedOf(cur?.data, now).filter(x => x.ip !== ip)].slice(0, 5) : trustedOf(cur?.data, now);
    try {
      if (cur) await putDoc(RATE, { fails, trusted }, { ifMatch: cur.etag }); else await createDoc(RATE, { fails, trusted });
      return;
    } catch (e) { if (!(e instanceof ConflictError)) throw e; }
  }
};
