import type { AppointmentSettings, AppointmentType } from '../../shared/appointments.js';

const dtf = new Map<string, Intl.DateTimeFormat>();
const fmt = (tz: string) => {
  let f = dtf.get(tz);
  if (!f) {
    f = new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' });
    dtf.set(tz, f);
  }
  return f;
};

/** Offset (ms) of `tz` from UTC at the given instant. */
export const tzOffsetMs = (ms: number, tz: string) => {
  const p: Record<string, number> = {};
  for (const part of fmt(tz).formatToParts(new Date(ms))) if (part.type !== 'literal') p[part.type] = Number(part.value);
  const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour % 24, p.minute, p.second);
  return asUtc - Math.floor(ms / 1000) * 1000;
};

/** Wall-clock time in `tz` -> UTC epoch ms. */
export const zonedToUtc = (date: string, time: string, tz: string) => {
  const [y, m, d] = date.split('-').map(Number);
  const [hh, mm] = time.split(':').map(Number);
  const guess = Date.UTC(y, m - 1, d, hh, mm);
  const first = guess - tzOffsetMs(guess, tz);
  return guess - tzOffsetMs(first, tz);
};

export const isDateStr = (s: unknown): s is string => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s + 'T00:00:00Z'));
export const weekdayOf = (date: string) => new Date(date + 'T00:00:00Z').getUTCDay();

export const ownerDateOf = (ms: number, tz: string) => {
  const p: Record<string, string> = {};
  for (const part of fmt(tz).formatToParts(new Date(ms))) if (part.type !== 'literal') p[part.type] = part.value;
  return `${p.year}-${p.month}-${p.day}`;
};

/** A reserved time. `exp` (ms) marks a temporary hold that frees itself after that moment. */
export type Range = { id: string; start: number; end: number; exp?: number };

const toMin = (t: string) => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };

/** All bookable start instants (UTC ms) on an owner-local date. `taken` ranges already include the post-meeting buffer. */
export const slotsForDate = (s: AppointmentSettings, type: AppointmentType, date: string, nowMs: number, taken: Range[]): number[] => {
  if (!s.enabled || !isDateStr(date) || s.blockedDates.includes(date)) return [];
  const windows = s.weekly[String(weekdayOf(date))] || [];
  const earliest = nowMs + s.minNoticeHours * 3600_000;
  const latest = nowMs + s.maxDaysAhead * 86400_000;
  const dur = type.duration * 60_000;
  const buffer = s.bufferMinutes * 60_000;
  const step = Math.max(5, s.slotStepMinutes);
  const out: number[] = [];
  for (const w of windows) {
    const a = toMin(w.start); const b = toMin(w.end);
    for (let t = a; t + type.duration <= b; t += step) {
      const hh = String(Math.floor(t / 60)).padStart(2, '0'); const mm = String(t % 60).padStart(2, '0');
      const start = zonedToUtc(date, `${hh}:${mm}`, s.timezone);
      const end = start + dur;
      if (start < earliest || start > latest) continue;
      if (taken.some(r => start < r.end && end + buffer > r.start)) continue;
      out.push(start);
    }
  }
  return [...new Set(out)].sort((x, y) => x - y);
};

export const pad = (n: number) => String(n).padStart(2, '0');
export const icsDate = (ms: number) => {
  const d = new Date(ms);
  return `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}T${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}${pad(d.getUTCSeconds())}Z`;
};
