import { isAdminViewer } from './auth.js';
import type { Req, Res } from './http.js';
import { maintenanceOf, maintenanceText, type MaintenanceSettings } from '../../shared/controls.js';

/**
 * Maintenance mode (Settings → Maintenance mode). While it is on, the public pages answer a polite "Back soon" page
 * with 503 and Retry-After, so search engines keep the site's place and come back later. Unaffected: the signed-in
 * owner (session or view cookie, checked like api/_lib/auth.ts), the dashboard (/#admin and /api/admin), the
 * built files (/assets), robots.txt, the sitemap, the RSS feed and llms.txt. The same code runs on Vercel and on the
 * Node server, because every public page is rendered by api/blog.ts (vercel.json rewrites) and the app's data
 * comes from api/site.ts.
 */
export const RETRY_AFTER = 3600;
type L = 'en' | 'bn' | 'ar';

const esc = (s: string) => s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
const TITLE: Record<L, string> = { en: 'Back soon', bn: 'শিগগির ফিরছি', ar: 'سنعود قريبًا' };
const OWNER: Record<L, string> = { en: 'Owner sign-in', bn: 'মালিকের লগইন', ar: 'دخول المالك' };

/** The visitor's language: ?lang=bn|ar, else the first of their browser languages we have, else English. */
export const visitorLang = (req: Req): L => {
  const q = String((req as any).query?.lang || '');
  if (q === 'bn' || q === 'ar' || q === 'en') return q;
  const al = String(req.headers['accept-language'] || '').toLowerCase();
  for (const part of al.split(',')) { const c = part.trim().slice(0, 2); if (c === 'bn' || c === 'ar' || c === 'en') return c; }
  return 'en';
};

/** The "Back soon" page: standalone (no app, no tracking), the message in the visitor's language first. */
export const maintenanceHtml = (m: MaintenanceSettings | null, l: L, name: string) => {
  const others = (['en', 'bn', 'ar'] as L[]).filter(x => x !== l);
  const msg = (x: L) => esc(maintenanceText(m, x));
  return `<!doctype html><html lang="${l}"${l === 'ar' ? ' dir="rtl"' : ''}><head><meta charset="utf-8" /><meta name="viewport" content="width=device-width, initial-scale=1" />
<meta name="robots" content="noindex" /><title>${esc(TITLE[l])} | ${esc(name)}</title>
<script>/* the dashboard stays reachable: /#admin opens the app itself */if(location.hash.indexOf('#admin')===0)location.replace('/index.html'+location.hash);</script>
<style>:root{color-scheme:dark}*{box-sizing:border-box}body{margin:0;min-height:100vh;display:grid;place-items:center;padding:24px;background:radial-gradient(60rem 40rem at 20% -10%,#3b0764 0,transparent 60%),#030014;color:#e2e8f0;font:17px/1.65 system-ui,-apple-system,"Segoe UI",sans-serif;text-align:center}
main{max-width:36rem}.dot{width:64px;height:64px;margin:0 auto 20px;border-radius:20px;display:grid;place-items:center;background:linear-gradient(135deg,#9333ea,#c026d3);box-shadow:0 20px 50px -20px #c026d3;font-size:30px}
h1{color:#fff;font-size:clamp(1.8rem,6vw,2.4rem);margin:0 0 .5rem;letter-spacing:-.02em}p{margin:.3rem 0}.more{margin-top:1.6rem;padding-top:1.2rem;border-top:1px solid rgba(255,255,255,.12);font-size:.92rem;color:#a5b4c8}
.more p+p{margin-top:.6rem}.brand{margin-top:2rem;font-size:.8rem;letter-spacing:.18em;text-transform:uppercase;color:#a78bfa}a{color:#f0abfc}.owner{display:inline-block;margin-top:.6rem;font-size:.75rem;color:#64748b;text-decoration:none}</style></head>
<body><main><div class="dot" aria-hidden="true">🛠️</div><h1>${esc(TITLE[l])}</h1><p>${msg(l)}</p>
<div class="more">${others.map(x => `<p lang="${x}"${x === 'ar' ? ' dir="rtl"' : ''}><b>${esc(TITLE[x])}</b> · ${msg(x)}</p>`).join('')}</div>
<p class="brand">${esc(name)}</p><a class="owner" href="/index.html#admin">${esc(OWNER[l])}</a></main></body></html>`;
};

/** The settings' maintenance state when it applies to this request (null: show the site as usual). */
export const maintenanceFor = async (req: Req, settings: unknown): Promise<MaintenanceSettings | null> => {
  const m = maintenanceOf(settings as { maintenance?: unknown });
  if (!m) return null;
  return (await isAdminViewer(req)) ? null : m;
};

/**
 * Answers the request with the "Back soon" page (HTML, or a short Markdown note for agents) when maintenance is on
 * and the caller is not the signed-in owner. Returns true when it answered. `bypass` is set when the owner got
 * through, so the caller keeps that response out of shared caches.
 */
export const maintenanceGate = async (req: Req, res: Res, settings: unknown, kind: 'html' | 'md' = 'html'): Promise<{ handled: boolean; bypass: boolean }> => {
  const raw = maintenanceOf(settings as { maintenance?: unknown });
  if (!raw) return { handled: false, bypass: false };
  if (await isAdminViewer(req)) return { handled: false, bypass: true };
  const l = visitorLang(req);
  const s = (settings || {}) as { brandName?: string; profileName?: string };
  const name = String(s.brandName || '').trim() || String(s.profileName || '').trim() || 'Al Amin';
  res.status(503);
  res.setHeader('Retry-After', String(RETRY_AFTER));
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Robots-Tag', 'noindex');
  if (kind === 'md') {
    res.setHeader('Content-Type', 'text/markdown; charset=utf-8');
    res.send(req.method === 'HEAD' ? '' : `# ${TITLE[l]}\n\n${maintenanceText(raw, l)}\n`);
  } else {
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.send(req.method === 'HEAD' ? '' : maintenanceHtml(raw, l, name));
  }
  return { handled: true, bypass: false };
};

/** The owner got through while maintenance is on: nothing in this answer may be kept by a shared cache (CDN). */
export const keepPrivate = (res: Res) => {
  const set = res.setHeader.bind(res);
  res.setHeader = ((k: string, v: any) => {
    const key = String(k).toLowerCase();
    if (key === 'cache-control') return set(k, 'private, no-store');
    if (key.endsWith('cdn-cache-control')) return set(k, 'no-store');
    return set(k, v);
  }) as typeof res.setHeader;
  set('Cache-Control', 'private, no-store');
};
