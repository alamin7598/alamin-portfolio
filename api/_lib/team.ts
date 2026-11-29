import { randomBytes } from 'node:crypto';
import { ConflictError, createDoc, getDoc, getDocForUpdate, putDoc } from './store.js';
import { HttpError, type Req } from './http.js';
import { audit } from './audit.js';
import { loadSiteDoc } from './booking.js';
import { listIndex, loadConfig } from './billing.js';
import { ownerToday } from './promo.js';
import { notifyWhatsApp, type WaResult } from './whatsapp.js';
import { featureOn, type FeatureSettings } from '../../shared/features.js';
import { addTo, monthsIn, type PerCurrency } from '../../shared/money.js';
import {
  ASSIGNMENT_STATUSES, MEMBER_STATUSES, PAY_TYPES, SOURCE_KINDS, blankAgreement, cleanTeamSettings, isOpen, isOverdue, monthlyPayable,
  nextPayoutNumber, payoutsByMonth, publicMembers, netOf,
  type Assignment, type AssignmentStatus, type Commission, type HoursEntry, type InvoicePaid, type Member, type PayAgreement, type Payout,
  type PublicMember, type SourceKind, type TeamLang, type TeamSettings,
} from '../../shared/team.js';

/**
 * Team: members, assignments, hours, commissions and payouts (Dashboard → Team, Assignments, Pay & payouts).
 *
 * Each collection is one small document under team/ (in the full backup), changed with compare-and-set and
 * retried on a conflict, so two tabs never drop each other's rows. Every change is written to the audit log.
 * Visitors only ever get publicTeam(): name, photo, role and bio of members marked "Show on website" — never a
 * phone number, email, note or pay.
 *
 * Other areas give someone a task with createAssignment() (see its comment) and list a record's tasks with
 * assignmentsFor().
 */
const P = {
  members: 'team/members.json',
  assignments: 'team/assignments.json',
  hours: 'team/hours.json',
  commissions: 'team/commissions.json',
  payouts: 'team/payouts.json',
} as const;
type Coll = keyof typeof P;
type Items<T> = { items: T[] };
const CAP: Record<Coll, number> = { members: 200, assignments: 5000, hours: 10000, commissions: 5000, payouts: 10000 };

const clean = (v: unknown, max: number) => String(typeof v === 'string' || typeof v === 'number' ? v : '').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim().slice(0, max);
const line = (v: unknown, max: number) => clean(v, max).replace(/\s+/g, ' ');
const ymd = (v: unknown) => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && Number.isFinite(Date.parse(`${v}T00:00:00Z`)) ? v : '');
const ym = (v: unknown) => (typeof v === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(v) ? v : '');
const newId = (prefix: string) => `${prefix}_${randomBytes(6).toString('hex')}`;
const idOk = (v: unknown, prefix: string) => typeof v === 'string' && new RegExp(`^${prefix}_[a-f0-9]{12}$`).test(v);
/** Whole minor units, 0 … 1e13. */
const minor = (v: unknown) => { const n = Math.round(Number(v)); return Number.isFinite(n) && n > 0 ? Math.min(n, 1e13) : 0; };
const pct = (v: unknown) => { const n = Math.round(Number(v) * 100) / 100; return Number.isFinite(n) ? Math.min(100, Math.max(0, n)) : 0; };
const photoOk = (v: unknown) => { const s = clean(v, 400); return /^\/api\/gallery\?id=[a-f0-9]{24}$/.test(s) || /^https:\/\/[^\s"'<>]+$/i.test(s) ? s : ''; };
const emailOk = (v: unknown) => { const s = line(v, 120).toLowerCase(); return !s || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s) ? s : null; };
const langOk = (v: unknown): TeamLang => (v === 'bn' || v === 'ar' ? v : 'en');
const tri = (v: any, max: number) => { const en = clean(v?.en, max), bn = clean(v?.bn, max), ar = clean(v?.ar, max); return { en, ...(bn ? { bn } : {}), ...(ar ? { ar } : {}) }; };

const read = async <T>(c: Coll): Promise<T[]> => (await getDoc<Items<T>>(P[c]))?.data.items || [];

/** Read-modify-write one collection with compare-and-set (retried on a conflict). */
const mutate = async <T>(c: Coll, fn: (cur: T[]) => T[]): Promise<T[]> => {
  for (let attempt = 0; attempt < 8; attempt++) {
    const cur = await getDocForUpdate<Items<T>>(P[c]);
    const next = fn(cur?.data.items || []);
    if (next.length > CAP[c]) throw new HttpError(413, 'This list is full. Remove old entries first.', 'too_many');
    try {
      if (cur) await putDoc(P[c], { items: next }, { ifMatch: cur.etag });
      else await createDoc(P[c], { items: next });
      return next;
    } catch (e) {
      if (e instanceof ConflictError) { await new Promise(r => setTimeout(r, 30 + Math.random() * 100)); continue; }
      throw e;
    }
  }
  throw new HttpError(409, 'Busy, please try again.', 'busy');
};

/* ------------------------------------------------------------------ settings */

/** Settings → Team (stored in the site settings as `team`). */
export const loadTeamSettings = async (): Promise<TeamSettings> => cleanTeamSettings((await loadSiteDoc().catch(() => null))?.data.settings?.team);
const siteSettings = async (): Promise<FeatureSettings & Record<string, any>> => (await loadSiteDoc().catch(() => null))?.data.settings || {};
const currencies = async () => { const cfg = await loadConfig(); return { codes: cfg.currencies.map(c => c.code), main: cfg.defaultCurrency, cfg }; };

/* ------------------------------------------------------------------ members */

export const listMembers = () => read<Member>('members');

const cleanPay = (v: any, codes: string[], main: string, prev?: PayAgreement): PayAgreement => {
  const b = prev || blankAgreement(main);
  if (!v || typeof v !== 'object') return b;
  const types = Array.isArray(v.types) ? PAY_TYPES.filter(t => v.types.includes(t)) : b.types;
  const start = ymd(v.contractStart), end = ymd(v.contractEnd);
  if (start && end && start > end) throw new HttpError(400, 'The contract ends before it starts.', 'bad_dates');
  const day = Math.round(Number(v.payoutDay));
  return {
    types,
    currency: codes.includes(v.currency) ? v.currency : codes.includes(b.currency) ? b.currency : main,
    salary: minor(v.salary), hourlyRate: minor(v.hourlyRate), commissionPct: pct(v.commissionPct),
    payoutDay: Number.isFinite(day) && day >= 1 ? Math.min(28, day) : 0,
    contractStart: start, contractEnd: end, note: clean(v.note, 500),
  };
};

export const saveMember = async (req: Req | null, input: any): Promise<Member> => {
  const name = line(input?.name, 80);
  if (name.length < 2) throw new HttpError(400, 'Enter the member’s name.', 'bad_name');
  const email = emailOk(input?.email);
  if (email === null) throw new HttpError(400, 'This email address does not look right.', 'bad_email');
  const { codes, main } = await currencies();
  const id = idOk(input?.id, 'tm') ? input.id : '';
  if (input?.id && !id) throw new HttpError(404, 'Team member not found', 'not_found');
  let saved: Member | null = null;
  let before: Member | null = null;
  await mutate<Member>('members', list => {
    const prev = id ? list.find(m => m.id === id) || null : null;
    if (id && !prev) throw new HttpError(404, 'Team member not found', 'not_found');
    before = prev;
    const now = new Date().toISOString();
    const order = Math.round(Number(input?.order));
    saved = {
      id: prev?.id || newId('tm'),
      name,
      photo: photoOk(input?.photo),
      phone: line(input?.phone, 30),
      email,
      role: line(input?.role, 40),
      skills: [...new Set((Array.isArray(input?.skills) ? input.skills : String(input?.skills || '').split(',')).map((s: unknown) => line(s, 40)).filter(Boolean))].slice(0, 20) as string[],
      status: (MEMBER_STATUSES as readonly string[]).includes(input?.status) ? input.status : prev?.status || 'active',
      notes: clean(input?.notes, 2000),
      startDate: ymd(input?.startDate),
      bio: tri(input?.bio, 400),
      showOnWebsite: input?.showOnWebsite === true,
      order: Number.isFinite(order) ? Math.min(999, Math.max(0, order)) : prev?.order ?? list.length,
      lang: langOk(input?.lang),
      pay: cleanPay(input?.pay, codes, main, prev?.pay),
      createdAt: prev?.createdAt || now,
      updatedAt: now,
    };
    return prev ? list.map(m => (m.id === prev.id ? saved! : m)) : [...list, saved!];
  });
  const s = saved as unknown as Member;
  // Pay terms are kept out of the log's before/after (only that they changed)
  const strip = (m: Member | null) => (m ? { ...m, pay: undefined, payChanged: undefined } : undefined);
  await audit(req, before ? 'team.member_update' : 'team.member_create', {
    entity: 'team_member', id: s.id, summary: s.name, before: strip(before), after: strip(s),
    ...(before && JSON.stringify((before as Member).pay) !== JSON.stringify(s.pay) ? { payChanged: true } : {}),
  });
  return s;
};

/** Members with tasks or payouts on record are not deleted (their history stays): set them to "Left" instead. */
export const deleteMember = async (req: Req | null, id: unknown) => {
  if (!idOk(id, 'tm')) throw new HttpError(404, 'Team member not found', 'not_found');
  const [assignments, payouts] = await Promise.all([read<Assignment>('assignments'), read<Payout>('payouts')]);
  if (assignments.some(a => a.memberId === id) || payouts.some(p => p.memberId === id)) throw new HttpError(409, 'This member has tasks or payouts on record. Set their status to Left instead, so the history stays.', 'has_history');
  let gone: Member | null = null;
  await mutate<Member>('members', list => { gone = list.find(m => m.id === id) || null; if (!gone) throw new HttpError(404, 'Team member not found', 'not_found'); return list.filter(m => m.id !== id); });
  await mutate<HoursEntry>('hours', l => l.filter(h => h.memberId !== id));
  await mutate<Commission>('commissions', l => l.filter(c => c.memberId !== id));
  await audit(req, 'team.member_delete', { entity: 'team_member', id: String(id), summary: (gone as unknown as Member).name });
};

/* ------------------------------------------------------------------ assignments */

export const listAssignments = () => read<Assignment>('assignments');

/** Tasks linked to a record of another area, e.g. assignmentsFor('job', job.id). */
export const assignmentsFor = async (kind: SourceKind, id: string) => (await listAssignments()).filter(a => a.source.kind === kind && a.source.id === id);

const cleanSource = (v: any) => {
  const kind: SourceKind = (SOURCE_KINDS as readonly string[]).includes(v?.kind) ? v.kind : 'other';
  const id = line(v?.id, 80).replace(/[^\w.:-]/g, '');
  return { kind, ...(id ? { id } : {}), label: line(v?.label, 120) };
};

const fmtDue = (due: string, l: TeamLang) => (due ? new Intl.DateTimeFormat(l === 'bn' ? 'bn-BD-u-nu-latn' : l === 'ar' ? 'ar-u-nu-latn' : 'en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${due}T00:00:00Z`)) : '');

/** Automatic WhatsApp message about a task (template "team_assignment"). Does nothing unless it is all set up. */
export const sendAssignmentWhatsApp = async (a: Assignment, m: Member, settings?: FeatureSettings): Promise<WaResult> => {
  if (!featureOn(settings ?? await siteSettings(), 'communication.whatsapp-automation')) return 'off';
  if (!m.phone) return 'no_number';
  return notifyWhatsApp('team_assignment', { to: m.phone, values: [m.name, a.title, fmtDue(a.due, m.lang) || '—', a.details || a.source.label || '—'] });
};

const buildAssignment = (input: any, prev: Assignment | null, members: Member[], codes: string[], createdBy: string): Assignment => {
  const memberId = String(input?.memberId || prev?.memberId || '');
  const member = members.find(m => m.id === memberId);
  if (!member) throw new HttpError(400, 'Choose a team member.', 'bad_member');
  const title = line(input?.title, 160);
  if (title.length < 2) throw new HttpError(400, 'Enter what the task is.', 'bad_title');
  const status: AssignmentStatus = (ASSIGNMENT_STATUSES as readonly string[]).includes(input?.status) ? input.status : prev?.status || 'assigned';
  const now = new Date().toISOString();
  const amount = minor(input?.amount);
  const currency = codes.includes(input?.currency) ? input.currency : prev?.currency || member.pay.currency;
  const doneAt = status === 'done' ? ymd(input?.doneAt) || (prev?.status === 'done' ? prev.doneAt : '') || now.slice(0, 10) : '';
  return {
    id: prev?.id || newId('as'), memberId, title, details: clean(input?.details, 2000), due: ymd(input?.due), status,
    source: cleanSource(input?.source ?? prev?.source), amount, currency, doneAt,
    ...(prev?.notifiedAt ? { notifiedAt: prev.notifiedAt } : {}),
    createdBy: prev?.createdBy || createdBy, createdAt: prev?.createdAt || now, updatedAt: now,
  };
};

/**
 * Give a team member a task. For other areas (jobs, AMC visits, programs, classes, events):
 *
 *   import { createAssignment } from './team.js';
 *   await createAssignment(req, { memberId, title: 'Install the IP-PBX', due: '2026-12-05', details: '…',
 *     source: { kind: 'job', id: job.id, label: `${job.number} · ${job.client}` }, amount: 150000, currency: 'BDT' }, { by: 'jobs' });
 *
 * `amount` is the pay for this task in minor units (0 = paid by salary or hours). The member must exist and not
 * have left. When "Notify on new assignment" is on (Settings → Team) and WhatsApp automation is set up, the
 * member gets the "team_assignment" template. Returns the saved task and how the message went.
 */
export const createAssignment = async (req: Req | null, input: any, opts: { by?: string; notify?: boolean } = {}): Promise<{ assignment: Assignment; whatsapp: WaResult }> => {
  const [members, { codes }] = await Promise.all([listMembers(), currencies()]);
  const m = members.find(x => x.id === input?.memberId);
  if (m?.status === 'left') throw new HttpError(400, 'This member has left the team.', 'member_left');
  const by = line(opts.by || (req ? 'owner' : 'system'), 20);
  let saved: Assignment | null = null;
  await mutate<Assignment>('assignments', list => { saved = buildAssignment({ ...input, id: undefined }, null, members, codes, by); return [saved, ...list]; });
  let a = saved as unknown as Assignment;
  await audit(req, 'team.assignment_create', { entity: 'assignment', id: a.id, summary: `${a.title} → ${m!.name}`, after: a, source: a.source.kind });
  const settings = await siteSettings();
  let whatsapp: WaResult = 'off';
  if (opts.notify ?? cleanTeamSettings(settings.team).notifyOnAssign) {
    whatsapp = await sendAssignmentWhatsApp(a, m!, settings);
    if (whatsapp === 'sent') a = await markNotified(a.id);
  }
  return { assignment: a, whatsapp };
};

const markNotified = async (id: string) => {
  let out: Assignment | null = null;
  await mutate<Assignment>('assignments', list => list.map(x => (x.id === id ? (out = { ...x, notifiedAt: new Date().toISOString() }) : x)));
  return out as unknown as Assignment;
};

export const updateAssignment = async (req: Req | null, input: any): Promise<Assignment> => {
  if (!idOk(input?.id, 'as')) throw new HttpError(404, 'Task not found', 'not_found');
  const [members, { codes }] = await Promise.all([listMembers(), currencies()]);
  let saved: Assignment | null = null;
  let before: Assignment | null = null;
  await mutate<Assignment>('assignments', list => {
    before = list.find(a => a.id === input.id) || null;
    if (!before) throw new HttpError(404, 'Task not found', 'not_found');
    saved = buildAssignment(input, before, members, codes, 'owner');
    return list.map(a => (a.id === input.id ? saved! : a));
  });
  const s = saved as unknown as Assignment;
  const b = before as unknown as Assignment;
  await audit(req, b.status !== s.status ? 'team.assignment_status' : 'team.assignment_update', { entity: 'assignment', id: s.id, summary: `${s.title}: ${s.status}`, before: b, after: s });
  return s;
};

/** Quick status change from the list (done today, in progress, cancelled …). */
export const setAssignmentStatus = async (req: Req | null, id: unknown, status: unknown) => {
  const cur = (await listAssignments()).find(a => a.id === id);
  if (!cur) throw new HttpError(404, 'Task not found', 'not_found');
  return updateAssignment(req, { ...cur, status, doneAt: '' });
};

export const deleteAssignment = async (req: Req | null, id: unknown) => {
  let gone: Assignment | null = null;
  await mutate<Assignment>('assignments', list => { gone = list.find(a => a.id === id) || null; if (!gone) throw new HttpError(404, 'Task not found', 'not_found'); return list.filter(a => a.id !== id); });
  const g = gone as unknown as Assignment;
  await audit(req, 'team.assignment_delete', { entity: 'assignment', id: g.id, summary: g.title, before: g });
};

/** "Send automatically" in the list: the WhatsApp template now (the click-to-chat link needs no server). */
export const notifyAssignment = async (req: Req | null, id: unknown) => {
  const a = (await listAssignments()).find(x => x.id === id);
  if (!a) throw new HttpError(404, 'Task not found', 'not_found');
  const m = (await listMembers()).find(x => x.id === a.memberId);
  if (!m) throw new HttpError(404, 'Team member not found', 'not_found');
  const result = await sendAssignmentWhatsApp(a, m);
  if (result === 'sent') await markNotified(a.id);
  await audit(req, 'team.assignment_notify', { entity: 'assignment', id: a.id, summary: `${a.title} → ${m.name}: ${result}` });
  return { result };
};

/* ------------------------------------------------------------------ hours and commissions */

export const logHours = async (req: Req | null, input: any): Promise<HoursEntry> => {
  const members = await listMembers();
  const m = members.find(x => x.id === input?.memberId);
  if (!m) throw new HttpError(400, 'Choose a team member.', 'bad_member');
  const date = ymd(input?.date);
  if (!date) throw new HttpError(400, 'Choose the date.', 'bad_date');
  const minutes = Math.round(Number(input?.hours) * 60);
  if (!(minutes > 0 && minutes <= 24 * 60)) throw new HttpError(400, 'Enter between 0.25 and 24 hours.', 'bad_hours');
  const entry: HoursEntry = { id: newId('hr'), memberId: m.id, date, minutes, note: line(input?.note, 200), createdAt: new Date().toISOString() };
  await mutate<HoursEntry>('hours', list => [entry, ...list]);
  await audit(req, 'team.hours_log', { entity: 'team_member', id: m.id, summary: `${m.name}: ${minutes / 60} h on ${date}` });
  return entry;
};

export const deleteHours = async (req: Req | null, id: unknown) => {
  let gone: HoursEntry | null = null;
  await mutate<HoursEntry>('hours', list => { gone = list.find(h => h.id === id) || null; if (!gone) throw new HttpError(404, 'Entry not found', 'not_found'); return list.filter(h => h.id !== id); });
  const g = gone as unknown as HoursEntry;
  await audit(req, 'team.hours_delete', { entity: 'team_member', id: g.memberId, summary: `${g.minutes / 60} h on ${g.date}`, before: g });
};

/** Paid amount of every issued client invoice, by id and by number (commissions are worked out from it). */
export const invoicePaidMap = async (): Promise<InvoicePaid> => {
  const map: InvoicePaid = new Map();
  for (const s of await listIndex().catch(() => [])) {
    if (s.kind !== 'invoice' || s.status === 'draft' || s.status === 'void') continue;
    const v = { paid: Math.max(0, s.paid), currency: s.currency, number: s.number || s.id };
    map.set(s.id, v);
    if (s.number) map.set(s.number, v);
  }
  return map;
};

export const saveCommission = async (req: Req | null, input: any): Promise<Commission> => {
  const members = await listMembers();
  const m = members.find(x => x.id === input?.memberId);
  if (!m) throw new HttpError(400, 'Choose a team member.', 'bad_member');
  const month = ym(input?.month);
  if (!month) throw new HttpError(400, 'Choose the month.', 'bad_month');
  const p = pct(input?.pct ?? m.pay.commissionPct);
  if (!(p > 0)) throw new HttpError(400, 'The percent must be between 0.01 and 100.', 'bad_pct');
  const ref = line(input?.invoice, 60);
  const { codes } = await currencies();
  const inv = ref ? (await invoicePaidMap()).get(ref) : undefined;
  const base = minor(input?.base);
  if (!inv && !base) throw new HttpError(400, 'That invoice was not found in billing. Enter the amount the commission is worked out from.', 'no_invoice');
  const c: Commission = {
    id: newId('cm'), memberId: m.id, month, invoiceId: inv ? ref : '', invoiceRef: inv?.number || ref, pct: p, base: inv ? 0 : base,
    currency: inv?.currency || (codes.includes(input?.currency) ? input.currency : m.pay.currency), note: line(input?.note, 200), createdAt: new Date().toISOString(),
  };
  await mutate<Commission>('commissions', list => [c, ...list]);
  await audit(req, 'team.commission_add', { entity: 'team_member', id: m.id, summary: `${m.name}: ${p}% of ${c.invoiceRef || 'manual amount'} (${month})`, after: c });
  return c;
};

export const deleteCommission = async (req: Req | null, id: unknown) => {
  let gone: Commission | null = null;
  await mutate<Commission>('commissions', list => { gone = list.find(c => c.id === id) || null; if (!gone) throw new HttpError(404, 'Entry not found', 'not_found'); return list.filter(c => c.id !== id); });
  const g = gone as unknown as Commission;
  await audit(req, 'team.commission_delete', { entity: 'team_member', id: g.memberId, summary: `${g.pct}% ${g.invoiceRef} (${g.month})`, before: g });
};

/* ------------------------------------------------------------------ payouts */

export const listPayouts = () => read<Payout>('payouts');

export const recordPayout = async (req: Req | null, input: any): Promise<Payout> => {
  const members = await listMembers();
  const m = members.find(x => x.id === input?.memberId);
  if (!m) throw new HttpError(400, 'Choose a team member.', 'bad_member');
  const date = ymd(input?.date);
  if (!date) throw new HttpError(400, 'Choose the date.', 'bad_date');
  const amount = minor(input?.amount);
  if (!amount) throw new HttpError(400, 'Enter the amount paid.', 'bad_amount');
  const { codes } = await currencies();
  let saved: Payout | null = null;
  await mutate<Payout>('payouts', list => {
    saved = {
      id: newId('po'), number: nextPayoutNumber(list, date.slice(0, 4)), memberId: m.id, memberName: m.name, date, period: ym(input?.period) || date.slice(0, 7),
      method: line(input?.method, 40) || 'Cash', reference: line(input?.reference, 80), amount,
      currency: codes.includes(input?.currency) ? input.currency : m.pay.currency, note: clean(input?.note, 500), createdAt: new Date().toISOString(),
    };
    return [saved, ...list];
  });
  const s = saved as unknown as Payout;
  await audit(req, 'team.payout_add', { entity: 'payout', id: s.id, summary: `${s.number} · ${m.name} · ${s.currency} ${(s.amount / 100).toFixed(2)}`, after: s });
  return s;
};

export const deletePayout = async (req: Req | null, id: unknown) => {
  let gone: Payout | null = null;
  await mutate<Payout>('payouts', list => { gone = list.find(p => p.id === id) || null; if (!gone) throw new HttpError(404, 'Payout not found', 'not_found'); return list.filter(p => p.id !== id); });
  const g = gone as unknown as Payout;
  await audit(req, 'team.payout_delete', { entity: 'payout', id: g.id, summary: `${g.number} · ${g.memberName}`, before: g });
};

/* ------------------------------------------------------------------ pages */

/** Team page: members with their open and overdue tasks and what is due this month. */
export const teamOverview = async (opts: { today?: string } = {}) => {
  const [members, assignments, hours, commissions, payouts, invoices, settings, today, cur] = await Promise.all([
    listMembers(), listAssignments(), read<HoursEntry>('hours'), read<Commission>('commissions'), listPayouts(), invoicePaidMap(), loadTeamSettings(),
    opts.today ? Promise.resolve(opts.today) : ownerToday(), currencies(),
  ]);
  const month = today.slice(0, 7);
  return {
    today, settings, currencies: cur.codes, defaultCurrency: cur.main,
    members: members.map(m => {
      const mine = assignments.filter(a => a.memberId === m.id);
      return { ...m, open: mine.filter(isOpen).length, overdue: mine.filter(a => isOverdue(a, today)).length, done: mine.filter(a => a.status === 'done').length, due: monthlyPayable(m, month, { assignments, hours, commissions, payouts, invoices }).due };
    }),
  };
};

/** Assignments page: every task with its member's name, and the members to choose from. */
export const assignmentsData = async (opts: { today?: string } = {}) => {
  const [members, assignments, settings, today, cur] = await Promise.all([listMembers(), listAssignments(), loadTeamSettings(), opts.today ? Promise.resolve(opts.today) : ownerToday(), currencies()]);
  return {
    today, settings, currencies: cur.codes, defaultCurrency: cur.main,
    members: members.map(m => ({ id: m.id, name: m.name, photo: m.photo, phone: m.phone, role: m.role, status: m.status, lang: m.lang, currency: m.pay.currency, taskPay: m.pay.types.includes('task') })),
    assignments: assignments.map(a => ({ ...a, overdue: isOverdue(a, today) })),
  };
};

/** Pay & payouts page for a month: each member's agreement, what is owed, what was paid, hours and commissions. */
export const payData = async (q: { month?: unknown; today?: string } = {}) => {
  const [members, assignments, hours, commissions, payouts, invoices, settings, today, cur] = await Promise.all([
    listMembers(), listAssignments(), read<HoursEntry>('hours'), read<Commission>('commissions'), listPayouts(), invoicePaidMap(), loadTeamSettings(),
    q.today ? Promise.resolve(q.today) : ownerToday(), currencies(),
  ]);
  const month = ym(q.month) || today.slice(0, 7);
  const rows = members.filter(m => m.status !== 'left' || payouts.some(p => p.memberId === m.id && p.period === month)).map(m => ({
    member: { id: m.id, name: m.name, photo: m.photo, phone: m.phone, role: m.role, status: m.status, lang: m.lang, startDate: m.startDate, pay: m.pay },
    payoutDay: m.pay.payoutDay || settings.payoutDay,
    pay: monthlyPayable(m, month, { assignments, hours, commissions, payouts, invoices }),
  }));
  const totals = { total: {} as PerCurrency, paid: {} as PerCurrency, due: {} as PerCurrency };
  for (const r of rows) for (const k of ['total', 'paid', 'due'] as const) for (const [c, v] of Object.entries(r.pay[k])) addTo(totals[k], c, v);
  return {
    month, today, settings, currencies: cur.codes, defaultCurrency: cur.main, rows, totals,
    hours: hours.filter(h => h.date.slice(0, 7) === month),
    commissions: commissions.filter(c => c.month === month),
    payouts: payouts.sort((a, b) => b.date.localeCompare(a.date) || b.number.localeCompare(a.number)).slice(0, 500),
  };
};

/** Data for one payout slip (A4): the payout, the member, the month's breakdown and who paid. */
export const payoutSlip = async (id: unknown) => {
  const payouts = await listPayouts();
  const p = payouts.find(x => x.id === id);
  if (!p) throw new HttpError(404, 'Payout not found', 'not_found');
  const [members, assignments, hours, commissions, invoices, cfg] = await Promise.all([listMembers(), listAssignments(), read<HoursEntry>('hours'), read<Commission>('commissions'), invoicePaidMap(), loadConfig()]);
  const m = members.find(x => x.id === p.memberId);
  const pay = m ? monthlyPayable(m, p.period, { assignments, hours, commissions, payouts, invoices }) : null;
  const tasks = assignments.filter(a => a.memberId === p.memberId && a.status === 'done' && a.doneAt.slice(0, 7) === p.period && a.amount > 0).map(a => ({ title: a.title, amount: a.amount, currency: a.currency, doneAt: a.doneAt }));
  // Earlier payouts for the same month and currency (the slip shows what was already paid before this one)
  const before = payouts.filter(x => x.memberId === p.memberId && x.period === p.period && x.currency === p.currency && x.id !== p.id && (x.date < p.date || (x.date === p.date && x.number < p.number))).reduce((s, x) => s + x.amount, 0);
  return {
    payout: p, member: m ? { name: m.name, phone: m.phone, email: m.email, role: m.role, photo: m.photo, lang: m.lang } : { name: p.memberName, phone: '', email: '', role: '', photo: '', lang: 'en' as TeamLang },
    pay, tasks, paidBefore: before, company: cfg.company, brandLogo: cfg.brandLogo, roles: (await loadTeamSettings()).roles,
  };
};

/* ------------------------------------------------------------------ reports and the bell */

/** Reports (api/_lib/reports.ts): payouts per month and currency in the period, and income − team costs. */
export const teamCostsFor = async (from: string, to: string, income: PerCurrency) => {
  const payouts = (await listPayouts().catch(() => [] as Payout[])).filter(p => p.date >= from && p.date <= to);
  const total: PerCurrency = {};
  for (const p of payouts) addTo(total, p.currency, p.amount);
  return { byMonth: payoutsByMonth(payouts, monthsIn(from, to)), total, count: payouts.length, net: netOf(income, total) };
};

/** Bell items (api/_lib/notifications.ts): tasks past their due date, from the day after. */
export const teamNoteItems = async (today: string, since: string) => {
  const [assignments, members] = await Promise.all([listAssignments(), listMembers()]);
  const name = new Map(members.map(m => [m.id, m.name]));
  return assignments.filter(a => isOverdue(a, today)).map(a => {
    const from = new Date(Date.parse(`${a.due}T00:00:00.000Z`) + 86_400_000).toISOString();
    return { key: `ta:${a.id}:${a.due}`, kind: 'assignment_overdue' as const, name: name.get(a.memberId) || '—', ref: a.title, page: 'assignments', at: from < since ? since : from };
  });
};

/* ------------------------------------------------------------------ website */

/** "My team" for visitors: empty unless Modules → Team → "My team on the website" is on. Only public fields. */
export const publicTeam = async (settings: FeatureSettings & { team?: unknown }): Promise<PublicMember[]> => {
  if (!featureOn(settings, 'team.website')) return [];
  return publicMembers(await listMembers().catch(() => []), cleanTeamSettings(settings?.team).roles);
};

/** /team in the sitemap while the page is on (api/blog.ts). */
export const teamSitemapUrls = (origin: string, settings: FeatureSettings, lastmod = new Date().toISOString()) =>
  featureOn(settings, 'team.website') ? [{ loc: `${origin}/team`, lastmod, pri: '0.5' }] : [];

/* ------------------------------------------------------------------ api/admin.ts */

/** Every team_* action of api/admin.ts (admin session already checked there). */
export const teamAction = async (req: Req, action: string, method: string, body: any, query: Record<string, unknown>) => {
  const get = method === 'GET' || method === 'HEAD';
  switch (action) {
    case 'team_overview': if (get) return teamOverview(); break;
    // Pickers elsewhere (Services → Active jobs assignee): id, name and whether the member is active
    case 'team_list': if (get) return { members: (await listMembers()).map(m => ({ id: m.id, name: m.name, active: m.status === 'active' })) }; break;
    case 'team_member_save': if (!get) return { member: await saveMember(req, body?.member) }; break;
    case 'team_member_delete': if (!get) { await deleteMember(req, body?.id); return { ok: true }; } break;
    case 'team_assignments': if (get) return assignmentsData(); break;
    case 'team_assignment_save': if (!get) return body?.assignment?.id ? { assignment: await updateAssignment(req, body.assignment), whatsapp: 'off' } : await createAssignment(req, body?.assignment, { by: 'owner' }); break;
    case 'team_assignment_status': if (!get) return { assignment: await setAssignmentStatus(req, body?.id, body?.status) }; break;
    case 'team_assignment_delete': if (!get) { await deleteAssignment(req, body?.id); return { ok: true }; } break;
    case 'team_assignment_notify': if (!get) return notifyAssignment(req, body?.id); break;
    case 'team_pay': if (get) return payData({ month: query.month }); break;
    case 'team_hours_log': if (!get) return { entry: await logHours(req, body?.entry) }; break;
    case 'team_hours_delete': if (!get) { await deleteHours(req, body?.id); return { ok: true }; } break;
    case 'team_commission_save': if (!get) return { commission: await saveCommission(req, body?.commission) }; break;
    case 'team_commission_delete': if (!get) { await deleteCommission(req, body?.id); return { ok: true }; } break;
    case 'team_payout_save': if (!get) return { payout: await recordPayout(req, body?.payout) }; break;
    case 'team_payout_delete': if (!get) { await deletePayout(req, body?.id); return { ok: true }; } break;
    case 'team_payout_slip': if (get) return payoutSlip(query.id); break;
  }
  throw new HttpError(404, 'Not found', 'not_found');
};
