// Production server for hosts that run a Node.js app (e.g. Hostinger "Node.js Web App").
// It does what Vercel does for this project:
//   - serves the built site from dist/
//   - applies the rewrites and redirects from vercel.json (/about, /blog/<slug>, /sitemap.xml …)
//   - runs the /api handlers (compiled by server/build.mjs) with data saved as files in LOCAL_STORE_DIR
//
// Build: npm run build     Start: npm start
// Environment (see HOSTINGER.md):
//   SITE_URL          https://portfolio.alamin.us   (required: used in emails, Google sign-in and SEO pages)
//   LOCAL_STORE_DIR   folder for the data, OUTSIDE the app folder so a redeploy never deletes it
//                     (default: ~/portfolio-data)
//   ADMIN_SETUP_KEY   one-time key for the first admin password (remove after setup)
//   PORT              set by the host
// Run ONE process (no cluster mode): the file store serialises writes inside a single process.
import http from 'node:http';
import { createReadStream, existsSync, mkdirSync, readFileSync, statSync } from 'node:fs';
import { createGzip } from 'node:zlib';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const distDir = path.join(root, 'dist');
const apiDir = path.join(root, 'server', 'build', 'api');

if (!existsSync(path.join(distDir, 'index.html')) || !existsSync(apiDir)) {
  console.error('Build missing. Run "npm run build" first.');
  process.exit(1);
}

// The file store is what makes the API "configured" (see api/_lib/store.ts).
process.env.LOCAL_STORE_DIR ||= path.join(os.homedir(), 'portfolio-data');
process.env.STATIC_DIR = distDir;
mkdirSync(process.env.LOCAL_STORE_DIR, { recursive: true });
if (path.resolve(process.env.LOCAL_STORE_DIR).startsWith(root + path.sep)) {
  console.warn('WARNING: LOCAL_STORE_DIR is inside the app folder. A redeploy may delete your data. Move it outside:', process.env.LOCAL_STORE_DIR);
}
if (!process.env.SITE_URL) console.warn('WARNING: SITE_URL is not set. Set it to https://your-domain so email links always point to your site.');

/* ---------- rewrites and redirects, read from vercel.json ---------- */
const vercel = JSON.parse(readFileSync(path.join(root, 'vercel.json'), 'utf8'));
/** Vercel's "/blog/:slug([^/.]+)" style → a RegExp with named groups (plain text in between is matched literally). */
const compile = (src) => {
  const token = /:([a-zA-Z_]\w*)(?:\(([^)]*)\))?/g;
  const lit = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  let out = '', last = 0, m;
  while ((m = token.exec(src))) { out += lit(src.slice(last, m.index)) + `(?<${m[1]}>${m[2] || '[^/]+'})`; last = token.lastIndex; }
  return new RegExp('^' + out + lit(src.slice(last)) + '$');
};
// URL paths stay percent-encoded (a Bangla slug arrives as %E0%A6…): decode the captured value once
// before encoding it into the destination, or it would be encoded twice and never match.
const decode = (s) => { try { return decodeURIComponent(s); } catch { return s; } };
const fill = (dest, groups) => dest.replace(/:([a-zA-Z_]\w*)/g, (_, n) => encodeURIComponent(decode(groups?.[n] ?? '')));
/**
 * Vercel "has" conditions on a header or the host: the value is a regular expression and its named groups
 * ("www\\.(?<host>[a-z0-9.-]+)" in vercel.json) can be used in the destination like the source's. Returns those groups, or null when a condition fails.
 * The host is the request's own Host header, never X-Forwarded-Host: anyone can send that one, and a cached
 * redirect built from it would send other visitors to a stranger's site.
 */
const hasGroups = (req, has) => {
  const groups = {};
  for (const h of has || []) {
    const v = h.type === 'host' ? String(req.headers.host || '').trim().replace(/:\d+$/, '')
      : h.type === 'header' ? req.headers[String(h.key).toLowerCase()] : undefined;
    if (v === undefined || v === '') return null;
    if (h.value === undefined) continue;
    const m = new RegExp(`^${h.value}$`, 'i').exec(String(v));
    if (!m) return null;
    Object.assign(groups, m.groups);
  }
  return groups;
};
const rewrites = (vercel.rewrites || []).map((r) => ({ re: compile(r.source), dest: r.destination, has: r.has }));
const redirects = (vercel.redirects || []).map((r) => ({ re: compile(r.source), dest: r.destination, has: r.has, code: r.permanent ? 308 : 307 }));
const headerRules = (vercel.headers || []).map((r) => ({ re: compile(r.source), headers: r.headers }));

/* ---------- API handlers ---------- */
const handlers = new Map();
const loadHandler = async (name) => {
  if (!handlers.has(name)) {
    const file = path.join(apiDir, `${name}.mjs`);
    handlers.set(name, existsSync(file) ? (await import(pathToFileURL(file).href)).default : null);
  }
  return handlers.get(name);
};

/** The small part of Vercel's request/response helpers the handlers use. */
const vercelify = (req, res, query) => {
  req.query = query;
  res.status = (code) => { res.statusCode = code; return res; };
  res.send = (body) => { res.end(body); return res; };
  res.json = (body) => { res.setHeader('Content-Type', 'application/json; charset=utf-8'); res.end(JSON.stringify(body)); return res; };
  res.redirect = (a, b) => { const [code, url] = typeof a === 'number' ? [a, b] : [307, a]; res.statusCode = code; res.setHeader('Location', url); res.end(); return res; };
};

/* ---------- static files ---------- */
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.webmanifest': 'application/manifest+json', '.xml': 'application/xml; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
  '.webp': 'image/webp', '.gif': 'image/gif', '.ico': 'image/x-icon', '.pdf': 'application/pdf', '.woff2': 'font/woff2', '.map': 'application/json',
};
const COMPRESS = /^(text\/|application\/(json|javascript|xml|manifest\+json)|image\/svg)/;

const sendFile = (req, res, file) => {
  const ext = path.extname(file).toLowerCase();
  const type = TYPES[ext] || 'application/octet-stream';
  res.setHeader('Content-Type', type);
  // Hashed build files never change; everything else is re-checked so a new deploy shows at once.
  // A Cache-Control from vercel.json (e.g. no-store on the client's /i/ link) wins, as on Vercel.
  if (!res.hasHeader('Cache-Control')) res.setHeader('Cache-Control', file.startsWith(path.join(distDir, 'assets') + path.sep) ? 'public, max-age=31536000, immutable' : 'public, max-age=0, must-revalidate');
  if (req.method === 'HEAD') { res.end(); return; }
  if (COMPRESS.test(type) && /\bgzip\b/.test(String(req.headers['accept-encoding'] || ''))) {
    res.setHeader('Content-Encoding', 'gzip');
    res.setHeader('Vary', 'Accept-Encoding');
    createReadStream(file).pipe(createGzip()).pipe(res);
  } else {
    res.setHeader('Content-Length', statSync(file).size);
    createReadStream(file).pipe(res);
  }
};

const staticFile = (pathname) => {
  let rel;
  try { rel = decodeURIComponent(pathname); } catch { return null; }
  if (rel.includes('\0')) return null;
  const file = path.join(distDir, path.normalize(rel === '/' ? '/index.html' : rel));
  if (!file.startsWith(distDir + path.sep)) return null; // no "../" escapes
  try { return statSync(file).isFile() ? file : null; } catch { return null; }
};

/* ---------- server ---------- */
// TEST_COPY=1: a test copy of the site (Google Cloud, a spare domain). Search engines are told to stay away,
// and the API sends no emails and creates no meetings (api/_lib/integrations.ts).
const testCopy = process.env.TEST_COPY === '1';

const server = http.createServer(async (req, res) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  if (testCopy) {
    res.setHeader('X-Robots-Tag', 'noindex, nofollow');
    if ((req.url || '').split('?')[0] === '/robots.txt') {
      res.setHeader('Content-Type', 'text/plain; charset=utf-8');
      res.end('# Test copy: not for search engines\nUser-agent: *\nDisallow: /\n');
      return;
    }
  }
  try {
    const url = new URL(req.url || '/', 'http://localhost');
    let { pathname } = url;

    for (const r of redirects) {
      const m = r.re.exec(pathname);
      const g = m && hasGroups(req, r.has);
      if (!g) continue;
      // A captured path keeps its slashes (/:path(.*) → /blog/some-post)
      res.statusCode = r.code; res.setHeader('Location', fill(r.dest, { ...m.groups, ...g }).replace(/%2F/gi, '/') + url.search); res.end(); return;
    }

    // Response headers from vercel.json (Link, Vary …), matched on the address the visitor asked for
    for (const r of headerRules) {
      const m = r.re.exec(pathname);
      if (m) for (const h of r.headers) res.setHeader(h.key, fill(h.value, m.groups).replace(/%2F/gi, '/'));
    }

    // Rewrites: the destination's query plus the visitor's own (like Vercel)
    let query = Object.fromEntries(url.searchParams.entries());
    for (const r of rewrites) {
      const m = r.re.exec(pathname);
      if (!m || !hasGroups(req, r.has)) continue;
      const dest = new URL(fill(r.dest, m.groups), 'http://localhost');
      pathname = dest.pathname;
      query = { ...query, ...Object.fromEntries(dest.searchParams.entries()) };
      break;
    }

    const api = /^\/api\/([a-z]+)$/.exec(pathname);
    if (api) {
      const handler = await loadHandler(api[1]);
      if (!handler) { res.statusCode = 404; res.setHeader('Content-Type', 'application/json'); res.end('{"error":"Not found"}'); return; }
      vercelify(req, res, query);
      await handler(req, res);
      return;
    }

    // Vercel Web Analytics only exists on Vercel; answer quietly instead of a 404 in the console.
    if (pathname.startsWith('/_vercel/')) { res.statusCode = 204; res.end(); return; }

    if (req.method !== 'GET' && req.method !== 'HEAD') { res.statusCode = 405; res.end(); return; }
    const file = staticFile(pathname);
    if (file) { sendFile(req, res, file); return; }
    res.statusCode = 404;
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.end('The page could not be found');
  } catch (e) {
    console.error('Request failed', req.method, req.url, e?.stack || e);
    if (!res.headersSent) { res.statusCode = 500; res.setHeader('Content-Type', 'application/json'); }
    res.end('{"error":"Server error"}');
  }
});

const port = Number(process.env.PORT || 3000);
const storage = () => {
  const d = String(process.env.DB_DRIVER || '').toLowerCase();
  if (['mysql', 'mariadb', 'postgres', 'postgresql', 'supabase'].includes(d)) return `${d} database (DATABASE_URL${process.env.DATABASE_URL ? '' : ' MISSING'})`;
  if (d === 'blob') return 'Vercel Blob';
  return process.env.LOCAL_STORE_DIR;
};
server.listen(port, () => {
  console.log(`Portfolio running on port ${port}; data in ${storage()}`);
  // Version history (Dashboard → What's new): the first answer of this version records when it went live
  // (api/_lib/deploys.ts; once per version, later restarts change nothing).
  http.request({ host: '127.0.0.1', port, method: 'HEAD', path: '/api/blog?action=version' }, (r) => r.resume()).on('error', () => {}).end();
});
