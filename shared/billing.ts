/**
 * Billing: quotations, invoices and receipts. Pure code shared by the API, the dashboard and the public page.
 *
 * Money is stored in MINOR units (cents / poisha / dirhams) as whole numbers, so sums never drift.
 * Rates are "BDT per 1 unit of a currency" (the bank's card selling rate), and every document keeps its
 * own copy of the rates it was issued with, so later rate changes never alter an issued invoice.
 */

export type LangAlt = 'bn' | 'ar' | '';

/**
 * How a document prints. English is the default; a second language can go under the English item texts and
 * terms (en-bn, en-ar), or the whole document can be in Bangla or Arabic. Documents saved before this existed
 * have no `print` and keep printing in the language of their `alt` (see printOf).
 */
export type PrintLang = 'en' | 'en-bn' | 'bn' | 'en-ar' | 'ar';
export const PRINT_LANGS: PrintLang[] = ['en', 'en-bn', 'bn', 'en-ar', 'ar'];
export const isPrintLang = (v: unknown): v is PrintLang => PRINT_LANGS.includes(v as PrintLang);
/** The language of headings, labels, dates, numbers and the amount in words. */
export const primaryLang = (p: PrintLang): 'en' | 'bn' | 'ar' => (p === 'bn' ? 'bn' : p === 'ar' ? 'ar' : 'en');
/** The language printed under the English item texts and terms (bilingual documents only). */
export const secondLang = (p: PrintLang): 'bn' | 'ar' | null => (p === 'en-bn' ? 'bn' : p === 'en-ar' ? 'ar' : null);
/** The language of the second texts typed on lines (titleAlt, detailAlt): Bangla or Arabic, or none. */
export const altOfPrint = (p: PrintLang): LangAlt => (p === 'en-bn' || p === 'bn' ? 'bn' : p === 'en-ar' || p === 'ar' ? 'ar' : '');
/** A document's print language; older documents follow their `alt` (bn → Bangla, ar → Arabic, else English). */
export const printOf = (d: { print?: PrintLang; alt?: LangAlt }): PrintLang => d.print ?? (d.alt === 'bn' ? 'bn' : d.alt === 'ar' ? 'ar' : 'en');

export type Currency = {
  code: string;            // ISO code: BDT, USD, QAR …
  symbol: string;          // ৳, $, QAR
  decimals: number;        // 2 for all three defaults
  name: { en: string; bn: string; ar?: string };
  /** Words for "only" phrases: [major plural, minor plural]. */
  words: { en: [string, string]; bn: [string, string] };
};

export const DEFAULT_CURRENCIES: Currency[] = [
  { code: 'BDT', symbol: '৳', decimals: 2, name: { en: 'Bangladeshi Taka', bn: 'বাংলাদেশি টাকা', ar: 'تاكا بنغلاديشي' }, words: { en: ['taka', 'poisha'], bn: ['টাকা', 'পয়সা'] } },
  { code: 'USD', symbol: '$', decimals: 2, name: { en: 'US Dollar', bn: 'মার্কিন ডলার', ar: 'دولار أمريكي' }, words: { en: ['US dollars', 'cents'], bn: ['মার্কিন ডলার', 'সেন্ট'] } },
  { code: 'QAR', symbol: 'QAR', decimals: 2, name: { en: 'Qatari Riyal', bn: 'কাতারি রিয়াল', ar: 'ريال قطري' }, words: { en: ['Qatari Riyals', 'dirhams'], bn: ['কাতারি রিয়াল', 'দিরহাম'] } },
];

export type DocKind = 'quotation' | 'invoice';
export type InvoiceStatus = 'draft' | 'issued' | 'partially_paid' | 'paid' | 'void';
export type QuotationStatus = 'draft' | 'sent' | 'accepted' | 'rejected' | 'converted';

export type Line = {
  id: string;
  title: string;
  /** Same text in the document's second language (Bangla or Arabic). */
  titleAlt?: string;
  detail?: string;
  /** Detail in the document's language (Bangla or Arabic). */
  detailAlt?: string;
  category?: string;
  qty: number;
  /** Price per unit after any discount, in minor units of `priceCurrency`. 0 = complimentary. */
  price: number;
  /** Original price per unit (shown struck through when higher than `price`). */
  listPrice?: number;
  /** Currency this line is priced in (default: the document's currency). */
  priceCurrency?: string;
  /** Bought with the owner's card abroad: converted at the bank's card rate plus the card fee. */
  cardPurchase?: boolean;
  /** Next renewal (domains, hosting), YYYY-MM-DD. */
  renewsOn?: string;
  /** Unit printed after the quantity: month, year, page, extension … */
  unit?: string;
  /** Add-on the client may choose: not in the total unless it is in `addons`. */
  optional?: boolean;
  /** Paid before the work starts (hosting, domain, licences bought from a supplier). */
  upfront?: boolean;
  /** The catalog item this line was made from (reports group sales by its category). */
  catalogId?: string;
  /** A promo code's discount line (its price is negative; see shared/promo.ts). */
  promo?: string;
  /**
   * How a promo line's discount is worked out, so it follows the client's choice of package and add-ons on a
   * quotation (shared/promo.ts repricePromoLines): percent, or a fixed amount in the document's currency (minor
   * units), taken off the lines it applies to.
   */
  promoCalc?: PromoCalc;
};
export type PromoCalc = { kind: 'percent' | 'fixed'; percent?: number; amount?: number; lineIds: string[] };

/** A package in a quotation (Basic / Standard / Premium). Lines in no package belong to every package. */
export type Pkg = { id: string; name: string; nameAlt?: string; note?: string; lineIds: string[]; recommended?: boolean };

/** One step of the payment plan (advance, after demo, on handover …). */
export type Stage = { id: string; label: string; labelAlt?: string; percent: number; when?: string };

/** The client's "I accept" on the quotation link. */
export type Acceptance = { name: string; at: string; packageId?: string; addons?: string[]; note?: string };

export type Payment = {
  id: string;
  number: string;          // receipt number, e.g. RCP-2026-0001
  amount: number;          // minor units of the document currency; negative = refund
  method: string;          // label from Billing settings (Bank transfer, Bangla QR, Cash …)
  reference?: string;
  paidAt: string;          // ISO
  note?: string;
};

export type Party = {
  name: string;
  company?: string;
  phone?: string;
  email?: string;
  address?: string;
  country?: string;
};

export type Fx = {
  /** BDT per 1 unit of each currency, e.g. { USD: 124.5, QAR: 34.1 }. */
  rates: Record<string, number>;
  /** Bank's international card fee in percent, applied to card-purchase lines. */
  cardFeePct: number;
  /** Where the rate came from, shown on the document (e.g. "Islami Bank card rate, 26 Nov 2026"). */
  note?: string;
};

export type BillingDoc = {
  id: string;
  kind: DocKind;
  number: string | null;   // given when issued / sent, so numbers never have gaps
  status: InvoiceStatus | QuotationStatus;
  clientId: string;
  client: Party;
  currency: string;
  /** Language of the second texts on lines (titleAlt, detailAlt); follows `print` when that is set. */
  alt: LangAlt;
  /** How the document prints (see PrintLang). Missing on documents saved before it existed. */
  print?: PrintLang;
  /** Terms in the second language of a bilingual document, printed under the English terms. */
  termsAlt?: string;
  issueDate: string | null; // YYYY-MM-DD
  dueDate: string | null;   // invoice: due date · quotation: valid until
  project?: { title?: string; ref?: string; period?: string };
  lines: Line[];
  discount: { type: 'amount' | 'percent'; value: number }; // amount in minor units, percent as number
  tax: { rate: number; label: string };
  fx: Fx;
  /** Print the BDT equivalent under the total when the document is in another currency. */
  showBdt: boolean;
  notes?: string;
  terms?: string;
  /** What the work includes: one point per line (printed as a list). */
  scope?: string;
  /** Delivery plan: one step per line, "Step: when" (printed as a table). */
  timeline?: string;
  /** Quotation packages; the total follows `chosenPackage` (else the recommended one, else the first). */
  packages?: Pkg[];
  chosenPackage?: string;
  /** Optional lines the client chose (their ids). */
  addons?: string[];
  /** Payment plan in percent of the total. */
  schedule?: Stage[];
  acceptance?: Acceptance;
  payments: Payment[];
  token: string;            // secret for the client's link
  quotationId?: string;
  convertedInvoiceId?: string;
  voidReason?: string;
  createdAt: string;
  updatedAt: string;
  issuedAt?: string;
  /** Automatic reminders already sent for this document (see api/_lib/reminders.ts). */
  reminders?: ReminderLog[];
  /** The owner paused automatic reminders for this document. */
  remindersOff?: boolean;
  /** Set while a draft is being deleted, so it cannot be issued at the same moment. */
  deleting?: boolean;
};

/** One automatic reminder. `key` makes each reminder go out once (e.g. "before:2026-12-01", "overdue:2026-12-01:2"). */
export type ReminderLog = { key: string; kind: 'before_due' | 'due' | 'overdue' | 'renewal'; at: string; to: string; ok: boolean; note?: string; /** Nonce of the run that claimed it. */ id?: string; /** Claimed, send not yet confirmed. */ pending?: boolean };

/** When automatic reminders go out. Emails need the email service (Resend) set up in the dashboard. */
export type ReminderSettings = {
  /** Master switch for emails to clients. The owner's daily summary has its own switch. */
  enabled: boolean;
  /** Days before an invoice's due date (0 = no early reminder). */
  beforeDue: number;
  /** On the due date itself. */
  onDue: boolean;
  /** After the due date, every N days (0 = never)… */
  overdueEvery: number;
  /** …at most this many times. */
  overdueMax: number;
  /** Days before a renewal date (domains, hosting), ascending, e.g. [7, 30]. */
  renewalDays: number[];
  /** Also email the client about their renewal (the owner always sees it in the summary). */
  renewalToClient: boolean;
  /** A daily email to the owner when something needs attention. */
  ownerDigest: boolean;
  ownerLang: 'bn' | 'en';
};
export const DEFAULT_REMINDERS: ReminderSettings = {
  enabled: true, beforeDue: 3, onDue: true, overdueEvery: 7, overdueMax: 3,
  renewalDays: [7, 30], renewalToClient: true, ownerDigest: true, ownerLang: 'bn',
};

/* ------------------------------------------------------------------ currencies & money */

export const currencyOf = (code: string, list: Currency[] = DEFAULT_CURRENCIES): Currency =>
  list.find(c => c.code === code) || { code, symbol: code, decimals: 2, name: { en: code, bn: code }, words: { en: [code, 'cents'], bn: [code, 'সেন্ট'] } };

const pow = (c: Currency) => 10 ** c.decimals;
export const toMinor = (major: number, c: Currency) => Math.round((Number(major) || 0) * pow(c));
export const toMajor = (minor: number, c: Currency) => minor / pow(c);

/** 1234567.5 → "1,234,567.50" (or Bangla digits). */
export const formatAmount = (minor: number, c: Currency, opts: { bn?: boolean } = {}) => {
  const s = new Intl.NumberFormat('en-US', { minimumFractionDigits: c.decimals, maximumFractionDigits: c.decimals }).format(toMajor(minor, c));
  return opts.bn ? s.replace(/\d/g, d => '০১২৩৪৫৬৭৮৯'[Number(d)]) : s;
};
export const money = (minor: number, c: Currency, opts: { bn?: boolean } = {}) => `${c.symbol === c.code ? `${c.code} ` : c.symbol}${minor < 0 ? '-' : ''}${formatAmount(Math.abs(minor), c, opts)}`;

/* ------------------------------------------------------------------ totals */

const BDT = 'BDT';

/** Convert a minor-unit amount between currencies through BDT, using the document's rates. */
export const convert = (minor: number, from: Currency, to: Currency, fx: Fx, card = false): number => {
  if (from.code === to.code && !card) return minor;
  const rateFrom = from.code === BDT ? 1 : fx.rates[from.code];
  const rateTo = to.code === BDT ? 1 : fx.rates[to.code];
  if (!rateFrom || !rateTo) return NaN;
  const fee = card ? 1 + (Number(fx.cardFeePct) || 0) / 100 : 1;
  const bdt = toMajor(minor, from) * rateFrom * fee;
  return toMinor(bdt / rateTo, to);
};

export type LineCalc = {
  amount: number;          // in document currency, minor units
  listAmount: number;      // original amount before the line discount (document currency)
  saved: number;           // listAmount - amount (≥ 0)
  complimentary: boolean;  // price 0 with an original price shown
  converted?: { from: Currency; foreign: number; rate: number; fee: number }; // foreign-priced lines
  ok: boolean;             // false when a needed rate is missing
  included: boolean;       // counts in the total (not an unchosen add-on or another package's line)
};

type PkgFields = Pick<BillingDoc, 'packages' | 'chosenPackage' | 'addons'>;
const livePackages = (doc: Partial<PkgFields>) => (doc.packages || []).filter(p => p.lineIds.length);
/** The package the total is shown for: chosen, else recommended, else the first. */
export const activePackage = (doc: Partial<PkgFields>): Pkg | null => {
  const pk = livePackages(doc);
  return pk.find(p => p.id === doc.chosenPackage) || pk.find(p => p.recommended) || pk[0] || null;
};
/** Whether a line counts in the total. */
export const lineIncluded = (doc: Partial<PkgFields>, l: Line): boolean => {
  if (l.optional) return !!doc.addons?.includes(l.id);
  const pk = livePackages(doc);
  if (!pk.length || !pk.some(p => p.lineIds.includes(l.id))) return true;
  return !!activePackage(doc)?.lineIds.includes(l.id);
};

export const lineCalc = (l: Line, doc: Pick<BillingDoc, 'currency' | 'fx'>, list?: Currency[]): LineCalc => {
  const docCur = currencyOf(doc.currency, list);
  const pc = currencyOf(l.priceCurrency || doc.currency, list);
  const qty = Number(l.qty) || 0;
  const foreign = Math.round((Number(l.price) || 0) * qty);
  const foreignList = l.listPrice && l.listPrice > l.price ? Math.round(l.listPrice * qty) : foreign;
  const card = !!l.cardPurchase && pc.code !== docCur.code;
  const amount = convert(foreign, pc, docCur, doc.fx, card);
  const listAmount = convert(foreignList, pc, docCur, doc.fx, card);
  const ok = Number.isFinite(amount) && Number.isFinite(listAmount);
  const conv = pc.code !== docCur.code ? { from: pc, foreign, rate: pc.code === BDT ? 1 : doc.fx.rates[pc.code] || 0, fee: card ? Number(doc.fx.cardFeePct) || 0 : 0 } : undefined;
  return {
    amount: ok ? amount : 0,
    listAmount: ok ? listAmount : 0,
    saved: ok ? Math.max(0, listAmount - amount) : 0,
    complimentary: (Number(l.price) || 0) === 0 && (l.listPrice || 0) > 0,
    converted: conv,
    ok,
    included: true,
  };
};

export type Totals = {
  lines: LineCalc[];
  subtotal: number;        // after line discounts
  listTotal: number;       // before line discounts
  lineSavings: number;
  discount: number;        // document-level discount
  taxable: number;
  tax: number;
  total: number;
  paid: number;
  balance: number;
  /** Total in BDT for documents in another currency (null when the rate is missing or it is BDT already). */
  bdtTotal: number | null;
  missingRates: string[];
};

export const computeTotals = (doc: Pick<BillingDoc, 'currency' | 'fx' | 'lines' | 'discount' | 'tax' | 'payments'> & Partial<PkgFields>, list?: Currency[]): Totals => {
  const cur = currencyOf(doc.currency, list);
  const lines = doc.lines.map(l => ({ ...lineCalc(l, doc, list), included: lineIncluded(doc, l) }));
  const inc = lines.filter(l => l.included);
  const subtotal = inc.reduce((s, l) => s + l.amount, 0);
  const listTotal = inc.reduce((s, l) => s + l.listAmount, 0);
  const d = doc.discount || { type: 'amount', value: 0 };
  const discount = Math.min(subtotal, Math.max(0, d.type === 'percent' ? Math.round(subtotal * (Number(d.value) || 0) / 100) : Math.round(Number(d.value) || 0)));
  const taxable = subtotal - discount;
  const tax = Math.max(0, Math.round(taxable * (Number(doc.tax?.rate) || 0) / 100));
  const total = taxable + tax;
  const paid = (doc.payments || []).reduce((s, p) => s + (Number(p.amount) || 0), 0);
  const bdt = cur.code === BDT ? null : convert(total, cur, currencyOf(BDT, list), doc.fx);
  const missing = new Set<string>();
  doc.lines.forEach((l, i) => { if (!lines[i].ok) missing.add(l.priceCurrency || doc.currency); });
  if (cur.code !== BDT && !doc.fx.rates[cur.code]) missing.add(cur.code);
  return {
    lines, subtotal, listTotal, lineSavings: inc.reduce((s, l) => s + l.saved, 0), discount, taxable, tax, total, paid,
    balance: total - paid,
    bdtTotal: bdt !== null && Number.isFinite(bdt) ? bdt : null,
    missingRates: [...missing].filter(c => c !== BDT),
  };
};

/**
 * What must be paid before the work starts: the included lines marked `upfront`, with their share of the
 * document discount and tax (so the amounts add up to the total). 0 when no line is marked.
 */
export const upfrontAmount = (doc: Pick<BillingDoc, 'lines'>, t: Totals): number => {
  const base = doc.lines.reduce((s, l, i) => s + (l.upfront && t.lines[i]?.included ? t.lines[i].amount : 0), 0);
  if (base <= 0 || t.subtotal <= 0) return 0;
  return Math.min(t.total, Math.round((t.total * base) / t.subtotal));
};

/**
 * What the client should pay now on an invoice: what is left of the advance (upfront lines), or of the
 * next payment-plan step, whichever is more; never more than the balance.
 */
export const dueNowAmount = (doc: Pick<BillingDoc, 'lines' | 'schedule'>, t: Totals): number => {
  const balance = Math.max(0, t.balance);
  const upfrontLeft = Math.max(0, upfrontAmount(doc, t) - Math.max(0, t.paid));
  const next = stagePlan(doc.schedule, t.total, t.paid).next;
  if (!upfrontLeft && !next) return balance;
  return Math.min(balance, Math.max(upfrontLeft, next ? next.remaining : 0));
};

/** Invoice status from its payments (draft and void stay as they are). */
/**
 * Amounts (lines, prices, currency, discount, tax, rates, packages, add-ons) are fixed once a document counts:
 * an issued invoice (the client has it, receipts may follow) or a quotation the client accepted or rejected.
 * A sent quotation stays editable so it can still be revised; to change a locked one, duplicate it.
 */
export const amountsLocked = (d: Pick<BillingDoc, 'kind' | 'status' | 'payments'>) =>
  (d.payments?.length ?? 0) > 0 || (d.kind === 'invoice' ? d.status !== 'draft' : d.status === 'accepted' || d.status === 'rejected' || d.status === 'converted');

export const paymentStatus = (total: number, paid: number): InvoiceStatus => (paid <= 0 ? 'issued' : paid >= total ? 'paid' : 'partially_paid');

/* ------------------------------------------------------------------ numbers */

export type NumberScope = 'quotation' | 'invoice' | 'receipt';
export const DEFAULT_PREFIX: Record<NumberScope, string> = { quotation: 'QT', invoice: 'INV', receipt: 'RCP' };
export const formatDocNumber = (prefix: string, year: number, n: number) => `${prefix}-${year}-${String(n).padStart(4, '0')}`;

/* ------------------------------------------------------------------ amount in words */

const EN_SMALL = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
const EN_TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];
const en999 = (n: number): string => {
  const h = Math.floor(n / 100), r = n % 100;
  const rest = r < 20 ? (r ? EN_SMALL[r] : '') : EN_TENS[Math.floor(r / 10)] + (r % 10 ? `-${EN_SMALL[r % 10]}` : '');
  return [h ? `${EN_SMALL[h]} hundred` : '', rest].filter(Boolean).join(' ');
};
export const integerToWordsEn = (n: number): string => {
  if (!Number.isInteger(n) || n < 0) return '';
  if (n === 0) return 'zero';
  const scales: [number, string][] = [[1e12, 'trillion'], [1e9, 'billion'], [1e6, 'million'], [1e3, 'thousand']];
  const parts: string[] = [];
  let r = n;
  for (const [v, w] of scales) if (r >= v) { parts.push(`${en999(Math.floor(r / v))} ${w}`); r %= v; }
  if (r) parts.push(en999(r));
  return parts.join(' ');
};

/** Bangla numerals 1–99 (each is its own word). */
const BN_99 = ['শূন্য', 'এক', 'দুই', 'তিন', 'চার', 'পাঁচ', 'ছয়', 'সাত', 'আট', 'নয়', 'দশ', 'এগারো', 'বারো', 'তেরো', 'চৌদ্দ', 'পনেরো', 'ষোলো', 'সতেরো', 'আঠারো', 'উনিশ', 'বিশ',
  'একুশ', 'বাইশ', 'তেইশ', 'চব্বিশ', 'পঁচিশ', 'ছাব্বিশ', 'সাতাশ', 'আটাশ', 'ঊনত্রিশ', 'ত্রিশ', 'একত্রিশ', 'বত্রিশ', 'তেত্রিশ', 'চৌত্রিশ', 'পঁয়ত্রিশ', 'ছত্রিশ', 'সাঁইত্রিশ', 'আটত্রিশ', 'ঊনচল্লিশ', 'চল্লিশ',
  'একচল্লিশ', 'বিয়াল্লিশ', 'তেতাল্লিশ', 'চুয়াল্লিশ', 'পঁয়তাল্লিশ', 'ছেচল্লিশ', 'সাতচল্লিশ', 'আটচল্লিশ', 'ঊনপঞ্চাশ', 'পঞ্চাশ', 'একান্ন', 'বাহান্ন', 'তিপ্পান্ন', 'চুয়ান্ন', 'পঞ্চান্ন', 'ছাপ্পান্ন', 'সাতান্ন', 'আটান্ন', 'ঊনষাট', 'ষাট',
  'একষট্টি', 'বাষট্টি', 'তেষট্টি', 'চৌষট্টি', 'পঁয়ষট্টি', 'ছেষট্টি', 'সাতষট্টি', 'আটষট্টি', 'ঊনসত্তর', 'সত্তর', 'একাত্তর', 'বাহাত্তর', 'তিয়াত্তর', 'চুয়াত্তর', 'পঁচাত্তর', 'ছিয়াত্তর', 'সাতাত্তর', 'আটাত্তর', 'ঊনআশি', 'আশি',
  'একাশি', 'বিরাশি', 'তিরাশি', 'চুরাশি', 'পঁচাশি', 'ছিয়াশি', 'সাতাশি', 'আটাশি', 'ঊননব্বই', 'নব্বই', 'একানব্বই', 'বিরানব্বই', 'তিরানব্বই', 'চুরানব্বই', 'পঁচানব্বই', 'ছিয়ানব্বই', 'সাতানব্বই', 'আটানব্বই', 'নিরানব্বই'];
/** Bangladeshi system: কোটি (10^7), লাখ (10^5), হাজার, শত. */
export const integerToWordsBn = (n: number): string => {
  if (!Number.isInteger(n) || n < 0) return '';
  if (n === 0) return BN_99[0];
  const parts: string[] = [];
  const crore = Math.floor(n / 1e7);
  if (crore) parts.push(`${integerToWordsBn(crore)} কোটি`);
  let r = n % 1e7;
  const lakh = Math.floor(r / 1e5); r %= 1e5;
  const thousand = Math.floor(r / 1e3); r %= 1e3;
  const hundred = Math.floor(r / 100); r %= 100;
  if (lakh) parts.push(`${BN_99[lakh]} লাখ`);
  if (thousand) parts.push(`${BN_99[thousand]} হাজার`);
  if (hundred) parts.push(`${BN_99[hundred]}শো`);
  if (r) parts.push(BN_99[r]);
  return parts.join(' ');
};

/** Arabic amount in words for Qatari riyals (Gulf invoice style). */
const AR_ONES = ['', 'واحد', 'اثنان', 'ثلاثة', 'أربعة', 'خمسة', 'ستة', 'سبعة', 'ثمانية', 'تسعة', 'عشرة'];
const AR_TEENS = ['عشرة', 'أحد عشر', 'اثنا عشر', 'ثلاثة عشر', 'أربعة عشر', 'خمسة عشر', 'ستة عشر', 'سبعة عشر', 'ثمانية عشر', 'تسعة عشر'];
const AR_TENS = ['', '', 'عشرون', 'ثلاثون', 'أربعون', 'خمسون', 'ستون', 'سبعون', 'ثمانون', 'تسعون'];
const AR_HUNDREDS = ['', 'مائة', 'مائتان', 'ثلاثمائة', 'أربعمائة', 'خمسمائة', 'ستمائة', 'سبعمائة', 'ثمانمائة', 'تسعمائة'];
const ar99 = (n: number) => (n < 11 ? AR_ONES[n] : n < 20 ? AR_TEENS[n - 10] : n % 10 ? `${AR_ONES[n % 10]} و${AR_TENS[Math.floor(n / 10)]}` : AR_TENS[n / 10]);
const ar999 = (n: number) => [Math.floor(n / 100) ? AR_HUNDREDS[Math.floor(n / 100)] : '', n % 100 ? ar99(n % 100) : ''].filter(Boolean).join(' و');
const arConstruct = (w: string) => w.replace(/مائتان$/, 'مائتا');
const arScaled = (n: number, one: string, two: string, plural: string, acc: string) => {
  if (n === 1) return one;
  if (n === 2) return two;
  const r = n % 100;
  if (r >= 3 && r <= 10) return `${ar999(n)} ${plural}`;
  if (r >= 11) return `${ar999(n)} ${acc}`;
  return `${arConstruct(ar999(n))} ${one}`;
};
export const integerToWordsAr = (n: number): string => {
  if (!Number.isInteger(n) || n < 0) return '';
  if (n === 0) return 'صفر';
  const m = Math.floor(n / 1e6), t = Math.floor((n % 1e6) / 1e3), rest = n % 1e3;
  return [m ? arScaled(m, 'مليون', 'مليونان', 'ملايين', 'مليوناً') : '', t ? arScaled(t, 'ألف', 'ألفان', 'آلاف', 'ألفاً') : '', rest ? ar999(rest) : ''].filter(Boolean).join(' و');
};
const riyalAr = (n: number) => {
  if (n === 1) return 'ريال قطري واحد';
  if (n === 2) return 'ريالان قطريان';
  const r = n % 100;
  if (r >= 3 && r <= 10) return `${integerToWordsAr(n)} ريالات قطرية`;
  if (r >= 11) return `${integerToWordsAr(n)} ريالاً قطرياً`;
  return `${arConstruct(integerToWordsAr(n))} ريال قطري`;
};
const dirhamAr = (n: number) => (n === 1 ? 'درهم واحد' : n === 2 ? 'درهمان' : n % 100 >= 3 && n % 100 <= 10 ? `${integerToWordsAr(n)} دراهم` : `${integerToWordsAr(n)} درهماً`);

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** "Twenty-five thousand taka only" / "পঁচিশ হাজার টাকা মাত্র" / Arabic (QAR only; other currencies give ''). */
export const amountInWords = (minor: number, c: Currency, lang: 'en' | 'bn' | 'ar'): string => {
  const abs = Math.abs(Math.round(minor));
  const major = Math.floor(abs / pow(c)), frac = abs % pow(c);
  if (lang === 'ar') {
    if (c.code !== 'QAR') return '';
    if (!major && frac) return `${dirhamAr(frac)} فقط`;
    return `${riyalAr(major)}${frac ? ` و${dirhamAr(frac)}` : ''} فقط`;
  }
  if (lang === 'bn') {
    const [maj, min] = c.words.bn;
    return `${integerToWordsBn(major)} ${maj}${frac ? ` ${integerToWordsBn(frac)} ${min}` : ''} মাত্র`;
  }
  const [maj, min] = c.words.en;
  return cap(`${integerToWordsEn(major)} ${maj}${frac ? ` and ${integerToWordsEn(frac)} ${min}` : ''} only`);
};

/* ------------------------------------------------------------------ settings */

export type PaymentMethod = { id: string; label: string; labelAlt?: string; active: boolean };

/**
 * Services are work you do; physical products are things you deliver (phones, devices); digital products are files,
 * licences and subscriptions. Settings saved before digital products existed used 'product' for a physical one.
 */
export type CatalogKind = 'service' | 'physical' | 'digital';
export const CATALOG_KINDS: CatalogKind[] = ['service', 'physical', 'digital'];
/** A stored kind as it is read now ('product' from older settings → 'physical'); anything unknown → undefined. */
export const normKind = (k: unknown): CatalogKind | undefined => (k === 'product' ? 'physical' : CATALOG_KINDS.includes(k as CatalogKind) ? (k as CatalogKind) : undefined);
/** True for both product kinds. */
export const isProductKind = (k: CatalogKind | undefined) => k === 'physical' || k === 'digital';

/** A price category in the catalog (Website, Telephone, Tools …), in the dashboard's three languages. */
export type CatalogCategory = {
  id: string;
  kind: CatalogKind;
  name: { en: string; bn?: string; ar?: string };
  /** Position in lists and in the picker (low first). */
  order: number;
  active: boolean;
};

/** A service or product you sell, ready to drop into a quotation or invoice with one tap. */
export type CatalogItem = {
  id: string;
  /** Category name in English (kept in step with `categoryId`, so older documents and readers still work). */
  category: string;
  /** The category (CatalogCategory.id); older items only have `category`. */
  categoryId?: string;
  /** Service (default) or product. */
  kind?: CatalogKind;
  title: string;
  /** Bangla name (older items: the only second language). */
  titleAlt?: string;
  titleAr?: string;
  detail?: string;
  detailAlt?: string;
  detailAr?: string;
  /** Price per unit in minor units of `currency` (0 = price agreed per job). */
  price: number;
  currency: string;
  /** Own prices in other currencies (minor units), used as they are instead of converting `price`. */
  prices?: Record<string, number>;
  /** month, year, page, extension … (printed after the quantity). */
  unit?: string;
  /** Renews every year (domains, hosting): the line gets a renewal date one year after issue. */
  yearly?: boolean;
  /** Paid with your own card abroad (AI tools, subscriptions): billed at the card rate plus the card fee. */
  cardPurchase?: boolean;
  active: boolean;
};

const tk = (n: number) => n * 100; // whole taka → poisha
const item = (id: string, category: string, title: string, titleAlt: string, price: number, detail: [string, string] | '' = '', unit = '', yearly = false): CatalogItem =>
  ({ id, category, title, titleAlt, detail: detail ? detail[0] : undefined, detailAlt: detail ? detail[1] : undefined, price: tk(price), currency: 'BDT', unit: unit || undefined, yearly: yearly || undefined, active: true });

const usd = (id: string, title: string, titleAlt: string, price: number, detail: [string, string], unit = ''): CatalogItem =>
  ({ id, category: 'Tools & AI subscriptions', title, titleAlt, detail: detail[0], detailAlt: detail[1], price: price * 100, currency: 'USD', unit: unit || undefined, cardPurchase: true, active: true });

/**
 * Starting catalog: suggested Bangladesh market prices (BDT, late 2026). Edit or delete anything under
 * Billing → Settings → Service catalog; documents keep the price they were made with.
 */
export const DEFAULT_CATALOG: CatalogItem[] = [
  item('web-site', 'Website', 'Website design & development (bilingual, admin panel)', 'ওয়েবসাইট ডিজাইন ও ডেভেলপমেন্ট (বাংলা-ইংরেজি, অ্যাডমিন প্যানেল)', 35000, ['Up to 10 pages: home, about, admission, notices, gallery, contact. Mobile-friendly, SEO-ready.', 'সর্বোচ্চ ১০টি পেজ: হোম, পরিচিতি, ভর্তি, নোটিশ, গ্যালারি, যোগাযোগ। মোবাইল-বান্ধব, SEO-প্রস্তুত।']),
  item('web-page', 'Website', 'Extra page', 'অতিরিক্ত পেজ', 2000, '', 'page'),
  item('web-domain', 'Website', 'Domain registration (.com)', 'ডোমেইন রেজিস্ট্রেশন (.com)', 1800, ['Registered in the client’s name.', 'ক্লায়েন্টের নিজের নামে রেজিস্ট্রেশন।'], 'year', true),
  item('web-hosting', 'Website', 'Website hosting with SSL & daily backup', 'হোস্টিং, এসএসএল ও দৈনিক ব্যাকআপ', 6000, '', 'year', true),
  item('web-care', 'Website', 'Website maintenance & updates', 'ওয়েবসাইট রক্ষণাবেক্ষণ ও আপডেট', 2000, ['Content updates, security patches, monitoring.', 'কনটেন্ট আপডেট, সিকিউরিটি আপডেট ও নিয়মিত পর্যবেক্ষণ।'], 'month'),
  item('acc-system', 'Accounts system', 'Accounts & fee management system', 'হিসাব ও ফি ব্যবস্থাপনা সিস্টেম', 45000, ['Student fees, income & expense, receipts, due list, monthly reports.', 'ছাত্রদের ফি, আয়-ব্যয়, রসিদ, বকেয়া তালিকা ও মাসিক রিপোর্ট।']),
  item('acc-sms', 'Accounts system', 'SMS notifications setup (fees due, receipts)', 'এসএমএস নোটিফিকেশন সেটআপ (বকেয়া, রসিদ)', 5000),
  item('acc-train', 'Accounts system', 'Staff training & handover', 'স্টাফ প্রশিক্ষণ ও হস্তান্তর', 3000, ['On-site or online, with a written guide.', 'সরাসরি বা অনলাইনে, লিখিত গাইডসহ।']),
  item('pbx-setup', 'Telephone (IP-PBX)', 'IP-PBX telephone system design & setup', 'আইপি-পিবিএক্স টেলিফোন সিস্টেম ডিজাইন ও সেটআপ', 25000, ['Extensions, welcome menu (IVR), call routing, voicemail and call recording.', 'এক্সটেনশন, ওয়েলকাম মেনু (IVR), কল রাউটিং, ভয়েসমেইল ও কল রেকর্ডিং।']),
  item('pbx-sub', 'Telephone (IP-PBX)', 'IP telephony subscription (arranged from provider)', 'আইপি টেলিফোনি সাবস্ক্রিপশন (সরবরাহকারী থেকে)', 1500, ['Number and call package from a licensed provider, configured for your office.', 'লাইসেন্সধারী সরবরাহকারীর নম্বর ও কল প্যাকেজ, আপনার অফিসের জন্য কনফিগার করা।'], 'month'),
  item('pbx-ext', 'Telephone (IP-PBX)', 'Extension setup (desk phone or mobile app)', 'এক্সটেনশন সেটআপ (ডেস্ক ফোন বা মোবাইল অ্যাপ)', 500, '', 'extension'),
  item('pbx-phone', 'Telephone (IP-PBX)', 'IP desk phone (supply & install)', 'আইপি ডেস্ক ফোন (সরবরাহ ও স্থাপন)', 4500, '', 'set'),
  item('soc-setup', 'Social & security', 'Social accounts setup & management system', 'সোশ্যাল অ্যাকাউন্ট সেটআপ ও ব্যবস্থাপনা', 8000, ['Facebook page, YouTube, WhatsApp Business: roles, access and posting plan.', 'ফেসবুক পেজ, ইউটিউব, হোয়াটসঅ্যাপ বিজনেস: দায়িত্ব, অ্যাক্সেস ও পোস্টিং পরিকল্পনা।']),
  item('soc-audit', 'Social & security', 'Account security check', 'অ্যাকাউন্ট সিকিউরিটি চেক', 5000, ['Two-step verification, recovery details, admin access review on every account.', 'প্রতিটি অ্যাকাউন্টে টু-স্টেপ ভেরিফিকেশন, রিকভারি তথ্য ও অ্যাডমিন অ্যাক্সেস যাচাই।']),
  item('soc-manage', 'Social & security', 'Social media management', 'সোশ্যাল মিডিয়া ব্যবস্থাপনা', 6000, ['12 designed posts a month and page moderation.', 'মাসে ১২টি ডিজাইন করা পোস্ট ও পেজ পরিচালনা।'], 'month'),
  item('adm-central', 'Admin & IT', 'One admin account for all services', 'সব সার্ভিস এক অ্যাডমিন অ্যাকাউন্টে', 10000, ['Domain, hosting, email, social and telephone under the institution’s own owner account, with a written access record.', 'ডোমেইন, হোস্টিং, ইমেইল, সোশ্যাল ও টেলিফোন প্রতিষ্ঠানের নিজের মালিকানা অ্যাকাউন্টে, লিখিত অ্যাক্সেস রেকর্ডসহ।']),
  item('adm-email', 'Admin & IT', 'Business email setup', 'অফিসিয়াল ইমেইল সেটআপ', 500, ['Google Workspace or Zoho.', 'Google Workspace বা Zoho।'], 'mailbox'),
  item('adm-support', 'Admin & IT', 'IT support', 'আইটি সাপোর্ট', 1500, '', 'visit'),
  item('des-logo', 'Design', 'Logo & brand kit', 'লোগো ও ব্র্যান্ড কিট', 6000),
  item('des-post', 'Design', 'Banner / social post design', 'ব্যানার / সোশ্যাল পোস্ট ডিজাইন', 800, '', 'design'),
  // Costs paid for the client's project with your own card, billed at cost (USD → BDT at the card rate + card fee)
  usd('tool-ai-api', 'AI API usage for this project (Google Gemini / OpenAI)', 'এই প্রকল্পের জন্য AI API ব্যবহার (Google Gemini / OpenAI)', 15, ['Actual usage, billed at cost.', 'প্রকৃত ব্যবহার অনুযায়ী, খরচের দামে।']),
  usd('tool-claude-max', 'Claude Max subscription (used for this project)', 'Claude Max সাবস্ক্রিপশন (এই প্রকল্পে ব্যবহৃত)', 100, ['AI development tool, billed at cost.', 'AI ডেভেলপমেন্ট টুল, খরচের দামে।'], 'month'),
  usd('tool-claude-pro', 'Claude Pro subscription (used for this project)', 'Claude Pro সাবস্ক্রিপশন (এই প্রকল্পে ব্যবহৃত)', 20, ['AI tool, billed at cost.', 'AI টুল, খরচের দামে।'], 'month'),
  usd('tool-other', 'Software / tool subscription for this project', 'এই প্রকল্পের জন্য সফটওয়্যার / টুল সাবস্ক্রিপশন', 0, ['Name the tool in the line; billed at cost.', 'লাইনে টুলের নাম লিখুন; খরচের দামে।'], 'month'),
];
export type PayQr = { id: string; label: string; image: string; caption?: string };

export type BillingConfig = {
  company: {
    name: string; nameAlt?: string;
    tagline: string; taglineAlt?: string;
    phone: string; email: string; website: string; address: string;
    /** Logo shown in the document header (uploaded image URL). Empty = initials. */
    logo?: string;
    initials: string;
    /** Signature image for the "Authorised signature" line. */
    signature?: string;
    /** Address in Bangla; name, tagline and address in Arabic (Bangla name/tagline are nameAlt/taglineAlt). */
    addressAlt?: string;
    nameAr?: string; taglineAr?: string; addressAr?: string;
  };
  currencies: Currency[];
  defaultCurrency: string;
  fx: Fx;
  prefixes: Record<NumberScope, string>;
  methods: PaymentMethod[];
  qrs: PayQr[];
  bankDetails: string;
  /** Services and products for the "Add from catalog" picker. */
  catalog: CatalogItem[];
  /** Price categories of the catalog. Missing on settings saved before categories existed (see catalogCategories). */
  categories?: CatalogCategory[];
  terms: { quotation: string; invoice: string };
  /** Default terms for Bangla and Arabic documents. */
  termsBn: { quotation: string; invoice: string };
  termsAr: { quotation: string; invoice: string };
  footer: string;
  footerBn?: string;
  footerAr?: string;
  tax: { rate: number; label: string };
  dueDays: number;
  validDays: number;
  reminders: ReminderSettings;
  /** Print language for new documents (a client can have its own). */
  defaultPrint?: PrintLang;
  /** Read only, from Settings → Payments: accounts printed in the invoice's payment box (never stored here). */
  accounts?: { label: string; account: string }[];
  /** Read only, from Settings → Branding: printed when billing has no logo of its own (never stored here). */
  brandLogo?: string;
  /**
   * Read only, never stored: rows made from other parts of the site (tutoring plans, booking session types), shown in
   * the catalog and offered in the quotation and invoice picker, edited where they come from (shared/services.ts).
   */
  linked?: { categories: (CatalogCategory & { source: 'tutoring' | 'sessions' })[]; items: CatalogItem[] };
};

export const DEFAULT_BILLING: BillingConfig = {
  company: {
    name: 'Al Amin', nameAlt: 'আল আমিন', nameAr: 'الأمين',
    tagline: 'Web · AI · IT · Quran teaching',
    taglineAlt: 'ওয়েব · এআই · আইটি · কুরআন শিক্ষা',
    taglineAr: 'تطوير مواقع · أتمتة بالذكاء الاصطناعي · تقنية المعلومات · تعليم القرآن',
    phone: '+880 1850-539299',
    email: 'alaminbd7598@gmail.com',
    website: 'https://portfolio.alamin.us',
    address: 'H-30, R-16, S-12, Uttara, Dhaka-1230',
    addressAlt: 'বাড়ি-৩০, রোড-১৬, সেক্টর-১২, উত্তরা, ঢাকা-১২৩০',
    addressAr: 'منزل 30، شارع 16، قطاع 12، أُتّارا، دكا-1230',
    logo: '', initials: 'AA', signature: '',
  },
  currencies: DEFAULT_CURRENCIES,
  defaultCurrency: 'BDT',
  fx: { rates: { USD: 0, QAR: 0 }, cardFeePct: 0, note: '' },
  prefixes: { ...DEFAULT_PREFIX },
  methods: [
    { id: 'bangla-qr', label: 'Bangla QR', labelAlt: 'বাংলা কিউআর', active: true },
    { id: 'bkash', label: 'bKash', labelAlt: 'বিকাশ', active: true },
    { id: 'nagad', label: 'Nagad', labelAlt: 'নগদ', active: true },
    { id: 'bank', label: 'Bank transfer', labelAlt: 'ব্যাংক ট্রান্সফার', active: true },
    { id: 'cash', label: 'Cash', labelAlt: 'নগদ টাকা', active: true },
  ],
  qrs: [],
  bankDetails: '',
  catalog: DEFAULT_CATALOG,
  terms: {
    quotation: 'Prices are valid until the date above. Work starts after confirmation and the agreed advance.',
    invoice: '50% advance, the rest on delivery. Domain and hosting renew yearly at the provider’s price.',
  },
  termsBn: {
    quotation: 'উপরের তারিখ পর্যন্ত এই দাম প্রযোজ্য। নিশ্চিতকরণ ও নির্ধারিত অগ্রিম পাওয়ার পর কাজ শুরু হবে।',
    invoice: '৫০% অগ্রিম, বাকি অংশ কাজ হস্তান্তরের সময়। ডোমেইন ও হোস্টিং প্রতি বছর সরবরাহকারীর দামে নবায়ন হয়।',
  },
  termsAr: {
    quotation: 'الأسعار سارية حتى التاريخ المذكور أعلاه. يبدأ العمل بعد التأكيد واستلام الدفعة المقدمة المتفق عليها.',
    invoice: 'دفعة مقدمة 50٪ والباقي عند التسليم. يُجدَّد النطاق والاستضافة سنويًا بسعر المزوّد.',
  },
  footer: 'Websites · AI automation · IT support · Quran classes',
  footerBn: 'ওয়েবসাইট · এআই অটোমেশন · আইটি সাপোর্ট · কুরআন শিক্ষা',
  footerAr: 'مواقع إلكترونية · أتمتة بالذكاء الاصطناعي · دعم تقني · تعليم القرآن',
  tax: { rate: 0, label: 'VAT' },
  dueDays: 7,
  validDays: 15,
  reminders: DEFAULT_REMINDERS,
  defaultPrint: 'en',
};

/** Saved settings over the defaults (missing parts fall back). */
export const mergeBilling = (s?: Partial<BillingConfig> | null): BillingConfig => {
  const d = DEFAULT_BILLING;
  if (!s || typeof s !== 'object') return d;
  const sc = s.company || ({} as Partial<BillingConfig['company']>);
  const company = {
    ...d.company,
    ...sc,
    name: sc.name || d.company.name,
    nameAlt: sc.nameAlt || d.company.nameAlt,
    nameAr: sc.nameAr || d.company.nameAr,
    tagline: sc.tagline || d.company.tagline,
    taglineAlt: sc.taglineAlt || d.company.taglineAlt,
    taglineAr: sc.taglineAr || d.company.taglineAr,
    phone: sc.phone || d.company.phone,
    email: sc.email || d.company.email,
    website: sc.website || d.company.website,
    address: sc.address || d.company.address,
    addressAlt: sc.addressAlt || d.company.addressAlt,
    addressAr: sc.addressAr || d.company.addressAr,
  };
  return {
    ...d, ...s,
    company,
    currencies: Array.isArray(s.currencies) && s.currencies.length ? s.currencies : d.currencies,
    fx: { ...d.fx, ...(s.fx || {}), rates: { ...d.fx.rates, ...(s.fx?.rates || {}) } },
    prefixes: { ...d.prefixes, ...(s.prefixes || {}) },
    methods: Array.isArray(s.methods) && s.methods.length ? s.methods : d.methods,
    qrs: Array.isArray(s.qrs) ? s.qrs : d.qrs,
    // Kinds saved before digital products existed ('product') are read as physical products.
    catalog: (Array.isArray(s.catalog) ? s.catalog : d.catalog).map(it => (it && it.kind && normKind(it.kind) !== it.kind ? { ...it, kind: normKind(it.kind) } : it)),
    ...(Array.isArray(s.categories) ? { categories: s.categories.map(c => (c && normKind(c.kind) !== c.kind ? { ...c, kind: normKind(c.kind) || 'service' } : c)) } : {}),
    terms: { ...d.terms, ...(s.terms || {}) },
    termsBn: { ...d.termsBn, ...(s.termsBn || {}) },
    termsAr: { ...d.termsAr, ...(s.termsAr || {}) },
    tax: { ...d.tax, ...(s.tax || {}) },
    reminders: { ...d.reminders, ...(s.reminders || {}) },
  };
};

/** The item's own price in a currency (minor units), or undefined when it has none there. */
export const itemPriceIn = (c: Pick<CatalogItem, 'price' | 'currency' | 'prices'>, code: string): number | undefined => {
  const own = c.prices?.[code];
  if (typeof own === 'number' && Number.isFinite(own)) return own;
  return c.currency === code ? c.price : undefined;
};

/** A document line made from a catalog item (price stays in the item's currency and converts on the document). */
export const lineFromCatalog = (c: CatalogItem, docCurrency: string, id: string, lang: 'en' | 'bn' | 'ar' = 'bn'): Line => {
  // A price set for the document's own currency is used as it is; otherwise the main price converts on the document.
  const own = itemPriceIn(c, docCurrency);
  const alt = (bn?: string, ar?: string) => (lang === 'bn' ? bn || undefined : lang === 'ar' ? ar || undefined : undefined);
  return {
    // The catalog's second texts go on documents in that language only
    id, title: c.title, titleAlt: alt(c.titleAlt, c.titleAr), detail: c.detail || undefined, detailAlt: alt(c.detailAlt, c.detailAr), category: c.category || undefined,
    qty: 1, price: own ?? c.price, unit: c.unit || undefined,
    // Always keep the price's currency on the line: if the document's currency changes later (another
    // client is picked), the price is converted instead of being read as an amount in the new currency.
    priceCurrency: own !== undefined ? docCurrency : c.currency || docCurrency,
    cardPurchase: c.cardPurchase ? true : undefined,
    catalogId: c.id,
  };
};

/* ------------------------------------------------------------------ catalog categories */

/** The built-in groups in Bangla and Arabic (categories made from older settings start with these names). */
export const DEFAULT_CATEGORY_NAMES: Record<string, { bn: string; ar: string }> = {
  Website: { bn: 'ওয়েবসাইট', ar: 'الموقع' },
  'Accounts system': { bn: 'হিসাব সিস্টেম', ar: 'نظام الحسابات' },
  'Telephone (IP-PBX)': { bn: 'টেলিফোন (IP-PBX)', ar: 'الهاتف (IP-PBX)' },
  'Social & security': { bn: 'সোশ্যাল ও নিরাপত্তা', ar: 'التواصل والأمان' },
  'Admin & IT': { bn: 'অ্যাডমিন ও আইটি', ar: 'الإدارة والتقنية' },
  Design: { bn: 'ডিজাইন', ar: 'التصميم' },
  Hosting: { bn: 'হোস্টিং', ar: 'الاستضافة' },
  'Tools & AI subscriptions': { bn: 'টুলস ও AI সাবস্ক্রিপশন', ar: 'الأدوات واشتراكات الذكاء الاصطناعي' },
  Domain: { bn: 'ডোমেইন', ar: 'النطاق' },
  Other: { bn: 'অন্যান্য', ar: 'أخرى' },
};
/** Built-in groups that hold things you supply rather than work you do (software subscriptions: digital). */
const PRODUCT_GROUPS = new Set(['Tools & AI subscriptions']);

/** "Telephone (IP-PBX)" → "telephone-ip-pbx" (ids of categories made from names). */
export const categorySlug = (name: string) => name.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'other';

const categoryFromName = (name: string, order: number): CatalogCategory => ({
  id: categorySlug(name), kind: PRODUCT_GROUPS.has(name) ? 'digital' : 'service', order, active: true,
  name: { en: name, bn: DEFAULT_CATEGORY_NAMES[name]?.bn, ar: DEFAULT_CATEGORY_NAMES[name]?.ar },
});

/**
 * The catalog's categories in order. Settings saved before categories existed have only the group name on each
 * item: their categories are made from those names (in the order they first appear), so old data keeps working.
 * Any item whose group has no category yet adds one at the end.
 */
export const catalogCategories = (cfg: Pick<BillingConfig, 'catalog' | 'categories'>): CatalogCategory[] => {
  const list = [...(cfg.categories || [])].map(c => (normKind(c.kind) === c.kind ? c : { ...c, kind: normKind(c.kind) || 'service' })).sort((a, b) => a.order - b.order);
  const ids = new Set(list.map(c => c.id));
  const names = new Set(list.map(c => c.name.en.toLowerCase()));
  for (const it of cfg.catalog || []) {
    if (it.categoryId && ids.has(it.categoryId)) continue;
    const name = (it.category || 'Other').trim() || 'Other';
    if (names.has(name.toLowerCase())) continue;
    const c = categoryFromName(name, (list[list.length - 1]?.order ?? -1) + 1);
    while (ids.has(c.id)) c.id = `${c.id}-x`;
    list.push(c); ids.add(c.id); names.add(name.toLowerCase());
  }
  return list;
};

/** The category an item belongs to: its own id, else the category with its group name. */
export const itemCategory = (it: Pick<CatalogItem, 'categoryId' | 'category'>, cats: CatalogCategory[]): CatalogCategory | undefined =>
  (it.categoryId && cats.find(c => c.id === it.categoryId)) || cats.find(c => c.name.en.toLowerCase() === (it.category || 'Other').trim().toLowerCase());

/** A category's name in a language (English when that language has none). */
export const categoryName = (c: Pick<CatalogCategory, 'name'> | undefined, lang: 'en' | 'bn' | 'ar') => (c ? (lang !== 'en' && c.name[lang]?.trim()) || c.name.en : '');

/** An item's kind (older items are services, except the tools bought with your card: digital; 'product' → physical). */
export const itemKind = (it: Pick<CatalogItem, 'kind' | 'cardPurchase'>, cat?: CatalogCategory): CatalogKind => normKind(it.kind) || normKind(cat?.kind) || (it.cardPurchase ? 'digital' : 'service');

/** "Label: value" lines → rows (used for the bank account and the timeline). */
export const labelRows = (text?: string) => (text || '').split('\n').map(l => l.trim()).filter(Boolean)
  .map(l => { const m = /^([^:]{1,40}):\s*(.+)$/.exec(l); return m ? { k: m[1].trim(), v: m[2].trim() } : { k: '', v: l }; });

/** WhatsApp number from what people type: Bangladeshi 01XXXXXXXXX gets the 88 country code. */
export const waNumber = (phone?: string) => {
  const d = (phone || '').replace(/\D/g, '').replace(/^00/, '');
  return /^01\d{9}$/.test(d) ? `88${d}` : d;
};

/** Total of each package (same discount and tax as the document). */
export const packageTotals = (doc: Parameters<typeof computeTotals>[0], list?: Currency[]) =>
  livePackages(doc).map(p => ({ pkg: p, total: computeTotals({ ...doc, chosenPackage: p.id }, list).total }));

/** Amount of each payment stage; the last stage takes the rounding remainder when the plan adds up to 100%. */
export const stageAmounts = (schedule: Stage[] | undefined, total: number) => {
  const st = schedule || [];
  const sum = st.reduce((s, x) => s + (Number(x.percent) || 0), 0);
  const amounts = st.map(x => Math.round(total * (Number(x.percent) || 0) / 100));
  if (st.length && Math.abs(sum - 100) < 0.001) amounts[amounts.length - 1] = total - amounts.slice(0, -1).reduce((s, a) => s + a, 0);
  return amounts;
};

/** Payment plan with what is paid against each stage, in order, and the amount due now. */
export const stagePlan = (schedule: Stage[] | undefined, total: number, paid: number) => {
  const amounts = stageAmounts(schedule, total);
  let left = Math.max(0, paid);
  const rows = (schedule || []).map((s, i) => {
    const covered = Math.min(left, amounts[i]);
    left -= covered;
    return { stage: s, amount: amounts[i], covered, remaining: amounts[i] - covered, paid: covered >= amounts[i] };
  });
  const next = rows.find(r => !r.paid) || null;
  return { rows, next, sum: (schedule || []).reduce((s, x) => s + (Number(x.percent) || 0), 0) };
};

/** A common plan: half in advance, the rest after the demo and on handover. */
export const PLAN_50_30_20: Stage[] = [
  { id: 's1', label: 'Advance on confirmation', labelAlt: 'নিশ্চিত করার সময় অগ্রিম', percent: 50, when: 'On confirmation' },
  { id: 's2', label: 'After the demo / first delivery', labelAlt: 'ডেমো দেখানোর পর', percent: 30, when: 'Week 3' },
  { id: 's3', label: 'On handover', labelAlt: 'হস্তান্তরের সময়', percent: 20, when: 'Week 6' },
];

/** The document's language: '' = English, 'bn' = Bangla, 'ar' = Arabic. Every label prints in that one language. */
export type DocLang = 'en' | 'bn' | 'ar';
export const docLang = (alt: LangAlt | undefined): DocLang => (alt === 'bn' ? 'bn' : alt === 'ar' ? 'ar' : 'en');

export type PublicInvoiceSummary = {
  state: 'paid' | 'partial' | 'unpaid' | 'void';
  total: number;
  paid: number;
  remaining: number;
  dueNow: number;
  latestReceipt: Payment | null;
  notifyWhatsAppUrl: string | null;
};

/** Live payment status & 1-click WhatsApp payment notification URL for the client's public invoice link (/i/...). */
export const publicInvoiceSummary = (doc: BillingDoc, cfg: BillingConfig, lang: DocLang): PublicInvoiceSummary => {
  const cur = currencyOf(doc.currency, cfg.currencies);
  const tot = computeTotals(doc, cfg.currencies);
  const remaining = Math.max(0, tot.balance);
  const dueNow = doc.kind === 'invoice' ? Math.max(0, dueNowAmount(doc, tot)) : 0;
  const state: PublicInvoiceSummary['state'] = doc.status === 'void'
    ? 'void'
    : (doc.status === 'paid' || remaining <= 0)
      ? 'paid'
      : tot.paid > 0
        ? 'partial'
        : 'unpaid';
  const positivePayments = (doc.payments || []).filter(p => p.amount > 0);
  const latestReceipt = positivePayments.length ? positivePayments[positivePayments.length - 1] : null;
  const ownerWa = waNumber(cfg.company.phone);
  let notifyWhatsAppUrl: string | null = null;
  if (ownerWa && state !== 'paid' && state !== 'void') {
    const amt = money(dueNow > 0 ? dueNow : remaining, cur, { bn: lang === 'bn' });
    const text = lang === 'bn'
      ? `আসসালামু আলাইকুম, আমি ইনভয়েস ${doc.number} (${doc.client.name}) এর জন্য ${amt} পরিশোধ করেছি। পেমেন্টের স্ক্রিনশট/তথ্য এখানে পাঠাচ্ছি।`
      : lang === 'ar'
        ? `السلام عليكم، قمت بدفع مبلغ ${amt} للفاتورة ${doc.number} (${doc.client.name}). أرسل لكم إيصال الدفع هنا.`
        : `Assalamu alaikum, I have made a payment of ${amt} for invoice ${doc.number} (${doc.client.name}). Sending the payment screenshot/reference here.`;
    notifyWhatsAppUrl = `https://wa.me/${ownerWa}?text=${encodeURIComponent(text)}`;
  }
  return { state, total: tot.total, paid: tot.paid, remaining, dueNow, latestReceipt, notifyWhatsAppUrl };
};

/** Default terms in the document's language. */
export const defaultTerms = (cfg: BillingConfig, kind: DocKind, lang: DocLang) => (lang === 'bn' ? cfg.termsBn : lang === 'ar' ? cfg.termsAr : cfg.terms)[kind];
