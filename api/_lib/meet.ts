import { randomBytes } from 'node:crypto';
import type { AppointmentType, Booking, Provider } from '../../shared/appointments.js';
import type { Integrations } from './integrations.js';

type Meeting = Booking['meeting'];
const empty = (provider: Provider): Meeting => ({ provider, joinUrl: '', hostUrl: '', externalId: '', fallback: false, error: '' });

const f = async (url: string, init: RequestInit & { timeoutMs?: number } = {}) => {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), init.timeoutMs ?? 12000);
  try { return await fetch(url, { ...init, signal: ctrl.signal }); } finally { clearTimeout(t); }
};

/* ---------- Jitsi (no account needed) ---------- */
const jitsi = (type: AppointmentType): Meeting => {
  const slug = type.id.replace(/[^a-z0-9]/gi, '').slice(0, 14) || 'meeting';
  const url = `https://meet.jit.si/AlAmin-${slug}-${randomBytes(5).toString('hex')}`;
  return { ...empty('jitsi'), joinUrl: url, hostUrl: url };
};

/* ---------- Google Calendar -> Google Meet ---------- */
const googleToken = async (g: NonNullable<Integrations['google']>) => {
  const r = await f('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: g.clientId, client_secret: g.clientSecret, refresh_token: g.refreshToken || '', grant_type: 'refresh_token' }),
  });
  const j: any = await r.json().catch(() => ({}));
  if (!r.ok || !j.access_token) throw new Error(`Google token error: ${j.error_description || j.error || r.status}`);
  return j.access_token as string;
};

/** A paid booking waiting for payment gets the event without the guest, so Google does not email them the Meet link yet. */
export const googleEventBody = (type: AppointmentType, b: Booking, lang = 'en', withGuest = b.status !== 'pending_payment') => ({
  summary: `${type.title.en} — ${b.name}`,
  description: `Booked via portfolio.\n\nName: ${b.name}\nEmail: ${b.email}${b.phone ? `\nPhone: ${b.phone}` : ''}${b.notes ? `\n\nNotes: ${b.notes}` : ''}`,
  start: { dateTime: b.start, timeZone: 'UTC' },
  end: { dateTime: b.end, timeZone: 'UTC' },
  attendees: withGuest ? [{ email: b.email, displayName: b.name }] : [],
  conferenceData: { createRequest: { requestId: b.id, conferenceSolutionKey: { type: 'hangoutsMeet' } } },
  reminders: { useDefault: true },
  guestsCanSeeOtherGuests: false,
});

const googleMeet = async (type: AppointmentType, b: Booking, i: Integrations): Promise<Meeting> => {
  const g = i.google;
  if (!g?.clientId || !g.clientSecret || !g.refreshToken) throw new Error('Google is not connected');
  const token = await googleToken(g);
  const guest = b.status !== 'pending_payment';
  const r = await f(`https://www.googleapis.com/calendar/v3/calendars/primary/events?conferenceDataVersion=1&sendUpdates=${guest ? 'all' : 'none'}`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(googleEventBody(type, b)),
  });
  const j: any = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`Google Calendar error: ${j?.error?.message || r.status}`);
  const link = j.hangoutLink || j.conferenceData?.entryPoints?.find((e: any) => e.entryPointType === 'video')?.uri;
  if (!link) throw new Error('Google did not return a Meet link');
  return { ...empty('google_meet'), joinUrl: link, hostUrl: link, externalId: j.id || '' };
};

/* ---------- Zoom (Server-to-Server OAuth) ---------- */
const zoomToken = async (z: NonNullable<Integrations['zoom']>) => {
  const basic = Buffer.from(`${z.clientId}:${z.clientSecret}`).toString('base64');
  const r = await f(`https://zoom.us/oauth/token?grant_type=account_credentials&account_id=${encodeURIComponent(z.accountId)}`, {
    method: 'POST', headers: { Authorization: `Basic ${basic}` },
  });
  const j: any = await r.json().catch(() => ({}));
  if (!r.ok || !j.access_token) throw new Error(`Zoom token error: ${j.reason || j.error || r.status}`);
  return j.access_token as string;
};

export const zoomMeetingBody = (type: AppointmentType, b: Booking) => ({
  topic: `${type.title.en} — ${b.name}`,
  type: 2,
  start_time: b.start.replace(/\.\d{3}Z$/, 'Z'),
  duration: type.duration,
  timezone: 'UTC',
  agenda: b.notes || `Booked via portfolio by ${b.name} (${b.email})`,
  settings: { join_before_host: true, waiting_room: false, host_video: true, participant_video: true, approval_type: 2, audio: 'both' },
});

const zoom = async (type: AppointmentType, b: Booking, i: Integrations): Promise<Meeting> => {
  const z = i.zoom;
  if (!z?.accountId || !z.clientId || !z.clientSecret) throw new Error('Zoom is not connected');
  const token = await zoomToken(z);
  const r = await f('https://api.zoom.us/v2/users/me/meetings', {
    method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify(zoomMeetingBody(type, b)),
  });
  const j: any = await r.json().catch(() => ({}));
  if (!r.ok || !j.join_url) throw new Error(`Zoom error: ${j.message || r.status}`);
  return { ...empty('zoom'), joinUrl: j.join_url, hostUrl: j.start_url || j.join_url, externalId: String(j.id || '') };
};

/* ---------- public ---------- */
export const createMeeting = async (type: AppointmentType, b: Booking, i: Integrations): Promise<Meeting> => {
  try {
    if (type.provider === 'google_meet') return await googleMeet(type, b, i);
    if (type.provider === 'zoom') return await zoom(type, b, i);
    if (type.provider === 'static') {
      if (!/^https?:\/\//i.test(type.staticLink)) throw new Error('No meeting link configured for this appointment type');
      return { ...empty('static'), joinUrl: type.staticLink, hostUrl: type.staticLink };
    }
    return jitsi(type);
  } catch (e: any) {
    console.error('Meeting provider failed, using Jitsi fallback:', e?.message);
    return { ...jitsi(type), fallback: true, error: String(e?.message || 'provider error').slice(0, 300) };
  }
};

/** After the payment is verified: add the guest to the Google event, so Google sends them the invite with the link. */
export const inviteGuest = async (b: Booking, i: Integrations) => {
  try {
    if (b.meeting.provider !== 'google_meet' || !b.meeting.externalId || !i.google?.refreshToken) return;
    const token = await googleToken(i.google);
    const r = await f(`https://www.googleapis.com/calendar/v3/calendars/primary/events/${encodeURIComponent(b.meeting.externalId)}?sendUpdates=all`, {
      method: 'PATCH', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ attendees: [{ email: b.email, displayName: b.name }] }),
    });
    if (!r.ok) console.error('inviteGuest failed:', r.status);
  } catch (e: any) { console.error('inviteGuest failed:', e?.message); }
};

/** Removes the calendar event / Zoom meeting. true when it is gone (or there was none to remove). */
export const deleteMeeting = async (m: Booking['meeting'], i: Integrations): Promise<boolean> => {
  try {
    if (m.provider === 'google_meet' && m.externalId && i.google?.refreshToken) {
      const token = await googleToken(i.google);
      const r = await f(`https://www.googleapis.com/calendar/v3/calendars/primary/events/${encodeURIComponent(m.externalId)}?sendUpdates=all`, { method: 'DELETE', headers: { Authorization: `Bearer ${token}` } });
      if (!r.ok && r.status !== 404 && r.status !== 410) throw new Error(`Google Calendar ${r.status}`); // already gone counts as removed
    } else if (m.provider === 'zoom' && m.externalId && i.zoom) {
      const token = await zoomToken(i.zoom);
      const r = await f(`https://api.zoom.us/v2/meetings/${encodeURIComponent(m.externalId)}`, { method: 'DELETE', headers: { Authorization: `Bearer ${token}` } });
      if (!r.ok && r.status !== 404) throw new Error(`Zoom ${r.status}`);
    }
    return true;
  } catch (e: any) { console.error('deleteMeeting failed:', e?.message); return false; }
};

/** Used by the dashboard "Test connection" buttons. */
export const testGoogle = async (i: Integrations) => {
  if (!i.google?.refreshToken) throw new Error('Not connected yet — click "Connect Google".');
  const token = await googleToken(i.google);
  const r = await f('https://www.googleapis.com/calendar/v3/calendars/primary', { headers: { Authorization: `Bearer ${token}` } });
  const j: any = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j?.error?.message || `HTTP ${r.status}`);
  return { calendar: j.summary || j.id };
};
export const testZoom = async (i: Integrations) => {
  if (!i.zoom?.accountId) throw new Error('Zoom credentials are missing.');
  const token = await zoomToken(i.zoom);
  const r = await f('https://api.zoom.us/v2/users/me', { headers: { Authorization: `Bearer ${token}` } });
  const j: any = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j?.message || `HTTP ${r.status}`);
  return { account: j.email || j.id };
};
