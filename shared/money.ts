/**
 * Money pages (Payments, Reports): pure helpers shared by the API (api/_lib/reports.ts), the dashboard and tests.
 * Amounts are minor units. Different currencies are NEVER added together: every total is kept per currency.
 */

/** One payment received (or refunded): an invoice receipt, or a verified booking payment. */
export type PaymentRow = {
  id: string;
  source: 'invoice' | 'booking';
  /** YYYY-MM-DD (the day it was paid). */
  date: string;
  at: string;
  /** Receipt number (invoices) or booking reference. */
  number: string;
  docId?: string;
  docNumber?: string;
  client: string;
  clientId?: string;
  method: string;
  reference?: string;
  amount: number;
  currency: string;
  note?: string;
  /** Booking session type id (bookings only). */
  typeId?: string;
};

/** An invoice that is not fully paid: what is owed, since when, and how to reach the client. */
export type OpenInvoice = {
  id: string;
  number: string;
  client: string;
  clientId: string;
  email?: string;
  phone?: string;
  currency: string;
  total: number;
  paid: number;
  balance: number;
  issueDate: string | null;
  dueDate: string | null;
  /** Days past the due date (0 or less = not due yet). */
  daysLate: number;
  /** The document's main language (messages to the client use it). */
  lang: 'en' | 'bn' | 'ar';
  /** Path of the client's link: /i/<id>.<secret>. */
  link: string;
  remindersOff?: boolean;
  lastReminder?: string;
};

export type PerCurrency = Record<string, number>;

export const addTo = (m: PerCurrency, currency: string, amount: number) => { m[currency] = (m[currency] || 0) + amount; return m; };
export const sumBy = <T,>(rows: T[], cur: (r: T) => string, amt: (r: T) => number): PerCurrency => rows.reduce((m, r) => addTo(m, cur(r), amt(r)), {} as PerCurrency);
/** Currencies with a non-zero amount, the main one first. */
export const currenciesOf = (m: PerCurrency, main = 'BDT') => Object.keys(m).filter(c => m[c]).sort((a, b) => (a === main ? -1 : b === main ? 1 : a.localeCompare(b)));

export const daysBetween = (from: string, to: string) => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
export const inRange = (ymd: string, from?: string, to?: string) => (!from || ymd >= from) && (!to || ymd <= to);

/** First and last day of the month `offset` months from `today` (YYYY-MM-DD). */
export const monthRange = (today: string, offset = 0): [string, string] => {
  const [y, m] = today.split('-').map(Number);
  const first = new Date(Date.UTC(y, m - 1 + offset, 1));
  const last = new Date(Date.UTC(y, m + offset, 0));
  return [first.toISOString().slice(0, 10), last.toISOString().slice(0, 10)];
};

/** Ready-made ranges for the date pickers. */
export type RangePreset = 'this-month' | 'last-month' | 'this-quarter' | 'this-year' | 'last-year' | 'last-12' | 'all';
export const RANGE_PRESETS: RangePreset[] = ['this-month', 'last-month', 'this-quarter', 'this-year', 'last-year', 'last-12', 'all'];
export const presetRange = (p: RangePreset, today: string): [string, string] => {
  const y = Number(today.slice(0, 4)), m = Number(today.slice(5, 7));
  switch (p) {
    case 'this-month': return monthRange(today);
    case 'last-month': return monthRange(today, -1);
    case 'this-quarter': { const q = Math.floor((m - 1) / 3) * 3; return [new Date(Date.UTC(y, q, 1)).toISOString().slice(0, 10), new Date(Date.UTC(y, q + 3, 0)).toISOString().slice(0, 10)]; }
    case 'this-year': return [`${y}-01-01`, `${y}-12-31`];
    case 'last-year': return [`${y - 1}-01-01`, `${y - 1}-12-31`];
    case 'last-12': return [monthRange(today, -11)[0], monthRange(today)[1]];
    default: return ['', ''];
  }
};

/** Months from `from` to `to` (YYYY-MM), at most 60. */
export const monthsIn = (from: string, to: string) => {
  const out: string[] = [];
  let [y, m] = from.slice(0, 7).split('-').map(Number);
  const end = to.slice(0, 7);
  while (out.length < 60) {
    const k = `${y}-${String(m).padStart(2, '0')}`;
    out.push(k);
    if (k >= end) break;
    m++; if (m > 12) { m = 1; y++; }
  }
  return out;
};

/** Payment rows in a range, summed per month and currency. */
export const revenueByMonth = (rows: PaymentRow[], from: string, to: string) => {
  const months = monthsIn(from, to);
  const by: Record<string, PerCurrency> = Object.fromEntries(months.map(k => [k, {}]));
  for (const r of rows) if (inRange(r.date, from, to) && by[r.date.slice(0, 7)]) addTo(by[r.date.slice(0, 7)], r.currency, r.amount);
  return months.map(month => ({ month, amounts: by[month] }));
};

/** Payment rows per method (and currency). */
export const methodTotals = (rows: PaymentRow[]) => {
  const by = new Map<string, { method: string; count: number; amounts: PerCurrency }>();
  for (const r of rows) {
    const k = r.method || '—';
    const x = by.get(k) || { method: k, count: 0, amounts: {} };
    x.count++; addTo(x.amounts, r.currency, r.amount);
    by.set(k, x);
  }
  return [...by.values()].sort((a, b) => b.count - a.count);
};

export type AgingBucket = 'current' | 'd1_30' | 'd31_60' | 'd61_90' | 'd90p';
export const AGING_BUCKETS: AgingBucket[] = ['current', 'd1_30', 'd31_60', 'd61_90', 'd90p'];
export const agingBucket = (daysLate: number): AgingBucket => (daysLate <= 0 ? 'current' : daysLate <= 30 ? 'd1_30' : daysLate <= 60 ? 'd31_60' : daysLate <= 90 ? 'd61_90' : 'd90p');

/** What clients owe, by how late it is, per currency. */
export const receivablesAging = (open: OpenInvoice[]) => {
  const buckets = Object.fromEntries(AGING_BUCKETS.map(b => [b, { count: 0, amounts: {} as PerCurrency }])) as Record<AgingBucket, { count: number; amounts: PerCurrency }>;
  for (const o of open) { const b = buckets[agingBucket(o.daysLate)]; b.count++; addTo(b.amounts, o.currency, o.balance); }
  return { buckets, total: sumBy(open, o => o.currency, o => o.balance), count: open.length };
};

/** Rows → CSV text (quoted where needed; a leading =, +, - or @ is defused so spreadsheets never run it). */
export const toCsv = (head: string[], rows: (string | number | null | undefined)[][]) => {
  const cell = (v: string | number | null | undefined) => {
    let s = v === null || v === undefined ? '' : String(v);
    if (typeof v === 'string' && /^[=+\-@\t\r]/.test(s) && !/^-?\d+(\.\d+)?$/.test(s)) s = `'${s}`;
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return [head, ...rows].map(r => r.map(cell).join(',')).join('\r\n');
};

/** A minor-unit amount as a plain decimal for CSV (no symbol, no grouping): 123456 → "1234.56". */
export const csvAmount = (minor: number, decimals = 2) => (minor / 10 ** decimals).toFixed(decimals);
