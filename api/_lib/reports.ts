import { getDoc, listDocs } from './store.js';
import { listIndex, loadConfig, type Summary } from './billing.js';
import { effective, loadSettings } from './booking.js';
import { ownerToday } from './promo.js';
import { teamCostsFor } from './team.js';
import { catalogCategories, computeTotals, itemCategory, lineIncluded, primaryLang, printOf, type BillingConfig, type BillingDoc } from '../../shared/billing.js';
import { bookingCategory, type Bi, type Booking } from '../../shared/appointments.js';
import {
  addTo, daysBetween, inRange, methodTotals, monthRange, receivablesAging, revenueByMonth, sumBy,
  type OpenInvoice, type PaymentRow, type PerCurrency,
} from '../../shared/money.js';

/**
 * Payments and Reports (Dashboard → Money). Everything is worked out from the stored documents: invoices and their
 * receipts, quotations, and bookings with a verified payment. Amounts stay per currency; nothing is converted.
 */

const ymd = (v: unknown) => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : '');

/** Reads documents in small parallel batches (the store may be a remote database). */
const readAll = async <T,>(paths: string[]): Promise<T[]> => {
  const out: T[] = [];
  for (let i = 0; i < paths.length; i += 8) {
    const docs = await Promise.all(paths.slice(i, i + 8).map(p => getDoc<T>(p).catch(() => null)));
    for (const d of docs) if (d) out.push(d.data);
  }
  return out;
};

/** Every issued invoice (not drafts) with its lines and receipts. */
const loadInvoices = async (idx: Summary[]) => readAll<BillingDoc>(idx.filter(s => s.kind === 'invoice' && s.status !== 'draft').map(s => `billing/docs/${s.id}.json`));

/** All bookings as they stand (an unpaid hold that ran out reads as cancelled). Read only: nothing is changed. */
export const loadBookingsReadOnly = async (): Promise<Booking[]> =>
  (await readAll<Booking>((await listDocs('bookings/')).filter(n => n.endsWith('.json')))).map(effective);

/** What the guest paid in whole taka: the stored price, else the "৳500" label (older bookings). */
export const bookingPaidTaka = (b: Booking): number => {
  if (!b.payment) return 0;
  if (typeof b.payment.price === 'number') return b.payment.price;
  const m = /^৳\s*([\d,]+(?:\.\d+)?)\s*$/.exec(b.payment.amount || '');
  return m ? Number(m[1].replace(/,/g, '')) : 0;
};
/**
 * A booking whose payment you verified (the money is in). A session cancelled afterwards keeps its payment: cancelling
 * does not refund anything (bookings have no refund record), so the money still counts as received.
 */
const bookingPaid = (b: Booking) => !!b.payment?.verifiedAt && bookingPaidTaka(b) > 0;

/** Receipts of invoices and verified booking payments, newest first. */
export const paymentRows = (invoices: BillingDoc[], bookings: Booking[]): PaymentRow[] => {
  const rows: PaymentRow[] = [];
  for (const d of invoices) for (const p of d.payments || []) {
    rows.push({
      id: p.id, source: 'invoice', date: p.paidAt.slice(0, 10), at: p.paidAt, number: p.number, docId: d.id, docNumber: d.number || '',
      client: d.client.company || d.client.name, clientId: d.clientId, method: p.method, reference: p.reference, amount: p.amount, currency: d.currency, note: p.note,
    });
  }
  for (const b of bookings) if (bookingPaid(b)) {
    rows.push({
      id: b.id, source: 'booking', date: b.payment!.verifiedAt.slice(0, 10), at: b.payment!.verifiedAt, number: b.id, client: b.name,
      method: b.payment!.method || '—', reference: b.payment!.txId || undefined, amount: bookingPaidTaka(b) * 100, currency: 'BDT', typeId: b.typeId,
      note: [b.promo ? `Promo ${b.promo.code}` : '', b.status === 'cancelled' ? 'Session cancelled' : ''].filter(Boolean).join(' · ') || undefined,
    });
  }
  return rows.sort((a, b) => b.at.localeCompare(a.at));
};

/** Invoices with money still owed (issued or partly paid), most late first. */
export const openInvoices = (invoices: BillingDoc[], cfg: BillingConfig, today: string): OpenInvoice[] =>
  invoices.filter(d => d.status === 'issued' || d.status === 'partially_paid').map(d => {
    const t = computeTotals(d, cfg.currencies);
    const last = (d.reminders || []).filter(r => r.ok && !r.pending).map(r => r.at).sort().pop();
    return {
      id: d.id, number: d.number || '', client: d.client.company || d.client.name, clientId: d.clientId, email: d.client.email || undefined, phone: d.client.phone || undefined,
      currency: d.currency, total: t.total, paid: t.paid, balance: Math.max(0, t.balance), issueDate: d.issueDate, dueDate: d.dueDate,
      daysLate: d.dueDate ? daysBetween(d.dueDate, today) : 0, lang: primaryLang(printOf(d)), link: `/i/${d.id}.${d.token}`,
      remindersOff: d.remindersOff || undefined, lastReminder: last,
    };
  }).filter(o => o.balance > 0).sort((a, b) => b.daysLate - a.daysLate || b.balance - a.balance);

/* ------------------------------------------------------------------ Payments page */

export const paymentsData = async (opts: { today?: string } = {}) => {
  const [cfg, idx, bookings, today] = await Promise.all([loadConfig(), listIndex(), loadBookingsReadOnly(), opts.today ? Promise.resolve(opts.today) : ownerToday()]);
  const invoices = await loadInvoices(idx);
  const rows = paymentRows(invoices, bookings);
  const open = openInvoices(invoices, cfg, today);
  const overdue = open.filter(o => o.daysLate > 0);
  const [m0, m1] = monthRange(today);
  const [l0, l1] = monthRange(today, -1);
  const y = today.slice(0, 4);
  const sum = (from: string, to: string) => sumBy(rows.filter(r => inRange(r.date, from, to)), r => r.currency, r => r.amount);
  return {
    today,
    rows,
    chase: open,
    kpis: {
      thisMonth: sum(m0, m1), lastMonth: sum(l0, l1), thisYear: sum(`${y}-01-01`, `${y}-12-31`),
      outstanding: { amounts: sumBy(open, o => o.currency, o => o.balance), count: open.length },
      overdue: { amounts: sumBy(overdue, o => o.currency, o => o.balance), count: overdue.length },
    },
    methods: methodTotals(rows.filter(r => inRange(r.date, m0, m1))),
    currencies: cfg.currencies.map(c => c.code),
    defaultCurrency: cfg.defaultCurrency,
  };
};

/* ------------------------------------------------------------------ tutoring income on its own */

/**
 * Tutoring money (monthly fees and paid programs, api/_lib/tutoring/money.ts) is invoiced with lines in the category
 * "Tutoring"; booked classes are tutoring by their session type's category. Everything else counts as services.
 */
export const TUTORING_CATEGORY = 'Tutoring';
export const isTutoringInvoice = (d: Pick<BillingDoc, 'lines'>) => d.lines.some(l => l.category === TUTORING_CATEGORY);
export const businessSplit = (rows: PaymentRow[], invoices: BillingDoc[], bookings: Booking[], types: Parameters<typeof bookingCategory>[1]) => {
  const tutDocs = new Set(invoices.filter(isTutoringInvoice).map(d => d.id));
  const byId = new Map(bookings.map(b => [b.id, b]));
  const isTut = (r: PaymentRow) => (r.source === 'invoice' ? tutDocs.has(r.docId || '') : (() => { const b = byId.get(r.id); return !!b && bookingCategory(b, types) === 'tutoring'; })());
  return { tutoring: sumBy(rows.filter(isTut), r => r.currency, r => r.amount), services: sumBy(rows.filter(r => !isTut(r)), r => r.currency, r => r.amount) };
};

/* ------------------------------------------------------------------ Reports page */

export type ReportQuery = { from?: string; to?: string; today?: string };

export const reportsData = async (q: ReportQuery = {}) => {
  const [cfg, idx, bookings, settings, today] = await Promise.all([loadConfig(), listIndex(), loadBookingsReadOnly(), loadSettings(), q.today ? Promise.resolve(q.today) : ownerToday()]);
  const from = ymd(q.from) || `${today.slice(0, 4)}-01-01`;
  const to = ymd(q.to) || today;
  const invoices = await loadInvoices(idx);
  const rows = paymentRows(invoices, bookings);
  const inPeriod = rows.filter(r => inRange(r.date, from, to));

  // Sales by category: lines of invoices issued in the period (not void), after line discounts, before tax
  const cats = catalogCategories(cfg);
  const byCat = new Map<string, PerCurrency>();
  const promoOff: PerCurrency = {};
  const invoiced: PerCurrency = {};
  for (const d of invoices) {
    if (d.status === 'void' || !d.issueDate || !inRange(d.issueDate, from, to)) continue;
    const t = computeTotals(d, cfg.currencies);
    addTo(invoiced, d.currency, t.total);
    d.lines.forEach((l, i) => {
      const c = t.lines[i];
      if (!c?.included || !lineIncluded(d, l)) return;
      if (l.promo) { addTo(promoOff, d.currency, -c.amount); return; }
      const item = l.catalogId ? cfg.catalog.find(x => x.id === l.catalogId) : undefined;
      const cat = item ? itemCategory(item, cats) : l.category ? cats.find(k => k.name.en.toLowerCase() === l.category!.toLowerCase()) : undefined;
      const key = cat?.id || (l.category ? `tag:${l.category}` : '');
      byCat.set(key, addTo(byCat.get(key) || {}, d.currency, c.amount));
    });
  }
  const byCategory = [...byCat.entries()].map(([key, amounts]) => {
    const cat = cats.find(c => c.id === key);
    return { id: key, name: cat ? cat.name : key.startsWith('tag:') ? { en: key.slice(4) } : null, kind: cat?.kind, amounts };
  });

  // Top clients: money received in the period, per currency
  const clientMap = new Map<string, { client: string; currency: string; received: number; payments: number }>();
  for (const r of inPeriod) {
    const k = `${r.clientId || `b:${r.client.toLowerCase()}`}|${r.currency}`;
    const x = clientMap.get(k) || { client: r.client, currency: r.currency, received: 0, payments: 0 };
    x.received += r.amount; x.payments++;
    clientMap.set(k, x);
  }
  const topClients = [...clientMap.values()].sort((a, b) => a.currency.localeCompare(b.currency) || b.received - a.received);

  // Bookings by session type (sessions starting in the period)
  const typeTitle = new Map<string, Bi>(settings.types.map(t => [t.id, t.title]));
  const byType = new Map<string, { typeId: string; title: Bi; total: number; confirmed: number; cancelled: number; paid: number; revenue: number; promoOff: number }>();
  for (const b of bookings) {
    const day = b.start.slice(0, 10);
    if (!inRange(day, from, to)) continue;
    const x = byType.get(b.typeId) || { typeId: b.typeId, title: typeTitle.get(b.typeId) || b.typeTitle, total: 0, confirmed: 0, cancelled: 0, paid: 0, revenue: 0, promoOff: 0 };
    x.total++;
    if (b.status === 'cancelled') x.cancelled++; else if (b.status === 'confirmed') x.confirmed++;
    if (bookingPaid(b)) { x.paid++; x.revenue += bookingPaidTaka(b) * 100; }
    if (b.promo && (b.status !== 'cancelled' || bookingPaid(b))) x.promoOff += b.promo.off * 100;
    byType.set(b.typeId, x);
  }
  const bookingsByType = [...byType.values()].sort((a, b) => b.total - a.total);

  // Quotations sent in the period: how many were accepted
  const quotes = idx.filter(s => s.kind === 'quotation' && s.status !== 'draft' && !!s.issueDate && inRange(s.issueDate, from, to));
  const won = quotes.filter(s => s.status === 'accepted' || s.status === 'converted');
  const lost = quotes.filter(s => s.status === 'rejected');
  const waiting = quotes.filter(s => s.status === 'sent');
  const expired = waiting.filter(s => s.dueDate && s.dueDate < today);
  const quotations = {
    sent: quotes.length, accepted: won.length, declined: lost.length, waiting: waiting.length - expired.length, expired: expired.length,
    rate: quotes.length ? Math.round((won.length / quotes.length) * 1000) / 10 : 0,
    // Decided ones only (accepted or declined): leaves out quotations still waiting for an answer
    decidedRate: won.length + lost.length ? Math.round((won.length / (won.length + lost.length)) * 1000) / 10 : 0,
    value: sumBy(quotes, s => s.currency, s => s.total), wonValue: sumBy(won, s => s.currency, s => s.total),
  };

  const open = openInvoices(invoices, cfg, today);
  const received = sumBy(inPeriod, r => r.currency, r => r.amount);
  return {
    from, to, today,
    received,
    // Team payouts are costs: per month, in total, and income − team costs per currency (api/_lib/team.ts)
    teamCosts: await teamCostsFor(from, to, received),
    // Received in the period, split by business: Tutoring (fees, programs, class bookings) and Services
    byBusiness: businessSplit(inPeriod, invoices, bookings, settings.types),
    invoiced,
    promoOff,
    revenueByMonth: revenueByMonth(rows, from, to),
    aging: receivablesAging(open),
    open,
    byCategory,
    topClients,
    bookingsByType,
    quotations,
    methods: methodTotals(inPeriod),
    defaultCurrency: cfg.defaultCurrency,
  };
};
