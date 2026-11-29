/**
 * Checks for the billing, booking and sign-in rules (run with `npm test`).
 * Runs against the file store in a temporary folder, so no database and no network are needed.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createDoc, getDoc } from '../api/_lib/store.js';
import {
  acceptQuotation, addPayment, deleteDraft, duplicateDoc, issueDoc, listIndex, loadConfig, removePayment, saveClient,
  saveConfig, saveDoc, verifyDocument, voidDoc,
} from '../api/_lib/billing.js';
import { cancelBooking, foldIcs, icsFor } from '../api/_lib/booking.js';
import { assertNotLocked, clearFails } from '../api/_lib/auth.js';
import { origin } from '../api/_lib/http.js';
import type { Booking } from '../shared/appointments.js';

const rejects = async (p: Promise<unknown>, code: string) => {
  await assert.rejects(p, (e: any) => { assert.equal(e?.code, code, `expected ${code}, got ${e?.code}: ${e?.message}`); return true; });
};

const line = (price: number) => ({ title: 'Website', qty: 1, price });
const newInvoice = async (price = 100_00) => {
  const client = await saveClient({ name: 'Test Client', email: 'client@example.com' });
  return { client, doc: await saveDoc({ kind: 'invoice', clientId: client.id, currency: 'BDT', lines: [line(price)] }) };
};

test('an issued invoice keeps its amounts, client and issue date', async () => {
  const { doc } = await newInvoice();
  const issued = await issueDoc(doc.id);
  const other = await saveClient({ name: 'Someone Else' });
  const after = await saveDoc({ ...issued, clientId: other.id, issueDate: '2020-01-01', lines: [line(999_00)], notes: 'Thanks!' });
  assert.equal(after.lines[0].price, 100_00);
  assert.equal(after.clientId, issued.clientId);
  assert.equal(after.issueDate, issued.issueDate);
  assert.equal(after.notes, 'Thanks!'); // notes stay editable
});

test('a sent quotation can be revised, an accepted one cannot', async () => {
  const client = await saveClient({ name: 'Quote Client' });
  const q = await issueDoc((await saveDoc({ kind: 'quotation', clientId: client.id, currency: 'BDT', lines: [line(50_000_00)] })).id);
  const revised = await saveDoc({ ...q, lines: [line(45_000_00)] });
  assert.equal(revised.lines[0].price, 45_000_00);
  const { doc: accepted, cfg } = await acceptQuotation({ k: `${q.id}.${q.token}`, name: 'Client Person' }, 'https://example.com');
  assert.equal(accepted.status, 'accepted');
  assert.equal((cfg as any).catalog, undefined, 'the client must not receive the price catalog');
  assert.equal((cfg as any).reminders, undefined);
  const edited = await saveDoc({ ...accepted, id: q.id, lines: [line(70_000_00)] });
  assert.equal(edited.lines[0].price, 45_000_00);
  // A copy starts fresh: nobody has accepted it.
  const copy = await duplicateDoc(q.id);
  assert.equal(copy.acceptance, undefined);
  assert.equal(copy.status, 'draft');
});

test('removing a payment cannot leave an unbacked refund or touch a void invoice', async () => {
  const { doc } = await newInvoice(100_00);
  await issueDoc(doc.id);
  const { doc: paid, paymentId } = await addPayment(doc.id, { amount: 100_00, method: 'Cash' });
  assert.equal(paid.status, 'paid');
  await addPayment(doc.id, { amount: -100_00, method: 'Cash' });
  await rejects(removePayment(doc.id, paymentId), 'refund_left');
  const v = await voidDoc(doc.id, 'Cancelled order');
  assert.equal(v.status, 'void');
  await rejects(removePayment(doc.id, v.payments[1].id), 'closed');
});

test('a draft being deleted cannot be issued', async () => {
  const { doc } = await newInvoice();
  await deleteDraft(doc.id);
  await assert.rejects(issueDoc(doc.id));
  assert.equal(await getDoc(`billing/docs/${doc.id}.json`), null);
});

test('"Is this genuine?" finds receipts from the index alone', async () => {
  const { doc } = await newInvoice(250_00);
  await issueDoc(doc.id);
  const { doc: paid } = await addPayment(doc.id, { amount: 250_00, method: 'bKash' });
  const entry = (await listIndex()).find(s => s.id === doc.id)!;
  assert.equal(entry.receiptList?.[0].number, paid.payments[0].number);
  const found = await verifyDocument(paid.payments[0].number, '250');
  assert.equal(found?.kind, 'receipt');
  assert.equal(await verifyDocument(paid.payments[0].number, '249'), null);
});

test('a currency keeps its decimals once it exists', async () => {
  const cfg = await loadConfig();
  const bdt = cfg.currencies.find(c => c.code === 'BDT')!;
  const saved = await saveConfig({ currencies: cfg.currencies.map(c => (c.code === 'BDT' ? { ...c, decimals: 0 } : c)) });
  assert.equal(saved.currencies.find(c => c.code === 'BDT')!.decimals, bdt.decimals);
});

const booking = (startMs: number): Booking => ({
  id: 'bk_' + Math.random().toString(16).slice(2, 14).padEnd(12, '0'), token: '', status: 'confirmed', typeId: 't', typeTitle: { en: 'Call; review, plan', bn: '' } as any,
  start: new Date(startMs).toISOString(), end: new Date(startMs + 30 * 60_000).toISOString(), timezone: 'Asia/Dhaka',
  name: 'Guest', email: 'guest@example.com', phone: '', notes: '', adminNotes: '',
  meeting: { provider: 'link', joinUrl: 'https://meet.example.com/abc', hostUrl: '', externalId: '', fallback: false, error: '' } as any,
  createdAt: new Date().toISOString(), cancelledAt: '', cancelledBy: '',
} as Booking);

test('a guest cannot cancel a session that already started; the owner can', async () => {
  const b = booking(Date.now() - 3600_000);
  await createDoc(`bookings/${b.id}.json`, b);
  await rejects(cancelBooking(b, 'attendee'), 'started');
  const done = await cancelBooking(b, 'admin');
  assert.equal(done.status, 'cancelled');
});

test('calendar files escape text and fold long lines', () => {
  const ics = icsFor(booking(Date.now() + 86400_000));
  assert.match(ics, /SUMMARY:Call\\; review\\, plan with Al Amin/);
  for (const l of ics.split('\r\n')) assert.ok(Buffer.byteLength(l) <= 75, `line too long: ${l}`);
  const folded = foldIcs(['DESCRIPTION:' + 'অ'.repeat(60)])[0].split('\r\n ');
  assert.ok(folded.length > 1 && folded.every(p => Buffer.byteLength(p) <= 75));
  assert.equal(folded.join(''), 'DESCRIPTION:' + 'অ'.repeat(60));
});

test('many failed logins from other addresses do not lock out an address that signed in before', async () => {
  await clearFails('203.0.113.7'); // the owner signed in from here
  for (let i = 0; i < 30; i++) await assertNotLocked(`198.51.100.${i}`);
  await rejects(assertNotLocked('192.0.2.1'), 'locked'); // a new address is held by the overall limit
  await assertNotLocked('203.0.113.7'); // the owner's address is not
});

test('links in emails ignore a forged X-Forwarded-Host', () => {
  const saved = process.env.SITE_URL;
  delete process.env.SITE_URL;
  try {
    const req = { headers: { host: 'portfolio.example.com', 'x-forwarded-host': 'evil.example', 'x-forwarded-proto': 'https' } } as any;
    assert.equal(origin(req), 'https://portfolio.example.com');
  } finally { if (saved !== undefined) process.env.SITE_URL = saved; }
});
