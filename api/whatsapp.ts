import { handle, json, HttpError, type Req, type Res } from './_lib/http.js';
import { isConfigured } from './_lib/store.js';
import { safeEqual } from './_lib/auth.js';
import { handleWebhook, metaJson, verifySignature, waEnv } from './_lib/whatsapp.js';

/**
 * WhatsApp webhook (Meta Cloud API), CLAUDE.md §4. Register https://<site>/api/whatsapp in the Meta app
 * (WhatsApp → Configuration → Webhook) with WA_VERIFY_TOKEN, and subscribe to "messages".
 *   GET   Meta's verification: hub.mode=subscribe + hub.verify_token → answers hub.challenge.
 *   POST  messages and delivery statuses, accepted only with a valid X-Hub-Signature-256 over the raw body.
 */

/** Ask hosts that parse bodies themselves to leave this one raw: the signature covers the exact bytes. */
export const config = { api: { bodyParser: false } };

const MAX = 1_000_000;

/**
 * The exact request body. Our Node server (server/index.mjs) leaves the stream unread; on Vercel the body may already
 * be buffered (rawBody / a Buffer or string body). Returns null when only a parsed object is left (checked separately).
 */
const rawBody = async (req: Req): Promise<Buffer | null> => {
  const r = (req as any).rawBody;
  if (Buffer.isBuffer(r)) return r;
  if (typeof r === 'string') return Buffer.from(r);
  if (!(req as any).readableEnded) {
    const chunks: Buffer[] = [];
    let size = 0;
    for await (const c of req as any) {
      const b = Buffer.isBuffer(c) ? c : Buffer.from(c);
      size += b.length;
      if (size > MAX) throw new HttpError(413, 'Payload too large');
      chunks.push(b);
    }
    if (size) return Buffer.concat(chunks);
  }
  const body = (req as any).body;
  if (Buffer.isBuffer(body)) return body;
  if (typeof body === 'string') return Buffer.from(body);
  return null;
};

export default handle(async (req: Req, res: Res) => {
  const e = waEnv();
  if (req.method === 'GET' || req.method === 'HEAD') {
    const q = req.query;
    const mode = String(q['hub.mode'] || ''), token = String(q['hub.verify_token'] || ''), challenge = String(q['hub.challenge'] || '');
    if (!e.verifyToken || mode !== 'subscribe' || !safeEqual(token, e.verifyToken) || !/^[\w.-]{1,200}$/.test(challenge)) throw new HttpError(403, 'Forbidden', 'forbidden');
    res.status(200);
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    res.send(req.method === 'HEAD' ? '' : challenge);
    return;
  }
  if (req.method !== 'POST') throw new HttpError(405, 'Method not allowed', 'method');
  // Switched off until the app secret is set: nothing unsigned is ever accepted.
  if (!e.appSecret) throw new HttpError(503, 'WhatsApp webhook is not set up.', 'wa_off');
  const sig = req.headers['x-hub-signature-256'];
  const raw = await rawBody(req);
  let payload: unknown;
  if (raw) {
    if (!verifySignature(raw, sig, e.appSecret)) throw new HttpError(401, 'Bad signature', 'bad_signature');
    try { payload = JSON.parse(raw.toString('utf8')); } catch { throw new HttpError(400, 'Invalid JSON'); }
  } else {
    // Only a parsed body is available: it must still match the signature byte for byte in Meta's JSON style.
    const parsed = (req as any).body;
    if (!parsed || typeof parsed !== 'object' || !(verifySignature(metaJson(parsed), sig, e.appSecret) || verifySignature(JSON.stringify(parsed), sig, e.appSecret))) throw new HttpError(401, 'Bad signature', 'bad_signature');
    payload = parsed;
  }
  if (!isConfigured()) return json(res, 200, { ok: true });
  await handleWebhook(payload);
  return json(res, 200, { ok: true });
});
