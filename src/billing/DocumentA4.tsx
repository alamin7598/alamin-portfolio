import React, { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  activePackage, amountInWords, computeTotals, currencyOf, dueNowAmount, formatAmount, labelRows, money, packageTotals, primaryLang, printOf, secondLang, stagePlan, upfrontAmount,
  type BillingConfig, type BillingDoc, type Currency, type DocLang, type Payment,
} from '../../shared/billing';
import './document.css';

/**
 * The A4 document (invoice · quotation · receipt).
 *
 * Print languages (shared/billing.ts PrintLang): English (the default), Bangla or Arabic for the whole document,
 * or English with a second language. In the whole-document languages every label, date, number and the amount in
 * words print in that language; only everyday terms people use in English anyway stay in English (QR, VAT, PDF,
 * IP-PBX …). A bilingual document keeps English labels and numbers, and prints the item names, details and terms
 * in both languages (the second one smaller, underneath). Long documents flow onto more A4 pages, the international way: the items table repeats
 * its heading on every page, each page says "Page 2 of 3", and the totals, payment and signature close the
 * last page. The page breaks are measured from the real layout, so the screen, the PDF and the print match.
 */

type T3 = { en: string; bn: string; ar: string };
const L = {
  invoice: { en: 'INVOICE', bn: 'ইনভয়েস', ar: 'فاتورة' },
  quotation: { en: 'QUOTATION', bn: 'কোটেশন', ar: 'عرض سعر' },
  receipt: { en: 'RECEIPT', bn: 'রসিদ', ar: 'إيصال استلام' },
  invoiceNo: { en: 'Invoice no', bn: 'ইনভয়েস নং', ar: 'رقم الفاتورة' },
  quoteNo: { en: 'Quote no', bn: 'কোটেশন নং', ar: 'رقم العرض' },
  receiptNo: { en: 'Receipt no', bn: 'রসিদ নং', ar: 'رقم الإيصال' },
  date: { en: 'Date', bn: 'তারিখ', ar: 'التاريخ' },
  due: { en: 'Due', bn: 'পরিশোধের শেষ তারিখ', ar: 'تاريخ الاستحقاق' },
  valid: { en: 'Valid until', bn: 'মেয়াদ', ar: 'صالح حتى' },
  forInvoice: { en: 'Invoice', bn: 'ইনভয়েস', ar: 'الفاتورة' },
  from: { en: 'From', bn: 'প্রেরক', ar: 'من' },
  billTo: { en: 'Bill to', bn: 'প্রাপক', ar: 'إلى' },
  receivedFrom: { en: 'Received from', bn: 'যার কাছ থেকে প্রাপ্ত', ar: 'استلمنا من' },
  name: { en: 'Name', bn: 'নাম', ar: 'الاسم' },
  company: { en: 'Organisation', bn: 'প্রতিষ্ঠান', ar: 'الجهة' },
  phone: { en: 'Phone', bn: 'ফোন', ar: 'الهاتف' },
  email: { en: 'Email', bn: 'ইমেইল', ar: 'البريد الإلكتروني' },
  address: { en: 'Address', bn: 'ঠিকানা', ar: 'العنوان' },
  project: { en: 'Project', bn: 'প্রকল্প', ar: 'المشروع' },
  ref: { en: 'Reference', bn: 'রেফারেন্স', ar: 'المرجع' },
  period: { en: 'Period', bn: 'সময়কাল', ar: 'المدة' },
  currency: { en: 'Currency', bn: 'মুদ্রা', ar: 'العملة' },
  desc: { en: 'Description', bn: 'বিবরণ', ar: 'الوصف' },
  qty: { en: 'Qty', bn: 'পরিমাণ', ar: 'الكمية' },
  unit: { en: 'Unit price', bn: 'একক মূল্য', ar: 'سعر الوحدة' },
  amount: { en: 'Amount', bn: 'মূল্য', ar: 'المبلغ' },
  words: { en: 'Amount in words', bn: 'কথায়', ar: 'المبلغ كتابةً' },
  payment: { en: 'Payment', bn: 'পেমেন্ট', ar: 'طريقة الدفع' },
  payQr: { en: 'Pay with Bangla QR', bn: 'বাংলা QR দিয়ে পরিশোধ করুন', ar: 'الدفع عبر رمز QR' },
  step1: { en: 'Scan with any bank or mobile banking app', bn: 'যেকোনো ব্যাংক বা মোবাইল ব্যাংকিং অ্যাপে স্ক্যান করুন', ar: 'امسح الرمز بتطبيق أي بنك' },
  step2: { en: 'Pay', bn: 'পরিশোধ করুন', ar: 'ادفع' },
  step3: { en: 'Reference', bn: 'রেফারেন্সে লিখুন', ar: 'اكتب في المرجع' },
  verify: { en: 'Check it is genuine:', bn: 'আসল কিনা যাচাই করুন:', ar: 'تحقّق من صحة المستند:' },
  subtotal: { en: 'Subtotal', bn: 'উপমোট', ar: 'المجموع الفرعي' },
  saved: { en: 'You save', bn: 'আপনার সাশ্রয়', ar: 'وفّرت' },
  discount: { en: 'Discount', bn: 'ছাড়', ar: 'الخصم' },
  total: { en: 'Total', bn: 'সর্বমোট', ar: 'الإجمالي' },
  paid: { en: 'Paid', bn: 'পরিশোধিত', ar: 'المدفوع' },
  balance: { en: 'Balance due', bn: 'বাকি', ar: 'المتبقي' },
  dueNow: { en: 'Due now', bn: 'এখন পরিশোধযোগ্য', ar: 'المستحق الآن' },
  terms: { en: 'Terms', bn: 'শর্তাবলি', ar: 'الشروط' },
  notes: { en: 'Notes', bn: 'নোট', ar: 'ملاحظات' },
  sign: { en: 'Authorised signature', bn: 'অনুমোদিত স্বাক্ষর', ar: 'التوقيع المعتمد' },
  thanks: { en: 'Thank you for your business', bn: 'আপনার আস্থার জন্য ধন্যবাদ', ar: 'شكراً لتعاملكم معنا' },
  thanksPay: { en: 'Thank you for your payment.', bn: 'আপনার পেমেন্টের জন্য ধন্যবাদ।', ar: 'شكراً على الدفع.' },
  complimentary: { en: 'Complimentary', bn: 'ফ্রি', ar: 'مجاناً' },
  method: { en: 'Method', bn: 'মাধ্যম', ar: 'الطريقة' },
  received: { en: 'Amount received', bn: 'প্রাপ্ত অর্থ', ar: 'المبلغ المستلم' },
  invTotal: { en: 'Invoice total', bn: 'ইনভয়েসের মোট', ar: 'إجمالي الفاتورة' },
  paidToDate: { en: 'Paid to date', bn: 'এ পর্যন্ত পরিশোধ', ar: 'المدفوع حتى الآن' },
  scope: { en: 'Scope of work', bn: 'কাজের পরিধি', ar: 'نطاق العمل' },
  timeline: { en: 'Timeline', bn: 'সময়সূচি', ar: 'الجدول الزمني' },
  packages: { en: 'Choose your package', bn: 'আপনার প্যাকেজ বেছে নিন', ar: 'اختر الباقة' },
  recommended: { en: 'Recommended', bn: 'প্রস্তাবিত', ar: 'موصى بها' },
  items: { en: 'items', bn: 'টি আইটেম', ar: 'بنود' },
  inTotal: { en: 'shown in the total', bn: 'মোটে ধরা হয়েছে', ar: 'محسوبة في الإجمالي' },
  addons: { en: 'Optional add-ons', bn: 'ঐচ্ছিক সংযোজন', ar: 'إضافات اختيارية' },
  addonsNote: { en: 'not in the total unless you choose them', bn: 'আপনি বেছে না নিলে মোটে ধরা হয়নি', ar: 'غير محسوبة ما لم تخترها' },
  optional: { en: 'Optional', bn: 'ঐচ্ছিক', ar: 'اختياري' },
  plan: { en: 'Payment schedule', bn: 'পেমেন্টের ধাপ', ar: 'جدول الدفع' },
  paidMark: { en: 'Paid ✓', bn: 'পরিশোধিত ✓', ar: 'مدفوع ✓' },
  accepted: { en: 'Accepted by', bn: 'গ্রহণ করেছেন', ar: 'وافق عليه' },
  renews: { en: 'Renews', bn: 'নবায়ন', ar: 'يُجدَّد' },
  rate: { en: 'Exchange rate', bn: 'বিনিময় হার', ar: 'سعر الصرف' },
  inBdt: { en: 'in BDT', bn: 'টাকায়', ar: 'بالتاكا' },
  page: { en: 'Page', bn: 'পৃষ্ঠা', ar: 'صفحة' },
  of: { en: 'of', bn: '/', ar: 'من' },
  continued: { en: 'continued', bn: 'চলমান', ar: 'تابع' },
  save: { en: 'save', bn: 'সাশ্রয়', ar: 'توفير' },
  cardFee: { en: 'card fee', bn: 'কার্ড চার্জ', ar: 'رسوم البطاقة' },
  upfront: { en: 'Pay in advance', bn: 'অগ্রিম পরিশোধ', ar: 'يُدفع مقدماً' },
  upfrontDue: { en: 'Due before work starts', bn: 'কাজ শুরুর আগে পরিশোধযোগ্য', ar: 'يُدفع قبل بدء العمل' },
  upfrontNote: { en: 'Items marked “Pay in advance” are bought from suppliers before the work starts.', bn: '“অগ্রিম পরিশোধ” চিহ্নিত সেবাগুলো কাজ শুরুর আগে সরবরাহকারীর কাছ থেকে কিনতে হয়।', ar: 'البنود المعلَّمة «يُدفع مقدماً» تُشترى من المورّدين قبل بدء العمل.' },
  payments: { en: 'Payments received', bn: 'প্রাপ্ত পেমেন্ট', ar: 'الدفعات المستلمة' },
  refund: { en: 'Refund', bn: 'ফেরত', ar: 'استرداد' },
} satisfies Record<string, T3>;

const STAMP: Record<string, { cls: string; t: T3 }> = {
  'invoice:draft': { cls: 'neutral', t: { en: 'DRAFT', bn: 'খসড়া', ar: 'مسودة' } },
  'invoice:issued': { cls: 'unpaid', t: { en: 'UNPAID', bn: 'অপরিশোধিত', ar: 'غير مدفوعة' } },
  'invoice:partially_paid': { cls: 'partial', t: { en: 'PARTLY PAID', bn: 'আংশিক পরিশোধিত', ar: 'مدفوعة جزئياً' } },
  'invoice:paid': { cls: 'paid', t: { en: 'PAID', bn: 'পরিশোধিত', ar: 'مدفوعة' } },
  'invoice:void': { cls: 'neutral', t: { en: 'VOID', bn: 'বাতিল', ar: 'ملغاة' } },
  'quotation:draft': { cls: 'neutral', t: { en: 'DRAFT', bn: 'খসড়া', ar: 'مسودة' } },
  'quotation:sent': { cls: 'info', t: { en: 'QUOTATION', bn: 'কোটেশন', ar: 'عرض سعر' } },
  'quotation:accepted': { cls: 'paid', t: { en: 'ACCEPTED', bn: 'গৃহীত', ar: 'مقبول' } },
  'quotation:converted': { cls: 'paid', t: { en: 'ACCEPTED', bn: 'গৃহীত', ar: 'مقبول' } },
  'quotation:rejected': { cls: 'neutral', t: { en: 'DECLINED', bn: 'প্রত্যাখ্যাত', ar: 'مرفوض' } },
  'receipt:paid': { cls: 'paid', t: { en: 'PAID', bn: 'পরিশোধিত', ar: 'مدفوع' } },
  'receipt:refund': { cls: 'refund', t: { en: 'REFUND', bn: 'ফেরত', ar: 'مسترد' } },
};

/** Common units and the catalog's groups in each language (anything else prints as written). */
const UNITS: Record<string, T3> = {
  month: { en: 'month', bn: 'মাস', ar: 'شهر' }, year: { en: 'year', bn: 'বছর', ar: 'سنة' }, page: { en: 'page', bn: 'পেজ', ar: 'صفحة' },
  extension: { en: 'extension', bn: 'এক্সটেনশন', ar: 'تحويلة' }, set: { en: 'set', bn: 'সেট', ar: 'جهاز' }, mailbox: { en: 'mailbox', bn: 'মেইলবক্স', ar: 'صندوق بريد' },
  design: { en: 'design', bn: 'ডিজাইন', ar: 'تصميم' }, visit: { en: 'visit', bn: 'ভিজিট', ar: 'زيارة' }, hour: { en: 'hour', bn: 'ঘণ্টা', ar: 'ساعة' },
  day: { en: 'day', bn: 'দিন', ar: 'يوم' }, week: { en: 'week', bn: 'সপ্তাহ', ar: 'أسبوع' }, user: { en: 'user', bn: 'ইউজার', ar: 'مستخدم' },
};
const GROUPS: Record<string, T3> = {
  Website: { en: 'Website', bn: 'ওয়েবসাইট', ar: 'الموقع' },
  'Accounts system': { en: 'Accounts system', bn: 'হিসাব সিস্টেম', ar: 'نظام الحسابات' },
  'Telephone (IP-PBX)': { en: 'Telephone (IP-PBX)', bn: 'টেলিফোন (IP-PBX)', ar: 'الهاتف (IP-PBX)' },
  'Social & security': { en: 'Social & security', bn: 'সোশ্যাল ও নিরাপত্তা', ar: 'التواصل والأمان' },
  'Admin & IT': { en: 'Admin & IT', bn: 'অ্যাডমিন ও আইটি', ar: 'الإدارة والتقنية' },
  Design: { en: 'Design', bn: 'ডিজাইন', ar: 'التصميم' },
  Hosting: { en: 'Hosting', bn: 'হোস্টিং', ar: 'الاستضافة' },
  'Tools & AI subscriptions': { en: 'Tools & AI subscriptions', bn: 'টুলস ও AI সাবস্ক্রিপশন', ar: 'الأدوات واشتراكات الذكاء الاصطناعي' },
  Domain: { en: 'Domain', bn: 'ডোমেইন', ar: 'النطاق' },
};

/** Text in the document's own script only (a Bangla name is never printed on an Arabic document). */
const SCRIPT: Record<DocLang, RegExp> = { en: /[A-Za-z]/, bn: /[\u0980-\u09FF]/, ar: /[\u0600-\u06FF]/ };
const inLang = (lang: DocLang, alt: string | undefined, en: string | undefined) => (lang !== 'en' && alt && SCRIPT[lang].test(alt) ? alt : en);

const bnDigits = (s: string) => s.replace(/\d/g, d => '০১২৩৪৫৬৭৮৯'[Number(d)]);
const LOCALE: Record<DocLang, string> = { en: 'en-GB', bn: 'bn-BD', ar: 'ar-QA-u-nu-latn' };
const fmtDateIn = (lang: DocLang, ymd?: string | null) => (ymd ? new Intl.DateTimeFormat(LOCALE[lang], { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${ymd.slice(0, 10)}T00:00:00Z`)) : '—');

const Waves = () => (
  <svg className="waves" viewBox="0 0 800 60" preserveAspectRatio="none" aria-hidden>
    <path d="M0 40 C 150 10, 300 60, 450 32 S 700 10, 800 30" stroke="#fff" strokeWidth="1.2" fill="none" />
    <path d="M0 52 C 180 25, 320 70, 480 44 S 690 26, 800 44" stroke="#f5d0fe" strokeWidth="1" fill="none" />
    <path d="M0 58 C 200 42, 360 76, 520 54 S 700 40, 800 56" stroke="#fde68a" strokeWidth=".8" fill="none" />
  </svg>
);

export type DocView = { kind: 'invoice' | 'quotation' } | { kind: 'receipt'; payment: Payment };
type Props = { doc: BillingDoc; cfg: BillingConfig; view?: DocView; viewUrl?: string; verifyUrl?: string };

/** Everything that goes on the pages, as separate pieces the paginator can place. */
const usePieces = ({ doc, cfg, view, verifyUrl }: Props) => {
  const v: DocView = view || { kind: doc.kind };
  const print = printOf(doc);
  const lang = primaryLang(print);
  /** Bilingual documents: Bangla or Arabic printed under the English item texts and terms. */
  const second = secondLang(print);
  const tr = (x: T3) => x[lang];
  const n = (s: string) => (lang === 'bn' ? bnDigits(s) : s);
  const fmtDate = (ymd?: string | null) => fmtDateIn(lang, ymd);
  const cur: Currency = currencyOf(doc.currency, cfg.currencies);
  const bdt = currencyOf('BDT', cfg.currencies);
  const t = computeTotals(doc, cfg.currencies);
  const fmt = (x: number, cc: Currency = cur) => money(x, cc, { bn: lang === 'bn' });
  const amt = (x: number) => formatAmount(x, cur, { bn: lang === 'bn' });
  const c = cfg.company;
  const co = {
    name: lang === 'bn' ? inLang('bn', c.nameAlt, c.name)! : lang === 'ar' ? inLang('ar', c.nameAr, c.name)! : c.name,
    tagline: lang === 'bn' ? inLang('bn', c.taglineAlt, c.tagline)! : lang === 'ar' ? inLang('ar', c.taglineAr, c.tagline)! : c.tagline,
    address: lang === 'bn' ? c.addressAlt || c.address : lang === 'ar' ? c.addressAr || c.address : c.address,
    footer: lang === 'bn' ? cfg.footerBn || cfg.footer : lang === 'ar' ? cfg.footerAr || cfg.footer : cfg.footer,
  };
  const receipt = v.kind === 'receipt' ? v.payment : null;
  const kind = v.kind;
  const stamp = receipt ? STAMP[receipt.amount < 0 ? 'receipt:refund' : 'receipt:paid'] : STAMP[`${doc.kind}:${doc.status}`];
  // Arabic words exist for riyals only; any other currency falls back to English words rather than an empty box.
  const words = amountInWords(receipt ? receipt.amount : t.total, cur, lang) || amountInWords(receipt ? receipt.amount : t.total, cur, 'en');
  const qr = cfg.qrs[0];
  // Bank details typed in billing, then the payment accounts from Settings → Payments (bKash, Nagad … marked for invoices).
  const acct = [...labelRows(cfg.bankDetails), ...(cfg.accounts || []).filter(x => !labelRows(cfg.bankDetails).some(r => r.v === x.account)).map(x => ({ k: x.label, v: x.account }))];
  const scope = (doc.scope || '').split('\n').map(l => l.replace(/^[-•*]\s*/, '').trim()).filter(Boolean);
  const timeline = labelRows(doc.timeline);
  const pkgs = doc.kind === 'quotation' && !receipt ? packageTotals(doc, cfg.currencies) : [];
  const active = pkgs.length ? activePackage(doc) : null;
  // Optional add-ons the client has not taken: chosen ones are ordinary lines of the order.
  const optional = doc.lines.map((l, i) => ({ l, i })).filter(x => x.l.optional && !t.lines[x.i].included);
  const stages = stagePlan(doc.schedule, t.total, doc.kind === 'invoice' ? t.paid : 0);
  const upfront = upfrontAmount(doc, t);
  const dueNow = doc.kind === 'invoice' ? dueNowAmount(doc, t) : Math.max(0, t.balance);
  const pkgNames = (id: string) => pkgs.filter(x => x.pkg.lineIds.includes(id)).map(x => inLang(lang, x.pkg.nameAlt, x.pkg.name)!);
  const lineTitle = (l: BillingDoc['lines'][number]) => inLang(lang, l.titleAlt, l.title)!;
  const lineDetail = (l: BillingDoc['lines'][number]) => inLang(lang, l.detailAlt, l.detail);
  /** The second-language text of a bilingual document (only when it is really written in that script). */
  const secondText = (alt: string | undefined) => (second && alt && SCRIPT[second].test(alt) ? alt : '');
  const Second = ({ text, cls = '' }: { text?: string; cls?: string }) => {
    const x = secondText(text);
    return x ? <div className={`alt-text ${cls}`} lang={second!} dir={second === 'ar' ? 'rtl' : undefined}>{x}</div> : null;
  };
  const unitOf = (u: string, qty: number) => { const k = UNITS[u.toLowerCase()]; return k ? (lang === 'en' && qty !== 1 ? `${k.en}s` : k[lang]) : u; };
  // The owner's own category names (Catalog → categories) first, then the built-in groups
  const groupOf = (g: string) => { const own = cfg.categories?.find(x => x.name.en === g); return (own && lang !== 'en' && own.name[lang]?.trim()) || GROUPS[g]?.[lang] || g; };
  const upTo = receipt ? doc.payments.findIndex(p => p.id === receipt.id) : -1;
  const paidBefore = receipt ? doc.payments.slice(0, upTo < 0 ? doc.payments.length : upTo + 1).reduce((s, p) => s + p.amount, 0) : 0;
  const docNo = receipt ? receipt.number : doc.number || tr(STAMP['invoice:draft'].t);
  const method = (label: string) => inLang(lang, cfg.methods.find(x => x.label === label)?.labelAlt, label)!;

  const header = (
    <>
      <header className="hdr">
        <Waves />
        <div className="brand">
          <div className="mark">{c.logo || cfg.brandLogo ? <img src={c.logo || cfg.brandLogo} alt="" /> : c.initials}</div>
          <div><div className="name">{co.name}</div><div className="tag">{co.tagline}</div></div>
        </div>
        <div className="title"><div className="doc-title">{tr(L[kind])}</div></div>
        <div className="meta">
          <div><span>{tr(kind === 'receipt' ? L.receiptNo : kind === 'quotation' ? L.quoteNo : L.invoiceNo)}</span><b>{n(docNo)}</b></div>
          <div><span>{tr(L.date)}</span><b>{fmtDate(receipt ? receipt.paidAt : doc.issueDate)}</b></div>
          {receipt ? <div><span>{tr(L.forInvoice)}</span><b>{n(doc.number || '')}</b></div>
            : <div><span>{tr(doc.kind === 'quotation' ? L.valid : L.due)}</span><b>{fmtDate(doc.dueDate)}</b></div>}
        </div>
      </header>
      <div className="band" />
    </>
  );
  const contHeader = (
    <>
      <header className="hdr-cont">
        <span className="cname">{co.name}</span>
        <span className="ctitle">{tr(L[kind])} · {n(docNo)} <i>({tr(L.continued)})</i></span>
      </header>
      <div className="band" />
    </>
  );
  const footer = (page: number, pages: number) => (
    <footer className="foot">
      <span><b>{co.name}</b> · {co.footer}</span>
      <span className="thanks">{tr(L.thanks)}</span>
      <span className="pg">{pages > 1 ? `${tr(L.page)} ${n(String(page))} ${tr(L.of)} ${n(String(pages))}` : [c.website, c.phone].filter(Boolean).map(x => n(x)).join(' · ')}</span>
    </footer>
  );

  const intro = (
    <>
      {stamp && <div className={`stamp ${stamp.cls}`}>{tr(stamp.t)}</div>}
      <div className="row">
        <section className="card">
          <h4>{tr(L.from)}</h4>
          <div className="kv">
            <span>{tr(L.name)}</span><b>{co.name}</b>
            {c.phone && <><span>{tr(L.phone)}</span><span className="num">{n(c.phone)}</span></>}
            {c.email && <><span>{tr(L.email)}</span><span>{c.email}</span></>}
            {co.address && <><span>{tr(L.address)}</span><span>{co.address}</span></>}
          </div>
        </section>
        <section className="card">
          <h4>{tr(receipt ? L.receivedFrom : L.billTo)}</h4>
          <div className="kv">
            <span>{tr(L.name)}</span><b>{doc.client.name}</b>
            {doc.client.company && <><span>{tr(L.company)}</span><span>{doc.client.company}</span></>}
            {doc.client.phone && <><span>{tr(L.phone)}</span><span className="num">{n(doc.client.phone)}</span></>}
            {doc.client.email && <><span>{tr(L.email)}</span><span>{doc.client.email}</span></>}
            {(doc.client.address || doc.client.country) && <><span>{tr(L.address)}</span><span>{[doc.client.address, doc.client.country].filter(Boolean).join(', ')}</span></>}
          </div>
        </section>
      </div>
      {!receipt && (doc.project?.title || doc.project?.ref || doc.project?.period || cur.code !== 'BDT') && (
        <div className="strip">
          {doc.project?.title && <div><span>{tr(L.project)}</span>{doc.project.title}</div>}
          {doc.project?.ref && <div><span>{tr(L.ref)}</span>{n(doc.project.ref)}</div>}
          {doc.project?.period && <div><span>{tr(L.period)}</span>{doc.project.period}</div>}
          <div><span>{tr(L.currency)}</span>{cur.code} · {cur.name[lang] || cur.name.en}</div>
        </div>
      )}
    </>
  );

  const thead = receipt ? (
    <thead><tr><th>{tr(L.forInvoice)}</th><th>{tr(L.method)}</th><th>{tr(L.ref)}</th><th className="r">{tr(L.amount)} ({cur.code})</th></tr></thead>
  ) : (
    <thead><tr><th>#</th><th>{tr(L.desc)}</th><th className="r">{tr(L.qty)}</th><th className="r">{tr(L.unit)} ({cur.code})</th><th className="r">{tr(L.amount)} ({cur.code})</th></tr></thead>
  );

  const rows: React.ReactElement[] = receipt
    ? [<tr key="r"><td><b>{n(doc.number || '')}</b>{doc.project?.title && <div className="idetail">{doc.project.title}</div>}</td><td>{method(receipt.method)}</td><td className="num">{receipt.reference ? n(receipt.reference) : '—'}</td><td className="r amt num">{fmt(receipt.amount)}</td></tr>]
    : doc.lines.map((l, i) => {
      const lc = t.lines[i];
      const unitDoc = l.qty ? Math.round(lc.amount / l.qty) : 0;
      const unitList = l.qty ? Math.round(lc.listAmount / l.qty) : 0;
      const pct = lc.listAmount > 0 && lc.saved > 0 ? Math.round((lc.saved / lc.listAmount) * 100) : 0;
      const detail = lineDetail(l);
      return (
        <tr key={l.id} className={lc.included ? '' : 'excl'}>
          <td className="idx">{n(String(i + 1).padStart(2, '0'))}</td>
          <td>
            <div className="ititle">{lineTitle(l)}</div>
            <Second text={l.titleAlt} cls="ititle-alt" />
            {detail && <div className="idetail">{detail}</div>}
            <Second text={l.detailAlt} cls="idetail-alt" />
            <div className="chips">
              {l.category && <span className="chip">{groupOf(l.category)}</span>}
              {l.promo && <span className="chip save">{l.promo}</span>}
              {l.optional && !lc.included && <span className="chip opt">{tr(L.optional)}</span>}
              {l.upfront && lc.included && <span className="chip upfront">{tr(L.upfront)}</span>}
              {pkgs.length > 0 && pkgNames(l.id).length > 0 && <span className="chip pkg">{pkgNames(l.id).join(' · ')}</span>}
              {lc.converted && <span className="chip fx">{money(lc.converted.foreign, lc.converted.from, { bn: lang === 'bn' })} × {n(String(lc.converted.rate))}{lc.converted.fee ? ` + ${n(String(lc.converted.fee))}% ${tr(L.cardFee)}` : ''}</span>}
              {lc.saved > 0 && !lc.complimentary && <span className="chip save">−{n(String(pct))}% · {tr(L.save)} {fmt(lc.saved)}</span>}
              {l.renewsOn && <span className="chip renew">↻ {tr(L.renews)} {fmtDate(l.renewsOn)}</span>}
            </div>
          </td>
          <td className="r num">{n(String(l.qty))}{l.unit && <span className="unit">{unitOf(l.unit, l.qty)}</span>}</td>
          <td className="r num">{lc.saved > 0 && <span className="strike">{amt(unitList)}</span>}{amt(unitDoc)}</td>
          <td className="r num">
            {lc.saved > 0 && <span className="strike">{amt(lc.listAmount)}</span>}
            {lc.complimentary ? <span className="free">{tr(L.complimentary)}</span> : <span className="amt">{amt(lc.amount)}</span>}
          </td>
        </tr>
      );
    });

  const termsText = doc.terms || doc.notes || (second && doc.termsAlt) ? (
    <div className="terms-text">
      <h5>{tr(L.terms)}</h5>
      {doc.terms && <p>{doc.terms}</p>}
      {second && doc.termsAlt && <p className="alt-text" lang={second} dir={second === 'ar' ? 'rtl' : undefined}>{doc.termsAlt}</p>}
      {doc.notes && <p style={{ marginTop: '1.2mm' }}>{doc.notes}</p>}
      {doc.fx.note && t.lines.some(l => l.converted) && <p style={{ marginTop: '1.2mm' }}>{tr(L.rate)}: {doc.fx.note}</p>}
    </div>
  ) : null;
  const signBlock = <div className="sign">{c.signature && <img src={c.signature} alt="" />}{tr(L.sign)}</div>;
  const wordsBlock = <div className="words"><div className="label">{tr(L.words)}</div><div>{words}</div></div>;

  /** Blocks after the items, in order. Each stays whole on one page. */
  const blocks: React.ReactElement[] = [];
  if (receipt) {
    blocks.push(
      <div className="rcpt-grid">
        <div>
          {wordsBlock}
          <div className="thanks-box">{tr(L.thanksPay)}{receipt.note && <div className="note">{receipt.note}</div>}</div>
        </div>
        <div className="totals">
          <div><span>{tr(L.received)}</span></div>
          <div><span className="big-amt num">{fmt(receipt.amount)}</span></div>
          <div><span>{tr(L.invTotal)}</span><b className="num">{fmt(t.total)}</b></div>
          <div><span>{tr(L.paidToDate)}</span><b className="num">{fmt(paidBefore)}</b></div>
          <div className={`due ${t.total - paidBefore <= 0 ? 'zero' : ''}`}><span>{tr(L.balance)}</span><span className="num">{fmt(Math.max(0, t.total - paidBefore))}</span></div>
        </div>
      </div>,
      <div className="terms"><div />{signBlock}</div>,
    );
  } else {
    if (pkgs.length) blocks.push(
      <div className="pkgs">
        <h5>{tr(L.packages)}</h5>
        <div className="pkg-row" style={{ gridTemplateColumns: `repeat(${pkgs.length}, 1fr)` }}>
          {pkgs.map(({ pkg, total }) => (
            <div key={pkg.id} className={`pkg ${active?.id === pkg.id ? 'on' : ''}`}>
              {pkg.recommended && <span className="badge">{tr(L.recommended)}</span>}
              <div className="pname">{inLang(lang, pkg.nameAlt, pkg.name)}</div>
              <div className="ptotal num">{fmt(total)}</div>
              {pkg.note && <div className="pnote">{pkg.note}</div>}
              <div className="pcount">{n(String(doc.lines.filter(l => !l.optional && (pkg.lineIds.includes(l.id) || !pkgs.some(x => x.pkg.lineIds.includes(l.id)))).length))}{lang === 'bn' ? '' : ' '}{tr(L.items)}{active?.id === pkg.id ? ` · ${tr(L.inTotal)}` : ''}</div>
            </div>
          ))}
        </div>
      </div>,
    );
    if (optional.length && doc.kind === 'quotation') blocks.push(
      <p className="opt-note">{tr(L.addons)}: {optional.map(({ l, i }) => `${lineTitle(l)} (+${fmt(t.lines[i].amount)})`).join(' · ')} — {tr(L.addonsNote)}</p>,
    );
    // Invoices list every payment so far (date, receipt, method, amount): the client sees what came in and when.
    // In sections of PAY_ROWS, so a long history flows onto the next page instead of being cut off.
    if (doc.kind === 'invoice' && doc.payments.length) for (let from = 0; from < doc.payments.length; from += PAY_ROWS) blocks.push(
      <div className="sched pays">
        <h5>{tr(L.payments)}{from > 0 ? ` (${tr(L.continued)})` : ''}</h5>
        <table><tbody>
          {doc.payments.slice(from, from + PAY_ROWS).map(p => (
            <tr key={p.id} className={p.amount < 0 ? 'refund' : 'paid'}>
              <td className="when">{fmtDate(p.paidAt)}</td>
              <td className="num">{n(p.number)}</td>
              <td>{p.amount < 0 ? tr(L.refund) : method(p.method)}{p.reference ? <span className="when"> · {n(p.reference)}</span> : null}</td>
              <td className="r num"><b>{fmt(p.amount)}</b></td>
            </tr>
          ))}
        </tbody></table>
      </div>,
    );
    if (scope.length || timeline.length) blocks.push(
      <div className={`plan ${scope.length && timeline.length ? 'two' : ''}`}>
        {scope.length > 0 && <section><h5>{tr(L.scope)}</h5><ul>{scope.map((x, i) => <li key={i}>{x}</li>)}</ul></section>}
        {timeline.length > 0 && <section><h5>{tr(L.timeline)}</h5><ol className="tl">{timeline.map((r, i) => <li key={i}><span className="dot">{n(String(i + 1))}</span>{r.k ? <><b>{r.k}</b><span>{r.v}</span></> : <b>{r.v}</b>}</li>)}</ol></section>}
      </div>,
    );
    if (stages.rows.length) blocks.push(
      <div className="sched">
        <h5>{tr(L.plan)}</h5>
        <table><tbody>
          {stages.rows.map((r, i) => (
            <tr key={r.stage.id} className={r.paid ? 'paid' : stages.next === r && doc.kind === 'invoice' ? 'next' : ''}>
              <td className="dot">{n(String(i + 1))}</td>
              <td><b>{inLang(lang, r.stage.labelAlt, r.stage.label)}</b></td>
              <td className="r num">{n(String(r.stage.percent))}%</td>
              <td className="r num"><b>{fmt(r.amount)}</b></td>
              <td className="r when">{r.stage.when || ''}</td>
              {doc.kind === 'invoice' && <td className="r st">{r.paid ? tr(L.paidMark) : r.covered > 0 ? `${tr(L.paid)} ${fmt(r.covered)}` : stages.next === r ? tr(L.dueNow) : ''}</td>}
            </tr>
          ))}
        </tbody></table>
      </div>,
    );
    blocks.push(
      <div className="bottom">
        <div>{wordsBlock}{upfront > 0 && t.balance > 0 && <p className="upfront-note">{tr(L.upfrontNote)}</p>}{termsText}</div>
        <div className="totals">
          <div><span>{tr(L.subtotal)}</span><span className="num">{fmt(t.subtotal)}</span></div>
          {t.lineSavings > 0 && <div className="save"><span>{tr(L.saved)}</span><span className="num">{fmt(t.lineSavings)}</span></div>}
          {t.discount > 0 && <div><span>{tr(L.discount)}{doc.discount.type === 'percent' ? ` ${n(String(doc.discount.value))}%` : ''}</span><span className="num">−{fmt(t.discount)}</span></div>}
          {doc.tax.rate > 0 && <div><span>{doc.tax.label} {n(String(doc.tax.rate))}%</span><span className="num">{fmt(t.tax)}</span></div>}
          <div className="grand"><span>{tr(L.total)}{active ? ` · ${inLang(lang, active.nameAlt, active.name)}` : ''}</span><span className="num">{fmt(t.total)}</span></div>
          {doc.showBdt && t.bdtTotal !== null && <div className="equiv"><span>≈ {tr(L.inBdt)} @ {n(String(doc.fx.rates[cur.code]))}</span><b className="num">{money(t.bdtTotal, bdt, { bn: lang === 'bn' })}</b></div>}
          {doc.kind === 'invoice' && <>
            <div><span>{tr(L.paid)}</span><span className="num">{fmt(t.paid)}</span></div>
            <div className={`due ${t.balance <= 0 ? 'zero' : ''}`}><span>{tr(L.balance)}</span><span className="num">{fmt(Math.max(0, t.balance))}</span></div>
            {dueNow > 0 && dueNow < t.balance && <div className="due now"><span>{tr(L.dueNow)}</span><span className="num">{fmt(dueNow)}</span></div>}
          </>}
          {doc.kind === 'quotation' && upfront > 0 && upfront < t.total && <div className="upfront-due"><span>{tr(L.upfrontDue)}</span><span className="num">{fmt(upfront)}</span></div>}
          {doc.kind === 'quotation' && doc.acceptance && <div className="accepted-by"><span>{tr(L.accepted)}</span><b>{doc.acceptance.name} · {fmtDate(doc.acceptance.at)}</b></div>}
        </div>
      </div>,
    );
    // Nothing left to pay (paid in full, or void): no "Pay ৳0.00" box, only the signature.
    if (doc.kind === 'invoice' && t.balance > 0 && doc.status !== 'void') blocks.push(
      <div className="pay">
        {qr && <div className="qr"><img src={qr.image} alt="Bangla QR" />{qr.caption && <span>{qr.caption}</span>}</div>}
        <div className="pay-acct">
          <div className="label">{tr(L.payment)}</div>
          {qr && <div className="pay-title">{tr(L.payQr)}</div>}
          {acct.length > 0 && <div className="acct-grid">{acct.map((r, i) => r.k ? <React.Fragment key={i}><span>{r.k}</span><b>{r.v}</b></React.Fragment> : <b key={i} style={{ gridColumn: '1 / -1' }}>{r.v}</b>)}</div>}
        </div>
        <div className="pay-side">
          <ol className="steps">
            {qr && <li>{tr(L.step1)}</li>}
            <li>{tr(L.step2)} <b className="num">{fmt(dueNow)}</b></li>
            <li>{tr(L.step3)}: <b>{n(doc.number || '')}</b></li>
          </ol>
          {verifyUrl && <div className="note">{tr(L.verify)} <b>{verifyUrl}</b></div>}
          {signBlock}
        </div>
      </div>,
    );
    else blocks.push(<div className="terms"><div />{signBlock}</div>);
  }

  const cls = `ab-doc lang-${lang}${second ? ` bi bi-${second}` : ''}`;
  return { header, contHeader, footer, intro, thead, rows, blocks, cls, dir: lang === 'ar' ? 'rtl' as const : 'ltr' as const };
};

/** Payment rows per block of the "Payments received" list (each block stays whole on one page). */
const PAY_ROWS = 10;

type Layout = { rows: number[]; blocks: number[] }[];
const PAGE_H = 1123; // 297 mm at 96 dpi
const SAFETY = 10;

/** Splits rows and blocks over A4 pages from the measured heights. */
const paginate = (m: { hdr: number; cont: number; foot: number; pad: number; intro: number; tableTop: number; thead: number; tableTail: number; rows: number[]; blocks: number[] }): Layout => {
  const avail = PAGE_H - m.foot - m.pad - SAFETY;
  const pages: Layout = [{ rows: [], blocks: [] }];
  let used = m.hdr + m.intro + m.thead;
  let page = pages[0];
  const newPage = (withTable: boolean) => {
    page = { rows: [], blocks: [] };
    pages.push(page);
    used = m.cont + (withTable ? m.tableTop + m.thead : 0);
  };
  m.rows.forEach((h, i) => {
    if (used + h > avail && page.rows.length) newPage(true);
    page.rows.push(i);
    used += h;
  });
  used += m.tableTail;
  m.blocks.forEach((h, i) => {
    if (used + h > avail && (page.rows.length || page.blocks.length)) newPage(false);
    page.blocks.push(i);
    used += h;
  });
  return pages;
};

export const DocumentA4 = (props: Props) => {
  const pc = usePieces(props);
  const measure = useRef<HTMLDivElement>(null);
  const [layout, setLayout] = useState<Layout | null>(null);
  const [host] = useState(() => (typeof document !== 'undefined' ? document.body : null));

  // Re-measure whenever the content changes (and once the fonts are in)
  const key = useMemo(() => JSON.stringify([props.doc, props.view, props.cfg.company, props.cfg.qrs, props.cfg.bankDetails]), [props.doc, props.view, props.cfg]);
  useLayoutEffect(() => {
    let alive = true;
    const run = () => {
      const root = measure.current;
      if (!root || !alive) return;
      const q = (k: string) => root.querySelector<HTMLElement>(`[data-m="${k}"]`)!;
      const top = (el: HTMLElement) => el.getBoundingClientRect().top;
      const table = q('table');
      const thead = table.querySelector('thead') as HTMLElement;
      const trs = Array.from(table.querySelectorAll(':scope > tbody > tr')) as HTMLElement[];
      const blocks = Array.from(root.querySelectorAll<HTMLElement>('[data-m^="b"]'));
      const end = q('end');
      const after = blocks[0] || end;
      const rows = trs.map(r => r.getBoundingClientRect().height);
      const tableTop = parseFloat(getComputedStyle(table).marginTop) || 0;
      const m = {
        hdr: q('hdr').getBoundingClientRect().height,
        cont: q('cont').getBoundingClientRect().height,
        foot: q('foot').getBoundingClientRect().height + (parseFloat(getComputedStyle(q('foot').firstElementChild as HTMLElement).marginTop) || 0),
        pad: parseFloat(getComputedStyle(q('wrap')).paddingTop) || 0,
        intro: top(table) - top(q('intro')),
        tableTop,
        thead: thead.getBoundingClientRect().height,
        tableTail: top(after) - top(table) - thead.getBoundingClientRect().height - rows.reduce((s, h) => s + h, 0),
        rows,
        blocks: blocks.map((b, i) => top(blocks[i + 1] || end) - top(b)),
      };
      const next = paginate(m);
      setLayout(prev => (JSON.stringify(prev) === JSON.stringify(next) ? prev : next));
    };
    run();
    (document as any).fonts?.ready?.then(run).catch(() => {});
    return () => { alive = false; };
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps

  const measureTree = host && createPortal(
    <div ref={measure} aria-hidden style={{ position: 'fixed', left: -20000, top: 0, width: 794, visibility: 'hidden', pointerEvents: 'none' }}>
      <article className={`${pc.cls} measuring`} dir={pc.dir}>
        <div data-m="hdr">{pc.header}</div>
        <div data-m="cont">{pc.contHeader}</div>
        <div className="wrap" data-m="wrap">
          <div data-m="intro">{pc.intro}</div>
          <table className="items" data-m="table">{pc.thead}<tbody>{pc.rows}</tbody></table>
          {pc.blocks.map((b, i) => <div key={i} data-m={`b${i}`}>{b}</div>)}
          <div data-m="end" />
        </div>
        <div data-m="foot">{pc.footer(1, 2)}</div>
      </article>
    </div>,
    host,
  );

  const pages: Layout = layout && layout.reduce((s, p) => s + p.rows.length, 0) === pc.rows.length && layout.reduce((s, p) => s + p.blocks.length, 0) === pc.blocks.length
    ? layout
    : [{ rows: pc.rows.map((_, i) => i), blocks: pc.blocks.map((_, i) => i) }];

  return (
    <div className="ab-pages">
      {measureTree}
      {pages.map((pg, i) => (
        <article key={i} className={`${pc.cls} ${pages.length > 1 ? 'page' : ''}`} dir={pc.dir}>
          {i === 0 ? pc.header : pc.contHeader}
          <div className="wrap">
            {i === 0 && pc.intro}
            {pg.rows.length > 0 && <table className="items">{pc.thead}<tbody>{pg.rows.map(r => pc.rows[r])}</tbody></table>}
            {pg.blocks.map(b => <React.Fragment key={b}>{pc.blocks[b]}</React.Fragment>)}
          </div>
          {pc.footer(i + 1, pages.length)}
        </article>
      ))}
    </div>
  );
};
