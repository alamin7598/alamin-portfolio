/**
 * Review findings on feat/master-platform, each with the case that showed it:
 *  1. a pause that ended must keep its months free of fees (pause history on the student);
 *  2. a fee whose invoice was refunded and voided can be paid again (a new invoice for the month);
 *  3. a paid program's waitlisted registrant can be given a freed seat (held as awaiting payment);
 *  4. maintenance mode covers /programs, /programs/<slug>, their Markdown, /certificates/<n> and /team;
 *  5. a booking of a category switched off in the Modules Store is refused on the server;
 *  6. duplicating a quotation keeps the promo's and packages' line links;
 *  7. a promo code on a program registration takes a use at once and gives it back when the hold ends.
 * Runs against the file store in a temporary folder (scripts/run-tests.mjs).
 */
import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import blog from '../api/blog.js';
import team from '../api/team.js';
import { getDoc, putDoc } from '../api/_lib/store.js';
import { saveStudent } from '../api/_lib/students.js';
import { listDues, recordFeePayment } from '../api/_lib/tutoring/fees.js';
import { saveTutoringSettings } from '../api/_lib/tutoring/common.js';
import { listRegs, registerForProgram, saveProgram, setRegStatus, submitRegPayment, verifyRegPayment } from '../api/_lib/tutoring/programs.js';
import { addPayment, duplicateDoc, loadDoc, saveClient, saveDoc, voidDoc } from '../api/_lib/billing.js';
import { createBooking, loadSettings } from '../api/_lib/booking.js';
import { slotsForDate } from '../api/_lib/schedule.js';
import { listPromos, promoLineFor, savePromo } from '../api/_lib/promo.js';
import { repricePromoLines } from '../shared/promo.js';
import { computeDues, seatsTaken, type Program } from '../shared/tutoring.js';

// /team renders inside the app's HTML (api/_lib/seo.ts loadShell): a minimal shell, read from STATIC_DIR as on the Node server
const shellDir = mkdtempSync(path.join(tmpdir(), 'portfolio-shell-'));
writeFileSync(path.join(shellDir, 'index.html'), '<!doctype html><html lang="en"><head><meta charset="utf-8" /><title>Shell</title></head><body><div id="root"></div></body></html>');
process.env.STATIC_DIR = shellDir;
after(() => rmSync(shellDir, { recursive: true, force: true }));

const SITE = 'config/site.json';
const setSite = async (patch: Record<string, unknown> = {}, off: string[] = []) => putDoc(SITE, {
  version: 1, projects: [],
  settings: { email: 'me@example.com', phone: '', whatsapp: '', features: { off }, ...patch },
  appointments: { timezone: 'Asia/Dhaka', payment: { enabled: true, holdHours: 24, methods: [{ id: 'bkash', label: 'bKash', account: '01700000000', instructions: { en: '', bn: '' } }], note: { en: '', bn: '' } } },
});
const rejects = async (p: Promise<unknown>, code: string) => {
  await assert.rejects(p, (e: any) => { assert.equal(e?.code, code, `expected ${code}, got ${e?.code}: ${e?.message}`); return true; });
};

type Out = { status: number; headers: Record<string, string>; body: string };
const call = async (handler: (req: any, res: any) => Promise<unknown>, query: Record<string, string>, opts: { method?: string; headers?: Record<string, string> } = {}): Promise<Out> => {
  const out: Out = { status: 200, headers: {}, body: '' };
  const req: any = { method: opts.method || 'GET', query, headers: { host: 'example.com', ...(opts.headers || {}) }, socket: { remoteAddress: '10.7.0.' + Math.floor(Math.random() * 250) } };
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

const day = (offset: number) => new Date(Date.now() + offset * 86_400_000).toISOString();
const program = (patch: Partial<Program> & { slug: string }) => ({
  kind: 'course', status: 'published', title: { en: 'Review course', bn: '', ar: '' }, summary: { en: '', bn: '', ar: '' }, description: { en: '', bn: '', ar: '' },
  teacher: { en: '', bn: '', ar: '' }, free: false, prices: [{ currency: 'BDT', amount: 100000 }], opensAt: '', closesAt: '', seats: 1, waitlist: true,
  location: { mode: 'link', link: 'https://meet.example/review', address: { en: '', bn: '', ar: '' } }, cover: '', faq: [], community: false,
  certificate: { mode: 'off', threshold: 0, hours: 0 }, sessions: [{ id: 's1', start: day(5), minutes: 60, title: { en: '', bn: '', ar: '' } }],
  ...patch,
});
const person = (n: string) => ({ name: `Person ${n}`, email: `${n}@review.example`, phone: '01710000000', currency: 'BDT' });

/* ------------------------------------------------------------------ 1 */

test('1. a pause that ended keeps its months free of fees; the student\'s pause history is kept', async () => {
  await setSite();
  const cfg = { currency: 'BDT', feeDay: 5, overdueAfter: 5, trackFrom: '2026-01' };
  const s = await saveStudent({ name: 'Paused Pupil', email: 'pause@review.example', phone: '01712121212', plan: 'Silver', status: 'active', fee: 200000, currency: 'BDT', feeDay: 5, startedAt: '2026-09-01' }, '2026-09-01');
  const paused = await saveStudent({ ...s, status: 'paused' }, '2026-10-02');
  assert.deepEqual(computeDues([paused], {}, cfg, '2026-10-20').map(d => d.month), ['2026-09'], 'paused from October');
  const back = await saveStudent({ ...paused, status: 'active' }, '2026-11-03');
  assert.deepEqual(computeDues([back], {}, cfg, '2026-11-08').map(d => d.month), ['2026-11', '2026-09'], 'October stays free after coming back');
  assert.deepEqual(back.pauses, [{ from: '2026-10', to: '2026-11' }]);
  // Paused again, then left: the months from the pause stay free (statusSince moves to the leaving day)
  const again = await saveStudent({ ...back, status: 'paused' }, '2026-12-01');
  const left = await saveStudent({ ...again, status: 'left' }, '2027-02-10');
  assert.deepEqual(computeDues([left], {}, cfg, '2027-02-20').map(d => d.month), ['2026-11', '2026-09']);
  // An older student without any history: worked out as before (from statusSince)
  const { pauses: _p, ...old } = back;
  assert.deepEqual(computeDues([{ ...old, status: 'paused', statusSince: '2026-10-02' }], {}, cfg, '2026-11-08').map(d => d.month), ['2026-09']);
  // …and coming back keeps the pause it had (made from its statusSince)
  await putDoc('students/index.json', { students: [{ ...old, status: 'paused', statusSince: '2026-10-02' }] });
  const oldBack = await saveStudent({ ...old, status: 'active' }, '2026-11-03');
  assert.deepEqual(oldBack.pauses, [{ from: '2026-10', to: '2026-11' }]);
});

/* ------------------------------------------------------------------ 2 */

test('2. a month whose invoice was refunded and voided is unpaid again, and the next payment issues a new invoice', async () => {
  await setSite();
  const cur = new Date().toISOString().slice(0, 7);
  await saveTutoringSettings({ trackFrom: cur });
  const s = await saveStudent({ name: 'Refund Pupil', email: 'refund@review.example', phone: '01713131313', plan: 'Silver', status: 'active', fee: 150000, currency: 'BDT', feeDay: 1, startedAt: `${cur}-01` });
  const first = await recordFeePayment({ studentId: s.id, month: cur, amount: 150000, method: 'Cash' }, 'https://example.com');
  await addPayment(first.invoiceId, { amount: -150000, method: 'Cash', note: 'refund' });
  await voidDoc(first.invoiceId, 'paid by mistake');
  const due = (await listDues()).dues.find(d => d.studentId === s.id && d.month === cur)!;
  assert.equal(due.status === 'paid', false, 'the month is due again');
  assert.equal(due.invoiceId, undefined);
  const second = await recordFeePayment({ studentId: s.id, month: cur, amount: 150000, method: 'bKash', reference: 'TX-NEW' }, 'https://example.com');
  assert.notEqual(second.invoiceId, first.invoiceId, 'a new invoice for the month');
  assert.equal((await loadDoc(second.invoiceId)).status, 'paid');
  assert.equal((await loadDoc(first.invoiceId)).status, 'void', 'the voided one stays as it was');
  const after = (await listDues()).dues.find(d => d.studentId === s.id && d.month === cur)!;
  assert.equal(after.status, 'paid');
  assert.equal(after.invoiceId, second.invoiceId);
  // Later payments of the month go on the new invoice (nothing left to pay here)
  await rejects(recordFeePayment({ studentId: s.id, month: cur, amount: 1000 }, 'https://example.com'), 'too_much');
});

/* ------------------------------------------------------------------ 3 */

test('3. a paid program: "Give a seat" moves a waitlisted registrant to awaiting payment, never past the seats', async () => {
  await setSite();
  const { program: p } = await saveProgram(program({ slug: 'review-paid-waitlist' }));
  const a = await registerForProgram(p.slug, person('wa'), 'https://example.com');
  assert.equal(a.reg.status, 'pending_payment');
  const b = await registerForProgram(p.slug, person('wb'), 'https://example.com');
  const c = await registerForProgram(p.slug, person('wc'), 'https://example.com');
  assert.equal(b.reg.status, 'waitlist');
  assert.equal(c.reg.status, 'waitlist');
  await rejects(setRegStatus(p.id, b.reg.id, 'confirmed', 'https://example.com'), 'full');
  await setRegStatus(p.id, a.reg.id, 'cancelled', 'https://example.com');
  // One seat free and two people given it at once: one gets it, the other is told it is full
  const both = await Promise.allSettled([setRegStatus(p.id, b.reg.id, 'confirmed', 'https://example.com'), setRegStatus(p.id, c.reg.id, 'confirmed', 'https://example.com')]);
  const won = both.filter(x => x.status === 'fulfilled') as PromiseFulfilledResult<any>[];
  assert.equal(won.length, 1, JSON.stringify(both.map(x => x.status === 'rejected' ? (x.reason as any).code : 'ok')));
  assert.equal((both.find(x => x.status === 'rejected') as PromiseRejectedResult).reason.code, 'full');
  const promoted = won[0].value;
  assert.equal(promoted.status, 'pending_payment');
  assert.ok(Date.parse(promoted.payment.expiresAt) > Date.now(), 'the seat is held for a while');
  assert.equal(seatsTaken(await listRegs(p.id)), 1);
  // The registrant pays through their own link and the owner verifies it
  await submitRegPayment(promoted.token, { method: 'bkash', txId: 'TXSEAT1' });
  const v = await verifyRegPayment(p.id, promoted.id, 'https://example.com');
  assert.equal(v.reg.status, 'confirmed');
});

/* ------------------------------------------------------------------ 4 */

test('4. maintenance mode: programs, their Markdown, the certificate check and /team answer "Back soon"', async () => {
  await setSite({ maintenance: { on: true, message: { en: 'Back after the update.', bn: '', ar: '' } } });
  for (const q of [{ action: 'programs' }, { action: 'program', slug: 'review-paid-waitlist' }, { action: 'certificate', n: 'CERT-2026-0001' }]) {
    const r = await call(blog, q);
    assert.equal(r.status, 503, JSON.stringify(q));
    assert.match(r.body, /Back after the update\./);
    assert.equal(r.headers['retry-after'], '3600');
  }
  for (const q of [{ action: 'programs_md' }, { action: 'program_md', slug: 'review-paid-waitlist' }]) {
    const r = await call(blog, q);
    assert.equal(r.status, 503, JSON.stringify(q));
    assert.match(r.headers['content-type'], /markdown/);
  }
  const page = await call(team, { action: 'page' });
  assert.equal(page.status, 503);
  assert.match(page.body, /Back soon/);
  const md = await call(team, { action: 'md' });
  assert.equal(md.status, 503);
  assert.match(md.headers['content-type'], /markdown/);
  assert.equal((await call(team, { action: 'page' }, { method: 'HEAD' })).body, '');
  await setSite();
  assert.equal((await call(blog, { action: 'programs' })).status, 200, 'off again: the pages are back');
  assert.equal((await call(team, { action: 'page' })).status, 200);
});

/* ------------------------------------------------------------------ 5 */

test('5. a booking of a category switched off in the Modules Store is refused, the other category still books', async () => {
  const s = await loadSettings();
  const slotsOf = (typeId: string) => {
    const type = s.types.find(t => t.id === typeId)!;
    for (let i = 1; i < 21; i++) {
      const date = new Date(Date.now() + i * 86_400_000).toISOString().slice(0, 10);
      const slots = slotsForDate(s, type, date, Date.now(), []);
      if (slots.length > 3) return slots;
    }
    return [];
  };
  const tutoring = s.types.find(t => t.id === 'quran-consultation')!;
  const service = s.types.find(t => t.id === 'career-roadmap')!;
  assert.ok(tutoring && service, 'the default session types');
  const guest = { name: 'Category Guest', email: 'category@review.example', phone: '01714141414', timezone: 'Asia/Dhaka' };
  await setSite({}, ['tutoring.class-bookings']);
  await rejects(createBooking({ ...guest, typeId: tutoring.id, start: new Date(slotsOf(tutoring.id)[2]).toISOString() }, 'https://example.com'), 'closed');
  const ok = await createBooking({ ...guest, typeId: service.id, start: new Date(slotsOf(service.id)[3]).toISOString() }, 'https://example.com');
  assert.equal(ok.category, 'service');
  await setSite({}, ['services.service-bookings']);
  await rejects(createBooking({ ...guest, typeId: service.id, start: new Date(slotsOf(service.id)[1]).toISOString() }, 'https://example.com'), 'closed');
  await setSite();
});

/* ------------------------------------------------------------------ 6 */

test('6. duplicating a quotation keeps the promo line and the packages pointing at the copied lines', async () => {
  await savePromo(null, { code: 'DUP-10', kind: 'percent', percent: 10, scope: 'all' });
  const client = await saveClient({ name: 'Duplicate Client', email: 'dup@review.example', currency: 'BDT' });
  const lines = [{ id: 'la', title: 'Website', qty: 1, price: 1000_00 }, { id: 'lb', title: 'Hosting', qty: 1, price: 500_00 }];
  const { line } = await promoLineFor({ code: 'DUP-10', doc: { currency: 'BDT', lines } });
  const q = await saveDoc({ kind: 'quotation', clientId: client.id, currency: 'BDT', lines: [...lines, line], packages: [{ id: 'basic', name: 'Basic', lineIds: ['la'] }, { id: 'full', name: 'Full', lineIds: ['la', 'lb'] }] });
  const promoOf = (d: { lines: any[] }) => d.lines.find(l => l.promo)!;
  assert.deepEqual(promoOf(q).promoCalc.lineIds.sort(), ['la', 'lb']);
  const dup = await duplicateDoc(q.id);
  const idOf = (title: string) => dup.lines.find(l => l.title === title)!.id;
  assert.notEqual(idOf('Website'), 'la', 'new line ids');
  assert.deepEqual([...promoOf(dup).promoCalc.lineIds].sort(), [idOf('Website'), idOf('Hosting')].sort());
  assert.deepEqual(dup.packages?.map(p => p.lineIds), [[idOf('Website')], [idOf('Website'), idOf('Hosting')]]);
  // Accepting the copy with the full package reprices the promo on the lines it really has
  const repriced = repricePromoLines({ ...dup, chosenPackage: 'full' });
  assert.equal(promoOf({ lines: repriced }).price, -150_00);
});

/* ------------------------------------------------------------------ 7 */

test('7. a promo code on a program registration takes its use at once, gives it back when the hold ends, and is counted once', async () => {
  await setSite();
  await savePromo(null, { code: 'PROG-HALF', kind: 'percent', percent: 50, scope: 'all', maxUses: 1 });
  await savePromo(null, { code: 'PROG-FREE', kind: 'percent', percent: 100, scope: 'all', maxUses: 5 });
  const used = async (code: string) => (await listPromos()).find(p => p.code === code)!.used;
  const { program: p } = await saveProgram(program({ slug: 'review-promo', seats: 10 }));
  const a = await registerForProgram(p.slug, { ...person('pa'), promo: 'prog-half' }, 'https://example.com');
  assert.equal(a.reg.status, 'pending_payment');
  assert.equal(a.reg.payment?.amount, 50000);
  assert.equal(await used('PROG-HALF'), 1, 'the use is taken with the registration');
  await rejects(registerForProgram(p.slug, { ...person('pb'), promo: 'PROG-HALF' }, 'https://example.com'), 'bad_promo');
  // Cancelled before paying: the use comes back
  await setRegStatus(p.id, a.reg.id, 'cancelled', 'https://example.com');
  assert.equal(await used('PROG-HALF'), 0);
  // The next one takes it, pays, and the receipt does not count the code a second time
  const c = await registerForProgram(p.slug, { ...person('pc'), promo: 'PROG-HALF' }, 'https://example.com');
  assert.equal(await used('PROG-HALF'), 1);
  await submitRegPayment(c.reg.token, { method: 'bkash', txId: 'TXPROMO1' });
  const v = await verifyRegPayment(p.id, c.reg.id, 'https://example.com');
  assert.ok(v.receipt, 'receipt made');
  assert.equal(await used('PROG-HALF'), 1, 'counted once');
  // 100% off: confirmed at once, and the use is counted
  const free = await registerForProgram(p.slug, { ...person('pd'), promo: 'PROG-FREE' }, 'https://example.com');
  assert.equal(free.reg.status, 'confirmed');
  assert.equal(await used('PROG-FREE'), 1);
  // A hold that ran out without a payment gives its use back (on the next registration for the program)
  const e = await registerForProgram(p.slug, { ...person('pe'), promo: 'PROG-FREE', currency: 'BDT' }, 'https://example.com');
  assert.equal(await used('PROG-FREE'), 2);
  const doc = (await getDoc<any>(`tutoring/registrations/${p.id}.json`))!.data;
  await putDoc(`tutoring/registrations/${p.id}.json`, { regs: doc.regs.map((r: any) => (r.id === e.reg.id ? { ...r, status: 'pending_payment', payment: { ...r.payment, amount: 1, expiresAt: day(-1) } } : r)) });
  await registerForProgram(p.slug, person('pf'), 'https://example.com');
  assert.equal(await used('PROG-FREE'), 1, 'the expired hold gave its use back');
});

/* ------------------------------------------------------------------ 8, 9 (/team) */

test('8. HEAD /team and /team.md answer with the headers only', async () => {
  await setSite();
  for (const action of ['page', 'md']) {
    const get = await call(team, { action });
    const head = await call(team, { action }, { method: 'HEAD' });
    assert.equal(get.status, 200, action);
    assert.ok(get.body.length > 0);
    assert.equal(head.status, 200, action);
    assert.equal(head.headers['content-type'], get.headers['content-type']);
    assert.equal(head.body, '', `${action}: no body for HEAD`);
  }
});

test('9. the Markdown link on /team follows ?lang=, and /team.md?lang= answers in that language', async () => {
  await setSite();
  assert.match((await call(team, { action: 'page' })).body, /<link rel="alternate" type="text\/markdown" href="https:\/\/example\.com\/team\.md" \/>|<link rel="alternate" type="text\/markdown" href="http:\/\/example\.com\/team\.md" \/>/);
  const bn = await call(team, { action: 'page', lang: 'bn' });
  assert.match(bn.body, /<link rel="alternate" type="text\/markdown" href="https?:\/\/example\.com\/team\.md\?lang=bn" \/>/);
  const ar = await call(team, { action: 'page', lang: 'ar' });
  assert.match(ar.body, /href="https?:\/\/example\.com\/team\.md\?lang=ar"/);
  const md = await call(team, { action: 'md', lang: 'bn' });
  assert.match(md.body, /^# আমার টিম/);
  assert.match(md.body, /team\?lang=bn/);
});
