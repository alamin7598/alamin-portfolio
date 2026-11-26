/**
 * Billing: quotations, invoices and receipts. Pure code shared by the API, the dashboard and the public page.
 *
 * Money is stored in MINOR units (cents / poisha / dirhams) as whole numbers, so sums never drift.
 * Rates are "BDT per 1 unit of a currency" (the bank's card selling rate), and every document keeps its
 * own copy of the rates it was issued with, so later rate changes never alter an issued invoice.
 */

export type LangAlt = 'bn' | 'ar' | '';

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
};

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
  /** Second language printed next to English. */
  alt: LangAlt;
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
  payments: Payment[];
  token: string;            // secret for the client's link
  quotationId?: string;
  convertedInvoiceId?: string;
  voidReason?: string;
  createdAt: string;
  updatedAt: string;
  issuedAt?: string;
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

export const computeTotals = (doc: Pick<BillingDoc, 'currency' | 'fx' | 'lines' | 'discount' | 'tax' | 'payments'>, list?: Currency[]): Totals => {
  const cur = currencyOf(doc.currency, list);
  const lines = doc.lines.map(l => lineCalc(l, doc, list));
  const subtotal = lines.reduce((s, l) => s + l.amount, 0);
  const listTotal = lines.reduce((s, l) => s + l.listAmount, 0);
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
    lines, subtotal, listTotal, lineSavings: lines.reduce((s, l) => s + l.saved, 0), discount, taxable, tax, total, paid,
    balance: total - paid,
    bdtTotal: bdt !== null && Number.isFinite(bdt) ? bdt : null,
    missingRates: [...missing].filter(c => c !== BDT),
  };
};

/** Invoice status from its payments (draft and void stay as they are). */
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

/** A service or product you sell, ready to drop into a quotation or invoice with one tap. */
export type CatalogItem = {
  id: string;
  /** Group shown in the picker (Website, Telephone (IP-PBX), Accounts system …). */
  category: string;
  title: string;
  titleAlt?: string;
  detail?: string;
  /** Price per unit in minor units of `currency` (0 = price agreed per job). */
  price: number;
  currency: string;
  /** month, year, page, extension … (printed after the quantity). */
  unit?: string;
  /** Renews every year (domains, hosting): the line gets a renewal date one year after issue. */
  yearly?: boolean;
  active: boolean;
};

const tk = (n: number) => n * 100; // whole taka → poisha
const item = (id: string, category: string, title: string, titleAlt: string, price: number, detail = '', unit = '', yearly = false): CatalogItem =>
  ({ id, category, title, titleAlt, detail: detail || undefined, price: tk(price), currency: 'BDT', unit: unit || undefined, yearly: yearly || undefined, active: true });

/**
 * Starting catalog: suggested Bangladesh market prices (BDT, late 2026). Edit or delete anything under
 * Billing → Settings → Service catalog; documents keep the price they were made with.
 */
export const DEFAULT_CATALOG: CatalogItem[] = [
  item('web-site', 'Website', 'Website design & development (bilingual, admin panel)', 'ওয়েবসাইট ডিজাইন ও ডেভেলপমেন্ট (বাংলা-ইংরেজি, অ্যাডমিন প্যানেল)', 35000, 'Up to 10 pages: home, about, admission, notices, gallery, contact. Mobile-friendly, SEO-ready.'),
  item('web-page', 'Website', 'Extra page', 'অতিরিক্ত পেজ', 2000, '', 'page'),
  item('web-domain', 'Website', 'Domain registration (.com)', 'ডোমেইন রেজিস্ট্রেশন (.com)', 1800, 'Registered in the client’s name.', 'year', true),
  item('web-hosting', 'Website', 'Website hosting with SSL & daily backup', 'হোস্টিং, এসএসএল ও দৈনিক ব্যাকআপ', 6000, '', 'year', true),
  item('web-care', 'Website', 'Website maintenance & updates', 'ওয়েবসাইট রক্ষণাবেক্ষণ ও আপডেট', 2000, 'Content updates, security patches, monitoring.', 'month'),
  item('acc-system', 'Accounts system', 'Accounts & fee management system', 'হিসাব ও ফি ব্যবস্থাপনা সিস্টেম', 45000, 'Student fees, income & expense, receipts, due list, monthly reports.'),
  item('acc-sms', 'Accounts system', 'SMS notifications setup (fees due, receipts)', 'এসএমএস নোটিফিকেশন সেটআপ (বকেয়া, রসিদ)', 5000),
  item('acc-train', 'Accounts system', 'Staff training & handover', 'স্টাফ প্রশিক্ষণ ও হস্তান্তর', 3000, 'On-site or online, with a written guide.'),
  item('pbx-setup', 'Telephone (IP-PBX)', 'IP-PBX telephone system design & setup', 'আইপি-পিবিএক্স টেলিফোন সিস্টেম ডিজাইন ও সেটআপ', 25000, 'Extensions, welcome menu (IVR), call routing, voicemail and call recording.'),
  item('pbx-sub', 'Telephone (IP-PBX)', 'IP telephony subscription (arranged from provider)', 'আইপি টেলিফোনি সাবস্ক্রিপশন (সরবরাহকারী থেকে)', 1500, 'Number and call package from a licensed provider, configured for your office.', 'month'),
  item('pbx-ext', 'Telephone (IP-PBX)', 'Extension setup (desk phone or mobile app)', 'এক্সটেনশন সেটআপ (ডেস্ক ফোন বা মোবাইল অ্যাপ)', 500, '', 'extension'),
  item('pbx-phone', 'Telephone (IP-PBX)', 'IP desk phone (supply & install)', 'আইপি ডেস্ক ফোন (সরবরাহ ও স্থাপন)', 4500, '', 'set'),
  item('soc-setup', 'Social & security', 'Social accounts setup & management system', 'সোশ্যাল অ্যাকাউন্ট সেটআপ ও ব্যবস্থাপনা', 8000, 'Facebook page, YouTube, WhatsApp Business: roles, access and posting plan.'),
  item('soc-audit', 'Social & security', 'Account security check', 'অ্যাকাউন্ট সিকিউরিটি চেক', 5000, 'Two-step verification, recovery details, admin access review on every account.'),
  item('soc-manage', 'Social & security', 'Social media management', 'সোশ্যাল মিডিয়া ব্যবস্থাপনা', 6000, '12 designed posts a month and page moderation.', 'month'),
  item('adm-central', 'Admin & IT', 'One admin account for all services', 'সব সার্ভিস এক অ্যাডমিন অ্যাকাউন্টে', 10000, 'Domain, hosting, email, social and telephone under the institution’s own owner account, with a written access record.'),
  item('adm-email', 'Admin & IT', 'Business email setup', 'অফিসিয়াল ইমেইল সেটআপ', 500, 'Google Workspace or Zoho.', 'mailbox'),
  item('adm-support', 'Admin & IT', 'IT support', 'আইটি সাপোর্ট', 1500, '', 'visit'),
  item('des-logo', 'Design', 'Logo & brand kit', 'লোগো ও ব্র্যান্ড কিট', 6000),
  item('des-post', 'Design', 'Banner / social post design', 'ব্যানার / সোশ্যাল পোস্ট ডিজাইন', 800, '', 'design'),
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
  terms: { quotation: string; invoice: string };
  footer: string;
  tax: { rate: number; label: string };
  dueDays: number;
  validDays: number;
};

export const DEFAULT_BILLING: BillingConfig = {
  company: {
    name: 'Al Amin', nameAlt: 'আল আমিন',
    tagline: 'Web · AI · IT · Quran teaching', taglineAlt: 'ওয়েব · এআই · আইটি · কুরআন শিক্ষা',
    phone: '', email: '', website: '', address: '',
    logo: '', initials: 'AA', signature: '',
  },
  currencies: DEFAULT_CURRENCIES,
  defaultCurrency: 'BDT',
  fx: { rates: { USD: 0, QAR: 0 }, cardFeePct: 0, note: '' },
  prefixes: { ...DEFAULT_PREFIX },
  methods: [{ id: 'bangla-qr', label: 'Bangla QR', labelAlt: 'বাংলা কিউআর', active: true }],
  qrs: [],
  bankDetails: '',
  catalog: DEFAULT_CATALOG,
  terms: {
    quotation: 'Prices are valid until the date above. Work starts after confirmation and the agreed advance.',
    invoice: '50% advance, the rest on delivery. Domain and hosting renew yearly at the provider’s price.',
  },
  footer: 'Websites · AI automation · IT support · Quran classes',
  tax: { rate: 0, label: 'VAT' },
  dueDays: 7,
  validDays: 15,
};

/** Saved settings over the defaults (missing parts fall back). */
export const mergeBilling = (s?: Partial<BillingConfig> | null): BillingConfig => {
  const d = DEFAULT_BILLING;
  if (!s || typeof s !== 'object') return d;
  return {
    ...d, ...s,
    company: { ...d.company, ...(s.company || {}) },
    currencies: Array.isArray(s.currencies) && s.currencies.length ? s.currencies : d.currencies,
    fx: { ...d.fx, ...(s.fx || {}), rates: { ...d.fx.rates, ...(s.fx?.rates || {}) } },
    prefixes: { ...d.prefixes, ...(s.prefixes || {}) },
    methods: Array.isArray(s.methods) ? s.methods : d.methods,
    qrs: Array.isArray(s.qrs) ? s.qrs : d.qrs,
    catalog: Array.isArray(s.catalog) ? s.catalog : d.catalog,
    terms: { ...d.terms, ...(s.terms || {}) },
    tax: { ...d.tax, ...(s.tax || {}) },
  };
};

/** A document line made from a catalog item (price stays in the item's currency and converts on the document). */
export const lineFromCatalog = (c: CatalogItem, docCurrency: string, id: string): Line => ({
  id, title: c.title, titleAlt: c.titleAlt || undefined, detail: c.detail || undefined, category: c.category || undefined,
  qty: 1, price: c.price, unit: c.unit || undefined,
  priceCurrency: c.currency && c.currency !== docCurrency ? c.currency : undefined,
});

/** "Label: value" lines → rows (used for the bank account and the timeline). */
export const labelRows = (text?: string) => (text || '').split('\n').map(l => l.trim()).filter(Boolean)
  .map(l => { const m = /^([^:]{1,40}):\s*(.+)$/.exec(l); return m ? { k: m[1].trim(), v: m[2].trim() } : { k: '', v: l }; });

/** WhatsApp number from what people type: Bangladeshi 01XXXXXXXXX gets the 88 country code. */
export const waNumber = (phone?: string) => {
  const d = (phone || '').replace(/\D/g, '').replace(/^00/, '');
  return /^01\d{9}$/.test(d) ? `88${d}` : d;
};
