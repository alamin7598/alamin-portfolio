import { handle, json, readBody, origin, HttpError, type Req, type Res } from './_lib/http.js';
import { isConfigured } from './_lib/store.js';
import { cancelBooking, createBooking, icsFor, loadBookingByToken, loadSettings, submitPayment, takenForOwnerDate, toPublic } from './_lib/booking.js';
import { isDateStr, ownerDateOf, slotsForDate } from './_lib/schedule.js';
import { clientIp } from './_lib/http.js';

// very small in-memory throttle (per warm instance) against booking spam
const hits = new Map<string, number[]>();
const throttle = (ip: string, max = 8, windowMs = 10 * 60_000) => {
  const now = Date.now();
  const arr = (hits.get(ip) || []).filter(t => now - t < windowMs);
  if (arr.length >= max) throw new HttpError(429, 'Too many requests. Please try again later.', 'rate_limited');
  arr.push(now); hits.set(ip, arr);
};

export default handle(async (req: Req, res: Res) => {
  if (!isConfigured()) throw new HttpError(503, 'Booking is not available yet.', 'not_configured');
  const action = String(req.query.action || '');

  if (action === 'availability' && req.method === 'GET') {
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
    // month overview: which dates have at least one free slot
    const month = String(req.query.month || '');
    if (!/^\d{4}-\d{2}$/.test(month)) throw new HttpError(400, 'Bad month', 'bad_month');
    const [y, m] = month.split('-').map(Number);
    const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
    const days: Record<string, number> = {};
    const today = ownerDateOf(now, s.timezone);
    for (let d = 1; d <= last; d++) {
      const ds = `${month}-${String(d).padStart(2, '0')}`;
      if (ds < today) continue;
      const taken = await takenForOwnerDate(s, ds);
      const n = slotsForDate(s, type, ds, now, taken).length;
      if (n) days[ds] = n;
    }
    return json(res, 200, { days, timezone: s.timezone });
  }

  if (action === 'book' && req.method === 'POST') {
    throttle(clientIp(req));
    const body = await readBody(req);
    const b = await createBooking(body, origin(req));
    return json(res, 201, { booking: toPublic(b, await loadSettings()), token: b.token, fallback: b.meeting.fallback });
  }

  if (action === 'booking' && req.method === 'GET') {
    const b = await loadBookingByToken(String(req.query.token || ''));
    return json(res, 200, { booking: toPublic(b, await loadSettings()) });
  }

  if (action === 'cancel' && req.method === 'POST') {
    throttle(clientIp(req), 20);
    const body = await readBody(req);
    const b = await loadBookingByToken(String(body?.token || ''));
    const done = await cancelBooking(b, 'attendee');
    return json(res, 200, { booking: toPublic(done, await loadSettings()) });
  }

  if (action === 'pay' && req.method === 'POST') {
    throttle(clientIp(req), 10);
    const body = await readBody(req);
    const b = await loadBookingByToken(String(body?.token || ''));
    const done = await submitPayment(b, body, origin(req));
    return json(res, 200, { booking: toPublic(done, await loadSettings()) });
  }

  if (action === 'ics' && req.method === 'GET') {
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
