/**
 * Dashboard → Calendar (`calendar` admin action): everything with a date, for one month or week view.
 *
 * Each kind of event comes from a CalendarSource in CALENDAR_SOURCES. A module that has dated things (programs,
 * AMC visits, team assignments …) adds its source with registerCalendarSource() from its own file — nothing else
 * changes. A source belongs to a module part (`feature`): it is skipped while that part is off. Every source reads
 * only through store.ts (via the libraries) and never writes.
 */
import { listIndex } from './billing.js';
import { loadSettings, loadSiteDoc } from './booking.js';
import { loadBookingsReadOnly } from './reports.js';
import { ownerDateOf } from './schedule.js';
import { HttpError } from './http.js';
import { featureOn, type FeatureSettings } from '../../shared/features.js';
import { bookingCategory, type AppointmentSettings, type Booking } from '../../shared/appointments.js';
import { cleanRange, sortEvents, type CalendarEvent } from '../../shared/calendar.js';
import type { Summary } from './billing.js';

export type CalendarCtx = {
  from: string;
  to: string;
  /** The owner's timezone (Settings → Bookings). */
  tz: string;
  today: string;
  settings: FeatureSettings;
  appointments: AppointmentSettings;
  /** Shared, read once per request by whichever source needs it first. */
  billingIndex: () => Promise<Summary[]>;
  bookings: () => Promise<Booking[]>;
};

export type CalendarSource = {
  id: string;
  /** Module part ("tutoring.programs") or module this source belongs to; any listed one on is enough. */
  feature: string | string[];
  load: (ctx: CalendarCtx) => Promise<CalendarEvent[]>;
};

const once = <T,>(fn: () => Promise<T>) => { let p: Promise<T> | null = null; return () => (p ||= fn()); };
const inside = (ctx: CalendarCtx, ymd: string | null | undefined) => !!ymd && ymd >= ctx.from && ymd <= ctx.to;
const hhmm = (ms: number, tz: string) => {
  try { return new Intl.DateTimeFormat('en-GB', { timeZone: tz, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(ms)); }
  catch { return new Date(ms).toISOString().slice(11, 16); }
};

/** Bookings (not cancelled), coloured by category; each category shows only while its booking part is on. */
const bookingsSource: CalendarSource = {
  id: 'bookings',
  feature: ['tutoring.class-bookings', 'services.service-bookings'],
  load: async ctx => {
    const out: CalendarEvent[] = [];
    for (const b of await ctx.bookings()) {
      if (b.status === 'cancelled') continue;
      const ms = Date.parse(b.start);
      if (!Number.isFinite(ms)) continue;
      const date = ownerDateOf(ms, ctx.tz);
      if (!inside(ctx, date)) continue;
      const category = bookingCategory(b, ctx.appointments.types);
      if (!featureOn(ctx.settings, category === 'tutoring' ? 'tutoring.class-bookings' : 'services.service-bookings')) continue;
      out.push({
        id: `b:${b.id}`, source: 'bookings', date, time: hhmm(ms, ctx.tz), endTime: Number.isFinite(Date.parse(b.end)) ? hhmm(Date.parse(b.end), ctx.tz) : undefined,
        title: b.name, sub: b.typeTitle?.en || b.typeId, tone: category, category, status: b.status,
        page: category === 'tutoring' ? 'class-bookings' : 'service-bookings',
      });
    }
    return out;
  },
};

/** Renewal dates on issued invoices (domains, hosting …). */
const renewalsSource: CalendarSource = {
  id: 'renewals',
  feature: 'services.renewals',
  load: async ctx => (await ctx.billingIndex())
    .filter(d => d.kind === 'invoice' && d.status !== 'void' && d.status !== 'draft')
    .flatMap(d => (d.renewals || []).filter(r => inside(ctx, r.date)).map((r, i) => ({
      id: `r:${d.id}:${i}`, source: 'renewals', date: r.date, title: r.title || d.title, sub: d.clientName, tone: 'renewal' as const,
      page: 'renewals', docId: d.id,
    }))),
};

/** Due dates of invoices that still have money owed (overdue ones in red). */
const invoicesSource: CalendarSource = {
  id: 'invoices',
  feature: 'services.invoices',
  load: async ctx => (await ctx.billingIndex())
    .filter(d => d.kind === 'invoice' && (d.status === 'issued' || d.status === 'partially_paid') && d.total - d.paid > 0 && inside(ctx, d.dueDate))
    .map(d => ({
      id: `i:${d.id}`, source: 'invoices', date: d.dueDate!, title: d.number || d.title || d.clientName, sub: d.clientName,
      tone: (d.dueDate! < ctx.today ? 'overdue' : 'due') as CalendarEvent['tone'], status: d.status, page: 'invoices', docId: d.id,
    })),
};

/** Every source the calendar reads, in legend order. */
export const CALENDAR_SOURCES: CalendarSource[] = [bookingsSource, renewalsSource, invoicesSource];

/** Adds (or replaces, by id) a source: for modules that bring their own dated things. */
export const registerCalendarSource = (s: CalendarSource) => {
  const i = CALENDAR_SOURCES.findIndex(x => x.id === s.id);
  if (i >= 0) CALENDAR_SOURCES[i] = s; else CALENDAR_SOURCES.push(s);
};

const sourceOn = (s: CalendarSource, settings: FeatureSettings) => (Array.isArray(s.feature) ? s.feature : [s.feature]).some(f => featureOn(settings, f));

/** Events between `from` and `to` (owner days, inclusive, at most CALENDAR_MAX_DAYS). */
export const calendarData = async (q: { from?: unknown; to?: unknown; today?: string }) => {
  const range = cleanRange(q.from, q.to);
  if (!range) throw new HttpError(400, 'Choose a valid date range.', 'bad_range');
  const [site, appointments] = await Promise.all([loadSiteDoc().catch(() => null), loadSettings()]);
  const tz = appointments.timezone || 'Asia/Dhaka';
  const ctx: CalendarCtx = {
    from: range[0], to: range[1], tz, today: q.today || ownerDateOf(Date.now(), tz),
    settings: (site?.data?.settings || null) as FeatureSettings, appointments,
    billingIndex: once(listIndex), bookings: once(loadBookingsReadOnly),
  };
  const active = CALENDAR_SOURCES.filter(s => sourceOn(s, ctx.settings));
  const lists = await Promise.all(active.map(s => s.load(ctx).catch(() => [] as CalendarEvent[])));
  return { from: ctx.from, to: ctx.to, today: ctx.today, tz, sources: active.map(s => s.id), events: sortEvents(lists.flat()) };
};
