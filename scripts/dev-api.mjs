// Local runner for the /api handlers (used for development and tests). Not deployed.
import http from 'node:http';
import { createServer as createVite } from 'vite';
import { pathToFileURL } from 'node:url';
import path from 'node:path';

const port = Number(process.env.API_PORT || 3001);
process.env.LOCAL_STORE_DIR ||= path.resolve('.local-store');
process.env.INSECURE_COOKIES ||= '1';

const vite = await createVite({ server: { middlewareMode: true }, appType: 'custom' });
const load = async (name) => (await vite.ssrLoadModule(path.resolve('api', name + '.ts'))).default;

const wrapRes = (res) => {
  res.status = (c) => { res.statusCode = c; return res; };
  res.send = (b) => res.end(b);
  res.redirect = (c, u) => { res.statusCode = c; res.setHeader('Location', u); res.end(); };
  return res;
};

http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://localhost');
    const m = url.pathname.match(/^\/api\/([a-z]+)$/);
    if (!m) { res.statusCode = 404; return res.end('not found'); }
    req.query = Object.fromEntries(url.searchParams.entries());
    const handler = await load(m[1]);
    await handler(req, wrapRes(res));
  } catch (e) { console.error(e); res.statusCode = 500; res.end(String(e?.stack || e)); }
}).listen(port, () => console.log('API on', port, 'store', process.env.LOCAL_STORE_DIR));
