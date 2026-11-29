import { randomInt } from 'node:crypto';
import { getCookie, HttpError, type Req, type Res } from '../http.js';
import { getDoc } from '../store.js';
import { safeEqual, signToken, verifyToken } from '../auth.js';
import { loadIntegrations } from '../integrations.js';
import { sendMail } from '../mail.js';
import { listStudents } from '../students.js';
import { mutate } from '../tutoring/common.js';
import type { Student } from '../../../shared/appointments.js';
import type { PortalAccessInfo, PortalLinkInfo, TLang } from '../../../shared/portal.js';
import { PP, esc, hexId, loadPortalConfig, secret, sha } from './common.js';

/**
 * Private access to the student portal. Three ways in, all ending in the same session cookie:
 *  - a portal link the owner makes on the Students page (or one emailed after a course enrolment):
 *    /portal?t=<studentId>.<linkId>.<secret>; only a hash of the secret is stored, it expires after the set days;
 *  - a one-time code sent to the student's email (when email is set up and the setting is on);
 *  - right after a website enrolment that made a new student (api/_lib/portal/courses.ts).
 * The session cookie (pf_student: HttpOnly, SameSite=Lax so a link opened from email or WhatsApp works, Path=/) is
 * signed with the site's session secret and carries each student's access epoch: "Revoke" raises the epoch and drops
 * the links, so every device is signed out at once. It is separate from the admin cookie and can never act as one.
 */
type Link = PortalLinkInfo & { hash: string };
type Access = { studentId: string; epoch: number; createdAt: string; revokedAt?: string; lastSeenAt?: string; links: Link[] };
type AccessDoc = { access: Record<string, Access> };
const empty = (): AccessDoc => ({ access: {} });
const MAX_LINKS = 10;
const STUDENT_ID = /^st_[a-f0-9]{12}$/;

export const COOKIE = 'pf_student';
const secure = () => (process.env.INSECURE_COOKIES ? '' : '; Secure');

const loadAccessDoc = async () => (await getDoc<AccessDoc>(PP.access))?.data || empty();
const live = (l: Link, now = Date.now()) => !l.expiresAt || Date.parse(l.expiresAt) > now;
const info = (a: Access, now = Date.now()): PortalAccessInfo => ({
  studentId: a.studentId, active: !a.revokedAt, createdAt: a.createdAt, ...(a.revokedAt ? { revokedAt: a.revokedAt } : {}), ...(a.lastSeenAt ? { lastSeenAt: a.lastSeenAt } : {}),
  links: a.links.filter(l => live(l, now)).map(({ hash: _h, ...rest }) => rest),
});

export const accessOf = async (studentId: string) => (await loadAccessDoc()).access[studentId] || null;
export const accessInfo = async (studentId: string) => { const a = await accessOf(studentId); return a ? info(a) : null; };
export const listAccessInfo = async () => Object.values((await loadAccessDoc()).access).map(a => info(a));
/** May this student use the portal (access made and not revoked)? */
export const hasAccess = async (studentId: string) => { const a = await accessOf(studentId); return !!a && !a.revokedAt; };

const portalUrl = (origin: string, token: string, lang: TLang = 'en') => `${origin}/portal?t=${encodeURIComponent(token)}${lang === 'en' ? '' : `&lang=${lang}`}`;

/** Makes sure the student has a portal access record (a course enrolment does this). A revoked one stays revoked. */
export const ensureAccess = async (studentId: string) => {
  if (!STUDENT_ID.test(studentId)) throw new HttpError(400, 'Unknown student', 'bad_student');
  const now = new Date().toISOString();
  const d = await mutate<AccessDoc>(PP.access, empty, cur => (cur.access[studentId] ? cur : { access: { ...cur.access, [studentId]: { studentId, epoch: 1, createdAt: now, links: [] } } }));
  return info(d.access[studentId]);
};

/**
 * A new portal link for a student. Made by the owner it also lifts a revocation; made for a course email it never does
 * (returns null while the owner has the access revoked). Old and expired links beyond the newest ten are dropped.
 */
export const createLink = async (studentId: string, origin: string, by: 'owner' | 'course', lang: TLang = 'en'): Promise<{ url: string; link: PortalLinkInfo } | null> => {
  const st = (await listStudents()).find(s => s.id === studentId);
  if (!st) throw new HttpError(404, 'Student not found', 'not_found');
  const cfg = (await loadPortalConfig()).portal;
  const now = Date.now();
  const raw = secret(24);
  const link: Link = { id: hexId('pl', 4), hash: sha(raw), createdAt: new Date(now).toISOString(), expiresAt: cfg.linkDays ? new Date(now + cfg.linkDays * 86_400_000).toISOString() : '', by };
  let made = false;
  await mutate<AccessDoc>(PP.access, empty, cur => {
    made = false;
    const a: Access = cur.access[studentId] || { studentId, epoch: 1, createdAt: link.createdAt, links: [] };
    if (a.revokedAt && by !== 'owner') return cur;
    made = true;
    const { revokedAt: _r, ...rest } = a;
    return { access: { ...cur.access, [studentId]: { ...rest, links: [link, ...a.links.filter(l => live(l, now))].slice(0, MAX_LINKS) } } };
  });
  if (!made) return null;
  const { hash: _h, ...pub } = link;
  return { url: portalUrl(origin, `${studentId}.${link.id}.${raw}`, lang), link: pub };
};

/** Revoke: every link stops working and every signed-in device is signed out (the epoch goes up). */
export const revokeAccess = async (studentId: string) => {
  let out: Access | undefined;
  await mutate<AccessDoc>(PP.access, empty, cur => {
    const a = cur.access[studentId];
    if (!a) throw new HttpError(404, 'This student has no portal access.', 'not_found');
    out = { ...a, epoch: a.epoch + 1, links: [], revokedAt: new Date().toISOString() };
    return { access: { ...cur.access, [studentId]: out } };
  });
  return info(out!);
};

/** Removes one link (the others keep working). */
export const removeLink = async (studentId: string, linkId: string) => {
  let out: Access | undefined;
  await mutate<AccessDoc>(PP.access, empty, cur => {
    const a = cur.access[studentId];
    if (!a) throw new HttpError(404, 'This student has no portal access.', 'not_found');
    out = { ...a, links: a.links.filter(l => l.id !== linkId) };
    return { access: { ...cur.access, [studentId]: out } };
  });
  return info(out!);
};

/** A portal link → the student it opens (null: unknown, expired, revoked or the student was removed). */
export const useLink = async (token: unknown): Promise<string | null> => {
  const [sid, lid, raw] = String(token || '').slice(0, 200).split('.');
  if (!STUDENT_ID.test(sid || '') || !/^pl_[a-f0-9]{8}$/.test(lid || '') || !raw) return null;
  const a = await accessOf(sid);
  const l = a?.links.find(x => x.id === lid);
  if (!a || a.revokedAt || !l || !live(l) || !safeEqual(l.hash, sha(raw))) return null;
  if (!(await listStudents()).some(s => s.id === sid)) return null;
  const at = new Date().toISOString();
  await mutate<AccessDoc>(PP.access, empty, cur => {
    const x = cur.access[sid];
    if (!x) return cur;
    return { access: { ...cur.access, [sid]: { ...x, lastSeenAt: at, links: x.links.map(y => (y.id === lid ? { ...y, lastUsedAt: at } : y)) } } };
  }).catch(() => undefined);
  return sid;
};

/* ------------------------------------------------------------------ the session */

type SessionToken = { use: 'portal'; sid: string; eps: Record<string, number>; exp: number };
export type PortalSession = { sid: string; sids: string[] };

/** Signs the device in for these students (the first one is shown; the others share the same email). */
export const startPortalSession = async (res: Res, sids: string[], current?: string) => {
  const cfg = (await loadPortalConfig()).portal;
  const doc = await loadAccessDoc();
  const ok = sids.filter(id => doc.access[id] && !doc.access[id].revokedAt).slice(0, 10);
  if (!ok.length) throw new HttpError(403, 'This portal access was revoked.', 'revoked');
  const ttl = cfg.sessionDays * 86_400;
  const token = await signToken({ use: 'portal', sid: current && ok.includes(current) ? current : ok[0], eps: Object.fromEntries(ok.map(id => [id, doc.access[id].epoch])), exp: Math.floor(Date.now() / 1000) + ttl } satisfies SessionToken);
  res.setHeader('Set-Cookie', `${COOKIE}=${token}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${ttl}${secure()}`);
};
export const endPortalSession = (res: Res) => res.setHeader('Set-Cookie', `${COOKIE}=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0${secure()}`);

/** The signed-in student (and the others of the same email), checked against the stored epochs and the students list. */
export const readPortalSession = async (req: Req): Promise<PortalSession | null> => {
  const raw = getCookie(req, COOKIE);
  if (!raw) return null;
  const p = await verifyToken<SessionToken>(raw);
  if (!p || p.use !== 'portal' || typeof p.sid !== 'string' || !p.eps || typeof p.eps !== 'object') return null;
  const doc = await loadAccessDoc();
  const students = new Set((await listStudents()).map(s => s.id));
  const sids = Object.keys(p.eps).filter(id => { const a = doc.access[id]; return a && !a.revokedAt && a.epoch === p.eps[id] && students.has(id); });
  if (!sids.includes(p.sid)) return null;
  return { sid: p.sid, sids };
};
/** A write from the portal page: signed in, and the page's own header (a cross-site form cannot send it). */
export const requirePortalWrite = async (req: Req): Promise<PortalSession> => {
  if (req.headers['x-requested-with'] !== 'portal') throw new HttpError(403, 'Forbidden', 'csrf');
  const s = await readPortalSession(req);
  if (!s) throw new HttpError(401, 'Please sign in to your portal again.', 'unauthorized');
  return s;
};

/* ------------------------------------------------------------------ one-time email codes */

type Code = { hash: string; exp: number; tries: number; sent: number[] };
type CodesDoc = { codes: Record<string, Code> };
const CODE_TTL = 10 * 60_000;
const MAX_TRIES = 5;
const MAX_SENDS = 3; // per email in 30 minutes
const emailKey = (email: string) => sha(`portal-code:${email}`);

/** Students with this email who may use the portal. */
const studentsByEmail = async (email: string): Promise<Student[]> => {
  const doc = await loadAccessDoc();
  return (await listStudents()).filter(s => s.email && s.email === email && doc.access[s.id] && !doc.access[s.id].revokedAt);
};

const CODE_MAIL: Record<TLang, { subject: string; head: string; body: string; ignore: string }> = {
  en: { subject: 'Your sign-in code', head: 'Your portal sign-in code', body: 'Enter this code on the portal page. It works for 10 minutes.', ignore: 'If you did not ask for it, you can ignore this email.' },
  bn: { subject: 'আপনার লগইন কোড', head: 'পোর্টালে লগইনের কোড', body: 'পোর্টাল পেজে এই কোডটি লিখুন। কোডটি ১০ মিনিট কাজ করবে।', ignore: 'আপনি না চেয়ে থাকলে এই ইমেইলটি উপেক্ষা করুন।' },
  ar: { subject: 'رمز الدخول', head: 'رمز الدخول إلى البوابة', body: 'أدخل هذا الرمز في صفحة البوابة. يعمل لمدة 10 دقائق.', ignore: 'إن لم تطلبه فتجاهل هذه الرسالة.' },
};

/**
 * Sends a code when the email belongs to a student with portal access (the answer never says whether it does).
 * Returns whether a code went out (for tests and logs only).
 */
export const requestCode = async (email: string, lang: TLang, now = Date.now()): Promise<boolean> => {
  const list = await studentsByEmail(email);
  if (!list.length) return false;
  const code = String(randomInt(100000, 1000000));
  const key = emailKey(email);
  let allowed = false;
  await mutate<CodesDoc>(PP.codes, () => ({ codes: {} }), cur => {
    const codes: Record<string, Code> = {};
    for (const [k, v] of Object.entries(cur.codes)) if (v.exp > now - 30 * 60_000) codes[k] = v; // old ones go
    const prev = codes[key];
    const sent = (prev?.sent || []).filter(t => now - t < 30 * 60_000);
    allowed = sent.length < MAX_SENDS;
    if (!allowed) return { codes };
    codes[key] = { hash: sha(`${key}:${code}`), exp: now + CODE_TTL, tries: 0, sent: [...sent, now] };
    return { codes };
  });
  if (!allowed) return false;
  const m = CODE_MAIL[lang];
  return sendMail(await loadIntegrations(), email, `${m.subject}: ${code}`, `<div dir="${lang === 'ar' ? 'rtl' : 'ltr'}" style="font-family:Arial,sans-serif;max-width:480px;margin:auto;padding:24px;border:1px solid #e5e7eb;border-radius:12px">
<h2 style="margin:0 0 8px">${esc(m.head)}</h2><p>${esc(m.body)}</p><p style="font:700 32px/1 monospace;letter-spacing:6px;margin:18px 0">${code}</p><p style="color:#64748b;font-size:13px">${esc(m.ignore)}</p></div>`);
};

/** Checks a code: the students it signs in, or an error after too many wrong tries or once it expired. */
export const verifyCode = async (email: string, code: string, now = Date.now()): Promise<string[]> => {
  const key = emailKey(email);
  let ok = false;
  await mutate<CodesDoc>(PP.codes, () => ({ codes: {} }), cur => {
    const c = cur.codes[key];
    ok = false;
    if (!c || c.exp < now || c.tries >= MAX_TRIES) return cur;
    if (safeEqual(c.hash, sha(`${key}:${code}`))) { ok = true; const { [key]: _gone, ...rest } = cur.codes; return { codes: { ...rest, [key]: { ...c, hash: '', exp: 0 } } }; }
    return { codes: { ...cur.codes, [key]: { ...c, tries: c.tries + 1 } } };
  });
  if (!ok) throw new HttpError(400, 'That code is wrong or has expired. Ask for a new one.', 'bad_code');
  const list = await studentsByEmail(email);
  if (!list.length) throw new HttpError(403, 'This portal access was revoked.', 'revoked');
  const at = new Date().toISOString();
  await mutate<AccessDoc>(PP.access, empty, cur => ({ access: { ...cur.access, ...Object.fromEntries(list.filter(s => cur.access[s.id]).map(s => [s.id, { ...cur.access[s.id], lastSeenAt: at }])) } })).catch(() => undefined);
  return list.map(s => s.id);
};
