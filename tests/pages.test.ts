/**
 * Pages manager: input cleaning, addresses, menus, the public /p/<slug> page (published / hidden / module off,
 * one h1, JSON-LD, Markdown, HEAD, sitemap, llms.txt), and blog & media by business.
 * Runs against the file store in a temporary folder (see scripts/run-tests.mjs).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import blog from '../api/blog.js';
import { deleteDoc, getDoc, putDoc } from '../api/_lib/store.js';
import { SITE } from '../api/_lib/booking.js';
import { loadPagesIndex, removePage, sanitizePage, saveMenus, savePage } from '../api/_lib/pages.js';
import { loadPost, savePost } from '../api/_lib/blog.js';
import { BACKUP_PREFIXES } from '../api/_lib/backup.js';
import { DEFAULT_MENUS, cleanMenus, menuPages, slugFrom, slugOk } from '../shared/pages.js';
import { areaOf, inferArea, mediaFor, postsFor } from '../shared/areas.js';

type Out = { status: number; headers: Record<string, string>; body: string };
const call = async (query: Record<string, string>, method = 'GET'): Promise<Out> => {
  const out: Out = { status: 200, headers: {}, body: '' };
  const req: any = { method, query, headers: { host: 'example.test' }, socket: { remoteAddress: '10.0.0.7' } };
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
const rejects = async (p: Promise<unknown>, code: string) => {
  await assert.rejects(p, (e: any) => { assert.equal(e?.code, code, `expected ${code}, got ${e?.code}: ${e?.message}`); return true; });
};
const tri = (en: string, bn = '', ar = '') => ({ en, bn, ar });

test('addresses: made from the title, checked, reserved words refused', () => {
  assert.equal(slugFrom('Our Approach — 2026!'), 'our-approach-2026');
  assert.ok(slugOk('our-approach'));
  assert.ok(!slugOk('a'));
  assert.ok(!slugOk('admin'));
  assert.ok(!slugOk('Bad Slug'));
  assert.throws(() => sanitizePage({ title: tri('') }, null, new Set()), (e: any) => e.code === 'no_title');
  assert.throws(() => sanitizePage({ title: tri('x'), slug: 'api' }, null, new Set()), (e: any) => e.code === 'bad_slug');
  assert.throws(() => sanitizePage({ title: tri('Hello'), slug: 'hello' }, null, new Set(['hello'])), (e: any) => e.code === 'slug_taken');
  assert.throws(() => sanitizePage({ title: tri('Hello'), seo: { image: 'javascript:alert(1)' } }, null, new Set()), (e: any) => e.code === 'bad_image');
  const p = sanitizePage({ title: tri('Hello <b>', 'হ্যালো'), body: tri('x'.repeat(70_000)), status: 'weird' }, null, new Set());
  assert.equal(p.slug, 'hello-b');
  assert.equal(p.status, 'hidden'); // anything but "published" is hidden
  assert.equal(p.body.en.length, 60_000);
  assert.match(p.id, /^pg_[a-f0-9]{12}$/);
});

test('menus: known keys only, once each; hidden and switched-off pages are skipped', () => {
  const ids = new Set(['pg_aaaaaaaaaaaa']);
  assert.deepEqual(cleanMenus({ header: ['b:about', 'b:about', 'b:nope', 'b:landing', 'c:pg_aaaaaaaaaaaa', 'c:pg_bbbbbbbbbbbb', 5] }, ids), { header: ['b:about', 'c:pg_aaaaaaaaaaaa'], footer: [] });
  const idx = { pages: [{ id: 'pg_aaaaaaaaaaaa', slug: 'a-page', status: 'hidden' as const, title: tri('A'), seo: { title: tri(''), description: tri(''), image: '', noindex: false }, createdAt: '', updatedAt: '' }], menus: { header: ['b:about', 'b:blog', 'c:pg_aaaaaaaaaaaa'], footer: ['b:whats-new'] } };
  assert.deepEqual(menuPages({}, idx, 'header').map(m => m.key), ['b:about', 'b:blog']);
  assert.deepEqual(menuPages({ features: { off: ['marketing.blog'] } }, idx, 'header').map(m => m.key), ['b:about']);
  assert.deepEqual(menuPages({ whatsNew: { website: false } }, idx, 'footer'), []);
  idx.pages[0].status = 'published' as any;
  assert.deepEqual(menuPages({}, idx, 'header').map(m => m.href), ['/about', '/blog', '/p/a-page']);
  assert.deepEqual(menuPages({ features: { off: ['marketing.pages'] } }, idx, 'header').map(m => m.key), ['b:about', 'b:blog']);
  assert.deepEqual(menuPages({}, null, 'footer').map(m => m.key), DEFAULT_MENUS.footer);
});

test('a page: saved hidden (404), published (200 with one h1, JSON-LD, Markdown, HEAD), in the menus, then deleted', async () => {
  const { page, menus } = await savePage({ title: tri('Our approach', 'আমাদের পদ্ধতি', 'منهجنا'), body: tri('# Big\n\nWe teach **slowly**.\n\n## Steps\n\n- one', '', 'نعلّم بهدوء.'), seo: { description: tri('How we teach.') } }, { header: true, footer: false });
  assert.equal(page.slug, 'our-approach');
  assert.equal(page.status, 'hidden');
  assert.ok(menus.header.includes(`c:${page.id}`));
  assert.equal((await call({ action: 'cpage', slug: 'our-approach' })).status, 404);
  assert.equal((await call({ action: 'cpage_md', slug: 'our-approach' })).status, 404);
  await rejects(savePage({ title: tri('Other'), slug: 'our-approach' }), 'slug_taken');

  await savePage({ ...page, status: 'published' });
  const r = await call({ action: 'cpage', slug: 'our-approach' });
  assert.equal(r.status, 200);
  assert.equal((r.body.match(/<h1[\s>]/g) || []).length, 1, 'one h1 (a # in the text becomes h2)');
  assert.ok(r.body.includes('<strong>slowly</strong>'));
  assert.ok(r.body.includes('"WebPage"') && r.body.includes('"BreadcrumbList"'));
  assert.ok(r.body.includes('<meta name="description" content="How we teach." />'));
  assert.ok(r.body.includes('href="/p/our-approach"'), 'in the header menu');
  const ar = await call({ action: 'cpage', slug: 'our-approach', lang: 'ar' });
  assert.match(ar.body, /<html lang="ar" dir="rtl">/);
  assert.ok(ar.body.includes('منهجنا') && ar.body.includes('نعلّم بهدوء.'));
  const bn = await call({ action: 'cpage', slug: 'our-approach', lang: 'bn' });
  assert.ok(bn.body.includes('আমাদের পদ্ধতি') && bn.body.includes('slowly'), 'empty Bangla body falls back to English');
  const head = await call({ action: 'cpage', slug: 'our-approach' }, 'HEAD');
  assert.equal(head.status, 200);
  assert.equal(head.body, '');
  const md = await call({ action: 'cpage_md', slug: 'our-approach' });
  assert.match(md.headers['content-type'], /text\/markdown/);
  assert.ok(md.body.startsWith('# Our approach'));
  assert.ok((await call({ action: 'sitemap' })).body.includes('/p/our-approach</loc>'));
  assert.ok((await call({ action: 'llms' })).body.includes('/p/our-approach.md'));
  const menu = JSON.parse((await call({ action: 'menu' })).body);
  assert.ok(menu.header.some((m: any) => m.href === '/p/our-approach'));

  // noindex: still served, but not in the sitemap and marked for robots
  await savePage({ ...page, status: 'published', seo: { ...page.seo, noindex: true } });
  const hidden = await call({ action: 'cpage', slug: 'our-approach' });
  assert.equal(hidden.headers['x-robots-tag'], 'noindex, nofollow');
  assert.ok(!(await call({ action: 'sitemap' })).body.includes('/p/our-approach</loc>'));

  // The Pages module part switched off: the page is gone from the website, nothing is deleted
  await withSettings({ features: { off: ['marketing.pages'] } }, async () => {
    assert.equal((await call({ action: 'cpage', slug: 'our-approach' })).status, 404);
  });
  assert.equal((await loadPagesIndex()).pages.length, 1);

  await saveMenus({ header: [`c:${page.id}`, 'b:about'], footer: ['b:terms', `c:${page.id}`] });
  assert.deepEqual((await loadPagesIndex()).menus, { header: [`c:${page.id}`, 'b:about'], footer: ['b:terms', `c:${page.id}`] });
  await removePage(page.id);
  const after = await loadPagesIndex();
  assert.equal(after.pages.length, 0);
  assert.deepEqual(after.menus, { header: ['b:about'], footer: ['b:terms'] });
  assert.equal((await call({ action: 'cpage', slug: 'our-approach' })).status, 404);
  await rejects(removePage(page.id), 'not_found');
});

test('pages are in the full backup', () => {
  assert.ok((BACKUP_PREFIXES as readonly string[]).includes('pages/'));
});

test('blog and media by business: chosen, else from the category; helpers for the home sections', async () => {
  assert.equal(inferArea('Quran & Tajweed'), 'tutoring');
  assert.equal(inferArea('Web Development'), 'service');
  assert.equal(inferArea('Something else'), 'general');
  assert.equal(areaOf({ category: 'AI' }), 'service');
  assert.equal(areaOf({ area: 'portfolio', category: 'AI' }), 'portfolio');
  assert.equal(areaOf({ area: 'nope', category: '' }), 'general');
  const posts = [{ id: 1, category: 'Quran Recitation' }, { id: 2, category: 'AI' }, { id: 3, area: 'tutoring', category: 'AI' }, { id: 4, category: '' }];
  assert.deepEqual(postsFor(posts, 'tutoring').map(p => p.id), [1, 3]);
  assert.deepEqual(postsFor(posts, 'general').map(p => p.id), [4]);
  const m = mediaFor({ items: [{ id: 'v1', area: 'tutoring' }, { id: 'v2' }], photos: [{ id: 'p1', area: 'service' }, { id: 'p2', area: 'bad' }] }, 'general');
  assert.deepEqual(m.videos.map(v => v.id), ['v2']);
  assert.deepEqual(m.photos.map(p => p.id), ['p2']);

  const a = await savePost({ title: tri('Tajweed rules'), body: tri('Text'), category: 'Quran & Tajweed', status: 'published', publishAt: '2026-01-01T00:00:00.000Z' }, 'manual');
  assert.equal(a.area, 'tutoring');
  const b = await savePost({ title: tri('My websites'), body: tri('Text'), category: 'Quran & Tajweed', area: 'portfolio', status: 'published', publishAt: '2026-01-02T00:00:00.000Z' }, 'manual');
  assert.equal((await loadPost(b.id))?.area, 'portfolio');
  const list = await call({ action: 'list' });
  assert.ok(JSON.parse(list.body).posts.some((p: any) => p.id === b.id && p.area === 'portfolio'), 'the area is in the public list');
});
