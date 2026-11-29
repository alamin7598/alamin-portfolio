import { clientIp, HttpError, json, makeThrottle, readBody, type Req, type Res } from '../http.js';
import { isConfigured } from '../store.js';
import { loadSiteDoc } from '../booking.js';
import { isAdmin } from '../auth.js';
import { toMarkdown } from '../agent.js';
import { maintenanceGate, keepPrivate } from '../maintenance.js';
import { ownerAlertOn } from '../notify.js';
import { queueWhatsApp } from '../whatsapp.js';
import { loadIntegrations } from '../integrations.js';
import { sendMail } from '../mail.js';
import { cleanEmail, clean } from '../tutoring/common.js';
import { listStudents } from '../students.js';
import { currencyOf, money } from '../../../shared/billing.js';
import { T_LANGS, l3, type TLang } from '../../../shared/tutoring.js';
import { resumeLesson, lessonsOf } from '../../../shared/portal.js';
import { anyPortal, coursesOn, esc, loadPortalConfig, mailReady, ownerAddress, payInfo } from './common.js';
import { endPortalSession, readPortalSession, requestCode, requirePortalWrite, startPortalSession, useLink, verifyCode } from './access.js';
import {
  canEnterPortal, courseBySlug, courseCheckout, enrolPublic, enrolmentByToken, myEnrolment, publicEnrolment, publishedCourses, recordLesson, submitCoursePayment,
} from './courses.js';
import { feeCheckout, portalView, submitFeeClaim } from './portalData.js';
import { UI } from './ui.js';
import {
  courseListMarkdown, courseMarkdown, courseNotFound, renderCourse, renderCourseList, renderLesson, renderPortal, renderPortalCourse, renderPortalSignIn,
} from './pages.js';

/**
 * Public side of the portal and the courses, served by api/blog.ts through PUBLIC_MODULES (vercel.json rewrites):
 *   GET|HEAD courses[_md]                      /courses, /courses.md
 *   GET|HEAD course[_md]&slug=…[&preview=1]    /courses/<slug>, /courses/<slug>.md  (?e=<token>: the enrolling person's status)
 *   POST     course_enrol | course_pay | course_checkout;  GET course_enrolment&token=…
 *   GET|HEAD portal[&t=…|&e=…][&c=…&l=…]       /portal: sign-in, the student's page, a course, a lesson (never indexed or cached)
 *   GET      portal_me                         the signed-in student's name (the course page's form)
 *   POST     portal_code | portal_login | portal_logout | portal_switch | portal_progress | portal_fee_paid | portal_fee_checkout
 * Courses answer 404 while store.courses is off; the portal while both tutoring.portal and store.courses are off.
 */
export const PORTAL_ACTIONS = ['courses', 'courses_md', 'course', 'course_md', 'course_enrol', 'course_enrolment', 'course_pay', 'course_checkout',
  'portal', 'portal_me', 'portal_code', 'portal_login', 'portal_logout', 'portal_switch', 'portal_progress', 'portal_fee_paid', 'portal_fee_checkout'];

const HTML = 'text/html; charset=utf-8';
const MD = 'text/markdown; charset=utf-8';
const PRIVATE = 'private, no-store';
const send = (res: Res, status: number, type: string, body: string, cache: string, head = false) => {
  res.status(status);
  res.setHeader('Content-Type', type);
  res.setHeader('Cache-Control', cache);
  res.send(head ? '' : body);
};
const redirect = (res: Res, to: string) => { res.status(303); res.setHeader('Location', to); res.setHeader('Cache-Control', PRIVATE); res.send(''); };
const lang = (v: unknown): TLang => (T_LANGS.includes(v as TLang) ? (v as TLang) : 'en');
const lq = (l: TLang, first = true) => (l === 'en' ? '' : `${first ? '?' : '&'}lang=${l}`);

const forms = makeThrottle({ max: 10, windowMs: 60 * 60_000, globalMax: 400, message: 'Too many requests from here. Please try again later.' });
const reads = makeThrottle({ max: 120, windowMs: 60_000, globalMax: 4000 });
const codes = makeThrottle({ max: 6, windowMs: 15 * 60_000, globalMax: 300, message: 'Too many sign-in attempts. Please wait a few minutes.' });
const writes = makeThrottle({ max: 240, windowMs: 10 * 60_000, globalMax: 6000 });

const ENROL_MSG = (l: TLang, status: string, existing: boolean, own: boolean, mailed: boolean) => {
  const u = UI[l];
  if (existing) return u.already;
  if (status === 'pending_payment') return u.okPending;
  return own ? u.okActive : mailed ? u.okEmailed : u.okLater;
};

export const portalRoute = async (req: Req, res: Res, action: string, origin: string, settings: unknown) => {
  const read = req.method === 'GET' || req.method === 'HEAD';
  const head = req.method === 'HEAD';
  const l = lang(req.query.lang);
  const ok = isConfigured();
  const cOn = ok && coursesOn(settings);
  const pOn = ok && anyPortal(settings);

  /* ---------------- public course pages ---------------- */
  if ((action === 'courses' || action === 'courses_md') && read) {
    res.setHeader('Vary', 'Accept');
    const gate = await maintenanceGate(req, res, settings, action === 'courses_md' ? 'md' : 'html');
    if (gate.handled) return;
    if (gate.bypass) keepPrivate(res);
    if (!cOn) return action === 'courses_md' ? send(res, 404, MD, toMarkdown(origin, '/', 'Not found', `See the home page: ${origin}/index.md`), 'no-store', head) : send(res, 404, HTML, courseNotFound(origin, l), 'public, s-maxage=60', head);
    const list = await publishedCourses();
    const cache = gate.bypass ? PRIVATE : 'public, max-age=0, s-maxage=120, stale-while-revalidate=300';
    if (action === 'courses_md') return send(res, 200, MD, courseListMarkdown(list, origin), req.query.neg ? PRIVATE : cache, head);
    return send(res, 200, HTML, renderCourseList(list, origin, l), cache, head);
  }

  if ((action === 'course' || action === 'course_md') && read) {
    res.setHeader('Vary', 'Accept');
    const gate = await maintenanceGate(req, res, settings, action === 'course_md' ? 'md' : 'html');
    if (gate.handled) return;
    if (gate.bypass) keepPrivate(res);
    const slug = String(req.query.slug || '').toLowerCase().slice(0, 80);
    const preview = req.query.preview === '1' && ok && (await isAdmin(req).catch(() => false));
    const c = cOn ? await courseBySlug(slug, { drafts: preview }).catch(() => null) : null;
    if (action === 'course_md') {
      if (!c || c.status !== 'published') return send(res, 404, MD, toMarkdown(origin, '/courses', 'Course not found', `See all courses: ${origin}/courses.md`), 'no-store', head);
      return send(res, 200, MD, courseMarkdown(c, origin), req.query.neg || gate.bypass ? PRIVATE : 'public, max-age=0, s-maxage=120', head);
    }
    if (!c) return send(res, 404, HTML, courseNotFound(origin, l), 'public, s-maxage=60', head);
    if (preview || c.status !== 'published') res.setHeader('X-Robots-Tag', 'noindex, nofollow');
    const cfg = await loadPortalConfig();
    const html = renderCourse(c, origin, l, { preview, pay: !c.free && c.price > 0 ? await payInfo(settings) : null, note: l3(cfg.courses.paymentNote, l) });
    return send(res, 200, HTML, html, preview || req.query.e || gate.bypass ? PRIVATE : 'public, max-age=0, s-maxage=120, stale-while-revalidate=120', head);
  }

  if (action === 'course_enrol' && req.method === 'POST') {
    if (!cOn) throw new HttpError(404, 'This course is not available.', 'not_found');
    forms(clientIp(req));
    const body = await readBody(req, 10_000);
    if (String(body?.website || '').trim()) return json(res, 200, { ok: true, status: 'active', message: UI[lang(body?.lang)].okEmailed });
    if (body?.consent !== true) throw new HttpError(400, 'Please agree to be contacted about this course.', 'no_consent');
    const session = req.headers['x-requested-with'] === 'portal' ? await readPortalSession(req) : null;
    const r = await enrolPublic(String(body?.slug || ''), body, origin, session);
    const own = r.own;
    const mailed = r.enrolment.status === 'active' && !own && !!r.enrolment.email && (await mailReady());
    return json(res, 200, {
      ok: true, status: r.enrolment.status, existing: r.existing, message: ENROL_MSG(r.enrolment.lang, r.enrolment.status, r.existing, own, mailed),
      // The status link only to the person who just made the enrolment (or owns the student record)
      token: !r.existing || own ? r.enrolment.token : '',
    });
  }

  if (action === 'course_enrolment' && read) {
    if (!cOn) throw new HttpError(404, 'Enrolment not found', 'not_found');
    reads(clientIp(req));
    const { enrolment, course } = await enrolmentByToken(req.query.token);
    return json(res, 200, { enrolment: await publicEnrolment(enrolment, course) }, { 'X-Robots-Tag': 'noindex' });
  }

  if (action === 'course_pay' && req.method === 'POST') {
    if (!cOn) throw new HttpError(404, 'Enrolment not found', 'not_found');
    forms(clientIp(req));
    const body = await readBody(req, 10_000);
    await submitCoursePayment(body?.token, body, origin);
    return json(res, 200, { ok: true });
  }

  if (action === 'course_checkout' && req.method === 'POST') {
    if (!cOn) throw new HttpError(404, 'Enrolment not found', 'not_found');
    forms(clientIp(req));
    const body = await readBody(req, 5_000);
    const go = await courseCheckout(body?.token, origin);
    if (!go) throw new HttpError(409, 'Online payment is not available. Please use the payment details above.', 'no_gateway');
    return json(res, 200, { url: go.url });
  }

  /* ---------------- the portal ---------------- */
  if (action === 'portal' && read) {
    res.setHeader('X-Robots-Tag', 'noindex, nofollow');
    res.setHeader('Referrer-Policy', 'no-referrer');
    const gate = await maintenanceGate(req, res, settings, 'html');
    if (gate.handled) return;
    if (!pOn) return send(res, 404, HTML, courseNotFound(origin, l), PRIVATE, head);
    reads(clientIp(req));
    if (req.query.t) {
      const sid = await useLink(req.query.t);
      if (!sid) return send(res, 200, HTML, renderPortalSignIn(origin, l, { codes: await codesOn(), badLink: true }), PRIVATE, head);
      await startPortalSession(res, [sid]);
      return redirect(res, `/portal${lq(l)}`);
    }
    if (req.query.e) {
      const hit = await enrolmentByToken(req.query.e).catch(() => null);
      if (!hit || !(await canEnterPortal(hit.enrolment))) return send(res, 200, HTML, renderPortalSignIn(origin, l, { codes: await codesOn(), badLink: true }), PRIVATE, head);
      await startPortalSession(res, [hit.enrolment.studentId]);
      return redirect(res, `/portal?c=${hit.course.id}${lq(l, false)}`);
    }
    const session = await readPortalSession(req);
    if (!session) return send(res, 200, HTML, renderPortalSignIn(origin, l, { codes: await codesOn() }), PRIVATE, head);
    const cid = String(req.query.c || '');
    if (cid) {
      const hit = cOn ? await myEnrolment(cid, session.sid).catch(() => null) : null;
      if (!hit) return redirect(res, `/portal${lq(l)}`);
      const lid = String(req.query.l || '');
      if (lid) {
        const lesson = lessonsOf(hit.course).find(x => x.id === lid);
        if (!lesson) return redirect(res, `/portal?c=${hit.course.id}${lq(l, false)}`);
        return send(res, 200, HTML, renderLesson(hit.course, hit.enrolment, lesson, origin, l), PRIVATE, head);
      }
      return send(res, 200, HTML, renderPortalCourse(hit.course, hit.enrolment, origin, l, resumeLesson(hit.course, hit.enrolment)?.id || ''), PRIVATE, head);
    }
    const view = await portalView(session.sid, session.sids, origin);
    return send(res, 200, HTML, renderPortal(view, origin, l), PRIVATE, head);
  }

  if (action === 'portal_me' && read) {
    if (!pOn) return json(res, 200, {});
    const s = await readPortalSession(req);
    if (!s) return json(res, 200, {});
    return json(res, 200, { name: (await listStudents()).find(x => x.id === s.sid)?.name || '' });
  }

  if (action === 'portal_code' && req.method === 'POST') {
    if (!pOn || !(await codesOn())) throw new HttpError(404, 'Sign-in by email is not available.', 'not_found');
    codes(clientIp(req));
    const body = await readBody(req, 2_000);
    const email = cleanEmail(body?.email);
    if (!email) throw new HttpError(400, 'Please enter a valid email.', 'bad_email');
    const l2 = lang(body?.lang);
    await requestCode(email, l2).catch(e => { console.error('portal code failed:', e?.message); return false; });
    return json(res, 200, { ok: true, message: UI[l2].codeSent });
  }

  if (action === 'portal_login' && req.method === 'POST') {
    if (!pOn || !(await codesOn())) throw new HttpError(404, 'Sign-in by email is not available.', 'not_found');
    codes(clientIp(req));
    const body = await readBody(req, 2_000);
    const email = cleanEmail(body?.email);
    const code = String(body?.code || '').replace(/\D/g, '').slice(0, 6);
    if (!email || code.length !== 6) throw new HttpError(400, 'That code is wrong or has expired. Ask for a new one.', 'bad_code');
    const sids = await verifyCode(email, code);
    await startPortalSession(res, sids);
    return json(res, 200, { ok: true });
  }

  if (action === 'portal_logout' && req.method === 'POST') {
    if (req.headers['x-requested-with'] !== 'portal') throw new HttpError(403, 'Forbidden', 'csrf');
    endPortalSession(res);
    return json(res, 200, { ok: true });
  }

  if (!pOn && action.startsWith('portal_')) throw new HttpError(404, 'Not found', 'not_found');

  if (action === 'portal_switch' && req.method === 'POST') {
    const s = await requirePortalWrite(req);
    const body = await readBody(req, 1_000);
    if (!s.sids.includes(String(body?.id || ''))) throw new HttpError(404, 'Student not found', 'not_found');
    await startPortalSession(res, s.sids, String(body.id));
    return json(res, 200, { ok: true });
  }

  if (action === 'portal_progress' && req.method === 'POST') {
    if (!cOn) throw new HttpError(404, 'Not found', 'not_found');
    const s = await requirePortalWrite(req);
    writes(clientIp(req));
    const body = await readBody(req, 2_000);
    const r = await recordLesson(String(body?.courseId || ''), s.sid, String(body?.lessonId || ''), typeof body?.done === 'boolean' ? body.done : undefined);
    return json(res, 200, { progress: r.progress, completed: !!r.enrolment.completedAt, certificate: r.enrolment.certNumber || '' });
  }

  if (action === 'portal_fee_paid' && req.method === 'POST') {
    const s = await requirePortalWrite(req);
    forms(clientIp(req));
    const body = await readBody(req, 5_000);
    const claim = await submitFeeClaim(s.sid, body);
    const amount = money(claim.amount, currencyOf(claim.currency));
    queueWhatsApp('owner_payment', { values: [claim.name, amount, `${claim.method} · ${claim.txId}`, `Fee ${claim.month}`] });
    const to = await ownerAddress();
    if (to && await ownerAlertOn('payment', 'email')) void sendMail(await loadIntegrations(), to, `Fee payment to check: ${claim.name} (${claim.month})`,
      `<div style="font-family:Arial,sans-serif;max-width:520px;margin:auto;padding:24px"><h2>Fee payment to check</h2><p><b>${esc(claim.name)}</b> — ${esc(claim.month)}</p><p>${esc(amount)} · ${esc(claim.method)} · Tx <b>${esc(claim.txId)}</b>${claim.sender ? ` from ${esc(claim.sender)}` : ''}</p><p><a href="${esc(origin)}/#admin">Open dashboard → Tutoring → Fees</a></p></div>`);
    return json(res, 200, { ok: true, claim: { id: claim.id, status: claim.status } });
  }

  if (action === 'portal_fee_checkout' && req.method === 'POST') {
    const s = await requirePortalWrite(req);
    forms(clientIp(req));
    const body = await readBody(req, 2_000);
    const go = await feeCheckout(s.sid, clean(body?.key, 40), origin);
    if (!go) throw new HttpError(409, 'Online payment is not available. Please use the payment details below.', 'no_gateway');
    return json(res, 200, { url: go.url });
  }

  throw new HttpError(404, 'Not found', 'not_found');
};

/** Email codes are offered while the setting is on and email is set up. */
const codesOn = async () => (await loadPortalConfig()).portal.emailCodes && (await mailReady());

/** Published courses for the sitemap (none while store.courses is off). The portal is never listed. */
export const courseSitemapUrls = async (origin: string, settings: unknown) => {
  if (!isConfigured() || !coursesOn(settings)) return [];
  const list = await publishedCourses().catch(() => []);
  if (!list.length) return [];
  return [{ loc: `${origin}/courses`, lastmod: list.map(c => c.updatedAt).sort().pop() || new Date().toISOString(), pri: '0.6' },
    ...list.map(c => ({ loc: `${origin}/courses/${c.slug}`, lastmod: c.updatedAt, pri: '0.6', ...(c.cover ? { img: /^https?:/i.test(c.cover) ? c.cover : origin + c.cover } : {}), title: c.title.en || c.title.bn }))];
};
export const courseLlms = async (origin: string, settings: unknown) => {
  if (!isConfigured() || !coursesOn(settings)) return [];
  const list = await publishedCourses().catch(() => []);
  return [...(list.length ? [{ title: 'Online courses', url: `${origin}/courses.md`, about: 'All online courses: lessons, level and fee.' }] : []),
    ...list.map(c => ({ title: c.title.en || c.title.bn || c.slug, url: `${origin}/courses/${c.slug}.md`, about: c.summary.en || 'Online course' }))];
};

/** The MCP tool list_online_courses (api/mcp.ts): published courses only, nothing about learners or lesson content. */
export const coursesForAgents = async (origin: string) => {
  const settings = isConfigured() ? (await loadSiteDoc().catch(() => null))?.data.settings : undefined;
  if (!isConfigured() || !coursesOn(settings)) return { courses: [], note: 'Online courses are not offered on this site.' };
  const list = await publishedCourses();
  return {
    courses: list.map(c => ({
      title: c.title.en || c.title.bn || c.title.ar, summary: c.summary.en || c.summary.bn, level: c.level, language: c.language, lessons: c.lessons, minutes: c.minutes,
      fee: c.free || c.price <= 0 ? 'free' : money(c.price, currencyOf(c.currency)), freePreviewLessons: c.previews, url: `${origin}/courses/${c.slug}`, markdown: `${origin}/courses/${c.slug}.md`,
    })),
    page: `${origin}/courses`,
  };
};
