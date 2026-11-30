// Unified local development server: runs Vite (SPA + assets) and /api/*.ts handlers
// on a single port (PORT || 3000) so no separate API proxy server is needed.
import http from 'node:http';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer as createVite } from 'vite';
import { compileRewrites, resolveDevRoute } from './dev-routing.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const port = Number(process.env.PORT || 3000);
const host = process.env.HOST || '0.0.0.0';

// Default to local file store in dev when no external database/blob is configured.
const driver = String(process.env.DB_DRIVER || '').trim().toLowerCase();
if (!driver || driver === 'file') {
  if (!process.env.BLOB_READ_WRITE_TOKEN && !process.env.DATABASE_URL) {
    process.env.LOCAL_STORE_DIR ||= path.join(root, '.local-store');
    mkdirSync(process.env.LOCAL_STORE_DIR, { recursive: true });
  }
}
process.env.INSECURE_COOKIES ||= '1';
process.env.STATIC_DIR ||= root;

const vercel = JSON.parse(readFileSync(path.join(root, 'vercel.json'), 'utf8'));
const rewrites = compileRewrites(vercel.rewrites || []);

const vite = await createVite({
  root,
  appType: 'spa',
  server: {
    middlewareMode: true,
    hmr: process.env.DISABLE_HMR !== 'true',
  },
});

const loadApiHandler = async (name) => {
  const file = path.join(root, 'api', `${name}.ts`);
  if (!existsSync(file)) return null;
  const mod = await vite.ssrLoadModule(file);
  return typeof mod?.default === 'function' ? mod.default : null;
};

const vercelify = (req, res, query) => {
  req.query = query;
  res.status = (code) => {
    res.statusCode = code;
    return res;
  };
  res.send = (body) => {
    res.end(req.method === 'HEAD' ? undefined : body);
    return res;
  };
  res.json = (body) => {
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.end(req.method === 'HEAD' ? undefined : JSON.stringify(body));
    return res;
  };
  res.redirect = (a, b) => {
    const [code, url] = typeof a === 'number' ? [a, b] : [307, a];
    res.statusCode = code;
    res.setHeader('Location', url);
    res.end();
    return res;
  };
};

const server = http.createServer(async (req, res) => {
  try {
    const route = resolveDevRoute(req.url || '/', req.headers, rewrites);

    if (route.kind === 'vercel_noop') {
      res.statusCode = 204;
      res.end();
      return;
    }

    if (route.kind === 'api') {
      const handler = await loadApiHandler(route.name);
      if (!handler) {
        res.statusCode = 404;
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.end('{"error":"Not found"}');
        return;
      }
      vercelify(req, res, route.query);
      await handler(req, res);
      return;
    }

    vite.middlewares(req, res, (err) => {
      if (err) {
        vite.ssrFixStacktrace(err);
        console.error('Vite middleware error:', err);
        if (!res.headersSent) {
          res.statusCode = 500;
          res.setHeader('Content-Type', 'text/plain; charset=utf-8');
        }
        res.end('Internal server error');
      } else if (!res.writableEnded) {
        res.statusCode = 404;
        res.end('Not found');
      }
    });
  } catch (err) {
    vite.ssrFixStacktrace(err);
    console.error('Dev server request failed:', req.method, req.url, err);
    if (!res.headersSent) {
      res.statusCode = 500;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
    }
    res.end('{"error":"Server error"}');
  }
});

server.listen(port, host, () => {
  console.log(`Dev server listening on http://${host}:${port} (API + Vite, store: ${process.env.DB_DRIVER || process.env.LOCAL_STORE_DIR || 'default'})`);
});
