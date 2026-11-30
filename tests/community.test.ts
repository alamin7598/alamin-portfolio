/**
 * Community work: campaigns, donations through the manual path (verify / reject, receipts, totals per fund), the
 * separate zakat fund (never mixed, never overspent), the donor list, volunteers, impact reports, the public pages and
 * the module switches. Runs against the shared file store (other test files write there too: never assume it is empty).
 */
import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import blog from '../api/blog.js';
import { calendarData } from '../api/_lib/calendar.js';
import '../api/_lib/modulesApi.js';
import { deleteDoc, putDoc } from '../api/_lib/store.js';
import { gatewayHandler } from '../api/_lib/gateway.js';
import { saveCampaign, saveReport } from '../api/_lib/community/campaigns.js';
import { addManualDonation, hasDonations, listDonations, loadTotals, recountAll, rejectDonation, verifyDonation, donationsCsv } from '../api/_lib/community/donations.js';
import { addSpending, campaignBooks } from '../api/_lib/community/spending.js';
import { listVolunteers, saveTask } from '../api/_lib/community/volunteers.js';
import { communityAction } from '../api/_lib/community/actions.js';
import { cleanCommunitySettings, fundBalances, fundTotals, progressSegments, publicDonors, type Donation } from '../shared/community.js';
import { featureOn } from '../shared/features.js';
import { BUILTIN_PAGES } from '../shared/pages.js';

const SITE = 'config/site.json';
// Test files run in name order on one store: leave the site and billing documents as we found them (core.test.ts
// creates its own site document).
after(async () => { await deleteDoc(SITE).catch(() => undefined); await deleteDoc('billing/config.json').catch(() => undefined); });
const setSite = async (off: string[] = [], extra: Record<string, unknown> = {}) => putDoc(SITE, {
  version: 1, settings: { email: 'me@example.com', phone: '', whatsapp: '', features: { off, v: 3 }, ...extra },
  appointments: { timezone: 'Asia/Dhaka', payment: { enabled: true, holdHours: 24, methods: [{ id: 'bkash', label: 'bKash', account: '01700000000', instructions: { en: 'Send money', bn: '' } }], note: { en: '', bn: '' } } },
});

type Out = { status: number; headers: Record<string, string>; body: string };
const call = async (handler: any, query: Record<string, string>, opts: { method?: string; body?: unknown; headers?: Record<string, string> } = {}): Promise<Out> => {
  const out: Out = { status: 200, headers: {}, body: '' };
  const req: any = { method: opts.method || 'GET', query, headers: { host: 'example.com', ...(opts.headers || {}) }, socket: { remoteAddress: '10.2.' + Math.floor(Math.random() * 250) + '.' + Math.floor(Math.random() * 250) }, body: opts.body };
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
  await handler(req, res);
  return out;
};
const pub = (query: Record<string, string>, opts: Parameters<typeof call>[2] = {}) => call(blog, query, opts);
const fakeReq: any = { headers: { host: 'example.com' }, query: {} };
const run = (action: string, body?: unknown, query: Record<string, unknown> = {}) => communityAction(fakeReq, action, body === undefined ? 'GET' : 'POST', body ?? {}, query);
const uniq = () => Math.random().toString(36).slice(2, 8);
const newCampaign = async (patch: Record<string, unknown> = {}) => saveCampaign({
  title: { en: `Winter clothes ${uniq()}`, bn: 'শীতবস্ত্র', ar: '' }, summary: { en: 'Blankets for families', bn: '', ar: '' }, story: { en: '## Why\n\nIt is cold.', bn: '', ar: '' },
  status: 'running', goal: 10_000_000, currency: 'BDT', startsOn: '2026-12-01', endsOn: '2026-12-31', funds: ['general', 'sadaqah', 'zakat'], ...patch,
}, hasDonations);
const donate = (body: Record<string, unknown>) => pub({ action: 'com_donate' }, { method: 'POST', body: { fund: 'general', amount: '1000', name: 'Abdullah Rahman', method: 'bkash', txId: `TX${uniq()}`, lang: 'en', ...body } });

/* ------------------------------------------------------------------ pure rules */

test('funds are never added together: totals, balances and the progress bar stay per fund', () => {
  const list = [
    { status: 'verified', currency: 'BDT', fund: 'general', amount: 500 },
    { status: 'verified', currency: 'BDT', fund: 'zakat', amount: 300 },
    { status: 'submitted', currency: 'BDT', fund: 'zakat', amount: 900 },
    { status: 'verified', currency: 'USD', fund: 'zakat', amount: 50 },
  ] as Donation[];
  assert.deepEqual(fundTotals(list), { BDT: { general: 500, zakat: 300 }, USD: { zakat: 50 } });
  assert.deepEqual(fundBalances({ general: 500, zakat: 300 }, { zakat: 100 }).map(r => [r.fund, r.balance]), [['general', 500], ['zakat', 200]]);
  const segs = progressSegments(1000, { general: 900, zakat: 300 });
  assert.deepEqual(segs.map(s => [s.fund, s.pct]), [['general', 90], ['zakat', 10]], 'segments are capped at 100% and kept apart');
});

test('the donor list names only donors who agreed, never the fund, amounts only when allowed', () => {
  const base = { status: 'verified', currency: 'BDT', amount: 1000, verifiedAt: '2026-11-20T10:00:00Z', createdAt: '2026-11-20T09:00:00Z' };
  const list = [
    { ...base, name: 'Abdullah Rahman', showName: true, anonymous: false, publicName: '', fund: 'zakat' },
    { ...base, name: 'Karim Uddin', showName: false, anonymous: false, publicName: '', fund: 'general' },
    { ...base, name: 'Secret Person', showName: true, anonymous: true, publicName: '', fund: 'general' },
    { ...base, name: 'Fatima Begum', showName: true, anonymous: false, publicName: 'Umm Ali', fund: 'sadaqah' },
    { ...base, name: 'Not Checked', showName: true, anonymous: false, publicName: '', status: 'submitted', fund: 'general' },
  ] as Donation[];
  const shown = publicDonors(list, false);
  assert.deepEqual(shown.map(d => d.name).sort(), ['', '', 'Abdullah', 'Umm Ali'].sort());
  assert.ok(shown.every(d => d.amount === undefined && !('fund' in d)));
  assert.ok(publicDonors(list, true).every(d => d.amount === 1000));
  assert.equal(cleanCommunitySettings({ currency: 'usd', quickAmounts: [5, 'x', -1, 5, 10] }).currency, 'USD');
  assert.deepEqual(cleanCommunitySettings({ quickAmounts: [5, 'x', -1, 5, 10] }).quickAmounts, [5, 10]);
});

/* ------------------------------------------------------------------ campaigns and public pages */

test('campaign pages: list, page, Markdown, HEAD, drafts hidden, JSON-LD and one h1', async () => {
  await setSite();
  const c = await newCampaign();
  const draft = await newCampaign({ status: 'draft' });
  const list = await pub({ action: 'campaigns' });
  assert.equal(list.status, 200);
  assert.equal((list.body.match(/<h1/g) || []).length, 1);
  assert.ok(list.body.includes(`/campaigns/${c.slug}`));
  assert.ok(!list.body.includes(`/campaigns/${draft.slug}"`), 'drafts are not listed');
  const page = await pub({ action: 'campaign', slug: c.slug, lang: 'ar' });
  assert.equal(page.status, 200);
  assert.match(page.body, /<html lang="ar" dir="rtl">/);
  assert.match(page.body, /application\/ld\+json/);
  assert.match(page.body, /DonateAction/);
  assert.equal((page.body.match(/<h1/g) || []).length, 1);
  assert.match(page.body, /id="donate"/, 'donate form on a running campaign');
  assert.match(page.body, /01700000000/, 'the manual payment methods are shown');
  assert.equal((await pub({ action: 'campaign', slug: draft.slug })).status, 404);
  const md = await pub({ action: 'campaign_md', slug: c.slug });
  assert.equal(md.status, 200);
  assert.match(md.headers['content-type'], /markdown/);
  assert.match(md.body, /never added together/);
  const head = await pub({ action: 'campaign', slug: c.slug }, { method: 'HEAD' });
  assert.equal(head.status, 200);
  assert.equal(head.body, '');
  const sm = await pub({ action: 'sitemap' });
  assert.ok(sm.body.includes(`/campaigns/${c.slug}`) && sm.body.includes('/donate'));
  assert.ok((await pub({ action: 'llms' })).body.includes(`/campaigns/${c.slug}.md`));
  // The slug is unique
  const twin = await saveCampaign({ title: { en: 'X' }, slug: c.slug, status: 'draft', funds: ['general'] }, hasDonations);
  assert.notEqual(twin.slug, c.slug);
});

test('switched off: the module and each part answer 404, forms refuse, nothing in the sitemap', async () => {
  await setSite();
  const c = await newCampaign();
  await setSite(['community']);
  assert.equal((await pub({ action: 'campaigns' })).status, 404);
  assert.equal((await pub({ action: 'campaign', slug: c.slug })).status, 404);
  assert.equal((await donate({ campaign: c.slug })).status, 404);
  assert.ok(!(await pub({ action: 'sitemap' })).body.includes('/campaigns'));
  await assert.rejects(run('com_overview'), /switched off/);
  // Old saved settings (no version) keep phase 2 parts off
  await putDoc(SITE, { version: 1, settings: { features: { off: [] } } });
  assert.equal((await pub({ action: 'campaigns' })).status, 404);
  await setSite(['community.donations']);
  assert.equal((await pub({ action: 'campaigns' })).status, 200);
  assert.equal((await pub({ action: 'donate_page' })).status, 404);
  assert.doesNotMatch((await pub({ action: 'campaign', slug: c.slug })).body, /id="donate"/);
  assert.equal((await donate({ campaign: c.slug })).status, 404);
  await setSite(['community.volunteers']);
  assert.equal((await pub({ action: 'volunteer_page' })).status, 404);
  assert.equal((await pub({ action: 'com_volunteer' }, { method: 'POST', body: { name: 'A B', phone: '01711111111', consent: true } })).status, 404);
  await setSite(['community.home']);
  assert.equal((await pub({ action: 'com_home' })).status, 404);
});

test('maintenance mode hides the pages (503) but not for nobody else', async () => {
  await setSite([], { maintenance: { on: true, message: { en: '', bn: '', ar: '' } } });
  const r = await pub({ action: 'campaigns' });
  assert.equal(r.status, 503);
  await setSite();
});

/* ------------------------------------------------------------------ donations */

test('a donation: submitted → verified with a receipt; totals per fund; the donor page and email link', async () => {
  await setSite();
  const c = await newCampaign();
  const tx = `TX${uniq()}`;
  const r = await donate({ campaign: c.slug, fund: 'sadaqah', amount: '2500', txId: tx, showName: true, email: 'donor@example.com', phone: '01711111111' });
  assert.equal(r.status, 200, r.body);
  const j = JSON.parse(r.body);
  assert.match(j.link, /\/donation\?t=/);
  // The same transaction ID twice is one donation
  assert.equal((await donate({ campaign: c.slug, fund: 'sadaqah', amount: '2500', txId: tx })).status, 409);
  const [d] = await listDonations(c.id);
  assert.equal(d.status, 'submitted');
  assert.equal(d.amount, 250000);
  assert.equal(d.method, 'bKash');
  // Not verified: not counted, not on the list
  assert.deepEqual((await loadTotals())[c.id], undefined);
  const before = await pub({ action: 'campaign', slug: c.slug });
  assert.doesNotMatch(before.body, /Abdullah<\/b>/);
  const v = await verifyDonation(c.id, d.id, 'https://example.com');
  assert.equal(v.status, 'verified');
  assert.match(v.receipt, /^DON-\d{4}-\d{4}$/);
  await assert.rejects(verifyDonation(c.id, d.id, 'https://example.com'), /Already verified/);
  assert.deepEqual((await loadTotals())[c.id], { BDT: { sadaqah: 250000 } });
  const page = await pub({ action: 'campaign', slug: c.slug });
  assert.match(page.body, /Abdullah/, 'consented donor on the list');
  assert.doesNotMatch(page.body, /Rahman/, 'only the first name');
  // The donor's own page shows the receipt, never cached
  const own = await pub({ action: 'donation_page', t: d.token, lang: 'bn' });
  assert.equal(own.status, 200);
  assert.match(own.headers['cache-control'], /no-store/);
  assert.match(own.body, new RegExp(v.receipt));
  assert.match(own.body, /এটি যাকাত নয়/);
  assert.equal((await pub({ action: 'donation_page', t: `${c.id}.${d.id}.wrong` })).status, 404);
  // Recount gives the same totals (a set, not an increment)
  await recountAll();
  assert.deepEqual((await loadTotals())[c.id], { BDT: { sadaqah: 250000 } });
});

test('form checks: fund the campaign accepts, a method and a transaction ID, a name unless anonymous, honeypot', async () => {
  await setSite();
  const c = await newCampaign({ funds: ['general'] });
  assert.equal((await donate({ campaign: c.slug, fund: 'zakat' })).status, 400);
  assert.equal((await donate({ campaign: c.slug, txId: '' })).status, 400);
  assert.equal((await donate({ campaign: c.slug, method: 'nope' })).status, 400);
  assert.equal((await donate({ campaign: c.slug, name: '' })).status, 400);
  assert.equal((await donate({ campaign: c.slug, amount: '0' })).status, 400);
  assert.equal((await donate({ campaign: c.slug, name: '', anonymous: true })).status, 200);
  const before = (await listDonations(c.id)).length;
  assert.equal((await donate({ campaign: c.slug, website: 'spam' })).status, 200);
  assert.equal((await listDonations(c.id)).length, before, 'honeypot: nothing saved');
  // The Bangla QR is a way to pay too
  await putDoc('billing/config.json', { qrs: [{ id: 'qr1', label: 'Bangla QR', image: 'https://example.com/qr.png', caption: 'City Bank' }] });
  assert.equal((await donate({ campaign: c.slug, method: 'bangla-qr' })).status, 200);
  assert.match((await pub({ action: 'donate_page' })).body, /example\.com\/qr\.png/);
  // A completed campaign takes no more
  await saveCampaign({ ...c, status: 'completed' }, hasDonations);
  assert.equal((await donate({ campaign: c.slug })).status, 409);
});

/* ------------------------------------------------------------------ zakat */

test('zakat: its own receipt series and wording, refused while the part is off, never overspent', async () => {
  await setSite();
  const c = await newCampaign();
  const z = await addManualDonation({ campaignId: c.id, fund: 'zakat', amount: 500000, name: 'Zaid', sendReceipt: false }, 'https://example.com');
  const g = await addManualDonation({ campaignId: c.id, fund: 'general', amount: 900000, name: 'Gaffar', sendReceipt: false }, 'https://example.com');
  assert.match(z.receipt, /^ZKT-\d{4}-\d{4}$/);
  assert.match(g.receipt, /^DON-/);
  const page = await pub({ action: 'donation_page', t: z.token });
  assert.match(page.body, /ZAKAT RECEIPT/);
  assert.match(page.body, /separate zakat fund/);
  // Spending more zakat than came in is refused, even though the general fund has more
  await assert.rejects(addSpending(c.id, { fund: 'zakat', amount: 600000, what: 'Blankets', date: '2026-12-05' }), /more zakat/);
  await addSpending(c.id, { fund: 'zakat', amount: 400000, what: 'Blankets for widows', date: '2026-12-05' });
  await assert.rejects(addSpending(c.id, { fund: 'zakat', amount: 100001, what: 'More', date: '2026-12-06' }), /more zakat/);
  await assert.rejects(addSpending(c.id, { amount: 100, what: 'No fund', date: '2026-12-06' }), /name its fund/);
  const b = await campaignBooks(c.id);
  assert.equal(b.zakatLeft, 100000);
  assert.deepEqual(b.funds.find(f => f.fund === 'zakat'), { fund: 'zakat', received: 500000, spent: 400000, balance: 100000 });
  assert.deepEqual(b.funds.find(f => f.fund === 'general'), { fund: 'general', received: 900000, spent: 0, balance: 900000 });
  // Cancelling verified zakat that was already spent is refused
  await assert.rejects(rejectDonation(c.id, z.id, 'mistake'), /already been spent/);
  // The zakat part off: no zakat on the forms or by hand
  await setSite(['community.zakat']);
  assert.equal((await donate({ campaign: c.slug, fund: 'zakat' })).status, 400);
  await assert.rejects(addManualDonation({ campaignId: c.id, fund: 'zakat', amount: 100 }, 'https://example.com'), /switched off/);
  assert.ok(!featureOn({ features: { off: ['community.donations'], v: 3 } }, 'community.zakat'), 'zakat needs donations');
});

test('reject, CSV and the dashboard list with filters', async () => {
  await setSite();
  const c = await newCampaign();
  await donate({ campaign: c.slug, fund: 'general', name: '=cmd Evil', txId: `TX${uniq()}` });
  const [d] = await listDonations(c.id);
  const r = await rejectDonation(c.id, d.id, 'Not found in bKash');
  assert.equal(r.status, 'rejected');
  assert.match((await pub({ action: 'donation_page', t: d.token })).body, /Not found in bKash/);
  const res = await run('com_donations', undefined, { campaign: c.id, status: 'rejected' }) as { donations: Donation[] };
  assert.equal(res.donations.length, 1);
  const csv = donationsCsv(res.donations, [], cleanCommunitySettings({}));
  assert.ok(csv.startsWith('﻿'));
  assert.match(csv, /"'=cmd Evil"/, 'formula injection is defused');
});

test('online payment (when a gateway reports one) verifies once, by transaction', async () => {
  await setSite();
  const c = await newCampaign();
  // A pending donation, as an online one waits before the checkout
  await donate({ campaign: c.slug, txId: `TX${uniq()}` });
  const [d] = await listDonations(c.id);
  await rejectDonation(c.id, d.id, '');
  const fn = gatewayHandler('donation');
  assert.ok(fn, 'registered');
  const e = { purpose: 'donation' as const, refId: `${c.id}.${d.id}`, amount: 1000, currency: 'BDT', provider: 'TestPay', txnId: 'G-1', at: new Date().toISOString() };
  await fn!(e);
  await fn!(e);
  const after = (await listDonations(c.id)).find(x => x.id === d.id)!;
  assert.equal(after.status, 'verified');
  assert.equal(after.gatewayTxn, 'G-1');
  assert.equal((await loadTotals())[c.id].BDT.general, 100000);
});

/* ------------------------------------------------------------------ reports, volunteers, home */

test('impact report: unpublished hidden, published shows per fund and has a printable page', async () => {
  await setSite();
  const c = await newCampaign();
  await addManualDonation({ campaignId: c.id, fund: 'general', amount: 300000, name: 'A', sendReceipt: false }, 'https://example.com');
  await addSpending(c.id, { fund: 'general', amount: 100000, what: 'Rice and lentils', date: '2026-12-03' });
  assert.equal((await pub({ action: 'campaign_report', slug: c.slug })).status, 404);
  assert.doesNotMatch((await pub({ action: 'campaign', slug: c.slug })).body, /id="impact"/);
  await saveReport(c.id, { published: true, people: 120, text: { en: 'We reached **120** people.' }, photos: ['https://example.com/a.jpg', 'javascript:x'] }).catch(e => assert.match(e.message, /Photos must be/));
  await saveReport(c.id, { published: true, people: 120, text: { en: 'We reached **120** people.' }, photos: ['https://example.com/a.jpg'] });
  const page = await pub({ action: 'campaign', slug: c.slug });
  assert.match(page.body, /id="impact"/);
  assert.match(page.body, /৳2,000/, 'balance of the general fund');
  const rep = await pub({ action: 'campaign_report', slug: c.slug });
  assert.equal(rep.status, 200);
  assert.match(rep.body, /Rice and lentils/);
  await setSite(['community.reports']);
  assert.equal((await pub({ action: 'campaign_report', slug: c.slug })).status, 404);
});

test('volunteers: sign-up (consent, one per phone), tasks with dates, calendar and the home section', async () => {
  await setSite();
  const c = await newCampaign();
  const phone = `017${Math.floor(10_000_000 + Math.random() * 89_999_999)}`;
  assert.equal((await pub({ action: 'com_volunteer' }, { method: 'POST', body: { name: 'Hasan', phone } })).status, 400, 'consent needed');
  assert.equal((await pub({ action: 'com_volunteer' }, { method: 'POST', body: { name: 'Hasan', phone, campaign: c.slug, skills: 'Driving', consent: true } })).status, 200);
  assert.equal((await pub({ action: 'com_volunteer' }, { method: 'POST', body: { name: 'Hasan Ali', phone, consent: true } })).status, 200);
  const mine = (await listVolunteers()).filter(v => v.phone === phone);
  assert.equal(mine.length, 1);
  assert.equal(mine[0].name, 'Hasan Ali');
  assert.equal(mine[0].campaignId, c.id);
  const v = await saveTask(mine[0].id, { title: 'Pack boxes', date: '2026-12-02', campaignId: c.id });
  assert.equal(v.status, 'active');
  const cal = await calendarData({ from: '2026-12-01', to: '2026-12-31', today: '2026-11-29' });
  assert.ok(cal.events.some(e => e.id === `cs:${c.id}` && e.date === '2026-12-01' && e.tone === 'community'), 'campaign start');
  assert.ok(cal.events.some(e => e.id === `ce:${c.id}` && e.date === '2026-12-31'), 'campaign end');
  assert.ok(cal.events.some(e => e.source === 'volunteer-tasks' && e.title === 'Pack boxes' && e.date === '2026-12-02'), 'volunteer task');
  const home = JSON.parse((await pub({ action: 'com_home' })).body);
  assert.ok(home.campaigns.some((x: { slug: string }) => x.slug === c.slug));
  assert.ok(home.funds.zakat.bn);
  assert.ok(!JSON.stringify(home).includes(phone), 'no private data');
  assert.ok(BUILTIN_PAGES.some(b => b.id === 'campaigns' && b.feature === 'community.campaigns'));
});
