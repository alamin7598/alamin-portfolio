import { clientIp, HttpError, json, makeThrottle, readBody, type Req, type Res } from '../http.js';
import { isConfigured } from '../store.js';
import { isAdmin } from '../auth.js';
import { loadSettings } from '../booking.js';
import { featureOn } from '../../../shared/features.js';
import { T_LANGS, programPath, seatsTaken, type TLang } from '../../../shared/tutoring.js';
import { toMarkdown } from '../agent.js';
import { loadTutoringSettings } from './common.js';
import { listRegs, programBySlug, publicReg, publishedPrograms, regByToken, registerForProgram, submitRegPayment } from './programs.js';
import { certByNumber } from './certificates.js';
import { programListMarkdown, programMarkdown, programNotFound, regMessage, renderCertificatePage, renderProgram, renderProgramList } from './publicPages.js';

/**
 * Public side of Tutoring, served by api/blog.ts (the one function for server-rendered pages):
 *   GET|HEAD ?action=programs[&lang=]              /programs
 *   GET|HEAD ?action=programs_md                   /programs.md and "Accept: text/markdown"
 *   GET|HEAD ?action=program&slug=…[&lang=][&preview=1]  /programs/<slug>
 *   GET|HEAD ?action=program_md&slug=…             /programs/<slug>.md and "Accept: text/markdown"
 *   POST     ?action=program_register              the registration form
 *   GET      ?action=program_reg&token=…           the registrant's own status (their secret link)
 *   POST     ?action=program_pay                   the registrant submits the transaction ID
 *   GET|HEAD ?action=certificate&n=CERT-…[&print=1]  /certificates/<number> (never indexed)
 * Everything answers 404 while its part (tutoring.programs / tutoring.certificates) is switched off.
 */
const send = (res: Res, status: number, type: string, body: string, cache: string, head = false) => {
  res.status(status);
  res.setHeader('Content-Type', type);
  res.setHeader('Cache-Control', cache);
  res.send(head ? '' : body);
};
const lang = (v: unknown): TLang => (T_LANGS.includes(v as TLang) ? (v as TLang) : 'en');
const registrations = makeThrottle({ max: 8, windowMs: 60 * 60_000, globalMax: 300, message: 'Too many registrations from here. Please try again later.' });
const checks = makeThrottle({ max: 120, windowMs: 60_000, globalMax: 3000 });
const HTML = 'text/html; charset=utf-8';
const MD = 'text/markdown; charset=utf-8';

export const isTutoringAction = (a: string) => a.startsWith('program') || a === 'certificate';

export const tutoringRoute = async (req: Req, res: Res, action: string, origin: string, settings: unknown) => {
  const read = req.method === 'GET' || req.method === 'HEAD';
  const head = req.method === 'HEAD';
  const l = lang(req.query.lang);
  const progOn = isConfigured() && featureOn(settings as any, 'tutoring.programs');

  if ((action === 'programs' || action === 'programs_md') && read) {
    res.setHeader('Vary', 'Accept');
    if (!progOn) return action === 'programs_md' ? send(res, 404, MD, toMarkdown(origin, '/', 'Not found', `See the home page: ${origin}/index.md`), 'no-store', head) : send(res, 404, HTML, programNotFound(origin, l), 'public, s-maxage=60', head);
    const list = await publishedPrograms();
    const cache = 'public, max-age=0, s-maxage=120, stale-while-revalidate=300';
    if (action === 'programs_md') return send(res, 200, MD, programListMarkdown(list, origin), req.query.neg ? 'private, no-store' : cache, head);
    return send(res, 200, HTML, renderProgramList(list, origin, l, (await loadSettings()).timezone), cache, head);
  }

  if ((action === 'program' || action === 'program_md') && read) {
    res.setHeader('Vary', 'Accept');
    const slug = String(req.query.slug || '').toLowerCase();
    const preview = req.query.preview === '1' && isConfigured() && (await isAdmin(req).catch(() => false));
    const p = progOn ? await programBySlug(slug, { drafts: preview }).catch(() => null) : null;
    if (action === 'program_md') {
      if (!p || p.status !== 'published') return send(res, 404, MD, toMarkdown(origin, '/programs', 'Program not found', `See all programs: ${origin}/programs.md`), 'no-store', head);
      return send(res, 200, MD, programMarkdown(p, origin, (await loadSettings()).timezone, seatsTaken(await listRegs(p.id))), req.query.neg ? 'private, no-store' : 'public, max-age=0, s-maxage=120', head);
    }
    if (!p) return send(res, 404, HTML, programNotFound(origin, l), 'public, s-maxage=60', head);
    if (preview || p.status !== 'published') res.setHeader('X-Robots-Tag', 'noindex, nofollow');
    const [regs, s, cfg] = await Promise.all([listRegs(p.id), loadSettings(), loadTutoringSettings()]);
    const html = renderProgram(p, origin, l, { taken: seatsTaken(regs), tz: s.timezone, methods: s.payment.methods.length, settings: cfg, preview });
    // Seats left and the countdown change: shared caches keep it only a minute; a registrant's ?r= link is never shared.
    return send(res, 200, HTML, html, preview || req.query.r ? 'private, no-store' : 'public, max-age=0, s-maxage=60, stale-while-revalidate=60', head);
  }

  if (action === 'program_register' && req.method === 'POST') {
    if (!progOn) throw new HttpError(404, 'This program is not available.', 'not_found');
    registrations(clientIp(req));
    const body = await readBody(req, 20_000);
    if (String(body?.website || '').trim()) return json(res, 200, { ok: true, reg: { status: 'confirmed' }, message: regMessage(lang(body?.lang), 'confirmed', false) });
    if (body?.consent !== true) throw new HttpError(400, 'Please agree to be contacted about this program.', 'no_consent');
    const { reg, existing } = await registerForProgram(String(body?.slug || ''), body, origin);
    return json(res, 200, { ok: true, reg: { status: reg.status }, existing: !!existing, token: existing ? '' : reg.token, message: regMessage(reg.lang, reg.status, !!existing) });
  }

  if (action === 'program_reg' && read) {
    if (!progOn) throw new HttpError(404, 'Registration not found', 'not_found');
    checks(clientIp(req));
    const { reg, program } = await regByToken(req.query.token);
    return json(res, 200, { reg: await publicReg(reg, program), program: { title: program.title, path: programPath(program.slug, reg.lang) } }, { 'X-Robots-Tag': 'noindex' });
  }

  if (action === 'program_pay' && req.method === 'POST') {
    if (!progOn) throw new HttpError(404, 'Registration not found', 'not_found');
    registrations(clientIp(req));
    const body = await readBody(req, 10_000);
    await submitRegPayment(body?.token, body);
    return json(res, 200, { ok: true });
  }

  if (action === 'certificate' && read) {
    res.setHeader('X-Robots-Tag', 'noindex, nofollow');
    const number = String(req.query.n || '').toUpperCase().slice(0, 20);
    if (!isConfigured() || !featureOn(settings as any, 'tutoring.certificates')) return send(res, 404, HTML, programNotFound(origin, l), 'no-store', head);
    checks(clientIp(req));
    const c = await certByNumber(number);
    const cfg = (await loadTutoringSettings()).certificates;
    return send(res, c ? 200 : 404, HTML, renderCertificatePage(c, number, origin, l, cfg, req.query.print === '1'), 'public, max-age=0, s-maxage=60', head);
  }

  throw new HttpError(404, 'Not found', 'not_found');
};

/** Published programs for the sitemap (none while the part is off). */
export const programSitemapUrls = async (origin: string, settings: unknown) => {
  if (!isConfigured() || !featureOn(settings as any, 'tutoring.programs')) return [];
  const list = await publishedPrograms().catch(() => []);
  if (!list.length) return [];
  return [{ loc: `${origin}/programs`, lastmod: list.map(p => p.updatedAt).sort().pop() || new Date().toISOString(), pri: '0.6' },
    ...list.map(p => ({ loc: `${origin}/programs/${p.slug}`, lastmod: p.updatedAt, pri: '0.6', ...(p.cover ? { img: /^https?:/i.test(p.cover) ? p.cover : origin + p.cover } : {}), title: p.title.en || p.title.bn }))];
};
/** The same for llms.txt (shown with the offers). */
export const programLlms = async (origin: string, settings: unknown) => {
  if (!isConfigured() || !featureOn(settings as any, 'tutoring.programs')) return [];
  const list = await publishedPrograms().catch(() => []);
  return list.map(p => ({ title: p.title.en || p.title.bn || p.slug, url: `${origin}/programs/${p.slug}.md`, about: p.summary.en || (p.kind === 'seminar' ? 'Seminar' : 'Course') }));
};
