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

export const verifyPassword = async (password: string, doc: AuthDoc) => {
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

const secure = () => (process.env.INSECURE_COOKIES ? '' : '; Secure');

export const startSession = async (res: Res, epoch: number) => {
  const token = await signToken({ v: 1, epoch, exp: Math.floor(Date.now() / 1000) + TTL });
  res.setHeader('Set-Cookie', `${COOKIE}=${token}; HttpOnly; SameSite=Strict; Path=/api; Max-Age=${TTL}${secure()}`);
};
export const endSession = (res: Res) => {
  res.setHeader('Set-Cookie', `${COOKIE}=; HttpOnly; SameSite=Strict; Path=/api; Max-Age=0${secure()}`);
};

export const isAdmin = async (req: Req): Promise<boolean> => {
  const t = getCookie(req, COOKIE);
  if (!t) return false;
  const p = await verifyToken<{ epoch: number }>(t);
  if (!p) return false;
  const auth = await loadAuth();
  return !!auth && auth.epoch === p.epoch;
};

/** Throws 401 unless the caller holds a valid admin session. Mutations also need the custom header (CSRF guard). */
export const requireAdmin = async (req: Req) => {
  if (!(await isAdmin(req))) throw new HttpError(401, 'Not signed in', 'unauthorized');
  if (req.method && req.method !== 'GET' && req.headers['x-requested-with'] !== 'portfolio-admin') throw new HttpError(403, 'Forbidden', 'csrf');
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
/** A correct password: forget this address's attempts (others' stay counted) and remember it as the owner's. */
export const clearFails = async (ip = '') => {
  for (let i = 0; i < 10; i++) {
    const cur = await getDocForUpdate<RateDoc>(RATE);
    const now = Date.now();
    const fails = recentOf(cur?.data, now).filter(f => f.ip !== ip);
    const trusted = ip ? [{ t: now, ip }, ...trustedOf(cur?.data, now).filter(x => x.ip !== ip)].slice(0, 5) : trustedOf(cur?.data, now);
    try {
      if (cur) await putDoc(RATE, { fails, trusted }, { ifMatch: cur.etag }); else await createDoc(RATE, { fails, trusted });
      return;
    } catch (e) { if (!(e instanceof ConflictError)) throw e; }
  }
};
