/**
 * Money: catalog categories, promo codes, payments and reports, and the audit log (run with `npm test`).
 * Runs against the file store in a temporary folder. Fixtures use the year 2020 and Qatari riyals, so the
 * documents other test files make (this year, taka) never change these numbers.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createDoc, getDoc, listDocs } from '../api/_lib/store.js';
import { addPayment, issueDoc, loadConfig, saveClient, saveConfig, saveDoc } from '../api/_lib/billing.js';
import { createBooking, loadSettings } from '../api/_lib/booking.js';
import { slotsForDate } from '../api/_lib/schedule.js';
import { countInvoicePromos, deletePromo, listPromos, promoLineFor, publicPromoCheck, savePromo, takePromoForBooking, validatePromo } from '../api/_lib/promo.js';
import { paymentsData, reportsData } from '../api/_lib/reports.js';
import { AUDIT_LIMITS, adminAuditAction, adminAuditDetail, audit, listAudit, rotateAudit, scrub } from '../api/_lib/audit.js';
import { catalogCategories, computeTotals, itemCategory, lineFromCatalog, type BillingDoc, type CatalogItem } from '../shared/billing.js';
import { promoDiscount, promoProblem, type Promo } from '../shared/promo.js';
import { agingBucket, presetRange, toCsv } from '../shared/money.js';
import type { Booking } from '../shared/appointments.js';

const rejects = async (p: Promise<unknown>, code: string) => {
  await assert.rejects(p, (e: any) => { assert.equal(e?.code, code, `expected ${code}, got ${e?.code}: ${e?.message}`); return true; });
};

/* ------------------------------------------------------------------ catalog */

test('catalog: old settings without categories get them from the group names, in order', () => {
  const catalog = [
    { id: 'a', category: 'Website', title: 'Site', price: 100, currency: 'BDT', active: true },
    { id: 'b', category: 'Tools & AI subscriptions', title: 'Claude', price: 2000, currency: 'USD', cardPurchase: true, active: true },
    { id: 'c', category: 'website', title: 'Page', price: 10, currency: 'BDT', active: true },
  ] as CatalogItem[];
  const cats = catalogCategories({ catalog });
  assert.deepEqual(cats.map(c => c.id), ['website', 'tools-ai-subscriptions']);
  assert.equal(cats[0].name.bn, 'ওয়েবসাইট');
  assert.equal(cats[1].kind, 'digital', 'software subscriptions are digital products');
  assert.equal(itemCategory(catalog[2], cats)?.id, 'website', 'group names match without regard to case');
});

test('catalog: categories and items save together; unknown groups get a category; own prices per currency', async () => {
  const cfg = await saveConfig({
    categories: [{ id: 'web', kind: 'service', name: { en: 'Web work', bn: 'ওয়েব কাজ', ar: 'أعمال الويب' } }, { id: 'hw', kind: 'product', name: { en: 'Hardware' } }],
    catalog: [
      { id: 'site', categoryId: 'web', category: 'old name', title: 'Website', titleAr: 'موقع', price: 30_000_00, currency: 'BDT', prices: { USD: 250_00, XXX: 5 } },
      { id: 'phone', categoryId: 'hw', kind: 'product', title: 'IP phone', price: 4500_00, currency: 'BDT' },
      { id: 'misc', category: 'Brand new group', title: 'Something', price: 0, currency: 'BDT' },
    ],
  });
  assert.deepEqual(cfg.categories!.map(c => c.id), ['web', 'hw', 'brand-new-group']);
  const site = cfg.catalog.find(x => x.id === 'site')!;
  assert.equal(site.category, 'Web work', 'the item follows its category name');
  assert.deepEqual(site.prices, { USD: 250_00, BDT: 30_000_00 }, 'unknown currencies are dropped, the main price is kept');
  assert.equal(cfg.catalog.find(x => x.id === 'misc')!.categoryId, 'brand-new-group');
  // A line in USD takes the item's own USD price instead of converting the taka price
  const usd = lineFromCatalog(site, 'USD', 'l1', 'ar');
  assert.equal(usd.price, 250_00);
  assert.equal(usd.priceCurrency, 'USD');
  assert.equal(usd.titleAlt, 'موقع');
  assert.equal(usd.catalogId, 'site');
  const qar = lineFromCatalog(site, 'QAR', 'l2');
  assert.equal(qar.priceCurrency, 'BDT', 'no QAR price: the taka price converts on the document');
  // The client's page gets the category names but never the items
  assert.ok((await loadConfig()).categories!.length >= 3);
});

/* ------------------------------------------------------------------ promo rules */

const promo = (p: Partial<Promo>): Promo => ({ id: 'x', code: 'TEST', kind: 'percent', percent: 10, used: 0, scope: 'all', active: true, createdAt: '', updatedAt: '', ...p });

test('promo rules: dates, uses, scope, currency and the amount off', () => {
  const day = '2026-06-15';
  const booking = { kind: 'booking' as const, typeId: 'web', amount: 500_00, currency: 'BDT' };
  assert.equal(promoProblem(promo({ active: false }), booking, day), 'inactive');
  assert.equal(promoProblem(promo({ validFrom: '2026-06-16' }), booking, day), 'notStarted');
  assert.equal(promoProblem(promo({ validTo: '2026-06-14' }), booking, day), 'expired');
  assert.equal(promoProblem(promo({ validTo: '2026-06-15' }), booking, day), null, 'the last day still counts');
  assert.equal(promoProblem(promo({ maxUses: 2, used: 2 }), booking, day), 'usedUp');
  assert.equal(promoProblem(promo({ scope: 'items', itemIds: ['a'] }), booking, day), 'scope');
  assert.equal(promoProblem(promo({ scope: 'bookings', typeIds: ['other'] }), booking, day), 'scope');
  assert.equal(promoProblem(promo({ scope: 'bookings', typeIds: [] }), booking, day), null);
  assert.equal(promoProblem(promo({ kind: 'fixed', amounts: { USD: 5_00 } }), booking, day), 'currency');
  const inv = { kind: 'invoice' as const, currency: 'BDT', lines: [{ catalogId: 'a', categoryId: 'web', amount: 1000_00 }, { catalogId: 'b', categoryId: 'hw', amount: 200_00 }] };
  assert.equal(promoProblem(promo({ scope: 'bookings' }), inv, day), 'scope');
  assert.equal(promoProblem(promo({ scope: 'categories', categoryIds: ['none'] }), inv, day), 'scope');
  assert.equal(promoDiscount(promo({ percent: 10 }), 1200_00, 'BDT'), 120_00);
  assert.equal(promoDiscount(promo({ kind: 'fixed', amounts: { BDT: 5000_00 } }), 1200_00, 'BDT'), 1200_00, 'never more than the price');
});

test('promo codes: saved with checks, validated for landing pages, bookings and invoices', async () => {
  await rejects(savePromo(null, { code: 'x', kind: 'percent', percent: 10 }), 'bad_code');
  await rejects(savePromo(null, { code: 'BIG', kind: 'percent', percent: 150 }), 'bad_value');
  await rejects(savePromo(null, { code: 'NONE', kind: 'fixed', amounts: {} }), 'bad_value');
  await rejects(savePromo(null, { code: 'BACKWARDS', kind: 'percent', percent: 5, validFrom: '2026-02-01', validTo: '2026-01-01' }), 'bad_dates');
  const web = await savePromo(null, { code: ' web-10 ', kind: 'percent', percent: 10, scope: 'categories', categoryIds: ['web'], label: { en: 'Web offer', bn: 'ওয়েব অফার' } });
  assert.equal(web.code, 'WEB-10');
  await rejects(savePromo(null, { code: 'WEB-10', kind: 'percent', percent: 20 }), 'duplicate');

  const landing = await validatePromo('web-10', { kind: 'landing' }, { lang: 'bn' });
  assert.equal(landing.valid, true);
  assert.equal(landing.label, 'ওয়েব অফার');
  assert.equal((await validatePromo('NOPE-1', { kind: 'landing' })).problem, 'notFound');

  // The public answer has exactly three things in it, and nothing about other codes
  const pub = await publicPromoCheck('WEB-10', '', 'en');
  assert.deepEqual(Object.keys(pub).sort(), ['discount', 'label', 'valid']);
  assert.deepEqual(pub.discount, { kind: 'percent', percent: 10 });
  assert.deepEqual(await publicPromoCheck('NOPE-1', '', 'en'), { valid: false, label: '', discount: null });
  // A category code does not work on bookings
  assert.equal((await publicPromoCheck('WEB-10', 'career-roadmap', 'en')).valid, false);

  // Invoice: the discount line covers only the lines in the code's category
  const line = await promoLineFor({ code: 'web-10', doc: { currency: 'BDT', alt: 'bn', lines: [
    { id: 'a', title: 'Website', qty: 1, price: 30_000_00, catalogId: 'site' },
    { id: 'b', title: 'IP phone', qty: 2, price: 4500_00, catalogId: 'phone' },
  ] } });
  assert.equal(line.discount, 3000_00);
  assert.equal(line.line.price, -3000_00);
  assert.equal(line.line.promo, 'WEB-10');
  assert.match(line.line.titleAlt || '', /প্রোমো/);
  await rejects(promoLineFor({ code: 'WEB-10', doc: { currency: 'BDT', lines: [{ id: 'b', title: 'IP phone', qty: 1, price: 4500_00, catalogId: 'phone' }] } }), 'bad_promo');
});

test('an invoice keeps a promo discount line, cannot go below zero, and counts the use when issued', async () => {
  const client = await saveClient({ name: 'Promo Client' });
  const fixed = await savePromo(null, { code: 'FLAT-500', kind: 'fixed', amounts: { BDT: 500_00 }, scope: 'all' });
  const { line } = await promoLineFor({ code: 'FLAT-500', doc: { currency: 'BDT', lines: [{ id: 'a', title: 'Work', qty: 1, price: 2000_00 }] } });
  const draft = await saveDoc({ kind: 'invoice', clientId: client.id, currency: 'BDT', lines: [{ title: 'Work', qty: 1, price: 2000_00 }, line] });
  assert.equal(computeTotals(draft).total, 1500_00);
  // A negative price without a promo code is read as 0
  const plain = await saveDoc({ kind: 'invoice', clientId: client.id, currency: 'BDT', lines: [{ title: 'Work', qty: 1, price: -50_00 }] });
  assert.equal(plain.lines[0].price, 0);
  await rejects(saveDoc({ kind: 'invoice', clientId: client.id, currency: 'BDT', lines: [{ title: 'Small', qty: 1, price: 100_00 }, line] }), 'negative_total');
  const issued = await issueDoc(draft.id);
  await countInvoicePromos(issued);
  const after = (await listPromos()).find(p => p.id === fixed.id)!;
  assert.equal(after.used, 1);
  assert.equal(after.invoices, 1);
  assert.equal(after.given?.BDT, 500_00);
});

test('bookings: the code is checked on the server, takes its use once and lowers the price', async () => {
  await savePromo(null, { code: 'BOOK-50', kind: 'percent', percent: 50, scope: 'bookings', maxUses: 1 });
  await savePromo(null, { code: 'FREE-ALL', kind: 'percent', percent: 100, scope: 'bookings' });
  const s = await loadSettings();
  const type = s.types.find(t => t.id === 'career-roadmap')!;
  const slots: number[] = [];
  for (let i = 1; i < 14 && slots.length < 3; i++) {
    const date = new Date(Date.now() + i * 86_400_000).toISOString().slice(0, 10);
    slots.push(...slotsForDate(s, type, date, Date.now(), []).filter((_, k) => k % 3 === 0));
  }
  assert.ok(slots.length >= 3, 'test needs free slots');
  const guest = { typeId: type.id, name: 'Promo Guest', email: 'guest@example.com', timezone: 'Asia/Dhaka' };
  const b = await createBooking({ ...guest, start: new Date(slots[0]).toISOString(), promo: 'book-50' }, 'https://example.com');
  assert.equal(b.status, 'pending_payment');
  assert.equal(b.payment?.price, type.price / 2);
  assert.equal(b.payment?.amount, `৳${type.price / 2}`);
  assert.deepEqual(b.promo, { code: 'BOOK-50', off: type.price / 2, price: type.price });
  // Its one use is taken: the next guest is told plainly
  await rejects(createBooking({ ...guest, start: new Date(slots[1]).toISOString(), promo: 'BOOK-50' }, 'https://example.com'), 'bad_promo');
  await rejects(takePromoForBooking('BOOK-50', type.id, 500_00), 'bad_promo');
  // 100% off: the session becomes free and is confirmed at once
  const free = await createBooking({ ...guest, start: new Date(slots[2]).toISOString(), promo: 'FREE-ALL' }, 'https://example.com');
  assert.equal(free.status, 'confirmed');
  assert.equal(free.payment, undefined);
  const counted = (await listPromos()).find(p => p.code === 'BOOK-50')!;
  assert.equal(counted.used, 1);
  assert.equal(counted.bookings, 1);
  const gone = (await listPromos()).find(p => p.code === 'FREE-ALL')!;
  await deletePromo(null, gone.id);
  assert.equal((await listPromos()).some(p => p.code === 'FREE-ALL'), false);
});

/* ------------------------------------------------------------------ payments & reports */

/** A QAR invoice issued on `issueDate`, due `due`, with payments on the given days. */
const qarInvoice = async (clientName: string, price: number, issueDate: string, due: string, payments: [string, number, string][], lines?: any[]) => {
  const client = await saveClient({ name: clientName, email: 'x@example.com', phone: '01700000000' });
  const d = await saveDoc({ kind: 'invoice', clientId: client.id, currency: 'QAR', issueDate, dueDate: due, fx: { rates: { QAR: 34, USD: 120 } }, lines: lines || [{ title: 'Work', qty: 1, price }] });
  const issued = await issueDoc(d.id);
  let last: BillingDoc = issued;
  for (const [day, amount, method] of payments) last = (await addPayment(issued.id, { amount, method, paidAt: `${day}T10:00:00Z` })).doc;
  return last;
};

test('reports: revenue by month, aging, categories, top clients, bookings and quotations', async () => {
  const a = await qarInvoice('Alpha Co', 1000_00, '2020-01-10', '2020-01-20', [['2020-01-15', 400_00, 'Cash'], ['2020-02-03', 100_00, 'Bank transfer']],
    [{ title: 'Website', qty: 1, price: 800_00, catalogId: 'site' }, { title: 'Phone', qty: 1, price: 200_00, catalogId: 'phone' }]);
  await qarInvoice('Beta Ltd', 300_00, '2020-02-01', '2020-02-10', [['2020-02-12', 300_00, 'Cash']]);
  const late = await qarInvoice('Gamma', 700_00, '2020-03-01', '2020-03-05', []);
  // Quotations sent in the period: one accepted, one declined, one waiting
  const qc = await saveClient({ name: 'Quote Co' });
  for (const status of ['accepted', 'rejected', 'sent']) {
    const q = await issueDoc((await saveDoc({ kind: 'quotation', clientId: qc.id, currency: 'QAR', issueDate: '2020-02-20', dueDate: '2099-01-01', fx: { rates: { QAR: 34 } }, lines: [{ title: 'Plan', qty: 1, price: 100_00 }] })).id);
    if (status !== 'sent') { const { setQuotationStatus } = await import('../api/_lib/billing.js'); await setQuotationStatus(q.id, status); }
  }
  // Bookings in the period: one paid and verified, one cancelled
  const bk = (id: string, status: Booking['status'], start: string, payment?: Partial<NonNullable<Booking['payment']>>): Booking => ({
    id, token: `${id}.x`, status, typeId: 'web-consultation', typeTitle: { en: 'Web', bn: 'ওয়েব' }, start, end: start, timezone: 'Asia/Dhaka', name: 'Guest One', email: 'g@example.com', phone: '', notes: '', adminNotes: '',
    meeting: { provider: 'jitsi', joinUrl: '', hostUrl: '', externalId: '', fallback: false, error: '' }, createdAt: start, cancelledAt: '', cancelledBy: status === 'cancelled' ? 'admin' : '',
    ...(payment ? { payment: { amount: '৳500', method: 'bKash', txId: 'TX1', sender: '', submittedAt: start, verifiedAt: '', expiresAt: start, ...payment } } : {}),
  });
  await createDoc('bookings/bk_fixture20200a.json', bk('bk_fixture20200a', 'confirmed', '2020-02-05T05:00:00.000Z', { verifiedAt: '2020-02-04T09:00:00.000Z' }));
  await createDoc('bookings/bk_fixture20200b.json', bk('bk_fixture20200b', 'cancelled', '2020-02-06T05:00:00.000Z'));

  const r = await reportsData({ from: '2020-01-01', to: '2020-03-31', today: '2020-04-30' });
  const month = (m: string, c: string) => r.revenueByMonth.find(x => x.month === m)?.amounts[c] || 0;
  assert.deepEqual(r.revenueByMonth.map(x => x.month), ['2020-01', '2020-02', '2020-03']);
  assert.equal(month('2020-01', 'QAR'), 400_00);
  assert.equal(month('2020-02', 'QAR'), 400_00);
  assert.equal(month('2020-02', 'BDT'), 500_00, 'the verified booking payment is in taka');
  assert.equal(r.received.QAR, 800_00);
  assert.equal(r.received.BDT, 500_00, 'currencies are never added together');

  // Aging on 30 April: Alpha 500 due 20 Jan (101 days late), Gamma 700 due 5 Mar (56 days late)
  const own = r.open.filter(o => o.currency === 'QAR' && (o.id === a.id || o.id === late.id));
  assert.equal(own.length, 2);
  assert.equal(agingBucket(own.find(o => o.id === a.id)!.daysLate), 'd90p');
  assert.equal(agingBucket(own.find(o => o.id === late.id)!.daysLate), 'd31_60');
  assert.ok(r.aging.buckets.d90p.amounts.QAR! >= 500_00 && r.aging.buckets.d31_60.amounts.QAR! >= 700_00);

  // Categories come from the catalog items on the lines
  const cat = (id: string) => r.byCategory.find(c => c.id === id)?.amounts.QAR || 0;
  assert.equal(cat('web'), 800_00);
  assert.equal(cat('hw'), 200_00);

  const alpha = r.topClients.find(c => c.client === 'Alpha Co' && c.currency === 'QAR')!;
  assert.equal(alpha.received, 500_00);
  assert.equal(alpha.payments, 2);

  const web = r.bookingsByType.find(x => x.typeId === 'web-consultation')!;
  assert.equal(web.total, 2);
  assert.equal(web.cancelled, 1);
  assert.equal(web.paid, 1);
  assert.equal(web.revenue, 500_00);

  assert.equal(r.quotations.sent, 3);
  assert.equal(r.quotations.accepted, 1);
  assert.equal(r.quotations.declined, 1);
  assert.equal(r.quotations.rate, 33.3);
  assert.equal(r.quotations.decidedRate, 50);
});

test('payments page: receipts and booking payments, KPIs per currency, the list to chase', async () => {
  const p = await paymentsData({ today: '2020-02-20' });
  const qar = p.rows.filter(r => r.currency === 'QAR' && r.date.startsWith('2020-'));
  assert.ok(qar.length >= 3);
  assert.ok(p.rows.some(r => r.source === 'booking' && r.id === 'bk_fixture20200a' && r.amount === 500_00 && r.method === 'bKash'));
  assert.equal(p.kpis.thisMonth.QAR, 400_00, 'February 2020: 100 + 300');
  assert.equal(p.kpis.lastMonth.QAR, 400_00);
  assert.equal(p.kpis.thisMonth.BDT, 500_00);
  const alpha = p.chase.find(o => o.client === 'Alpha Co')!;
  assert.equal(alpha.balance, 500_00);
  assert.equal(alpha.daysLate, 31);
  assert.equal(alpha.phone, '01700000000');
  assert.match(alpha.link, /^\/i\/[a-f0-9]+\.[\w-]+$/);
  // Most late first
  const lateness = p.chase.map(o => o.daysLate);
  assert.deepEqual(lateness, [...lateness].sort((x, y) => y - x));
});

test('money helpers: preset ranges, CSV that spreadsheets cannot run', () => {
  assert.deepEqual(presetRange('last-month', '2026-01-15'), ['2025-12-01', '2025-12-31']);
  assert.deepEqual(presetRange('this-quarter', '2026-05-02'), ['2026-04-01', '2026-06-30']);
  assert.deepEqual(presetRange('last-12', '2026-11-29'), ['2025-12-01', '2026-11-30']);
  assert.equal(toCsv(['a', 'b'], [['=1+1', '-12.50'], ['x, "y"', 3]]), `a,b\r\n'=1+1,-12.50\r\n"x, ""y""",3`);
});

/* ------------------------------------------------------------------ audit log */

test('audit log: entries are kept without secrets, filtered, capped and rotated', async () => {
  const req: any = { headers: { 'user-agent': 'Mozilla/5.0 (Windows NT 10.0) Chrome/120.0', 'x-forwarded-for': '203.0.113.9' }, socket: {} };
  await audit(req, 'invoice.issue', { entity: 'invoice', id: 'abc', summary: 'INV-2026-0001 · Client', after: { number: 'INV-2026-0001', token: 'secret-token', password: 'pw', nested: { apiKey: 'k', ok: 1 } } });
  await audit(null, 'reminders.run', { entity: 'reminders', summary: 'Cron: 2 sent' });
  const all = await listAudit({});
  const issued = all.rows.find(r => r.action === 'invoice.issue' && r.entityId === 'abc')!;
  assert.equal(issued.who, 'owner');
  assert.equal(issued.ip, '203.0.113.9');
  assert.equal(issued.ua, 'Chrome · Windows');
  assert.deepEqual(issued.after, { number: 'INV-2026-0001', nested: { ok: 1 } }, 'tokens, passwords and keys are never stored');
  assert.equal(all.rows.find(r => r.action === 'reminders.run')!.who, 'system');
  assert.equal((await listAudit({ action: 'invoice' })).rows.every(r => r.action.startsWith('invoice')), true);
  assert.equal((await listAudit({ q: 'cron' })).total, 1);
  assert.deepEqual(scrub({ dataUrl: 'data:image/png;base64,AAAA' }), { dataUrl: '[file]' });

  // Each month keeps only its newest entries
  AUDIT_LIMITS.monthCap = 3;
  for (let i = 0; i < 5; i++) await audit(null, 'test.cap', { summary: `n${i}` });
  const month = (await getDoc<{ entries: { summary?: string }[]; dropped?: number }>(`audit/${new Date().toISOString().slice(0, 7)}.json`))!.data;
  assert.equal(month.entries.length, 3);
  assert.equal(month.entries[2].summary, 'n4');
  AUDIT_LIMITS.monthCap = 4000;
  // Months older than a year are removed
  await createDoc('audit/2019-01.json', { entries: [] });
  await createDoc('audit/2026-01.json', { entries: [] });
  await rotateAudit('2026-11');
  const left = await listDocs('audit/');
  assert.equal(left.some(p => p.includes('2019-01')), false);
  assert.equal(left.some(p => p.includes('2026-01')), true);
});

test('audit log: sign-ins and deletes in api/admin.ts are named, failed sign-ins kept, passwords never', () => {
  assert.equal(adminAuditAction('login', 'POST'), 'auth.login');
  assert.equal(adminAuditAction('login', 'GET'), null);
  assert.equal(adminAuditAction('logout', 'GET'), 'auth.logout');
  assert.equal(adminAuditAction('site', 'GET'), null);
  assert.deepEqual(adminAuditDetail('login', { password: 'hunter2hunter2' }, false), { who: 'unknown', entity: 'session', summary: 'Wrong password or locked out' });
  assert.equal(adminAuditDetail('lead_delete', { id: 'l1' }, false), null, 'a failed delete changed nothing');
  assert.equal(adminAuditDetail('lead_delete', { id: 'l1' }, true)?.id, 'l1');
  assert.equal(adminAuditDetail('booking_update', { id: 'bk_1', action: 'verify_payment' }, true)?.summary, 'Payment verified');
});

/* ------------------------------------------------------------------ review fixes */

test('a promo discount on a quotation follows the package the client accepts (50% of the cheaper one, not of the first)', async () => {
  const { acceptQuotation } = await import('../api/_lib/billing.js');
  const client = await saveClient({ name: 'Package Client' });
  await savePromo(null, { code: 'HALF-PKG', kind: 'percent', percent: 50, scope: 'all' });
  const lines = [{ id: 'basic', title: 'Basic site', qty: 1, price: 1000_00 }, { id: 'pro', title: 'Pro site', qty: 1, price: 2000_00 }];
  const packages = [{ id: 'p1', name: 'Basic', lineIds: ['basic'] }, { id: 'p2', name: 'Pro', lineIds: ['pro'], recommended: true }];
  const { line } = await promoLineFor({ code: 'HALF-PKG', doc: { currency: 'BDT', lines, packages } });
  assert.equal(line.price, -1000_00, 'worked out on the package shown first (Pro)');
  const q = await issueDoc((await saveDoc({ kind: 'quotation', clientId: client.id, currency: 'BDT', lines: [...lines, line], packages })).id);
  const { doc } = await acceptQuotation({ k: `${q.id}.${q.token}`, name: 'Package Client', packageId: 'p1' }, 'https://example.test');
  assert.equal(doc.chosenPackage, 'p1');
  assert.equal(computeTotals(doc).total, 500_00, 'half of the Basic package, not free');
  assert.equal(doc.lines.find(l => l.promo)?.price, -500_00);
});

test('a verified booking payment stays in payments and reports when the session is cancelled later', async () => {
  const { paymentRows } = await import('../api/_lib/reports.js');
  const b = {
    id: 'bk_cancelpaid01', status: 'cancelled', name: 'Paid Then Cancelled', typeId: 'consult', start: '2020-03-02T10:00:00.000Z',
    payment: { price: 700, amount: '৳700', method: 'bKash', txId: 'TX1', verifiedAt: '2020-03-01T09:00:00.000Z' },
  } as unknown as Booking;
  const row = paymentRows([], [b]).find(r => r.id === 'bk_cancelpaid01');
  assert.ok(row, 'still listed: cancelling refunds nothing');
  assert.equal(row!.amount, 700_00);
  assert.match(row!.note || '', /cancelled/i);
});
