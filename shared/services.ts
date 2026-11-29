/**
 * Services & clients (phase 1): leads that become clients, active jobs, AMC plans (maintenance contracts), the
 * read-only catalog rows made from tutoring plans and session types, and the client-review filter.
 * Pure code shared by the API (api/_lib/jobs.ts, amc.ts, services.ts), the dashboard (src/admin/services/*) and tests.
 * Money is in minor units of its currency, like everything in shared/billing.ts.
 */
import type { CatalogCategory, CatalogItem, Line } from './billing.js';
import type { AppointmentType } from './appointments.js';
import { typeCategory } from './appointments.js';

export type Tri = { en: string; bn?: string; ar?: string };
type Lang = 'en' | 'bn' | 'ar';
/** A three-language name in a language (English when that language has none). */
export const triIn = (n: Tri | undefined, lang: Lang) => (n ? (lang !== 'en' && n[lang]?.trim()) || n.en : '');

/* ------------------------------------------------------------------ dates (YYYY-MM-DD, UTC days) */

const ms = (ymd: string) => Date.parse(`${ymd}T00:00:00Z`);
export const isYmd = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && Number.isFinite(ms(v));
export const addDaysYmd = (ymd: string, n: number) => new Date(ms(ymd) + n * 86_400_000).toISOString().slice(0, 10);
/** Same day n months later; the 31st becomes the last day of a shorter month. */
export const addMonthsYmd = (ymd: string, n: number) => {
  const [y, m, d] = ymd.split('-').map(Number);
  const first = new Date(Date.UTC(y, m - 1 + n, 1));
  const last = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
  return new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth(), Math.min(d, last))).toISOString().slice(0, 10);
};
export const daysBetweenYmd = (from: string, to: string) => Math.round((ms(to) - ms(from)) / 86_400_000);
export const todayYmd = (now = Date.now()) => new Date(now).toISOString().slice(0, 10);

/* ------------------------------------------------------------------ leads → clients */

export const LEAD_STATUSES = ['new', 'contacted', 'qualified', 'client', 'lost'] as const;
export type LeadStatus = (typeof LEAD_STATUSES)[number];
/** Where a lead came from: the free guide, a landing page, the contact form (or added by hand), a service booking. */
export const LEAD_SOURCES = ['guide', 'landing', 'contact', 'booking'] as const;
export type LeadSource = (typeof LEAD_SOURCES)[number];

/** A lead as the dashboard sees it (older rows have only the guide fields). */
export type LeadRow = {
  id: string; name: string; email: string; whatsapp: string; guide: string; lang: string; createdAt: string; count: number;
  status?: LeadStatus; source?: LeadSource; notes?: string; clientId?: string; updatedAt?: string;
};
export const isLeadStatus = (v: unknown): v is LeadStatus => LEAD_STATUSES.includes(v as LeadStatus);
export const isLeadSource = (v: unknown): v is LeadSource => LEAD_SOURCES.includes(v as LeadSource);
/** The stored source, else worked out from the text saved with older leads ("Landing page: …" → landing). */
export const leadSourceOf = (l: Pick<LeadRow, 'source' | 'guide'>): LeadSource =>
  isLeadSource(l.source) ? l.source : /^Landing page:/i.test(l.guide || '') ? 'landing' : 'guide';
/** The stored status, else new (or client once a client was made from it). */
export const leadStatusOf = (l: Pick<LeadRow, 'status' | 'clientId'>): LeadStatus => (isLeadStatus(l.status) ? l.status : l.clientId ? 'client' : 'new');

/* ------------------------------------------------------------------ jobs */

export type JobStage = { id: string; name: Tri };
export const DEFAULT_JOB_STAGES: JobStage[] = [
  { id: 'not-started', name: { en: 'Not started', bn: 'শুরু হয়নি', ar: 'لم يبدأ' } },
  { id: 'in-progress', name: { en: 'In progress', bn: 'চলছে', ar: 'قيد التنفيذ' } },
  { id: 'waiting', name: { en: 'Waiting for client', bn: 'ক্লায়েন্টের অপেক্ষায়', ar: 'بانتظار العميل' } },
  { id: 'done', name: { en: 'Done', bn: 'সম্পন্ন', ar: 'منجز' } },
];
export type ChecklistItem = { id: string; text: string; done: boolean };
export type JobLink = { id: string; label: string; url: string };

/** One piece of work for a client (a website build, branding, an email setup, an IP telephone install …). */
export type Job = {
  id: string;
  /** JOB-2026-0001, given when the job is made. */
  number: string;
  clientId: string;
  clientName: string;
  title: string;
  /** The quotation it was made from. */
  quotationId?: string;
  quotationNumber?: string;
  /** The invoice made from it ("Make invoice"). */
  invoiceId?: string;
  invoiceNumber?: string;
  /** JobStage.id; the last stage counts as done. */
  stage: string;
  dueDate?: string;
  checklist: ChecklistItem[];
  notes?: string;
  links: JobLink[];
  /** A team member (Team module) or a name typed by hand. */
  assigneeId?: string;
  assigneeName?: string;
  /** What will be invoiced: copied from the quotation, editable on the job. */
  currency: string;
  lines: Line[];
  createdAt: string;
  updatedAt: string;
  /** When it reached the last stage. */
  doneAt?: string;
};
/** What the kanban and the list need (kept in jobs/index.json). */
export type JobSummary = Pick<Job, 'id' | 'number' | 'clientId' | 'clientName' | 'title' | 'quotationId' | 'quotationNumber' | 'invoiceId' | 'invoiceNumber' | 'stage' | 'dueDate' | 'assigneeId' | 'assigneeName' | 'currency' | 'createdAt' | 'updatedAt' | 'doneAt'> & {
  checklistDone: number; checklistTotal: number; total: number;
};

/** The job's stages: saved in Settings → Services → Jobs (2 to 10, unique ids), else the defaults. */
export const jobStages = (s?: ServicesSettings | null): JobStage[] => {
  const list = Array.isArray(s?.jobStages) ? s!.jobStages.filter(x => x && typeof x.id === 'string' && x.id && typeof x.name?.en === 'string' && x.name.en.trim()) : [];
  return list.length >= 2 ? list : DEFAULT_JOB_STAGES;
};
export const doneStageId = (stages: JobStage[]) => stages[stages.length - 1].id;
/** A job's stage among the current ones (an unknown stage, from stages renamed since, falls back to the first). */
export const stageOf = (job: Pick<Job, 'stage'>, stages: JobStage[]) => stages.find(s => s.id === job.stage) || stages[0];
/** Sum of a job's lines in its own currency, when every line is priced in it (else lines in other currencies are left out). */
export const jobTotal = (j: Pick<Job, 'lines' | 'currency'>) => j.lines.filter(l => !l.priceCurrency || l.priceCurrency === j.currency).reduce((s, l) => s + Math.round(l.qty * l.price), 0);
export const jobSummary = (j: Job): JobSummary => ({
  id: j.id, number: j.number, clientId: j.clientId, clientName: j.clientName, title: j.title, quotationId: j.quotationId, quotationNumber: j.quotationNumber,
  invoiceId: j.invoiceId, invoiceNumber: j.invoiceNumber, stage: j.stage, dueDate: j.dueDate, assigneeId: j.assigneeId, assigneeName: j.assigneeName,
  currency: j.currency, createdAt: j.createdAt, updatedAt: j.updatedAt, doneAt: j.doneAt,
  checklistDone: j.checklist.filter(c => c.done).length, checklistTotal: j.checklist.length, total: jobTotal(j),
});
/** Late: has a due date in the past and is not done. */
export const jobLate = (j: Pick<Job, 'dueDate' | 'stage'>, stages: JobStage[], today = todayYmd()) => !!j.dueDate && j.dueDate < today && j.stage !== doneStageId(stages);

/* ------------------------------------------------------------------ AMC plans (maintenance contracts) */

export type AmcCycle = 'monthly' | 'yearly';
/** One entry of the monthly work log: what was done, how long it took, links to files or screenshots. */
export type AmcLog = { id: string; date: string; work: string; minutes: number; links: JobLink[] };
/** An invoice made for the contract: the next term (renewal), one month (monthly) or the whole term. */
export type AmcInvoiceRef = { id: string; number?: string; period: string; kind: 'renewal' | 'monthly' | 'term'; at: string };
export type AmcReminder = { key: string; at: string; ok: boolean; pending?: boolean; id?: string };

export type AmcContract = {
  id: string;
  /** AMC-2026-0001. */
  number: string;
  clientId: string;
  clientName: string;
  /** "Monthly website care", "Office IP telephone support" … */
  title: string;
  /** Services included (from the catalog, or typed). */
  items: { catalogId?: string; title: string }[];
  /** Fee per cycle, minor units of `currency`. */
  fee: number;
  currency: string;
  cycle: AmcCycle;
  startDate: string;
  endDate: string;
  /** Monthly contracts: a draft invoice is made at the start of every month (Reminders run). */
  autoInvoice: boolean;
  notes?: string;
  logs: AmcLog[];
  invoices: AmcInvoiceRef[];
  cancelled?: boolean;
  cancelledAt?: string;
  renewedToId?: string;
  renewedToNumber?: string;
  renewedFromId?: string;
  /** Renewal reminders already emailed to the client (once each). */
  reminders?: AmcReminder[];
  createdAt: string;
  updatedAt: string;
};
/** What the AMC list needs (kept in amc/index.json). */
export type AmcSummary = Pick<AmcContract, 'id' | 'number' | 'clientId' | 'clientName' | 'title' | 'fee' | 'currency' | 'cycle' | 'startDate' | 'endDate' | 'autoInvoice' | 'cancelled' | 'renewedToId' | 'renewedToNumber' | 'renewedFromId' | 'updatedAt'> & {
  items: number; logs: number; minutes: Record<string, number>; invoices: AmcInvoiceRef[];
};
export const amcSummary = (c: AmcContract): AmcSummary => ({
  id: c.id, number: c.number, clientId: c.clientId, clientName: c.clientName, title: c.title, fee: c.fee, currency: c.currency, cycle: c.cycle,
  startDate: c.startDate, endDate: c.endDate, autoInvoice: c.autoInvoice, cancelled: c.cancelled, renewedToId: c.renewedToId, renewedToNumber: c.renewedToNumber,
  renewedFromId: c.renewedFromId, updatedAt: c.updatedAt, items: c.items.length, logs: c.logs.length, minutes: minutesByMonth(c.logs), invoices: c.invoices,
});
export type AmcStatus = 'active' | 'expiring' | 'expired' | 'renewed' | 'cancelled';
export const AMC_STATUSES: AmcStatus[] = ['active', 'expiring', 'expired', 'renewed', 'cancelled'];

/** Status today: cancelled, renewed (a next contract exists), expired (past the end), expiring (within `soonDays`), else active. */
export const amcStatus = (c: Pick<AmcContract, 'cancelled' | 'renewedToId' | 'endDate'>, today = todayYmd(), soonDays = 30): AmcStatus =>
  c.cancelled ? 'cancelled' : c.renewedToId ? 'renewed' : c.endDate < today ? 'expired' : daysBetweenYmd(today, c.endDate) <= soonDays ? 'expiring' : 'active';

export type AmcDefaults = {
  /** Length of a new contract in months. */
  months: number;
  /** Fee per cycle (minor units of `currency`). */
  fee: number;
  currency: string;
  cycle: AmcCycle;
  /** Catalog item ids included by default. */
  items: string[];
  /** Days before the end date when a renewal reminder goes out (ascending). */
  reminderDays: number[];
  /** New monthly contracts make a draft invoice every month. */
  autoInvoice: boolean;
};
export const DEFAULT_AMC: AmcDefaults = { months: 12, fee: 0, currency: 'BDT', cycle: 'monthly', items: [], reminderDays: [7, 30], autoInvoice: false };

/** Settings → Services (stored in the site settings as `services`; small, never a list of records). */
export type ServicesSettings = { jobStages?: JobStage[]; amc?: Partial<AmcDefaults> };

export const amcDefaults = (s?: ServicesSettings | null): AmcDefaults => {
  const a = s?.amc || {};
  const days = (Array.isArray(a.reminderDays) ? a.reminderDays : DEFAULT_AMC.reminderDays).map(Number).filter(n => Number.isInteger(n) && n > 0 && n <= 180);
  return {
    months: Number.isInteger(a.months) && a.months! >= 1 && a.months! <= 60 ? a.months! : DEFAULT_AMC.months,
    fee: Number.isInteger(a.fee) && a.fee! >= 0 ? a.fee! : DEFAULT_AMC.fee,
    currency: typeof a.currency === 'string' && /^[A-Z]{3}$/.test(a.currency) ? a.currency : DEFAULT_AMC.currency,
    cycle: a.cycle === 'yearly' ? 'yearly' : 'monthly',
    items: Array.isArray(a.items) ? a.items.filter(x => typeof x === 'string').slice(0, 40) : [],
    reminderDays: [...new Set(days)].sort((x, y) => x - y).slice(0, 4),
    autoInvoice: !!a.autoInvoice,
  };
};
/** The largest reminder window (the "expiring soon" status starts there). */
export const amcSoonDays = (d: AmcDefaults) => Math.max(7, ...d.reminderDays);

const cleanText = (v: unknown, max: number) => String(v ?? '').replace(/[\u0000-\u001F\u007F]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
/** Settings → Services as saved with the site (unknown keys dropped, sizes capped). */
export const cleanServicesSettings = (v: unknown): ServicesSettings => {
  const s = (v && typeof v === 'object' ? v : {}) as any;
  const seen = new Set<string>();
  const stages: JobStage[] = (Array.isArray(s.jobStages) ? s.jobStages : []).slice(0, 10).map((x: any, i: number) => {
    let id = cleanText(x?.id, 30).toLowerCase().replace(/[^a-z0-9-]/g, '') || `stage-${i + 1}`;
    while (seen.has(id)) id += '-x';
    seen.add(id);
    return { id, name: { en: cleanText(x?.name?.en, 40), bn: cleanText(x?.name?.bn, 40) || undefined, ar: cleanText(x?.name?.ar, 40) || undefined } };
  }).filter((x: JobStage) => x.name.en);
  const a = amcDefaults({ amc: s.amc });
  return { ...(stages.length >= 2 ? { jobStages: stages } : {}), amc: a };
};

/** The last day of a term that starts on `start` and lasts `months` months. */
export const termEnd = (start: string, months: number) => addDaysYmd(addMonthsYmd(start, months), -1);
/** Whole months of a contract, e.g. 12 for 2026-01-01 → 2026-12-31. */
export const termMonths = (c: Pick<AmcContract, 'startDate' | 'endDate'>) => {
  let n = 0;
  while (n < 120 && addMonthsYmd(c.startDate, n + 1) <= addDaysYmd(c.endDate, 1)) n++;
  return Math.max(1, n);
};
/** Months the contract covers, as YYYY-MM (for the work log and monthly invoices). */
export const contractMonths = (c: Pick<AmcContract, 'startDate' | 'endDate'>) => {
  const out: string[] = [];
  let ym = c.startDate.slice(0, 7);
  const last = c.endDate.slice(0, 7);
  while (ym <= last && out.length < 120) { out.push(ym); ym = addMonthsYmd(`${ym}-01`, 1).slice(0, 7); }
  return out;
};
/** The first month of a monthly contract not invoiced yet (up to `upTo`, YYYY-MM), or null. */
export const nextMonthToInvoice = (c: Pick<AmcContract, 'startDate' | 'endDate' | 'invoices'>, upTo?: string) => {
  const done = new Set(c.invoices.filter(i => i.kind === 'monthly').map(i => i.period));
  return contractMonths(c).find(m => !done.has(m) && (!upTo || m <= upTo)) ?? null;
};
/** The next term after this contract: from the day after its end, as long as this one. */
export const nextTerm = (c: Pick<AmcContract, 'startDate' | 'endDate'>) => {
  const start = addDaysYmd(c.endDate, 1);
  return { start, end: termEnd(start, termMonths(c)) };
};
/** Total minutes logged per month (YYYY-MM). */
export const minutesByMonth = (logs: AmcLog[]) => {
  const out: Record<string, number> = {};
  for (const l of logs) out[l.date.slice(0, 7)] = (out[l.date.slice(0, 7)] || 0) + (l.minutes || 0);
  return out;
};
/** 135 → "2h 15m", 45 → "45m". */
export const durationText = (min: number) => { const h = Math.floor(min / 60), m = Math.round(min % 60); return h ? `${h}h${m ? ` ${m}m` : ''}` : `${m}m`; };
/** One term's fee: a yearly contract bills its fee once a year, a monthly one bills it for each month. */
export const termFee = (c: Pick<AmcContract, 'fee' | 'cycle' | 'startDate' | 'endDate'>) => (c.cycle === 'yearly' ? Math.round(c.fee * termMonths(c) / 12) : c.fee * termMonths(c));

/* ------------------------------------------------------------------ catalog rows made from other parts */

/** Currency of the tutoring plans' price ("$" → USD, "৳" → BDT, or a three-letter code). */
export const teachingCurrency = (symbol: unknown) => {
  const s = String(symbol || '').trim();
  return s === '$' ? 'USD' : s === '৳' || /^tk$/i.test(s) ? 'BDT' : /^[A-Za-z]{3}$/.test(s) ? s.toUpperCase() : 'USD';
};
type TeachingLike = { settings?: { currency?: string }; plans?: { id: string; visible?: boolean; name: string; price: number; days: number; lessons: number }[]; courses?: { id: string; visible?: boolean; name: string; level?: { en?: string; bn?: string; ar?: string } }[] };

export const LINKED_TUTORING = 'linked-tutoring';
export const LINKED_SESSIONS = 'linked-sessions';

/**
 * Read-only catalog rows: tutoring plans and courses (Plans & courses) and bookable session types (Settings →
 * Bookings). They are offered in the quotation and invoice picker, never stored in the catalog, and edited where they
 * come from. `parts` says which of them are switched on (Modules Store).
 */
export const linkedCatalog = (teaching: TeachingLike | null | undefined, types: AppointmentType[] | null | undefined, parts: { tutoring: boolean; serviceSessions: boolean; tutoringSessions: boolean }) => {
  const categories: (CatalogCategory & { source: 'tutoring' | 'sessions' })[] = [];
  const items: CatalogItem[] = [];
  if (parts.tutoring && teaching) {
    const cur = teachingCurrency(teaching.settings?.currency);
    const cat = { id: LINKED_TUTORING, kind: 'service' as const, name: { en: 'Tutoring', bn: 'টিউটরিং', ar: 'التدريس' }, order: 1000, active: true, source: 'tutoring' as const };
    const list: CatalogItem[] = [
      ...(teaching.plans || []).filter(p => p.visible !== false).map(p => ({
        id: `tut-${String(p.id).replace(/[^\w-]/g, '')}`.slice(0, 30), category: cat.name.en, categoryId: cat.id, kind: 'service' as const,
        title: `Tutoring plan: ${p.name}`, titleAlt: `টিউটরিং প্ল্যান: ${p.name}`, titleAr: `خطة التدريس: ${p.name}`,
        detail: `${p.days === 1 ? '1 day' : `${p.days} days`} a week · ${p.lessons} lessons a month`, detailAlt: `সপ্তাহে ${p.days} দিন · মাসে ${p.lessons}টি ক্লাস`, detailAr: `${p.days} أيام في الأسبوع · ${p.lessons} حصة في الشهر`,
        price: Math.max(0, Math.round((Number(p.price) || 0) * 100)), currency: cur, unit: 'month', active: true,
      })),
      ...(teaching.courses || []).filter(c => c.visible !== false).map(c => ({
        id: `tutc-${String(c.id).replace(/[^\w-]/g, '')}`.slice(0, 30), category: cat.name.en, categoryId: cat.id, kind: 'service' as const,
        title: `Course: ${c.name}`, titleAlt: `কোর্স: ${c.name}`, titleAr: `دورة: ${c.name}`,
        detail: c.level?.en || undefined, detailAlt: c.level?.bn || undefined, detailAr: c.level?.ar || undefined,
        price: 0, currency: cur, active: true,
      })),
    ];
    if (list.length) { categories.push(cat); items.push(...list); }
  }
  const sessions = (types || []).filter(t => t.active !== false && (typeCategory(t) === 'service' ? parts.serviceSessions : parts.tutoringSessions));
  if (sessions.length) {
    const cat = { id: LINKED_SESSIONS, kind: 'service' as const, name: { en: 'Sessions', bn: 'সেশন', ar: 'الجلسات' }, order: 1001, active: true, source: 'sessions' as const };
    categories.push(cat);
    for (const t of sessions) items.push({
      id: `ses-${String(t.id).replace(/[^\w-]/g, '')}`.slice(0, 30), category: cat.name.en, categoryId: cat.id, kind: 'service',
      title: t.title?.en || t.id, titleAlt: t.title?.bn || undefined, titleAr: t.title?.ar || undefined,
      detail: `${t.duration} min`, detailAlt: `${t.duration} মিনিট`, detailAr: `${t.duration} دقيقة`,
      price: Math.max(0, Math.round(Number(t.price) || 0)) * 100, currency: 'BDT', unit: 'session', active: true,
    });
  }
  return { categories, items };
};

/* ------------------------------------------------------------------ reviews */

/**
 * Client reviews: everything that is not from a student (or a parent). A review with its own `audience` (set by the
 * Tutoring part) follows it; older reviews are told apart by their role, then by the service they are about.
 */
export const isClientReview = (r: { audience?: unknown; role?: { en?: string } | string; service?: string }) => {
  if (r.audience === 'client' || r.audience === 'student') return r.audience === 'client';
  const role = (typeof r.role === 'string' ? r.role : r.role?.en || '').toLowerCase();
  if (/student|parent|guardian/.test(role)) return false;
  if (/client|colleague|customer/.test(role)) return true;
  return r.service !== 'quran';
};
