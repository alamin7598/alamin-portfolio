// Pure route resolver for the local dev server (scripts/dev-server.mjs).
// Direct /api/<name> calls and server-rendered vercel.json routes go to api/<name>.ts;
// SPA routes and Vite assets fall through to vite.middlewares.

const SPA_HTML_PATTERNS = [
  /^\/$/,
  /^\/(about|teaching|services|projects|media|contact|privacy|terms)\/?$/,
  /^\/team\/?$/,
  /^\/blog(\/[^/.]+)?\/?$/,
  /^\/i\/[A-Za-z0-9._-]+$/,
  /^\/verify\/?$/,
];

const compilePattern = (src) => {
  const token = /:([a-zA-Z_]\w*)(?:\(([^)]*)\))?/g;
  const lit = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  let out = '';
  let last = 0;
  let m;
  while ((m = token.exec(src))) {
    out += lit(src.slice(last, m.index)) + `(?<${m[1]}>${m[2] || '[^/]+'})`;
    last = token.lastIndex;
  }
  return new RegExp('^' + out + lit(src.slice(last)) + '$');
};

const decode = (s) => {
  try { return decodeURIComponent(s); } catch { return s; }
};

const fill = (dest, groups) =>
  dest.replace(/:([a-zA-Z_]\w*)/g, (_, n) => encodeURIComponent(decode(groups?.[n] ?? '')));

const hasMatches = (headers, has) => {
  for (const h of has || []) {
    if (h.type === 'header') {
      const v = headers[String(h.key || '').toLowerCase()];
      if (v === undefined || v === '') return false;
      if (h.value !== undefined && !new RegExp(`^${h.value}$`, 'i').test(String(v))) return false;
    } else if (h.type === 'host') {
      const v = String(headers.host || '').trim().replace(/:\d+$/, '');
      if (!v) return false;
      if (h.value !== undefined && !new RegExp(`^${h.value}$`, 'i').test(v)) return false;
    }
  }
  return true;
};

export const compileRewrites = (vercelRewrites = []) =>
  vercelRewrites.map((r) => ({ re: compilePattern(r.source), dest: r.destination, has: r.has }));

/**
 * Decides how the dev server should handle an incoming request URL + headers.
 * Returns:
 *   { kind: 'api', name, query }    -> invoke api/<name>.ts
 *   { kind: 'vercel_noop' }         -> return 204 for /_vercel/*
 *   { kind: 'vite' }                -> delegate to Vite middleware (SPA, HMR, assets)
 */
export const resolveDevRoute = (rawUrl, headers = {}, compiledRewrites = []) => {
  const url = new URL(rawUrl || '/', 'http://localhost');
  const pathname = url.pathname;
  const baseQuery = Object.fromEntries(url.searchParams.entries());

  if (pathname.startsWith('/_vercel/')) {
    return { kind: 'vercel_noop' };
  }

  const directApi = /^\/api\/([a-z]+)$/.exec(pathname);
  if (directApi) {
    return { kind: 'api', name: directApi[1], query: baseQuery };
  }

  // Let Vite handle its own internal endpoints, source files, and static assets directly.
  if (
    pathname.startsWith('/@') ||
    pathname.startsWith('/src/') ||
    pathname.startsWith('/node_modules/') ||
    pathname.startsWith('/assets/')
  ) {
    return { kind: 'vite' };
  }

  const accept = String(headers.accept || '');
  const wantsMarkdown = /text\/markdown/i.test(accept);

  // In dev mode, HTML visits to SPA routes should be served by Vite's index.html
  // so React + TypeScript transforms work without requiring a production dist/ build.
  if (!wantsMarkdown && SPA_HTML_PATTERNS.some((re) => re.test(pathname))) {
    return { kind: 'vite' };
  }

  for (const r of compiledRewrites) {
    const m = r.re.exec(pathname);
    if (!m || !hasMatches(headers, r.has)) continue;
    const dest = new URL(fill(r.dest, m.groups), 'http://localhost');
    const api = /^\/api\/([a-z]+)$/.exec(dest.pathname);
    if (api) {
      return {
        kind: 'api',
        name: api[1],
        query: { ...baseQuery, ...Object.fromEntries(dest.searchParams.entries()) },
      };
    }
    break;
  }

  return { kind: 'vite' };
};
