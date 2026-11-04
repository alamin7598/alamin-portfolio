import type { VercelRequest, VercelResponse } from '@vercel/node';

export type Req = VercelRequest;
export type Res = VercelResponse;

export const json = (res: Res, status: number, body: unknown, headers: Record<string, string> = {}) => {
  res.status(status);
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  for (const [k, v] of Object.entries(headers)) res.setHeader(k, v);
  res.send(JSON.stringify(body));
};

/** Parsed JSON body. `maxBytes` caps a streamed body (Vercel parses bodies itself, up to 4.5 MB). */
export const readBody = async (req: Req, maxBytes = 1_500_000): Promise<any> => {
  if (req.body && typeof req.body === 'object') return req.body;
  if (typeof req.body === 'string' && req.body) {
    try { return JSON.parse(req.body); } catch { return {}; }
  }
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const c of req as any) {
    const b = Buffer.isBuffer(c) ? c : Buffer.from(c);
    size += b.length;
    if (size > maxBytes) throw new HttpError(413, 'Payload too large');
    chunks.push(b);
  }
  const raw = Buffer.concat(chunks).toString('utf8');
  if (!raw) return {};
  try { return JSON.parse(raw); } catch { throw new HttpError(400, 'Invalid JSON'); }
};

export class HttpError extends Error {
  status: number;
  code: string;
  constructor(status: number, message: string, code = '') {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export const getCookie = (req: Req, name: string): string => {
  const header = req.headers.cookie || '';
  for (const part of header.split(';')) {
    const [k, ...v] = part.trim().split('=');
    if (k !== name) continue;
    // A malformed value (a stray "%") must read as "no cookie", not crash the request.
    try { return decodeURIComponent(v.join('=')); } catch { return ''; }
  }
  return '';
};

export const clientIp = (req: Req): string => {
  const fwd = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim();
  return fwd || (req.socket && req.socket.remoteAddress) || 'unknown';
};

/**
 * The site's public address, used in emails, the Google sign-in redirect and SEO pages.
 * SITE_URL (e.g. https://portfolio.alamin.us) wins when set: outside Vercel the Host header comes
 * from the visitor and could otherwise put someone else's domain into links we send out.
 */
export const origin = (req: Req): string => {
  const fixed = String(process.env.SITE_URL || '').trim().replace(/\/+$/, '');
  if (/^https?:\/\/[^/\s]+$/i.test(fixed)) return fixed;
  const proto = String(req.headers['x-forwarded-proto'] || 'https').split(',')[0];
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || '');
  return `${proto}://${host}`;
};

export const handle = (fn: (req: Req, res: Res) => Promise<void>) => async (req: Req, res: Res) => {
  try {
    await fn(req, res);
  } catch (e: any) {
    if (e instanceof HttpError) return json(res, e.status, { error: e.message, code: e.code });
    console.error('API error', e?.stack || e);
    return json(res, 500, { error: 'Server error' });
  }
};
