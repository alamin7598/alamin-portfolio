import { createHash, randomBytes } from 'node:crypto';
import { ConflictError, createDoc, getDoc, getDocForUpdate, putDoc } from '../store.js';
import { HttpError } from '../http.js';
import type { CustomRole, UserStatus } from '../../../shared/users.js';

/**
 * Users & roles: storage. Each collection is one small document under users/ (in the full backup, api/_lib/backup.ts),
 * changed with compare-and-set and retried on a conflict. Password hashes are scrypt like the owner's
 * (api/_lib/auth.ts); set-password links are stored only as a SHA-256 of the token, never the token itself.
 */
export const USERS_PATHS = {
  accounts: 'users/accounts.json',
  roles: 'users/roles.json',
  sessions: 'users/sessions.json',
  invites: 'users/invites.json',
  fails: 'users/fails.json',
  notes: 'users/worknotes.json',
} as const;
type Coll = keyof typeof USERS_PATHS;

export type SignIn = { at: string; ip: string; ok: boolean };
export type Account = {
  id: string;
  name: string;
  /** The login id (lower case). */
  email: string;
  /** Built-in role id (manager, teacher, accountant, staff) or a custom role id (r_…). */
  role: string;
  /** Linked Team member (tm_…) or ''. */
  memberId: string;
  status: UserStatus;
  /** Empty until the user sets a password through their link. */
  salt: string;
  hash: string;
  passwordSetAt: string;
  lastSignIn: string;
  /** The last sign-ins and failed attempts (newest first, at most 20; the end of the address is hidden). */
  signIns: SignIn[];
  /** The bell: when this user last marked it read. */
  seenAt: string;
  createdAt: string;
  updatedAt: string;
};
export type Session = { id: string; uid: string; createdAt: string; lastSeen: string; exp: number; ip: string; ua: string };
export type Invite = { tokenHash: string; uid: string; kind: 'invite' | 'reset'; createdAt: string; exp: number; usedAt: string };
export type FailDoc = { byEmail: Record<string, number[]> };
export type WorkNote = { id: string; assignmentId: string; uid: string; memberId: string; name: string; text: string; at: string };

const CAP: Record<Coll, number> = { accounts: 200, roles: 60, sessions: 2000, invites: 1000, fails: 1, notes: 5000 };

export const newId = (prefix: string) => `${prefix}_${randomBytes(6).toString('hex')}`;
export const sha256 = (s: string) => createHash('sha256').update(s).digest('hex');

const read = async <T>(c: Exclude<Coll, 'fails'>): Promise<T[]> => (await getDoc<{ items: T[] }>(USERS_PATHS[c]))?.data.items || [];

/** Read-modify-write one collection with compare-and-set (retried on a conflict). `fn` may throw to stop. */
export const mutate = async <T>(c: Exclude<Coll, 'fails'>, fn: (cur: T[]) => T[]): Promise<T[]> => {
  for (let attempt = 0; attempt < 10; attempt++) {
    const cur = await getDocForUpdate<{ items: T[] }>(USERS_PATHS[c]);
    const next = fn(cur?.data.items || []);
    if (next.length > CAP[c]) throw new HttpError(413, 'This list is full. Remove old entries first.', 'too_many');
    try {
      if (cur) await putDoc(USERS_PATHS[c], { items: next }, { ifMatch: cur.etag });
      else await createDoc(USERS_PATHS[c], { items: next });
      return next;
    } catch (e) {
      if (e instanceof ConflictError) { await new Promise(r => setTimeout(r, 20 + Math.random() * 80)); continue; }
      throw e;
    }
  }
  throw new HttpError(409, 'Busy, please try again.', 'busy');
};

export const listAccounts = () => read<Account>('accounts');
export const listRoles = () => read<CustomRole>('roles');
export const listSessions = () => read<Session>('sessions');
export const listInvites = () => read<Invite>('invites');
export const listNotes = () => read<WorkNote>('notes');

/** Change one account (null when it does not exist). */
export const updateAccount = async (id: string, fn: (a: Account) => Account): Promise<Account | null> => {
  let out: Account | null = null;
  await mutate<Account>('accounts', list => list.map(a => (a.id === id ? (out = fn(a)) : a)));
  return out;
};

/** Keeps live sessions only (and at most 10 per user, newest first). */
export const pruneSessions = (list: Session[], now = Date.now()) => {
  const per = new Map<string, number>();
  return list.filter(s => s.exp > now).sort((a, b) => b.createdAt.localeCompare(a.createdAt)).filter(s => {
    const n = (per.get(s.uid) || 0) + 1; per.set(s.uid, n); return n <= 10;
  });
};
export const endSessionsOf = (uid: string, keep = '') => mutate<Session>('sessions', list => pruneSessions(list).filter(s => s.uid !== uid || s.id === keep));

/* ------------------------------------------------------------------ per-account lockout */

const WINDOW = 15 * 60 * 1000;
/** The same limit as the owner's login per address (api/_lib/auth.ts MAX_FAILS). */
export const MAX_ACCOUNT_FAILS = 6;

/**
 * Counts this attempt for the email BEFORE the password is checked (compare-and-set), so parallel guesses cannot slip
 * past the limit. A correct password clears the count.
 */
export const assertAccountNotLocked = async (email: string) => {
  const key = sha256(email || '-');
  for (let i = 0; i < 20; i++) {
    const cur = await getDocForUpdate<FailDoc>(USERS_PATHS.fails);
    const now = Date.now();
    const byEmail: Record<string, number[]> = {};
    for (const [k, v] of Object.entries(cur?.data.byEmail || {})) { const f = (Array.isArray(v) ? v : []).filter(t => now - t < WINDOW); if (f.length) byEmail[k] = f; }
    const mine = byEmail[key] || [];
    if (mine.length >= MAX_ACCOUNT_FAILS) {
      const wait = Math.ceil((WINDOW - (now - mine[0])) / 60000);
      throw new HttpError(429, `Too many attempts. Try again in ${wait} minute(s).`, 'locked');
    }
    byEmail[key] = [...mine, now];
    // Never more than 500 addresses in the list (the oldest go first)
    const keys = Object.keys(byEmail);
    if (keys.length > 500) for (const k of keys.sort((a, b) => byEmail[a][byEmail[a].length - 1] - byEmail[b][byEmail[b].length - 1]).slice(0, keys.length - 500)) delete byEmail[k];
    try {
      if (cur) await putDoc(USERS_PATHS.fails, { byEmail }, { ifMatch: cur.etag }); else await createDoc(USERS_PATHS.fails, { byEmail });
      return;
    } catch (e) {
      if (!(e instanceof ConflictError)) throw e;
      await new Promise(r => setTimeout(r, 20 + Math.random() * 60));
    }
  }
  throw new HttpError(429, 'Too many attempts at once. Try again in a minute.', 'locked');
};
export const clearAccountFails = async (email: string) => {
  const key = sha256(email || '-');
  for (let i = 0; i < 10; i++) {
    const cur = await getDocForUpdate<FailDoc>(USERS_PATHS.fails);
    if (!cur?.data.byEmail?.[key]) return;
    const { [key]: _gone, ...byEmail } = cur.data.byEmail;
    try { await putDoc(USERS_PATHS.fails, { byEmail }, { ifMatch: cur.etag }); return; }
    catch (e) { if (!(e instanceof ConflictError)) throw e; }
  }
};
