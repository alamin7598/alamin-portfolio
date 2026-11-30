import { handle, json, readBody, origin, HttpError, type Req, type Res, makeThrottle } from './_lib/http.js';
import { isConfigured } from './_lib/store.js';
import { cancelBooking, createBooking, icsFor, loadBookingByToken, loadSettings, submitPayment, takenForOwnerDate, takenForOwnerRange, toPublic } from './_lib/booking.js';
import { isDateStr, ownerDateOf, slotsForDate } from './_lib/schedule.js';
import { clientIp } from './_lib/http.js';
import './_lib/connect/gcalBusy.js'; // optional: busy times in the owner's Google Calendar hide booking slots

// in-memory rate limit per address and overall (see makeThrottle)
const throttle = makeThrottle({ max: 8, windowMs: 10 * 60_000, globalMax: 120 });
// calendar look-ups: every visitor who opens the booking calendar makes a few
const lookups = makeThrottle({ max: 120, windowMs: 10 * 60_000, globalMax: 4000 });

export default handle(async (req: Req, res: Res) => {
  // Read-only actions answer HEAD like GET (CLAUDE.md §1); the server sends no body for HEAD.
  const get = req.method === 'GET' || req.method === 'HEAD';
  if (!isConfigured()) throw new HttpError(503, 'Booking is not available yet.', 'not_configured');
  const action = String(req.query.action || '');

  if (action === 'availability' && get) {
    lookups(clientIp(req));
    const s = await loadSettings();
    const type = s.types.find(t => t.id === String(req.query.type) && t.active);
    if (!type) throw new HttpError(400, 'Unknown appointment type', 'bad_type');
    const now = Date.now();
    const date = String(req.query.date || '');
    if (date) {
      if (!isDateStr(date)) throw new HttpError(400, 'Bad date', 'bad_date');
      const taken = await takenForOwnerDate(s, date);
      return json(res, 200, { slots: slotsForDate(s, type, date, now, taken).map(ms => new Date(ms).toISOString()), timezone: s.timezone });
    }
    // Month overview: every free slot of the month in one response. All reservations for the month
    // are read in a single parallel batch (reading day by day took ~9 s), so the calendar and the
    // times of any day show without another request.
    const month = String(req.query.month || '');
    if (!/^\d{4}-\d{2}$/.test(month)) throw new HttpError(400, 'Bad month', 'bad_month');
    const [y, m] = month.split('-').map(Number);
    const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
    const today = ownerDateOf(now, s.timezone);
    // Only days that can be booked (today … maxDaysAhead): a month far ahead costs no storage reads at all.
    const lastBookable = ownerDateOf(now + s.maxDaysAhead * 86400_000, s.timezone);
    const dates = Array.from({ length: last }, (_, i) => `${month}-${String(i + 1).padStart(2, '0')}`).filter(ds => ds >= today && ds <= lastBookable);
    const days: Record<string, number> = {};
    const slots: Record<string, string[]> = {};
    if (dates.length) {
      const taken = await takenForOwnerRange(s, dates[0], dates[dates.length - 1]);
      for (const ds of dates) {
        const list = slotsForDate(s, type, ds, now, taken);
        if (list.length) { days[ds] = list.length; slots[ds] = list.map(ms => new Date(ms).toISOString()); }
      }
    }
    return json(res, 200, { days, slots, timezone: s.timezone });
  }

  if (action === 'book' && req.method === 'POST') {
    throttle(clientIp(req));
    const body = await readBody(req);
    const b = await createBooking(body, origin(req));
    return json(res, 201, { booking: toPublic(b, await loadSettings()), token: b.token, fallback: b.meeting.fallback });
  }

  if (action === 'booking' && get) {
    const b = await loadBookingByToken(String(req.query.token || ''));
    return json(res, 200, { booking: toPublic(b, await loadSettings()) });
  }

  if (action === 'cancel' && req.method === 'POST') {
    throttle(clientIp(req), 20);
    const body = await readBody(req);
    const b = await loadBookingByToken(String(body?.token || ''));
    const done = await cancelBooking(b, 'attendee', origin(req));
    return json(res, 200, { booking: toPublic(done, await loadSettings()) });
  }

  if (action === 'pay' && req.method === 'POST') {
    throttle(clientIp(req), 10);
    const body = await readBody(req);
    const b = await loadBookingByToken(String(body?.token || ''));
    const done = await submitPayment(b, body, origin(req));
    return json(res, 200, { booking: toPublic(done, await loadSettings()) });
  }

  if (action === 'ics' && get) {
    const b = await loadBookingByToken(String(req.query.token || ''));
    if (b.status === 'pending_payment') throw new HttpError(409, 'The calendar file is available once payment is verified.', 'not_confirmed');
    res.status(200);
    res.setHeader('Content-Type', 'text/calendar; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="appointment.ics"');
    res.setHeader('Cache-Control', 'no-store');
    res.send(icsFor(b));
    return;
  }

  throw new HttpError(404, 'Not found', 'not_found');
});
