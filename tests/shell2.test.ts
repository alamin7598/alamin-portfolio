/**
 * Dashboard shell, phase 1: the menu by business, the Calendar (range-limited events from bookings, renewals and
 * invoice due dates) and the Overview pipeline counts (run with `npm test`). File store in a temporary folder.
 * Fixtures use 2019, and the pipeline test compares counts before and after, so other test files' documents never change the result.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createDoc, getDoc, putDoc } from '../api/_lib/store.js';
import { addPayment, issueDoc, saveClient, saveDoc } from '../api/_lib/billing.js';
import { addLead } from '../api/_lib/leads.js';
import { saveStudent } from '../api/_lib/students.js';
import { CALENDAR_SOURCES, calendarData, registerCalendarSource } from '../api/_lib/calendar.js';
import { isEnquiry, overviewPipeline, PIPELINE_HOOKS, receivedBetween, unpaidInvoices } from '../api/_lib/pipeline.js';
import { cleanRange, monthGrid, stepAnchor, viewRange, weekDays, WEEK_START, CALENDAR_MAX_DAYS } from '../shared/calendar.js';
import { pageOn } from '../shared/features.js';
import { NAV_GROUPS, OLD_PAGE_ALIAS, resolvePage, visibleGroups } from '../src/admin/shell/nav.js';
import type { Booking } from '../shared/appointments.js';

const SITE = 'config/site.json';
const booking = (id: string, start: string, over: Partial<Booking> = {}): Booking => ({
  id, token: `${id}.x`, status: 'confirmed', typeId: 'call', typeTitle: { en: 'Discovery call', bn: 'কল' },
  start, end: new Date(Date.parse(start) + 3_600_000).toISOString(), timezone: 'Asia/Dhaka',
  name: 'Guest', email: 'g@example.com', phone: '', notes: '', adminNotes: '',
  meeting: { provider: 'jitsi', joinUrl: '', hostUrl: '', externalId: '', fallback: false, error: '' },
  createdAt: '2019-01-01T00:00:00.000Z', cancelledAt: '', cancelledBy: '', ...over,
});
/** Runs `fn` with the site's module switches set to `off`, then puts the site document back. */
const withFeaturesOff = async (off: string[], fn: () => Promise<void>) => {
  const before = await getDoc<any>(SITE);
  const next = { ...(before?.data || { version: 1 }), settings: { ...(before?.data?.settings || {}), features: { off } } };
  if (before) await putDoc(SITE, next); else await createDoc(SITE, next);
  try { await fn(); } finally { if (before) await putDoc(SITE, before.data); else await putDoc(SITE, { version: 1 }); }
};

/* ------------------------------------------------------------------ date maths */

test('calendar dates: weeks start on Saturday, a month view is 6 weeks, ranges are limited', () => {
  assert.equal(WEEK_START, 6);
  const grid = monthGrid('2019-03-15');
  assert.equal(grid.length, 42);
  assert.equal(grid[0], '2019-02-23', 'the Saturday on or before 1 March 2019 (a Friday)');
  assert.ok(grid.includes('2019-03-31'));
  assert.deepEqual(weekDays('2019-03-13'), ['2019-03-09', '2019-03-10', '2019-03-11', '2019-03-12', '2019-03-13', '2019-03-14', '2019-03-15']);
  assert.deepEqual(viewRange('week', '2019-03-13'), ['2019-03-09', '2019-03-15']);
  assert.deepEqual(viewRange('month', '2019-03-13'), ['2019-02-23', '2019-04-05']);
  assert.equal(stepAnchor('month', '2019-01-31', 1), '2019-02-01', 'month steps land on the 1st, never skip February');
  assert.equal(stepAnchor('week', '2019-03-13', -1), '2019-03-06');
  assert.deepEqual(cleanRange('2019-03-01', '2019-03-31'), ['2019-03-01', '2019-03-31']);
  assert.equal(cleanRange('2019-03-31', '2019-03-01'), null, 'backwards');
  assert.equal(cleanRange('2019-01-01', '2019-12-31'), null, 'too long');
  assert.equal(cleanRange('2019-02-30', '2019-03-01'), null, 'not a real day');
  assert.equal(cleanRange('x', '2019-03-01'), null);
  const [a, b] = viewRange('month', '2019-03-13');
  assert.ok(cleanRange(a, b), `a month view (${a}..${b}) fits in ${CALENDAR_MAX_DAYS} days`);
});

/* ------------------------------------------------------------------ calendar */

test('calendar: bookings in range by category, renewals and due dates; cancelled and out-of-range left out', async () => {
  // 08:30 UTC = 14:30 in Dhaka (the default timezone); 20:00 UTC on 31 March is already 1 April in Dhaka.
  await putDoc('bookings/bk_cal2019a01.json', booking('bk_cal2019a01', '2019-03-05T08:30:00.000Z', { name: 'Tutor Student', category: 'tutoring' }));
  await putDoc('bookings/bk_cal2019a02.json', booking('bk_cal2019a02', '2019-03-06T04:00:00.000Z', { name: 'Service Client', category: 'service' }));
  await putDoc('bookings/bk_cal2019a03.json', booking('bk_cal2019a03', '2019-03-07T04:00:00.000Z', { name: 'Cancelled Guest', status: 'cancelled', category: 'service' }));
  await putDoc('bookings/bk_cal2019a04.json', booking('bk_cal2019a04', '2019-03-31T20:00:00.000Z', { name: 'Late Night', category: 'service' }));
  await putDoc('bookings/bk_cal2019a05.json', booking('bk_cal2019a05', '2019-05-01T04:00:00.000Z', { name: 'Far Away', category: 'service' }));
  const client = await saveClient({ name: 'Calendar Client', email: 'cal@example.com' });
  const inv = await issueDoc((await saveDoc({
    kind: 'invoice', clientId: client.id, currency: 'BDT', dueDate: '2019-03-10',
    lines: [{ title: 'Hosting 2019', qty: 1, price: 50_000, renewsOn: '2019-03-20' }],
  })).id);
  const paidOff = await issueDoc((await saveDoc({ kind: 'invoice', clientId: client.id, currency: 'BDT', dueDate: '2019-03-11', lines: [{ title: 'Paid', qty: 1, price: 1000 }] })).id);
  await addPayment(paidOff.id, { amount: 1000, method: 'Cash', paidAt: '2019-03-02T10:00:00Z' });

  const r = await calendarData({ from: '2019-03-01', to: '2019-03-31', today: '2019-03-15' });
  assert.equal(r.tz, 'Asia/Dhaka');
  const names = r.events.map(e => e.title);
  const tut = r.events.find(e => e.title === 'Tutor Student');
  assert.ok(tut, 'tutoring booking shown');
  assert.deepEqual([tut!.date, tut!.time, tut!.endTime, tut!.tone, tut!.page], ['2019-03-05', '14:30', '15:30', 'tutoring', 'class-bookings']);
  const svc = r.events.find(e => e.title === 'Service Client');
  assert.deepEqual([svc!.tone, svc!.page, svc!.time], ['service', 'service-bookings', '10:00']);
  assert.ok(!names.includes('Cancelled Guest'), 'cancelled bookings are left out');
  assert.ok(!names.includes('Late Night'), '1 April in Dhaka is outside March');
  assert.ok(!names.includes('Far Away'));
  const due = r.events.find(e => e.source === 'invoices' && e.docId === inv.id);
  assert.ok(due, 'unpaid invoice due date shown');
  assert.equal(due!.date, '2019-03-10');
  assert.equal(due!.tone, 'overdue', 'due before today');
  assert.ok(!r.events.some(e => e.source === 'invoices' && e.docId === paidOff.id), 'a paid invoice has nothing due');
  const ren = r.events.find(e => e.source === 'renewals' && e.docId === inv.id);
  assert.deepEqual([ren?.date, ren?.title, ren?.page], ['2019-03-20', 'Hosting 2019', 'renewals']);
  // Sorted by day, all-day before timed
  const dates = r.events.map(e => e.date);
  assert.deepEqual(dates, [...dates].sort());

  // The next view starts with the late-night booking
  const april = await calendarData({ from: '2019-04-01', to: '2019-04-07', today: '2019-03-15' });
  assert.ok(april.events.some(e => e.title === 'Late Night' && e.date === '2019-04-01' && e.time === '02:00'));

  await assert.rejects(calendarData({ from: '2019-01-01', to: '2019-06-30' }), (e: any) => e.status === 400 && e.code === 'bad_range');
  await assert.rejects(calendarData({ from: 'nope', to: '2019-03-01' }), (e: any) => e.status === 400);
});

test('calendar: a switched-off part hides its events; modules can register their own source', async () => {
  await withFeaturesOff(['tutoring', 'services.renewals'], async () => {
    const r = await calendarData({ from: '2019-03-01', to: '2019-03-31', today: '2019-03-15' });
    assert.ok(!r.events.some(e => e.tone === 'tutoring'), 'tutoring off: no class bookings');
    assert.ok(r.events.some(e => e.tone === 'service'), 'service bookings still shown');
    assert.ok(!r.events.some(e => e.source === 'renewals'));
    assert.ok(!r.sources.includes('renewals'));
  });
  const before = CALENDAR_SOURCES.length;
  registerCalendarSource({ id: 'test-programs', feature: 'tutoring.programs', load: async ctx => [{ id: 'p:1', source: 'test-programs', date: ctx.from, title: 'Seminar', tone: 'program', page: 'programs' }] });
  try {
    const r = await calendarData({ from: '2019-03-01', to: '2019-03-07' });
    assert.ok(r.events.some(e => e.title === 'Seminar' && e.date === '2019-03-01'));
  } finally { CALENDAR_SOURCES.splice(before); }
});

/* ------------------------------------------------------------------ pipeline */

test('pipeline: enquiries, students, leads, clients, unpaid invoices and money received today', async () => {
  const today = '2019-07-15';
  const p0 = await overviewPipeline({ today });
  await saveStudent({ name: 'Enquiry One', email: 'e1@example.com', status: 'new' });
  await saveStudent({ name: 'Enquiry Two', email: 'e2@example.com', status: 'trial_done' });
  await saveStudent({ name: 'Enrolled', email: 'en@example.com', status: 'enrolled' });
  await saveStudent({ name: 'Dropped', email: 'dr@example.com', status: 'dropped' });
  await addLead({ name: 'A Lead', email: 'lead2019@example.com', whatsapp: '', lang: 'en' }, 'guide', 'http://localhost').catch(() => undefined);
  const client = await saveClient({ name: 'Pipeline Client', email: 'pipe@example.com' });
  const late = await issueDoc((await saveDoc({ kind: 'invoice', clientId: client.id, currency: 'BDT', dueDate: '2019-07-01', lines: [{ title: 'Late work', qty: 1, price: 30_000 }] })).id);
  await addPayment(late.id, { amount: 10_000, method: 'Cash', paidAt: `${today}T09:00:00Z` });
  await putDoc('bookings/bk_pipe2019b1.json', booking('bk_pipe2019b1', '2019-07-14T04:00:00.000Z', {
    status: 'confirmed', payment: { amount: '৳500', price: 500, method: 'bKash', txId: 'TX1', submittedAt: '2019-07-14T00:00:00Z', verifiedAt: `${today}T05:00:00Z` } as any,
  }));

  const p = await overviewPipeline({ today });
  assert.equal(p.today, today);
  assert.equal(p.tutoring.enquiries - p0.tutoring.enquiries, 2, 'new and trial done count as enquiries');
  assert.equal(p.tutoring.students - p0.tutoring.students, 1, 'only enrolled students');
  assert.equal(p.tutoring.feesDue, null, 'no fees data yet: shown as —');
  assert.equal(p.services.clients - p0.services.clients, 1);
  assert.ok(p.services.leads >= p0.services.leads);
  assert.equal(p.services.unpaid!.count - p0.services.unpaid!.count, 1);
  assert.equal((p.services.unpaid!.amounts!.BDT || 0) - (p0.services.unpaid!.amounts?.BDT || 0), 20_000, 'balance after the part payment');
  assert.equal(p.services.overdue - p0.services.overdue, 1);
  assert.equal((p.sales.today.amounts.BDT || 0) - (p0.sales.today.amounts.BDT || 0), 10_000 + 50_000, 'invoice receipt today + verified booking payment (৳500, in poisha)');
  assert.equal(p.sales.today.count - p0.sales.today.count, 2);
  assert.ok((p.sales.month.amounts.BDT || 0) >= 60_000);
  assert.equal(p.sales.orders, null);

  // A module can fill in its number later
  PIPELINE_HOOKS.feesDue = async () => ({ count: 3, amounts: { BDT: 150_000 } });
  try { assert.deepEqual((await overviewPipeline({ today })).tutoring.feesDue, { count: 3, amounts: { BDT: 150_000 } }); }
  finally { delete PIPELINE_HOOKS.feesDue; }
});

test('pipeline helpers: enquiry status, unpaid and received sums by currency', () => {
  assert.equal(isEnquiry({ status: 'new' }), true);
  assert.equal(isEnquiry({ status: 'enrolled' }), false);
  const idx: any[] = [
    { kind: 'invoice', status: 'issued', currency: 'BDT', total: 1000, paid: 0, dueDate: '2019-01-01', receiptList: [] },
    { kind: 'invoice', status: 'partially_paid', currency: 'USD', total: 500, paid: 200, dueDate: '2019-12-01', receiptList: [{ number: 'R1', amount: 200, date: '2019-06-01' }] },
    { kind: 'invoice', status: 'paid', currency: 'BDT', total: 300, paid: 300, dueDate: null, receiptList: [{ number: 'R2', amount: 300, date: '2019-06-01' }] },
    { kind: 'invoice', status: 'draft', currency: 'BDT', total: 99, paid: 0, dueDate: null, receiptList: [{ number: 'X', amount: 99, date: '2019-06-01' }] },
    { kind: 'quotation', status: 'accepted', currency: 'BDT', total: 700, paid: 0, dueDate: null },
  ];
  assert.deepEqual(unpaidInvoices(idx, '2019-06-01'), { count: 2, amounts: { BDT: 1000, USD: 300 }, overdue: 1 });
  assert.deepEqual(receivedBetween(idx, [], '2019-06-01', '2019-06-01'), { count: 2, amounts: { USD: 200, BDT: 300 } });
});

/* ------------------------------------------------------------------ menu */

test('menu: groups in order, switched-off pages and empty groups hidden, old page ids mapped', () => {
  assert.deepEqual(NAV_GROUPS.map(g => g.id), ['dashboard', 'tutoring', 'services', 'portfolio', 'knowledge', 'community', 'store', 'money', 'marketing', 'team', 'settings']);
  const ids = NAV_GROUPS.flatMap(g => g.items.map(i => i.id));
  assert.equal(new Set(ids).size, ids.length, 'each page once');
  const all = visibleGroups({ features: { off: [] } });
  assert.ok(!all.flatMap(g => g.items).some(i => i.id === 'orders'), 'orders (phase 2) not shown');
  assert.deepEqual(all.find(g => g.id === 'store')!.items.map(i => i.id), ['catalog']);
  assert.ok(!all.some(g => g.id === 'knowledge' || g.id === 'community'), 'phase 2 groups stay hidden on a site saved before them');
  const chosen = visibleGroups({ features: { off: [], v: 3 } });
  assert.deepEqual(chosen.find(g => g.id === 'store')!.items.map(i => i.id), ['catalog', 'orders', 'courses']);
  assert.deepEqual(chosen.find(g => g.id === 'knowledge')!.items.map(i => i.id), ['books', 'lectures', 'events', 'questions']);
  const teacher = visibleGroups({ features: { off: ['services', 'team.pay'] } });
  assert.ok(!teacher.some(g => g.id === 'services'), 'a module off hides its whole group');
  assert.ok(!teacher.find(g => g.id === 'team')!.items.some(i => i.id === 'payouts'));
  const noMoney = visibleGroups({ features: { off: ['tutoring.fees', 'services.invoices', 'team.pay'] } });
  assert.ok(!noMoney.some(g => g.id === 'money'), 'no money part on: no Money group');
  assert.equal(resolvePage('appointments', { features: { off: [] } }), 'class-bookings');
  assert.equal(resolvePage('appointments', { features: { off: ['tutoring'] } }), 'service-bookings');
  assert.equal(resolvePage('reviews', { features: { off: [] } }), 'client-reviews');
  assert.equal(resolvePage('invoices', null), 'invoices');
  for (const [old, to] of Object.entries(OLD_PAGE_ALIAS)) assert.ok(to.every(x => ids.includes(x)), `${old} maps to menu pages`);
  assert.equal(pageOn({ features: { off: [] } }, 'calendar'), true);
});
