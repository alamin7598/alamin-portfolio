/**
 * Student portal (tutoring.portal) and online courses (store.courses): types, settings and pure rules shared by the
 * API (api/_lib/portal/*), the dashboard (src/admin/portal/*) and the tests. Storage lives in api/_lib/portal.
 *
 * Money is integer minor units (shared/billing.ts); moments are UTC ISO strings.
 */
import { slugify, type L3, type TLang } from './tutoring.js';

export type { L3, TLang };
const e3 = (): L3 => ({ en: '', bn: '', ar: '' });
const s = (v: unknown, max: number) => String(v ?? '').replace(/[\u0000-\u001F\u007F]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
const n = (v: unknown, lo: number, hi: number, d: number) => { const x = Number(v); return Number.isFinite(x) ? Math.min(hi, Math.max(lo, Math.round(x))) : d; };
const tri = (v: any, max: number): L3 => ({ en: s(v?.en, max), bn: s(v?.bn, max), ar: s(v?.ar, max) });

/* ------------------------------------------------------------------ settings */

/** What the portal shows (the profile always shows). */
export type PortalShow = { classes: boolean; attendance: boolean; fees: boolean; certificates: boolean; programs: boolean; courses: boolean };
export const PORTAL_SHOW_KEYS: (keyof PortalShow)[] = ['classes', 'attendance', 'fees', 'certificates', 'programs', 'courses'];

export type PortalConfig = {
  portal: {
    show: PortalShow;
    /** A portal link works this many days after it is made (0 = until it is revoked). */
    linkDays: number;
    /** A signed-in device stays signed in this many days. */
    sessionDays: number;
    /** Students may sign in with a one-time code sent to their email (only while email is set up). */
    emailCodes: boolean;
    /** Students may pay fees from the portal (payment details and "I have paid"; online too when a gateway is set up). */
    payFees: boolean;
  };
  courses: {
    /** A certificate is issued by itself when a learner completes every lesson (needs Tutoring → Certificates). */
    autoCertificate: boolean;
    /** Shown with the payment details on a paid course. */
    paymentNote: L3;
    /** Email the owner when someone enrols or sends a payment. */
    alertOwner: boolean;
  };
};

export const defaultPortalConfig = (): PortalConfig => ({
  portal: { show: { classes: true, attendance: true, fees: true, certificates: true, programs: true, courses: true }, linkDays: 30, sessionDays: 30, emailCodes: true, payFees: true },
  courses: { autoCertificate: false, paymentNote: e3(), alertOwner: true },
});

export const cleanPortalConfig = (v: any): PortalConfig => {
  const d = defaultPortalConfig();
  const p = v?.portal || {};
  const c = v?.courses || {};
  return {
    portal: {
      show: Object.fromEntries(PORTAL_SHOW_KEYS.map(k => [k, p.show?.[k] !== false])) as PortalShow,
      linkDays: n(p.linkDays, 0, 365, d.portal.linkDays),
      sessionDays: n(p.sessionDays, 1, 180, d.portal.sessionDays),
      emailCodes: p.emailCodes !== false,
      payFees: p.payFees !== false,
    },
    courses: {
      autoCertificate: c.autoCertificate === true,
      paymentNote: { en: s(c.paymentNote?.en, 400), bn: s(c.paymentNote?.bn, 400), ar: s(c.paymentNote?.ar, 400) },
      alertOwner: c.alertOwner !== false,
    },
  };
};

/* ------------------------------------------------------------------ courses */

export type CourseLevel = 'all' | 'beginner' | 'intermediate' | 'advanced';
export const COURSE_LEVELS: CourseLevel[] = ['all', 'beginner', 'intermediate', 'advanced'];
export type CourseLanguage = 'bn' | 'en' | 'ar' | 'ur' | 'multi';
export const COURSE_LANGUAGES: CourseLanguage[] = ['bn', 'en', 'ar', 'ur', 'multi'];
export type CourseStatus = 'draft' | 'published' | 'archived';

export type Lesson = {
  id: string;
  title: L3;
  /** YouTube or Vimeo page/embed link (played privacy-friendly: youtube-nocookie, Vimeo dnt). */
  video: string;
  /** An https link to an audio file (mp3, m4a, ogg). */
  audio: string;
  /** Lesson notes, Markdown. */
  notes: L3;
  attachment: { url: string; label: string };
  /** Anyone can play it on the public course page. */
  preview: boolean;
  /** Length in minutes (0 = not given). */
  minutes: number;
};
export type CourseSection = { id: string; title: L3; lessons: Lesson[] };

export type Course = {
  id: string;
  slug: string;
  status: CourseStatus;
  title: L3;
  summary: L3;
  /** Markdown. */
  description: L3;
  cover: string;
  level: CourseLevel;
  language: CourseLanguage;
  teacher: L3;
  free: boolean;
  /** Minor units of `currency` (0 when free). */
  price: number;
  currency: string;
  sections: CourseSection[];
  createdAt: string;
  updatedAt: string;
  publishedAt?: string;
};
export type CourseSummary = Pick<Course, 'id' | 'slug' | 'status' | 'title' | 'summary' | 'cover' | 'level' | 'language' | 'free' | 'price' | 'currency' | 'updatedAt' | 'publishedAt'> & {
  lessons: number; minutes: number; previews: number;
};

export const COURSE_SLUG = /^[a-z0-9](?:[a-z0-9-]{0,58}[a-z0-9])?$/;
export const courseSlugFrom = (v: string) => slugify(v);
export const coursePath = (slug: string, l: TLang = 'en') => `/courses/${slug}${l === 'en' ? '' : `?lang=${l}`}`;
export const coursesPath = (l: TLang = 'en') => `/courses${l === 'en' ? '' : `?lang=${l}`}`;

export const lessonsOf = (c: Pick<Course, 'sections'>): Lesson[] => c.sections.flatMap(x => x.lessons);
export const courseMinutes = (c: Pick<Course, 'sections'>) => lessonsOf(c).reduce((a, l) => a + (l.minutes || 0), 0);
export const summarizeCourse = (c: Course): CourseSummary => ({
  id: c.id, slug: c.slug, status: c.status, title: c.title, summary: c.summary, cover: c.cover, level: c.level, language: c.language,
  free: c.free, price: c.price, currency: c.currency, updatedAt: c.updatedAt, ...(c.publishedAt ? { publishedAt: c.publishedAt } : {}),
  lessons: lessonsOf(c).length, minutes: courseMinutes(c), previews: lessonsOf(c).filter(l => l.preview).length,
});
export const isPaidCourse = (c: Pick<Course, 'free' | 'price'>) => !c.free && c.price > 0;

/**
 * A video link → the privacy-friendly player address, or null when it is not a YouTube or Vimeo link.
 * YouTube plays from youtube-nocookie.com, Vimeo with dnt=1 (no tracking cookies).
 */
export const videoEmbed = (url: string): { provider: 'youtube' | 'vimeo'; id: string; src: string } | null => {
  const u = String(url || '').trim();
  if (!/^https:\/\//i.test(u)) return null;
  const yt = u.match(/^https:\/\/(?:www\.|m\.)?(?:youtube\.com\/(?:watch\?(?:[^#]*&)?v=|embed\/|shorts\/|live\/)|youtube-nocookie\.com\/embed\/|youtu\.be\/)([\w-]{11})(?:[?&#/].*)?$/i);
  if (yt) return { provider: 'youtube', id: yt[1], src: `https://www.youtube-nocookie.com/embed/${yt[1]}?rel=0&modestbranding=1` };
  const vm = u.match(/^https:\/\/(?:www\.)?(?:vimeo\.com\/(?:video\/)?|player\.vimeo\.com\/video\/)(\d{4,12})(?:\/([0-9a-f]{6,20}))?(?:[?#/].*)?$/i);
  if (vm) return { provider: 'vimeo', id: vm[1], src: `https://player.vimeo.com/video/${vm[1]}?dnt=1${vm[2] ? `&h=${vm[2]}` : ''}` };
  return null;
};
/** An https link to an audio file. */
export const okAudio = (url: string) => /^https:\/\/[^\s"'<>]{4,490}$/i.test(String(url || '').trim());

/* ------------------------------------------------------------------ enrolments */

export type EnrolStatus = 'active' | 'pending_payment' | 'revoked';
export type EnrolSource = 'free' | 'paid' | 'manual';
export type Enrolment = {
  id: string;
  courseId: string;
  studentId: string;
  name: string;
  email: string;
  phone: string;
  lang: TLang;
  status: EnrolStatus;
  source: EnrolSource;
  /** Secret of the person who enrolled on the website (their status and payment page). */
  token: string;
  /** The enrolment made this student record (then the enrolling person may open the portal from the status page). */
  newStudent: boolean;
  createdAt: string;
  activatedAt?: string;
  revokedAt?: string;
  payment?: {
    currency: string;
    amount: number;
    method: string;
    txId: string;
    sender: string;
    submittedAt: string;
    verifiedAt: string;
    /** Online payment: the provider and its transaction id (the gateway may report the same payment twice). */
    provider?: string;
    txnId?: string;
    invoiceId?: string;
    receipt?: string;
    receiptLink?: string;
  };
  /** Lesson ids marked complete. */
  done: string[];
  /** The lesson last opened (resume). */
  last?: string;
  lastAt?: string;
  completedAt?: string;
  certNumber?: string;
};

/** Progress over the course's current lessons (a lesson removed later no longer counts). */
export const progressOf = (c: Pick<Course, 'sections'>, e: Pick<Enrolment, 'done'>) => {
  const ids = lessonsOf(c).map(l => l.id);
  const done = new Set(e.done || []);
  const count = ids.filter(id => done.has(id)).length;
  return { done: count, total: ids.length, pct: ids.length ? Math.round((count / ids.length) * 100) : 0 };
};
/** Where "Continue" goes: the lesson last opened unless it is done, else the first lesson not done, else the first. */
export const resumeLesson = (c: Pick<Course, 'sections'>, e: Pick<Enrolment, 'done' | 'last'>): Lesson | null => {
  const all = lessonsOf(c);
  if (!all.length) return null;
  const done = new Set(e.done || []);
  const last = e.last ? all.find(l => l.id === e.last) : undefined;
  if (last && !done.has(last.id)) return last;
  return all.find(l => !done.has(l.id)) || last || all[0];
};
/** The lessons before and after one, in course order. */
export const neighbours = (c: Pick<Course, 'sections'>, lessonId: string) => {
  const all = lessonsOf(c);
  const i = all.findIndex(l => l.id === lessonId);
  return { prev: i > 0 ? all[i - 1] : null, next: i >= 0 && i < all.length - 1 ? all[i + 1] : null, index: i, total: all.length };
};

/* ------------------------------------------------------------------ portal access */

export type PortalLinkInfo = { id: string; createdAt: string; expiresAt: string; by: 'owner' | 'course'; lastUsedAt?: string };
/** What the dashboard sees about a student's access (never the link secrets). */
export type PortalAccessInfo = { studentId: string; active: boolean; links: PortalLinkInfo[]; revokedAt?: string; lastSeenAt?: string; createdAt: string };

/** A student's "I have paid" for a month's fee, waiting for the owner. */
export type FeeClaim = {
  id: string;
  studentId: string;
  name: string;
  /** Fee key "<studentId>:<YYYY-MM>". */
  key: string;
  month: string;
  amount: number;
  currency: string;
  method: string;
  txId: string;
  sender: string;
  submittedAt: string;
  status: 'pending' | 'verified' | 'rejected';
  decidedAt?: string;
  receipt?: string;
  reason?: string;
};

/** Payment details shown to a payer (Settings → Payments and billing's Bangla QR and bank details). */
export type PayInfo = {
  methods: { id: string; label: string; account: string; instructions: string }[];
  qr: { label: string; image: string; caption: string } | null;
  bank: { k: string; v: string }[];
  online: boolean;
};
