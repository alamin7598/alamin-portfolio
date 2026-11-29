/**
 * Tutoring (shared by the dashboard, the API and the public program pages): enquiries, programs & seminars,
 * registrations, attendance, monthly fees and certificates. Types and pure rules only — storage lives in
 * api/_lib/tutoring/*, screens in src/admin/tutoring/*.
 *
 * Money is integer minor units (shared/billing.ts); dates are 'YYYY-MM-DD' in the owner's timezone, moments are UTC ISO.
 */
import type { Student, StudentPause } from './appointments.js';

export type L3 = { en: string; bn: string; ar: string };
export type TLang = 'en' | 'bn' | 'ar';
export const T_LANGS: TLang[] = ['en', 'bn', 'ar'];
export const emptyL3 = (): L3 => ({ en: '', bn: '', ar: '' });
/** Text in a language, else English, else whatever exists. */
export const l3 = (b: Partial<L3> | undefined, l: TLang = 'en') => {
  if (!b) return '';
  return (b[l] || '').trim() || (b.en || '').trim() || (b.bn || '').trim() || (b.ar || '').trim();
};

/* ------------------------------------------------------------------ time */

const dtf = new Map<string, Intl.DateTimeFormat>();
const partsOf = (ms: number, tz: string) => {
  let f = dtf.get(tz);
  if (!f) {
    try { f = new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', weekday: 'short' }); }
    catch { f = new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', weekday: 'short' }); }
    dtf.set(tz, f);
  }
  const p: Record<string, string> = {};
  for (const x of f.formatToParts(new Date(ms))) if (x.type !== 'literal') p[x.type] = x.value;
  return p;
};
const offsetMs = (ms: number, tz: string) => {
  const p = partsOf(ms, tz);
  return Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour % 24, +p.minute, +p.second) - Math.floor(ms / 1000) * 1000;
};
/** Wall-clock date + time in `tz` → UTC ms. */
export const zonedToUtc = (date: string, time: string, tz: string) => {
  const [y, m, d] = date.split('-').map(Number);
  const [hh, mm] = (time || '00:00').split(':').map(Number);
  const guess = Date.UTC(y, m - 1, d, hh || 0, mm || 0);
  return guess - offsetMs(guess - offsetMs(guess, tz), tz);
};
/** UTC ms → 'YYYY-MM-DD' and 'HH:MM' in `tz`. */
export const localDate = (ms: number, tz: string) => { const p = partsOf(ms, tz); return `${p.year}-${p.month}-${p.day}`; };
export const localTime = (ms: number, tz: string) => { const p = partsOf(ms, tz); return `${p.hour.padStart(2, '0').replace('24', '00')}:${p.minute}`; };
export const isYmd = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(`${v}T00:00:00Z`));
export const isYm = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(v);
export const isHm = (v: unknown): v is string => typeof v === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(v);
export const addDays = (ymd: string, n: number) => new Date(Date.parse(`${ymd}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
export const daysBetween = (from: string, to: string) => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
export const weekday = (ymd: string) => new Date(`${ymd}T00:00:00Z`).getUTCDay();
export const daysInMonth = (ym: string) => new Date(Date.UTC(+ym.slice(0, 4), +ym.slice(5, 7), 0)).getUTCDate();
export const addMonths = (ym: string, n: number) => { const d = new Date(Date.UTC(+ym.slice(0, 4), +ym.slice(5, 7) - 1 + n, 1)); return d.toISOString().slice(0, 7); };
/** Months from `from` to `to` inclusive ('YYYY-MM'), at most `max`. */
export const monthsBetween = (from: string, to: string, max = 120) => {
  const out: string[] = [];
  for (let m = from; m <= to && out.length < max; m = addMonths(m, 1)) out.push(m);
  return out;
};
/** The Sunday-first week that holds `ymd`: its 7 dates. */
export const weekOf = (ymd: string) => { const s = addDays(ymd, -weekday(ymd)); return Array.from({ length: 7 }, (_, i) => addDays(s, i)); };

/* ------------------------------------------------------------------ settings */

export type FeeReminderRules = {
  on: boolean;
  /** Days before the fee day (0 = none). */
  beforeDays: number;
  onDue: boolean;
  /** Repeat an overdue reminder every N days (0 = never), at most `overdueMax` times. */
  overdueEvery: number;
  overdueMax: number;
  email: boolean;
  whatsapp: boolean;
};
export type CertTemplate = 'classic' | 'modern' | 'minimal';
export const CERT_TEMPLATES: CertTemplate[] = ['classic', 'modern', 'minimal'];

export type TutoringSettings = {
  /** Billing currency code for monthly fees (BDT, USD, QAR …). */
  currency: string;
  /** Day of the month a monthly fee is due (1–28). */
  feeDay: number;
  /** A fee counts as overdue this many days after its fee day. */
  overdueAfter: number;
  /** Fees are counted from this month on ('YYYY-MM'): older months were settled before this system. */
  trackFrom: string;
  feeReminders: FeeReminderRules;
  attendance: { makeup: boolean; parentReport: boolean };
  programs: { seats: number; waitlist: boolean; dayBefore: boolean; beforeSession: boolean; beforeMinutes: number; holdHours: number };
  certificates: { template: CertTemplate; lang: TLang; signerName: string; signerTitle: string; signature: string; org: string; threshold: number };
};

export const defaultTutoringSettings = (today = new Date().toISOString().slice(0, 10)): TutoringSettings => ({
  currency: 'BDT', feeDay: 5, overdueAfter: 5, trackFrom: today.slice(0, 7),
  feeReminders: { on: true, beforeDays: 2, onDue: true, overdueEvery: 7, overdueMax: 3, email: true, whatsapp: true },
  attendance: { makeup: true, parentReport: true },
  programs: { seats: 30, waitlist: true, dayBefore: true, beforeSession: true, beforeMinutes: 60, holdHours: 48 },
  certificates: { template: 'classic', lang: 'en', signerName: '', signerTitle: '', signature: '', org: '', threshold: 75 },
});

const n = (v: unknown, lo: number, hi: number, d: number) => { const x = Number(v); return Number.isFinite(x) ? Math.min(hi, Math.max(lo, Math.round(x))) : d; };
const s = (v: unknown, max: number) => String(v ?? '').replace(/[\u0000-\u001F\u007F]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
const okImage = (u: unknown) => { const x = s(u, 500); return /^\/api\/gallery\?id=[a-f0-9]{24}$/.test(x) || /^https:\/\/[^\s"'<>]{4,490}$/i.test(x) ? x : ''; };

export const cleanTutoringSettings = (v: any, today?: string): TutoringSettings => {
  const d = defaultTutoringSettings(today);
  const r = v?.feeReminders || {};
  const p = v?.programs || {};
  const c = v?.certificates || {};
  return {
    currency: /^[A-Z]{3}$/.test(String(v?.currency || '')) ? v.currency : d.currency,
    feeDay: n(v?.feeDay, 1, 28, d.feeDay),
    overdueAfter: n(v?.overdueAfter, 0, 60, d.overdueAfter),
    trackFrom: isYm(v?.trackFrom) ? v.trackFrom : d.trackFrom,
    feeReminders: {
      on: r.on !== false, beforeDays: n(r.beforeDays, 0, 15, d.feeReminders.beforeDays), onDue: r.onDue !== false,
      overdueEvery: n(r.overdueEvery, 0, 30, d.feeReminders.overdueEvery), overdueMax: n(r.overdueMax, 0, 10, d.feeReminders.overdueMax),
      email: r.email !== false, whatsapp: r.whatsapp !== false,
    },
    attendance: { makeup: v?.attendance?.makeup !== false, parentReport: v?.attendance?.parentReport !== false },
    programs: {
      seats: n(p.seats, 0, 100_000, d.programs.seats), waitlist: p.waitlist !== false, dayBefore: p.dayBefore !== false, beforeSession: p.beforeSession !== false,
      beforeMinutes: n(p.beforeMinutes, 10, 24 * 60, d.programs.beforeMinutes), holdHours: n(p.holdHours, 1, 24 * 14, d.programs.holdHours),
    },
    certificates: {
      template: CERT_TEMPLATES.includes(c.template) ? c.template : d.certificates.template, lang: T_LANGS.includes(c.lang) ? c.lang : 'en',
      signerName: s(c.signerName, 80), signerTitle: s(c.signerTitle, 80), signature: okImage(c.signature), org: s(c.org, 120),
      threshold: n(c.threshold, 0, 100, d.certificates.threshold),
    },
  };
};

/* ------------------------------------------------------------------ enquiries */

export type EnquirySource = 'trial' | 'program' | 'contact';
export const ENQUIRY_SOURCES: EnquirySource[] = ['trial', 'program', 'contact'];
export type EnquiryStatus = 'new' | 'contacted' | 'trial_done' | 'enrolled' | 'not_interested';
export const ENQUIRY_STATUSES: EnquiryStatus[] = ['new', 'contacted', 'trial_done', 'enrolled', 'not_interested'];
export type Enquiry = {
  id: string;
  name: string;
  email: string;
  phone: string;
  /** Parent / guardian (for a child). */
  guardian: string;
  source: EnquirySource;
  /** Booking id, program id … */
  sourceRef: string;
  /** What they came for, in English (session type, program title). */
  sourceTitle: string;
  status: EnquiryStatus;
  /** Plan they asked about. */
  plan: string;
  /** Trial class time (UTC ISO). */
  trialAt: string;
  notes: string;
  /** Set once enrolled. */
  studentId: string;
  createdAt: string;
  updatedAt: string;
};

/* ------------------------------------------------------------------ students (fields added to shared/appointments.ts Student) */

export type StudentState = 'active' | 'paused' | 'left';
export const STUDENT_STATES: StudentState[] = ['active', 'paused', 'left'];
/** A student's state; older records ('enrolled', 'dropped') read as active / left, 'new' / 'trial_done' as not yet enrolled. */
export const studentState = (st: Pick<Student, 'status'>): StudentState | 'prospect' =>
  st.status === 'active' || st.status === 'enrolled' ? 'active' : st.status === 'paused' ? 'paused' : st.status === 'left' || st.status === 'dropped' ? 'left' : 'prospect';
const MAX_PAUSES = 60;
/**
 * The student's pause history after a status change to `next` on `since` ('YYYY-MM-DD'), so a pause that ended
 * keeps its months free of fees. Going from active to paused / left opens a pause from that month; coming back to
 * active closes it in that month. An older student without history gets the pause it had (from its statusSince)
 * when it comes back or moves on to left. A pause that ended in the month it began is dropped (that month is due).
 */
export const nextPauses = (prev: Pick<Student, 'status' | 'statusSince' | 'pauses'> | undefined, next: Student['status'], since: string): StudentPause[] | undefined => {
  const list = (prev?.pauses || []).filter(x => isYm(x?.from) && (x.to === undefined || isYm(x.to))).map(x => ({ ...x }));
  if (!prev || !isYmd(since)) return list.length ? list : undefined;
  const off = (x: string) => x === 'paused' || x === 'left';
  const was = studentState(prev), now = studentState({ status: next });
  const month = since.slice(0, 7);
  const open = () => list.find(x => !x.to);
  if (was === 'active' && off(now)) {
    if (!open()) list.push({ from: month });
  } else if (off(was) && !off(now)) {
    let o = open();
    if (!o && isYmd(prev.statusSince)) list.push((o = { from: prev.statusSince.slice(0, 7) }));
    if (o) o.to = month < o.from ? o.from : month;
  } else if (off(was) && off(now) && !open() && isYmd(prev.statusSince)) {
    list.push({ from: prev.statusSince.slice(0, 7) });
  }
  const out = list.filter(x => !x.to || x.to > x.from).sort((a, b) => a.from.localeCompare(b.from)).slice(-MAX_PAUSES);
  return out.length ? out : undefined;
};
/** Is this month inside one of the student's pauses (no fee due)? */
export const pausedIn = (st: Pick<Student, 'pauses'>, month: string) => (st.pauses || []).some(x => isYm(x?.from) && month >= x.from && (!x.to || month < x.to));
export type ClassSlot = { day: number; time: string };
export type StudentSchedule = { slots: ClassSlot[]; duration: number; link: string };
export const cleanSchedule = (v: any): StudentSchedule | undefined => {
  if (!v || typeof v !== 'object') return undefined;
  const slots = (Array.isArray(v.slots) ? v.slots : []).slice(0, 14)
    .map((x: any) => ({ day: n(x?.day, 0, 6, 0), time: isHm(x?.time) ? x.time : '' }))
    .filter((x: ClassSlot) => x.time);
  const link = s(v.link, 400);
  if (!slots.length && !link) return undefined;
  return { slots, duration: n(v.duration, 10, 240, 45), link: /^https?:\/\//i.test(link) ? link : '' };
};

/* ------------------------------------------------------------------ programs */

export type ProgramKind = 'course' | 'seminar';
export type ProgramStatus = 'draft' | 'published' | 'archived';
export type LocationMode = 'meet' | 'zoom' | 'link' | 'in_person';
export const LOCATION_MODES: LocationMode[] = ['meet', 'zoom', 'link', 'in_person'];
export type ProgramSession = { id: string; start: string; minutes: number; title: L3; meeting?: { joinUrl: string; hostUrl: string; externalId: string } };
export type ProgramPrice = { currency: string; amount: number };
export type ProgramFaq = { id: string; q: L3; a: L3 };
export type CertMode = 'off' | 'manual' | 'auto';
export type Program = {
  id: string;
  slug: string;
  status: ProgramStatus;
  kind: ProgramKind;
  title: L3;
  /** One or two lines for lists and the page's description. */
  summary: L3;
  /** Markdown. */
  description: L3;
  teacher: L3;
  free: boolean;
  prices: ProgramPrice[];
  /** A promo code may be typed on the form (checked with api/_lib/promo.ts). */
  promo: boolean;
  /** Enrolment window (UTC ISO, '' = from now / until the start). */
  opensAt: string;
  closesAt: string;
  sessions: ProgramSession[];
  /** 0 = no limit. */
  seats: number;
  waitlist: boolean;
  location: { mode: LocationMode; link: string; address: L3 };
  /** Uploaded photo (/api/gallery?id=…) or an https image. */
  cover: string;
  faq: ProgramFaq[];
  /** Also listed in Community (phase 2): stored only. */
  community: boolean;
  certificate: { mode: CertMode; threshold: number; hours: number };
  createdAt: string;
  updatedAt: string;
  publishedAt?: string;
};
export type ProgramSummary = Pick<Program, 'id' | 'slug' | 'status' | 'kind' | 'title' | 'summary' | 'free' | 'prices' | 'opensAt' | 'closesAt' | 'seats' | 'cover' | 'updatedAt' | 'publishedAt' | 'community'> & { startsAt: string; endsAt: string; sessions: number };

export const PROGRAM_SLUG = /^[a-z0-9](?:[a-z0-9-]{0,58}[a-z0-9])?$/;
export const slugify = (v: string) => v.toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60).replace(/-+$/, '');
export const programPath = (slug: string, l: TLang = 'en') => `/programs/${slug}${l === 'en' ? '' : `?lang=${l}`}`;
export const sortedSessions = (p: Pick<Program, 'sessions'>) => [...p.sessions].sort((a, b) => a.start.localeCompare(b.start));
export const programStart = (p: Pick<Program, 'sessions'>) => sortedSessions(p)[0]?.start || '';
export const programEnd = (p: Pick<Program, 'sessions'>) => {
  const last = sortedSessions(p).pop();
  return last ? new Date(Date.parse(last.start) + last.minutes * 60_000).toISOString() : '';
};
export const summarizeProgram = (p: Program): ProgramSummary => ({
  id: p.id, slug: p.slug, status: p.status, kind: p.kind, title: p.title, summary: p.summary, free: p.free, prices: p.prices,
  opensAt: p.opensAt, closesAt: p.closesAt, seats: p.seats, cover: p.cover, updatedAt: p.updatedAt, publishedAt: p.publishedAt, community: p.community,
  startsAt: programStart(p), endsAt: programEnd(p), sessions: p.sessions.length,
});
/** The moment enrolment closes: the set date, else the first session's start. */
export const closesAt = (p: Pick<Program, 'closesAt' | 'sessions'>) => p.closesAt || programStart(p);

export type RegStatus = 'confirmed' | 'pending_payment' | 'waitlist' | 'cancelled';
export type Registration = {
  id: string;
  /** Secret for the registrant's own link (status, payment). */
  token: string;
  programId: string;
  name: string;
  email: string;
  phone: string;
  guardian: string;
  note: string;
  lang: TLang;
  status: RegStatus;
  createdAt: string;
  cancelledAt?: string;
  payment?: {
    currency: string;
    /** What they pay (minor units, after the promo code). */
    amount: number;
    /** Price before the promo code. */
    listAmount: number;
    /** `taken`: one use of the code was taken when the registration was made (given back if it lapses unpaid). */
    promo?: { code: string; off: number; taken?: boolean };
    method: string;
    txId: string;
    sender: string;
    submittedAt: string;
    verifiedAt: string;
    /** Unpaid holds without a transaction ID let the seat go at this time. */
    expiresAt: string;
    invoiceId?: string;
    receipt?: string;
  };
  enquiryId?: string;
  studentId?: string;
};
/** An unpaid hold that ran out (no transaction submitted) reads as cancelled. */
export const regEffective = (r: Registration, now = Date.now()): Registration =>
  r.status === 'pending_payment' && r.payment && !r.payment.txId && r.payment.expiresAt && Date.parse(r.payment.expiresAt) < now
    ? { ...r, status: 'cancelled', cancelledAt: r.payment.expiresAt } : r;
/** Seats taken: confirmed and payment holds. */
export const seatsTaken = (regs: Registration[], now = Date.now()) => regs.map(r => regEffective(r, now)).filter(r => r.status === 'confirmed' || r.status === 'pending_payment').length;
export const seatsLeft = (p: Pick<Program, 'seats'>, regs: Registration[], now = Date.now()) => (p.seats > 0 ? Math.max(0, p.seats - seatsTaken(regs, now)) : Infinity);

export type EnrolState = 'not_open' | 'open' | 'waitlist' | 'full' | 'closed';
/** Can people register now? `taken` = seats already taken. */
export const enrolState = (p: Pick<Program, 'opensAt' | 'closesAt' | 'sessions' | 'seats' | 'waitlist' | 'status'>, taken: number, now = Date.now()): EnrolState => {
  if (p.status !== 'published') return 'closed';
  if (p.opensAt && Date.parse(p.opensAt) > now) return 'not_open';
  const close = closesAt(p);
  if (close && Date.parse(close) <= now) return 'closed';
  if (p.seats > 0 && taken >= p.seats) return p.waitlist ? 'waitlist' : 'full';
  return 'open';
};
export const priceIn = (p: Pick<Program, 'free' | 'prices'>, currency?: string): ProgramPrice | null => {
  if (p.free) return null;
  const list = p.prices.filter(x => x.amount > 0);
  return list.find(x => x.currency === currency) || list[0] || null;
};

/* ------------------------------------------------------------------ attendance */

export type AttStatus = 'present' | 'absent' | 'late' | 'excused';
export const ATT_STATUSES: AttStatus[] = ['present', 'late', 'absent', 'excused'];
export type AttKind = 'class' | 'booking' | 'program';
export type AttMark = {
  kind: AttKind;
  /** Student id (class), booking id, or program id. */
  ref: string;
  /** Class: its date; booking: ''; program: the session id. */
  session: string;
  /** Owner-local date of the class or session. */
  date: string;
  /** Student id or registration id. */
  personId: string;
  personName: string;
  status: AttStatus;
  /** A make-up class (instead of a missed one). */
  makeup?: boolean;
  note?: string;
  at: string;
};
export const attKey = (m: Pick<AttMark, 'kind' | 'ref' | 'session' | 'personId'>) => `${m.kind}:${m.ref}:${m.session}:${m.personId}`;
export type AttSummary = { present: number; late: number; absent: number; excused: number; makeup: number; total: number; rate: number };
/** Counts and attendance rate: present and late count as attended; excused classes are left out of the rate. */
export const summarize = (marks: Pick<AttMark, 'status' | 'makeup'>[]): AttSummary => {
  const c = { present: 0, late: 0, absent: 0, excused: 0, makeup: 0, total: marks.length, rate: 0 };
  for (const m of marks) { c[m.status]++; if (m.makeup) c.makeup++; }
  const base = c.total - c.excused;
  c.rate = base > 0 ? Math.round(((c.present + c.late) / base) * 100) : 0;
  return c;
};
/** A registrant's attendance in a program: sessions held so far that were marked attended, as a share of those sessions. */
export const programRate = (p: Pick<Program, 'sessions'>, marks: AttMark[], personId: string, now = Date.now()) => {
  const held = p.sessions.filter(x => Date.parse(x.start) <= now);
  if (!held.length) return 0;
  const mine = new Map(marks.filter(m => m.personId === personId).map(m => [m.session, m.status]));
  const excused = held.filter(x => mine.get(x.id) === 'excused').length;
  const base = held.length - excused;
  return base > 0 ? Math.round((held.filter(x => mine.get(x.id) === 'present' || mine.get(x.id) === 'late').length / base) * 100) : 0;
};

/* ------------------------------------------------------------------ fees */

export type FeeStatus = 'paid' | 'partial' | 'upcoming' | 'due' | 'overdue';
export type FeeRecord = { invoiceId: string; total: number; currency: string; paid: number };
export type FeeDue = {
  key: string;
  studentId: string;
  name: string;
  phone: string;
  email: string;
  plan: string;
  month: string;
  dueDate: string;
  amount: number;
  currency: string;
  paid: number;
  balance: number;
  status: FeeStatus;
  daysLate: number;
  invoiceId?: string;
};
export const feeKey = (studentId: string, month: string) => `${studentId}:${month}`;
export const dueDateOf = (month: string, feeDay: number) => `${month}-${String(Math.min(Math.max(1, feeDay), daysInMonth(month))).padStart(2, '0')}`;

/**
 * Monthly dues worked out from the students and the payments recorded (nothing is stored per month until it is paid):
 * one due per month for every student with a fee, from their first fee month to this month. Months while a student is
 * paused or after they left are skipped, and so are the months of earlier pauses (Student.pauses, kept by saveStudent;
 * a student without that history is worked out from statusSince alone, as before). A month with an invoice uses the invoice's amount and what was paid on it.
 */
export const computeDues = (students: Student[], records: Record<string, FeeRecord>, cfg: Pick<TutoringSettings, 'currency' | 'feeDay' | 'overdueAfter' | 'trackFrom'>, today: string): FeeDue[] => {
  const out: FeeDue[] = [];
  const thisMonth = today.slice(0, 7);
  for (const st of students) {
    const state = studentState(st);
    if (state === 'prospect' || !st.fee || st.fee <= 0) continue;
    const started = (st.startedAt || '').slice(0, 7);
    const from = [st.feesFrom, started, cfg.trackFrom].filter(isYm).sort().pop() || thisMonth;
    const stopAt = state !== 'active' && isYmd(st.statusSince) ? st.statusSince!.slice(0, 7) : '';
    for (const month of monthsBetween(from, thisMonth, 60)) {
      const rec = records[feeKey(st.id, month)];
      if (!rec && ((stopAt && month >= stopAt) || pausedIn(st, month))) continue;
      const dueDate = dueDateOf(month, st.feeDay || cfg.feeDay);
      const amount = rec ? rec.total : st.fee;
      const paid = rec ? rec.paid : 0;
      const balance = Math.max(0, amount - paid);
      const late = daysBetween(dueDate, today);
      const status: FeeStatus = balance <= 0 ? 'paid' : paid > 0 ? 'partial' : late < 0 ? 'upcoming' : late > cfg.overdueAfter ? 'overdue' : 'due';
      out.push({
        key: feeKey(st.id, month), studentId: st.id, name: st.name, phone: st.phone, email: st.email, plan: st.plan, month, dueDate, amount,
        currency: rec?.currency || st.currency || cfg.currency, paid, balance, status, daysLate: Math.max(0, late), ...(rec ? { invoiceId: rec.invoiceId } : {}),
      });
    }
  }
  return out.sort((a, b) => b.month.localeCompare(a.month) || a.name.localeCompare(b.name));
};
/** Overdue by more than the grace days (a part-paid month past its grace too). */
export const isLate = (d: FeeDue, overdueAfter: number) => d.balance > 0 && d.daysLate > overdueAfter;

/* ------------------------------------------------------------------ certificates */

export type CertStatus = 'valid' | 'revoked';
export type Certificate = {
  id: string;
  /** CERT-2026-0001: unique, never reused. */
  number: string;
  status: CertStatus;
  studentName: string;
  studentId?: string;
  registrationId?: string;
  programId?: string;
  /** Program or course name. */
  course: L3;
  /** 'YYYY-MM-DD'. */
  issuedOn: string;
  hours: number;
  sessions: number;
  template: CertTemplate;
  lang: TLang;
  email?: string;
  phone?: string;
  createdAt: string;
  revokedAt?: string;
  revokeReason?: string;
};
export const certPath = (number: string) => `/certificates/${number}`;
export const CERT_NUMBER = /^CERT-\d{4}-\d{4,6}$/;
/**
 * Who gets a certificate automatically when a program ends: confirmed registrants whose attendance reached the
 * program's threshold (else the settings' threshold), and who have none yet.
 */
export const autoCertTargets = (p: Pick<Program, 'sessions' | 'certificate'>, regs: Registration[], marks: AttMark[], existing: Pick<Certificate, 'registrationId' | 'programId'>[], defaultThreshold: number, now = Date.now()) => {
  if (p.certificate.mode !== 'auto' || !p.sessions.length) return [];
  const end = programEnd(p);
  if (!end || Date.parse(end) > now) return [];
  const threshold = p.certificate.threshold || defaultThreshold;
  const has = new Set(existing.map(c => c.registrationId).filter(Boolean));
  return regs.filter(r => regEffective(r, now).status === 'confirmed' && !has.has(r.id) && programRate(p, marks, r.id, now) >= threshold);
};
