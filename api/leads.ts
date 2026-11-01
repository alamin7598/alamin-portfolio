import { clientIp, handle, HttpError, json, origin, readBody, type Req, type Res } from './_lib/http.js';
import { isConfigured } from './_lib/store.js';
import { loadSiteDoc } from './_lib/booking.js';
import { addLead, parseLead } from './_lib/leads.js';

// small in-memory throttle (per warm instance) against form spam
const hits = new Map<string, number[]>();
const throttle = (ip: string, max = 10, windowMs = 60 * 60_000) => {
  const now = Date.now();
  const arr = (hits.get(ip) || []).filter(t => now - t < windowMs);
  if (arr.length >= max) throw new HttpError(429, 'Too many requests. Please try again later.', 'rate_limited');
  arr.push(now); hits.set(ip, arr);
};

/** Public: name + email + WhatsApp in, free guide link out. The link is never in the public site data. */
export default handle(async (req: Req, res: Res) => {
  if (String(req.query.action || '') !== 'submit' || req.method !== 'POST') throw new HttpError(404, 'Not found', 'not_found');
  if (!isConfigured()) throw new HttpError(503, 'Not available yet.', 'not_configured');
  throttle(clientIp(req));
  const g = (await loadSiteDoc())?.data.content?.leadMagnet;
  const fileUrl = typeof g?.fileUrl === 'string' ? g.fileUrl.trim() : '';
  if (!g?.enabled || !fileUrl) throw new HttpError(404, 'This guide is not available right now.', 'no_guide');
  const lead = parseLead(await readBody(req));
  if (lead) await addLead(lead, String(g.title?.en || 'Free guide').slice(0, 120), origin(req));
  return json(res, 200, { ok: true, fileUrl });
});
