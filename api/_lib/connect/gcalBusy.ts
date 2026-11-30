/**
 * Optional: busy times in the owner's Google Calendar hide clashing booking slots (Settings → Integrations → Google
 * Calendar → "Block busy times"). Registered into BUSY_SOURCES of api/_lib/booking.ts; imported by api/appointments.ts
 * (the booking calendar) and the connect module. Our own synced events are not counted (they are the bookings).
 */
import { getDocCached } from '../store.js';
import { BUSY_SOURCES } from '../booking.js';
import { zonedToUtc, type Range } from '../schedule.js';
import { cleanGcal, type GcalSettings } from '../../../shared/connect.js';
import { busyCache, G, gapi, gcalToken, gErr } from './gcalAuth.js';

/** Busy times in the chosen calendar between two moments (cached two minutes), when the switch is on. */
export const googleBusy = async (fromMs: number, toMs: number): Promise<Range[]> => {
  const doc = await getDocCached<GcalSettings>(G.settings, 30_000);
  const s = cleanGcal(doc?.data);
  if (!s.on || !s.blockBusy) return [];
  const key = `${s.calendarId}|${Math.floor(fromMs / 3600_000)}|${Math.ceil(toMs / 3600_000)}`;
  const hit = busyCache.get(key);
  if (hit && Date.now() - hit.at < 120_000) return hit.ranges;
  const token = await gcalToken();
  if (!token) return [];
  const q = new URLSearchParams({ timeMin: new Date(fromMs).toISOString(), timeMax: new Date(toMs).toISOString(), singleEvents: 'true', maxResults: '250', orderBy: 'startTime' });
  const x = await gapi(token, `${encodeURIComponent(s.calendarId)}/events?${q}`);
  if (!x.ok) throw gErr(x);
  const tz = String(x.j?.timeZone || 'UTC');
  const ranges: Range[] = [];
  for (const ev of Array.isArray(x.j?.items) ? x.j.items : []) {
    if (ev?.status === 'cancelled' || ev?.transparency === 'transparent' || ev?.extendedProperties?.private?.pfSync === '1') continue;
    const start = ev?.start?.dateTime ? Date.parse(ev.start.dateTime) : ev?.start?.date ? zonedToUtc(ev.start.date, '00:00', tz) : NaN;
    const end = ev?.end?.dateTime ? Date.parse(ev.end.dateTime) : ev?.end?.date ? zonedToUtc(ev.end.date, '00:00', tz) : NaN;
    if (Number.isFinite(start) && Number.isFinite(end) && end > start) ranges.push({ id: `gcal:${String(ev.id || '').slice(0, 60)}`, start, end });
  }
  busyCache.set(key, { at: Date.now(), ranges });
  if (busyCache.size > 200) busyCache.delete(busyCache.keys().next().value as string);
  return ranges;
};
if (!BUSY_SOURCES.includes(googleBusy)) BUSY_SOURCES.push(googleBusy);
