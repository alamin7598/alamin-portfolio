import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { compileRewrites, resolveDevRoute } from '../scripts/dev-routing.mjs';

const vercel = JSON.parse(readFileSync('vercel.json', 'utf8'));
const rewrites = compileRewrites(vercel.rewrites || []);

test('direct /api requests route to the matching API handler with query params', () => {
  assert.deepEqual(resolveDevRoute('/api/site', {}, rewrites), {
    kind: 'api',
    name: 'site',
    query: {},
  });
  assert.deepEqual(resolveDevRoute('/api/blog?action=outreach_config&lang=bn', {}, rewrites), {
    kind: 'api',
    name: 'blog',
    query: { action: 'outreach_config', lang: 'bn' },
  });
});

test('SPA HTML routes delegate to Vite middleware in dev', () => {
  for (const path of ['/', '/about', '/blog', '/blog/my-post', '/services', '/team', '/verify', '/i/abc123']) {
    assert.deepEqual(resolveDevRoute(path, { accept: 'text/html' }, rewrites), { kind: 'vite' }, path);
  }
});

test('server-rendered module routes, feeds, and Markdown variants route to API handlers', () => {
  assert.deepEqual(resolveDevRoute('/robots.txt', {}, rewrites), {
    kind: 'api',
    name: 'blog',
    query: { action: 'robots' },
  });
  assert.deepEqual(resolveDevRoute('/sitemap.xml', {}, rewrites), {
    kind: 'api',
    name: 'blog',
    query: { action: 'sitemap' },
  });
  assert.deepEqual(resolveDevRoute('/shop', { accept: 'text/html' }, rewrites), {
    kind: 'api',
    name: 'blog',
    query: { action: 'shop' },
  });
  assert.deepEqual(resolveDevRoute('/about', { accept: 'text/markdown' }, rewrites), {
    kind: 'api',
    name: 'blog',
    query: { action: 'md', p: 'about', neg: '1' },
  });
  assert.deepEqual(resolveDevRoute('/_vercel/insights/script.js', {}, rewrites), {
    kind: 'vercel_noop',
  });
});
