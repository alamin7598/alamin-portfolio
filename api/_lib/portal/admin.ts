import { HttpError, origin as originOf, type Req } from '../http.js';
import { listStudents } from '../students.js';
import { needPart, partOn, siteCtx } from '../tutoring/common.js';
import { NOTE_SOURCES } from '../notifications.js';
import { loadIntegrations } from '../integrations.js';
import { sendMail } from '../mail.js';
import { T_LANGS, l3, type TLang } from '../../../shared/tutoring.js';
import { anyPortal, coursesOn, esc, loadPortalConfig, mailReady, savePortalConfig } from './common.js';
import { accessInfo, createLink, listAccessInfo, removeLink, revokeAccess } from './access.js';
import {
  addLearner, courseLearners, deleteCourse, issueCourseCertificate, listEnrolments, loadCourseIndex, saveCourse, setEnrolStatus, verifyEnrolPayment,
} from './courses.js';
import { listClaims, rejectClaim, verifyClaim } from './portalData.js';

/**
 * Dashboard actions (api/admin.ts sends every portal_* action here, after the admin check and the CSRF header):
 *   portal_settings / portal_settings_save            Settings → Tutoring → Student portal, Settings → Store → Online courses
 *   portal_access / portal_access_list                a student's portal access (never the link secrets)
 *   portal_link_create / portal_link_email / portal_link_remove / portal_revoke
 *   portal_claims / portal_claim_verify / portal_claim_reject   "I have paid" for fees (Tutoring → Fees)
 *   portal_courses / portal_course / portal_course_save / portal_course_delete
 *   portal_enrol_verify / portal_enrol_status / portal_enrol_add / portal_enrol_cert / portal_enrol_link
 */
const MAIL: Record<TLang, { subject: string; body: string; open: string }> = {
  en: { subject: 'Your student portal', body: 'Your classes, fees, certificates and courses are in your student portal. This link signs you in; please keep it private.', open: 'Open your portal' },
  bn: { subject: 'আপনার শিক্ষার্থী পোর্টাল', body: 'আপনার ক্লাস, ফি, সনদ ও কোর্স আপনার শিক্ষার্থী পোর্টালে। এই লিংকে লগইন হয়; কাউকে দেবেন না।', open: 'পোর্টাল খুলুন' },
  ar: { subject: 'بوابة الطالب', body: 'حصصك ورسومك وشهاداتك ودوراتك في بوابة الطالب. هذا الرابط يُدخلك مباشرة؛ احتفظ به لنفسك.', open: 'افتح بوابتك' },
};

export const portalAction = async (req: Req, action: string, method: string, body: any, query: Record<string, unknown>): Promise<unknown> => {
  const get = method === 'GET' || method === 'HEAD';
  const post = method === 'POST';
  const { settings } = await siteCtx();
  const origin = originOf(req);
  const q = (k: string) => String(query[k] || '');
  const coursesNeeded = () => { if (!coursesOn(settings)) throw new HttpError(404, 'This part is switched off in Settings → Modules.', 'module_off'); };
  const portalNeeded = () => { if (!anyPortal(settings)) throw new HttpError(404, 'This part is switched off in Settings → Modules.', 'module_off'); };
  const lang = (v: unknown): TLang => (T_LANGS.includes(v as TLang) ? (v as TLang) : 'en');

  switch (action) {
    /* ---- settings ---- */
    case 'portal_settings': if (get) { portalNeeded(); return { config: await loadPortalConfig(), mail: await mailReady() }; } break;
    case 'portal_settings_save': if (post) {
      const part = body?.part === 'courses' ? 'courses' : 'portal';
      if (part === 'courses') coursesNeeded(); else needPart(settings, 'tutoring.portal');
      return { config: await savePortalConfig(part, body?.settings) };
    } break;

    /* ---- access ---- */
    case 'portal_access': if (get) { portalNeeded(); return { access: await accessInfo(q('studentId')), mail: await mailReady() }; } break;
    case 'portal_access_list': if (get) { portalNeeded(); return { access: await listAccessInfo() }; } break;
    case 'portal_link_create': if (post) {
      portalNeeded();
      const r = await createLink(String(body?.studentId || ''), origin, 'owner', lang(body?.lang));
      return { url: r!.url, access: await accessInfo(String(body.studentId)) };
    } break;
    case 'portal_link_email': if (post) {
      portalNeeded();
      const st = (await listStudents()).find(s => s.id === body?.studentId);
      if (!st) throw new HttpError(404, 'Student not found', 'not_found');
      if (!st.email) throw new HttpError(400, 'This student has no email address.', 'no_email');
      const l = lang(body?.lang);
      const r = await createLink(st.id, origin, 'owner', l);
      const m = MAIL[l];
      const sent = await sendMail(await loadIntegrations(), st.email, m.subject, `<div dir="${l === 'ar' ? 'rtl' : 'ltr'}" style="font-family:Arial,sans-serif;max-width:520px;margin:auto;padding:24px;border:1px solid #e5e7eb;border-radius:12px">
<h2 style="margin:0 0 8px">${esc(m.subject)}</h2><p>${esc(st.guardian || st.name)},</p><p>${esc(m.body)}</p><p style="margin-top:18px"><a href="${esc(r!.url)}" style="display:inline-block;background:#9333ea;color:#fff;padding:12px 20px;border-radius:8px;text-decoration:none">${esc(m.open)}</a></p></div>`);
      if (!sent) throw new HttpError(409, 'Email is not set up (Settings → Integrations).', 'no_mail');
      return { ok: true, access: await accessInfo(st.id) };
    } break;
    case 'portal_link_remove': if (post) { portalNeeded(); return { access: await removeLink(String(body?.studentId || ''), String(body?.linkId || '')) }; } break;
    case 'portal_revoke': if (post) { portalNeeded(); return { access: await revokeAccess(String(body?.studentId || '')) }; } break;

    /* ---- fee payments sent from the portal ---- */
    case 'portal_claims': if (get) {
      if (!partOn(settings, 'tutoring.portal') || !partOn(settings, 'tutoring.fees')) return { claims: [] };
      return { claims: (await listClaims()).slice(0, 200) };
    } break;
    case 'portal_claim_verify': if (post) { needPart(settings, 'tutoring.fees'); return verifyClaim(String(body?.id || ''), origin, body?.amount); } break;
    case 'portal_claim_reject': if (post) { needPart(settings, 'tutoring.fees'); return { claim: await rejectClaim(String(body?.id || ''), body?.reason) }; } break;

    /* ---- courses ---- */
    case 'portal_courses': if (get) {
      coursesNeeded();
      const list = await loadCourseIndex();
      const counts = Object.fromEntries(await Promise.all(list.map(async c => {
        const e = await listEnrolments(c.id);
        return [c.id, { active: e.filter(x => x.status === 'active').length, pending: e.filter(x => x.status === 'pending_payment').length, toVerify: e.filter(x => x.status === 'pending_payment' && x.payment?.txId && !x.payment.verifiedAt).length, completed: e.filter(x => x.completedAt).length }] as const;
      })));
      return { courses: list.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)), counts, config: (await loadPortalConfig()).courses, certsOn: partOn(settings, 'tutoring.certificates') };
    } break;
    case 'portal_course': if (get) {
      coursesNeeded();
      const r = await courseLearners(q('id'));
      const students = (await listStudents()).map(s => ({ id: s.id, name: s.name, email: s.email, phone: s.phone }));
      return { ...r, students, certsOn: partOn(settings, 'tutoring.certificates') };
    } break;
    case 'portal_course_save': if (post) { coursesNeeded(); return { course: await saveCourse(body?.course) }; } break;
    case 'portal_course_delete': if (post) { coursesNeeded(); await deleteCourse(String(body?.id || '')); return { ok: true }; } break;
    case 'portal_enrol_verify': if (post) { coursesNeeded(); return verifyEnrolPayment(String(body?.courseId || ''), String(body?.id || ''), origin); } break;
    case 'portal_enrol_status': if (post) { coursesNeeded(); return { enrolment: await setEnrolStatus(String(body?.courseId || ''), String(body?.id || ''), body?.status) }; } break;
    case 'portal_enrol_add': if (post) { coursesNeeded(); return { enrolment: await addLearner(String(body?.courseId || ''), body?.learner, origin) }; } break;
    case 'portal_enrol_cert': if (post) {
      coursesNeeded();
      needPart(settings, 'tutoring.certificates');
      return issueCourseCertificate(String(body?.courseId || ''), String(body?.id || ''));
    } break;
    case 'portal_enrol_link': if (post) {
      coursesNeeded();
      const e = (await listEnrolments(String(body?.courseId || ''))).find(x => x.id === body?.id);
      if (!e) throw new HttpError(404, 'Enrolment not found', 'not_found');
      const r = await createLink(e.studentId, origin, 'owner', e.lang);
      return { url: r!.url };
    } break;
  }
  throw new HttpError(404, 'Not found', 'not_found');
};

/* ------------------------------------------------------------------ the dashboard bell */

/** New enrolments, course payments to check and fee payments sent from the portal (each only while its part is on). */
NOTE_SOURCES.push(async (since: string) => {
  const { settings } = await siteCtx();
  const out: Awaited<ReturnType<typeof NOTE_SOURCES[number]>> = [];
  if (coursesOn(settings)) {
    for (const c of (await loadCourseIndex()).slice(0, 100)) {
      const list = await listEnrolments(c.id);
      for (const e of list) {
        if (e.source !== 'manual' && e.createdAt >= since) out.push({ key: `ce:${e.id}`, kind: 'course_enrolment', name: e.name, ref: l3(c.title), page: 'courses', at: e.createdAt });
        if (e.status === 'pending_payment' && e.payment?.txId && !e.payment.verifiedAt && e.payment.submittedAt >= since) {
          out.push({ key: `cp:${e.id}:${e.payment.txId}`, kind: 'course_payment', name: e.name, ref: l3(c.title), page: 'courses', amount: e.payment.amount, currency: e.payment.currency, at: e.payment.submittedAt });
        }
      }
    }
  }
  if (partOn(settings, 'tutoring.portal') && partOn(settings, 'tutoring.fees')) {
    for (const x of (await listClaims()).filter(x => x.status === 'pending' && x.submittedAt >= since)) {
      out.push({ key: `fp:${x.id}`, kind: 'fee_claim', name: x.name, ref: x.month, page: 'fees', amount: x.amount, currency: x.currency, at: x.submittedAt });
    }
  }
  return out;
});
