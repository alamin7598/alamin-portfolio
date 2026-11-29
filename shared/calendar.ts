/**
 * Dashboard → Calendar: the shapes shared by the server (api/_lib/calendar.ts) and the page (src/admin/calendar.tsx),
 * and the date arithmetic for month and week views. Dates are owner-calendar days ('YYYY-MM-DD'); the server already
 * turns every booking into the owner's timezone, so the page never does timezone maths.
 */

/** Where an event comes from. New modules add their own id (programs, AMC visits, assignments …). */
export type CalendarSourceId = 'bookings' | 'renewals' | 'invoices' | 'programs' | 'amc' | 'assignments' | (string & {});

/** How an event is coloured on the page (one colour per kind, bookings by category). */
export type CalendarTone = 'tutoring' | 'service' | 'renewal' | 'due' | 'overdue' | 'program' | 'amc' | 'team' | 'talk' | 'community';

export type CalendarEvent = {
  /** Unique across all sources (source prefix + id). */
  id: string;
  source: CalendarSourceId;
  /** Owner-calendar day. */
  date: string;
  /** 'HH:MM' in the owner's timezone; missing = all day (a due date, a renewal). */
  time?: string;
  endTime?: string;
  title: string;
  sub?: string;
  tone: CalendarTone;
  /** Bookings: tutoring or service. */
  category?: 'tutoring' | 'service';
  status?: string;
  /** Dashboard page that opens it (src/admin/Dashboard.tsx PageId), and the billing document when there is one. */
  page: string;
  docId?: string;
};

export type CalendarView = 'month' | 'week';

/** At most this many days per request (a month view is 42). */
export const CALENDAR_MAX_DAYS = 62;
/** Weeks start on Saturday (the working week in Bangladesh and the Gulf). */
export const WEEK_START = 6;

export const isYmd = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(`${v}T00:00:00Z`))
  && new Date(`${v}T00:00:00Z`).toISOString().slice(0, 10) === v;

const toMs = (ymd: string) => Date.parse(`${ymd}T00:00:00Z`);
const fromMs = (ms: number) => new Date(ms).toISOString().slice(0, 10);
export const addDays = (ymd: string, n: number) => fromMs(toMs(ymd) + n * 86_400_000);
export const dayDiff = (from: string, to: string) => Math.round((toMs(to) - toMs(from)) / 86_400_000);
export const weekdayOf = (ymd: string) => new Date(`${ymd}T00:00:00Z`).getUTCDay();
export const startOfWeek = (ymd: string, weekStart = WEEK_START) => addDays(ymd, -((weekdayOf(ymd) - weekStart + 7) % 7));
export const monthOf = (ymd: string) => ymd.slice(0, 7);
export const addMonths = (ymd: string, n: number) => {
  const y = Number(ymd.slice(0, 4)), m = Number(ymd.slice(5, 7)) - 1 + n;
  const d = new Date(Date.UTC(y, m, 1));
  return fromMs(d.getTime());
};

/** The 7 days of the week that holds `anchor`. */
export const weekDays = (anchor: string, weekStart = WEEK_START) => Array.from({ length: 7 }, (_, i) => addDays(startOfWeek(anchor, weekStart), i));

/** The 42 days (6 weeks) shown for the month that holds `anchor`, starting on the week start before the 1st. */
export const monthGrid = (anchor: string, weekStart = WEEK_START) => {
  const first = `${monthOf(anchor)}-01`;
  const start = startOfWeek(first, weekStart);
  return Array.from({ length: 42 }, (_, i) => addDays(start, i));
};

/** First and last day a view needs. */
export const viewRange = (view: CalendarView, anchor: string, weekStart = WEEK_START): [string, string] => {
  const days = view === 'week' ? weekDays(anchor, weekStart) : monthGrid(anchor, weekStart);
  return [days[0], days[days.length - 1]];
};

/** Moves the anchor one view forward (+1) or back (-1). */
export const stepAnchor = (view: CalendarView, anchor: string, dir: 1 | -1) => (view === 'week' ? addDays(anchor, 7 * dir) : addMonths(anchor, dir));

/** A valid, ordered range of at most CALENDAR_MAX_DAYS days, or null. */
export const cleanRange = (from: unknown, to: unknown): [string, string] | null => {
  if (!isYmd(from) || !isYmd(to)) return null;
  const n = dayDiff(from, to);
  return n < 0 || n >= CALENDAR_MAX_DAYS ? null : [from, to];
};

/** Events sorted by day, all-day first, then by time. */
export const sortEvents = (list: CalendarEvent[]) =>
  [...list].sort((a, b) => a.date.localeCompare(b.date) || (a.time ? 1 : 0) - (b.time ? 1 : 0) || (a.time || '').localeCompare(b.time || '') || a.title.localeCompare(b.title));
