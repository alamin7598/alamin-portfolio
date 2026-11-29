/**
 * Version history: the changelog's shape, the public /whats-new page (public entries only, one h1, JSON-LD, Markdown,
 * HEAD, the website switch) and the live stamp (recorded once per version).
 * Runs against the file store in a temporary folder (see scripts/run-tests.mjs).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import blog from '../api/blog.js';
import { deleteDoc, getDoc, putDoc } from '../api/_lib/store.js';
import { SITE } from '../api/_lib/booking.js';
import { loadDeploys, recordDeploy, resetStamp, stampLive } from '../api/_lib/deploys.js';
import { CHANGELOG, CHANGE_KINDS, CURRENT_VERSION, byDay, mergedAtOf, publicChanges } from '../shared/changelog.js';
import { formatDuration, releaseStamps } from '../shared/deployStamp.js';
import { whatsNewOf } from '../shared/promotions.js';

type Out = { status: number; headers: Record<string, string>; body: string };
const call = async (query: Record<string, string>, method = 'GET'): Promise<Out> => {
  const out: Out = { status: 200, headers: {}, body: '' };
  const req: any = { method, query, headers: { host: 'example.test' }, socket: { remoteAddress: '10.0.0.9' } };
  const res: any = {
    statusCode: 200,
    status(c: number) { out.status = c; this.statusCode = c; return this; },
    setHeader(k: string, v: string) { out.headers[k.toLowerCase()] = String(v); },
    getHeader(k: string) { return out.headers[k.toLowerCase()]; },
    hasHeader(k: string) { return k.toLowerCase() in out.headers; },
    send(b: unknown) { out.body = b === undefined ? '' : String(b); return this; },
    json(b: unknown) { out.body = JSON.stringify(b); return this; },
    end(b?: unknown) { if (b !== undefined) out.body = String(b); return this; },
    redirect() { return this; },
  };
  await blog(req, res);
  return out;
};
const withSettings = async (settings: Record<string, unknown>, fn: () => Promise<void>) => {
  const before = await getDoc<any>(SITE);
  await putDoc(SITE, { version: 1, projects: [], testimonials: [], categories: [], ...(before?.data || {}), settings: { ...(before?.data.settings || {}), ...settings } });
  try { await fn(); } finally { if (before) await putDoc(SITE, before.data); else await deleteDoc(SITE); }
};

const semver = (s: string) => s.split('.').map(Number);
const newer = (a: string, b: string) => { const [x, y] = [semver(a), semver(b)]; return x[0] - y[0] || x[1] - y[1] || x[2] - y[2]; };

test('changelog: newest first, every text in three languages, valid kinds, dates and times', () => {
  assert.ok(CHANGELOG.length >= 6);
  const tri = (t: any, what: string) => { for (const l of ['en', 'bn', 'ar']) assert.ok(typeof t?.[l] === 'string' && t[l].trim(), `${what}: ${l} missing`); };
  for (let i = 0; i < CHANGELOG.length; i++) {
    const c = CHANGELOG[i];
    if (i) assert.ok(newer(CHANGELOG[i - 1].version, c.version) > 0, `${CHANGELOG[i - 1].version} must be newer than ${c.version}`);
    if (i) assert.ok(CHANGELOG[i - 1].date >= c.date, `dates go back in time at ${c.version}`);
    assert.match(c.version, /^\d+\.\d+\.\d+$/);
    assert.match(c.date, /^\d{4}-\d{2}-\d{2}$/);
    assert.match(c.time, /^([01]\d|2[0-3]):[0-5]\d$/, `time of ${c.version}`);
    assert.ok(CHANGE_KINDS.includes(c.kind), `kind of ${c.version}`);
    assert.equal(typeof c.public, 'boolean');
    tri(c.title, `title of ${c.version}`);
    tri(c.summary, `summary of ${c.version}`);
    (c.items || []).forEach((x, k) => tri(x, `item ${k + 1} of ${c.version}`));
    if (c.pr !== undefined) assert.ok(Number.isInteger(c.pr) && c.pr > 0);
  }
  assert.equal(new Set(CHANGELOG.map(c => c.version)).size, CHANGELOG.length, 'versions are unique');
});

test('changelog: package.json and package-lock.json carry the newest version; this phase is 0.6.0', () => {
  assert.equal(JSON.parse(readFileSync('package.json', 'utf8')).version, CURRENT_VERSION);
  const lock = JSON.parse(readFileSync('package-lock.json', 'utf8'));
  assert.equal(lock.version, CURRENT_VERSION);
  assert.equal(lock.packages[''].version, CURRENT_VERSION);
  const p1 = CHANGELOG.find(c => c.version === '0.6.0');
  assert.ok(p1 && p1.kind === 'feature' && p1.public && (p1.items || []).length >= 6);
  assert.equal(mergedAtOf({ date: '2026-11-29', time: '22:40' }), '2026-11-29T16:40:00.000Z'); // Dhaka is UTC+6
});

test('byDay groups versions by day, newest first; public entries only for the website', () => {
  const days = byDay(CHANGELOG);
  assert.deepEqual(days.flatMap(d => d.changes.map(c => c.version)), CHANGELOG.map(c => c.version));
  assert.ok(days.every((d, i) => !i || days[i - 1].date > d.date));
  assert.ok(publicChanges().every(c => c.public));
  assert.ok(CHANGELOG.some(c => !c.public), 'some entries are dashboard-only');
});

test('/whats-new lists only public versions, with one h1, JSON-LD, languages and the footer badge', async () => {
  const r = await call({ action: 'whatsnew' });
  assert.equal(r.status, 200);
  assert.match(r.headers['content-type'], /text\/html/);
  assert.equal((r.body.match(/<h1[\s>]/g) || []).length, 1);
  for (const c of CHANGELOG) {
    if (c.public) assert.ok(r.body.includes(`data-version="${c.version}"`), `public ${c.version} listed`);
    else assert.ok(!r.body.includes(`data-version="${c.version}"`), `dashboard-only ${c.version} not listed`);
  }
  assert.ok(r.body.includes('application/ld+json') && r.body.includes('"ItemList"'));
  assert.ok(r.body.includes('hreflang="ar"') && r.body.includes('rel="alternate" type="text/markdown"'));
  assert.ok(r.body.includes(`v${CURRENT_VERSION} · What’s new`), 'footer badge');
  const ar = await call({ action: 'whatsnew', lang: 'ar' });
  assert.match(ar.body, /<html lang="ar" dir="rtl">/);
  assert.ok(ar.body.includes('ما الجديد'));
  const head = await call({ action: 'whatsnew' }, 'HEAD');
  assert.equal(head.status, 200);
  assert.equal(head.body, '');
  const md = await call({ action: 'whatsnew_md' });
  assert.match(md.headers['content-type'], /text\/markdown/);
  assert.ok(md.body.startsWith('# What’s new') && md.body.includes(`v${CURRENT_VERSION}`));
  assert.ok(!md.body.includes('### v0.5.0'), 'dashboard-only version not in the Markdown');
  const map = await call({ action: 'sitemap' });
  assert.ok(map.body.includes('/whats-new</loc>'));
});

test('Settings → Version → Website off: /whats-new answers 404 and leaves the sitemap', async () => {
  assert.deepEqual(whatsNewOf({}), { badge: true, website: true, dashboard: true });
  assert.deepEqual(whatsNewOf({ whatsNew: { website: false } }), { badge: true, website: false, dashboard: true });
  await withSettings({ whatsNew: { website: false } }, async () => {
    assert.equal((await call({ action: 'whatsnew' })).status, 404);
    assert.equal((await call({ action: 'whatsnew_md' })).status, 404);
    assert.ok(!(await call({ action: 'sitemap' })).body.includes('/whats-new</loc>'));
    const menu = JSON.parse((await call({ action: 'menu' })).body);
    assert.equal(menu.whatsNew, false);
    assert.ok(!menu.footer.some((m: any) => m.key === 'b:whats-new'));
  });
});

test('live stamp: recorded once per version, restarts change nothing', async () => {
  const first = await recordDeploy({ version: '9.9.9', liveAt: '2026-11-29T10:00:00.000Z', buildStartedAt: '2026-11-29T09:56:11.000Z' });
  const again = await recordDeploy({ version: '9.9.9', liveAt: '2026-11-29T11:00:00.000Z' });
  assert.equal(again.liveAt, first.liveAt);
  const list = await loadDeploys();
  assert.equal(list.filter(d => d.version === '9.9.9').length, 1);

  // The first answer of this version records it (the public pages call stampLive on their first request)
  resetStamp();
  await stampLive('http://example.test', new Date('2026-11-29T16:41:00.000Z'));
  const firstRec = (await loadDeploys()).filter(d => d.version === CURRENT_VERSION);
  assert.equal(firstRec.length, 1);
  resetStamp();
  await stampLive('http://example.test', new Date('2030-01-01T00:00:00.000Z')); // a restart of the same version
  const mine = (await loadDeploys()).filter(d => d.version === CURRENT_VERSION);
  assert.equal(mine.length, 1);
  assert.equal(mine[0].liveAt, firstRec[0].liveAt);
  assert.notEqual(mine[0].liveAt, '2030-01-01T00:00:00.000Z');
  // The public version endpoint answers HEAD too
  const v = await call({ action: 'version' }, 'HEAD');
  assert.equal(v.status, 200);
});

test('release stamps: the recorded deploy with its duration, else when it was merged', () => {
  const s = releaseStamps(CHANGELOG, [
    { version: CURRENT_VERSION, liveAt: '2026-11-29T16:45:00.000Z', buildStartedAt: '2026-11-29T16:41:11.000Z' },
    { version: CURRENT_VERSION, liveAt: '2026-11-29T18:00:00.000Z' },
  ]);
  const cur = s[CURRENT_VERSION];
  assert.equal(cur.kind, 'deploy');
  assert.equal(cur.at, '2026-11-29T16:45:00.000Z');
  assert.equal(cur.kind === 'deploy' && cur.ms, 229_000);
  assert.equal(formatDuration(229_000), '3m 49s');
  assert.deepEqual(s['0.5.0'], { kind: 'merged', at: '2026-11-29T14:16:00.000Z' });
});
