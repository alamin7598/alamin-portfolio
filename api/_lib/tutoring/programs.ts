import { randomBytes } from 'node:crypto';
import { HttpError } from '../http.js';
import { deleteDoc, getDoc, getDocCached, putDoc } from '../store.js';
import { safeEqual } from '../auth.js';
import { loadIntegrations } from '../integrations.js';
import { createMeeting, deleteMeeting } from '../meet.js';
import { sendMail, fmtWhen } from '../mail.js';
import { queueWhatsApp } from '../whatsapp.js';
import { releasePromo, takePromo } from '../promo.js';
import { saveLanding } from '../landing.js';
import { loadSettings } from '../booking.js';
import { bookingMethod, type AppointmentType, type Booking } from '../../../shared/appointments.js';
import { currencyOf, money, DEFAULT_CURRENCIES } from '../../../shared/billing.js';
import {
  LOCATION_MODES, PROGRAM_SLUG, T_LANGS, enrolState, seatsLeft, l3, priceIn, programPath, programStart, regEffective, seatsTaken, slugify, sortedSessions, summarizeProgram,
  type Program, type ProgramSummary, type Registration, type TLang,
} from '../../../shared/tutoring.js';
import { P, clean, cleanEmail, cleanL3, cleanPhone, cleanText, isoOrEmpty, loadTutoringSettings, mutate, newId, okImage, partOn, siteCtx } from './common.js';
import { upsertEnquiry } from './enquiries.js';
import { clientFor, invoiceWithPayment } from './money.js';
import { listStudents } from '../students.js';

/**
 * Programs & seminars (Tutoring): free or paid course batches and online seminars with an enrolment window, seats and
 * a waitlist, a public page (/programs/<slug>, api/_lib/tutoring/programPage.ts) and registrations.
 *   tutoring/programs/index.json      summaries (list pages, sitemap)
 *   tutoring/programs/<id>.json       the program
 *   tutoring/registrations/<id>.json  its registrations (seats are checked inside the compare-and-set write)
 */
type Index = { programs: ProgramSummary[] };
type Regs = { regs: Registration[] };
const ID = /^pg_[a-f0-9]{12}$/;
const REG_ID = /^rg_[a-f0-9]{12}$/;
const MAX_PROGRAMS = 300;
const MAX_REGS = 5000;

export const loadProgramIndex = async (): Promise<ProgramSummary[]> => (await getDoc<Index>(P.programIndex))?.data.programs || [];
export const loadProgram = async (id: string): Promise<Program | null> => (ID.test(id) ? (await getDoc<Program>(P.program(id)))?.data ?? null : null);
const updateIndex = (fn: (list: ProgramSummary[]) => ProgramSummary[]) => mutate<Index>(P.programIndex, () => ({ programs: [] }), cur => ({ programs: fn(cur.programs) }));

/** Published programs, newest start first (public pages read a short-cached copy). */
export const publishedPrograms = async (fresh = false) => {
  const list = fresh ? await loadProgramIndex() : (await getDocCached<Index>(P.programIndex, 15_000))?.data.programs || [];
  return list.filter(p => p.status === 'published').sort((a, b) => (b.startsAt || '').localeCompare(a.startsAt || ''));
};
export const programBySlug = async (slug: string, opts: { drafts?: boolean } = {}) => {
  const hit = (await loadProgramIndex()).find(p => p.slug === slug && (opts.drafts || p.status === 'published'));
  return hit ? loadProgram(hit.id) : null;
};

/* ------------------------------------------------------------------ editing */

const int = (v: unknown, lo: number, hi: number, d = 0) => { const n = Number(v); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, Math.round(n))) : d; };
const rowId = (v: unknown, prefix: string) => (/^[a-z0-9_-]{1,24}$/i.test(String(v || '')) ? String(v) : `${prefix}${randomBytes(4).toString('hex')}`);

export const sanitizeProgram = (input: any, defaults: { seats: number; waitlist: boolean }): Omit<Program, 'id' | 'createdAt' | 'updatedAt' | 'publishedAt'> => {
  const cover = okImage(input?.cover);
  if (clean(input?.cover, 500) && !cover) throw new HttpError(400, 'The cover must be an uploaded photo or an https link.', 'bad_image');
  const codes = DEFAULT_CURRENCIES.map(c => c.code);
  const prices = (Array.isArray(input?.prices) ? input.prices : []).slice(0, 6)
    .map((x: any) => ({ currency: String(x?.currency || '').toUpperCase(), amount: int(x?.amount, 0, 1e12) }))
    .filter((x: any, i: number, a: any[]) => /^[A-Z]{3}$/.test(x.currency) && (codes.includes(x.currency) || x.currency.length === 3) && x.amount > 0 && a.findIndex(y => y.currency === x.currency) === i);
  const loc = input?.location || {};
  const link = clean(loc.link, 400);
  const sessions = (Array.isArray(input?.sessions) ? input.sessions : []).slice(0, 120)
    .map((x: any) => ({
      id: rowId(x?.id, 's'), start: isoOrEmpty(x?.start), minutes: int(x?.minutes, 10, 600, 60), title: cleanL3(x?.title, 120),
      ...(x?.meeting?.joinUrl && /^https?:\/\//i.test(x.meeting.joinUrl) ? { meeting: { joinUrl: clean(x.meeting.joinUrl, 400), hostUrl: clean(x.meeting.hostUrl, 600), externalId: clean(x.meeting.externalId, 200) } } : {}),
    }))
    .filter((x: any) => x.start);
  const free = input?.free === true || !prices.length;
  const cert = input?.certificate || {};
  const p = {
    slug: slugify(clean(input?.slug, 80)),
    status: (['draft', 'published', 'archived'].includes(input?.status) ? input.status : 'draft') as Program['status'],
    kind: (input?.kind === 'seminar' ? 'seminar' : 'course') as Program['kind'],
    title: cleanL3(input?.title, 140),
    summary: cleanL3(input?.summary, 300),
    description: cleanL3(input?.description, 8000, true),
    teacher: cleanL3(input?.teacher, 80),
    free,
    prices: free ? [] : prices,
    promo: !free && input?.promo !== false,
    opensAt: isoOrEmpty(input?.opensAt),
    closesAt: isoOrEmpty(input?.closesAt),
    sessions: sortedSessions({ sessions }),
    seats: int(input?.seats, 0, 100_000, defaults.seats),
    waitlist: input?.waitlist === undefined ? defaults.waitlist : !!input.waitlist,
    location: { mode: LOCATION_MODES.includes(loc.mode) ? loc.mode : 'link', link: /^https?:\/\//i.test(link) ? link : '', address: cleanL3(loc.address, 300, true) },
    cover,
    faq: (Array.isArray(input?.faq) ? input.faq : []).slice(0, 20).map((f: any) => ({ id: rowId(f?.id, 'f'), q: cleanL3(f?.q, 200), a: cleanL3(f?.a, 1500, true) }))
      .filter((f: any) => [f.q, f.a].some(x => x.en || x.bn || x.ar)),
    community: !!input?.community,
    certificate: { mode: (['off', 'manual', 'auto'].includes(cert.mode) ? cert.mode : 'off') as Program['certificate']['mode'], threshold: int(cert.threshold, 0, 100, 0), hours: int(cert.hours, 0, 10_000, 0) },
  };
  if (p.opensAt && p.closesAt && p.opensAt >= p.closesAt) throw new HttpError(400, 'Enrolment must open before it closes.', 'bad_window');
  return p;
};

/** A meeting per session for Google Meet / Zoom (only when that service is connected; nothing is made otherwise). */
const makeMeetings = async (p: Program) => {
  if (p.location.mode !== 'meet' && p.location.mode !== 'zoom') return { program: p, made: 0, error: '' };
  const i = await loadIntegrations();
  const ready = p.location.mode === 'meet' ? !!i.google?.refreshToken : !!(i.zoom?.accountId && i.zoom.clientId && i.zoom.clientSecret);
  if (!ready) return { program: p, made: 0, error: p.location.mode === 'meet' ? 'Google is not connected (Settings → Integrations).' : 'Zoom is not set up (Settings → Integrations).' };
  let made = 0;
  let error = '';
  const sessions = [];
  for (const sx of p.sessions) {
    if (sx.meeting?.joinUrl || Date.parse(sx.start) < Date.now() - 3600_000) { sessions.push(sx); continue; }
    const type: AppointmentType = { id: p.slug.slice(0, 20) || 'program', active: true, title: { en: `${l3(p.title)}${sx.title.en ? ` — ${sx.title.en}` : ''}`, bn: '' }, desc: { en: '', bn: '' }, duration: sx.minutes, price: 0, provider: p.location.mode === 'meet' ? 'google_meet' : 'zoom', staticLink: '', color: '#d946ef' };
    const fake = { id: `${p.id}-${sx.id}`, status: 'pending_payment', name: l3(p.title), email: '', phone: '', notes: 'Program session', start: sx.start, end: new Date(Date.parse(sx.start) + sx.minutes * 60_000).toISOString() } as unknown as Booking;
    const m = await createMeeting(type, fake, i);
    if (m.fallback) { error = m.error; if (m.externalId) await deleteMeeting(m, i).catch(() => false); sessions.push(sx); continue; }
    made++;
    sessions.push({ ...sx, meeting: { joinUrl: m.joinUrl, hostUrl: m.hostUrl, externalId: m.externalId } });
  }
  return { program: { ...p, sessions }, made, error };
};

export const saveProgram = async (input: any): Promise<{ program: Program; meetings: { made: number; error: string } }> => {
  const cfg = await loadTutoringSettings();
  const now = new Date().toISOString();
  const existing = input?.id ? await loadProgram(String(input.id)) : null;
  if (input?.id && !existing) throw new HttpError(404, 'Program not found', 'not_found');
  const clean_ = sanitizeProgram(input, cfg.programs);
  if (!clean_.title.en && !clean_.title.bn && !clean_.title.ar) throw new HttpError(400, 'Write a title first.', 'no_title');
  if (clean_.status === 'published' && !clean_.sessions.length) throw new HttpError(400, 'Add at least one session (date and time) before publishing.', 'no_sessions');
  const index = await loadProgramIndex();
  if (!existing && index.length >= MAX_PROGRAMS) throw new HttpError(400, 'Too many programs. Archive or delete old ones first.', 'too_many');
  const taken = new Set(index.filter(x => x.id !== existing?.id).map(x => x.slug));
  let slug = clean_.slug || slugify(clean_.title.en) || existing?.slug || 'program';
  if (!PROGRAM_SLUG.test(slug)) slug = 'program';
  for (let k = 2, base = slug; taken.has(slug); k++) slug = `${base.slice(0, 54)}-${k}`;
  // Sessions keep the meeting made for them earlier (the form may not send it back).
  const sessions = clean_.sessions.map(sx => ({ ...sx, meeting: sx.meeting || existing?.sessions.find(o => o.id === sx.id && o.start === sx.start)?.meeting }));
  let program: Program = {
    ...clean_, sessions: sessions.map(({ meeting, ...rest }) => (meeting ? { ...rest, meeting } : rest)), slug,
    id: existing?.id || newId('pg'), createdAt: existing?.createdAt || now, updatedAt: now,
    ...(existing?.publishedAt || clean_.status === 'published' ? { publishedAt: existing?.publishedAt || now } : {}),
  };
  const m = await makeMeetings(program);
  program = m.program;
  if (JSON.stringify(program).length > 400_000) throw new HttpError(413, 'This program is too large.', 'too_large');
  await putDoc(P.program(program.id), program);
  await updateIndex(list => [...list.filter(x => x.id !== program.id), summarizeProgram(program)]);
  return { program, meetings: { made: m.made, error: m.error } };
};

export const deleteProgram = async (id: string) => {
  const p = await loadProgram(id);
  if (!p) throw new HttpError(404, 'Program not found', 'not_found');
  if ((await listRegs(id)).some(r => regEffective(r).status !== 'cancelled')) throw new HttpError(409, 'This program has registrations. Archive it instead.', 'has_regs');
  await updateIndex(list => list.filter(x => x.id !== id));
  const i = await loadIntegrations();
  for (const sx of p.sessions) if (sx.meeting?.externalId) await deleteMeeting({ provider: p.location.mode === 'meet' ? 'google_meet' : 'zoom', joinUrl: '', hostUrl: '', externalId: sx.meeting.externalId, fallback: false, error: '' }, i).catch(() => false);
  await deleteDoc(P.program(id));
  await deleteDoc(P.regs(id)).catch(() => undefined);
};

/* ------------------------------------------------------------------ registrations */

export const listRegs = async (programId: string): Promise<Registration[]> => (ID.test(programId) ? (await getDoc<Regs>(P.regs(programId)))?.data.regs || [] : []);
const updateRegs = (programId: string, fn: (list: Registration[]) => Registration[]) => mutate<Regs>(P.regs(programId), () => ({ regs: [] }), cur => ({ regs: fn(cur.regs).slice(0, MAX_REGS) }));

/** The join link a confirmed registrant gets: the next session's own meeting, else the program's link. */
export const joinLinkOf = (p: Program, now = Date.now()) => {
  const next = sortedSessions(p).find(sx => Date.parse(sx.start) + sx.minutes * 60_000 > now) || sortedSessions(p).pop();
  return next?.meeting?.joinUrl || (p.location.mode !== 'in_person' ? p.location.link : '');
};
export const statusLink = (origin: string, p: Program, r: Registration) => `${origin}${programPath(p.slug, r.lang)}${r.lang === 'en' ? '?' : '&'}r=${encodeURIComponent(r.token)}`;

const MAIL: Record<TLang, Record<string, string>> = {
  en: { hello: 'Assalamu alaikum', confirmed: 'Your registration is confirmed', waitlist: 'You are on the waitlist', pending: 'One step left: the payment', starts: 'Starts', where: 'Where', join: 'Join link', status: 'Your registration', pay: 'Pay and submit the transaction ID on your registration page. Your seat is held until', reminder: 'Reminder', soon: 'starts soon', tomorrow: 'starts tomorrow' },
  bn: { hello: 'আসসালামু আলাইকুম', confirmed: 'আপনার রেজিস্ট্রেশন নিশ্চিত হয়েছে', waitlist: 'আপনি অপেক্ষমাণ তালিকায় আছেন', pending: 'শেষ ধাপ: পেমেন্ট', starts: 'শুরু', where: 'কোথায়', join: 'যোগ দেওয়ার লিংক', status: 'আপনার রেজিস্ট্রেশন', pay: 'পেমেন্ট করে রেজিস্ট্রেশন পেজে ট্রানজেকশন আইডি দিন। আপনার আসন সংরক্ষিত থাকবে', reminder: 'মনে করিয়ে দেওয়া', soon: 'শিগগিরই শুরু হচ্ছে', tomorrow: 'আগামীকাল শুরু' },
  ar: { hello: 'السلام عليكم', confirmed: 'تم تأكيد تسجيلك', waitlist: 'أنت على قائمة الانتظار', pending: 'خطوة أخيرة: الدفع', starts: 'يبدأ', where: 'المكان', join: 'رابط الانضمام', status: 'تسجيلك', pay: 'ادفع وأرسل رقم العملية في صفحة تسجيلك. مقعدك محجوز حتى', reminder: 'تذكير', soon: 'يبدأ قريبًا', tomorrow: 'يبدأ غدًا' },
};
const esc = (v: string) => v.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
const whereOf = (p: Program, l: TLang) => (p.location.mode === 'in_person' ? l3(p.location.address, l) : p.location.mode === 'meet' ? 'Google Meet' : p.location.mode === 'zoom' ? 'Zoom' : 'Online');

/** Email + WhatsApp to the registrant (each only when set up). Confirmed ones get the join link. */
export const notifyRegistrant = async (p: Program, r: Registration, origin: string, kind: 'confirmed' | 'waitlist' | 'pending' | 'reminder', when?: string) => {
  const l = r.lang;
  const m = MAIL[l];
  const tz = (await loadSettings()).timezone;
  const start = when || programStart(p);
  const join = r.status === 'confirmed' ? joinLinkOf(p) : '';
  const link = statusLink(origin, p, r);
  const title = l3(p.title, l);
  const head = kind === 'confirmed' ? m.confirmed : kind === 'waitlist' ? m.waitlist : kind === 'pending' ? m.pending : `${m.reminder}: ${title} ${when && Date.parse(when) - Date.now() > 3 * 3600_000 ? m.tomorrow : m.soon}`;
  const rows = [[m.starts, start ? fmtWhen(start, tz, l === 'bn' ? 'bn' : 'en') : '—'], [m.where, whereOf(p, l)], ...(join ? [[m.join, join]] : [])];
  const html = `<div dir="${l === 'ar' ? 'rtl' : 'ltr'}" style="font-family:Arial,sans-serif;max-width:540px;margin:auto;padding:24px;border:1px solid #e5e7eb;border-radius:12px">
<p style="color:#64748b;margin:0 0 4px">${esc(m.hello)} ${esc(r.name)},</p><h2 style="margin:0 0 12px">${esc(head)}</h2><p style="font-weight:bold;margin:0 0 12px">${esc(title)}</p>
<table style="border-collapse:collapse;width:100%">${rows.map(([k, v]) => `<tr><td style="padding:6px 0;color:#64748b">${esc(k)}</td><td style="padding:6px 0">${/^https?:/.test(v) ? `<a href="${esc(v)}">${esc(v)}</a>` : esc(v)}</td></tr>`).join('')}</table>
${kind === 'pending' && r.payment ? `<p>${esc(m.pay)} ${esc(fmtWhen(r.payment.expiresAt, tz))}.</p>` : ''}
<p style="margin-top:18px"><a href="${esc(link)}" style="display:inline-block;background:#9333ea;color:#fff;padding:12px 20px;border-radius:8px;text-decoration:none">${esc(m.status)}</a></p></div>`;
  const i = await loadIntegrations();
  if (r.email) void sendMail(i, r.email, `${head} — ${title}`, html);
  if (r.phone && (kind === 'confirmed' || kind === 'reminder')) {
    queueWhatsApp(kind === 'reminder' ? 'program_reminder' : 'program_registered', { to: r.phone, values: [r.name, l3(p.title), start ? fmtWhen(start, tz) : '—', join || link] });
  }
};

const regThrottle = new Map<string, number>();

/** When an unpaid seat hold lets go: the hold time from now, but never after the program starts (if it has not yet). */
const holdUntil = (p: Program, holdHours: number, now: number) => {
  const start = Date.parse(programStart(p));
  const end = now + Math.max(1, holdHours) * 3600_000;
  return new Date(start > now ? Math.min(start, end) : end).toISOString();
};

/**
 * Gives back the promo uses taken by registrations that ended without a payment (cancelled, or an unpaid hold that
 * ran out), each once: the registration's promo is marked given back in the same compare-and-set write first.
 */
const givePromosBack = async (programId: string, now = Date.now()) => {
  const ended = (x: Registration) => !!x.payment?.promo?.taken && !x.payment.verifiedAt && regEffective(x, now).status === 'cancelled';
  if (!(await listRegs(programId)).some(ended)) return 0;
  let back: { code: string; off: number; currency: string }[] = [];
  await updateRegs(programId, list => {
    back = [];
    return list.map(x => {
      if (!ended(x)) return x;
      const pay = x.payment!;
      back.push({ code: pay.promo!.code, off: pay.promo!.off, currency: pay.currency });
      return { ...x, payment: { ...pay, promo: { code: pay.promo!.code, off: pay.promo!.off } } };
    });
  });
  for (const b of back) await releasePromo(b.code, b.off, b.currency, 'invoices').catch(e => console.error('promo release failed:', e?.message));
  return back.length;
};

/**
 * Lapsed holds' promo uses, for one program (before a registration) or for every program that has not long ended
 * (the tutoring reminders run, api/_lib/tutoring/reminders.ts).
 */
export const releaseLapsedPromos = async (programId?: string, now = Date.now()) => {
  if (programId) return givePromosBack(programId, now);
  let n = 0;
  for (const s of await loadProgramIndex()) {
    if (s.endsAt && Date.parse(s.endsAt) < now - 30 * 86_400_000) continue;
    n += await givePromosBack(s.id, now).catch(e => { console.error('promo release failed:', e?.message); return 0; });
  }
  return n;
};

/**
 * Public registration (/programs/<slug>). Seats and the waitlist are decided inside the compare-and-set write of the
 * registrations document, so two people can never take the last seat. A paid program holds the seat as
 * "awaiting payment" until the owner verifies the transaction; an unpaid hold lets go after the hold time.
 */
export const registerForProgram = async (slug: string, body: any, origin: string): Promise<{ reg: Registration; program: Program; existing?: boolean }> => {
  const { settings } = await siteCtx();
  if (!partOn(settings, 'tutoring.programs')) throw new HttpError(404, 'This program is not available.', 'not_found');
  const p = await programBySlug(slug);
  if (!p) throw new HttpError(404, 'This program is not available.', 'not_found');
  const name = clean(body?.name, 80);
  const email = cleanEmail(body?.email);
  const phone = cleanPhone(body?.phone);
  if (name.length < 2) throw new HttpError(400, 'Please enter your name.', 'bad_name');
  if (!email) throw new HttpError(400, 'Please enter a valid email.', 'bad_email');
  if (phone.replace(/\D/g, '').length < 6) throw new HttpError(400, 'Please enter your WhatsApp or phone number.', 'bad_phone');
  const lang: TLang = T_LANGS.includes(body?.lang) ? body.lang : 'en';
  const cfg = await loadTutoringSettings();
  const price = priceIn(p, String(body?.currency || ''));
  let amount = price?.amount || 0;
  // Holds that ran out unpaid give their promo uses back first, so a freed use can be taken now.
  await releaseLapsedPromos(p.id).catch(e => console.error('program promo release failed:', e?.message));
  // A promo code: one use is taken now (compare-and-set in api/_lib/promo.ts, so a limited code cannot be shared by
  // more people than it allows, and a 100% code that confirms at once is counted too). It is given back below when
  // the registration is not made, and later when it is cancelled or its unpaid hold runs out (releaseLapsedPromos).
  let promo: { code: string; off: number; taken: true } | undefined;
  if (price && p.promo && clean(body?.promo, 40)) {
    const r = await takePromo(body.promo, { kind: 'invoice', currency: price.currency, lines: [{ amount: price.amount }] }, 'invoices', 'program');
    promo = { code: r.code, off: Math.min(price.amount, r.off), taken: true };
    amount = price.amount - promo.off;
  }
  const giveBack = () => (promo ? releasePromo(promo.code, promo.off, price!.currency, 'invoices').catch(e => console.error('promo release failed:', e?.message)) : undefined);
  const paid = !!price && amount > 0;
  const now = Date.now();
  const id = newId('rg');
  let out: Registration | undefined;
  let existing = false;
  try {
    await updateRegs(p.id, list => {
      existing = false;
      const live = list.map(x => regEffective(x, now));
      const dup = live.find(x => x.email === email && x.status !== 'cancelled');
      if (dup) { out = dup; existing = true; return list; }
      const state = enrolState(p, seatsTaken(list, now), now);
      if (state === 'not_open') throw new HttpError(409, 'Registration has not opened yet.', 'not_open');
      if (state === 'closed') throw new HttpError(409, 'Registration is closed.', 'closed');
      if (state === 'full') throw new HttpError(409, 'All seats are taken.', 'full');
      const status: Registration['status'] = state === 'waitlist' ? 'waitlist' : paid ? 'pending_payment' : 'confirmed';
      out = {
        id, token: `${p.id}.${id}.${randomBytes(18).toString('base64url')}`, programId: p.id, name, email, phone, guardian: clean(body?.guardian, 80),
        note: cleanText(body?.note, 600), lang, status, createdAt: new Date(now).toISOString(),
        ...(price ? { payment: {
          currency: price.currency, amount, listAmount: price.amount, ...(promo ? { promo } : {}), method: '', txId: '', sender: '', submittedAt: '', verifiedAt: '',
          expiresAt: status === 'pending_payment' ? holdUntil(p, cfg.programs.holdHours, now) : '',
        } } : {}),
      };
      return [...list, out];
    });
  } catch (e) {
    await giveBack();
    throw e;
  }
  const reg = out!;
  if (existing) { await giveBack(); return { reg, program: p, existing: true }; }
  // The person becomes an enquiry (unless they are already a student), so the owner can follow up and enrol them.
  const students = await listStudents().catch(() => []);
  const student = students.find(s => s.email === email);
  if (partOn(settings, 'tutoring.enquiries') && !student) {
    const e = await upsertEnquiry({ name, email, phone, guardian: reg.guardian, source: 'program', sourceRef: p.id, sourceTitle: l3(p.title), plan: '', trialAt: '', notes: reg.note }).catch(() => null);
    if (e) await updateRegs(p.id, list => list.map(x => (x.id === reg.id ? { ...x, enquiryId: e.id } : x))).catch(() => undefined);
  } else if (student) await updateRegs(p.id, list => list.map(x => (x.id === reg.id ? { ...x, studentId: student.id } : x))).catch(() => undefined);
  await notifyRegistrant(p, reg, origin, reg.status === 'confirmed' ? 'confirmed' : reg.status === 'waitlist' ? 'waitlist' : 'pending').catch(() => undefined);
  return { reg, program: p };
};

export const regByToken = async (tok: unknown): Promise<{ reg: Registration; program: Program }> => {
  const [pid, rid] = String(tok || '').split('.');
  if (!ID.test(pid || '') || !REG_ID.test(rid || '')) throw new HttpError(404, 'Registration not found', 'not_found');
  const r = (await listRegs(pid)).find(x => x.id === rid);
  if (!r || !safeEqual(r.token, String(tok))) throw new HttpError(404, 'Registration not found', 'not_found');
  const program = await loadProgram(pid);
  if (!program) throw new HttpError(404, 'Registration not found', 'not_found');
  return { reg: regEffective(r), program };
};

/** What the registrant sees on their own link: never the owner's notes or other people. */
export const publicReg = async (reg: Registration, p: Program) => {
  const s = await loadSettings();
  return {
    status: reg.status, name: reg.name, createdAt: reg.createdAt,
    join: reg.status === 'confirmed' ? joinLinkOf(p) : '',
    ...(reg.payment ? { payment: {
      amount: money(reg.payment.amount, currencyOf(reg.payment.currency)), method: reg.payment.method, txId: reg.payment.txId, submittedAt: reg.payment.submittedAt,
      verifiedAt: reg.payment.verifiedAt, expiresAt: reg.payment.expiresAt, receipt: reg.payment.receipt || '',
      methods: reg.status === 'pending_payment' ? s.payment.methods.filter(bookingMethod).map(m => ({ id: m.id, label: m.label, account: m.account, instructions: m.instructions })) : [],
    } } : {}),
  };
};

/** The registrant submits their transaction ID; the owner verifies it in the dashboard. */
export const submitRegPayment = async (tok: unknown, body: any) => {
  const { reg, program } = await regByToken(tok);
  if (reg.status !== 'pending_payment' || !reg.payment) throw new HttpError(409, 'This registration is not waiting for a payment.', 'not_pending');
  const s = await loadSettings();
  const method = s.payment.methods.find(m => m.id === body?.method && bookingMethod(m));
  const txId = clean(body?.txId, 40);
  if (!method) throw new HttpError(400, 'Choose how you paid.', 'bad_method');
  if (txId.length < 4) throw new HttpError(400, 'Enter the transaction ID from your payment message.', 'bad_tx');
  let out: Registration | undefined;
  await updateRegs(program.id, list => list.map(x => {
    if (x.id !== reg.id) return x;
    const cur = regEffective(x);
    if (cur.status !== 'pending_payment' || !cur.payment) throw new HttpError(409, 'This registration is not waiting for a payment.', 'not_pending');
    // The seat stays held until the program starts while the owner checks the payment.
    out = { ...x, payment: { ...x.payment!, method: method.label, txId, sender: clean(body?.sender, 40), submittedAt: new Date().toISOString(), expiresAt: programStart(program) || x.payment!.expiresAt } };
    return out;
  }));
  queueWhatsApp('owner_payment', { values: [reg.name, money(reg.payment.amount, currencyOf(reg.payment.currency)), `${method.label} · ${txId}`, l3(program.title)] });
  return out!;
};

/**
 * A payment the online gateway confirmed (api/_lib/connect): writes how it was paid on a registration that is still
 * waiting for its payment, so verifyRegPayment then makes the receipt with the gateway's transaction.
 */
export const setRegOnlinePayment = async (programId: string, regId: string, method: string, txId: string) => {
  await updateRegs(programId, list => list.map(x => {
    if (x.id !== regId) return x;
    const cur = regEffective(x);
    if (cur.status !== 'pending_payment' || !cur.payment) throw new HttpError(409, 'This registration is not waiting for a payment.', 'not_pending');
    return { ...x, payment: { ...x.payment!, method: clean(method, 60), txId: clean(txId, 40), submittedAt: new Date().toISOString() } };
  }));
};

/* ------------------------------------------------------------------ dashboard actions on registrations */

const findReg = async (programId: string, regId: string) => {
  const p = await loadProgram(programId);
  if (!p) throw new HttpError(404, 'Program not found', 'not_found');
  const r = (await listRegs(programId)).find(x => x.id === regId);
  if (!r) throw new HttpError(404, 'Registration not found', 'not_found');
  return { p, r: regEffective(r) };
};

/** Payment checked: confirmed, an invoice with its receipt is made through billing, and the join link is sent. */
export const verifyRegPayment = async (programId: string, regId: string, origin: string) => {
  const { p, r } = await findReg(programId, regId);
  if (r.status !== 'pending_payment' || !r.payment) throw new HttpError(409, 'This registration is not waiting for a payment.', 'not_pending');
  // Mark first (compare-and-set), so two clicks cannot make two receipts.
  await updateRegs(p.id, list => list.map(x => {
    if (x.id !== r.id) return x;
    if (x.payment?.verifiedAt) throw new HttpError(409, 'Already verified.', 'verified');
    return { ...x, status: 'confirmed', payment: { ...x.payment!, verifiedAt: new Date().toISOString() } };
  }));
  const pay = r.payment;
  let receipt: Awaited<ReturnType<typeof invoiceWithPayment>> | null = null;
  try {
    const client = await clientFor({ name: r.guardian || r.name, email: r.email, phone: r.phone }, pay.currency);
    receipt = await invoiceWithPayment({
      client, currency: pay.currency, title: l3(p.title), ref: r.id, origin, email: true,
      lines: [{ title: `${l3(p.title)} — ${r.name}`, price: pay.listAmount }, ...(pay.promo ? [{ title: `Promo ${pay.promo.code}`, price: -pay.promo.off, promo: pay.promo.code }] : [])],
      payment: { amount: pay.amount, method: pay.method || 'Manual', reference: pay.txId || undefined, note: `Program registration ${r.id}` },
      // The code's use was taken when they registered: the receipt does not count it again
      promosCounted: !!pay.promo?.taken,
    });
  } catch (e) {
    // The receipt could not be made (a currency missing in billing): the registration stays confirmed, the owner is told.
    console.error('program receipt failed:', (e as Error)?.message);
  }
  let out: Registration | undefined;
  await updateRegs(p.id, list => list.map(x => (x.id === r.id ? (out = { ...x, payment: { ...x.payment!, ...(receipt ? { invoiceId: receipt.invoiceId, receipt: receipt.receipt } : {}) } }) : x)));
  await notifyRegistrant(p, out!, origin, 'confirmed').catch(() => undefined);
  return { reg: out!, receipt: receipt ? { number: receipt.receipt, link: receipt.link } : null };
};

/**
 * The owner changes a registration: cancel it, put it on the waitlist, or confirm it. "Give a seat" on a waitlisted
 * registration (status 'confirmed') takes a free seat inside the compare-and-set write, so two people can never get
 * the last seat: a free one is confirmed, a paid one that is not paid yet is held as awaiting payment (like a new
 * registration) and the registrant gets their status and payment link.
 */
export const setRegStatus = async (programId: string, regId: string, status: unknown, origin: string) => {
  if (status !== 'confirmed' && status !== 'cancelled' && status !== 'waitlist') throw new HttpError(400, 'Unknown status', 'bad_status');
  const { p, r } = await findReg(programId, regId);
  const promote = status === 'confirmed' && r.status === 'waitlist';
  const unpaid = !!r.payment && !r.payment.verifiedAt && r.payment.amount > 0;
  if (status === 'confirmed' && unpaid && !promote) throw new HttpError(409, 'Verify the payment first.', 'unpaid');
  const hold = promote && unpaid ? (await loadTutoringSettings()).programs.holdHours : 0;
  const now = Date.now();
  let out: Registration | undefined;
  await updateRegs(p.id, list => {
    if (promote) {
      const cur = list.find(x => x.id === r.id);
      if (!cur || regEffective(cur, now).status !== 'waitlist') throw new HttpError(409, 'This registration changed meanwhile. Reload and try again.', 'changed');
      if (seatsLeft(p, list, now) <= 0) throw new HttpError(409, 'No seat is free. Add seats or cancel a registration first.', 'full');
    }
    return list.map(x => {
      if (x.id !== r.id) return x;
      if (promote && unpaid) out = { ...x, status: 'pending_payment', payment: { ...x.payment!, expiresAt: holdUntil(p, hold, now) } };
      else out = { ...x, status, ...(status === 'cancelled' ? { cancelledAt: new Date(now).toISOString() } : {}) };
      return out;
    });
  });
  // Cancelled before paying: the promo use it took goes back
  if (status === 'cancelled') await givePromosBack(p.id).catch(e => console.error('promo release failed:', e?.message));
  if (out!.status === 'pending_payment' && r.status !== 'pending_payment') await notifyRegistrant(p, out!, origin, 'pending').catch(() => undefined);
  else if (status === 'confirmed' && r.status !== 'confirmed') await notifyRegistrant(p, out!, origin, 'confirmed').catch(() => undefined);
  return out!;
};

/** The owner adds someone by hand (a phone call, a walk-in): confirmed straight away. */
export const addRegistrant = async (programId: string, body: any, origin: string) => {
  const p = await loadProgram(programId);
  if (!p) throw new HttpError(404, 'Program not found', 'not_found');
  const name = clean(body?.name, 80);
  if (name.length < 2) throw new HttpError(400, 'Enter the name.', 'bad_name');
  const lang: TLang = T_LANGS.includes(body?.lang) ? body.lang : 'en';
  const reg: Registration = {
    id: newId('rg'), token: '', programId: p.id, name, email: cleanEmail(body?.email), phone: cleanPhone(body?.phone), guardian: clean(body?.guardian, 80),
    note: cleanText(body?.note, 600), lang, status: 'confirmed', createdAt: new Date().toISOString(),
    ...(body?.studentId ? { studentId: clean(body.studentId, 40) } : {}),
  };
  reg.token = `${p.id}.${reg.id}.${randomBytes(18).toString('base64url')}`;
  await updateRegs(p.id, list => {
    if (reg.email && list.some(x => x.email === reg.email && regEffective(x).status !== 'cancelled')) throw new HttpError(409, 'This email is already registered.', 'duplicate');
    return [...list, reg];
  });
  if (body?.notify) await notifyRegistrant(p, reg, origin, 'confirmed').catch(() => undefined);
  return reg;
};

/** CSV of the registrations (Excel opens it; a BOM keeps Bangla and Arabic readable). */
export const regsCsv = (p: Program, regs: Registration[]) => {
  const q = (v: unknown) => { const t = String(v ?? ''); return /[",\n\r]/.test(t) || /^[=+\-@]/.test(t) ? `"${(/^[=+\-@]/.test(t) ? `'${t}` : t).replace(/"/g, '""')}"` : t; };
  const head = ['Name', 'Email', 'Phone', 'Guardian', 'Status', 'Registered', 'Amount', 'Currency', 'Promo', 'Method', 'Transaction', 'Receipt', 'Note'];
  const rows = regs.map(r => regEffective(r)).map(r => [r.name, r.email, r.phone, r.guardian, r.status, r.createdAt.slice(0, 16).replace('T', ' '),
    r.payment ? (r.payment.amount / 100).toFixed(2) : '', r.payment?.currency || '', r.payment?.promo?.code || '', r.payment?.method || '', r.payment?.txId || '', r.payment?.receipt || '', r.note]);
  return '﻿' + [head, ...rows].map(r => r.map(q).join(',')).join('\r\n') + '\r\n';
};

/** "Create landing page": a draft landing page filled from the program, pointing to its registration page. */
export const programLanding = async (programId: string, origin: string) => {
  const p = await loadProgram(programId);
  if (!p) throw new HttpError(404, 'Program not found', 'not_found');
  const path = programPath(p.slug);
  const price = priceIn(p);
  const reg = { en: 'Register now', bn: 'এখনই রেজিস্টার করুন', ar: 'سجّل الآن' };
  return saveLanding({
    status: 'draft', slug: `${p.slug}-offer`.slice(0, 60),
    title: p.title, headline: p.title, subheadline: p.summary, hero: p.cover,
    sections: [
      ...(p.description.en || p.description.bn || p.description.ar ? [{ heading: { en: 'About', bn: 'বিস্তারিত', ar: 'نبذة' }, body: p.description }] : []),
      { heading: reg, body: { en: `[Register for ${l3(p.title)}](${origin}${path})`, bn: `[${l3(p.title, 'bn')} — রেজিস্টার করুন](${origin}${programPath(p.slug, 'bn')})`, ar: `[${l3(p.title, 'ar')} — سجّل الآن](${origin}${programPath(p.slug, 'ar')})` } },
    ],
    offer: price ? { enabled: true, label: p.kind === 'seminar' ? { en: 'Seminar', bn: 'সেমিনার', ar: 'ندوة' } : { en: 'Course', bn: 'কোর্স', ar: 'دورة' }, currency: price.currency, price: price.amount, oldPrice: 0, note: { en: '', bn: '', ar: '' }, deadline: p.closesAt || programStart(p), included: { en: [], bn: [], ar: [] } } : { enabled: false },
    cta: { kind: 'whatsapp', label: reg, bookType: '', waText: { en: `Assalamu alaikum. I would like to join "${l3(p.title)}".`, bn: '', ar: '' }, showWhatsApp: true },
    faq: p.faq, seo: { title: p.title, description: p.summary, image: p.cover },
  });
};
