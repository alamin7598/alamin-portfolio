import { ConflictError, createDoc, getDoc, getDocForUpdate, putDoc } from './store.js';
import { HttpError } from './http.js';
import { loadAuth } from './auth.js';

/**
 * Dashboard → Account (the avatar menu): the owner's display name, when the password was last set and the
 * addresses that signed in during the last 30 days (kept by the login lockout, api/_lib/auth.ts). The password itself
 * is changed with the existing `password_change` action.
 */
const ACCOUNT = 'private/account.json';
type AccountDoc = { displayName: string; updatedAt: string };
const MAX_NAME = 60;

const cleanName = (v: unknown) => String(v ?? '').replace(/[\u0000-\u001F\u007F<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, MAX_NAME);

/** Shows the start of an address only (enough to recognise your own network; the rest is hidden). */
export const maskIp = (ip: string) => {
  if (!ip) return '';
  if (ip.includes(':')) return `${ip.split(':').slice(0, 3).join(':')}:…`;
  const p = ip.split('.');
  return p.length === 4 ? `${p[0]}.${p[1]}.${p[2]}.×` : ip.slice(0, 12);
};

export type AccountInfo = {
  /** Empty until set here: the dashboard then shows the owner's name from the site. */
  displayName: string;
  /** When the current password was set (first setup or the last change). */
  passwordSetAt: string;
  /** Successful sign-ins of the last 30 days, newest first (one per address). */
  signIns: { at: string; ip: string; current: boolean }[];
};

export const accountInfo = async (ip = ''): Promise<AccountInfo> => {
  const [doc, auth, rate] = await Promise.all([
    getDoc<AccountDoc>(ACCOUNT), loadAuth(), getDoc<{ trusted?: { t: number; ip: string }[] }>('private/ratelimit.json'),
  ]);
  const now = Date.now();
  const signIns = (rate?.data.trusted || [])
    .filter(x => x && typeof x.t === 'number' && now - x.t < 30 * 86_400_000)
    .sort((a, b) => b.t - a.t)
    .map(x => ({ at: new Date(x.t).toISOString(), ip: maskIp(String(x.ip || '')), current: !!ip && x.ip === ip }));
  return { displayName: cleanName(doc?.data.displayName), passwordSetAt: auth?.createdAt || '', signIns };
};

export const saveDisplayName = async (raw: unknown): Promise<string> => {
  const displayName = cleanName(raw);
  if (!displayName) throw new HttpError(400, 'Enter a name.', 'bad_name');
  for (let i = 0; i < 5; i++) {
    const cur = await getDocForUpdate<AccountDoc>(ACCOUNT);
    const next: AccountDoc = { ...(cur?.data || {}), displayName, updatedAt: new Date().toISOString() };
    try {
      if (cur) await putDoc(ACCOUNT, next, { ifMatch: cur.etag }); else await createDoc(ACCOUNT, next);
      return displayName;
    } catch (e) { if (!(e instanceof ConflictError)) throw e; }
  }
  throw new HttpError(409, 'Could not save. Try again.', 'conflict');
};
