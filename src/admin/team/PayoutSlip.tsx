import React from 'react';
import { currencyOf, money, type BillingConfig } from '../../../shared/billing';
import { roleName, type MonthPay, type Payout, type Role, type TeamLang } from '../../../shared/team';
import '../../billing/document.css';

/**
 * Payout slip (A4), in the billing documents' look (src/billing/document.css): who was paid, for which month,
 * how the month's pay is made up, this payment, what was paid before it and what is still due. Printed with the
 * billing print helper ("Save as PDF" in the print dialog). Labels print in the chosen language.
 */
export type SlipData = {
  payout: Payout;
  member: { name: string; phone: string; email: string; role: string; photo: string };
  pay: MonthPay | null;
  tasks: { title: string; amount: number; currency: string; doneAt: string }[];
  paidBefore: number;
  company: BillingConfig['company'];
  brandLogo?: string;
  roles: Role[];
};

type T3 = Record<TeamLang, string>;
const L: Record<string, T3> = {
  title: { en: 'PAYOUT SLIP', bn: 'পরিশোধ স্লিপ', ar: 'إيصال صرف' },
  no: { en: 'Slip no', bn: 'স্লিপ নং', ar: 'رقم الإيصال' },
  date: { en: 'Date', bn: 'তারিখ', ar: 'التاريخ' },
  period: { en: 'For', bn: 'মাস', ar: 'عن شهر' },
  paidTo: { en: 'Paid to', bn: 'যাঁকে পরিশোধ', ar: 'صُرف إلى' },
  paidBy: { en: 'Paid by', bn: 'পরিশোধকারী', ar: 'صُرف من' },
  name: { en: 'Name', bn: 'নাম', ar: 'الاسم' },
  role: { en: 'Role', bn: 'দায়িত্ব', ar: 'الدور' },
  phone: { en: 'Phone', bn: 'ফোন', ar: 'الهاتف' },
  method: { en: 'Method', bn: 'মাধ্যম', ar: 'الطريقة' },
  ref: { en: 'Reference', bn: 'রেফারেন্স', ar: 'المرجع' },
  breakdown: { en: 'This month’s pay', bn: 'এই মাসের পাওনা', ar: 'مستحقات الشهر' },
  item: { en: 'Description', bn: 'বিবরণ', ar: 'البيان' },
  amount: { en: 'Amount', bn: 'পরিমাণ', ar: 'المبلغ' },
  salary: { en: 'Monthly salary', bn: 'মাসিক বেতন', ar: 'الراتب الشهري' },
  tasks: { en: 'Tasks done', bn: 'সম্পন্ন কাজ', ar: 'مهام منجزة' },
  hours: { en: 'Hours worked', bn: 'কাজের ঘণ্টা', ar: 'ساعات العمل' },
  commission: { en: 'Commission', bn: 'কমিশন', ar: 'عمولة' },
  owed: { en: 'Total for the month', bn: 'মাসের মোট পাওনা', ar: 'إجمالي الشهر' },
  before: { en: 'Paid before', bn: 'আগে পরিশোধ', ar: 'مدفوع سابقاً' },
  this: { en: 'This payment', bn: 'এই পরিশোধ', ar: 'هذه الدفعة' },
  left: { en: 'Still due', bn: 'বাকি', ar: 'المتبقي' },
  over: { en: 'Paid in advance', bn: 'অগ্রিম পরিশোধ', ar: 'مدفوع مقدماً' },
  note: { en: 'Note', bn: 'নোট', ar: 'ملاحظة' },
  sign: { en: 'Received by', bn: 'গ্রহণকারী', ar: 'المستلم' },
  signBy: { en: 'Authorised signature', bn: 'অনুমোদিত স্বাক্ষর', ar: 'التوقيع المعتمد' },
  thanks: { en: 'Thank you for your work', bn: 'আপনার কাজের জন্য ধন্যবাদ', ar: 'شكراً على عملك' },
  noBreakdown: { en: 'Payment as agreed.', bn: 'চুক্তি অনুযায়ী পরিশোধ।', ar: 'دفعة حسب الاتفاق.' },
};
/** 90 minutes → "1.5". */
export const hoursText = (minutes: number) => String(Math.round((minutes / 60) * 100) / 100);
const LOCALE: Record<TeamLang, string> = { en: 'en-GB', bn: 'bn-BD-u-nu-latn', ar: 'ar-u-nu-latn' };

export const PayoutSlip = ({ d, lang, cfg }: { d: SlipData; lang: TeamLang; cfg?: BillingConfig | null }) => {
  const tr = (k: keyof typeof L) => L[k][lang];
  const cls = lang === 'en' ? '' : lang;
  const p = d.payout;
  const cur = (code: string) => currencyOf(code, cfg?.currencies);
  const m = (minor: number, code = p.currency) => money(minor, cur(code));
  const day = (ymd: string) => new Intl.DateTimeFormat(LOCALE[lang], { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${ymd}T00:00:00Z`));
  const month = new Intl.DateTimeFormat(LOCALE[lang], { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${p.period}-01T00:00:00Z`));
  const c = d.company;
  const coName = lang === 'bn' ? c.nameAlt || c.name : lang === 'ar' ? c.nameAr || c.name : c.name;
  const pay = d.pay;
  // Lines in this payout's currency (other currencies are paid on their own slips)
  const rows: [string, number][] = [];
  if (pay) {
    if (pay.salary[p.currency]) rows.push([tr('salary'), pay.salary[p.currency]]);
    for (const tk of d.tasks.filter(x => x.currency === p.currency)) rows.push([`${tr('tasks')}: ${tk.title}`, tk.amount]);
    if (pay.hours.amounts[p.currency]) rows.push([`${tr('hours')}: ${hoursText(pay.hours.minutes)} h`, pay.hours.amounts[p.currency]]);
    for (const cm of pay.commissions.filter(x => x.currency === p.currency && x.amount)) rows.push([`${tr('commission')}: ${cm.pct}% × ${m(cm.base, cm.currency)}${cm.invoiceRef ? ` (${cm.invoiceRef})` : ''}`, cm.amount]);
  }
  const owed = pay?.total[p.currency] || 0;
  const left = owed - d.paidBefore - p.amount;
  const role = d.member.role ? roleName(d.roles, d.member.role, lang) : '';
  return (
    <div className="ab-doc">
      <header className="hdr">
        <div className="brand">
          <div className="mark">{c.logo || d.brandLogo ? <img src={c.logo || d.brandLogo} alt="" /> : c.initials}</div>
          <div><div className="name">{coName}</div><div className="tag">{c.tagline}</div></div>
        </div>
        <div className="title"><div className={`doc-title ${cls}`}>{tr('title')}</div></div>
        <div className="meta">
          <div><span className={cls}>{tr('no')}</span><b>{p.number}</b></div>
          <div><span className={cls}>{tr('date')}</span><b className={cls}>{day(p.date)}</b></div>
          <div><span className={cls}>{tr('period')}</span><b className={cls}>{month}</b></div>
        </div>
      </header>
      <div className="band" />
      <div className="wrap">
        <div className="row">
          <div className="card">
            <h4><span className={cls}>{tr('paidTo')}</span></h4>
            <div className="kv">
              <span className={cls}>{tr('name')}</span><b>{d.member.name}</b>
              {role && <><span className={cls}>{tr('role')}</span><span className={cls}>{role}</span></>}
              {d.member.phone && <><span className={cls}>{tr('phone')}</span><span>{d.member.phone}</span></>}
            </div>
          </div>
          <div className="card">
            <h4><span className={cls}>{tr('paidBy')}</span></h4>
            <div className="kv">
              <span className={cls}>{tr('name')}</span><b>{coName}</b>
              <span className={cls}>{tr('method')}</span><span>{p.method}</span>
              {p.reference && <><span className={cls}>{tr('ref')}</span><span>{p.reference}</span></>}
            </div>
          </div>
        </div>

        <table className="items">
          <thead><tr><th className={cls}>{tr('item')}</th><th className={`r ${cls}`}>{tr('amount')}</th></tr></thead>
          <tbody>
            {rows.length ? rows.map(([label, amt], i) => <tr key={i}><td className={cls}>{label}</td><td className="r num">{m(amt)}</td></tr>)
              : <tr><td className={cls}>{tr('noBreakdown')}</td><td className="r num">{m(p.amount)}</td></tr>}
          </tbody>
        </table>

        <div className="rcpt-grid">
          <div>
            {p.note && <div className="words"><div className={`label ${cls}`}>{tr('note')}</div><div>{p.note}</div></div>}
            <div className="thanks-box"><div className={`label ${cls}`}>{tr('this')}</div><div className="big-amt">{m(p.amount)}</div><div className={cls}>{tr('thanks')}</div></div>
          </div>
          <div className="totals">
            {rows.length > 0 && <div><span className={cls}>{tr('owed')}</span><b className="num">{m(owed)}</b></div>}
            {d.paidBefore > 0 && <div><span className={cls}>{tr('before')}</span><span className="num">− {m(d.paidBefore)}</span></div>}
            <div className="grand"><span className={cls}>{tr('this')}</span><span className="num">{m(p.amount)}</span></div>
            {rows.length > 0 && <div className={`due ${left <= 0 ? 'zero' : ''}`}><span className={cls}>{left < 0 ? tr('over') : tr('left')}</span><span className="num">{m(Math.abs(left))}</span></div>}
          </div>
        </div>

        <div className="terms">
          <div className="sign" style={{ textAlign: 'center' }}><span className={cls}>{tr('sign')}</span></div>
          <div className="sign">{c.signature && <img src={c.signature} alt="" />}<span className={cls}>{tr('signBy')}</span></div>
        </div>
      </div>
      <footer className="foot">
        <span><b>{coName}</b></span>
        <span className={`thanks ${cls}`}>{tr('thanks')}</span>
        <span>{[c.website, c.phone].filter(Boolean).join(' · ')}</span>
      </footer>
    </div>
  );
};
