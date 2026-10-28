import { handle, json, type Req, type Res } from './_lib/http.js';
import { isConfigured } from './_lib/store.js';
import { loadSiteDoc, normalizeSettings } from './_lib/booking.js';

/** Public site content. Personal meeting links are never exposed here. */
export default handle(async (req: Req, res: Res) => {
  if (!isConfigured()) return json(res, 200, { configured: false, site: null }, { 'Cache-Control': 'public, s-maxage=10' });
  const doc = await loadSiteDoc();
  if (!doc) return json(res, 200, { configured: true, site: null }, { 'Cache-Control': 'public, s-maxage=10, stale-while-revalidate=30' });
  const site = { ...doc.data };
  const a = normalizeSettings(site.appointments);
  site.appointments = { ...a, types: a.types.map(t => ({ ...t, staticLink: '' })) };
  return json(res, 200, { configured: true, site }, { 'Cache-Control': 'public, s-maxage=15, stale-while-revalidate=60' });
});
