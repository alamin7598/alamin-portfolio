/**
 * Dashboard shell: the notification bell, the search box and the account page (run with `npm test`).
 * Runs against the file store in a temporary folder.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { putDoc } from '../api/_lib/store.js';
import { addPayment, issueDoc, saveClient, saveDoc } from '../api/_lib/billing.js';
import { savePending } from '../api/_lib/reviews.js';
import { collectEvents, markAllRead, notificationFeed, splitUnread, type NoteItem } from '../api/_lib/notifications.js';
import { searchEverything, searchTerms } from '../api/_lib/search.js';
import { accountInfo, maskIp, saveDisplayName } from '../api/_lib/account.js';
import { setPassword, clearFails } from '../api/_lib/auth.js';
import type { Booking } from '../shared/appointments.js';

const booking = (id: string, over: Partial<Booking> = {}): Booking => ({
  id, token: `${id}.x`, status: 'confirmed', typeId: 'call', typeTitle: { en: 'Discovery call', bn: 'কল' },
  start: new Date(Date.now() + 86_400_000).toISOString(), end: new Date(Date.now() + 90_000_000).toISOString(), timezone: 'Asia/Dhaka',
  name: 'Rahim Uddin', email: 'rahim@example.com', phone: '+8801700000000', notes: '', adminNotes: '',
  meeting: { provider: 'jitsi', joinUrl: '', hostUrl: '', externalId: '', fallback: false, error: '' },
  createdAt: new Date().toISOString(), cancelledAt: '', cancelledBy: '', ...over,
});

test('the bell lists new bookings, reviews, payments and overdue invoices, and "mark all read" clears the count', async () => {
  await putDoc('bookings/bk_shelltest01.json', booking('bk_shelltest01'));
  await savePending({ name: 'Karim', role: 'client', roleText: '', service: '', rating: 5, text: 'Great work, thank you very much.', photo: null } as any);
  const client = await saveClient({ name: 'Overdue Client', email: 'o@example.com' });
  const inv = await issueDoc((await saveDoc({ kind: 'invoice', clientId: client.id, currency: 'BDT', dueDate: new Date(Date.now() - 3 * 86_400_000).toISOString().slice(0, 10), lines: [{ title: 'Site', qty: 1, price: 500_00 }] })).id);
  const paid = await issueDoc((await saveDoc({ kind: 'invoice', clientId: client.id, currency: 'BDT', lines: [{ title: 'Hosting', qty: 1, price: 100_00 }] })).id);
  await addPayment(paid.id, { amount: 40_00, method: 'Cash' });

  const feed = await notificationFeed({ fresh: true });
  const kinds = new Set(feed.items.map(i => i.kind));
  for (const k of ['booking', 'review', 'payment']) assert.ok(kinds.has(k as any), `expected a ${k} event`);
  // Other test files share the store and may leave overdue invoices of their own: look for ours. Its due date is recent,
  // so older overdue invoices from other files (shown at the start of the 30-day window) cannot push it past the bell's limit.
  // The bell keeps the newest 30 items; other test files add many events of today (orders, donations, enrolments …),
  // which can push an invoice that fell due 3 days ago past that limit. Seen from two days ago, those are not there yet.
  const earlier = await collectEvents(Date.now() - 2 * 86_400_000, true);
  assert.ok(earlier.some(i => i.kind === 'overdue' && i.docId === inv.id), 'the overdue invoice is listed');
  assert.equal(feed.unread, feed.items.length, 'everything is new before the bell was opened');

  await markAllRead();
  const after = await notificationFeed({ fresh: true });
  assert.equal(after.unread, 0);

  // Something that happens afterwards is new again
  await putDoc('bookings/bk_shelltest02.json', booking('bk_shelltest02', { name: 'Late Booker', createdAt: new Date(Date.now() + 1000).toISOString() }));
  const later = await notificationFeed({ fresh: true });
  assert.equal(later.unread, 1);
  assert.equal(later.items.find(i => i.unread)?.name, 'Late Booker');
});

test('a payment dated today stays new until it is marked read, even after an earlier "mark all read"', () => {
  const today = new Date().toISOString().slice(0, 10);
  const item: NoteItem = { key: 'p:x:R-1', kind: 'payment', name: 'A', ref: 'R-1', page: 'invoices', at: `${today}T00:00:00.000Z` };
  const seenAt = new Date().toISOString();
  assert.equal(splitUnread([item], { seenAt, keys: [] })[0].unread, true);
  assert.equal(splitUnread([item], { seenAt, keys: ['p:x:R-1'] })[0].unread, false);
  assert.equal(splitUnread([{ ...item, at: '2020-01-01T00:00:00.000Z' }], { seenAt, keys: [] })[0].unread, false);
});

test('search finds clients, invoice numbers and bookings, and needs two characters', async () => {
  assert.equal(searchTerms('a'), null);
  assert.deepEqual(searchTerms('  Rahim   UDDIN '), ['rahim', 'uddin']);
  const client = await saveClient({ name: 'Searchable Person', company: 'Zebra Traders', email: 'zebra@example.com' });
  const inv = await issueDoc((await saveDoc({ kind: 'invoice', clientId: client.id, currency: 'BDT', lines: [{ title: 'Logo', qty: 1, price: 10_00 }] })).id);
  const byName = await searchEverything('zebra');
  assert.ok(byName.find(g => g.kind === 'clients')?.hits.some(h => h.title === 'Zebra Traders'));
  const byNumber = await searchEverything(inv.number);
  assert.equal(byNumber.find(g => g.kind === 'invoices')?.hits[0].docId, inv.id);
  const byBooking = await searchEverything('rahim@example');
  assert.ok(byBooking.find(g => g.kind === 'bookings')?.hits.length);
  await assert.rejects(searchEverything('x'), (e: any) => e.code === 'short_query');
});

test('account: display name, password date and recent sign-ins (addresses partly hidden)', async () => {
  await setPassword('a-long-password-1', 1);
  await clearFails('203.0.113.7');
  const info = await accountInfo('203.0.113.7');
  assert.ok(info.passwordSetAt);
  assert.equal(info.signIns[0].ip, '203.0.113.×');
  assert.equal(info.signIns[0].current, true);
  assert.equal(await saveDisplayName('  Al   Amin <b> '), 'Al Amin b');
  assert.equal((await accountInfo()).displayName, 'Al Amin b');
  await assert.rejects(saveDisplayName('   '), (e: any) => e.code === 'bad_name');
  assert.equal(maskIp('2001:db8:1:2::5'), '2001:db8:1:…');
});
