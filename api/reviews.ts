import { clientIp, handle, HttpError, json, readBody, type Req, type Res, makeThrottle } from './_lib/http.js';
import { isConfigured } from './_lib/store.js';
import { parseSubmission, savePending } from './_lib/reviews.js';

// in-memory rate limit per address and overall (see makeThrottle)
const throttle = makeThrottle({ max: 8, windowMs: 60 * 60_000, globalMax: 40, message: 'Too many reviews from this connection. Please try again later.' });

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
