import { handle, hostHeader, json, type Req, type Res } from './_lib/http.js';
import { isConfigured } from './_lib/store.js';
import { loadSiteDoc, normalizeSettings } from './_lib/booking.js';
import { bookingMethod } from '../shared/appointments.js';
import { applySeeds } from '../shared/projectSeeds.js';
import { isTestCopy } from './_lib/integrations.js';
import { maybeRunDaily } from './_lib/reminders.js';

/**
 * Browsers always re-check (so a reload after saving never shows an old copy); only Vercel's CDN keeps
 * a copy for a few seconds. The owner's browser adds ?v=<revision> after a save, which skips that copy too.
 */
const CACHE = { 'Cache-Control': 'no-cache', 'Vercel-CDN-Cache-Control': 'max-age=10, stale-while-revalidate=30' };

/** Public site content. Personal meeting links are never exposed here. */
export default handle(async (req: Req, res: Res) => {
  // Billing reminders once a day, started by ordinary site traffic when no cron job is set up
  if (isConfigured()) maybeRunDaily(hostHeader(req));
  if (!isConfigured()) return json(res, 200, { configured: false, site: null }, CACHE);
  const doc = await loadSiteDoc();
  if (!doc) return json(res, 200, { configured: true, site: null }, CACHE);
  const { rev: _rev, savedAt: _savedAt, seeds: _seeds, ...site } = applySeeds({ ...doc.data });
  // A test copy never reports visits into the live site's Google Analytics
  if (isTestCopy() && site.settings) site.settings = { ...site.settings, gaId: '' };
  const a = normalizeSettings(site.appointments);
  // Guests see only the payment methods that are set up and meant for bookings (Settings → Payments).
  site.appointments = { ...a, types: a.types.map(t => ({ ...t, staticLink: '' })), payment: { ...a.payment, methods: a.payment.methods.filter(bookingMethod) } };
  // Shown only once it has a file; the file itself is only handed out after the visitor fills in the form (api/leads.ts)
  if (site.content?.leadMagnet) site.content = { ...site.content, leadMagnet: { ...site.content.leadMagnet, enabled: site.content.leadMagnet.enabled === true && !!String(site.content.leadMagnet.fileUrl || '').trim(), fileUrl: '' } };
  return json(res, 200, { configured: true, site }, CACHE);
});
