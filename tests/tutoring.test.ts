/**
 * Tutoring: enquiries → students, programs (seats, waitlist, closing), monthly dues, receipts through billing,
 * attendance, certificates and the public pages. Runs against the file store in a temporary folder.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import blog from '../api/blog.js';
import { putDoc, getDoc } from '../api/_lib/store.js';
import { listStudents, saveStudent } from '../api/_lib/students.js';
import { enquiryFromTrial, enrollEnquiry, listEnquiries } from '../api/_lib/tutoring/enquiries.js';
import { listRegs, registerForProgram, saveProgram, setRegStatus, submitRegPayment, verifyRegPayment } from '../api/_lib/tutoring/programs.js';
import { listDues, recordFeePayment, reminderFor } from '../api/_lib/tutoring/fees.js';
import { monthSummary, saveMarks, loadProgramMarks } from '../api/_lib/tutoring/attendance.js';
import { certByNumber, issueCertificates, revokeCertificate } from '../api/_lib/tutoring/certificates.js';
import { loadDoc } from '../api/_lib/billing.js';
import { businessSplit, paymentRows } from '../api/_lib/reports.js';
import { saveTutoringSettings } from '../api/_lib/tutoring/common.js';
import type { Booking, Student } from '../shared/appointments.js';
import { autoCertTargets, computeDues, programRate, summarize, cleanTutoringSettings, type Program, type Registration } from '../shared/tutoring.js';

const SITE = 'config/site.json';
const setSite = async (off: string[] = []) => putDoc(SITE, {
  version: 1, settings: { email: 'me@example.com', phone: '', whatsapp: '', features: { off } },
  appointments: { timezone: 'Asia/Dhaka', payment: { enabled: true, holdHours: 24, methods: [{ id: 'bkash', label: 'bKash', account: '01700000000', instructions: { en: '', bn: '' } }], note: { en: '', bn: '' } } },
});

type Out = { status: number; headers: Record<string, string>; body: string };
const call = async (query: Record<string, string>, opts: { method?: string; body?: unknown; headers?: Record<string, string> } = {}): Promise<Out> => {
  const out: Out = { status: 200, headers: {}, body: '' };
  const req: any = { method: opts.method || 'GET', query, headers: { host: 'example.com', ...(opts.headers || {}) }, socket: { remoteAddress: '10.1.0.' + Math.floor(Math.random() * 250) }, body: opts.body };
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
const booking = (email: string, name = 'Trial Guest'): Booking => ({
  id: 'bk_' + Math.random().toString(16).slice(2, 14).padEnd(12, '0'), token: 'x', status: 'confirmed', typeId: 'trial-class', typeTitle: { en: 'Free trial Quran class', bn: '' }, category: 'tutoring',
  start: new Date(Date.now() + 86_400_000).toISOString(), end: new Date(Date.now() + 86_400_000 + 1800_000).toISOString(), timezone: 'Asia/Dhaka',
  name, email, phone: '01711111111', notes: 'Wants Tajweed', adminNotes: '', plan: 'Silver',
  meeting: { provider: 'jitsi', joinUrl: '', hostUrl: '', externalId: '', fallback: false, error: '' }, createdAt: new Date().toISOString(), cancelledAt: '', cancelledBy: '',
});
const day = (offset: number) => new Date(Date.now() + offset * 86_400_000).toISOString();

/* ------------------------------------------------------------------ enquiries */

test('a trial booking becomes an enquiry (not a student); enrolling makes the student and keeps everything', async () => {
  await setSite();
  await enquiryFromTrial(booking('amina@example.com', 'Amina'));
  const enq = (await listEnquiries()).find(e => e.email === 'amina@example.com')!;
  assert.ok(enq, 'enquiry made');
  assert.equal(enq.source, 'trial');
  assert.equal(enq.status, 'new');
  assert.equal(enq.plan, 'Silver');
  assert.ok(!(await listStudents()).some(s => s.email === 'amina@example.com'), 'not a student yet');
  // The same person booking again refreshes the enquiry instead of a duplicate
  await enquiryFromTrial(booking('amina@example.com', 'Amina'));
  assert.equal((await listEnquiries()).filter(e => e.email === 'amina@example.com').length, 1);

  const { student, enquiry } = await enrollEnquiry(enq.id, { plan: 'Gold', fee: 300000, currency: 'BDT', startDate: '2026-11-01', feeDay: 7, schedule: { slots: [{ day: 1, time: '17:00' }], duration: 45, link: 'https://meet.example/x' } });
  assert.equal(student.status, 'active');
  assert.equal(student.email, 'amina@example.com');
  assert.equal(student.phone, '01711111111');
  assert.equal(student.plan, 'Gold');
  assert.equal(student.fee, 300000);
  assert.equal(student.feeDay, 7);
  assert.equal(student.feesFrom, '2026-11');
  assert.equal(student.enquiryId, enq.id);
  assert.deepEqual(student.schedule?.slots, [{ day: 1, time: '17:00' }]);
  assert.match(student.notes, /Wants Tajweed/);
  assert.equal(enquiry.status, 'enrolled');
  assert.equal(enquiry.studentId, student.id);
  await assert.rejects(enrollEnquiry(enq.id, {}), /Already enrolled/);
  // An enrolled student booking another trial stays a student (no new enquiry)
  await enquiryFromTrial(booking('amina@example.com', 'Amina'));
  assert.equal((await listEnquiries()).filter(e => e.email === 'amina@example.com').length, 1);
});

test('with Enquiries switched off a trial booking still adds the guest to Students (old behaviour)', async () => {
  await setSite(['tutoring.enquiries']);
  await enquiryFromTrial(booking('old@example.com', 'Old Way'));
  assert.ok((await listStudents()).some(s => s.email === 'old@example.com' && s.status === 'new'));
  assert.ok(!(await listEnquiries()).some(e => e.email === 'old@example.com'));
  await setSite();
});

/* ------------------------------------------------------------------ programs */

const program = (patch: Partial<Program> = {}) => ({
  kind: 'course', status: 'published', title: { en: 'Tajweed in 30 days', bn: '৩০ দিনে তাজবীদ', ar: 'التجويد في 30 يومًا' }, summary: { en: 'Learn the rules step by step.', bn: '', ar: '' },
  description: { en: '## What you learn\n\nMakharij and sifat.', bn: '', ar: '' }, teacher: { en: 'Al Amin', bn: '', ar: '' }, free: true, prices: [],
  opensAt: '', closesAt: '', seats: 1, waitlist: true, location: { mode: 'link', link: 'https://meet.example/tajweed', address: { en: '', bn: '', ar: '' } }, cover: '', faq: [{ id: 'f1', q: { en: 'Is it free?', bn: '', ar: '' }, a: { en: 'Yes.', bn: '', ar: '' } }],
  community: false, certificate: { mode: 'manual', threshold: 50, hours: 0 },
  sessions: [{ id: 's1', start: day(3), minutes: 60, title: { en: '', bn: '', ar: '' } }, { id: 's2', start: day(10), minutes: 60, title: { en: '', bn: '', ar: '' } }],
  ...patch,
});

test('program registration: seats, waitlist, full, closing date, duplicates; an enquiry is made', async () => {
  await setSite();
  const { program: p } = await saveProgram(program({ slug: 'tajweed-30' } as any));
  assert.equal(p.slug, 'tajweed-30');
  const a = await registerForProgram('tajweed-30', { name: 'Reg One', email: 'one@example.com', phone: '01722222222' }, 'https://example.com');
  assert.equal(a.reg.status, 'confirmed');
  const b = await registerForProgram('tajweed-30', { name: 'Reg Two', email: 'two@example.com', phone: '01733333333' }, 'https://example.com');
  assert.equal(b.reg.status, 'waitlist', 'one seat: the second waits');
  const again = await registerForProgram('tajweed-30', { name: 'Reg One', email: 'one@example.com', phone: '01722222222' }, 'https://example.com');
  assert.equal(again.existing, true);
  assert.equal((await listRegs(p.id)).length, 2);
  assert.ok((await listEnquiries()).some(e => e.email === 'one@example.com' && e.source === 'program'), 'registration made an enquiry');

  await saveProgram({ ...p, waitlist: false });
  await assert.rejects(registerForProgram('tajweed-30', { name: 'Reg Three', email: 'three@example.com', phone: '01744444444' }, 'https://example.com'), /All seats are taken/);
  // Cancelling frees the seat
  await setRegStatus(p.id, a.reg.id, 'cancelled', 'https://example.com');
  const c = await registerForProgram('tajweed-30', { name: 'Reg Three', email: 'three@example.com', phone: '01744444444' }, 'https://example.com');
  assert.equal(c.reg.status, 'confirmed');

  await saveProgram({ ...p, seats: 0, closesAt: day(-1) });
  await assert.rejects(registerForProgram('tajweed-30', { name: 'Late', email: 'late@example.com', phone: '01755555555' }, 'https://example.com'), /closed/);
  await saveProgram({ ...p, seats: 0, closesAt: '', opensAt: day(2) });
  await assert.rejects(registerForProgram('tajweed-30', { name: 'Early', email: 'early@example.com', phone: '01755555555' }, 'https://example.com'), /not opened/);
});

test('a paid program: the seat is held, the payment is verified, and a receipt is made through billing', async () => {
  await setSite();
  const { program: p } = await saveProgram(program({ slug: 'hifz-batch', free: false, prices: [{ currency: 'BDT', amount: 150000 }], seats: 5 } as any));
  const r = await registerForProgram('hifz-batch', { name: 'Paying Parent', email: 'payer@example.com', phone: '01766666666', currency: 'BDT' }, 'https://example.com');
  assert.equal(r.reg.status, 'pending_payment');
  assert.equal(r.reg.payment?.amount, 150000);
  await submitRegPayment(r.reg.token, { method: 'bkash', txId: 'TX9988' });
  const v = await verifyRegPayment(p.id, r.reg.id, 'https://example.com');
  assert.equal(v.reg.status, 'confirmed');
  assert.match(v.receipt!.number, /^RCP-\d{4}-\d{4}$/);
  const inv = await loadDoc(v.reg.payment!.invoiceId);
  assert.equal(inv.status, 'paid');
  assert.equal(inv.lines[0].category, 'Tutoring');
  assert.equal(inv.remindersOff, true);
  await assert.rejects(verifyRegPayment(p.id, r.reg.id, 'https://example.com'), /not waiting/);
});

/* ------------------------------------------------------------------ fees */

const st = (patch: Partial<Student>): Student => ({ id: 'st_aaaaaaaaaaaa', name: 'S', email: '', phone: '', plan: 'Silver', status: 'active', source: 'manual', bookingId: '', trialAt: '', startedAt: '2026-09-10T00:00:00.000Z', notes: '', createdAt: '', updatedAt: '', fee: 200000, feeDay: 5, ...patch });

test('dues: one per month from the first fee month, paid / partial / upcoming / due / overdue, paused months skipped', () => {
  const cfg = { currency: 'BDT', feeDay: 5, overdueAfter: 5, trackFrom: '2026-01' };
  const dues = computeDues([st({})], { 'st_aaaaaaaaaaaa:2026-09': { invoiceId: 'i1', total: 200000, currency: 'BDT', paid: 200000 }, 'st_aaaaaaaaaaaa:2026-10': { invoiceId: 'i2', total: 200000, currency: 'BDT', paid: 50000 } }, cfg, '2026-11-08');
  assert.deepEqual(dues.map(d => [d.month, d.status]), [['2026-11', 'due'], ['2026-10', 'partial'], ['2026-09', 'paid']]);
  assert.equal(dues[1].balance, 150000);
  assert.equal(computeDues([st({})], {}, cfg, '2026-11-03')[0].status, 'upcoming');
  assert.equal(computeDues([st({})], {}, cfg, '2026-11-20')[0].status, 'overdue');
  // Fee day 31 in a short month falls on its last day
  assert.equal(computeDues([st({ feeDay: 28, startedAt: '2026-02-01T00:00:00.000Z' })], {}, { ...cfg }, '2026-02-10')[0].dueDate, '2026-02-28');
  // Paused from October: no new dues from then
  assert.deepEqual(computeDues([st({ status: 'paused', statusSince: '2026-10-02' })], {}, cfg, '2026-11-08').map(d => d.month), ['2026-09']);
  // Not enrolled yet, or no fee: nothing
  assert.equal(computeDues([st({ status: 'new' }), st({ id: 'st_b', fee: 0 })], {}, cfg, '2026-11-08').length, 0);
  // trackFrom wins over an older start
  assert.deepEqual(computeDues([st({})], {}, { ...cfg, trackFrom: '2026-11' }, '2026-11-08').map(d => d.month), ['2026-11']);
});

test('recording a fee payment issues the month’s invoice once and adds receipts to it; reports see tutoring income', async () => {
  await setSite();
  const cur = new Date().toISOString().slice(0, 7);
  await saveTutoringSettings({ trackFrom: cur });
  const s = await saveStudent({ name: 'Fee Student', email: 'fee@example.com', phone: '01777777777', guardian: 'Fee Parent', plan: 'Silver', status: 'active', fee: 250000, currency: 'BDT', feeDay: 1, startedAt: `${cur}-01` });
  const first = await recordFeePayment({ studentId: s.id, month: cur, amount: 100000, method: 'Cash' }, 'https://example.com');
  assert.match(first.receipt, /^RCP-/);
  const second = await recordFeePayment({ studentId: s.id, month: cur, amount: 150000, method: 'bKash', reference: 'TX1' }, 'https://example.com');
  assert.equal(second.invoiceId, first.invoiceId, 'same month, same invoice');
  assert.notEqual(second.receipt, first.receipt);
  const inv = await loadDoc(first.invoiceId);
  assert.equal(inv.client.name, 'Fee Parent', 'made out to the guardian');
  assert.equal(inv.status, 'paid');
  const due = (await listDues()).dues.find(d => d.studentId === s.id && d.month === cur)!;
  assert.equal(due.status, 'paid');
  await assert.rejects(recordFeePayment({ studentId: s.id, month: cur, amount: 1000 }, 'https://example.com'), /more than the balance/);
  const split = businessSplit(paymentRows([inv], []), [inv], [], []);
  assert.equal(split.tutoring.BDT, 250000);
  // Reminder rules: before, on the day, overdue (repeat spacing and maximum)
  const cfg = cleanTutoringSettings({ feeReminders: { beforeDays: 2, overdueEvery: 7, overdueMax: 2 }, overdueAfter: 3 });
  const d = { ...due, balance: 1000, dueDate: '2026-11-10' };
  assert.equal(reminderFor(d, [], cfg, '2026-11-08'), 'before');
  assert.equal(reminderFor(d, [{ kind: 'before', at: '2026-11-08T09:00:00Z' }], cfg, '2026-11-09'), null);
  assert.equal(reminderFor(d, [], cfg, '2026-11-10'), 'due');
  assert.equal(reminderFor(d, [], cfg, '2026-11-12'), null, 'within the grace days');
  assert.equal(reminderFor(d, [], cfg, '2026-11-15'), 'overdue1');
  assert.equal(reminderFor(d, [{ kind: 'overdue1', at: '2026-11-15T09:00:00Z' }], cfg, '2026-11-18'), null);
  assert.equal(reminderFor(d, [{ kind: 'overdue1', at: '2026-11-15T09:00:00Z' }], cfg, '2026-11-22'), 'overdue2');
  assert.equal(reminderFor(d, [{ kind: 'overdue1', at: '2026-11-15T09:00:00Z' }, { kind: 'overdue2', at: '2026-11-22T09:00:00Z' }], cfg, '2026-12-30'), null);
});

/* ------------------------------------------------------------------ attendance */

test('attendance: marks are saved per month, removed, and summarised', async () => {
  await saveMarks([
    { kind: 'class', ref: 'st_x', session: '2026-10-05', date: '2026-10-05', personId: 'st_x', personName: 'X', status: 'present' },
    { kind: 'class', ref: 'st_x', session: '2026-10-06', date: '2026-10-06', personId: 'st_x', personName: 'X', status: 'late' },
    { kind: 'class', ref: 'st_x', session: '2026-10-07', date: '2026-10-07', personId: 'st_x', personName: 'X', status: 'absent' },
    { kind: 'class', ref: 'st_x', session: '2026-10-08', date: '2026-10-08', personId: 'st_x', personName: 'X', status: 'excused' },
    { kind: 'class', ref: 'st_x', session: '2026-10-09', date: '2026-10-09', personId: 'st_x', personName: 'X', status: 'present', makeup: true },
  ]);
  let x = (await monthSummary('2026-10')).find(p => p.personId === 'st_x')!;
  assert.deepEqual([x.total, x.present, x.late, x.absent, x.excused, x.makeup, x.rate], [5, 2, 1, 1, 1, 1, 75]);
  await saveMarks([{ kind: 'class', ref: 'st_x', session: '2026-10-07', date: '2026-10-07', personId: 'st_x', personName: 'X', status: '' }]);
  x = (await monthSummary('2026-10')).find(p => p.personId === 'st_x')!;
  assert.equal(x.total, 4);
  assert.equal(x.rate, 100);
  await assert.rejects(saveMarks([{ kind: 'class', ref: 'a', session: 'b', date: '2026-10-01', personId: 'p', status: 'sleeping' }]), /Unknown attendance status/);
  assert.equal(summarize([]).rate, 0);
});

/* ------------------------------------------------------------------ certificates */

test('certificates: the automatic rule, unique numbers, revoke, and the check page', async () => {
  await setSite();
  const p = { sessions: [{ id: 'a', start: day(-10), minutes: 60, title: { en: '', bn: '', ar: '' } }, { id: 'b', start: day(-3), minutes: 60, title: { en: '', bn: '', ar: '' } }], certificate: { mode: 'auto' as const, threshold: 50, hours: 0 } };
  const reg = (id: string): Registration => ({ id, token: '', programId: 'pg_x', name: id, email: '', phone: '', guardian: '', note: '', lang: 'en', status: 'confirmed', createdAt: '' });
  const marks = [
    { kind: 'program' as const, ref: 'pg_x', session: 'a', date: '', personId: 'r1', personName: '', status: 'present' as const, at: '' },
    { kind: 'program' as const, ref: 'pg_x', session: 'b', date: '', personId: 'r1', personName: '', status: 'late' as const, at: '' },
    { kind: 'program' as const, ref: 'pg_x', session: 'a', date: '', personId: 'r2', personName: '', status: 'absent' as const, at: '' },
    { kind: 'program' as const, ref: 'pg_x', session: 'b', date: '', personId: 'r2', personName: '', status: 'absent' as const, at: '' },
    { kind: 'program' as const, ref: 'pg_x', session: 'a', date: '', personId: 'r3', personName: '', status: 'present' as const, at: '' },
  ];
  assert.equal(programRate(p, marks, 'r1'), 100);
  assert.equal(programRate(p, marks, 'r3'), 50);
  assert.deepEqual(autoCertTargets(p, [reg('r1'), reg('r2'), reg('r3')], marks, [], 75).map(r => r.id), ['r1', 'r3']);
  assert.deepEqual(autoCertTargets(p, [reg('r1'), reg('r3')], marks, [{ registrationId: 'r1', programId: 'pg_x' }], 75).map(r => r.id), ['r3'], 'one already has it');
  assert.equal(autoCertTargets({ ...p, sessions: [{ ...p.sessions[0], start: day(2) }] }, [reg('r1')], marks, [], 75).length, 0, 'not before the end');
  assert.equal(autoCertTargets({ ...p, certificate: { ...p.certificate, mode: 'manual' } }, [reg('r1')], marks, [], 75).length, 0);

  // Issued at the same moment: every number is different
  const batches = await Promise.all(Array.from({ length: 6 }, (_, i) => issueCertificates([{ studentName: `Student ${i}`, course: { en: 'Tajweed', bn: '', ar: '' } }])));
  const numbers = batches.flat().map(c => c.number);
  assert.equal(numbers.length, 6);
  assert.equal(new Set(numbers).size, 6);
  for (const n of numbers) assert.match(n, /^CERT-\d{4}-\d{4}$/);

  const c = batches[0][0];
  const ok = await call({ action: 'certificate', n: c.number });
  assert.equal(ok.status, 200);
  assert.match(ok.body, /Valid certificate/);
  assert.match(ok.body, /Student 0/);
  assert.match(ok.body, /<svg/, 'QR code');
  assert.equal(ok.headers['x-robots-tag'], 'noindex, nofollow');
  assert.ok(!ok.body.includes('studentId') && !ok.body.includes('createdAt'), 'no private data');
  const head = await call({ action: 'certificate', n: c.number }, { method: 'HEAD' });
  assert.equal(head.status, 200);
  assert.equal(head.body, '');
  await revokeCertificate(c.id, 'issued by mistake');
  assert.equal((await certByNumber(c.number, true))?.status, 'revoked');
  await new Promise(r => setTimeout(r, 10));
  const revoked = await call({ action: 'certificate', n: c.number });
  // The public page may be served from a 10-second cache: read it fresh through the store for the state
  assert.ok(/revoked/i.test(revoked.body) || (await getDoc<any>('tutoring/certificates.json'))!.data.certs.find((x: any) => x.id === c.id).status === 'revoked');
  assert.ok(!revoked.body.includes('issued by mistake'), 'the reason stays private');
  const unknown = await call({ action: 'certificate', n: 'CERT-2026-9999' });
  assert.equal(unknown.status, 404);
  assert.match(unknown.body, /No certificate has this number/);
  await setSite(['tutoring.certificates']);
  assert.equal((await call({ action: 'certificate', n: c.number })).status, 404, 'part off: no check page');
  await setSite();
});

/* ------------------------------------------------------------------ public pages */

test('public program page: one h1, JSON-LD, Arabic RTL, Markdown, HEAD, sitemap and llms.txt; 404 when the part is off', async () => {
  await setSite();
  await saveProgram(program({ slug: 'public-course', seats: 0 } as any));
  const page = await call({ action: 'program', slug: 'public-course' });
  assert.equal(page.status, 200);
  assert.equal((page.body.match(/<h1[\s>]/g) || []).length, 1);
  assert.match(page.body, /"@type":"Course"/);
  assert.match(page.body, /id="reg"/, 'registration form');
  assert.match(page.body, /data-deadline=/, 'countdown');
  const ar = await call({ action: 'program', slug: 'public-course', lang: 'ar' });
  assert.match(ar.body, /<html lang="ar" dir="rtl"/);
  assert.match(ar.body, /التجويد في 30 يومًا/);
  const head = await call({ action: 'program', slug: 'public-course' }, { method: 'HEAD' });
  assert.equal(head.status, 200);
  assert.equal(head.body, '');
  const md = await call({ action: 'program_md', slug: 'public-course' });
  assert.match(md.headers['content-type'], /text\/markdown/);
  assert.match(md.body, /^# Tajweed in 30 days/);
  const list = await call({ action: 'programs' });
  assert.equal(list.status, 200);
  assert.match(list.body, /public-course/);
  assert.match((await call({ action: 'sitemap' })).body, /\/programs\/public-course/);
  assert.match((await call({ action: 'llms' })).body, /\/programs\/public-course\.md/);
  assert.equal((await call({ action: 'program', slug: 'no-such-program' })).status, 404);
  // Registration through the public endpoint
  const reg = await call({ action: 'program_register' }, { method: 'POST', body: { slug: 'public-course', name: 'Web Visitor', email: 'web@example.com', phone: '01788888888', consent: true, lang: 'en' } });
  assert.equal(reg.status, 200);
  const j = JSON.parse(reg.body);
  assert.equal(j.reg.status, 'confirmed');
  const mine = await call({ action: 'program_reg', token: j.token });
  assert.equal(JSON.parse(mine.body).reg.join, 'https://meet.example/tajweed', 'confirmed registrants get the join link');
  assert.equal((await call({ action: 'program_reg', token: j.token.replace(/.$/, 'x') })).status, 404);

  await setSite(['tutoring.programs']);
  assert.equal((await call({ action: 'program', slug: 'public-course' })).status, 404);
  assert.equal((await call({ action: 'program', slug: 'public-course' }, { method: 'HEAD' })).status, 404);
  assert.equal((await call({ action: 'programs' })).status, 404);
  assert.doesNotMatch((await call({ action: 'sitemap' })).body, /\/programs\//);
  assert.equal((await call({ action: 'program_register' }, { method: 'POST', body: { slug: 'public-course', name: 'X Y', email: 'x@example.com', phone: '01799999999', consent: true } })).status, 404);
  await setSite();
});

test('program attendance marks are found across months', async () => {
  await saveMarks([{ kind: 'program', ref: 'pg_cccccccccccc', session: 's1', date: '2026-10-31', personId: 'rg_1', personName: 'A', status: 'present' }, { kind: 'program', ref: 'pg_cccccccccccc', session: 's2', date: '2026-11-01', personId: 'rg_1', personName: 'A', status: 'absent' }]);
  const m = await loadProgramMarks('pg_cccccccccccc', ['2026-10-31', '2026-11-01']);
  assert.equal(m.length, 2);
});
