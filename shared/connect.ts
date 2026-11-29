/**
 * Online payments (gateway) and Google Calendar sync: the shapes and pure rules shared by the server
 * (api/_lib/connect/*, api/_lib/gateway.ts) and the dashboard (src/admin/connect/*).
 *
 * Online payment is an addition to the manual path, never a replacement: the payment methods and Bangla QR in
 * Settings → Payments keep showing on every payment screen; "Pay online" is shown next to them when it is on.
 */

export const PAY_PURPOSES = ['invoice', 'order', 'donation', 'program', 'course', 'booking'] as const;
export type PayPurpose = typeof PAY_PURPOSES[number];

export const PAY_PROVIDERS = ['sslcommerz', 'stripe'] as const;
export type PayProvider = typeof PAY_PROVIDERS[number];

/** Where a payment stands. `review`: the provider flagged it as risky, the owner approves it by hand. */
export type PayStatus = 'pending' | 'paid' | 'failed' | 'cancelled' | 'review';
/** Whether the paid thing (invoice, registration …) was updated: once, by its purpose's handler. */
export type PayApplied = 'no' | 'applying' | 'yes' | 'error';

/** Settings → Payments → Online payment (site settings `payGateway`; nothing secret is kept here). */
export type PayGatewaySettings = {
  on: boolean;
  /** Which purposes may offer "Pay online". */
  purposes: PayPurpose[];
  /** Provider for taka, and for every other currency (the owner's override of the default routing). */
  routeBdt: PayProvider;
  routeOther: PayProvider;
};
export const PAY_DEFAULTS: PayGatewaySettings = { on: false, purposes: [...PAY_PURPOSES], routeBdt: 'sslcommerz', routeOther: 'stripe' };

export const cleanPayGateway = (v: unknown): PayGatewaySettings => {
  const o = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>;
  const prov = (x: unknown, d: PayProvider): PayProvider => ((PAY_PROVIDERS as readonly string[]).includes(x as string) ? (x as PayProvider) : d);
  const purposes = Array.isArray(o.purposes)
    ? PAY_PURPOSES.filter(p => (o.purposes as unknown[]).includes(p))
    : [...PAY_DEFAULTS.purposes];
  return { on: o.on === true, purposes, routeBdt: prov(o.routeBdt, 'sslcommerz'), routeOther: prov(o.routeOther, 'stripe') };
};
export const payGatewayOf = (settings: unknown) => cleanPayGateway((settings as { payGateway?: unknown } | null | undefined)?.payGateway);

/** Which providers have their keys (booleans only: the dashboard never sees a key). */
export type ProviderReady = { sslcommerz: boolean; stripe: boolean };

/**
 * The provider for a currency: the owner's choice for taka / other currencies, else the other one when only that one
 * is set up. null when none can take it.
 */
export const routeProvider = (currency: string, s: Pick<PayGatewaySettings, 'routeBdt' | 'routeOther'>, ready: ProviderReady): PayProvider | null => {
  const want = currency.toUpperCase() === 'BDT' ? s.routeBdt : s.routeOther;
  if (ready[want]) return want;
  const other: PayProvider = want === 'sslcommerz' ? 'stripe' : 'sslcommerz';
  if (!ready[other]) return null;
  // SSLCommerz takes taka and a few major currencies; Stripe takes all of these (BDT too).
  if (other === 'sslcommerz' && !SSLCZ_CURRENCIES.includes(currency.toUpperCase())) return null;
  return other;
};
/** Currencies SSLCommerz accepts (it settles them in taka). */
export const SSLCZ_CURRENCIES = ['BDT', 'USD', 'EUR', 'GBP', 'SGD', 'INR', 'MYR', 'CAD', 'AUD', 'SAR', 'QAR', 'AED', 'KWD'];

/* ------------------------------------------------------------------ money */

/** Stripe's currencies without decimals, and those with three (amounts in the smallest unit). */
const ZERO_DEC = new Set(['BIF', 'CLP', 'DJF', 'GNF', 'JPY', 'KMF', 'KRW', 'MGA', 'PYG', 'RWF', 'UGX', 'VND', 'VUV', 'XAF', 'XOF', 'XPF']);
const THREE_DEC = new Set(['BHD', 'JOD', 'KWD', 'OMR', 'TND']);
export const decimalsOf = (currency: string) => (ZERO_DEC.has(currency.toUpperCase()) ? 0 : THREE_DEC.has(currency.toUpperCase()) ? 3 : 2);
export const toMinor = (major: number, currency: string) => Math.round(major * 10 ** decimalsOf(currency));
export const toMajor = (minor: number, currency: string) => minor / 10 ** decimalsOf(currency);
/** "৳1,500.00" / "USD 25.00" for pages and logs. */
export const payMoney = (minor: number, currency: string) => {
  const c = currency.toUpperCase();
  const d = decimalsOf(c);
  const n = new Intl.NumberFormat('en-US', { minimumFractionDigits: d, maximumFractionDigits: d }).format(toMajor(minor, c));
  return c === 'BDT' ? `৳${n}` : c === 'USD' ? `$${n}` : `${c} ${n}`;
};
export const validCurrency = (v: unknown): v is string => typeof v === 'string' && /^[A-Z]{3}$/.test(v);

/* ------------------------------------------------------------------ records */

/** One online payment attempt (connect/pay/<id>.json). Customer details stay private to the dashboard. */
export type PayRecord = {
  id: string;
  purpose: PayPurpose;
  refId: string;
  title: string;
  /** Amount in the currency's smallest unit, and the currency. */
  minor: number;
  currency: string;
  provider: PayProvider;
  status: PayStatus;
  applied: PayApplied;
  applyError?: string;
  /** The provider's transaction id once paid (SSLCommerz bank_tran_id / val_id, Stripe payment intent). */
  txnId?: string;
  /** The provider's checkout reference (SSLCommerz sessionkey, Stripe checkout session id). */
  providerRef?: string;
  method?: string;
  customer: { name?: string; email?: string; phone?: string };
  returnUrl: string;
  lang: 'en' | 'bn' | 'ar';
  test: boolean;
  createdAt: string;
  updatedAt: string;
  paidAt?: string;
  note?: string;
  /** Short history: what happened when (provider callbacks, checks, the owner's actions). */
  log: { at: string; what: string }[];
};
/** One line of the dashboard's payments log. */
export type PaySummary = Pick<PayRecord, 'id' | 'purpose' | 'refId' | 'title' | 'minor' | 'currency' | 'provider' | 'status' | 'applied' | 'txnId' | 'test' | 'createdAt' | 'updatedAt' | 'paidAt'> & { applyError?: string };
export const summaryOf = (r: PayRecord): PaySummary => ({
  id: r.id, purpose: r.purpose, refId: r.refId, title: r.title, minor: r.minor, currency: r.currency, provider: r.provider, status: r.status,
  applied: r.applied, txnId: r.txnId, test: r.test, createdAt: r.createdAt, updatedAt: r.updatedAt, paidAt: r.paidAt, ...(r.applyError ? { applyError: r.applyError } : {}),
});
/** A checkout nobody finished within a day reads as abandoned. */
export const PENDING_TTL_MS = 24 * 3600_000;
export const shownStatus = (s: Pick<PaySummary, 'status' | 'createdAt'>, now = Date.now()): PayStatus | 'expired' =>
  s.status === 'pending' && now - Date.parse(s.createdAt) > PENDING_TTL_MS ? 'expired' : s.status;
export const PAY_ID = /^pay_[a-f0-9]{20}$/;

/* ------------------------------------------------------------------ Google Calendar sync */

/** connect/gcal.json: the owner's choices (the Google login itself is Settings → Integrations → Google Meet & Zoom). */
export type GcalSettings = {
  on: boolean;
  /** "primary" or a calendar id (e.g. abc123@group.calendar.google.com). */
  calendarId: string;
  /** Dashboard calendar sources whose items get an event (bookings, programs, events …). */
  sources: string[];
  /** Hide booking slots that clash with busy times in that calendar. */
  blockBusy: boolean;
};
export const GCAL_DEFAULTS: GcalSettings = { on: false, calendarId: 'primary', sources: ['bookings', 'programs', 'events'], blockBusy: false };
export const cleanCalendarId = (v: unknown) => {
  const s = String(v ?? '').trim().slice(0, 200);
  return s && /^[A-Za-z0-9._@+-]+$/.test(s) ? s : 'primary';
};
export const cleanGcal = (v: unknown): GcalSettings => {
  const o = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>;
  const sources = Array.isArray(o.sources)
    ? [...new Set(o.sources.filter((x): x is string => typeof x === 'string' && /^[a-z][a-z0-9_-]{0,30}$/.test(x)))].slice(0, 20)
    : [...GCAL_DEFAULTS.sources];
  return { on: o.on === true, calendarId: cleanCalendarId(o.calendarId), sources, blockBusy: o.blockBusy === true };
};
/** What the Settings section shows about the last sync. */
export type GcalStatus = {
  google: boolean;
  settings: GcalSettings;
  sources: string[];
  last?: { at: string; ok: boolean; created: number; updated: number; deleted: number; error?: string };
  synced: number;
};
