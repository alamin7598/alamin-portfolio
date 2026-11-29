/**
 * Google Calendar sync (one way: this site → the owner's Google Calendar).
 *
 * It uses the Google login the site already has for Meet links (Settings → Integrations → Google Meet & Zoom: client
 * id/secret and the refresh token in private/integrations.json, scope calendar.events), so no new keys are needed.
 * Off silently while Google is not connected or the switch is off; a test copy (TEST_COPY=1) never syncs.
 *
 * Every run reconciles what the dashboard calendar shows (api/_lib/calendar.ts sources: confirmed bookings, program
 * sessions, accepted events …, for the next ~4 months) with the events it made before (connect/gcal-state.json keeps
 * each item's Google event id): new items get an event, changed ones are updated (reschedules), and items that are
 * gone or cancelled have their event removed. Bookings that already have a Google Meet event are left alone.
 *
 * Optional: busy times in that calendar hide clashing booking slots (BUSY_SOURCES in api/_lib/booking.ts). Our own
 * events are not counted (they are the bookings themselves).
 */
import { createHash } from 'node:crypto';
import { ConflictError, createDoc, getDoc, getDocForUpdate, putDoc } from '../store.js';
import { calendarData, CALENDAR_SOURCES } from '../calendar.js';
import '../moduleHooks.js'; // the dashboard calendar's sources (programs …) are registered there
import { loadSettings } from '../booking.js';
import { loadBookingsReadOnly } from '../reports.js';
import { ownerDateOf, zonedToUtc } from '../schedule.js';
import { addDays } from '../../../shared/calendar.js';
import { cleanCalendarId, type GcalSettings, type GcalStatus } from '../../../shared/connect.js';
import { G, gapi, gcalToken, gErr, googleReady, loadGcal } from './gcalAuth.js';
import './gcalBusy.js';
export { loadGcal, saveGcal, setGcalDeps } from './gcalAuth.js';
import type { CalendarEvent } from '../../../shared/calendar.js';

type MapEntry = { id: string; hash: string; cal: string; date: string };
export type GcalState = { map: Record<string, MapEntry>; runningAt?: string; last?: GcalStatus['last'] };

const loadState = async (): Promise<GcalState> => (await getDoc<GcalState>(G.state))?.data || { map: {} };

/** "Test connection": reads one event of the chosen calendar (works with the calendar.events permission). */
export const testGcal = async (calendarId?: string) => {
  const s = await loadGcal();
  const cal = calendarId ? cleanCalendarId(calendarId) : s.calendarId;
  const token = await gcalToken();
  if (!token) throw new Error('Google is not connected yet: connect it under Google Meet & Zoom first.');
  const x = await gapi(token, `${encodeURIComponent(cal)}/events?maxResults=1&singleEvents=true&timeMin=${encodeURIComponent(new Date().toISOString())}`);
  if (!x.ok) throw gErr(x);
  return { calendar: String(x.j?.summary || cal).slice(0, 120), timeZone: String(x.j?.timeZone || '') };
};

/* ------------------------------------------------------------------ what should be in the calendar */

const SKIP_STATUS = new Set(['cancelled', 'pending_payment', 'pending', 'declined', 'rejected', 'waitlist', 'draft']);
export type Item = { key: string; date: string; body: Record<string, unknown>; hash: string };

/** A dashboard calendar entry as a Google event (owner time zone; all-day when it has no time). */
export const toItem = (e: CalendarEvent, tz: string): Item => {
  const summary = [e.title, e.sub].filter(Boolean).join(' · ').slice(0, 250);
  let when: Record<string, unknown>;
  if (e.time) {
    const start = zonedToUtc(e.date, e.time, tz);
    let end = e.endTime ? zonedToUtc(e.date, e.endTime, tz) : start + 3600_000;
    if (end <= start) end += 86400_000;
    when = { start: { dateTime: new Date(start).toISOString(), timeZone: tz }, end: { dateTime: new Date(end).toISOString(), timeZone: tz } };
  } else when = { start: { date: e.date }, end: { date: addDays(e.date, 1) } };
  const body = { summary, description: `From your website dashboard (${e.source}).`, ...when, extendedProperties: { private: { pfSync: '1', pfKey: e.id } }, reminders: { useDefault: true } };
  const hash = createHash('sha1').update(JSON.stringify([summary, when])).digest('hex');
  return { key: e.id, date: e.date, body, hash };
};

/** The items for the chosen sources from `from` to `to` (owner days). */
export const desiredItems = async (s: GcalSettings, from: string, to: string): Promise<{ items: Item[]; tz: string }> => {
  const ranges: [string, string][] = [];
  for (let a = from; a <= to; a = addDays(a, 60)) { const b = addDays(a, 59); ranges.push([a, b < to ? b : to]); }
  const lists = await Promise.all(ranges.map(([a, b]) => calendarData({ from: a, to: b })));
  const tz = lists[0]?.tz || 'Asia/Dhaka';
  // Bookings with a Google Meet event are in the owner's calendar already (api/_lib/meet.ts makes it).
  const withMeet = new Set((await loadBookingsReadOnly().catch(() => [])).filter(b => b.meeting?.provider === 'google_meet' && b.meeting.externalId).map(b => `b:${b.id}`));
  const seen = new Set<string>();
  const items: Item[] = [];
  for (const e of lists.flatMap(x => x.events)) {
    if (seen.has(e.id) || !s.sources.includes(String(e.source))) continue;
    seen.add(e.id);
    if (e.status && SKIP_STATUS.has(e.status)) continue;
    if (e.source === 'bookings' && (e.status !== 'confirmed' || withMeet.has(e.id))) continue;
    items.push(toItem(e, tz));
  }
  return { items, tz };
};

/* ------------------------------------------------------------------ the sync */

export type SyncResult = { ok: boolean; created: number; updated: number; deleted: number; skipped: string; error?: string };
const MAX_WRITES = 150;
const DAYS_AHEAD = 119;

/** Writes the state with compare-and-set (a concurrent "Sync now" can never undo another run's map). */
const writeState = async (fn: (s: GcalState) => GcalState) => {
  for (let i = 0; i < 8; i++) {
    const cur = await getDocForUpdate<GcalState>(G.state);
    const next = fn(cur?.data || { map: {} });
    try { if (cur) await putDoc(G.state, next, { ifMatch: cur.etag }); else await createDoc(G.state, next); return next; }
    catch (e) { if (!(e instanceof ConflictError)) throw e; }
  }
  throw new Error('busy');
};

/**
 * One sync. `force` runs even when the switch is off (used to remove our events after switching off: `removeAll`).
 * Only one run at a time: the run claims the state first (a claim older than 3 minutes is taken over).
 */
export const runGcalSync = async (o: { removeAll?: boolean; now?: number } = {}): Promise<SyncResult> => {
  const none = (skipped: string): SyncResult => ({ ok: true, created: 0, updated: 0, deleted: 0, skipped });
  const s = await loadGcal();
  if (!s.on && !o.removeAll) return none('off');
  let token: string | null;
  try { token = await gcalToken(); } catch (e: any) { token = null; return record({ ok: false, created: 0, updated: 0, deleted: 0, skipped: '', error: String(e?.message || e).slice(0, 200) }); }
  if (!token) return none('google_not_connected');
  const now = o.now ?? Date.now();
  let claimed = false;
  await writeState(st => {
    if (st.runningAt && now - Date.parse(st.runningAt) < 3 * 60_000) return st;
    claimed = true;
    return { ...st, runningAt: new Date(now).toISOString() };
  });
  if (!claimed) return none('running');
  const out: SyncResult = { ok: true, created: 0, updated: 0, deleted: 0, skipped: '' };
  const map = { ...(await loadState()).map };
  try {
    const tz = (await loadSettings()).timezone || 'Asia/Dhaka';
    const today = ownerDateOf(now, tz);
    const from = addDays(today, -1), to = addDays(today, DAYS_AHEAD);
    const { items } = o.removeAll ? { items: [] as Item[] } : await desiredItems(s, from, to);
    const want = new Map(items.map(x => [x.key, x]));
    const cal = encodeURIComponent(s.calendarId);
    let writes = 0;
    const del = async (key: string, m: MapEntry) => {
      const x = await gapi(token!, `${encodeURIComponent(m.cal)}/events/${encodeURIComponent(m.id)}?sendUpdates=none`, { method: 'DELETE' });
      if (!x.ok && x.status !== 404 && x.status !== 410) throw gErr(x);
      delete map[key]; out.deleted++; writes++;
    };
    // Gone, cancelled or moved to another calendar: remove. Past items just leave the map (their event stays).
    for (const [key, m] of Object.entries(map)) {
      if (writes >= MAX_WRITES) break;
      const w = want.get(key);
      if (o.removeAll) { await del(key, m); continue; }
      if (m.cal !== s.calendarId) { await del(key, m); continue; }
      if (w) continue;
      if (m.date < from) { delete map[key]; continue; }
      if (m.date <= to) await del(key, m);
    }
    for (const it of items) {
      if (writes >= MAX_WRITES) { out.skipped = 'more_next_time'; break; }
      const m = map[it.key];
      if (m && m.hash === it.hash) continue;
      if (m) {
        const x = await gapi(token, `${cal}/events/${encodeURIComponent(m.id)}?sendUpdates=none`, { method: 'PATCH', body: it.body });
        writes++;
        if (x.ok) { map[it.key] = { ...m, hash: it.hash, date: it.date }; out.updated++; continue; }
        if (x.status !== 404 && x.status !== 410) throw gErr(x);
        delete map[it.key]; // deleted in Google by hand: made again below
      }
      const x = await gapi(token, `${cal}/events?sendUpdates=none`, { method: 'POST', body: it.body });
      writes++;
      if (!x.ok || !x.j?.id) throw gErr(x);
      map[it.key] = { id: String(x.j.id), hash: it.hash, cal: s.calendarId, date: it.date };
      out.created++;
    }
  } catch (e: any) {
    out.ok = false;
    out.error = String(e?.message || e).slice(0, 200);
  }
  await writeState(st => ({ ...st, map, runningAt: undefined }));
  return record(out, now);
};

const record = async (r: SyncResult, now = Date.now()) => {
  if (r.skipped === 'running') return r;
  await writeState(st => ({ ...st, last: { at: new Date(now).toISOString(), ok: r.ok, created: r.created, updated: r.updated, deleted: r.deleted, ...(r.error ? { error: r.error } : {}) } })).catch(() => undefined);
  return r;
};

/** Status for Settings → Integrations → Google Calendar (no secrets). */
export const gcalStatus = async (): Promise<GcalStatus> => {
  const [settings, st, google] = await Promise.all([loadGcal(), loadState(), googleReady()]);
  return { google, settings, sources: CALENDAR_SOURCES.map(x => x.id), last: st.last, synced: Object.keys(st.map).length };
};

/** Runs a sync now and then (dashboard visits, site traffic, payments), at most every 10 minutes per server. */
let lastAuto = 0;
export const maybeSyncGcal = (minMs = 10 * 60_000) => {
  if (Date.now() - lastAuto < minMs) return;
  lastAuto = Date.now();
  void runGcalSync().catch(e => console.error('calendar sync failed:', e?.message));
};

