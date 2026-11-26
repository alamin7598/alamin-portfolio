import React from 'react';
import {
  amountInWords, computeTotals, currencyOf, formatAmount, labelRows, money,
  type BillingConfig, type BillingDoc, type Currency, type LangAlt, type Payment,
} from '../../shared/billing';
import './document.css';

/** Labels: English + the document's second language (Bangla or Arabic). */
const L: Record<string, { en: string; bn: string; ar: string }> = {
  invoice: { en: 'INVOICE', bn: 'ইনভয়েস', ar: 'فاتورة' },
  quotation: { en: 'QUOTATION', bn: 'কোটেশন', ar: 'عرض سعر' },
  receipt: { en: 'RECEIPT', bn: 'রসিদ', ar: 'إيصال استلام' },
  no: { en: 'No', bn: 'নম্বর', ar: 'رقم' },
  date: { en: 'Date', bn: 'তারিখ', ar: 'التاريخ' },
  due: { en: 'Due', bn: 'পরিশোধের তারিখ', ar: 'الاستحقاق' },
  valid: { en: 'Valid until', bn: 'মেয়াদ', ar: 'صالح حتى' },
  forInvoice: { en: 'Invoice', bn: 'ইনভয়েস', ar: 'الفاتورة' },
  from: { en: 'From', bn: 'প্রেরক', ar: 'من' },
  billTo: { en: 'Bill to', bn: 'প্রাপক', ar: 'فاتورة إلى' },
  receivedFrom: { en: 'Received from', bn: 'প্রদানকারী', ar: 'استلمنا من' },
  name: { en: 'Name', bn: 'নাম', ar: 'الاسم' },
  company: { en: 'Company', bn: 'প্রতিষ্ঠান', ar: 'الشركة' },
  phone: { en: 'Phone', bn: 'ফোন', ar: 'الهاتف' },
  email: { en: 'Email', bn: 'ইমেইল', ar: 'البريد' },
  address: { en: 'Address', bn: 'ঠিকানা', ar: 'العنوان' },
  web: { en: 'Website', bn: 'ওয়েবসাইট', ar: 'الموقع' },
  project: { en: 'Project', bn: 'প্রজেক্ট', ar: 'المشروع' },
  ref: { en: 'Reference', bn: 'রেফারেন্স', ar: 'المرجع' },
  period: { en: 'Period', bn: 'সময়কাল', ar: 'المدة' },
  currency: { en: 'Currency', bn: 'মুদ্রা', ar: 'العملة' },
  desc: { en: 'Description', bn: 'বিবরণ', ar: 'الوصف' },
  qty: { en: 'Qty', bn: 'পরিমাণ', ar: 'الكمية' },
  unit: { en: 'Unit price', bn: 'একক মূল্য', ar: 'سعر الوحدة' },
  amount: { en: 'Amount', bn: 'মোট', ar: 'المبلغ' },
  words: { en: 'Amount in words', bn: 'কথায়', ar: 'المبلغ كتابةً' },
  payment: { en: 'Payment', bn: 'পেমেন্ট', ar: 'طريقة الدفع' },
  subtotal: { en: 'Subtotal', bn: 'উপমোট', ar: 'المجموع' },
  saved: { en: 'You save', bn: 'আপনার সাশ্রয়', ar: 'وفّرت' },
  discount: { en: 'Discount', bn: 'ছাড়', ar: 'الخصم' },
  total: { en: 'Total', bn: 'সর্বমোট', ar: 'الإجمالي' },
  paid: { en: 'Paid', bn: 'পরিশোধিত', ar: 'المدفوع' },
  balance: { en: 'Balance due', bn: 'বাকি', ar: 'المتبقي' },
  terms: { en: 'Terms', bn: 'শর্তাবলি', ar: 'الشروط' },
  notes: { en: 'Notes', bn: 'নোট', ar: 'ملاحظات' },
  sign: { en: 'Authorised signature', bn: 'অনুমোদিত স্বাক্ষর', ar: 'التوقيع المعتمد' },
  thanks: { en: 'Thank you', bn: 'ধন্যবাদ', ar: 'شكراً لتعاملكم معنا' },
  complimentary: { en: 'Complimentary', bn: 'ফ্রি', ar: 'مجاناً' },
  method: { en: 'Method', bn: 'মাধ্যম', ar: 'الطريقة' },
  reference: { en: 'Reference', bn: 'রেফারেন্স', ar: 'المرجع' },
  received: { en: 'Amount received', bn: 'প্রাপ্ত অঙ্ক', ar: 'المبلغ المستلم' },
  invTotal: { en: 'Invoice total', bn: 'ইনভয়েসের মোট', ar: 'إجمالي الفاتورة' },
  paidToDate: { en: 'Paid to date', bn: 'এ পর্যন্ত পরিশোধ', ar: 'المدفوع حتى الآن' },
  scan: { en: 'Scan to view online', bn: 'স্ক্যান করে অনলাইনে দেখুন', ar: 'امسح لعرض المستند' },
  scope: { en: 'Scope of work', bn: 'কাজের পরিধি', ar: 'نطاق العمل' },
  timeline: { en: 'Timeline', bn: 'সময়সূচি', ar: 'الجدول الزمني' },
};

const STAMP: Record<string, { cls: string; key: { en: string; bn: string; ar: string } }> = {
  'invoice:draft': { cls: 'neutral', key: { en: 'DRAFT', bn: 'খসড়া', ar: 'مسودة' } },
  'invoice:issued': { cls: 'unpaid', key: { en: 'UNPAID', bn: 'অপরিশোধিত', ar: 'غير مدفوعة' } },
  'invoice:partially_paid': { cls: 'partial', key: { en: 'PARTLY PAID', bn: 'আংশিক পরিশোধিত', ar: 'مدفوعة جزئياً' } },
  'invoice:paid': { cls: 'paid', key: { en: 'PAID', bn: 'পরিশোধিত', ar: 'مدفوعة' } },
  'invoice:void': { cls: 'neutral', key: { en: 'VOID', bn: 'বাতিল', ar: 'ملغاة' } },
  'quotation:draft': { cls: 'neutral', key: { en: 'DRAFT', bn: 'খসড়া', ar: 'مسودة' } },
  'quotation:sent': { cls: 'info', key: { en: 'QUOTATION', bn: 'কোটেশন', ar: 'عرض سعر' } },
  'quotation:accepted': { cls: 'paid', key: { en: 'ACCEPTED', bn: 'গৃহীত', ar: 'مقبول' } },
  'quotation:converted': { cls: 'paid', key: { en: 'ACCEPTED', bn: 'গৃহীত', ar: 'مقبول' } },
  'quotation:rejected': { cls: 'neutral', key: { en: 'DECLINED', bn: 'প্রত্যাখ্যাত', ar: 'مرفوض' } },
  'receipt:paid': { cls: 'paid', key: { en: 'PAID', bn: 'পরিশোধিত', ar: 'مدفوع' } },
  'receipt:refund': { cls: 'refund', key: { en: 'REFUND', bn: 'ফেরত', ar: 'مسترد' } },
};

const bnDigits = (s: string) => s.replace(/\d/g, d => '০১২৩৪৫৬৭৮৯'[Number(d)]);
const fmtDate = (ymd?: string | null) => (ymd ? new Intl.DateTimeFormat('en-GB', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${ymd.slice(0, 10)}T00:00:00Z`)) : '—');


const Waves = () => (
  <svg className="waves" viewBox="0 0 800 60" preserveAspectRatio="none" aria-hidden>
    <path d="M0 40 C 150 10, 300 60, 450 32 S 700 10, 800 30" stroke="#fff" strokeWidth="1.2" fill="none" />
    <path d="M0 52 C 180 25, 320 70, 480 44 S 690 26, 800 44" stroke="#f5d0fe" strokeWidth="1" fill="none" />
    <path d="M0 58 C 200 42, 360 76, 520 54 S 700 40, 800 56" stroke="#fde68a" strokeWidth=".8" fill="none" />
  </svg>
);

export type DocView = { kind: 'invoice' | 'quotation' } | { kind: 'receipt'; payment: Payment };

export const DocumentA4 = ({ doc, cfg, view, viewUrl, verifyUrl }: { doc: BillingDoc; cfg: BillingConfig; view?: DocView; viewUrl?: string; verifyUrl?: string }) => {
  const v: DocView = view || { kind: doc.kind };
  const alt: LangAlt = doc.alt;
  const cur: Currency = currencyOf(doc.currency, cfg.currencies);
  const bdt = currencyOf('BDT', cfg.currencies);
  const t = computeTotals(doc, cfg.currencies);
  const isBn = alt === 'bn';
  const A = (k: keyof typeof L | { en: string; bn: string; ar: string }) => {
    const o = typeof k === 'string' ? L[k] : k;
    return alt ? <span className={`alt ${alt}`}>{alt === 'bn' ? o.bn : o.ar}</span> : null;
  };
  const E = (k: keyof typeof L) => L[k].en;
  const both = (k: keyof typeof L) => <>{E(k)} {A(k)}</>;
  const c = cfg.company;
  const receipt = v.kind === 'receipt' ? v.payment : null;
  const titleKey = v.kind;
  const stamp = receipt ? STAMP[receipt.amount < 0 ? 'receipt:refund' : 'receipt:paid'] : STAMP[`${doc.kind}:${doc.status}`];
  const wordsAmount = receipt ? receipt.amount : t.total;
  const wordsEn = amountInWords(wordsAmount, cur, 'en');
  const wordsAlt = alt ? amountInWords(wordsAmount, cur, alt) : '';
  // One way to pay: a single Bangla QR, with the bank account printed beside it ("Label: value" lines become a table)
  const qr = cfg.qrs[0];
  const acct = labelRows(cfg.bankDetails);
  const scope = (doc.scope || '').split('\n').map(l => l.replace(/^[-•*]\s*/, '').trim()).filter(Boolean);
  const plan = labelRows(doc.timeline);
  // Paid up to and including this receipt, by its place in the payment history (same-day payments stay apart)
  const upTo = receipt ? doc.payments.findIndex(p => p.id === receipt.id) : -1;
  const paidBefore = receipt ? doc.payments.slice(0, upTo < 0 ? doc.payments.length : upTo + 1).reduce((s, p) => s + p.amount, 0) : 0;
  const fmt = (n: number, cc: Currency = cur) => money(n, cc, { bn: false });

  const termsBlock = (doc.terms || doc.notes) ? (
    <div className="terms-text">
      <h5>{E('terms')} {A('terms')}</h5>
      {doc.terms && <p>{doc.terms}</p>}
      {doc.notes && <p style={{ marginTop: '1.2mm' }}>{doc.notes}</p>}
      {doc.fx.note && t.lines.some(l => l.converted) && <p style={{ marginTop: '1.2mm' }}>Exchange rate: {doc.fx.note}</p>}
    </div>
  ) : null;
  const signBlock = <div className="sign">{c.signature && <img src={c.signature} alt="" />}{E('sign')}{alt && <><br />{alt === 'bn' ? L.sign.bn : L.sign.ar}</>}</div>;

  return (
    <article className="ab-doc">
      <header className="hdr">
        <Waves />
        <div className="brand">
          <div className="mark">{c.logo ? <img src={c.logo} alt="" /> : c.initials}</div>
          <div>
            <div className="name">{c.name}</div>
            <div className="tag">{c.tagline}</div>
            {alt === 'bn' && c.taglineAlt && <div className="tag-alt bn">{c.taglineAlt}</div>}
          </div>
        </div>
        <div className="title">
          <div className="doc-title">{L[titleKey].en}</div>
          {alt && <div className={`doc-alt ${alt}`}>{alt === 'bn' ? L[titleKey].bn : L[titleKey].ar}</div>}
        </div>
        <div className="meta">
          <div><span>{titleKey === 'receipt' ? 'Receipt no' : titleKey === 'quotation' ? 'Quote no' : 'Invoice no'}</span><b>{receipt ? receipt.number : doc.number || 'DRAFT'}</b></div>
          <div><span>{E('date')}</span><b>{fmtDate(receipt ? receipt.paidAt : doc.issueDate)}</b></div>
          {receipt ? <div><span>{E('forInvoice')}</span><b>{doc.number}</b></div>
            : <div><span>{doc.kind === 'quotation' ? E('valid') : E('due')}</span><b>{fmtDate(doc.dueDate)}</b></div>}
        </div>
      </header>
      <div className="band" />

      <div className="wrap">
        {stamp && <div className={`stamp ${stamp.cls}`}>{stamp.key.en}{alt && <span className={`alt ${alt}`}>{alt === 'bn' ? stamp.key.bn : stamp.key.ar}</span>}</div>}

        <div className="row">
          <section className="card">
            <h4>{E('from')}{A('from')}</h4>
            <div className="kv">
              <span>{E('name')}</span><b>{c.name}{isBn && c.nameAlt ? <span className="bn"> · {c.nameAlt}</span> : null}</b>
              <span>{E('phone')}</span><span className="num" style={{ color: 'inherit' }}>{c.phone}</span>
              <span>{E('email')}</span><span style={{ color: 'inherit' }}>{c.email}</span>
              <span>{E('address')}</span><span style={{ color: 'inherit' }}>{c.address}</span>
            </div>
          </section>
          <section className="card">
            <h4>{receipt ? E('receivedFrom') : E('billTo')}{A(receipt ? 'receivedFrom' : 'billTo')}</h4>
            <div className="kv">
              <span>{E('name')}</span><b>{doc.client.name}</b>
              {doc.client.company && <><span>{E('company')}</span><span style={{ color: 'inherit' }}>{doc.client.company}</span></>}
              <span>{E('phone')}</span><span className="num" style={{ color: 'inherit' }}>{doc.client.phone || '—'}</span>
              {doc.client.email && <><span>{E('email')}</span><span style={{ color: 'inherit' }}>{doc.client.email}</span></>}
              <span>{E('address')}</span><span style={{ color: 'inherit' }}>{[doc.client.address, doc.client.country].filter(Boolean).join(', ') || '—'}</span>
            </div>
          </section>
        </div>

        {!receipt && (doc.project?.title || doc.project?.ref || doc.project?.period || cur.code !== 'BDT') && (
          <div className="strip">
            {doc.project?.title && <div><span>{E('project')} {A('project')}</span>{doc.project.title}</div>}
            {doc.project?.ref && <div><span>{E('ref')} {A('ref')}</span>{doc.project.ref}</div>}
            {doc.project?.period && <div><span>{E('period')} {A('period')}</span>{doc.project.period}</div>}
            <div><span>{E('currency')} {A('currency')}</span>{cur.code} · {cur.name.en}</div>
          </div>
        )}

        {receipt ? (
          <>
            <table className="items">
              <thead><tr><th>{E('forInvoice')}{A('forInvoice')}</th><th>{E('method')}{A('method')}</th><th>{E('reference')}{A('reference')}</th><th className="r">{E('amount')} ({cur.code}){A('amount')}</th></tr></thead>
              <tbody><tr><td><b>{doc.number}</b>{doc.project?.title && <div className="idetail">{doc.project.title}</div>}</td><td>{receipt.method}</td><td className="num">{receipt.reference || '—'}</td><td className="r amt num">{fmt(receipt.amount)}</td></tr></tbody>
            </table>
            <div className="rcpt-grid">
              <div>
                <div className="words">
                  <div className="label">{E('words')} {A('words')}</div>
                  <div>{wordsEn}</div>{wordsAlt && <div className={alt}>{wordsAlt}</div>}
                </div>
                <div className="thanks-box">Thank you for your payment.{alt === 'bn' ? <span className="bn"> আপনার পেমেন্টের জন্য ধন্যবাদ।</span> : alt === 'ar' ? <span className="ar"> شكراً على الدفع.</span> : null}{receipt.note && <div className="note">{receipt.note}</div>}</div>
              </div>
              <div className="totals">
                <div><span>{E('received')}{A('received')}</span></div>
                <div><span className="big-amt num">{fmt(receipt.amount)}</span></div>
                <div><span>{E('invTotal')}{A('invTotal')}</span><b className="num">{fmt(t.total)}</b></div>
                <div><span>{E('paidToDate')}{A('paidToDate')}</span><b className="num">{fmt(paidBefore)}</b></div>
                <div className={`due ${t.total - paidBefore <= 0 ? 'zero' : ''}`}><span>{E('balance')}{A('balance')}</span><span className="num">{fmt(Math.max(0, t.total - paidBefore))}</span></div>
              </div>
            </div>
          </>
        ) : (
          <>
            <table className="items">
              <thead>
                <tr>
                  <th>#</th>
                  <th>{E('desc')}{A('desc')}</th>
                  <th className="r">{E('qty')}{A('qty')}</th>
                  <th className="r">{E('unit')} ({cur.code}){A('unit')}</th>
                  <th className="r">{E('amount')} ({cur.code}){A('amount')}</th>
                </tr>
              </thead>
              <tbody>
                {doc.lines.map((l, i) => {
                  const lc = t.lines[i];
                  const unitDoc = l.qty ? Math.round(lc.amount / l.qty) : 0;
                  const unitList = l.qty ? Math.round(lc.listAmount / l.qty) : 0;
                  const pct = lc.listAmount > 0 && lc.saved > 0 ? Math.round((lc.saved / lc.listAmount) * 100) : 0;
                  return (
                    <tr key={l.id}>
                      <td className="idx">{String(i + 1).padStart(2, '0')}</td>
                      <td>
                        <div className="ititle">{l.title}</div>
                        {l.titleAlt && <div className={`ialt ${alt}`}>{l.titleAlt}</div>}
                        {l.detail && <div className="idetail">{l.detail}</div>}
                        <div className="chips">
                          {l.category && <span className="chip">{l.category}</span>}
                          {lc.converted && <span className="chip fx">{money(lc.converted.foreign, lc.converted.from)} × {lc.converted.rate}{lc.converted.fee ? ` + ${lc.converted.fee}% card fee` : ''}</span>}
                          {lc.saved > 0 && !lc.complimentary && <span className="chip save">−{pct}% · save {fmt(lc.saved)}</span>}
                          {l.renewsOn && <span className="chip renew">↻ Renews {fmtDate(l.renewsOn)}</span>}
                        </div>
                      </td>
                      <td className="r num">{l.qty}{l.unit && <span className="unit">{l.unit}{l.qty !== 1 && !/s$/.test(l.unit) ? 's' : ''}</span>}</td>
                      <td className="r num">{lc.saved > 0 && <span className="strike">{formatAmount(unitList, cur)}</span>}{formatAmount(unitDoc, cur)}</td>
                      <td className="r num">
                        {lc.saved > 0 && <span className="strike">{formatAmount(lc.listAmount, cur)}</span>}
                        {lc.complimentary ? <span className="free">{L.complimentary.en}{alt ? ` · ${alt === 'bn' ? L.complimentary.bn : L.complimentary.ar}` : ''}</span> : <span className="amt">{formatAmount(lc.amount, cur)}</span>}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>

            {(scope.length > 0 || plan.length > 0) && (
              <div className={`plan ${scope.length && plan.length ? 'two' : ''}`}>
                {scope.length > 0 && <section>
                  <h5>{E('scope')} {A('scope')}</h5>
                  <ul>{scope.map((x, i) => <li key={i}>{x}</li>)}</ul>
                </section>}
                {plan.length > 0 && <section>
                  <h5>{E('timeline')} {A('timeline')}</h5>
                  <ol className="tl">{plan.map((r, i) => <li key={i}><span className="dot">{i + 1}</span>{r.k ? <><b>{r.k}</b><span>{r.v}</span></> : <b>{r.v}</b>}</li>)}</ol>
                </section>}
              </div>
            )}

            <div className="bottom">
              <div>
                <div className="words">
                  <div className="label">{E('words')} {A('words')}</div>
                  <div>{wordsEn}</div>{wordsAlt && <div className={alt}>{wordsAlt}</div>}
                </div>
                {termsBlock}
              </div>
              <div className="totals">
                <div><span>{E('subtotal')}{A('subtotal')}</span><span className="num">{fmt(t.subtotal)}</span></div>
                {t.lineSavings > 0 && <div className="save"><span>{E('saved')}{A('saved')}</span><span className="num">{fmt(t.lineSavings)}</span></div>}
                {t.discount > 0 && <div><span>{E('discount')}{doc.discount.type === 'percent' ? ` ${doc.discount.value}%` : ''}{A('discount')}</span><span className="num">−{fmt(t.discount)}</span></div>}
                {doc.tax.rate > 0 && <div><span>{doc.tax.label} {doc.tax.rate}%</span><span className="num">{fmt(t.tax)}</span></div>}
                <div className="grand"><span>{E('total')} ({cur.code}){A('total')}</span><span className="num">{fmt(t.total)}</span></div>
                {doc.showBdt && t.bdtTotal !== null && <div className="equiv"><span>≈ in BDT @ {doc.fx.rates[cur.code]}</span><b className="num">{money(t.bdtTotal, bdt, { bn: false })}</b></div>}
                {doc.kind === 'invoice' && <>
                  <div><span>{E('paid')}{A('paid')}</span><span className="num">{fmt(t.paid)}</span></div>
                  <div className={`due ${t.balance <= 0 ? 'zero' : ''}`}><span>{E('balance')}{A('balance')}</span><span className="num">{fmt(Math.max(0, t.balance))}</span></div>
                </>}
              </div>
            </div>

            {doc.kind === 'invoice' && (
              <div className="pay">
                {qr && <div className="qr"><img src={qr.image} alt="Bangla QR" />{qr.caption && <span>{qr.caption}</span>}</div>}
                <div className="pay-acct">
                  <div className="label">{E('payment')} {A('payment')}</div>
                  <div className="pay-title">Pay with Bangla QR{alt === 'bn' ? <span className="bn alt"> · বাংলা কিউআর দিয়ে পরিশোধ</span> : alt === 'ar' ? <span className="ar alt"> · الدفع عبر رمز QR</span> : null}</div>
                  {acct.length > 0 && <div className="acct-grid">{acct.map((r, i) => r.k ? <React.Fragment key={i}><span>{r.k}</span><b>{r.v}</b></React.Fragment> : <b key={i} style={{ gridColumn: '1 / -1' }}>{r.v}</b>)}</div>}
                </div>
                <div className="pay-side">
                  <ol className="steps">
                    <li>Scan with any bank or MFS app{isBn ? <span className="bn"> · যেকোনো ব্যাংক/মোবাইল অ্যাপে স্ক্যান করুন</span> : null}</li>
                    <li>Pay <b className="num">{fmt(Math.max(0, t.balance))}</b>{isBn ? <span className="bn"> · অঙ্ক লিখুন</span> : null}</li>
                    <li>Reference: <b>{doc.number || 'invoice no.'}</b>{isBn ? <span className="bn"> · রেফারেন্সে ইনভয়েস নম্বর</span> : null}</li>
                  </ol>
                  {verifyUrl && <div className="note">Check it is genuine: <b>{verifyUrl}</b></div>}
                  {signBlock}
                </div>
              </div>
            )}
          </>
        )}

        {(receipt || doc.kind === 'quotation') && (
          <div className="terms">
            {/* The quotation's terms are already printed beside the totals */}
            <div />
            {signBlock}
          </div>
        )}
      </div>

      <footer className="foot">
        <span><b>{c.name}</b> · {cfg.footer}</span>
        {alt && <span className={`thanks ${alt}`}>{alt === 'bn' ? L.thanks.bn : L.thanks.ar}</span>}
        <span>{c.website}{c.phone ? ` · ${c.phone}` : ''}</span>
      </footer>
    </article>
  );
};

export { bnDigits };
