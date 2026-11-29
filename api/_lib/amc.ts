import { randomBytes } from 'node:crypto';
import { deleteDoc, getDoc, listDocs } from './store.js';
import { HttpError } from './http.js';
import { deleteDraft, escHtml, bnNum, listClients, loadConfig, loadDoc, mailFrame, saveDoc } from './billing.js';
import { sendMail } from './mail.js';
import { casMutate, casUpdate, clean, cleanUrl, int, loadServicesSettings, newId, nextNumber, validId } from './svcStore.js';
import { currencyOf, itemPriceIn, money, primaryLang, type BillingConfig, type BillingDoc, type Line } from '../../shared/billing.js';
import { featureOn } from '../../shared/features.js';
import {
  addDaysYmd, amcDefaults, amcSoonDays, amcStatus, amcSummary, daysBetweenYmd, isYmd, nextMonthToInvoice, nextTerm, termEnd, termMonths, todayYmd,
  type AmcContract, type AmcDefaults, type AmcInvoiceRef, type AmcLog, type AmcSummary,
} from '../../shared/services.js';

/**
 * AMC plans (Services → AMC plans): maintenance contracts with a client — what is included, the fee per month or year,
 * the term, a monthly work log (what was done, time spent, links), renewal reminders and invoices. Each contract is its
 * own record (amc/items/<id>.json) with a small index for the list; numbers (AMC-2026-0001) come from a counter.
 * Reminders and the monthly draft invoices run with the daily billing reminders (api/_lib/reminders.ts).
 */
const INDEX = 'amc/index.json';
const COUNTERS = 'amc/counters.json';
const itemPath = (id: string) => `amc/items/${id}.json`;
type Index = { contracts: AmcSummary[] };

export const listAmc = async (): Promise<AmcSummary[]> => {
  const cur = await getDoc<Index>(INDEX);
  if (cur) return cur.data.contracts;
  const paths = await listDocs('amc/items/');
  if (!paths.length) return [];
  const built = (await Promise.all(paths.map(p => getDoc<AmcContract>(p).catch(() => null)))).filter(Boolean).map(d => amcSummary(d!.data));
  const next = await casUpdate<Index>(INDEX, { contracts: [] }, now => ({ contracts: [...new Map([...built, ...now.contracts].map(c => [c.id, c])).values()].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)) }));
  return next.contracts;
};
const indexPut = (c: AmcContract) => casUpdate<Index>(INDEX, { contracts: [] }, cur => ({ contracts: [amcSummary(c), ...cur.contracts.filter(x => x.id !== c.id)] }));
const indexDrop = (id: string) => casUpdate<Index>(INDEX, { contracts: [] }, cur => ({ contracts: cur.contracts.filter(x => x.id !== id) }));

export const loadAmc = async (id: unknown): Promise<AmcContract> => {
  if (!validId(id)) throw new HttpError(400, 'Unknown contract', 'bad_id');
  const d = await getDoc<AmcContract>(itemPath(id));
  if (!d) throw new HttpError(404, 'Contract not found', 'not_found');
  return d.data;
};
/** Change a contract with compare-and-set and keep the index in step. */
const mutate = async (id: string, fn: (c: AmcContract) => AmcContract) => {
  const c = await casMutate<AmcContract>(itemPath(id), cur => ({ ...fn(cur), updatedAt: new Date().toISOString() }));
  await indexPut(c);
  return c;
};
const insert = async (c: AmcContract) => {
  await casUpdate<AmcContract | null>(itemPath(c.id), null, cur => { if (cur) throw new HttpError(409, 'Busy, please try again.', 'busy'); return c; });
  await indexPut(c);
  return c;
};

/** The included services: catalog items (their English name is kept) or typed names. */
const cleanItems = (v: unknown, cfg: BillingConfig) => (Array.isArray(v) ? v : []).slice(0, 40).map((x: any) => {
  const id = clean(x?.catalogId, 30).replace(/[^\w-]/g, '');
  const it = id ? cfg.catalog.find(c => c.id === id) : undefined;
  return { catalogId: it ? it.id : undefined, title: clean(x?.title, 160) || it?.title || '' };
}).filter(x => x.title);

/** Create or update a contract from the dashboard form. Logs, invoices and renewals have their own actions. */
export const saveAmc = async (body: any): Promise<{ contract: AmcContract; before?: AmcContract }> => {
  const cfg = await loadConfig();
  const defs = amcDefaults((await loadServicesSettings()).services);
  const clients = await listClients();
  const existing = validId(body?.id) ? (await getDoc<AmcContract>(itemPath(body.id)))?.data : undefined;
  const client = clients.find(c => c.id === body?.clientId) || (existing ? { id: existing.clientId, name: existing.clientName, company: '' } : undefined);
  if (!client) throw new HttpError(400, 'Choose a client first.', 'no_client');
  const title = clean(body?.title, 160);
  if (title.length < 2) throw new HttpError(400, 'Give the plan a name.', 'no_title');
  const start = isYmd(body?.startDate) ? body.startDate : existing?.startDate || todayYmd();
  const end = isYmd(body?.endDate) ? body.endDate : existing?.endDate || termEnd(start, defs.months);
  if (end <= start) throw new HttpError(400, 'The end date must be after the start date.', 'bad_dates');
  const codes = cfg.currencies.map(c => c.code);
  const fields = (c: AmcContract): AmcContract => ({
    ...c,
    clientId: client.id, clientName: client.company || client.name, title,
    items: cleanItems(body?.items, cfg),
    fee: int(body?.fee, 0, 1e13, 0),
    currency: codes.includes(body?.currency) ? body.currency : c.currency || defs.currency,
    cycle: body?.cycle === 'yearly' ? 'yearly' : 'monthly',
    startDate: start, endDate: end,
    autoInvoice: body?.cycle !== 'yearly' && !!body?.autoInvoice,
    notes: clean(body?.notes, 2000, true) || undefined,
  });
  if (existing) return { contract: await mutate(existing.id, fields), before: existing };
  const now = new Date().toISOString();
  const c = fields({ id: newId(), number: await nextNumber(COUNTERS, 'AMC'), clientId: '', clientName: '', title, items: [], fee: 0, currency: defs.currency, cycle: defs.cycle, startDate: start, endDate: end, autoInvoice: false, logs: [], invoices: [], createdAt: now, updatedAt: now });
  return { contract: await insert(c) };
};

export const deleteAmc = async (id: unknown) => {
  const c = await loadAmc(id);
  if (c.invoices.length) throw new HttpError(409, 'This contract has invoices. Cancel it instead.', 'in_use');
  await deleteDoc(itemPath(c.id));
  await indexDrop(c.id);
  return c;
};

/** Add or change one work-log entry (what was done, minutes, links), or remove it (`remove: true`). */
export const saveAmcLog = async (id: unknown, body: any): Promise<AmcContract> => {
  const c = await loadAmc(id);
  const logId = clean(body?.id, 24).replace(/[^\w-]/g, '');
  if (body?.remove) return mutate(c.id, x => ({ ...x, logs: x.logs.filter(l => l.id !== logId) }));
  const work = clean(body?.work, 1500, true);
  if (work.length < 2) throw new HttpError(400, 'Write what was done.', 'no_work');
  const date = isYmd(body?.date) ? body.date : todayYmd();
  const entry: AmcLog = {
    id: logId || newId().slice(0, 12), date, work, minutes: int(body?.minutes, 0, 100_000, 0),
    links: (Array.isArray(body?.links) ? body.links : []).slice(0, 10).map((x: any) => ({ id: clean(x?.id, 24).replace(/[^\w-]/g, '') || newId().slice(0, 12), label: clean(x?.label, 80), url: cleanUrl(x?.url) })).filter((x: any) => x.url),
  };
  return mutate(c.id, x => {
    if (x.logs.length >= 600 && !x.logs.some(l => l.id === entry.id)) throw new HttpError(409, 'This contract has too many log entries.', 'too_many');
    return { ...x, logs: [...x.logs.filter(l => l.id !== entry.id), entry].sort((a, b) => b.date.localeCompare(a.date)) };
  });
};

export const cancelAmc = async (id: unknown, cancel: boolean) => {
  const c = await loadAmc(id);
  return mutate(c.id, x => ({ ...x, cancelled: cancel || undefined, cancelledAt: cancel ? new Date().toISOString() : undefined }));
};

/** Renew: a new contract for the next term (same client, services, fee and cycle); this one shows as renewed. */
export const renewAmc = async (id: unknown): Promise<{ contract: AmcContract; next: AmcContract }> => {
  const c = await loadAmc(id);
  if (c.cancelled) throw new HttpError(409, 'This contract is cancelled.', 'cancelled');
  if (c.renewedToId) { const next = await loadAmc(c.renewedToId).catch(() => null); if (next) return { contract: c, next }; }
  const term = nextTerm(c);
  const now = new Date().toISOString();
  const next: AmcContract = {
    ...c, id: newId(), number: await nextNumber(COUNTERS, 'AMC'), startDate: term.start, endDate: term.end, logs: [], cancelled: undefined, cancelledAt: undefined,
    renewedToId: undefined, renewedToNumber: undefined, renewedFromId: c.id, reminders: undefined, createdAt: now, updatedAt: now,
    // A renewal invoice made before renewing belongs to the new term.
    invoices: c.invoices.filter(i => i.kind === 'renewal' && i.period.startsWith(term.start)).map(i => ({ ...i, kind: 'term' as const })),
  };
  await insert(next);
  const contract = await mutate(c.id, x => {
    if (x.renewedToId) throw new HttpError(409, 'Already renewed.', 'already');
    return { ...x, renewedToId: next.id, renewedToNumber: next.number };
  }).catch(async e => { await deleteDoc(itemPath(next.id)).catch(() => {}); await indexDrop(next.id).catch(() => {}); throw e; });
  return { contract, next };
};

/** The invoice line(s) of a contract for a period. */
const amcLines = (c: AmcContract, kind: AmcInvoiceRef['kind'], period: string, cfg: BillingConfig): Line[] => {
  const months = kind === 'monthly' ? 1 : termMonths(kind === 'renewal' ? { startDate: period.slice(0, 10), endDate: period.slice(11) } : c);
  const what = c.items.map(i => i.title).join(', ');
  const per = kind === 'monthly' ? period : period.replace('/', ' – ');
  const yearly = c.cycle === 'yearly';
  return [{
    id: newId().slice(0, 12), title: `${c.title} (${c.number})`, detail: `${per}${what ? ` · ${what}` : ''}`.slice(0, 400),
    qty: yearly ? Math.round(months / 12 * 100) / 100 : months, price: c.fee, priceCurrency: cfg.currencies.some(x => x.code === c.currency) ? c.currency : undefined,
    unit: yearly ? 'year' : 'month', category: 'AMC',
  }];
};

/**
 * Make an invoice for a contract: `renewal` (the next term), `monthly` (one month, the first not invoiced yet unless
 * `period` names one) or `term` (the whole current term). A draft invoice; once per period.
 */
export const invoiceAmc = async (id: unknown, kind: unknown, periodIn?: unknown): Promise<{ contract: AmcContract; invoice: BillingDoc; created: boolean }> => {
  const c = await loadAmc(id);
  const k: AmcInvoiceRef['kind'] = kind === 'monthly' ? 'monthly' : kind === 'term' ? 'term' : 'renewal';
  if (c.cancelled) throw new HttpError(409, 'This contract is cancelled.', 'cancelled');
  if (!c.fee) throw new HttpError(400, 'Set the fee first.', 'no_fee');
  let period: string;
  if (k === 'monthly') {
    if (c.cycle !== 'monthly') throw new HttpError(400, 'Monthly invoices are for monthly plans.', 'not_monthly');
    const p = typeof periodIn === 'string' && /^\d{4}-\d{2}$/.test(periodIn) ? periodIn : nextMonthToInvoice(c);
    if (!p) throw new HttpError(409, 'Every month of this contract is invoiced.', 'all_invoiced');
    period = p;
  } else if (k === 'renewal') { const t = nextTerm(c); period = `${t.start}/${t.end}`; }
  else period = `${c.startDate}/${c.endDate}`;
  const had = c.invoices.find(i => i.kind === k && i.period === period);
  if (had) { const inv = await loadDoc(had.id).catch(() => null); if (inv) return { contract: c, invoice: inv, created: false }; }
  const cfg = await loadConfig();
  const invoice = await saveDoc({ kind: 'invoice', clientId: c.clientId, currency: c.currency, lines: amcLines(c, k, period, cfg), project: { title: c.title, ref: c.number, period: period.replace('/', ' – ') } });
  try {
    const contract = await mutate(c.id, x => {
      if (x.invoices.some(i => i.kind === k && i.period === period && i.id !== invoice.id)) throw new HttpError(409, 'This period is already invoiced.', 'already');
      return { ...x, invoices: [...x.invoices.filter(i => !(i.kind === k && i.period === period)), { id: invoice.id, number: invoice.number || undefined, period, kind: k, at: new Date().toISOString() }] };
    });
    return { contract, invoice, created: true };
  } catch (e) {
    // Another request invoiced the same period at the same moment: drop this draft, keep theirs.
    await deleteDraft(invoice.id).catch(() => {});
    throw e;
  }
};

/** Contracts whose term ends within `days` (or ended up to 30 days ago) and that are not renewed or cancelled: Money → Renewals. */
export const amcRenewals = async (days = 60, today = todayYmd()) => {
  const defs = amcDefaults((await loadServicesSettings()).services);
  return (await listAmc())
    .filter(c => !c.cancelled && !c.renewedToId && daysBetweenYmd(today, c.endDate) <= days && daysBetweenYmd(today, c.endDate) >= -30)
    .map(c => ({ id: c.id, number: c.number, title: c.title, clientName: c.clientName, endDate: c.endDate, fee: c.fee, currency: c.currency, cycle: c.cycle, status: amcStatus(c, today, amcSoonDays(defs)) }))
    .sort((a, b) => a.endDate.localeCompare(b.endDate));
};

/* ------------------------------------------------------------------ daily run (with the billing reminders) */

type Lang = 'en' | 'bn' | 'ar';
const TX: Record<string, Record<Lang, string>> = {
  hello: { en: 'Assalamu alaikum', bn: 'আসসালামু আলাইকুম', ar: 'السلام عليكم' },
  title: { en: 'Your maintenance plan ends soon', bn: 'আপনার রক্ষণাবেক্ষণ চুক্তির মেয়াদ শেষ হচ্ছে', ar: 'خطة الصيانة الخاصة بكم تنتهي قريبًا' },
  text: { en: 'Your plan {p} ends on {d}. Reply to this email or message us to renew it, and we will send the invoice for the next term.', bn: 'আপনার চুক্তি {p}-এর মেয়াদ শেষ হবে {d} তারিখে। নবায়ন করতে এই ইমেইলের উত্তর দিন বা আমাদের বার্তা পাঠান, আমরা পরের মেয়াদের ইনভয়েস পাঠিয়ে দেব।', ar: 'تنتهي خطتكم {p} في {d}. ردّوا على هذه الرسالة أو راسلونا لتجديدها وسنرسل فاتورة الفترة التالية.' },
  plan: { en: 'Plan', bn: 'চুক্তি', ar: 'الخطة' },
  ends: { en: 'Ends on', bn: 'মেয়াদ শেষ', ar: 'تاريخ الانتهاء' },
  fee: { en: 'Fee', bn: 'ফি', ar: 'الرسوم' },
  month: { en: 'per month', bn: 'প্রতি মাসে', ar: 'شهريًا' },
  year: { en: 'per year', bn: 'প্রতি বছর', ar: 'سنويًا' },
  renew: { en: 'Renew my plan', bn: 'চুক্তি নবায়ন করুন', ar: 'جدّد خطتي' },
};
const fill = (s: string, v: Record<string, string>) => s.replace(/\{(\w+)\}/g, (m, k) => (k in v ? v[k] : m));

export type AmcRunItem = { docId: string; number: string; client: string; kind: 'renewal'; to: string; ok: boolean; note?: string };
const SENDING_MS = 5 * 60_000;

/**
 * Once a day, with the billing reminders: (1) the client's renewal reminder at each reminder window before the end
 * date (claimed on the contract first, so it goes once however often the run starts), (2) for monthly plans with
 * "make invoices every month" on, a draft invoice for the month that started (the owner checks and issues it).
 */
export const amcDaily = async (o: { day: string; dryRun: boolean; now: number; origin: string; cfg: BillingConfig; emailReady: boolean; send: (to: string, subject: string, html: string) => Promise<boolean> }) => {
  const sent: AmcRunItem[] = [];
  let drafts = 0;
  const { services, settings } = await loadServicesSettings();
  if (!featureOn(settings, 'services.amc')) return { sent, drafts };
  const defs = amcDefaults(services);
  const list = (await listAmc()).filter(c => !c.cancelled && !c.renewedToId);
  const clients = await listClients();
  const r = o.cfg.reminders;
  for (const s of list) {
    const left = daysBetweenYmd(o.day, s.endDate);
    const th = defs.reminderDays.find(x => left >= 0 && left <= x);
    const client = clients.find(x => x.id === s.clientId);
    if (th && r.enabled && r.renewalToClient && o.emailReady && client?.email) {
      const key = `amc:${s.endDate}:${th}`;
      const item: AmcRunItem = { docId: s.id, number: s.number, client: s.clientName, kind: 'renewal', to: client.email, ok: true };
      const c = await loadAmc(s.id).catch(() => null);
      const live = (x: { key: string; ok: boolean; pending?: boolean; at: string }) => x.key === key && x.ok !== false && !(x.pending && o.now - Date.parse(x.at) > SENDING_MS);
      if (c && !(c.reminders || []).some(live)) {
        if (o.dryRun) sent.push(item);
        else {
          const nonce = randomBytes(6).toString('hex');
          const claimed = await mutate(c.id, x => ((x.reminders || []).some(live) ? x : { ...x, reminders: [...(x.reminders || []).filter(y => y.key !== key).slice(-20), { key, at: new Date(o.now).toISOString(), ok: true, pending: true, id: nonce }] })).catch(() => null);
          if (claimed?.reminders?.some(x => x.key === key && x.id === nonce)) {
            const lang: Lang = client.print ? primaryLang(client.print) : 'en';
            const tx = (k: string) => TX[k][lang];
            const n = (v: string) => escHtml(lang === 'bn' ? bnNum(v) : v);
            const cur = currencyOf(c.currency, o.cfg.currencies);
            const html = mailFrame(o.cfg, lang, tx('title'), `${tx('hello')} ${escHtml(client.name)},<br>${fill(tx('text'), { p: `<b>${escHtml(c.title)}</b>`, d: `<b>${n(c.endDate)}</b>` })}`,
              [[tx('plan'), `${escHtml(c.title)} · ${n(c.number)}`], [tx('ends'), n(c.endDate), true], ...(c.fee ? [[tx('fee'), `${escHtml(money(c.fee, cur, { bn: lang === 'bn' }))} ${tx(c.cycle === 'yearly' ? 'year' : 'month')}`] as [string, string]] : [])],
              [tx('renew'), o.cfg.company.email ? `mailto:${o.cfg.company.email}?subject=${encodeURIComponent(`${c.number} · ${c.title}`)}` : o.origin], '');
            const ok = await o.send(client.email, `${tx('title')} · ${c.title} · ${c.endDate}`, html).catch(() => false);
            await mutate(c.id, x => ({ ...x, reminders: (x.reminders || []).map(y => (y.key === key && y.id === nonce ? { ...y, pending: undefined, ok } : y)) })).catch(() => null);
            sent.push({ ...item, ok, note: ok ? undefined : 'send failed' });
          }
        }
      }
    }
    // Monthly draft invoice for the month that has started (never for a month before the contract or after it)
    if (s.cycle === 'monthly' && s.autoInvoice && s.fee > 0 && s.startDate <= o.day && s.endDate >= `${o.day.slice(0, 7)}-01`) {
      const month = o.day.slice(0, 7);
      if (!s.invoices.some(i => i.kind === 'monthly' && i.period === month)) {
        if (o.dryRun) drafts++;
        else if (await invoiceAmc(s.id, 'monthly', month).then(() => true, () => false)) drafts++;
      }
    }
  }
  return { sent, drafts };
};

/** The owner's daily summary: contracts ending within the reminder window (shown with the billing renewals). */
export const amcEndingSoon = async (day: string) => {
  const { services, settings } = await loadServicesSettings();
  if (!featureOn(settings, 'services.amc')) return [];
  const soon = amcSoonDays(amcDefaults(services));
  return (await listAmc()).filter(c => !c.cancelled && !c.renewedToId && daysBetweenYmd(day, c.endDate) >= 0 && daysBetweenYmd(day, c.endDate) <= soon)
    .map(c => ({ title: `${c.title} (${c.number})`, client: c.clientName, date: c.endDate, left: daysBetweenYmd(day, c.endDate) }));
};

/** For the bell: contracts that entered their reminder window (one event per contract and end date). */
export const amcBellEvents = async (today: string) => {
  const { services, settings } = await loadServicesSettings();
  if (!featureOn(settings, 'services.amc')) return [];
  const soon = amcSoonDays(amcDefaults(services));
  return (await listAmc()).filter(c => !c.cancelled && !c.renewedToId && daysBetweenYmd(today, c.endDate) <= soon && daysBetweenYmd(today, c.endDate) >= -7)
    .map(c => ({ id: c.id, number: c.number, clientName: c.clientName, endDate: c.endDate, from: addDaysYmd(c.endDate, -soon) }));
};

export type { AmcDefaults };
