import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// vercel.json is read by both hosts (server/index.mjs on Node): an entry without its fields stops the Node server.
test('every route in vercel.json has its source and destination or headers', () => {
  const v = JSON.parse(readFileSync('vercel.json', 'utf8'));
  for (const r of v.rewrites || []) assert.ok(typeof r.source === 'string' && typeof r.destination === 'string', JSON.stringify(r));
  for (const r of v.redirects || []) assert.ok(typeof r.source === 'string' && typeof r.destination === 'string', JSON.stringify(r));
  for (const r of v.headers || []) assert.ok(typeof r.source === 'string' && Array.isArray(r.headers) && r.headers.length, JSON.stringify(r));
});
