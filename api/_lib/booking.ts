import { randomBytes } from 'node:crypto';
import { ConflictError, createDoc, deleteDoc, getDoc, listDocs, putDoc } from './store.js';
import { HttpError } from './http.js';
import { loadIntegrations } from './integrations.js';
import { createMeeting, deleteMeeting } from './meet.js';
import { confirmationHtml, ownerHtml, sendMail } from './mail.js';
import { icsDate, ownerDateOf, slotsForDate, zonedToUtc, type Range } from './schedule.js';
import { safeEqual } from './auth.js';
import { defaultAppointmentSettings, type AppointmentSettings, type Booking, type PublicBooking } from '../../shared/appointments.js';

export type SiteDoc = { version: 1; settings?: any; projects?: any[]; testimonials?: any[]; content?: any; appointments?: AppointmentSettings };
export const SITE = 'config/site.json';

export const loadSiteDoc = () => getDoc<SiteDoc>(SITE);

export const normalizeSettings = (s?: Partial<AppointmentSettings> | null): AppointmentSettings => {
  const d = defaultAppointmentSettings;
  const weekly: AppointmentSettings['weekly'] = {};
  for (let i = 0; i < 7; i++) weekly[String(i)] = Array.isArray(s?.weekly?.[String(i)]) ? s!.weekly![String(i)] : d.weekly[String(i)];
  return {
    ...d,
    ...(s || {}),
    weekly,
    blockedDates: Array.isArray(s?.blockedDates) ? s!.blockedDates! : [],
    types: Array.isArray(s?.types) && s!.types!.length ? s!.types! : d.types,
    intro: { ...d.intro, ...(s?.intro || {}) },
  };
};
export const loadSettings = async () => normalizeSettings((await loadSiteDoc())?.data.appointments);

/* ---------- reservations (one JSON doc per UTC day, updated with ETag checks) ---------- */
const utcDay = (ms: number) => new Date(ms).toISOString().slice(0, 10);
const lockPath = (day: string) => `locks/${day}.json`;
type LockDoc = { ranges: Range[] };

const loadRanges = async (fromMs: number, toMs: number): Promise<Range[]> => {
  const days: string[] = [];
  for (let t = fromMs - 86400_000; t <= toMs + 86400_000; t += 86400_000) days.push(utcDay(t));
  const docs = await Promise.all([...new Set(days)].map(d => getDoc<LockDoc>(lockPath(d))));
  return docs.flatMap(d => d?.data.ranges || []);
};

export const takenForOwnerDate = async (s: AppointmentSettings, date: string) => {
  const from = zonedToUtc(date, '00:00', s.timezone);
  return loadRanges(from, from + 86400_000);
};

const reserve = async (r: Range) => {
  const day = utcDay(r.start);
  const prev = utcDay(r.start - 86400_000);
  const next = utcDay(r.start + 86400_000);
  for (let attempt = 0; attempt < 8; attempt++) {
    // The conflict check and the compare-and-set write use the SAME version of the day document.
    const [cur, before, after] = await Promise.all([getDoc<LockDoc>(lockPath(day)), getDoc<LockDoc>(lockPath(prev)), getDoc<LockDoc>(lockPath(next))]);
    const existing = [...(cur?.data.ranges || []), ...(before?.data.ranges || []), ...(after?.data.ranges || [])];
    if (existing.some(x => r.start < x.end && r.end > x.start)) throw new HttpError(409, 'That time was just taken. Please pick another slot.', 'slot_taken');
    const doc: LockDoc = { ranges: [...(cur?.data.ranges || []), r] };
    try {
      if (cur) await putDoc(lockPath(day), doc, { ifMatch: cur.etag });
      else await createDoc(lockPath(day), doc);
      return;
    } catch (e) {
      if (e instanceof ConflictError) { await new Promise(res => setTimeout(res, 40 + Math.random() * 120)); continue; }
      throw e;
    }
  }
  throw new HttpError(409, 'Busy right now, please try again.', 'busy');
};

const release = async (id: string, startMs: number) => {
  const day = utcDay(startMs);
  for (let attempt = 0; attempt < 6; attempt++) {
    const cur = await getDoc<LockDoc>(lockPath(day));
    if (!cur) return;
    try { await putDoc(lockPath(day), { ranges: cur.data.ranges.filter(x => x.id !== id) }, { ifMatch: cur.etag }); return; }
    catch (e) { if (e instanceof ConflictError) continue; throw e; }
  }
};

/* ---------- helpers ---------- */
const validTz = (tz: unknown) => { try { if (typeof tz !== 'string' || !tz) return false; new Intl.DateTimeFormat('en', { timeZone: tz }); return true; } catch { return false; } };
const clean = (v: unknown, max: number) => String(v ?? '').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').trim().slice(0, max);

export const toPublic = (b: Booking): PublicBooking => ({
  id: b.id, status: b.status, typeId: b.typeId, typeTitle: b.typeTitle, start: b.start, end: b.end, timezone: b.timezone, name: b.name,
  meeting: { provider: b.meeting.provider, joinUrl: b.status === 'confirmed' ? b.meeting.joinUrl : '' },
});

const newToken = (id: string) => `${id}.${randomBytes(18).toString('base64url')}`;

export const loadBookingByToken = async (token: string): Promise<Booking> => {
  const id = String(token || '').split('.')[0];
  if (!/^bk_[a-z0-9]{8,20}$/.test(id)) throw new HttpError(404, 'Booking not found', 'not_found');
  const doc = await getDoc<Booking>(`bookings/${id}.json`);
  if (!doc || !safeEqual(doc.data.token, token)) throw new HttpError(404, 'Booking not found', 'not_found');
  return doc.data;
};

export const listBookings = async (): Promise<Booking[]> => {
  const names = (await listDocs('bookings/')).filter(n => n.endsWith('.json'));
  const out: Booking[] = [];
  for (let i = 0; i < names.length; i += 8) {
    const docs = await Promise.all(names.slice(i, i + 8).map(n => getDoc<Booking>(n)));
    for (const d of docs) if (d) out.push(d.data);
  }
  return out.sort((a, b) => b.start.localeCompare(a.start));
};

/* ---------- create / cancel ---------- */
export const createBooking = async (input: any, origin: string): Promise<Booking> => {
  const s = await loadSettings();
  if (!s.enabled) throw new HttpError(403, 'Bookings are closed right now.', 'closed');
  const type = s.types.find(t => t.id === input?.typeId && t.active);
  if (!type) throw new HttpError(400, 'Unknown appointment type', 'bad_type');

  const start = Date.parse(String(input?.start || ''));
  if (!Number.isFinite(start)) throw new HttpError(400, 'Invalid start time', 'bad_start');
  const name = clean(input?.name, 80);
  const email = clean(input?.email, 120).toLowerCase();
  const phone = clean(input?.phone, 30);
  const notes = clean(input?.notes, 1000);
  const tz = validTz(input?.timezone) ? String(input.timezone) : s.timezone;
  if (name.length < 2) throw new HttpError(400, 'Please enter your name', 'bad_name');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) throw new HttpError(400, 'Please enter a valid email', 'bad_email');
  if (s.requirePhone && phone.length < 6) throw new HttpError(400, 'Please enter your phone number', 'bad_phone');

  const date = ownerDateOf(start, s.timezone);
  const taken = await takenForOwnerDate(s, date);
  const allowed = slotsForDate(s, type, date, Date.now(), taken);
  if (!allowed.includes(start)) throw new HttpError(409, 'That time is no longer available. Please pick another slot.', 'slot_unavailable');

  const id = 'bk_' + randomBytes(6).toString('hex');
  const end = start + type.duration * 60_000;
  await reserve({ id, start, end: end + s.bufferMinutes * 60_000 });

  try {
    const integrations = await loadIntegrations();
    const booking: Booking = {
      id, token: newToken(id), status: 'confirmed', typeId: type.id, typeTitle: type.title,
      start: new Date(start).toISOString(), end: new Date(end).toISOString(), timezone: tz,
      name, email, phone, notes, adminNotes: '',
      meeting: { provider: type.provider, joinUrl: '', hostUrl: '', externalId: '', fallback: false, error: '' },
      createdAt: new Date().toISOString(), cancelledAt: '', cancelledBy: '',
    };
    booking.meeting = await createMeeting(type, booking, integrations);
    await createDoc(`bookings/${id}.json`, booking);

    // Best-effort emails (only when Resend is configured; Google Meet also emails via Calendar invites).
    const manageUrl = `${origin}/#booking/${booking.token}`;
    void sendMail(integrations, booking.email, `Appointment confirmed — ${type.title.en}`, confirmationHtml(booking, manageUrl));
    if (integrations.resend?.from) void sendMail(integrations, integrations.resend.from.replace(/^.*<|>.*$/g, ''), `New appointment: ${booking.name}`, ownerHtml(booking, s.timezone, `${origin}/#admin`));
    return booking;
  } catch (e) {
    await release(id, start).catch(() => {});
    throw e;
  }
};

export const cancelBooking = async (b: Booking, by: 'attendee' | 'admin') => {
  if (b.status === 'cancelled') return b;
  const updated: Booking = { ...b, status: 'cancelled', cancelledAt: new Date().toISOString(), cancelledBy: by };
  await putDoc(`bookings/${b.id}.json`, updated);
  await release(b.id, Date.parse(b.start));
  await deleteMeeting(b.meeting, await loadIntegrations());
  return updated;
};

export const saveBooking = (b: Booking) => putDoc(`bookings/${b.id}.json`, b);

export const icsFor = (b: Booking) => {
  const esc = (t: string) => t.replace(/\\/g, '\\\\').replace(/;/g, '\;').replace(/,/g, '\\,').replace(/\n/g, '\\n');
  return [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Al Amin//Portfolio Appointments//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
    'BEGIN:VEVENT', `UID:${b.id}@portfolio`, `DTSTAMP:${icsDate(Date.now())}`, `DTSTART:${icsDate(Date.parse(b.start))}`, `DTEND:${icsDate(Date.parse(b.end))}`,
    `SUMMARY:${esc(`${b.typeTitle.en} with Al Amin`)}`, `DESCRIPTION:${esc(`Join: ${b.meeting.joinUrl}`)}`, `LOCATION:${esc(b.meeting.joinUrl)}`, `URL:${b.meeting.joinUrl}`,
    b.status === 'cancelled' ? 'STATUS:CANCELLED' : 'STATUS:CONFIRMED', 'END:VEVENT', 'END:VCALENDAR',
  ].join('\r\n');
};
