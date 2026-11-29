import { clientIp, handle, HttpError, json, origin, readBody, type Req, type Res, makeThrottle } from './_lib/http.js';
import { isConfigured } from './_lib/store.js';
import { loadSiteDoc } from './_lib/booking.js';
import { addLead, parseLead } from './_lib/leads.js';
import { moduleOn } from '../shared/modules.js';

// in-memory rate limit per address and overall (see makeThrottle)
const throttle = makeThrottle({ max: 10, windowMs: 60 * 60_000, globalMax: 60 });

/** Public: name + email + WhatsApp in, free guide link out. The link is never in the public site data. */
export default handle(async (req: Req, res: Res) => {
  if (String(req.query.action || '') !== 'submit' || req.method !== 'POST') throw new HttpError(404, 'Not found', 'not_found');
  if (!isConfigured()) throw new HttpError(503, 'Not available yet.', 'not_configured');
  throttle(clientIp(req));
  const sd = (await loadSiteDoc())?.data;
  const g = moduleOn(sd?.settings, 'leads') ? sd?.content?.leadMagnet : null; // "Free guide & leads" switched off: no guide
  const fileUrl = typeof g?.fileUrl === 'string' ? g.fileUrl.trim() : '';
  if (!g?.enabled || !fileUrl) throw new HttpError(404, 'This guide is not available right now.', 'no_guide');
  const lead = parseLead(await readBody(req));
  if (lead) await addLead(lead, String(g.title?.en || 'Free guide').slice(0, 120), origin(req));
  return json(res, 200, { ok: true, fileUrl });
});
