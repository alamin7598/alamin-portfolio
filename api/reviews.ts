import { clientIp, handle, HttpError, json, readBody, type Req, type Res } from './_lib/http.js';
import { isConfigured } from './_lib/store.js';
import { parseSubmission, savePending } from './_lib/reviews.js';

// small in-memory throttle (per warm instance) against review spam
const hits = new Map<string, number[]>();
const throttle = (ip: string, max = 8, windowMs = 60 * 60_000) => {
  const now = Date.now();
  const arr = (hits.get(ip) || []).filter(t => now - t < windowMs);
  if (arr.length >= max) throw new HttpError(429, 'Too many reviews from this connection. Please try again later.', 'rate_limited');
  arr.push(now); hits.set(ip, arr);
};

/** Public: anyone with the review link can send a review; it waits for the owner's approval. */
export default handle(async (req: Req, res: Res) => {
  if (!isConfigured()) throw new HttpError(503, 'Reviews are not available yet.', 'not_configured');
  if (String(req.query.action || '') === 'submit' && req.method === 'POST') {
    throttle(clientIp(req));
    const parsed = parseSubmission(await readBody(req));
    if (parsed) await savePending(parsed); // bot submissions get the same reply but are not stored
    return json(res, 201, { ok: true });
  }
  throw new HttpError(404, 'Not found', 'not_found');
});
