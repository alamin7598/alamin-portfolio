import { HttpError } from '../http.js';
import { getDoc } from '../store.js';
import { loadSettings } from '../booking.js';
import { loadDoc, docLink, receiptLink } from '../billing.js';
import { listStudents } from '../students.js';
import { readBookings } from '../notifications.js';
import { gatewayOn, startCheckout } from '../gateway.js';
import { clean, mutate, partOn, siteCtx } from '../tutoring/common.js';
import { listDues, ensureFeeInvoice, recordFeePayment } from '../tutoring/fees.js';
import { joinLinkOf, listRegs, loadProgram, loadProgramIndex } from '../tutoring/programs.js';
import { loadMonth } from '../tutoring/attendance.js';
import { listCertificates } from '../tutoring/certificates.js';
import { bookingCategory, type Student } from '../../../shared/appointments.js';
import { currencyOf } from '../../../shared/billing.js';
import {
  addDays, addMonths, programStart, regEffective, sortedSessions, summarize, weekday, zonedToUtc,
  type AttSummary, type Certificate, type FeeDue, type L3,
} from '../../../shared/tutoring.js';
import { progressOf, resumeLesson, type FeeClaim, type PayInfo, type PortalShow } from '../../../shared/portal.js';
import { PP, coursesOn, hexId, loadPortalConfig, payChoice, payChoices, payInfo, portalOn } from './common.js';
import { enrolmentsOfStudent } from './courses.js';

/**
 * Everything one student sees in their portal, read for that student only: their own record, their regular classes,
 * bookings and program sessions, attendance, fees with receipts, certificates, programs and courses.
 * Bookings and program registrations carry no student id (they were made on the website), so they count as the
 * student's by email only when no other student shares that email (brothers and sisters often share a parent's).
 */
export type PortalClass = { kind: 'class' | 'booking' | 'program'; title: string | L3; start: string; minutes: number; link: string };
export type PortalFee = FeeDue & { receipts: { number: string; amount: number; date: string; link: string }[]; invoiceLink: string; claim?: FeeClaim };
export type PortalView = {
  student: Pick<Student, 'id' | 'name' | 'email' | 'phone' | 'guardian' | 'plan' | 'status' | 'startedAt'>;
  others: { id: string; name: string }[];
  show: PortalShow & { profile: true };
  tz: string;
  classes: PortalClass[];
  attendance: { month: string; summary: AttSummary }[];
  fees: PortalFee[];
  pay: (PayInfo & { choices: { id: string; label: string }[] }) | null;
  certificates: Certificate[];
  programs: { title: L3; slug: string; status: string; start: string; join: string; receipt: string }[];
  courses: { id: string; slug: string; title: L3; cover: string; status: string; pct: number; done: number; total: number; resume: string; completedAt?: string; certNumber?: string; receipt?: string; receiptLink?: string }[];
};

const CLASS_DAYS = 14;

export const portalView = async (sid: string, sids: string[], origin: string, now = Date.now()): Promise<PortalView> => {
  const [ctx, cfg, students] = await Promise.all([siteCtx(now), loadPortalConfig(), listStudents()]);
  const st = students.find(s => s.id === sid);
  if (!st) throw new HttpError(404, 'Student not found', 'not_found');
  const settings = ctx.settings;
  const tut = portalOn(settings);
  const sh = cfg.portal.show;
  const show = {
    profile: true as const,
    classes: tut && sh.classes,
    attendance: tut && sh.attendance && partOn(settings, 'tutoring.attendance'),
    fees: tut && sh.fees && partOn(settings, 'tutoring.fees'),
    certificates: tut && sh.certificates && partOn(settings, 'tutoring.certificates'),
    programs: tut && sh.programs && partOn(settings, 'tutoring.programs'),
    courses: coursesOn(settings) && (sh.courses || !tut),
  };
  const ownsEmail = !!st.email && students.filter(s => s.email === st.email).length === 1;

  // Program registrations of this student (by id, or by an email nobody else has)
  const regs: { program: Awaited<ReturnType<typeof loadProgram>>; reg: ReturnType<typeof regEffective> }[] = [];
  if (show.programs || show.classes || show.attendance || show.certificates) {
    for (const s of (await loadProgramIndex()).filter(p => p.status !== 'draft')) {
      const mine = (await listRegs(s.id)).map(r => regEffective(r, now)).filter(r => r.studentId === st.id || (ownsEmail && !r.studentId && r.email === st.email));
      if (!mine.length) continue;
      const program = await loadProgram(s.id);
      if (program) for (const r of mine) regs.push({ program, reg: r });
    }
  }
  const regIds = new Set(regs.map(x => x.reg.id));

  /* ---- classes: the next two weeks ---- */
  const classes: PortalClass[] = [];
  if (show.classes) {
    const active = st.status === 'active' || st.status === 'enrolled';
    if (active && st.schedule?.slots?.length) {
      for (let i = 0; i < CLASS_DAYS; i++) {
        const d = addDays(ctx.today, i);
        for (const sl of st.schedule.slots.filter(x => x.day === weekday(d))) {
          const ms = zonedToUtc(d, sl.time, ctx.tz);
          if (ms + st.schedule.duration * 60_000 > now) classes.push({ kind: 'class', title: st.plan || 'Class', start: new Date(ms).toISOString(), minutes: st.schedule.duration, link: st.schedule.link });
        }
      }
    }
    if (ownsEmail) {
      const types = (await loadSettings().catch(() => null))?.types || [];
      for (const b of (await readBookings().catch(() => [])).filter(b => b.email === st.email && b.status !== 'cancelled' && Date.parse(b.end) > now && Date.parse(b.start) < now + CLASS_DAYS * 86_400_000 && bookingCategory(b, types) === 'tutoring')) {
        classes.push({ kind: 'booking', title: b.typeTitle.en || b.typeTitle.bn, start: b.start, minutes: Math.round((Date.parse(b.end) - Date.parse(b.start)) / 60_000), link: b.status === 'confirmed' ? b.meeting.joinUrl : '' });
      }
    }
    for (const { program, reg } of regs) {
      if (!program || reg.status !== 'confirmed') continue;
      for (const sx of sortedSessions(program).filter(x => Date.parse(x.start) + x.minutes * 60_000 > now && Date.parse(x.start) < now + CLASS_DAYS * 86_400_000)) {
        classes.push({ kind: 'program', title: program.title, start: sx.start, minutes: sx.minutes, link: sx.meeting?.joinUrl || (program.location.mode !== 'in_person' ? program.location.link : '') });
      }
    }
    classes.sort((a, b) => a.start.localeCompare(b.start));
  }

  /* ---- attendance: this month and the two before ---- */
  const attendance: PortalView['attendance'] = [];
  if (show.attendance) {
    for (let i = 0; i < 3; i++) {
      const month = addMonths(ctx.today.slice(0, 7), -i);
      const marks = (await loadMonth(month)).filter(m => m.personId === st.id || regIds.has(m.personId));
      if (marks.length) attendance.push({ month, summary: summarize(marks) });
    }
  }

  /* ---- fees with receipts and the student's "I have paid" ---- */
  let fees: PortalFee[] = [];
  let pay: PortalView['pay'] = null;
  if (show.fees) {
    const claims = await listClaims();
    const thisMonth = ctx.today.slice(0, 7);
    const dues = (await listDues({ today: ctx.today })).dues.filter(d => d.studentId === st.id && (d.balance > 0 || d.month >= addMonths(thisMonth, -11)));
    fees = await Promise.all(dues.slice(0, 24).map(async d => {
      let receipts: PortalFee['receipts'] = [];
      let invoiceLink = '';
      if (d.invoiceId) {
        const doc = await loadDoc(d.invoiceId).catch(() => null);
        if (doc && doc.status !== 'void') {
          invoiceLink = docLink(origin, doc);
          receipts = doc.payments.filter(p => p.amount > 0).map(p => ({ number: p.number, amount: p.amount, date: p.paidAt.slice(0, 10), link: receiptLink(origin, doc, p.id) }));
        }
      }
      const claim = claims.filter(c => c.key === d.key).sort((a, b) => b.submittedAt.localeCompare(a.submittedAt))[0];
      return { ...d, receipts, invoiceLink, ...(claim ? { claim } : {}) };
    }));
    if (cfg.portal.payFees && fees.some(f => f.balance > 0)) { const p = await payInfo(settings); pay = { ...p, choices: payChoices(p) }; }
  }

  /* ---- certificates (the student's own, from programs and courses too) ---- */
  const enrols = show.courses || show.certificates ? await enrolmentsOfStudent(st.id) : [];
  const enrolIds = new Set(enrols.map(x => x.enrolment.id));
  const certificates = show.certificates
    ? (await listCertificates()).filter(c => c.status === 'valid' && (c.studentId === st.id || (c.registrationId && (regIds.has(c.registrationId) || enrolIds.has(c.registrationId)))))
    : [];

  const programs = show.programs ? regs.filter(x => x.program && x.reg.status !== 'cancelled').map(({ program, reg }) => ({
    title: program!.title, slug: program!.slug, status: reg.status, start: programStart(program!), join: reg.status === 'confirmed' ? joinLinkOf(program!, now) : '', receipt: reg.payment?.receipt || '',
  })) : [];

  const courses = show.courses ? enrols.filter(x => x.course.status !== 'draft').map(({ course, enrolment: e }) => {
    const p = progressOf(course, e);
    return {
      id: course.id, slug: course.slug, title: course.title, cover: course.cover, status: e.status, pct: p.pct, done: p.done, total: p.total,
      resume: e.status === 'active' ? resumeLesson(course, e)?.id || '' : '', ...(e.completedAt ? { completedAt: e.completedAt } : {}), ...(e.certNumber ? { certNumber: e.certNumber } : {}),
      ...(e.payment?.receipt ? { receipt: e.payment.receipt, receiptLink: e.payment.receiptLink || '' } : {}),
    };
  }) : [];

  return {
    student: { id: st.id, name: st.name, email: st.email, phone: st.phone, guardian: st.guardian, plan: st.plan, status: st.status, startedAt: st.startedAt },
    others: sids.filter(x => x !== st.id).map(id => ({ id, name: students.find(s => s.id === id)?.name || '' })).filter(x => x.name),
    show, tz: ctx.tz, classes, attendance, fees, pay, certificates, programs, courses,
  };
};

/* ------------------------------------------------------------------ fee payments from the portal */

type ClaimsDoc = { claims: FeeClaim[] };
export const listClaims = async (): Promise<FeeClaim[]> => (await getDoc<ClaimsDoc>(PP.claims))?.data.claims || [];
const updateClaims = (fn: (l: FeeClaim[]) => FeeClaim[]) => mutate<ClaimsDoc>(PP.claims, () => ({ claims: [] }), cur => ({ claims: fn(cur.claims).slice(0, 3000) }));

/** The student's own unpaid month (never another student's: the key must start with their id). */
const myDue = async (sid: string, key: unknown) => {
  const k = String(key || '');
  if (!k.startsWith(`${sid}:`)) throw new HttpError(404, 'Fee not found', 'not_found');
  const d = (await listDues()).dues.find(x => x.key === k && x.studentId === sid);
  if (!d) throw new HttpError(404, 'Fee not found', 'not_found');
  if (d.balance <= 0) throw new HttpError(409, 'This month is already paid.', 'paid');
  return d;
};
const needFees = async () => {
  const [{ settings }, cfg] = await Promise.all([siteCtx(), loadPortalConfig()]);
  if (!portalOn(settings) || !partOn(settings, 'tutoring.fees') || !cfg.portal.show.fees || !cfg.portal.payFees) throw new HttpError(404, 'Not found', 'not_found');
  return settings;
};

/** "I have paid": the student sends the method and transaction ID for a month's fee; the owner checks it. */
export const submitFeeClaim = async (sid: string, body: any) => {
  const settings = await needFees();
  const d = await myDue(sid, body?.key);
  const method = payChoice(await payInfo(settings), body?.method);
  const txId = clean(body?.txId, 40);
  if (txId.length < 4) throw new HttpError(400, 'Enter the transaction ID from your payment message.', 'bad_tx');
  let out: FeeClaim | undefined;
  await updateClaims(list => {
    if (list.some(c => c.key === d.key && c.status === 'pending')) throw new HttpError(409, 'A payment for this month is already waiting to be checked.', 'pending');
    out = { id: hexId('fp'), studentId: sid, name: d.name, key: d.key, month: d.month, amount: d.balance, currency: d.currency, method: method.label, txId, sender: clean(body?.sender, 40), submittedAt: new Date().toISOString(), status: 'pending' };
    return [out, ...list];
  });
  return out!;
};

/** The owner confirms a claim: the payment is recorded on the month (receipt through billing, emailed). */
export const verifyClaim = async (id: string, origin: string, amount?: unknown) => {
  let claim: FeeClaim | undefined;
  const at = new Date().toISOString();
  await updateClaims(list => list.map(c => {
    if (c.id !== id) return c;
    if (c.status !== 'pending') throw new HttpError(409, 'This payment was already handled.', 'handled');
    claim = c;
    return { ...c, status: 'verified', decidedAt: at };
  }));
  if (!claim) throw new HttpError(404, 'Payment not found', 'not_found');
  const amt = Number.isFinite(Number(amount)) && Number(amount) > 0 ? Math.round(Number(amount)) : claim.amount;
  try {
    const r = await recordFeePayment({ studentId: claim.studentId, month: claim.month, amount: amt, method: claim.method, reference: claim.txId, note: claim.sender ? `From ${claim.sender}` : undefined, email: true }, origin);
    let out: FeeClaim | undefined;
    await updateClaims(list => list.map(c => (c.id === id ? (out = { ...c, amount: amt, receipt: r.receipt }) : c)));
    return { claim: out!, receipt: { number: r.receipt, link: r.link } };
  } catch (e) {
    await updateClaims(list => list.map(c => (c.id === id ? { ...claim! } : c))).catch(() => undefined);
    throw e;
  }
};

export const rejectClaim = async (id: string, reason: unknown) => {
  let out: FeeClaim | undefined;
  await updateClaims(list => list.map(c => {
    if (c.id !== id) return c;
    if (c.status !== 'pending') throw new HttpError(409, 'This payment was already handled.', 'handled');
    out = { ...c, status: 'rejected', decidedAt: new Date().toISOString(), reason: clean(reason, 200) };
    return out;
  }));
  if (!out) throw new HttpError(404, 'Payment not found', 'not_found');
  return out;
};

/**
 * "Pay online" for a month's fee (only while a gateway is set up): the month's invoice is issued if it has none yet,
 * and the gateway's 'invoice' payment is recorded on it by the payments area, so the portal and Fees show it paid.
 */
export const feeCheckout = async (sid: string, key: unknown, origin: string) => {
  const settings = await needFees();
  if (!gatewayOn(settings)) return null;
  const d = await myDue(sid, key);
  const invoiceId = await ensureFeeInvoice(sid, d.month);
  const st = (await listStudents()).find(s => s.id === sid)!;
  return startCheckout({
    purpose: 'invoice', refId: invoiceId, amount: d.balance / 10 ** currencyOf(d.currency).decimals, currency: d.currency,
    title: `Tutoring fee ${d.month} — ${st.name}`, customer: { name: st.guardian || st.name, email: st.email, phone: st.phone }, returnUrl: `${origin}/portal#fees`,
  });
};
