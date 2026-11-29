import { HttpError, origin as originOf, readBody, type Req } from '../http.js';
import { listBookings, loadSettings } from '../booking.js';
import { listStudents } from '../students.js';
import { loadIntegrations } from '../integrations.js';
import { sendMail } from '../mail.js';
import { bookingCategory } from '../../../shared/appointments.js';
import { addDays, isYm, isYmd, regEffective, seatsTaken, summarize, weekOf } from '../../../shared/tutoring.js';
import { loadTutoringSettings, needPart, saveTutoringSettings, siteCtx } from './common.js';
import { deleteEnquiry, enrollEnquiry, listEnquiries, saveEnquiry, setEnquiryStatus, studentToEnquiry } from './enquiries.js';
import {
  addRegistrant, deleteProgram, listRegs, loadProgram, loadProgramIndex, programLanding, regsCsv, saveProgram, setRegStatus, verifyRegPayment,
} from './programs.js';
import { loadMonth, loadProgramMarks, loadRange, monthSummary, saveMarks } from './attendance.js';
import { feeMessage, lastMonths, listDues, monthTotals, noteReminder, recordFeePayment } from './fees.js';
import { autoIssue, emailCertificate, issueCertificates, issueForProgram, listCertificates, revokeCertificate } from './certificates.js';

/**
 * Dashboard actions of Tutoring (api/admin.ts sends every `tut_*` action here, after the admin check).
 * Each action belongs to a part of the Tutoring module and answers 404 while that part is switched off.
 */
const PART: [RegExp, string][] = [
  [/^tut_(enquir|enroll|student_to_enquiry)/, 'tutoring.enquiries'],
  [/^tut_(program|reg_)/, 'tutoring.programs'],
  [/^tut_(attendance|att_)/, 'tutoring.attendance'],
  [/^tut_schedule/, 'tutoring.schedule'],
  [/^tut_fee/, 'tutoring.fees'],
  [/^tut_cert/, 'tutoring.certificates'],
  [/^tut_settings/, 'tutoring'],
];

export const tutoringAction = async (action: string, req: Req): Promise<unknown> => {
  const get = req.method === 'GET' || req.method === 'HEAD';
  const post = req.method === 'POST';
  const ctx = await siteCtx();
  const part = PART.find(([re]) => re.test(action))?.[1];
  if (!part) throw new HttpError(404, 'Not found', 'not_found');
  needPart(ctx.settings, part);
  const body = post ? await readBody(req, 200_000) : {};
  const q = (k: string) => String(req.query[k] || '');
  const origin = originOf(req);

  switch (action) {
    /* ---- settings ---- */
    case 'tut_settings': if (get) return { settings: await loadTutoringSettings() }; break;
    case 'tut_settings_save': if (post) return { settings: await saveTutoringSettings(body?.settings) }; break;

    /* ---- enquiries ---- */
    case 'tut_enquiries': if (get) return { enquiries: await listEnquiries(), settings: await loadTutoringSettings() }; break;
    case 'tut_enquiry_save': if (post) return { enquiry: await saveEnquiry(body?.enquiry) }; break;
    case 'tut_enquiry_status': if (post) return { enquiry: await setEnquiryStatus(String(body?.id || ''), body?.status) }; break;
    case 'tut_enquiry_delete': if (post) { await deleteEnquiry(String(body?.id || '')); return { ok: true }; } break;
    case 'tut_enroll': if (post) return enrollEnquiry(String(body?.id || ''), body); break;
    case 'tut_student_to_enquiry': if (post) return { enquiry: await studentToEnquiry(String(body?.id || '')) }; break;

    /* ---- programs ---- */
    case 'tut_programs': if (get) {
      const list = await loadProgramIndex();
      const counts = await Promise.all(list.map(async p => {
        const regs = (await listRegs(p.id)).map(r => regEffective(r));
        return [p.id, { taken: seatsTaken(regs), waitlist: regs.filter(r => r.status === 'waitlist').length, toVerify: regs.filter(r => r.status === 'pending_payment' && r.payment?.txId).length }] as const;
      }));
      return { programs: list.sort((a, b) => (b.startsAt || b.updatedAt).localeCompare(a.startsAt || a.updatedAt)), counts: Object.fromEntries(counts), settings: await loadTutoringSettings(), tz: ctx.tz };
    } break;
    case 'tut_program': if (get) {
      const p = await loadProgram(q('id'));
      if (!p) throw new HttpError(404, 'Program not found', 'not_found');
      if (p.certificate.mode === 'auto') await autoIssue(p.id).catch(() => 0);
      const dates = p.sessions.map(x => x.start.slice(0, 10)).flatMap(d => [d, addDays(d, 1)]);
      const [regs, marks, certs] = await Promise.all([listRegs(p.id), loadProgramMarks(p.id, dates), listCertificates()]);
      return { program: p, regs: regs.map(r => regEffective(r)), marks, certs: certs.filter(c => c.programId === p.id), tz: ctx.tz };
    } break;
    case 'tut_program_save': if (post) return saveProgram(body?.program); break;
    case 'tut_program_delete': if (post) { await deleteProgram(String(body?.id || '')); return { ok: true }; } break;
    case 'tut_program_csv': if (get) {
      const p = await loadProgram(q('id'));
      if (!p) throw new HttpError(404, 'Program not found', 'not_found');
      return { name: `${p.slug}-registrations.csv`, csv: regsCsv(p, await listRegs(p.id)) };
    } break;
    case 'tut_program_landing': if (post) return { page: await programLanding(String(body?.id || ''), origin) }; break;
    case 'tut_reg_verify': if (post) return verifyRegPayment(String(body?.programId || ''), String(body?.id || ''), origin); break;
    case 'tut_reg_status': if (post) return { reg: await setRegStatus(String(body?.programId || ''), String(body?.id || ''), body?.status, origin) }; break;
    case 'tut_reg_add': if (post) return { reg: await addRegistrant(String(body?.programId || ''), body?.reg, origin) }; break;

    /* ---- attendance ---- */
    case 'tut_attendance': if (get) {
      const from = isYmd(q('from')) ? q('from') : ctx.today;
      const to = isYmd(q('to')) ? q('to') : from;
      return { marks: await loadRange(from, to), today: ctx.today, tz: ctx.tz, settings: await loadTutoringSettings() };
    } break;
    case 'tut_attendance_save': if (post) return { saved: await saveMarks(body?.marks) }; break;
    case 'tut_attendance_summary': if (get) {
      const month = isYm(q('month')) ? q('month') : ctx.today.slice(0, 7);
      return { month, people: await monthSummary(month), marks: await loadMonth(month), settings: await loadTutoringSettings() };
    } break;
    case 'tut_att_report_email': if (post) {
      const month = isYm(body?.month) ? body.month : ctx.today.slice(0, 7);
      const st = (await listStudents()).find(s => s.id === body?.studentId);
      if (!st?.email) throw new HttpError(400, 'This student has no email address.', 'no_email');
      const marks = (await loadMonth(month)).filter(m => m.personId === st.id);
      const s = summarize(marks);
      const label = new Intl.DateTimeFormat('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${month}-01T00:00:00Z`));
      const rows = marks.sort((a, b) => a.date.localeCompare(b.date)).map(m => `<tr><td style="padding:4px 8px">${m.date}</td><td style="padding:4px 8px">${m.status}${m.makeup ? ' (make-up)' : ''}</td></tr>`).join('');
      const ok = await sendMail(await loadIntegrations(), st.email, `Monthly report — ${st.name} — ${label}`,
        `<div style="font-family:Arial,sans-serif;max-width:540px;margin:auto;padding:24px;border:1px solid #e5e7eb;border-radius:12px"><p>Assalamu alaikum${st.guardian ? ` ${st.guardian.replace(/[<>&"]/g, '')}` : ''},</p><h2 style="margin:0 0 8px">${st.name.replace(/[<>&"]/g, '')} — ${label}</h2>
<p>Classes: <b>${s.total}</b> · Present: <b>${s.present}</b> · Late: <b>${s.late}</b> · Absent: <b>${s.absent}</b> · Excused: <b>${s.excused}</b> · Attendance: <b>${s.rate}%</b></p><table style="border-collapse:collapse">${rows}</table></div>`);
      if (!ok) throw new HttpError(409, 'Email is not set up (Settings → Integrations).', 'no_mail');
      return { ok: true };
    } break;

    /* ---- class schedule: the week's regular classes, booked classes and program sessions ---- */
    case 'tut_schedule': if (get) {
      const days = weekOf(isYmd(q('date')) ? q('date') : ctx.today);
      const s = await loadSettings();
      const [students, bookings, index] = await Promise.all([listStudents(), listBookings().catch(() => []), loadProgramIndex()]);
      const from = Date.parse(`${addDays(days[0], -1)}T00:00:00Z`), to = Date.parse(`${addDays(days[6], 2)}T00:00:00Z`);
      const sessions: { programId: string; title: unknown; sessionId: string; start: string; minutes: number; link: string; regs: number }[] = [];
      for (const ps of index.filter(x => x.status === 'published' && x.startsAt && x.endsAt && Date.parse(x.startsAt) < to && Date.parse(x.endsAt) > from)) {
        const p = await loadProgram(ps.id);
        if (!p) continue;
        const regs = (await listRegs(p.id)).filter(r => regEffective(r).status === 'confirmed').length;
        for (const sx of p.sessions) if (Date.parse(sx.start) >= from && Date.parse(sx.start) < to) sessions.push({ programId: p.id, title: p.title, sessionId: sx.id, start: sx.start, minutes: sx.minutes, link: sx.meeting?.hostUrl || sx.meeting?.joinUrl || p.location.link, regs });
      }
      return {
        days, tz: ctx.tz, today: ctx.today,
        students: students.filter(st => st.schedule?.slots?.length && (st.status === 'active' || st.status === 'enrolled')).map(st => ({ id: st.id, name: st.name, plan: st.plan, phone: st.phone, schedule: st.schedule })),
        bookings: bookings.filter(b => b.status !== 'cancelled' && bookingCategory(b, s.types) === 'tutoring' && Date.parse(b.start) >= from && Date.parse(b.start) < to)
          .map(b => ({ id: b.id, name: b.name, title: b.typeTitle, start: b.start, end: b.end, link: b.meeting.hostUrl || b.meeting.joinUrl, status: b.status })),
        sessions,
      };
    } break;

    /* ---- fees ---- */
    case 'tut_fees': if (get) {
      const r = await listDues();
      return { ...r, totals: monthTotals(r.dues), months: lastMonths(r.today, 6) };
    } break;
    case 'tut_fee_pay': if (post) {
      const out = await recordFeePayment(body, origin);
      return { key: out.key, invoiceId: out.invoiceId, receipt: out.receipt, link: out.link };
    } break;
    case 'tut_fee_note': if (post) { await noteReminder(String(body?.key || ''), String(body?.kind || 'manual')); return { ok: true }; } break;
    case 'tut_fee_email': if (post) {
      const { dues } = await listDues();
      const d = dues.find(x => x.key === body?.key);
      if (!d?.email) throw new HttpError(400, 'This student has no email address.', 'no_email');
      const ok = await sendMail(await loadIntegrations(), d.email, `Fee reminder — ${d.month}`, `<div style="font-family:Arial,sans-serif;max-width:520px;margin:auto;padding:20px">${feeMessage(d).replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]!))}</div>`);
      if (!ok) throw new HttpError(409, 'Email is not set up (Settings → Integrations).', 'no_mail');
      await noteReminder(d.key, 'email');
      return { ok: true };
    } break;

    /* ---- certificates ---- */
    case 'tut_certs': if (get) return { certs: await listCertificates(), settings: (await loadTutoringSettings()).certificates }; break;
    case 'tut_cert_issue': if (post) {
      if (body?.programId && Array.isArray(body?.regIds)) return { certs: await issueForProgram(String(body.programId), body.regIds) };
      const st = body?.studentId ? (await listStudents()).find(s => s.id === body.studentId) : undefined;
      const made = await issueCertificates([{
        studentName: st?.name || String(body?.studentName || ''), studentId: st?.id, course: body?.course, issuedOn: body?.issuedOn, hours: body?.hours, sessions: body?.sessions,
        template: body?.template, lang: body?.lang, email: st?.email || body?.email, phone: st?.phone || body?.phone,
      }]);
      return { certs: made };
    } break;
    case 'tut_cert_revoke': if (post) return { cert: await revokeCertificate(String(body?.id || ''), body?.reason) }; break;
    case 'tut_cert_email': if (post) { await emailCertificate(String(body?.id || ''), origin); return { ok: true }; } break;
  }
  throw new HttpError(404, 'Not found', 'not_found');
};

