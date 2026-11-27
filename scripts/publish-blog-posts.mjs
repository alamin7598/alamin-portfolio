// Sends the rewritten articles in docs/blog-posts/*.json to the live blog as DRAFTS (the owner reviews and publishes them
// in Dashboard → Publishing → Blog). Each post is sent once per site: docs/blog-posts/published-<host>.log records it,
// because the API cannot update a post and a second send would create a copy with a "-2" slug.
//
//   BLOG_API_KEY=… node scripts/publish-blog-posts.mjs [--site https://portfolio.alamin.us] [--only slug,slug] [--dry]
//
// The key comes from Dashboard → Publishing → Blog → Automatic posting → Create key. It is never printed or saved.
// In a Claude cloud session the key is a network secret added by the proxy: leave BLOG_API_KEY unset and run with
// NODE_USE_ENV_PROXY=1 NODE_EXTRA_CA_CERTS=/root/.ccr/ca-bundle.crt so Node's fetch goes through that proxy.
import { readFileSync, readdirSync, appendFileSync } from 'node:fs';
import { join } from 'node:path';

const arg = (name, def = '') => { const i = process.argv.indexOf(name); return i > 0 ? process.argv[i + 1] : def; };
const site = arg('--site', 'https://portfolio.alamin.us').replace(/\/+$/, '');
const only = new Set(arg('--only').split(',').filter(Boolean));
const dry = process.argv.includes('--dry');
const key = process.env.BLOG_API_KEY || '';
const dir = 'docs/blog-posts';
// One log per destination: a test run against localhost or a preview must never hide a post from the live site.
const host = new URL(site).host.replace(/[^a-z0-9.-]/gi, '_');
const log = join(dir, `published-${host}.log`);

const done = new Set((() => { try { return readFileSync(log, 'utf8').split('\n').map(l => l.split('\t')[0]).filter(Boolean); } catch { return []; } })());
const files = readdirSync(dir).filter(f => f.endsWith('.json')).sort();
for (const f of files) {
  const p = JSON.parse(readFileSync(join(dir, f), 'utf8'));
  if (only.size && !only.has(p.slug)) continue;
  if (done.has(p.slug)) { console.log(`skip ${p.slug} (already sent, see ${log})`); continue; }
  const { checks: _checks, ...post } = p; // status left out on purpose: the post arrives as a draft
  if (dry) { console.log(`would send ${p.slug} (${p.body.en.split(/\s+/).length} words)`); continue; }
  const r = await fetch(`${site}/api/blog?action=publish`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(key ? { Authorization: `Bearer ${key}` } : {}) },
    body: JSON.stringify({ ...post, author: 'Al Amin' }),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) { console.error(`✗ ${p.slug}: ${r.status} ${j.error || ''}`); process.exitCode = 1; if (r.status === 401) break; continue; }
  appendFileSync(log, `${p.slug}\t${j.slug}\t${j.id}\t${j.status}\t${new Date().toISOString()}\n`);
  console.log(`✓ ${p.slug} → ${j.slug} (${j.status})`);
}
