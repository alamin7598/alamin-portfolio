import { randomBytes } from 'node:crypto';
import { HttpError } from '../http.js';
import { deleteDoc, getDoc, getDocCached, putDoc } from '../store.js';
import { safeEqual } from '../auth.js';
import { loadIntegrations } from '../integrations.js';
import { sendMail } from '../mail.js';
import { queueWhatsApp } from '../whatsapp.js';
import { ownerAlertOn } from '../notify.js';
import { gatewayOn, onGatewayPaid, startCheckout, type PaidEvent } from '../gateway.js';
import { listStudents, saveStudent } from '../students.js';
import { clean, cleanEmail, cleanL3, cleanPhone, mutate, okImage, partOn, siteCtx } from '../tutoring/common.js';
import { clientFor, invoiceWithPayment } from '../tutoring/money.js';
import { issueCertificates } from '../tutoring/certificates.js';
import { currencyOf, money } from '../../../shared/billing.js';
import { T_LANGS, l3, type L3, type TLang } from '../../../shared/tutoring.js';
import {
  COURSE_LANGUAGES, COURSE_LEVELS, COURSE_SLUG, courseSlugFrom, coursePath, isPaidCourse, lessonsOf, okAudio, progressOf, summarizeCourse, videoEmbed,
  type Course, type CourseSummary, type Enrolment, type Lesson,
} from '../../../shared/portal.js';
import type { PortalSession } from './access.js';
import { createLink, ensureAccess, hasAccess } from './access.js';
import { PP, coursesOn, esc, hexId, loadPortalConfig, ownerAddress, payChoice, payInfo } from './common.js';

/**
 * Online courses (Store → Online courses): a course has sections and lessons (video, audio, notes, attachment); its
 * public page (/courses/<slug>) shows the curriculum and plays only the preview lessons. Enrolling makes (or finds) a
 * student record, so learning happens in the student portal: lesson player, mark complete, progress, resume.
 * Free courses enrol at once; paid ones wait for the payment (manual: transaction ID, owner verifies; online: the
 * gateway, purpose 'course') and get a receipt through billing. Completing every lesson can issue a certificate.
 */
type Index = { courses: CourseSummary[] };
type Enrols = { enrolments: Enrolment[] };
const ID = /^cs_[a-f0-9]{12}$/;
const ENROL_ID = /^ce_[a-f0-9]{12}$/;
const MAX_COURSES = 200;
const MAX_ENROL = 10_000;
const MAX_LESSONS = 500;

export const loadCourseIndex = async (): Promise<CourseSummary[]> => (await getDoc<Index>(PP.courseIndex))?.data.courses || [];
export const loadCourse = async (id: string): Promise<Course | null> => (ID.test(id) ? (await getDoc<Course>(PP.course(id)))?.data ?? null : null);
const updateIndex = (fn: (l: CourseSummary[]) => CourseSummary[]) => mutate<Index>(PP.courseIndex, () => ({ courses: [] }), cur => ({ courses: fn(cur.courses) }));

/** Published courses, newest first (public pages read a short-cached copy). */
export const publishedCourses = async (fresh = false) => {
  const list = fresh ? await loadCourseIndex() : (await getDocCached<Index>(PP.courseIndex, 15_000))?.data.courses || [];
  return list.filter(c => c.status === 'published').sort((a, b) => (b.publishedAt || b.updatedAt).localeCompare(a.publishedAt || a.updatedAt));
};
export const courseBySlug = async (slug: string, opts: { drafts?: boolean } = {}) => {
  const hit = (await loadCourseIndex()).find(c => c.slug === slug && (opts.drafts || c.status === 'published'));
  return hit ? loadCourse(hit.id) : null;
};

/* ------------------------------------------------------------------ editing */

const int = (v: unknown, lo: number, hi: number, d = 0) => { const n = Number(v); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, Math.round(n))) : d; };
const rowId = (v: unknown, prefix: string) => (/^[a-z0-9_-]{1,24}$/i.test(String(v || '')) ? String(v) : `${prefix}${randomBytes(4).toString('hex')}`);
const okLink = (v: unknown) => { const x = clean(v, 500); return /^https:\/\/[^\s"'<>]{4,490}$/i.test(x) || /^\/api\/gallery\?id=[a-f0-9]{24}$/.test(x) ? x : ''; };
const has3 = (t: L3) => !!(t.en || t.bn || t.ar);

const cleanLesson = (x: any, n: number): Lesson => {
  const title = cleanL3(x?.title, 160);
  if (!has3(title)) throw new HttpError(400, `Lesson ${n} needs a title.`, 'no_lesson_title');
  const video = clean(x?.video, 500);
  if (video && !videoEmbed(video)) throw new HttpError(400, `Lesson ${n}: the video must be a YouTube or Vimeo link.`, 'bad_video');
  const audio = clean(x?.audio, 500);
  if (audio && !okAudio(audio)) throw new HttpError(400, `Lesson ${n}: the audio must be an https link.`, 'bad_audio');
  const att = clean(x?.attachment?.url, 500);
  if (att && !okLink(att)) throw new HttpError(400, `Lesson ${n}: the attachment must be an https link.`, 'bad_link');
  return {
    id: rowId(x?.id, 'ls'), title, video, audio, notes: cleanL3(x?.notes, 20_000, true),
    attachment: { url: okLink(att), label: clean(x?.attachment?.label, 80) }, preview: x?.preview === true, minutes: int(x?.minutes, 0, 600, 0),
  };
};

export const sanitizeCourse = (input: any): Omit<Course, 'id' | 'createdAt' | 'updatedAt' | 'publishedAt'> => {
  const cover = okImage(input?.cover);
  if (clean(input?.cover, 500) && !cover) throw new HttpError(400, 'The cover must be an uploaded photo or an https link.', 'bad_image');
  let n = 0;
  const sections = (Array.isArray(input?.sections) ? input.sections : []).slice(0, 50).map((sx: any) => ({
    id: rowId(sx?.id, 'sc'), title: cleanL3(sx?.title, 160),
    lessons: (Array.isArray(sx?.lessons) ? sx.lessons : []).slice(0, MAX_LESSONS).map((x: any) => cleanLesson(x, ++n)),
  }));
  if (n > MAX_LESSONS) throw new HttpError(400, `A course can have at most ${MAX_LESSONS} lessons.`, 'too_many');
  const ids = lessonsOf({ sections }).map(l => l.id);
  if (new Set(ids).size !== ids.length) throw new HttpError(400, 'Two lessons have the same id.', 'dup_lesson');
  const currency = /^[A-Z]{3}$/.test(String(input?.currency || '')) ? String(input.currency) : 'BDT';
  const price = int(input?.price, 0, 1e12, 0);
  const free = input?.free === true || price <= 0;
  return {
    slug: courseSlugFrom(clean(input?.slug, 80)),
    status: (['draft', 'published', 'archived'].includes(input?.status) ? input.status : 'draft') as Course['status'],
    title: cleanL3(input?.title, 140), summary: cleanL3(input?.summary, 300), description: cleanL3(input?.description, 12_000, true),
    cover, level: COURSE_LEVELS.includes(input?.level) ? input.level : 'all', language: COURSE_LANGUAGES.includes(input?.language) ? input.language : 'bn',
    teacher: cleanL3(input?.teacher, 80), free, price: free ? 0 : price, currency, sections,
  };
};

export const saveCourse = async (input: any): Promise<Course> => {
  const now = new Date().toISOString();
  const existing = input?.id ? await loadCourse(String(input.id)) : null;
  if (input?.id && !existing) throw new HttpError(404, 'Course not found', 'not_found');
  const c = sanitizeCourse(input);
  if (!has3(c.title)) throw new HttpError(400, 'Write a title first.', 'no_title');
  if (c.status === 'published' && !lessonsOf(c).length) throw new HttpError(400, 'Add at least one lesson before publishing.', 'no_lessons');
  const index = await loadCourseIndex();
  if (!existing && index.length >= MAX_COURSES) throw new HttpError(400, 'Too many courses. Archive or delete old ones first.', 'too_many');
  const taken = new Set(index.filter(x => x.id !== existing?.id).map(x => x.slug));
  let slug = c.slug || courseSlugFrom(c.title.en) || existing?.slug || 'course';
  if (!COURSE_SLUG.test(slug)) slug = 'course';
  for (let k = 2, base = slug; taken.has(slug); k++) slug = `${base.slice(0, 54)}-${k}`;
  const course: Course = {
    ...c, slug, id: existing?.id || hexId('cs'), createdAt: existing?.createdAt || now, updatedAt: now,
    ...(existing?.publishedAt || c.status === 'published' ? { publishedAt: existing?.publishedAt || now } : {}),
  };
  if (JSON.stringify(course).length > 900_000) throw new HttpError(413, 'This course is too large. Split it into two courses.', 'too_large');
  await putDoc(PP.course(course.id), course);
  await updateIndex(list => [...list.filter(x => x.id !== course.id), summarizeCourse(course)]);
  return course;
};

export const deleteCourse = async (id: string) => {
  const c = await loadCourse(id);
  if (!c) throw new HttpError(404, 'Course not found', 'not_found');
  if ((await listEnrolments(id)).some(e => e.status !== 'revoked')) throw new HttpError(409, 'This course has learners. Archive it instead.', 'has_learners');
  await updateIndex(list => list.filter(x => x.id !== id));
  await deleteDoc(PP.course(id));
  await deleteDoc(PP.enrolments(id)).catch(() => undefined);
};

/* ------------------------------------------------------------------ enrolments */

export const listEnrolments = async (courseId: string): Promise<Enrolment[]> => (ID.test(courseId) ? (await getDoc<Enrols>(PP.enrolments(courseId)))?.data.enrolments || [] : []);
const updateEnrolments = (courseId: string, fn: (l: Enrolment[]) => Enrolment[]) =>
  mutate<Enrols>(PP.enrolments(courseId), () => ({ enrolments: [] }), cur => ({ enrolments: fn(cur.enrolments).slice(0, MAX_ENROL) }));

/** A student's enrolments in every course (the portal), with the course. */
export const enrolmentsOfStudent = async (studentId: string) => {
  const out: { course: Course; enrolment: Enrolment }[] = [];
  for (const s of await loadCourseIndex()) {
    const e = (await listEnrolments(s.id)).find(x => x.studentId === studentId && x.status !== 'revoked');
    if (!e) continue;
    const c = await loadCourse(s.id);
    if (c) out.push({ course: c, enrolment: e });
  }
  return out;
};

/**
 * The student record for someone who enrols: the signed-in portal student, else the one student with this email
 * (preferring the same name when several share it), else a new active student (source "course").
 * `own`: the person enrolling owns that record (signed in, or it was just made for them), so the website may take them
 * straight into the portal; a matched record is never opened that way (anyone could type someone else's email).
 */
export const studentFor = async (p: { name: string; email: string; phone: string }, title: string, session?: PortalSession | null) => {
  const all = await listStudents();
  if (session) { const st = all.find(s => s.id === session.sid); if (st) return { student: st, own: true }; }
  const same = all.filter(s => s.email && s.email === p.email);
  const hit = same.find(s => s.name.trim().toLowerCase() === p.name.trim().toLowerCase()) || same[0];
  if (hit) return { student: hit, own: false };
  const student = await saveStudent({ name: p.name, email: p.email, phone: p.phone, status: 'active', source: 'course', plan: title.slice(0, 60), notes: `Online course: ${title}`, startedAt: new Date().toISOString() });
  return { student, own: true };
};

const MAIL: Record<TLang, Record<string, string>> = {
  en: { hello: 'Assalamu alaikum', enrolled: 'You are enrolled', pending: 'One step left: the payment', open: 'Open your portal', status: 'Your enrolment', pay: 'Pay with one of these and submit the transaction ID on your enrolment page:', portal: 'Your lessons are in your student portal. This link signs you in; keep it private.', later: 'Your teacher will send you the link to your student portal.' },
  bn: { hello: 'আসসালামু আলাইকুম', enrolled: 'আপনার ভর্তি সম্পন্ন হয়েছে', pending: 'শেষ ধাপ: পেমেন্ট', open: 'আপনার পোর্টাল খুলুন', status: 'আপনার ভর্তি', pay: 'নিচের যেকোনো একটিতে পেমেন্ট করে ভর্তির পেজে ট্রানজেকশন আইডি দিন:', portal: 'পাঠগুলো আপনার শিক্ষার্থী পোর্টালে আছে। এই লিংকে লগইন হয়; কাউকে দেবেন না।', later: 'আপনার শিক্ষক পোর্টালের লিংক পাঠিয়ে দেবেন।' },
  ar: { hello: 'السلام عليكم', enrolled: 'تم تسجيلك', pending: 'خطوة أخيرة: الدفع', open: 'افتح بوابتك', status: 'تسجيلك', pay: 'ادفع بإحدى هذه الطرق وأرسل رقم العملية في صفحة تسجيلك:', portal: 'دروسك في بوابة الطالب. هذا الرابط يُدخلك مباشرة؛ احتفظ به لنفسك.', later: 'سيرسل لك معلّمك رابط بوابة الطالب.' },
};
const mailBox = (l: TLang, name: string, head: string, title: string, body: string, button?: { href: string; label: string }) =>
  `<div dir="${l === 'ar' ? 'rtl' : 'ltr'}" style="font-family:Arial,sans-serif;max-width:540px;margin:auto;padding:24px;border:1px solid #e5e7eb;border-radius:12px">
<p style="color:#64748b;margin:0 0 4px">${esc(MAIL[l].hello)} ${esc(name)},</p><h2 style="margin:0 0 12px">${esc(head)}</h2><p style="font-weight:bold;margin:0 0 12px">${esc(title)}</p>${body}
${button ? `<p style="margin-top:18px"><a href="${esc(button.href)}" style="display:inline-block;background:#9333ea;color:#fff;padding:12px 20px;border-radius:8px;text-decoration:none">${esc(button.label)}</a></p>` : ''}</div>`;

export const statusUrl = (origin: string, c: Pick<Course, 'slug'>, e: Enrolment) => `${origin}${coursePath(c.slug, e.lang)}${e.lang === 'en' ? '?' : '&'}e=${encodeURIComponent(e.token)}`;

/** Tells the learner they are in, with a fresh portal link (email; WhatsApp only as the owner's click-to-chat). */
const mailEnrolled = async (c: Course, e: Enrolment, origin: string) => {
  if (!e.email) return false;
  const link = await createLink(e.studentId, origin, 'course', e.lang).catch(() => null);
  const m = MAIL[e.lang];
  return sendMail(await loadIntegrations(), e.email, `${m.enrolled} — ${l3(c.title, e.lang)}`,
    mailBox(e.lang, e.name, m.enrolled, l3(c.title, e.lang), `<p>${esc(link ? m.portal : m.later)}</p>`, link ? { href: link.url, label: m.open } : undefined));
};
const mailPending = async (c: Course, e: Enrolment, origin: string) => {
  if (!e.email || !e.payment) return false;
  const m = MAIL[e.lang];
  const p = await payInfo((await siteCtx()).settings);
  const rows = [...p.methods.map(x => `<p style="margin:4px 0"><b>${esc(x.label)}:</b> ${esc(x.account)}</p>`), ...(p.qr ? [`<p><img src="${esc(/^https?:/.test(p.qr.image) ? p.qr.image : origin + p.qr.image)}" alt="${esc(p.qr.label)}" width="180" style="max-width:180px" /><br>${esc(p.qr.caption)}</p>`] : []),
    ...p.bank.map(r => `<p style="margin:4px 0">${r.k ? `<b>${esc(r.k)}:</b> ` : ''}${esc(r.v)}</p>`)].join('');
  return sendMail(await loadIntegrations(), e.email, `${m.pending} — ${l3(c.title, e.lang)}`,
    mailBox(e.lang, e.name, m.pending, `${l3(c.title, e.lang)} · ${money(e.payment.amount, currencyOf(e.payment.currency))}`, `<p>${esc(m.pay)}</p>${rows}`, { href: statusUrl(origin, c, e), label: m.status }));
};

/** The owner hears of a new enrolment or a payment to check (Settings → Notifications; the bell reads the records). */
const alertOwner = async (kind: 'enrolled' | 'payment', c: Course, e: Enrolment, origin: string) => {
  const cfg = (await loadPortalConfig()).courses;
  const title = l3(c.title);
  if (kind === 'payment') queueWhatsApp('owner_payment', { values: [e.name, e.payment ? money(e.payment.amount, currencyOf(e.payment.currency)) : '', `${e.payment?.method || ''} · ${e.payment?.txId || ''}`, title] });
  else queueWhatsApp('owner_new_enquiry', { values: [e.name, `Course: ${title}`, e.phone || '—', e.email || '—'] });
  if (!cfg.alertOwner) return;
  const to = await ownerAddress();
  if (!to || !(await ownerAlertOn(kind === 'payment' ? 'payment' : 'course', 'email'))) return;
  const head = kind === 'payment' ? 'Course payment to check' : e.status === 'pending_payment' ? 'New course enrolment (awaiting payment)' : 'New course enrolment';
  void sendMail(await loadIntegrations(), to, `${head}: ${e.name} — ${title}`, `<div style="font-family:Arial,sans-serif;max-width:520px;margin:auto;padding:24px"><h2>${esc(head)}</h2>
<p><b>${esc(e.name)}</b> &lt;${esc(e.email)}&gt;${e.phone ? ` · ${esc(e.phone)}` : ''}</p><p>${esc(title)}</p>
${e.payment ? `<p>${esc(money(e.payment.amount, currencyOf(e.payment.currency)))}${e.payment.txId ? ` · ${esc(e.payment.method)} · Tx <b>${esc(e.payment.txId)}</b>${e.payment.sender ? ` from ${esc(e.payment.sender)}` : ''}` : ''}</p>` : ''}
<p><a href="${esc(origin)}/#admin">Open dashboard → Store → Online courses</a></p></div>`);
};

/**
 * Website enrolment (/courses/<slug>). Free: active at once. Paid: waits for the payment; with a gateway the answer
 * also carries the checkout address ("Pay online", next to the manual payment details, never instead).
 */
export const enrolPublic = async (slug: string, body: any, origin: string, session: PortalSession | null) => {
  const { settings } = await siteCtx();
  if (!coursesOn(settings)) throw new HttpError(404, 'This course is not available.', 'not_found');
  const c = await courseBySlug(slug);
  if (!c) throw new HttpError(404, 'This course is not available.', 'not_found');
  const name = clean(body?.name, 80);
  const email = cleanEmail(body?.email);
  const phone = cleanPhone(body?.phone);
  if (!session) {
    if (name.length < 2) throw new HttpError(400, 'Please enter your name.', 'bad_name');
    if (!email) throw new HttpError(400, 'Please enter a valid email.', 'bad_email');
    if (phone && phone.replace(/\D/g, '').length < 6) throw new HttpError(400, 'Please enter a valid phone number.', 'bad_phone');
  }
  const lang: TLang = T_LANGS.includes(body?.lang) ? body.lang : 'en';
  const { student, own } = await studentFor({ name, email, phone }, l3(c.title), session);
  if (own) await ensureAccess(student.id);
  const paid = isPaidCourse(c);
  let out: Enrolment | undefined;
  let existing = false;
  await updateEnrolments(c.id, list => {
    existing = false;
    const dup = list.find(x => x.studentId === student.id);
    if (dup?.status === 'revoked') throw new HttpError(409, 'This enrolment was closed. Please contact us.', 'revoked');
    if (dup) { out = dup; existing = true; return list; }
    const id = hexId('ce');
    const now = new Date().toISOString();
    out = {
      id, courseId: c.id, studentId: student.id, name: student.name || name, email: student.email || email, phone: student.phone || phone, lang,
      status: paid ? 'pending_payment' : 'active', source: paid ? 'paid' : 'free', token: `${c.id}.${id}.${randomBytes(18).toString('base64url')}`,
      newStudent: own, createdAt: now, ...(paid ? {} : { activatedAt: now }), done: [],
      ...(paid ? { payment: { currency: c.currency, amount: c.price, method: '', txId: '', sender: '', submittedAt: '', verifiedAt: '' } } : {}),
    };
    return [...list, out];
  });
  const e = out!;
  if (!existing) {
    if (e.status === 'active') { await ensureAccess(student.id).catch(() => undefined); await mailEnrolled(c, e, origin).catch(() => false); }
    else await mailPending(c, e, origin).catch(() => false);
    await alertOwner('enrolled', c, e, origin).catch(() => undefined);
  }
  return { enrolment: e, course: c, existing, own };
};

export const enrolmentByToken = async (tok: unknown): Promise<{ enrolment: Enrolment; course: Course }> => {
  const t = String(tok || '').slice(0, 200);
  const [cid, eid] = t.split('.');
  if (!ID.test(cid || '') || !ENROL_ID.test(eid || '')) throw new HttpError(404, 'Enrolment not found', 'not_found');
  const e = (await listEnrolments(cid)).find(x => x.id === eid);
  if (!e || !safeEqual(e.token, t)) throw new HttpError(404, 'Enrolment not found', 'not_found');
  const course = await loadCourse(cid);
  if (!course) throw new HttpError(404, 'Enrolment not found', 'not_found');
  return { enrolment: e, course };
};

/** May the person holding this enrolment's secret go straight into the portal? */
export const canEnterPortal = async (e: Enrolment) => e.status === 'active' && e.newStudent && (await hasAccess(e.studentId));

/** What the enrolling person sees on their status page: never the owner's notes, other learners or lessons. */
export const publicEnrolment = async (e: Enrolment, c: Course) => {
  const settings = (await siteCtx()).settings;
  const waiting = e.status === 'pending_payment' && !!e.payment && !e.payment.txId;
  const pay = e.status === 'pending_payment' ? await payInfo(settings) : null;
  const cfg = (await loadPortalConfig()).courses;
  return {
    status: e.status, name: e.name, createdAt: e.createdAt, course: l3(c.title, e.lang),
    portal: (await canEnterPortal(e)) ? `/portal?e=${encodeURIComponent(e.token)}` : '',
    emailed: e.status === 'active' && !e.newStudent,
    ...(e.payment ? { payment: {
      amount: money(e.payment.amount, currencyOf(e.payment.currency)), method: e.payment.method, txId: e.payment.txId, submittedAt: e.payment.submittedAt,
      verifiedAt: e.payment.verifiedAt, receipt: e.payment.receipt || '', receiptLink: e.payment.receiptLink || '',
    } } : {}),
    ...(waiting && pay ? { pay: { ...pay, note: l3(cfg.paymentNote, e.lang) } } : {}),
  };
};

/** The enrolling person submits their transaction ID; the owner verifies it in the dashboard. */
export const submitCoursePayment = async (tok: unknown, body: any, origin: string) => {
  const { enrolment, course } = await enrolmentByToken(tok);
  if (enrolment.status !== 'pending_payment' || !enrolment.payment) throw new HttpError(409, 'This enrolment is not waiting for a payment.', 'not_pending');
  const method = payChoice(await payInfo((await siteCtx()).settings), body?.method);
  const txId = clean(body?.txId, 40);
  if (txId.length < 4) throw new HttpError(400, 'Enter the transaction ID from your payment message.', 'bad_tx');
  let out: Enrolment | undefined;
  await updateEnrolments(course.id, list => list.map(x => {
    if (x.id !== enrolment.id) return x;
    if (x.status !== 'pending_payment' || !x.payment || x.payment.verifiedAt) throw new HttpError(409, 'This enrolment is not waiting for a payment.', 'not_pending');
    out = { ...x, payment: { ...x.payment, method: method.label, txId, sender: clean(body?.sender, 40), submittedAt: new Date().toISOString() } };
    return out;
  }));
  await alertOwner('payment', course, out!, origin).catch(() => undefined);
  return out!;
};

/** "Pay online" (only while a gateway is set up): the hosted checkout address, or null. */
export const courseCheckout = async (tok: unknown, origin: string) => {
  const { enrolment: e, course: c } = await enrolmentByToken(tok);
  if (e.status !== 'pending_payment' || !e.payment || e.payment.verifiedAt) throw new HttpError(409, 'This enrolment is not waiting for a payment.', 'not_pending');
  if (!gatewayOn((await siteCtx()).settings)) return null;
  return startCheckout({
    purpose: 'course', refId: `${c.id}.${e.id}`, amount: e.payment.amount / 10 ** currencyOf(e.payment.currency).decimals, currency: e.payment.currency,
    title: l3(c.title), customer: { name: e.name, email: e.email, phone: e.phone }, returnUrl: statusUrl(origin, c, e),
  });
};

/**
 * Marks a paid enrolment paid (owner's check, or the gateway): active, a receipt through billing, the portal access and
 * the learner's email. Marked first with compare-and-set, so two clicks (or the gateway twice) never make two receipts.
 */
const markPaid = async (courseId: string, enrolId: string, how: { method: string; reference: string; provider?: string; txnId?: string }, origin: string) => {
  const c = await loadCourse(courseId);
  if (!c) throw new HttpError(404, 'Course not found', 'not_found');
  let before: Enrolment | undefined;
  let changed = false;
  await updateEnrolments(courseId, list => list.map(x => {
    if (x.id !== enrolId) return x;
    before = x;
    changed = false;
    if (x.payment?.verifiedAt) return x;
    if (x.status !== 'pending_payment' || !x.payment) throw new HttpError(409, 'This enrolment is not waiting for a payment.', 'not_pending');
    changed = true;
    const now = new Date().toISOString();
    return { ...x, status: 'active', activatedAt: now, payment: { ...x.payment, verifiedAt: now, method: x.payment.method || how.method, txId: x.payment.txId || how.reference, ...(how.provider ? { provider: how.provider, txnId: how.txnId } : {}) } };
  }));
  if (!before) throw new HttpError(404, 'Enrolment not found', 'not_found');
  if (!changed) return { enrolment: before, receipt: null, already: true };
  const pay = before.payment!;
  let receipt: Awaited<ReturnType<typeof invoiceWithPayment>> | null = null;
  try {
    const client = await clientFor({ name: before.name, email: before.email, phone: before.phone }, pay.currency);
    receipt = await invoiceWithPayment({
      client, currency: pay.currency, title: l3(c.title), ref: before.id, origin, email: true,
      lines: [{ title: `${l3(c.title)} — online course`, detail: `Learner: ${before.name}`, price: pay.amount }],
      payment: { amount: pay.amount, method: pay.method || how.method, reference: (pay.txId || how.reference) || undefined, note: `Course enrolment ${before.id}` },
    });
  } catch (err) {
    // No receipt (a currency missing in billing): the learner is enrolled all the same, the owner sees no receipt number.
    console.error('course receipt failed:', (err as Error)?.message);
  }
  let out: Enrolment | undefined;
  await updateEnrolments(courseId, list => list.map(x => (x.id === enrolId ? (out = { ...x, payment: { ...x.payment!, ...(receipt ? { invoiceId: receipt.invoiceId, receipt: receipt.receipt, receiptLink: receipt.link } : {}) } }) : x)));
  await ensureAccess(out!.studentId).catch(() => undefined);
  await mailEnrolled(c, out!, origin).catch(() => false);
  return { enrolment: out!, receipt: receipt ? { number: receipt.receipt, link: receipt.link } : null, already: false };
};

export const verifyEnrolPayment = (courseId: string, enrolId: string, origin: string) => markPaid(courseId, enrolId, { method: 'Manual', reference: '' }, origin);

/** The gateway reports a paid course (it may report the same payment twice: markPaid does nothing the second time). */
export const onCoursePaid = async (e: PaidEvent, origin = String(process.env.SITE_URL || '').replace(/\/+$/, '')) => {
  const [cid, eid] = String(e.refId || '').split('.');
  if (!ID.test(cid || '') || !ENROL_ID.test(eid || '')) return;
  const cur = (await listEnrolments(cid)).find(x => x.id === eid);
  if (!cur || cur.payment?.verifiedAt) return;
  await markPaid(cid, eid, { method: `Online (${e.provider})`, reference: e.txnId, provider: e.provider, txnId: e.txnId }, origin);
};
onGatewayPaid('course', e => onCoursePaid(e));

/** The owner adds a learner by hand (an existing student, or a new one): active at once. */
export const addLearner = async (courseId: string, body: any, origin: string) => {
  const c = await loadCourse(courseId);
  if (!c) throw new HttpError(404, 'Course not found', 'not_found');
  let student = body?.studentId ? (await listStudents()).find(s => s.id === body.studentId) : undefined;
  if (body?.studentId && !student) throw new HttpError(404, 'Student not found', 'not_found');
  if (!student) {
    const name = clean(body?.name, 80);
    if (name.length < 2) throw new HttpError(400, 'Enter the name.', 'bad_name');
    student = (await studentFor({ name, email: cleanEmail(body?.email), phone: cleanPhone(body?.phone) }, l3(c.title))).student;
  }
  const st = student;
  const lang: TLang = T_LANGS.includes(body?.lang) ? body.lang : 'en';
  let out: Enrolment | undefined;
  await updateEnrolments(c.id, list => {
    const dup = list.find(x => x.studentId === st.id);
    const now = new Date().toISOString();
    if (dup && dup.status !== 'revoked') throw new HttpError(409, 'This student is already enrolled.', 'duplicate');
    if (dup) return list.map(x => (x.id === dup.id ? (out = { ...x, status: 'active', activatedAt: now, revokedAt: undefined }) : x));
    const id = hexId('ce');
    out = { id, courseId: c.id, studentId: st.id, name: st.name, email: st.email, phone: st.phone, lang, status: 'active', source: 'manual', token: `${c.id}.${id}.${randomBytes(18).toString('base64url')}`, newStudent: false, createdAt: now, activatedAt: now, done: [] };
    return [...list, out];
  });
  await ensureAccess(st.id);
  if (body?.notify === true) await mailEnrolled(c, out!, origin).catch(() => false);
  return out!;
};

/** Revoke (no more access to the lessons; progress is kept) or restore an enrolment. A paid one is restored only once paid. */
export const setEnrolStatus = async (courseId: string, enrolId: string, status: unknown) => {
  if (status !== 'active' && status !== 'revoked') throw new HttpError(400, 'Unknown status', 'bad_status');
  let out: Enrolment | undefined;
  await updateEnrolments(courseId, list => list.map(x => {
    if (x.id !== enrolId) return x;
    if (status === 'active' && x.payment && x.payment.amount > 0 && !x.payment.verifiedAt) throw new HttpError(409, 'Verify the payment first.', 'unpaid');
    out = status === 'revoked' ? { ...x, status: 'revoked', revokedAt: new Date().toISOString() } : { ...x, status: 'active', revokedAt: undefined, activatedAt: x.activatedAt || new Date().toISOString() };
    return out;
  }));
  if (!out) throw new HttpError(404, 'Enrolment not found', 'not_found');
  return out;
};

/* ------------------------------------------------------------------ learning */

/** The signed-in student's active enrolment in a course, or a 404 (no lessons for someone else's enrolment). */
export const myEnrolment = async (courseId: string, studentId: string) => {
  const c = await loadCourse(courseId);
  const e = c ? (await listEnrolments(c.id)).find(x => x.studentId === studentId && x.status === 'active') : undefined;
  if (!c || !e || c.status === 'draft') throw new HttpError(404, 'Course not found', 'not_found');
  return { course: c, enrolment: e };
};

/** Opening a lesson (resume) or marking it done / not done. Completing the last one may issue the certificate. */
export const recordLesson = async (courseId: string, studentId: string, lessonId: string, done?: boolean) => {
  const { course } = await myEnrolment(courseId, studentId);
  if (!lessonsOf(course).some(l => l.id === lessonId)) throw new HttpError(404, 'Lesson not found', 'not_found');
  let out: Enrolment | undefined;
  let finished = false;
  await updateEnrolments(course.id, list => list.map(x => {
    if (x.studentId !== studentId || x.status !== 'active') return x;
    const set = new Set(x.done);
    if (done === true) set.add(lessonId);
    if (done === false) set.delete(lessonId);
    const now = new Date().toISOString();
    const next: Enrolment = { ...x, done: [...set].slice(0, 2000), last: lessonId, lastAt: now };
    const p = progressOf(course, next);
    finished = p.total > 0 && p.done === p.total && !x.completedAt;
    out = { ...next, ...(finished ? { completedAt: now } : {}) };
    return out;
  }));
  if (!out) throw new HttpError(404, 'Course not found', 'not_found');
  if (finished) {
    const [cfg, ctx] = await Promise.all([loadPortalConfig(), siteCtx()]);
    if (cfg.courses.autoCertificate && partOn(ctx.settings, 'tutoring.certificates')) out = (await issueCourseCertificate(course.id, out.id).catch(() => null))?.enrolment || out;
  }
  return { enrolment: out, progress: progressOf(course, out) };
};

/** A certificate through Tutoring → Certificates (once per enrolment), with the course's hours and lessons. */
export const issueCourseCertificate = async (courseId: string, enrolId: string) => {
  const c = await loadCourse(courseId);
  if (!c) throw new HttpError(404, 'Course not found', 'not_found');
  const e = (await listEnrolments(courseId)).find(x => x.id === enrolId);
  if (!e) throw new HttpError(404, 'Enrolment not found', 'not_found');
  if (e.status !== 'active') throw new HttpError(409, 'This enrolment is not active.', 'not_active');
  const st = (await listStudents()).find(s => s.id === e.studentId);
  const made = await issueCertificates([{
    studentName: st?.name || e.name, studentId: e.studentId, registrationId: e.id, course: c.title, hours: Math.round(lessonsOf(c).reduce((a, l) => a + l.minutes, 0) / 60),
    sessions: lessonsOf(c).length, lang: e.lang, email: st?.email || e.email, phone: st?.phone || e.phone,
  }]);
  const number = made[0]?.number || e.certNumber;
  if (!number) throw new HttpError(409, 'This learner already has a certificate for this course.', 'exists');
  let out: Enrolment | undefined;
  await updateEnrolments(courseId, list => list.map(x => (x.id === enrolId ? (out = { ...x, certNumber: number }) : x)));
  return { enrolment: out!, number };
};

/* ------------------------------------------------------------------ dashboard lists */

/** Enrolments of a course with each learner's progress (the dashboard). */
export const courseLearners = async (courseId: string) => {
  const c = await loadCourse(courseId);
  if (!c) throw new HttpError(404, 'Course not found', 'not_found');
  const list = await listEnrolments(courseId);
  return { course: c, enrolments: list.map(e => { const { token: _t, ...rest } = e; return { ...rest, progress: progressOf(c, e) }; }) };
};
