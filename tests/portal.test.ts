/**
 * Student portal and online courses: course editing and public pages (only preview lessons play), free and paid
 * enrolment (manual payment and the gateway, both once only), the portal session (links, revoke, expiry), lesson
 * progress and the certificate, fee payments from the portal, and that a student never sees another student's data.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import blog from '../api/blog.js';
import { getDoc, putDoc } from '../api/_lib/store.js';
import { BACKUP_PREFIXES } from '../api/_lib/backup.js';
import { listStudents, saveStudent } from '../api/_lib/students.js';
import { loadDoc } from '../api/_lib/billing.js';
import { listCertificates } from '../api/_lib/tutoring/certificates.js';
import { listDues } from '../api/_lib/tutoring/fees.js';
import { gatewayHandler } from '../api/_lib/gateway.js';
import { createLink, readPortalSession, revokeAccess, useLink, verifyCode, requestCode, ensureAccess } from '../api/_lib/portal/access.js';
import {
  addLearner, enrolPublic, enrolmentByToken, listEnrolments, myEnrolment, onCoursePaid, publicEnrolment, recordLesson, saveCourse, submitCoursePayment, verifyEnrolPayment,
} from '../api/_lib/portal/courses.js';
import { portalView, rejectClaim, submitFeeClaim, verifyClaim, listClaims } from '../api/_lib/portal/portalData.js';
import { savePortalConfig } from '../api/_lib/portal/common.js';
import { portalAction } from '../api/_lib/portal/admin.js';
import { cleanPortalConfig, progressOf, resumeLesson, videoEmbed, type Course } from '../shared/portal.js';
import { featureOn } from '../shared/features.js';

const SITE = 'config/site.json';
const ORIGIN = 'https://example.com';
const setSite = async (features: unknown = { off: [], v: 3 }) => putDoc(SITE, {
  version: 1, settings: { email: 'me@example.com', phone: '', whatsapp: '', features },
  appointments: { timezone: 'Asia/Dhaka', payment: { enabled: true, holdHours: 24, methods: [{ id: 'bkash', label: 'bKash', account: '01700000000', instructions: { en: 'Send money', bn: '' } }], note: { en: '', bn: '' } } },
});

type Out = { status: number; headers: Record<string, string>; body: string };
const call = async (query: Record<string, string>, opts: { method?: string; body?: unknown; headers?: Record<string, string> } = {}): Promise<Out> => {
  const out: Out = { status: 200, headers: {}, body: '' };
  const req: any = { method: opts.method || 'GET', query, headers: { host: 'example.com', ...(opts.headers || {}) }, socket: { remoteAddress: '10.9.0.' + Math.floor(Math.random() * 250) }, body: opts.body };
  const res: any = {
    statusCode: 200,
    status(c: number) { out.status = c; this.statusCode = c; return this; },
    setHeader(k: string, v: string | string[]) { out.headers[k.toLowerCase()] = Array.isArray(v) ? v.join('\n') : String(v); },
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
const cookieOf = (o: Out) => (o.headers['set-cookie'] || '').split(';')[0];
const reqWith = (cookie: string): any => ({ headers: { cookie, 'x-requested-with': 'portal' }, query: {}, method: 'POST' });
const t3 = (en: string) => ({ en, bn: '', ar: '' });
const lesson = (id: string, title: string, patch: Record<string, unknown> = {}) => ({ id, title: t3(title), video: '', audio: '', notes: t3(''), attachment: { url: '', label: '' }, preview: false, minutes: 10, ...patch });

const course = (patch: Partial<Course> = {}): Partial<Course> => ({
  status: 'published', slug: 'quran-basics', title: { en: 'Quran reading basics', bn: 'কুরআন পড়ার প্রাথমিক', ar: '' }, summary: t3('Read the Quran with the rules.'), description: t3('## What you learn\n\nLetters and vowels.'),
  teacher: t3('Al Amin'), cover: '', level: 'beginner', language: 'bn', free: true, price: 0, currency: 'BDT',
  sections: [
    { id: 'sc1', title: t3('Letters'), lessons: [lesson('ls1', 'Alphabet', { video: 'https://youtu.be/abcdefghijk', preview: true, notes: t3('Practise **daily**.') }), lesson('ls2', 'Secret lesson', { video: 'https://vimeo.com/123456789', notes: t3('PRIVATE-NOTES-XYZ') })] },
    { id: 'sc2', title: t3('Vowels'), lessons: [lesson('ls3', 'Fatha', { audio: 'https://cdn.example.com/fatha.mp3' })] },
  ],
  ...patch,
});

test('pure rules: video links, progress, resume, settings', () => {
  assert.equal(videoEmbed('https://www.youtube.com/watch?v=abcdefghijk&t=10')?.src, 'https://www.youtube-nocookie.com/embed/abcdefghijk?rel=0&modestbranding=1');
  assert.equal(videoEmbed('https://youtu.be/abcdefghijk')?.id, 'abcdefghijk');
  assert.match(videoEmbed('https://vimeo.com/123456789')!.src, /player\.vimeo\.com\/video\/123456789\?dnt=1/);
  assert.equal(videoEmbed('http://youtu.be/abcdefghijk'), null, 'https only');
  assert.equal(videoEmbed('https://evil.example/watch?v=abcdefghijk'), null);
  assert.equal(videoEmbed('javascript:alert(1)'), null);
  const c = course() as Course;
  assert.deepEqual(progressOf(c, { done: ['ls1', 'gone'] }), { done: 1, total: 3, pct: 33 });
  assert.equal(resumeLesson(c, { done: ['ls1'], last: 'ls1' })?.id, 'ls2');
  assert.equal(resumeLesson(c, { done: [], last: 'ls3' })?.id, 'ls3');
  const cfg = cleanPortalConfig({ portal: { linkDays: 9999, show: { fees: false } } });
  assert.equal(cfg.portal.linkDays, 365);
  assert.equal(cfg.portal.show.fees, false);
  assert.equal(cfg.portal.show.classes, true);
  assert.ok(BACKUP_PREFIXES.includes('portal/' as any) && BACKUP_PREFIXES.includes('courses/' as any), 'in the full backup');
});

test('the parts are off on a site saved before phase 3 (no features version)', async () => {
  await setSite({ off: [] });
  const s = (await getDoc<any>(SITE))!.data.settings;
  assert.equal(featureOn(s, 'store.courses'), false);
  assert.equal((await call({ action: 'courses' })).status, 404);
  assert.equal((await call({ action: 'portal' })).status, 404);
  await assert.rejects(call({ action: 'course_enrol' }, { method: 'POST', body: { slug: 'x', consent: true } }).then(o => { if (o.status !== 200) throw new Error(String(o.status)); }), /404/);
  await setSite();
});

test('course editing: validation, publishing needs lessons, slug made unique', async () => {
  await setSite();
  await assert.rejects(saveCourse(course({ slug: 'bad-video', sections: [{ id: 's', title: t3(''), lessons: [lesson('l1', 'x', { video: 'https://example.com/v.mp4' })] }] } as any)), /YouTube or Vimeo/);
  await assert.rejects(saveCourse(course({ slug: 'no-lessons', sections: [] })), /at least one lesson/);
  await assert.rejects(saveCourse(course({ slug: 'no-title', title: t3('') })), /title/);
  const a = await saveCourse(course({ slug: 'dup-slug', status: 'draft' }));
  const b = await saveCourse(course({ slug: 'dup-slug', status: 'draft' }));
  assert.equal(a.slug, 'dup-slug');
  assert.equal(b.slug, 'dup-slug-2');
});

test('public course pages: curriculum, only preview lessons play, Markdown, JSON-LD, HEAD, drafts hidden', async () => {
  await setSite();
  const c = await saveCourse(course());
  const list = await call({ action: 'courses' });
  assert.equal(list.status, 200);
  assert.match(list.body, /Quran reading basics/);
  assert.equal((list.body.match(/<h1/g) || []).length, 1);
  const page = await call({ action: 'course', slug: c.slug });
  assert.equal(page.status, 200);
  assert.match(page.body, /application\/ld\+json/);
  assert.match(page.body, /"@type":"Course"/);
  assert.match(page.body, /youtube-nocookie\.com\/embed\/abcdefghijk/, 'the preview lesson plays');
  assert.match(page.body, /Secret lesson/, 'the curriculum lists every lesson');
  assert.doesNotMatch(page.body, /123456789|PRIVATE-NOTES-XYZ|fatha\.mp3/, 'non-preview media and notes never reach the public page');
  const bn = await call({ action: 'course', slug: c.slug, lang: 'bn' });
  assert.match(bn.body, /lang="bn"/);
  const ar = await call({ action: 'course', slug: c.slug, lang: 'ar' });
  assert.match(ar.body, /dir="rtl"/);
  const md = await call({ action: 'course_md', slug: c.slug });
  assert.match(md.headers['content-type'], /markdown/);
  assert.match(md.body, /Secret lesson/);
  assert.doesNotMatch(md.body, /PRIVATE-NOTES-XYZ/);
  const head = await call({ action: 'course', slug: c.slug }, { method: 'HEAD' });
  assert.equal(head.status, 200);
  assert.equal(head.body, '');
  await saveCourse({ ...c, status: 'draft' });
  assert.equal((await call({ action: 'course', slug: c.slug })).status, 404);
  const sm = await call({ action: 'sitemap' });
  assert.doesNotMatch(sm.body, new RegExp(`/courses/${c.slug}<`), 'a draft is not in the sitemap');
  assert.doesNotMatch(sm.body, /\/portal/, 'the portal is never in the sitemap');
  await saveCourse({ ...c, status: 'published' });
  assert.match((await call({ action: 'sitemap' })).body, new RegExp(`/courses/${c.slug}<`));
  assert.match((await call({ action: 'llms' })).body, new RegExp(`/courses/${c.slug}\\.md`));
});

test('free enrolment: a new student, straight into the portal; the lessons and progress; completing issues the certificate', async () => {
  await setSite();
  await savePortalConfig('courses', { autoCertificate: true, alertOwner: true, paymentNote: t3('') });
  const c = await saveCourse(course({ slug: 'free-course' }));
  const r = await call({ action: 'course_enrol' }, { method: 'POST', body: { slug: c.slug, name: 'New Learner', email: 'new.learner@example.com', phone: '01700000001', consent: true, lang: 'en' } });
  assert.equal(r.status, 200, r.body);
  const j = JSON.parse(r.body);
  assert.equal(j.status, 'active');
  assert.ok(j.token);
  const st = (await listStudents()).find(s => s.email === 'new.learner@example.com')!;
  assert.equal(st.source, 'course');
  const status = JSON.parse((await call({ action: 'course_enrolment', token: j.token })).body).enrolment;
  assert.match(status.portal, /^\/portal\?e=/, 'the person who made the student may open the portal');
  // Entering the portal with the enrolment secret signs the device in
  const enter = await call({ action: 'portal', e: j.token });
  assert.equal(enter.status, 303);
  const cookie = cookieOf(enter);
  assert.match(cookie, /^pf_student=/);
  assert.match(enter.headers['set-cookie'], /HttpOnly/);
  assert.match(enter.headers['set-cookie'], /SameSite=Lax/);
  const home = await call({ action: 'portal' }, { headers: { cookie } });
  assert.equal(home.status, 200);
  assert.match(home.headers['cache-control'], /no-store/);
  assert.match(home.body, /New Learner/);
  assert.match(home.body, /noindex/);
  const lessonPage = await call({ action: 'portal', c: c.id, l: 'ls2' }, { headers: { cookie } });
  assert.match(lessonPage.body, /player\.vimeo\.com\/video\/123456789/, 'enrolled learners get every lesson');
  assert.match(lessonPage.body, /PRIVATE-NOTES-XYZ/);
  // Progress through the route (CSRF header needed)
  const noHeader = await call({ action: 'portal_progress' }, { method: 'POST', headers: { cookie }, body: { courseId: c.id, lessonId: 'ls1', done: true } });
  assert.equal(noHeader.status, 403);
  for (const id of ['ls1', 'ls2']) {
    const p = await call({ action: 'portal_progress' }, { method: 'POST', headers: { cookie, 'x-requested-with': 'portal' }, body: { courseId: c.id, lessonId: id, done: true } });
    assert.equal(p.status, 200, p.body);
  }
  const last = JSON.parse((await call({ action: 'portal_progress' }, { method: 'POST', headers: { cookie, 'x-requested-with': 'portal' }, body: { courseId: c.id, lessonId: 'ls3', done: true } })).body);
  assert.equal(last.progress.pct, 100);
  assert.equal(last.completed, true);
  assert.match(last.certificate, /^CERT-\d{4}-\d{4,}$/, 'auto certificate on completion');
  const certs = (await listCertificates()).filter(x => x.studentId === st.id);
  assert.equal(certs.length, 1);
  // Marking again never makes a second certificate
  await recordLesson(c.id, st.id, 'ls3', false);
  await recordLesson(c.id, st.id, 'ls3', true);
  assert.equal((await listCertificates()).filter(x => x.studentId === st.id).length, 1);
  await savePortalConfig('courses', { autoCertificate: false });
});

test('enrolling with someone else’s email never opens their portal', async () => {
  await setSite();
  const victim = await saveStudent({ name: 'Victim Student', email: 'victim@example.com', phone: '01711110000', status: 'active' });
  await ensureAccess(victim.id);
  const c = await saveCourse(course({ slug: 'match-course' }));
  const r = JSON.parse((await call({ action: 'course_enrol' }, { method: 'POST', body: { slug: c.slug, name: 'Attacker', email: 'victim@example.com', consent: true } })).body);
  assert.equal(r.status, 'active');
  const e = (await listEnrolments(c.id)).find(x => x.studentId === victim.id)!;
  assert.ok(e, 'matched to the existing student');
  assert.equal(e.newStudent, false);
  const status = await publicEnrolment(e, c);
  assert.equal(status.portal, '', 'no portal entry for a matched student');
  const enter = await call({ action: 'portal', e: e.token });
  assert.equal(enter.status, 200);
  assert.equal(enter.headers['set-cookie'], undefined, 'no session from the enrolment secret');
  // Enrolling again with the same email gives no token at all
  const again = JSON.parse((await call({ action: 'course_enrol' }, { method: 'POST', body: { slug: c.slug, name: 'Attacker', email: 'victim@example.com', consent: true } })).body);
  assert.equal(again.existing, true);
  assert.equal(again.token, '');
});

test('paid course with manual payment: payment details with the Bangla QR, "I have paid", verify once, receipt', async () => {
  await setSite();
  await putDoc('billing/config.json', { ...((await getDoc<any>('billing/config.json'))?.data || {}), qrs: [{ id: 'q1', label: 'Bangla QR', image: 'https://cdn.example.com/qr.png', caption: 'Scan with any bank app' }] });
  const c = await saveCourse(course({ slug: 'paid-course', free: false, price: 250000, currency: 'BDT' }));
  const page = await call({ action: 'course', slug: c.slug });
  assert.match(page.body, /01700000000/, 'the payment method is on the page');
  assert.match(page.body, /cdn\.example\.com\/qr\.png/, 'the Bangla QR is on the page');
  const { enrolment } = await enrolPublic(c.slug, { name: 'Paying Learner', email: 'payer.learner@example.com', phone: '01799999999', lang: 'bn' }, ORIGIN, null);
  assert.equal(enrolment.status, 'pending_payment');
  const pub = await publicEnrolment(enrolment, c);
  assert.ok(pub.pay, 'payment details while waiting');
  assert.equal(pub.pay!.qr?.image, 'https://cdn.example.com/qr.png');
  assert.equal(pub.pay!.online, false, 'no gateway: no "Pay online"');
  assert.equal(pub.pay!.methods[0].account, '01700000000');
  await assert.rejects(myEnrolment(c.id, enrolment.studentId), /not found/, 'no lessons before paying');
  await assert.rejects(submitCoursePayment(enrolment.token, { method: 'nope', txId: 'TX1' }, ORIGIN), /how you paid/);
  await submitCoursePayment(enrolment.token, { method: 'qr', txId: 'QR5566' }, ORIGIN);
  const co = await call({ action: 'course_checkout' }, { method: 'POST', body: { token: enrolment.token } });
  assert.equal(co.status, 409, 'online payment is refused while no gateway is set up');
  const v = await verifyEnrolPayment(c.id, enrolment.id, ORIGIN);
  assert.equal(v.enrolment.status, 'active');
  assert.ok(v.receipt?.number);
  const inv = await loadDoc(v.enrolment.payment!.invoiceId);
  assert.equal(inv.payments.length, 1);
  assert.equal(inv.payments[0].amount, 250000);
  const twice = await verifyEnrolPayment(c.id, enrolment.id, ORIGIN);
  assert.equal(twice.already, true);
  assert.equal((await loadDoc(v.enrolment.payment!.invoiceId)).payments.length, 1, 'never two receipts');
  assert.ok(await myEnrolment(c.id, enrolment.studentId));
});

test('gateway payment for a course is idempotent', async () => {
  await setSite();
  assert.ok(gatewayHandler('course'), 'the course handler is registered');
  const c = await saveCourse(course({ slug: 'gw-course', free: false, price: 100000, currency: 'BDT' }));
  const { enrolment } = await enrolPublic(c.slug, { name: 'Online Payer', email: 'online.payer@example.com', lang: 'en' }, ORIGIN, null);
  const ev = { purpose: 'course' as const, refId: `${c.id}.${enrolment.id}`, amount: 1000, currency: 'BDT', provider: 'testpay', txnId: 'T-1', at: new Date().toISOString() };
  await onCoursePaid(ev, ORIGIN);
  await onCoursePaid(ev, ORIGIN);
  const e = (await listEnrolments(c.id)).find(x => x.id === enrolment.id)!;
  assert.equal(e.status, 'active');
  assert.equal(e.payment?.provider, 'testpay');
  assert.equal((await loadDoc(e.payment!.invoiceId!)).payments.length, 1);
  await onCoursePaid({ ...ev, refId: 'cs_000000000000.ce_000000000000' }, ORIGIN); // unknown: ignored
});

test('portal links: sign in, expiry, revoke signs every device out; codes refuse wrong guesses', async () => {
  await setSite();
  const st = await saveStudent({ name: 'Link Student', email: 'link.student@example.com', phone: '01711112222', status: 'active' });
  const made = (await createLink(st.id, ORIGIN, 'owner'))!;
  const token = new URL(made.url).searchParams.get('t')!;
  assert.equal(await useLink(token), st.id);
  assert.equal(await useLink(token.slice(0, -2) + 'xx'), null, 'a changed secret fails');
  assert.equal(await useLink('st_000000000000.pl_00000000.abc'), null);
  const enter = await call({ action: 'portal', t: token });
  assert.equal(enter.status, 303);
  assert.equal(enter.headers.location, '/portal');
  const cookie = cookieOf(enter);
  assert.equal((await readPortalSession(reqWith(cookie)))?.sid, st.id);
  const bad = await call({ action: 'portal', t: 'st_000000000000.pl_00000000.nope' });
  assert.equal(bad.status, 200);
  assert.match(bad.body, /does not work any more/);
  // A course email never lifts a revocation; the owner's new link does
  await revokeAccess(st.id);
  assert.equal(await readPortalSession(reqWith(cookie)), null, 'revoked: the device is signed out');
  assert.equal(await useLink(token), null, 'revoked: the link is dead');
  assert.equal(await createLink(st.id, ORIGIN, 'course'), null);
  assert.ok(await createLink(st.id, ORIGIN, 'owner'));
  // Expired links
  await savePortalConfig('portal', { linkDays: 1 });
  const short = (await createLink(st.id, ORIGIN, 'owner'))!;
  const doc = (await getDoc<any>('portal/access.json'))!.data;
  doc.access[st.id].links = doc.access[st.id].links.map((l: any) => ({ ...l, expiresAt: new Date(Date.now() - 1000).toISOString() }));
  await putDoc('portal/access.json', doc);
  assert.equal(await useLink(new URL(short.url).searchParams.get('t')), null, 'expired');
  await savePortalConfig('portal', { linkDays: 30 });
  // Email codes: never confirms whether the email exists; wrong codes are refused and limited
  assert.equal(await requestCode('nobody@example.com', 'en'), false);
  await requestCode('link.student@example.com', 'en');
  for (let i = 0; i < 5; i++) await assert.rejects(verifyCode('link.student@example.com', '000000'), /wrong or has expired/);
  await assert.rejects(verifyCode('link.student@example.com', '000000'), /wrong or has expired/);
  // Without email set up the code sign-in is not offered at all
  assert.equal((await call({ action: 'portal_code' }, { method: 'POST', body: { email: 'link.student@example.com' } })).status, 404);
});

test('a student sees only their own data; fee payments from the portal; no cross-student access', async () => {
  await setSite();
  const month = new Date().toISOString().slice(0, 7);
  const a = await saveStudent({ name: 'Alpha Student', email: 'alpha@example.com', phone: '01710000001', status: 'active', fee: 200000, currency: 'BDT', feesFrom: month, startedAt: `${month}-01`, schedule: { slots: [0, 1, 2, 3, 4, 5, 6].map(d => ({ day: d, time: '23:59' })), duration: 30, link: 'https://meet.example/alpha' } });
  const b = await saveStudent({ name: 'Beta Student', email: 'beta@example.com', phone: '01710000002', status: 'active', fee: 300000, currency: 'BDT', feesFrom: month, startedAt: `${month}-01` });
  await ensureAccess(a.id); await ensureAccess(b.id);
  const c = await saveCourse(course({ slug: 'beta-only' }));
  await addLearner(c.id, { studentId: b.id }, ORIGIN);
  const ca = cookieOf(await call({ action: 'portal', t: new URL((await createLink(a.id, ORIGIN, 'owner'))!.url).searchParams.get('t')! }));
  const page = await call({ action: 'portal' }, { headers: { cookie: ca } });
  assert.match(page.body, /Alpha Student/);
  assert.match(page.body, /meet\.example\/alpha/, 'own classes with the join link');
  assert.doesNotMatch(page.body, /Beta Student|beta@example\.com|beta-only|Quran reading basics/, 'nothing of the other student');
  // Beta's course and lessons are closed to Alpha
  const sneak = await call({ action: 'portal', c: c.id, l: 'ls2' }, { headers: { cookie: ca } });
  assert.equal(sneak.status, 303, 'redirected away');
  const prog = await call({ action: 'portal_progress' }, { method: 'POST', headers: { cookie: ca, 'x-requested-with': 'portal' }, body: { courseId: c.id, lessonId: 'ls1', done: true } });
  assert.equal(prog.status, 404);
  // Fees: Alpha cannot claim Beta's month
  const bKey = `${b.id}:${month}`;
  const cross = await call({ action: 'portal_fee_paid' }, { method: 'POST', headers: { cookie: ca, 'x-requested-with': 'portal' }, body: { key: bKey, method: 'bkash', txId: 'TX0001' } });
  assert.equal(cross.status, 404);
  const own = await call({ action: 'portal_fee_paid' }, { method: 'POST', headers: { cookie: ca, 'x-requested-with': 'portal' }, body: { key: `${a.id}:${month}`, method: 'bkash', txId: 'TX0002' } });
  assert.equal(own.status, 200, own.body);
  await assert.rejects(submitFeeClaim(a.id, { key: `${a.id}:${month}`, method: 'bkash', txId: 'TX0003' }), /already waiting/);
  const claim = (await listClaims()).find(x => x.studentId === a.id && x.status === 'pending')!;
  const v = await verifyClaim(claim.id, ORIGIN);
  assert.ok(v.receipt.number);
  const due = (await listDues()).dues.find(d => d.key === `${a.id}:${month}`)!;
  assert.equal(due.status, 'paid');
  await assert.rejects(verifyClaim(claim.id, ORIGIN), /already handled/);
  const view = await portalView(a.id, [a.id], ORIGIN);
  const f = view.fees.find(x => x.month === month)!;
  assert.equal(f.receipts.length, 1, 'the receipt is in the portal');
  assert.match(f.receipts[0].link, /^https:\/\/example\.com\/i\//);
  assert.ok(view.fees.every(x => x.studentId === a.id));
  // A rejected claim shows its reason
  const bc = await submitFeeClaim(b.id, { key: bKey, method: 'bkash', txId: 'TX0004' });
  await rejectClaim(bc.id, 'Not in our account');
  const bv = await portalView(b.id, [b.id], ORIGIN);
  assert.equal(bv.fees.find(x => x.month === month)?.claim?.reason, 'Not in our account');
  assert.equal(bv.courses[0]?.slug, 'beta-only');
  // The portal switched off: everything closes
  await setSite({ off: ['tutoring.portal', 'store.courses'], v: 3 });
  assert.equal((await call({ action: 'portal' }, { headers: { cookie: ca } })).status, 404);
  await setSite();
});

test('dashboard actions: settings, access, courses and learners', async () => {
  await setSite();
  const req: any = { headers: { host: 'example.com' }, query: {} };
  const s = await portalAction(req, 'portal_settings_save', 'POST', { part: 'portal', settings: { linkDays: 7, show: { attendance: false } } }, {}) as any;
  assert.equal(s.config.portal.linkDays, 7);
  assert.equal(s.config.portal.show.attendance, false);
  const st = await saveStudent({ name: 'Dash Student', email: 'dash@example.com', phone: '01710000009', status: 'active' });
  const link = await portalAction(req, 'portal_link_create', 'POST', { studentId: st.id }, {}) as any;
  assert.match(link.url, /^https:\/\/example\.com\/portal\?t=/);
  assert.equal(link.access.links.length, 1);
  assert.ok(!JSON.stringify(link.access).includes('hash'), 'never the stored hash');
  const list = await portalAction(req, 'portal_courses', 'GET', {}, {}) as any;
  assert.ok(Array.isArray(list.courses));
  const saved = await portalAction(req, 'portal_course_save', 'POST', { course: course({ slug: 'dash-course' }) }, {}) as any;
  const added = await portalAction(req, 'portal_enrol_add', 'POST', { courseId: saved.course.id, learner: { studentId: st.id } }, {}) as any;
  assert.equal(added.enrolment.status, 'active');
  const detail = await portalAction(req, 'portal_course', 'GET', {}, { id: saved.course.id }) as any;
  assert.equal(detail.enrolments[0].progress.total, 3);
  assert.equal(detail.enrolments[0].token, undefined, 'the enrolment secret stays on the server');
  await assert.rejects(portalAction(req, 'portal_course_delete', 'POST', { id: saved.course.id }, {}), /has learners/);
  await portalAction(req, 'portal_enrol_status', 'POST', { courseId: saved.course.id, id: added.enrolment.id, status: 'revoked' }, {});
  await assert.rejects(myEnrolment(saved.course.id, st.id), /not found/);
  const tok = (await listEnrolments(saved.course.id))[0].token;
  assert.equal((await enrolmentByToken(tok)).enrolment.status, 'revoked');
  await savePortalConfig('portal', { linkDays: 30, show: {} });
});

test('the bell lists new enrolments and payments to check while their parts are on', async () => {
  await setSite();
  const { collectEvents } = await import('../api/_lib/notifications.js');
  await import('../api/_lib/portal/index.js');
  const items = await collectEvents(Date.now(), true);
  assert.ok(items.some(i => i.kind === 'course_enrolment' && i.page === 'courses'));
  // Leave the shared store as the other test files expect it: phase 3 parts off (a site saved before them)
  await setSite({ off: [] });
  assert.ok(!(await collectEvents(Date.now(), true)).some(i => i.kind === 'course_enrolment'));
});
