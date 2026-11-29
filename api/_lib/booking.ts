import { randomBytes } from 'node:crypto';
import { ConflictError, createDoc, deleteDoc, getDoc, getDocCached, getDocForUpdate, listDocs, putDoc } from './store.js';
import { HttpError } from './http.js';
import { loadIntegrations } from './integrations.js';
import { createMeeting, deleteMeeting, inviteGuest } from './meet.js';
import { confirmationHtml, ownerHtml, paymentPendingHtml, sendMail } from './mail.js';
import { bookingValues, queueWhatsApp } from './whatsapp.js';
import { ownerAlertOn } from './notify.js';
import { icsDate, ownerDateOf, slotsForDate, zonedToUtc, type Range } from './schedule.js';
import { safeEqual } from './auth.js';
import { moduleOn } from '../../shared/modules.js';
import { categoryOn } from '../../shared/siteLook.js';
import { enquiryFromTrial } from './tutoring/enquiries.js';
import { releasePromo, takePromoForBooking } from './promo.js';
import { LEGACY_PLAN_TYPE_IDS, bookingMethod, defaultAppointmentSettings, isPaidType, typeCategory, type AppointmentSettings, type Booking, type PublicBooking } from '../../shared/appointments.js';

export type SiteDoc = {
  version: 1; settings?: any; projects?: any[]; testimonials?: any[]; categories?: any[]; content?: any; appointments?: AppointmentSettings;
  /** Increases on every save; a save based on an older revision is refused (two tabs or devices). */
  rev?: number; savedAt?: string;
  /** Bundled project updates already merged in (see shared/projectSeeds.ts). */
  seeds?: string[];
};
export const SITE = 'config/site.json';

/** Public reads of the site document (a few seconds' cache; the dashboard reads it fresh). */
export const loadSiteDoc = () => getDocCached<SiteDoc>(SITE, 10_000);

/** Monthly plans are no longer booked directly: swap them for the free trial class (once, when they are still saved). */
const migrateTypes = (types: AppointmentSettings['types']) => {
  if (!types.some(t => LEGACY_PLAN_TYPE_IDS.includes(t.id))) return types;
  const rest = types.filter(t => !LEGACY_PLAN_TYPE_IDS.includes(t.id));
  const trial = defaultAppointmentSettings.types.find(t => t.trial)!;
  return rest.some(t => t.trial) ? rest : [trial, ...rest];
};

export const normalizeSettings = (s?: Partial<AppointmentSettings> | null): AppointmentSettings => {
  const d = defaultAppointmentSettings;
  const weekly: AppointmentSettings['weekly'] = {};
  for (let i = 0; i < 7; i++) weekly[String(i)] = Array.isArray(s?.weekly?.[String(i)]) ? s!.weekly![String(i)] : d.weekly[String(i)];
  return {
    ...d,
    ...(s || {}),
    weekly,
    blockedDates: Array.isArray(s?.blockedDates) ? s!.blockedDates! : [],
    types: migrateTypes(Array.isArray(s?.types) && s!.types!.length ? s!.types! : d.types),
    intro: { ...d.intro, ...(s?.intro || {}) },
    payment: {
      ...d.payment,
      ...(s?.payment || {}),
      methods: Array.isArray(s?.payment?.methods) ? s!.payment!.methods : d.payment.methods,
      note: { ...d.payment.note, ...(s?.payment?.note || {}) },
    },
  };
};
export const loadSettings = async () => normalizeSettings((await loadSiteDoc())?.data.appointments);

/* ---------- reservations (one JSON doc per UTC day, updated with ETag checks) ---------- */
const utcDay = (ms: number) => new Date(ms).toISOString().slice(0, 10);
const lockPath = (day: string) => `locks/${day}.json`;
type LockDoc = { ranges: Range[] };

/** Temporary holds (unpaid bookings) stop blocking the calendar once they expire. */
const live = (r: Range) => !r.exp || r.exp > Date.now();

/**
 * Other busy times that hide booking slots, e.g. the owner's Google Calendar (api/_lib/connect/gcal.ts, a switch in
 * Settings → Integrations). A source that fails is left out, never the booking calendar.
 */
export const BUSY_SOURCES: ((fromMs: number, toMs: number) => Promise<Range[]>)[] = [];

const loadRanges = async (fromMs: number, toMs: number): Promise<Range[]> => {
  const days: string[] = [];
  for (let t = fromMs - 86400_000; t <= toMs + 86400_000; t += 86400_000) days.push(utcDay(t));
  // Calendar views only (cached briefly); reserve() re-checks against the live documents before writing.
  const [docs, extra] = await Promise.all([
    Promise.all([...new Set(days)].map(d => getDocCached<LockDoc>(lockPath(d), 10_000))),
    Promise.all(BUSY_SOURCES.map(f => f(fromMs, toMs).catch(() => [] as Range[]))),
  ]);
  return [...docs.flatMap(d => d?.data.ranges || []), ...extra.flat()].filter(live);
};

/** Reservations touching an owner-local date range (inclusive), read in one parallel batch. */
export const takenForOwnerRange = async (s: AppointmentSettings, firstDate: string, lastDate: string) =>
  loadRanges(zonedToUtc(firstDate, '00:00', s.timezone), zonedToUtc(lastDate, '00:00', s.timezone) + 86400_000);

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
    const [cur, before, after] = await Promise.all([getDocForUpdate<LockDoc>(lockPath(day)), getDoc<LockDoc>(lockPath(prev)), getDoc<LockDoc>(lockPath(next))]);
    const existing = [...(cur?.data.ranges || []), ...(before?.data.ranges || []), ...(after?.data.ranges || [])].filter(live);
    if (existing.some(x => r.start < x.end && r.end > x.start)) throw new HttpError(409, 'That time was just taken. Please pick another slot.', 'slot_taken');
    const doc: LockDoc = { ranges: [...(cur?.data.ranges || []).filter(live), r] };
    try {
      if (cur) await putDoc(lockPath(day), doc, { ifMatch: cur.etag });
      else await createDoc(lockPath(day), doc);
    } catch (e) {
      if (e instanceof ConflictError) { await new Promise(res => setTimeout(res, 40 + Math.random() * 120)); continue; }
      throw e;
    }
    // The neighbouring days were read without a lock: a booking across midnight UTC, stored in the other day, could have
    // been written at the same moment. Check again now that ours is stored; whoever sees the other one gives way
    // (at worst both give way and the guest picks again — never two bookings for one time).
    let clash = false;
    try {
      const [b2, a2] = await Promise.all([getDocForUpdate<LockDoc>(lockPath(prev)), getDocForUpdate<LockDoc>(lockPath(next))]); // fresh reads, not cached
      clash = [...(b2?.data.ranges || []), ...(a2?.data.ranges || [])].filter(live).some(x => x.id !== r.id && r.start < x.end && r.end > x.start);
    } catch (e) {
      // The check could not be made: give the slot back (a free session's hold never expires), then report the error.
      await release(r.id, r.start).catch(() => {});
      throw e;
    }
    if (!clash) return;
    await release(r.id, r.start);
    throw new HttpError(409, 'That time was just taken. Please pick another slot.', 'slot_taken');
  }
  throw new HttpError(409, 'Busy right now, please try again.', 'busy');
};

/** Change a reservation's hold expiry (undefined = keep it for good). */
const setHold = async (id: string, startMs: number, exp: number | undefined) => {
  const day = utcDay(startMs);
  for (let attempt = 0; attempt < 6; attempt++) {
    const cur = await getDocForUpdate<LockDoc>(lockPath(day));
    if (!cur) return;
    const ranges = cur.data.ranges.map(x => (x.id === id ? { id: x.id, start: x.start, end: x.end, ...(exp ? { exp } : {}) } : x));
    try { await putDoc(lockPath(day), { ranges }, { ifMatch: cur.etag }); return; }
    catch (e) { if (e instanceof ConflictError) continue; throw e; }
  }
};

const release = async (id: string, startMs: number) => {
  const day = utcDay(startMs);
  for (let attempt = 0; attempt < 6; attempt++) {
    const cur = await getDocForUpdate<LockDoc>(lockPath(day));
    if (!cur) return;
    try { await putDoc(lockPath(day), { ranges: cur.data.ranges.filter(x => x.id !== id) }, { ifMatch: cur.etag }); return; }
    catch (e) { if (e instanceof ConflictError) continue; throw e; }
  }
};

/* ---------- helpers ---------- */
const validTz = (tz: unknown) => { try { if (typeof tz !== 'string' || !tz) return false; new Intl.DateTimeFormat('en', { timeZone: tz }); return true; } catch { return false; } };
const clean = (v: unknown, max: number) => String(v ?? '').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').trim().slice(0, max);

/** An unpaid hold whose time ran out (and no transaction was submitted) reads as cancelled. */
export const effective = (b: Booking): Booking =>
  b.status === 'pending_payment' && b.payment && !b.payment.txId && Date.parse(b.payment.expiresAt) < Date.now()
    ? { ...b, status: 'cancelled', cancelledBy: 'expired', cancelledAt: b.payment.expiresAt }
    : b;

/** What the guest may see. The meeting link is only revealed once the booking is confirmed (free, or payment verified). */
export const toPublic = (b: Booking, s?: AppointmentSettings): PublicBooking => ({
  id: b.id, status: b.status, typeId: b.typeId, typeTitle: b.typeTitle, start: b.start, end: b.end, timezone: b.timezone, name: b.name, cancelledBy: b.cancelledBy,
  meeting: { provider: b.meeting.provider, joinUrl: b.status === 'confirmed' ? b.meeting.joinUrl : '' },
  ...(b.payment ? { payment: {
    amount: b.payment.amount, method: b.payment.method, txId: b.payment.txId, submittedAt: b.payment.submittedAt, expiresAt: b.payment.expiresAt,
    methods: (s?.payment.methods || []).filter(bookingMethod), note: s?.payment.note || { en: '', bn: '' },
  } } : {}),
});

const newToken = (id: string) => `${id}.${randomBytes(18).toString('base64url')}`;

export const loadBookingByToken = async (token: string): Promise<Booking> => {
  const id = String(token || '').split('.')[0];
  if (!/^bk_[a-z0-9]{8,20}$/.test(id)) throw new HttpError(404, 'Booking not found', 'not_found');
  const doc = await getDoc<Booking>(`bookings/${id}.json`);
  if (!doc || !safeEqual(doc.data.token, token)) throw new HttpError(404, 'Booking not found', 'not_found');
  return effective(doc.data);
};

export const listBookings = async (): Promise<Booking[]> => {
  const names = (await listDocs('bookings/')).filter(n => n.endsWith('.json'));
  const out: Booking[] = [];
  for (let i = 0; i < names.length; i += 8) {
    const docs = await Promise.all(names.slice(i, i + 8).map(n => getDoc<Booking>(n)));
    for (const d of docs) if (d) out.push(effective(d.data));
  }
  // An unpaid hold that ran out: remove its calendar event / Zoom meeting once and store it as cancelled.
  const stale = out.filter(b => b.cancelledBy === 'expired' && b.meeting.externalId);
  if (stale.length) {
    const integrations = await loadIntegrations();
    for (const b of stale) {
      const meeting = b.meeting;
      // Decide on the latest copy: a transaction ID submitted meanwhile keeps the booking (and its meeting).
      const saved = await mutateBooking(b.id, cur => {
        if (cur.cancelledBy !== 'expired' || cur.meeting.externalId !== meeting.externalId) throw new HttpError(409, 'changed', 'changed');
        return { ...cur, meeting: { ...cur.meeting, externalId: '' } };
      }).catch(() => null);
      if (!saved) continue;
      Object.assign(b, saved);
      // Removing it failed (Google/Zoom down): put the id back, so the next look at the list tries again.
      if (!(await deleteMeeting(meeting, integrations))) {
        await mutateBooking(b.id, cur => (cur.meeting.externalId ? cur : { ...cur, meeting: { ...cur.meeting, externalId: meeting.externalId } })).catch(() => null);
      }
    }
  }
  return out.sort((a, b) => b.start.localeCompare(a.start));
};

/* ---------- create / cancel ---------- */
export const createBooking = async (input: any, origin: string): Promise<Booking> => {
  const s = await loadSettings();
  // Closed in Settings → Bookings, or the Bookings module switched off in Settings → Profile & business
  const siteSettings = (await loadSiteDoc().catch(() => null))?.data.settings;
  if (!s.enabled || !moduleOn(siteSettings, 'bookings')) throw new HttpError(403, 'Bookings are closed right now.', 'closed');
  const type = s.types.find(t => t.id === input?.typeId && t.active);
  if (!type) throw new HttpError(400, 'Unknown appointment type', 'bad_type');
  // Class bookings and service bookings switch off on their own (Modules Store): the same rule api/site.ts uses to
  // leave those types out of the booking form, checked here before a slot is reserved or a meeting is made.
  if (!categoryOn(siteSettings, typeCategory(type))) throw new HttpError(403, 'Bookings are closed right now.', 'closed');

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
  // A promo code (typed, or from a landing page link) on a session with a price: checked and one use taken here,
  // on the server. A code on a free session is ignored, so a link that adds one never blocks a free booking.
  const promoCode = clean(input?.promo, 40);
  const promo = promoCode && type.price > 0 ? await takePromoForBooking(promoCode, type.id, Math.round(type.price) * 100) : null;
  const price = Math.max(0, Math.round(type.price) - (promo ? promo.off / 100 : 0));
  const paid = isPaidType(type) && s.payment.enabled && !(promo && price === 0);
  const holdUntil = paid ? Math.min(start, Date.now() + Math.max(1, s.payment.holdHours) * 3600_000) : undefined;
  try { await reserve({ id, start, end: end + s.bufferMinutes * 60_000, ...(holdUntil ? { exp: holdUntil } : {}) }); }
  catch (e) { if (promo) await releasePromo(promo.code, promo.off).catch(() => {}); throw e; }

  let made: Booking['meeting'] | null = null;
  try {
    const integrations = await loadIntegrations();
    const booking: Booking = {
      id, token: newToken(id), status: paid ? 'pending_payment' : 'confirmed', typeId: type.id, typeTitle: type.title, category: typeCategory(type),
      start: new Date(start).toISOString(), end: new Date(end).toISOString(), timezone: tz,
      name, email, phone, notes, adminNotes: '',
      ...(type.trial && clean(input?.plan, 60) ? { plan: clean(input.plan, 60) } : {}),
      meeting: { provider: type.provider, joinUrl: '', hostUrl: '', externalId: '', fallback: false, error: '' },
      createdAt: new Date().toISOString(), cancelledAt: '', cancelledBy: '',
      ...(paid ? { payment: {
        amount: promo ? `৳${price}` : type.priceText?.en || (type.price ? `৳${type.price}` : ''), method: '', txId: '', sender: '', submittedAt: '', verifiedAt: '',
        expiresAt: new Date(holdUntil!).toISOString(),
        ...(type.price > 0 ? { price } : {}),
      } } : {}),
      ...(promo ? { promo: { code: promo.code, off: promo.off / 100, price: Math.round(type.price) } } : {}),
    };
    booking.meeting = made = await createMeeting(type, booking, integrations);
    await createDoc(`bookings/${id}.json`, booking);
    made = null; // saved: the meeting now belongs to the booking
    // A trial class makes the guest an enquiry (Tutoring → Enquiries; with Enquiries off they join Students as before)
    if (type.trial) await enquiryFromTrial(booking).catch(e => console.error('enquiry update failed:', e?.message));

    // Best-effort emails (only when Resend is configured; Google Meet also emails via Calendar invites).
    const manageUrl = `${origin}/#booking/${booking.token}`;
    if (paid) void sendMail(integrations, booking.email, `Complete your payment — ${type.title.en}`, paymentPendingHtml(booking, manageUrl, s));
    else void sendMail(integrations, booking.email, `Appointment confirmed — ${type.title.en}`, confirmationHtml(booking, manageUrl));
    if (integrations.resend?.from && await ownerAlertOn('booking', 'email')) void sendMail(integrations, integrations.resend.from.replace(/^.*<|>.*$/g, ''), `New appointment: ${booking.name}`, ownerHtml(booking, s.timezone, `${origin}/#admin`));
    // WhatsApp (Settings → Integrations → WhatsApp; nothing happens while it is off)
    if (!paid) queueWhatsApp('booking_confirmed', { to: booking.phone, values: bookingValues(booking, origin) });
    queueWhatsApp('owner_new_booking', { values: bookingValues(booking, origin, true) });
    return booking;
  } catch (e) {
    await release(id, start).catch(() => {});
    if (promo) await releasePromo(promo.code, promo.off).catch(() => {});
    // The booking was not saved: remove the calendar event / Zoom meeting made for it, so none is left behind.
    if (made?.externalId) await deleteMeeting(made, await loadIntegrations()).catch(() => {});
    throw e;
  }
};

/* ---------- payment ---------- */
/**
 * Read-modify-write of one booking with compare-and-set (CLAUDE.md §2): `fn` sees the latest stored copy (an unpaid
 * hold that ran out reads as cancelled) and throws when the change no longer applies, so a payment check and a
 * cancellation at the same moment cannot both win.
 */
export const mutateBooking = async (id: string, fn: (b: Booking) => Booking): Promise<Booking> => {
  const path = `bookings/${id}.json`;
  for (let i = 0; i < 8; i++) {
    const cur = await getDocForUpdate<Booking>(path);
    if (!cur) throw new HttpError(404, 'Booking not found', 'not_found');
    const next = fn(effective(cur.data));
    try { await putDoc(path, next, { ifMatch: cur.etag }); return next; }
    catch (e) { if (!(e instanceof ConflictError)) throw e; await new Promise(r => setTimeout(r, 30 + Math.random() * 90)); }
  }
  throw new HttpError(409, 'Busy, please try again.', 'busy');
};
const mustAwaitPayment = (b: Booking) => { if (b.status !== 'pending_payment' || !b.payment) throw new HttpError(409, 'This booking is not waiting for a payment.', 'not_pending'); };

export const submitPayment = async (b: Booking, input: any, origin: string): Promise<Booking> => {
  mustAwaitPayment(b);
  const s = await loadSettings();
  const method = s.payment.methods.find(m => m.id === input?.method && bookingMethod(m));
  const txId = clean(input?.txId, 40);
  if (!method) throw new HttpError(400, 'Choose how you paid.', 'bad_method');
  if (txId.length < 4) throw new HttpError(400, 'Enter the transaction ID from your payment message.', 'bad_tx');
  const updated = await mutateBooking(b.id, cur => {
    mustAwaitPayment(cur);
    return { ...cur, payment: { ...cur.payment!, method: method.label, txId, sender: clean(input?.sender, 40), submittedAt: new Date().toISOString(), expiresAt: cur.start } };
  });
  await setHold(b.id, Date.parse(b.start), Date.parse(b.end)); // keep the slot until the session while you verify
  const integrations = await loadIntegrations();
  if (integrations.resend?.from && await ownerAlertOn('payment', 'email')) void sendMail(integrations, integrations.resend.from.replace(/^.*<|>.*$/g, ''), `Payment submitted: ${b.name} (${method.label} ${txId})`, ownerHtml(updated, s.timezone, `${origin}/#admin`));
  queueWhatsApp('owner_payment', { values: [b.name, b.payment?.amount || '', `${method.label} · ${txId}`, b.typeTitle.en] });
  return updated;
};

export const verifyPayment = async (b: Booking, origin: string): Promise<Booking> => {
  mustAwaitPayment(b);
  const updated = await mutateBooking(b.id, cur => { mustAwaitPayment(cur); return { ...cur, status: 'confirmed', payment: { ...cur.payment!, verifiedAt: new Date().toISOString() } }; });
  await setHold(b.id, Date.parse(b.start), undefined);
  const integrations = await loadIntegrations();
  await inviteGuest(updated, integrations); // Google Meet: the guest gets the calendar invite (with the link) only now
  void sendMail(integrations, b.email, `Payment received — your meeting link for ${b.typeTitle.en}`, confirmationHtml(updated, `${origin}/#booking/${b.token}`));
  queueWhatsApp('booking_confirmed', { to: updated.phone, values: bookingValues(updated, origin) });
  return updated;
};

export const cancelBooking = async (b: Booking, by: 'attendee' | 'admin', origin = '') => {
  if (b.status === 'cancelled') return b;
  // A guest can cancel until the session starts; afterwards only the owner can (e.g. to tidy up a no-show).
  if (by === 'attendee' && Date.parse(b.start) <= Date.now()) throw new HttpError(409, 'This session has already started, so it cannot be cancelled here. Please contact us.', 'started');
  let changed = false;
  const updated = await mutateBooking(b.id, cur => {
    changed = cur.status !== 'cancelled';
    return changed ? { ...cur, status: 'cancelled', cancelledAt: new Date().toISOString(), cancelledBy: by } : cur;
  });
  if (!changed) return updated;
  await release(b.id, Date.parse(b.start));
  const integrations = await loadIntegrations();
  await deleteMeeting(b.meeting, integrations);
  // The owner hears about a guest's cancellation (with a reminder to refund when money was paid).
  if (by === 'attendee' && integrations.resend?.from && await ownerAlertOn('booking', 'email')) {
    const s = await loadSettings();
    void sendMail(integrations, integrations.resend.from.replace(/^.*<|>.*$/g, ''), `Cancelled: ${b.name} — ${b.typeTitle.en}`, ownerHtml(updated, s.timezone, `${origin}/#admin`));
  }
  return updated;
};

/** One booking by id, for the dashboard (reads only that booking). */
export const loadBookingById = async (id: unknown): Promise<Booking> => {
  if (typeof id !== 'string' || !/^bk_[a-z0-9]{8,20}$/.test(id)) throw new HttpError(404, 'Booking not found', 'not_found');
  const doc = await getDoc<Booking>(`bookings/${id}.json`);
  if (!doc) throw new HttpError(404, 'Booking not found', 'not_found');
  return effective(doc.data);
};

export const saveBooking = (b: Booking) => mutateBooking(b.id, cur => ({ ...cur, adminNotes: b.adminNotes }));

export const icsFor = (b: Booking) => {
  // RFC 5545 text: backslash, semicolon and comma are escaped, new lines become \n.
  const esc = (t: string) => t.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
  return foldIcs([
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Al Amin//Portfolio Appointments//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
    'BEGIN:VEVENT', `UID:${b.id}@portfolio`, `DTSTAMP:${icsDate(Date.now())}`, `DTSTART:${icsDate(Date.parse(b.start))}`, `DTEND:${icsDate(Date.parse(b.end))}`,
    `SUMMARY:${esc(`${b.typeTitle.en} with Al Amin`)}`, `DESCRIPTION:${esc(`Join: ${b.meeting.joinUrl}`)}`, `LOCATION:${esc(b.meeting.joinUrl)}`, `URL:${b.meeting.joinUrl}`,
    b.status === 'cancelled' ? 'STATUS:CANCELLED' : 'STATUS:CONFIRMED', 'END:VEVENT', 'END:VCALENDAR',
  ]).join('\r\n');
};

/** RFC 5545 line folding: lines longer than 75 octets continue on the next line after a space (never inside a character). */
export const foldIcs = (lines: string[]) => lines.map(line => {
  const out: string[] = [];
  let cur = '';
  let size = 0;
  for (const ch of line) {
    const n = Buffer.byteLength(ch);
    if (size + n > (out.length ? 74 : 75)) { out.push(cur); cur = ''; size = 0; }
    cur += ch; size += n;
  }
  out.push(cur);
  return out.join('\r\n ');
});
