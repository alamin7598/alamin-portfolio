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

/* ---------- print languages, advance payments, optional add-ons ---------- */
import { dueNowAmount, computeTotals as totalsOf, printOf, upfrontAmount } from '../shared/billing.js';
import { convertQuotation, setQuotationStatus } from '../api/_lib/billing.js';

test('new documents print in English; documents from before keep their language', async () => {
  const client = await saveClient({ name: 'Language Client', alt: 'bn' }); // clients used to default to Bangla
  const fresh = await saveDoc({ kind: 'invoice', clientId: client.id, currency: 'BDT', lines: [line(10_00)] });
  assert.equal(fresh.print, 'en');
  assert.equal(fresh.alt, '');
  // A document saved before print languages existed (alt: bn, no print) stays Bangla when edited.
  await createDoc(`billing/docs/${'ab'.repeat(8)}.json`, { ...fresh, id: 'ab'.repeat(8), print: undefined, alt: 'bn' });
  const old = await saveDoc({ ...fresh, id: 'ab'.repeat(8), print: undefined, alt: 'bn', notes: 'edited' });
  assert.equal(printOf(old), 'bn');
  // Picking a bilingual print keeps the Bangla line texts and adds Bangla terms under the English ones.
  const bi = await saveDoc({ ...fresh, print: 'en-bn', termsAlt: 'শর্ত', lines: [{ ...line(10_00), titleAlt: 'ওয়েবসাইট' }] });
  assert.equal(bi.alt, 'bn');
  assert.equal(bi.termsAlt, 'শর্ত');
  assert.equal(bi.lines[0].titleAlt, 'ওয়েবসাইট');
  // The Billing settings default applies to new documents.
  await saveConfig({ defaultPrint: 'en-ar' });
  const ar = await saveDoc({ kind: 'quotation', clientId: client.id, currency: 'BDT', lines: [line(10_00)] });
  assert.equal(ar.print, 'en-ar');
  await saveConfig({ defaultPrint: 'en' });
});

test('advance items: what is due before work starts and what is due now', () => {
  const doc: any = {
    currency: 'BDT', fx: { rates: {}, cardFeePct: 0 }, discount: { type: 'amount', value: 0 }, tax: { rate: 0, label: 'VAT' }, payments: [],
    lines: [
      { id: 'a', title: 'Website', qty: 1, price: 50_000_00 },
      { id: 'b', title: 'Hosting', qty: 1, price: 6_000_00, upfront: true },
      { id: 'c', title: 'Domain', qty: 1, price: 1_500_00, upfront: true },
      { id: 'd', title: 'Extra page', qty: 1, price: 5_000_00, optional: true, upfront: true }, // not chosen: not counted
    ],
  };
  let t = totalsOf(doc);
  assert.equal(upfrontAmount(doc, t), 7_500_00);
  assert.equal(dueNowAmount(doc, t), 7_500_00);
  doc.payments = [{ id: 'p', number: 'R-1', amount: 5_000_00, method: 'Cash', paidAt: '2026-11-29T00:00:00Z' }];
  t = totalsOf(doc);
  assert.equal(dueNowAmount(doc, t), 2_500_00); // the rest of the advance
  doc.payments.push({ id: 'q', number: 'R-2', amount: 2_500_00, method: 'Cash', paidAt: '2026-11-30T00:00:00Z' });
  t = totalsOf(doc);
  assert.equal(dueNowAmount(doc, t), t.balance); // advance paid: the rest is due (no payment plan)
  // With a 50 % discount the advance takes its share, so the parts still add up to the total.
  doc.discount = { type: 'percent', value: 50 };
  doc.payments = [];
  t = totalsOf(doc);
  assert.equal(upfrontAmount(doc, t), 3_750_00);
});

test('an accepted bilingual quotation becomes an invoice with both languages of terms', async () => {
  const client = await saveClient({ name: 'Bilingual Client' });
  const q = await issueDoc((await saveDoc({ kind: 'quotation', clientId: client.id, currency: 'BDT', print: 'en-bn', lines: [{ ...line(10_00), upfront: true }] })).id);
  await setQuotationStatus(q.id, 'accepted'); // accepted by the owner after a call
  const inv = await convertQuotation(q.id);
  assert.equal(inv.kind, 'invoice');
  assert.equal(inv.print, 'en-bn');
  assert.equal(inv.lines[0].upfront, true);
});

/* ---------- Settings → Payments: one list of payment methods ---------- */
import { sanitizeAppointments } from '../api/admin.js';
import { bookingMethod, defaultAppointmentSettings } from '../shared/appointments.js';

test('payment methods keep where they show when saved, and invoices print the accounts', async () => {
  const methods = [
    { id: 'bkash', label: 'bKash', account: '01700000000', instructions: { en: '', bn: '' } },
    { id: 'bank', label: 'Bank', account: 'AC 123', instructions: { en: '', bn: '' }, forBookings: false },
    { id: 'nagad', label: 'Nagad', account: '01800000000', instructions: { en: '', bn: '' }, onInvoices: false },
    { id: 'empty', label: 'Rocket', account: '', instructions: { en: '', bn: '' } },
  ];
  const saved = sanitizeAppointments({ ...defaultAppointmentSettings, payment: { ...defaultAppointmentSettings.payment, methods } });
  assert.equal(saved.payment.methods[1].forBookings, false);
  assert.equal(saved.payment.methods[2].onInvoices, false);
  assert.deepEqual(saved.payment.methods.filter(bookingMethod).map(m => m.id), ['bkash', 'nagad']);
  await createDoc('config/site.json', { version: 1, settings: { phone: '+880 1711-111111', email: 'me@example.com' }, appointments: saved });
  const cfg = await loadConfig();
  assert.deepEqual(cfg.accounts?.map(a => a.label), ['bKash', 'Bank']); // Nagad is not for invoices, Rocket has no account
  assert.equal(cfg.company.phone, '+880 1711-111111'); // contact details come from Profile & business
});

/* ---------- Modules and What's new ---------- */
import { readFileSync } from 'node:fs';
import { CHANGELOG, CURRENT_VERSION } from '../shared/changelog.js';
import { MODULES, cleanModulesOff, moduleOfPage, moduleOn } from '../shared/modules.js';
import { sitemap } from '../api/_lib/seo.js';

test('the changelog is newest first, in all three languages, and matches package.json', () => {
  const v = (s: string) => s.split('.').map(Number);
  for (let i = 1; i < CHANGELOG.length; i++) {
    const [a, b] = [v(CHANGELOG[i - 1].version), v(CHANGELOG[i].version)];
    assert.ok(a[0] > b[0] || (a[0] === b[0] && (a[1] > b[1] || (a[1] === b[1] && a[2] > b[2]))), `${CHANGELOG[i - 1].version} must be newer than ${CHANGELOG[i].version}`);
  }
  for (const c of CHANGELOG) {
    assert.ok(c.title.en && c.title.bn && c.title.ar, `title of ${c.version}`);
    assert.equal(c.points.en.length, c.points.bn.length, `points of ${c.version}`);
    assert.equal(c.points.en.length, c.points.ar.length, `Arabic points of ${c.version}`);
  }
  assert.equal(JSON.parse(readFileSync('package.json', 'utf8')).version, CURRENT_VERSION);
});

test('modules: switched off by id, unknown ids dropped, pages and sitemap follow', () => {
  assert.equal(moduleOn({}, 'blog'), true);
  assert.equal(moduleOn({ modulesOff: ['blog'] }, 'blog'), false);
  assert.deepEqual(cleanModulesOff(['blog', 'blog', 'nope', 3, 'media']), ['blog', 'media']);
  assert.equal(moduleOfPage('invoices'), 'billing');
  assert.equal(moduleOfPage('settings'), undefined); // core pages are never a module
  assert.ok(MODULES.every(m => m.name.bn && m.what.bn));
  const posts = [{ slug: 'hello', title: { en: 'Hello' }, updatedAt: '2026-11-01T00:00:00Z' }] as any;
  const all = sitemap('https://x.example', posts, '2026-11-29T00:00:00Z');
  assert.match(all, /x\.example\/blog</); assert.match(all, /x\.example\/teaching</);
  const some = sitemap('https://x.example', [], '2026-11-29T00:00:00Z', ['blog', 'teaching']);
  assert.doesNotMatch(some, /x\.example\/blog</); assert.doesNotMatch(some, /x\.example\/teaching</);
  assert.match(some, /x\.example\/services</);
});

test('saving billing settings does not freeze the Branding logo or the profile contact details', async () => {
  await createDoc('config/site.json', { version: 1, settings: { phone: '+880 1722-222222', email: 'site@example.com' }, content: { branding: { mark: 'logo', logo: 'https://cdn.example/logo.png' } } }).catch(async () => {
    const { putDoc } = await import('../api/_lib/store.js');
    await putDoc('config/site.json', { version: 1, settings: { phone: '+880 1722-222222', email: 'site@example.com' }, content: { branding: { mark: 'logo', logo: 'https://cdn.example/logo.png' } } });
  });
  const cfg = await loadConfig();
  assert.equal(cfg.brandLogo, 'https://cdn.example/logo.png');
  assert.equal(cfg.company.logo || '', ''); // no billing logo of its own
  assert.equal(cfg.company.phone, '+880 1722-222222');
  await saveConfig({ ...cfg, footer: 'Thanks' }); // what the settings screen sends back
  const stored = (await getDoc<any>('billing/config.json'))!.data;
  assert.equal(stored.company.logo || '', '');
  assert.notEqual(stored.company.phone, '+880 1722-222222');
});

test('llms.txt leaves out the pages and feed of switched-off modules', async () => {
  const { llmsTxt, loadAgentData } = await import('../api/_lib/agent.js');
  const d = await loadAgentData();
  const posts = [{ slug: 'hello', title: { en: 'Hello' }, excerpt: { en: 'Hi' } }] as any;
  const all = llmsTxt('https://x.example', { ...d, settings: { ...d.settings, modulesOff: [] } }, posts);
  assert.match(all, /\/teaching\.md/); assert.match(all, /rss\.xml/); assert.match(all, /\/blog\/hello\.md/);
  const off = llmsTxt('https://x.example', { ...d, settings: { ...d.settings, modulesOff: ['blog', 'teaching', 'media'] } }, posts);
  assert.doesNotMatch(off, /\/media\.md/); assert.doesNotMatch(off, /\/teaching\.md/); assert.doesNotMatch(off, /rss\.xml/); assert.doesNotMatch(off, /\/blog\/hello\.md/);
  assert.match(off, /\/services\.md/);
});
