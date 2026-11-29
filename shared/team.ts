/**
 * Team (Modules Store → Team): the people who work with the owner — a designer for branding, someone for email
 * set-up, an assistant teacher, a speaker's staff or driver — their tasks and what they are owed.
 *
 * Pure types and sums shared by the server (api/_lib/team.ts), the dashboard (src/admin/team/*) and the tests.
 * Money is in integer minor units (shared/billing.ts) and kept per currency: amounts in different currencies are
 * never added together (shared/money.ts PerCurrency).
 *
 * Idea taken from the owner's other project (helpers: status tabs, the owner heading the team, earned / paid /
 * balance, WhatsApp offers in the helper's own language, a printable payment voucher), rebuilt for this site.
 */
import { addTo, type PerCurrency } from './money.js';

export type TeamLang = 'en' | 'bn' | 'ar';
export type Tri = { en: string; bn?: string; ar?: string };
export const triText = (v: Tri | undefined, l: TeamLang) => (v ? (l !== 'en' && v[l]?.trim()) || v.en || '' : '');

/* ------------------------------------------------------------------ settings (Settings → Team) */

export type Role = { id: string; name: Tri };
/** Roles offered at first; the owner renames, removes or adds to them in Settings → Team. */
export const DEFAULT_ROLES: Role[] = [
  { id: 'designer', name: { en: 'Designer', bn: 'ডিজাইনার', ar: 'مصمّم' } },
  { id: 'developer', name: { en: 'Developer', bn: 'ডেভেলপার', ar: 'مطوّر' } },
  { id: 'it-support', name: { en: 'IT support', bn: 'আইটি সাপোর্ট', ar: 'دعم تقني' } },
  { id: 'assistant-teacher', name: { en: 'Assistant teacher', bn: 'সহকারী শিক্ষক', ar: 'معلّم مساعد' } },
  { id: 'personal-assistant', name: { en: 'Personal assistant', bn: 'ব্যক্তিগত সহকারী', ar: 'مساعد شخصي' } },
  { id: 'driver', name: { en: 'Driver', bn: 'গাড়িচালক', ar: 'سائق' } },
];

export const PAY_TYPES = ['salary', 'task', 'hourly', 'commission'] as const;
export type PayType = typeof PAY_TYPES[number];

export type TeamSettings = {
  roles: Role[];
  /** Kinds of pay offered when you set a member's agreement. */
  payTypes: PayType[];
  /** Day of the month pay is due (1–28), unless a member has their own. */
  payoutDay: number;
  /** Send the WhatsApp template "team_assignment" when you give someone a task (WhatsApp automation must be on). */
  notifyOnAssign: boolean;
};
export const defaultTeamSettings = (): TeamSettings => ({ roles: DEFAULT_ROLES.map(r => ({ ...r, name: { ...r.name } })), payTypes: [...PAY_TYPES], payoutDay: 1, notifyOnAssign: false });

const str = (v: unknown, max: number) => String(typeof v === 'string' || typeof v === 'number' ? v : '').replace(/[\u0000-\u001F\u007F]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
export const slugId = (v: unknown, max = 40) => str(v, 80).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, max);
const tri = (v: any, max: number): Tri => {
  const en = str(v?.en, max), bn = str(v?.bn, max), ar = str(v?.ar, max);
  return { en, ...(bn ? { bn } : {}), ...(ar ? { ar } : {}) };
};

/** Settings as saved in the site settings (`settings.team`): known values only, at most 40 roles. */
export const cleanTeamSettings = (v: any): TeamSettings => {
  const d = defaultTeamSettings();
  if (!v || typeof v !== 'object') return d;
  const seen = new Set<string>();
  const roles: Role[] = [];
  for (const r of Array.isArray(v.roles) ? v.roles.slice(0, 40) : []) {
    const name = tri(r?.name, 40);
    if (!name.en) continue;
    let id = slugId(r?.id) || slugId(name.en) || `role-${roles.length + 1}`;
    while (seen.has(id)) id += '-x';
    seen.add(id);
    roles.push({ id, name });
  }
  const types = Array.isArray(v.payTypes) ? PAY_TYPES.filter(p => v.payTypes.includes(p)) : d.payTypes;
  const day = Math.round(Number(v.payoutDay));
  return {
    roles: Array.isArray(v.roles) ? roles : d.roles,
    payTypes: types.length ? types : d.payTypes,
    payoutDay: Number.isFinite(day) ? Math.min(28, Math.max(1, day)) : d.payoutDay,
    notifyOnAssign: v.notifyOnAssign === true,
  };
};

/** The role's name in a language; a role that is not in the list (typed by hand) shows as typed. */
export const roleName = (roles: Role[], role: string, l: TeamLang) => {
  const r = roles.find(x => x.id === role);
  return r ? triText(r.name, l) : role;
};
export const roleTri = (roles: Role[], role: string): Tri => roles.find(x => x.id === role)?.name || { en: role };

/* ------------------------------------------------------------------ members */

export const MEMBER_STATUSES = ['active', 'paused', 'left'] as const;
export type MemberStatus = typeof MEMBER_STATUSES[number];

/** How a member is paid. Several kinds can be on at once (a monthly salary plus extra tasks). */
export type PayAgreement = {
  types: PayType[];
  currency: string;
  /** Monthly salary (minor units). */
  salary: number;
  /** Per hour (minor units), for logged hours. */
  hourlyRate: number;
  /** Default commission percent for a client invoice (0–100, two decimals). */
  commissionPct: number;
  /** Day of the month pay is due; 0 = the default in Settings → Team. */
  payoutDay: number;
  /** YYYY-MM-DD or ''. */
  contractStart: string;
  contractEnd: string;
  note: string;
};
export const blankAgreement = (currency = 'BDT'): PayAgreement => ({ types: [], currency, salary: 0, hourlyRate: 0, commissionPct: 0, payoutDay: 0, contractStart: '', contractEnd: '', note: '' });

export type Member = {
  id: string;
  name: string;
  /** Uploaded photo (/api/gallery?id=…) or an https address. */
  photo: string;
  /** Phone / WhatsApp. Never shown on the website. */
  phone: string;
  email: string;
  /** A role id from Settings → Team, or a role typed by hand. */
  role: string;
  skills: string[];
  status: MemberStatus;
  notes: string;
  /** YYYY-MM-DD or ''. */
  startDate: string;
  /** Short text for the website's "My team" section. */
  bio: Tri;
  showOnWebsite: boolean;
  /** Position on the website (smaller first). */
  order: number;
  /** Language of the WhatsApp messages sent to this member. */
  lang: TeamLang;
  pay: PayAgreement;
  createdAt: string;
  updatedAt: string;
};

/** What visitors may see of a member: never the phone, email, notes or pay. */
export type PublicMember = { id: string; name: string; photo: string; role: Tri; bio: Tri };

/** Members marked "Show on website" who are active, in their website order. */
export const publicMembers = (members: Member[], roles: Role[]): PublicMember[] =>
  members.filter(m => m.showOnWebsite && m.status === 'active')
    .sort((a, b) => a.order - b.order || a.name.localeCompare(b.name))
    .slice(0, 60)
    .map(m => ({ id: m.id, name: m.name, photo: m.photo, role: roleTri(roles, m.role), bio: { ...m.bio } }));

/* ------------------------------------------------------------------ assignments */

export const ASSIGNMENT_STATUSES = ['assigned', 'in_progress', 'done', 'cancelled'] as const;
export type AssignmentStatus = typeof ASSIGNMENT_STATUSES[number];
/** What a task is for. Jobs, AMC visits, programs, classes and events live in other areas: they are linked by id and label. */
export const SOURCE_KINDS = ['job', 'amc', 'program', 'class', 'event', 'other'] as const;
export type SourceKind = typeof SOURCE_KINDS[number];
export type AssignmentSource = { kind: SourceKind; id?: string; label: string };

export type Assignment = {
  id: string;
  memberId: string;
  title: string;
  details: string;
  /** YYYY-MM-DD or ''. */
  due: string;
  status: AssignmentStatus;
  source: AssignmentSource;
  /** Pay for this task (minor units), 0 = none (paid by salary or hours). */
  amount: number;
  currency: string;
  /** YYYY-MM-DD the task was marked done (it counts in that month's pay). */
  doneAt: string;
  /** When the automatic WhatsApp message went out. */
  notifiedAt?: string;
  /** Who made it: 'owner' (dashboard) or the area that created it ('jobs', 'programs' …). */
  createdBy: string;
  createdAt: string;
  updatedAt: string;
};

export const isOpen = (a: Pick<Assignment, 'status'>) => a.status === 'assigned' || a.status === 'in_progress';
/** Due before today and not done or cancelled. */
export const isOverdue = (a: Pick<Assignment, 'status' | 'due'>, today: string) => isOpen(a) && !!a.due && a.due < today;

/* ------------------------------------------------------------------ hours, commissions, payouts */

export type HoursEntry = { id: string; memberId: string; date: string; minutes: number; note: string; createdAt: string };

export type Commission = {
  id: string;
  memberId: string;
  /** The month it is paid with (YYYY-MM). */
  month: string;
  /** A client invoice (billing document id or its number); empty = a base typed by hand. */
  invoiceId: string;
  invoiceRef: string;
  pct: number;
  /** Base typed by hand, used when the invoice is not found in billing (minor units). */
  base: number;
  currency: string;
  note: string;
  createdAt: string;
};

export type Payout = {
  id: string;
  /** PAY-2026-0001 */
  number: string;
  memberId: string;
  /** The member's name when it was paid (the slip keeps it even if the name changes). */
  memberName: string;
  /** YYYY-MM-DD paid. */
  date: string;
  /** The month it pays for (YYYY-MM). */
  period: string;
  method: string;
  reference: string;
  amount: number;
  currency: string;
  note: string;
  createdAt: string;
};

export const payoutNumber = (year: number | string, seq: number) => `PAY-${year}-${String(seq).padStart(4, '0')}`;
/** The next slip number for a year: one more than the highest used that year. */
export const nextPayoutNumber = (payouts: Pick<Payout, 'number'>[], year: number | string) => {
  const re = new RegExp(`^PAY-${year}-(\\d+)$`);
  const max = payouts.reduce((m, p) => Math.max(m, Number(re.exec(p.number)?.[1] || 0)), 0);
  return payoutNumber(year, max + 1);
};

/* ------------------------------------------------------------------ sums */

const ymOf = (ymd: string) => ymd.slice(0, 7);
const monthEnd = (ym: string) => { const [y, m] = ym.split('-').map(Number); return new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10); };

/** Minutes × hourly rate, rounded to the minor unit. */
export const hoursAmount = (minutes: number, rate: number) => Math.round((minutes * rate) / 60);
/** Base × percent / 100, rounded to the minor unit (half up). */
export const commissionAmount = (base: number, pct: number) => Math.round((base * pct) / 100);

/** Is the agreement running in this month (contract dates, else the member's start date)? */
export const agreementCovers = (pay: PayAgreement, startDate: string, ym: string) => {
  const from = pay.contractStart || startDate;
  if (from && from > monthEnd(ym)) return false;
  if (pay.contractEnd && pay.contractEnd < `${ym}-01`) return false;
  return true;
};

export type CommissionLine = { id: string; invoiceRef: string; pct: number; base: number; currency: string; amount: number; fromInvoice: boolean; note: string };
export type MonthPay = {
  month: string;
  salary: PerCurrency;
  tasks: { count: number; amounts: PerCurrency };
  hours: { minutes: number; amounts: PerCurrency };
  commissions: CommissionLine[];
  /** What is owed for the month: salary + done tasks + hours × rate + commissions. */
  total: PerCurrency;
  /** Payouts recorded for this month. */
  paid: PerCurrency;
  /** total − paid (negative = paid in advance). */
  due: PerCurrency;
};

/** Paid amount and currency of client invoices, by billing id and by number (for commissions). */
export type InvoicePaid = Map<string, { paid: number; currency: string; number: string }>;

/**
 * What one member is owed for a month. Salary needs the agreement's "salary" kind and a running contract; task pay
 * counts tasks marked done in that month; hours count at the agreement's rate; commissions take the invoice's paid
 * amount when billing has the invoice, else the base typed by hand.
 */
export const monthlyPayable = (member: Pick<Member, 'id' | 'startDate' | 'pay'>, ym: string, d: {
  assignments: Assignment[]; hours: HoursEntry[]; commissions: Commission[]; payouts: Payout[]; invoices?: InvoicePaid;
}): MonthPay => {
  const pay = member.pay;
  const on = (k: PayType) => pay.types.includes(k);
  const salary: PerCurrency = {};
  if (on('salary') && pay.salary > 0 && agreementCovers(pay, member.startDate, ym)) addTo(salary, pay.currency, pay.salary);
  const tasks = { count: 0, amounts: {} as PerCurrency };
  if (on('task')) for (const a of d.assignments) {
    if (a.memberId !== member.id || a.status !== 'done' || ymOf(a.doneAt) !== ym || !(a.amount > 0)) continue;
    tasks.count++; addTo(tasks.amounts, a.currency, a.amount);
  }
  const hours = { minutes: 0, amounts: {} as PerCurrency };
  if (on('hourly')) {
    for (const h of d.hours) if (h.memberId === member.id && ymOf(h.date) === ym) hours.minutes += h.minutes;
    if (hours.minutes && pay.hourlyRate > 0) addTo(hours.amounts, pay.currency, hoursAmount(hours.minutes, pay.hourlyRate));
  }
  const commissions: CommissionLine[] = [];
  if (on('commission')) for (const c of d.commissions) {
    if (c.memberId !== member.id || c.month !== ym) continue;
    const inv = c.invoiceId ? d.invoices?.get(c.invoiceId) || d.invoices?.get(c.invoiceRef) : undefined;
    const base = inv ? inv.paid : c.base;
    const currency = inv ? inv.currency : c.currency;
    commissions.push({ id: c.id, invoiceRef: inv?.number || c.invoiceRef, pct: c.pct, base, currency, amount: commissionAmount(base, c.pct), fromInvoice: !!inv, note: c.note });
  }
  const total: PerCurrency = {};
  for (const m of [salary, tasks.amounts, hours.amounts]) for (const [k, v] of Object.entries(m)) addTo(total, k, v);
  for (const c of commissions) if (c.amount) addTo(total, c.currency, c.amount);
  const paid: PerCurrency = {};
  for (const p of d.payouts) if (p.memberId === member.id && p.period === ym) addTo(paid, p.currency, p.amount);
  const due: PerCurrency = {};
  for (const k of new Set([...Object.keys(total), ...Object.keys(paid)])) { const v = (total[k] || 0) - (paid[k] || 0); if (v) due[k] = v; }
  return { month: ym, salary, tasks, hours, commissions, total, paid, due };
};

/** Payouts (team costs) per month and currency, by the day they were paid. */
export const payoutsByMonth = (payouts: Payout[], months: string[]) => {
  const by: Record<string, PerCurrency> = Object.fromEntries(months.map(m => [m, {}]));
  for (const p of payouts) if (by[ymOf(p.date)]) addTo(by[ymOf(p.date)], p.currency, p.amount);
  return months.map(month => ({ month, amounts: by[month] }));
};

/** income − costs, per currency (a currency with only costs comes out negative). */
export const netOf = (income: PerCurrency, costs: PerCurrency): PerCurrency => {
  const out: PerCurrency = {};
  for (const k of new Set([...Object.keys(income), ...Object.keys(costs)])) out[k] = (income[k] || 0) - (costs[k] || 0);
  return out;
};

/* ------------------------------------------------------------------ WhatsApp */

/** A phone number as WhatsApp wants it (digits with country code; Bangladeshi 01… gets 88). */
export const waNumber = (phone: unknown) => {
  const d = String(phone || '').replace(/\D/g, '').replace(/^00/, '');
  return /^01\d{9}$/.test(d) ? `88${d}` : d.length >= 8 && d.length <= 15 ? d : '';
};
/** Click-to-chat link with the message filled in (needs nothing set up). */
export const waChatLink = (phone: unknown, text: string) => { const n = waNumber(phone); return n ? `https://wa.me/${n}?text=${encodeURIComponent(text)}` : ''; };

/** The message about a new task, in the member's language. `due` is already formatted. */
export const assignmentMessage = (l: TeamLang, o: { name: string; title: string; due?: string; details?: string; from?: string; amount?: string }) => {
  const details = o.details ? `\n${o.details.slice(0, 600)}` : '';
  switch (l) {
    case 'bn':
      return `আসসালামু আলাইকুম ${o.name},${o.from ? ` ${o.from} থেকে` : ''} আপনার জন্য একটি নতুন কাজ:\n*${o.title}*${o.due ? `\nশেষ তারিখ: ${o.due}` : ''}${o.amount ? `\nপারিশ্রমিক: ${o.amount}` : ''}${details}\nকাজ শুরু করলে বা শেষ হলে জানাবেন। ধন্যবাদ।`;
    case 'ar':
      return `السلام عليكم ${o.name}،${o.from ? ` من ${o.from}:` : ''} لديك مهمة جديدة:\n*${o.title}*${o.due ? `\nالموعد النهائي: ${o.due}` : ''}${o.amount ? `\nالأجر: ${o.amount}` : ''}${details}\nأخبرني عند البدء وعند الانتهاء. شكراً.`;
    default:
      return `Assalamu alaikum ${o.name},${o.from ? ` this is ${o.from}.` : ''} You have a new task:\n*${o.title}*${o.due ? `\nDue: ${o.due}` : ''}${o.amount ? `\nPay: ${o.amount}` : ''}${details}\nPlease let me know when you start and when it is done. Thank you.`;
  }
};
