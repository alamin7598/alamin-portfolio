import { HttpError } from '../http.js';
import { getDoc, getDocCached } from '../store.js';
import { loadIntegrations } from '../integrations.js';
import { sendMail } from '../mail.js';
import { CERT_NUMBER, CERT_TEMPLATES, T_LANGS, autoCertTargets, certPath, isYmd, l3, type Certificate, type L3 } from '../../../shared/tutoring.js';
import { P, clean, cleanEmail, cleanL3, cleanPhone, loadTutoringSettings, mutate, newId, siteCtx } from './common.js';
import { listRegs, loadProgram, loadProgramIndex } from './programs.js';
import { loadProgramMarks } from './attendance.js';

/**
 * Certificates (Tutoring → Programs and Students): one list with its own counter, both changed in the same
 * compare-and-set write, so a number is never given twice. Each certificate has a public check page
 * (/certificates/<number>) that shows only the name, the program, the date and whether it is valid.
 */
type Doc = { certs: Certificate[]; counters: Record<string, number> };
const empty = (): Doc => ({ certs: [], counters: {} });

export const listCertificates = async (): Promise<Certificate[]> => (await getDoc<Doc>(P.certs))?.data.certs || [];
export const certByNumber = async (number: string, fresh = false): Promise<Certificate | null> => {
  if (!CERT_NUMBER.test(number)) return null;
  const d = fresh ? await getDoc<Doc>(P.certs) : await getDocCached<Doc>(P.certs, 10_000);
  return d?.data.certs.find(c => c.number === number) || null;
};

type IssueInput = { studentName: string; studentId?: string; registrationId?: string; programId?: string; course: L3; issuedOn?: string; hours?: number; sessions?: number; template?: string; lang?: string; email?: string; phone?: string };

/** Issues certificates (several at once for a program). Someone who already has a valid one for the same program is skipped. */
export const issueCertificates = async (items: IssueInput[]): Promise<Certificate[]> => {
  const cfg = await loadTutoringSettings();
  const { today } = await siteCtx();
  const year = today.slice(0, 4);
  const made: Certificate[] = [];
  await mutate<Doc>(P.certs, empty, cur => {
    made.length = 0;
    const certs = [...cur.certs];
    let n = cur.counters[year] || 0;
    for (const x of items.slice(0, 500)) {
      const name = clean(x.studentName, 100);
      const course = cleanL3(x.course, 160);
      if (name.length < 2 || !(course.en || course.bn || course.ar)) throw new HttpError(400, 'A certificate needs the student’s name and the program or course.', 'bad_cert');
      if ((x.registrationId && certs.some(c => c.status === 'valid' && c.registrationId === x.registrationId))
        || (x.studentId && x.programId && certs.some(c => c.status === 'valid' && c.studentId === x.studentId && c.programId === x.programId))) continue;
      n++;
      const cert: Certificate = {
        id: newId('ct'), number: `CERT-${year}-${String(n).padStart(4, '0')}`, status: 'valid', studentName: name, course,
        ...(x.studentId ? { studentId: clean(x.studentId, 40) } : {}), ...(x.registrationId ? { registrationId: clean(x.registrationId, 40) } : {}), ...(x.programId ? { programId: clean(x.programId, 40) } : {}),
        issuedOn: isYmd(x.issuedOn) ? x.issuedOn : today, hours: Math.max(0, Math.min(10_000, Math.round(Number(x.hours) || 0))), sessions: Math.max(0, Math.min(1000, Math.round(Number(x.sessions) || 0))),
        template: CERT_TEMPLATES.includes(x.template as any) ? x.template as Certificate['template'] : cfg.certificates.template,
        lang: T_LANGS.includes(x.lang as any) ? x.lang as Certificate['lang'] : cfg.certificates.lang,
        ...(cleanEmail(x.email) ? { email: cleanEmail(x.email) } : {}), ...(cleanPhone(x.phone) ? { phone: cleanPhone(x.phone) } : {}),
        createdAt: new Date().toISOString(),
      };
      certs.unshift(cert);
      made.push(cert);
    }
    return { certs: certs.slice(0, 20_000), counters: { ...cur.counters, [year]: n } };
  });
  return made;
};

export const revokeCertificate = async (id: string, reason: unknown) => {
  const r = clean(reason, 200);
  let out: Certificate | undefined;
  await mutate<Doc>(P.certs, empty, cur => ({
    ...cur, certs: cur.certs.map(c => (c.id === id ? (out = { ...c, status: c.status === 'revoked' ? 'valid' : 'revoked', ...(c.status === 'revoked' ? { revokedAt: undefined, revokeReason: undefined } : { revokedAt: new Date().toISOString(), revokeReason: r }) }) : c)),
  }));
  if (!out) throw new HttpError(404, 'Certificate not found', 'not_found');
  return out;
};

/** Certificates for a program's registrants (manual "Issue"), with the hours and sessions of the program. */
export const issueForProgram = async (programId: string, regIds: unknown) => {
  const p = await loadProgram(programId);
  if (!p) throw new HttpError(404, 'Program not found', 'not_found');
  const regs = await listRegs(programId);
  const ids = new Set((Array.isArray(regIds) ? regIds : []).map(String));
  const hours = p.certificate.hours || Math.round(p.sessions.reduce((a, s) => a + s.minutes, 0) / 60);
  return issueCertificates(regs.filter(r => ids.has(r.id)).map(r => ({
    studentName: r.name, registrationId: r.id, programId: p.id, studentId: r.studentId, course: p.title, hours, sessions: p.sessions.length, lang: r.lang, email: r.email, phone: r.phone,
  })));
};

/** Programs set to "automatic": once they have ended, everyone whose attendance reached the threshold gets one (runs with the daily reminders and when the program is opened). */
export const autoIssue = async (onlyProgramId?: string) => {
  const cfg = await loadTutoringSettings();
  const index = (await loadProgramIndex()).filter(x => x.status !== 'draft' && (!onlyProgramId || x.id === onlyProgramId) && x.endsAt && Date.parse(x.endsAt) < Date.now());
  if (!index.length) return 0;
  const existing = await listCertificates();
  let made = 0;
  for (const s of index) {
    const p = await loadProgram(s.id);
    if (!p || p.certificate.mode !== 'auto') continue;
    const regs = await listRegs(p.id);
    const marks = await loadProgramMarks(p.id, p.sessions.map(x => x.start.slice(0, 10)).concat(p.sessions.map(x => new Date(Date.parse(x.start) + 86_400_000).toISOString().slice(0, 10))));
    const targets = autoCertTargets(p, regs, marks, existing.filter(c => c.programId === p.id && c.status === 'valid'), cfg.certificates.threshold);
    if (!targets.length) continue;
    made += (await issueForProgram(p.id, targets.map(r => r.id))).length;
  }
  return made;
};

/** Emails the certificate's check link (WhatsApp goes from the dashboard as click-to-chat). */
export const emailCertificate = async (id: string, origin: string) => {
  const c = (await listCertificates()).find(x => x.id === id);
  if (!c) throw new HttpError(404, 'Certificate not found', 'not_found');
  if (!c.email) throw new HttpError(400, 'This certificate has no email address.', 'no_email');
  const ok = await sendMail(await loadIntegrations(), c.email, `Your certificate — ${l3(c.course)}`,
    `<div style="font-family:Arial,sans-serif;max-width:520px;margin:auto;padding:24px;border:1px solid #e5e7eb;border-radius:12px"><h2 style="margin:0 0 8px">Congratulations, ${c.studentName.replace(/[&<>"]/g, '')}!</h2><p>Your certificate for <b>${l3(c.course).replace(/[&<>"]/g, '')}</b> (${c.number}) is ready.</p><p><a href="${origin}${certPath(c.number)}" style="display:inline-block;background:#9333ea;color:#fff;padding:12px 20px;border-radius:8px;text-decoration:none">View and check the certificate</a></p></div>`);
  if (!ok) throw new HttpError(409, 'Email is not set up (Settings → Integrations).', 'no_mail');
  return true;
};
