import { handle, hostHeader, json, type Req, type Res } from './_lib/http.js';
import { isConfigured } from './_lib/store.js';
import { loadSiteDoc, normalizeSettings } from './_lib/booking.js';
import { bookingMethod, typeCategory } from '../shared/appointments.js';
import { categoryOn } from '../shared/siteLook.js';
import { moduleOn } from '../shared/modules.js';
import { applySeeds } from '../shared/projectSeeds.js';
import { isTestCopy } from './_lib/integrations.js';
import { isLiveHost, liveOrigin, maybeRunDaily } from './_lib/reminders.js';
import { maybeRunWaReminders } from './_lib/whatsapp.js';
import { listBookings } from './_lib/booking.js';
import { publicTeam } from './_lib/team.js';
import { maintenanceFor } from './_lib/maintenance.js';
import { maintenanceOf } from '../shared/controls.js';
import { maybeRunTutoring } from './_lib/tutoring/reminders.js';
import { maybeSyncGcal } from './_lib/connect/gcal.js';

/**
 * Browsers always re-check (so a reload after saving never shows an old copy); only Vercel's CDN keeps
 * a copy for a few seconds. The owner's browser adds ?v=<revision> after a save, which skips that copy too.
 */
const CACHE = { 'Cache-Control': 'no-cache', 'Vercel-CDN-Cache-Control': 'max-age=10, stale-while-revalidate=30' };

/** Public site content. Personal meeting links are never exposed here. */
export default handle(async (req: Req, res: Res) => {
  // Billing reminders once a day, started by ordinary site traffic when no cron job is set up
  if (isConfigured()) maybeRunDaily(hostHeader(req));
  // WhatsApp booking reminders (only when WhatsApp is set up and the reminder rule is on)
  if (isConfigured() && isLiveHost(hostHeader(req))) maybeRunWaReminders({ list: listBookings, origin: liveOrigin() });
  // Tutoring: program session reminders, fee reminders, automatic certificates (api/_lib/tutoring/reminders.ts)
  if (isConfigured()) maybeRunTutoring(hostHeader(req));
  // Google Calendar sync (when switched on), at most every 10 minutes, from the live site's traffic
  if (isConfigured() && isLiveHost(hostHeader(req))) maybeSyncGcal();
  if (!isConfigured()) return json(res, 200, { configured: false, site: null }, CACHE);
  const doc = await loadSiteDoc();
  if (!doc) return json(res, 200, { configured: true, site: null }, CACHE);
  // Settings → Maintenance mode: visitors' app shows "Back soon" (src/components/Maintenance.tsx); the signed-in owner
  // sees the site. Either answer depends on the cookie, so neither may be kept by a shared cache.
  let cache: Record<string, string> = CACHE;
  if (maintenanceOf(doc.data.settings)) {
    const m = await maintenanceFor(req, doc.data.settings);
    if (m) return json(res, 200, { configured: true, site: null, maintenance: { message: m.message } }, { 'Cache-Control': 'no-store' });
    cache = { 'Cache-Control': 'private, no-store', 'Vercel-CDN-Cache-Control': 'no-store' };
  }
  const { rev: _rev, savedAt: _savedAt, seeds: _seeds, ...site } = applySeeds({ ...doc.data });
  // A test copy never reports visits into the live site's Google Analytics
  if (isTestCopy() && site.settings) site.settings = { ...site.settings, gaId: '', tracking: undefined };
  // The dashboard clock's location (Settings → Profile & business → Dashboard clock) is for the owner only
  if (site.settings && 'sky' in site.settings) { const { sky: _sky, ...rest } = site.settings; site.settings = rest; }
  // Team settings (roles, pay kinds, payout day) are for the owner only; "My team" gets only public member fields,
  // and only while Modules → Team → "My team on the website" is on (api/_lib/team.ts publicTeam)
  const team = await publicTeam(site.settings || {}).catch(() => []);
  if (site.settings && 'team' in site.settings) { const { team: _team, ...rest } = site.settings; site.settings = rest; }
  // The owner's alert choices and setup checklist are dashboard-only too
  if (site.settings) { const { notify: _n, setup: _su, ...rest } = site.settings; site.settings = rest; }
  const a = normalizeSettings(site.appointments);
  // Guests see only the payment methods that are set up and meant for bookings (Settings → Payments).
  // Bookings switched off in Settings: the site shows no booking form.
  if (!moduleOn(site.settings, 'bookings')) a.enabled = false;
  // Tutoring or service sessions switched off in the Modules Store leave the booking list (and the chooser).
  site.appointments = { ...a, types: a.types.filter(t => categoryOn(site.settings, typeCategory(t))).map(t => ({ ...t, staticLink: '' })), payment: { ...a.payment, methods: a.payment.methods.filter(bookingMethod) } };
  // Shown only once it has a file; the file itself is only handed out after the visitor fills in the form (api/leads.ts)
  if (site.content?.leadMagnet && !moduleOn(site.settings, 'leads')) site.content = { ...site.content, leadMagnet: { ...site.content.leadMagnet, enabled: false } };
  if (site.content?.leadMagnet) site.content = { ...site.content, leadMagnet: { ...site.content.leadMagnet, enabled: site.content.leadMagnet.enabled === true && !!String(site.content.leadMagnet.fileUrl || '').trim(), fileUrl: '' } };
  return json(res, 200, { configured: true, site: team.length ? { ...site, team } : site }, cache);
});
