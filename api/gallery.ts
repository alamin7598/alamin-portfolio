import { handle, HttpError, type Req, type Res } from './_lib/http.js';
import { getDoc, isConfigured } from './_lib/store.js';

/** Public: streams an image uploaded from the dashboard (ids are unguessable and immutable, so cache hard). */
export default handle(async (req: Req, res: Res) => {
  const id = String(req.query.id || '');
  if (!/^[a-f0-9]{24}$/.test(id) || !isConfigured()) throw new HttpError(404, 'Not found', 'not_found');
  const doc = await getDoc<{ mime: string; b64: string }>(`gallery/${id}.json`);
  if (!doc) throw new HttpError(404, 'Not found', 'not_found');
  res.status(200);
  res.setHeader('Content-Type', doc.data.mime);
  res.setHeader('Cache-Control', 'public, max-age=31536000, s-maxage=31536000, immutable');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.send(Buffer.from(doc.data.b64, 'base64'));
});
