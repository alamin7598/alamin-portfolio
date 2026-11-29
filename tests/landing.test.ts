/**
 * Landing pages (/lp/<slug>): input cleaning, addresses, drafts, the rendered page, HEAD, counting and the feeds.
 * Runs against the file store in a temporary folder (see scripts/run-tests.mjs).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import blog from '../api/blog.js';
import { createFirstPassword, loadAuth, COOKIE, signToken } from '../api/_lib/auth.js';
import { duplicateLanding, freeSlug, loadStats, recordHit, removeLanding, sanitizeLanding, saveLanding } from '../api/_lib/landing.js';
import { listLeads } from '../api/_lib/leads.js';
import { getDoc } from '../api/_lib/store.js';
import { blankLanding, type LandingPage } from '../shared/landing.js';

/* ---------- a minimal Vercel-style request / response ---------- */
type Out = { status: number; headers: Record<string, string>; body: string };
const call = async (query: Record<string, string>, opts: { method?: string; body?: unknown; headers?: Record<string, string> } = {}): Promise<Out> => {
  const out: Out = { status: 200, headers: {}, body: '' };
  const req: any = { method: opts.method || 'GET', query, headers: { ...(opts.headers || {}) }, socket: { remoteAddress: '10.0.0.' + Math.floor(Math.random() * 250) }, body: opts.body };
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

const page = (patch: Record<string, unknown> = {}) => ({
  ...blankLanding(),
  title: { en: 'Website offer', bn: 'ওয়েবসাইট অফার', ar: 'عرض المواقع' },
  headline: { en: 'A business website in 14 days', bn: '১৪ দিনে বিজনেস ওয়েবসাইট', ar: 'موقع أعمال خلال 14 يومًا' },
  subheadline: { en: 'Fast and bilingual.', bn: 'দ্রুত ও দ্বিভাষিক।', ar: 'سريع وبلغتين.' },
  offer: { enabled: true, label: { en: 'Launch offer', bn: '', ar: '' }, currency: 'BDT', price: 30_000_00, oldPrice: 35_000_00, note: { en: '', bn: '', ar: '' }, deadline: new Date(Date.now() + 5 * 86_400_000).toISOString(), included: { en: ['Up to 10 pages', 'Admin panel'], bn: [], ar: [] } },
  faq: [{ id: 'f1', q: { en: 'Do I own it?', bn: '', ar: '' }, a: { en: 'Yes, fully.', bn: '', ar: '' } }],
  promo: 'web25',
  ...patch,
});
const h1s = (html: string) => (html.match(/<h1[\s>]/g) || []).length;

test('sanitize: caps text, drops unknown fields and unsafe links, cleans codes', () => {
  const p = sanitizeLanding({
    slug: ' My Offer!! 2026 ', headline: { en: 'Hello\u0007 world', bn: 'x'.repeat(500) }, evil: '<script>',
    hero: '/api/gallery?id=0123456789abcdef01234567', promo: 'sale-25 %$', status: 'live',
    offer: { enabled: 1, currency: 'XYZ', price: -5, oldPrice: '1200.4', deadline: 'not a date', included: { en: 'a\nb\n\nc' } },
    cta: { kind: 'telegram', bookType: 'Bad Type!' }, services: ['web', '<x>', 'web'], testimonials: Array.from({ length: 40 }, (_, i) => `t${i}`),
    sections: [{ heading: { en: '' }, body: { en: '' } }, { heading: { en: 'Why' }, body: { en: 'Because' } }],
  });
  assert.equal(p.slug, 'my-offer-2026');
  assert.equal(p.headline.en, 'Hello world');
  assert.equal(p.headline.bn.length, 140);
  assert.equal(p.headline.ar, '');
  assert.equal((p as any).evil, undefined);
  assert.equal(p.promo, 'SALE-25');
  assert.equal(p.status, 'draft');
  assert.equal(p.offer.enabled, true);
  assert.equal(p.offer.currency, 'BDT');
  assert.equal(p.offer.price, 0);
  assert.equal(p.offer.oldPrice, 1200);
  assert.equal(p.offer.deadline, '');
  assert.deepEqual(p.offer.included.en, ['a', 'b', 'c']);
  assert.equal(p.cta.kind, 'book');
  assert.equal(p.cta.bookType, '');
  assert.deepEqual(p.services, ['web']);
  assert.equal(p.testimonials.length, 12);
  assert.equal(p.sections.length, 1, 'empty sections are dropped');
  assert.throws(() => sanitizeLanding({ hero: 'javascript:alert(1)' }), (e: any) => e.code === 'bad_image');
  assert.throws(() => sanitizeLanding({ hero: 'http://example.com/a.jpg' }), (e: any) => e.code === 'bad_image');
  assert.throws(() => sanitizeLanding({ seo: { image: 'data:image/png;base64,AAAA' } }), (e: any) => e.code === 'bad_image');
});

test('addresses are unique: a taken slug gets -2, a copy gets -copy, an update keeps its own', async () => {
  assert.equal(freeSlug('offer', new Set(['offer', 'offer-2'])), 'offer-3');
  const a = await saveLanding(page({ slug: 'unique-test' }));
  const b = await saveLanding(page({ slug: 'unique-test' }));
  assert.equal(a.slug, 'unique-test');
  assert.equal(b.slug, 'unique-test-2');
  const again = await saveLanding({ ...a, subheadline: { en: 'Changed', bn: '', ar: '' } });
  assert.equal(again.slug, 'unique-test', 'saving a page again keeps its address');
  assert.equal(again.id, a.id);
  const copy = await duplicateLanding(a.id);
  assert.equal(copy.slug, 'unique-test-copy');
  assert.equal(copy.status, 'draft');
  assert.notEqual(copy.id, a.id);
  const noSlug = await saveLanding(page({ slug: '', title: { en: 'Spring Sale', bn: '', ar: '' } }));
  assert.equal(noSlug.slug, 'spring-sale', 'made from the name when left empty');
  await assert.rejects(saveLanding(page({ headline: { en: '', bn: '', ar: '' } })), (e: any) => e.code === 'no_headline');
});

test('a draft answers 404 to visitors and opens for the signed-in owner with ?preview=1', async () => {
  const d = await saveLanding(page({ slug: 'draft-only', status: 'draft' }));
  const r = await call({ action: 'landing', slug: d.slug });
  assert.equal(r.status, 404);
  assert.match(r.body, /noindex/);
  assert.equal((await call({ action: 'landing', slug: d.slug, preview: '1' })).status, 404, 'preview needs the owner');
  assert.equal((await call({ action: 'landing_md', slug: d.slug })).status, 404);

  if (!(await loadAuth())) await createFirstPassword('a-long-test-password');
  const auth = (await loadAuth())!;
  const token = await signToken({ v: 1, epoch: auth.epoch, exp: Math.floor(Date.now() / 1000) + 600 });
  const p = await call({ action: 'landing', slug: d.slug, preview: '1' }, { headers: { cookie: `${COOKIE}=${token}` } });
  assert.equal(p.status, 200);
  assert.match(p.headers['cache-control'], /no-store/);
  assert.match(p.body, /<meta name="robots" content="noindex, nofollow"/);
  assert.match(p.body, /class="pv"/, 'the owner sees the draft banner');
  assert.match(p.body, /live=false/, 'previews are not counted');
});

test('a published page: one h1, structured data, offer, promo on the links, Markdown twin', async () => {
  const p = await saveLanding(page({ slug: 'published-test', status: 'published', services: ['web'] }));
  const r = await call({ action: 'landing', slug: p.slug });
  assert.equal(r.status, 200);
  assert.match(r.headers['content-type'], /text\/html/);
  assert.match(r.headers['cache-control'], /s-maxage=60/, 'a page with a countdown is cached briefly');
  assert.equal(h1s(r.body), 1);
  assert.match(r.body, /<h1>A business website in 14 days<\/h1>/);
  const ld = /<script type="application\/ld\+json">([\s\S]*?)<\/script>/.exec(r.body);
  assert.ok(ld, 'has JSON-LD');
  const graph = JSON.parse(ld![1])['@graph'];
  const types = graph.map((x: any) => x['@type']);
  for (const t of ['WebPage', 'Service', 'BreadcrumbList', 'FAQPage']) assert.ok(types.includes(t), `JSON-LD has ${t}`);
  const offer = graph.find((x: any) => x['@type'] === 'Service').offers;
  assert.equal(offer.price, '30000.00');
  assert.equal(offer.priceCurrency, 'BDT');
  assert.match(r.body, /৳30,000/);
  assert.match(r.body, /Save 14%/);
  assert.match(r.body, /promo=WEB25/, 'the promo code rides on the booking link');
  assert.match(r.body, /<link rel="canonical" href="[^"]*\/lp\/published-test"/);
  assert.match(r.body, /hreflang="ar"/);
  assert.match(r.body, /AI-Driven Web Development/, 'linked service card');

  const ar = await call({ action: 'landing', slug: p.slug, lang: 'ar' });
  assert.match(ar.body, /<html lang="ar" dir="rtl">/);
  assert.match(ar.body, /<h1>موقع أعمال خلال 14 يومًا<\/h1>/);

  const md = await call({ action: 'landing_md', slug: p.slug });
  assert.equal(md.status, 200);
  assert.match(md.headers['content-type'], /text\/markdown/);
  assert.match(md.body, /^# A business website in 14 days/);
  assert.match(md.body, /WEB25/);
});

test('HEAD answers like GET without a body', async () => {
  const p = await saveLanding(page({ slug: 'head-test', status: 'published' }));
  const get = await call({ action: 'landing', slug: p.slug });
  const head = await call({ action: 'landing', slug: p.slug }, { method: 'HEAD' });
  assert.equal(head.status, 200);
  assert.equal(head.body, '');
  assert.equal(head.headers['content-type'], get.headers['content-type']);
  assert.equal((await call({ action: 'landing', slug: 'no-such-page' }, { method: 'HEAD' })).status, 404);
  assert.equal((await call({ action: 'landing_md', slug: p.slug }, { method: 'HEAD' })).status, 200);
});

test('text is escaped, never run', async () => {
  const p = await saveLanding(page({ slug: 'xss-test', status: 'published', headline: { en: '<img src=x onerror=alert(1)>"', bn: '', ar: '' }, sections: [{ id: 's1', heading: { en: '<b>Hi</b>', bn: '', ar: '' }, body: { en: '<script>alert(1)</script> [x](javascript:alert(1))', bn: '', ar: '' } }] }));
  const r = await call({ action: 'landing', slug: p.slug });
  assert.doesNotMatch(r.body, /<img src=x/);
  assert.doesNotMatch(r.body, /<script>alert/);
  assert.doesNotMatch(r.body, /href="javascript:/);
  assert.match(r.body, /&lt;img src=x onerror=alert\(1\)&gt;&quot;/);
});

test('visits and clicks are counted per day and source; unknown events are ignored', async () => {
  const p = await saveLanding(page({ slug: 'count-test', status: 'published' }));
  await recordHit(p.id, 'view', 'facebook');
  await recordHit(p.id, 'view', '');
  await recordHit(p.id, 'book', '');
  await recordHit(p.id, 'hack', 'x');
  const r = await call({ action: 'landing_hit', slug: p.slug, e: 'whatsapp' }, { method: 'POST' });
  assert.equal(r.status, 204);
  const s = await loadStats(p.id);
  assert.equal(s.views, 2);
  assert.deepEqual(s.clicks, { book: 1, whatsapp: 1, contact: 0 });
  assert.equal(s.sources.facebook, 1);
  assert.equal(s.sources.direct, 1);
  assert.equal(Object.values(s.days).reduce((a, d) => a + d.v + d.c, 0), 4);
  // A draft is never counted
  const d = await saveLanding(page({ slug: 'count-draft' }));
  await call({ action: 'landing_hit', slug: d.slug, e: 'view' }, { method: 'POST' });
  assert.equal((await loadStats(d.id)).views, 0);
});

test('sitemap and llms.txt list published pages, not drafts or hidden ones', async () => {
  await saveLanding(page({ slug: 'listed-page', status: 'published' }));
  await saveLanding(page({ slug: 'hidden-page', status: 'published', noindex: true }));
  await saveLanding(page({ slug: 'draft-page' }));
  const sm = await call({ action: 'sitemap' });
  assert.match(sm.body, /\/lp\/listed-page</);
  assert.doesNotMatch(sm.body, /\/lp\/hidden-page/);
  assert.doesNotMatch(sm.body, /\/lp\/draft-page/);
  const llms = await call({ action: 'llms' });
  assert.match(llms.body, /## Offers/);
  assert.match(llms.body, /\/lp\/listed-page\.md/);
  assert.doesNotMatch(llms.body, /hidden-page/);
  const hidden = await call({ action: 'landing', slug: 'hidden-page' });
  assert.equal(hidden.status, 200);
  assert.equal(hidden.headers['x-robots-tag'], 'noindex, nofollow');
});

test('the enquiry form saves a lead with the offer and promo code', async () => {
  const p = await saveLanding(page({ slug: 'enquiry-test', status: 'published', cta: { ...blankLanding().cta, kind: 'contact' } }));
  const html = (await call({ action: 'landing', slug: p.slug })).body;
  assert.match(html, /<form class="enq" id="enquire"/);
  const bad = await call({ action: 'landing_enquiry' }, { method: 'POST', body: { slug: p.slug, name: 'A', email: 'x', whatsapp: '1', consent: true } });
  assert.equal(bad.status, 400);
  const ok = await call({ action: 'landing_enquiry' }, { method: 'POST', body: { slug: p.slug, name: 'Rahim Uddin', email: 'rahim@example.com', whatsapp: '+8801700000000', message: 'Need a school site', consent: true } });
  assert.equal(ok.status, 200);
  const lead = (await listLeads()).find(l => l.email === 'rahim@example.com');
  assert.ok(lead);
  assert.match(lead!.guide, /Website offer · code WEB25/);
  assert.match(lead!.guide, /Need a school site/);
});

test('deleting removes the page, its address and its counts', async () => {
  const p: LandingPage = await saveLanding(page({ slug: 'delete-test', status: 'published' }));
  await recordHit(p.id, 'view', '');
  await removeLanding(p.id);
  assert.equal(await getDoc(`landing/pages/${p.id}.json`), null);
  assert.equal(await getDoc(`landing/stats/${p.id}.json`), null);
  await assert.rejects(removeLanding(p.id), (e: any) => e.code === 'not_found');
});
