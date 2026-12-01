import React, { useEffect, useRef, useState } from 'react';
import { CheckCircle2, Clock, Download, Loader2, MessageCircle, Receipt, SearchCheck, ShieldCheck, XCircle } from 'lucide-react';
import { repricePromoLines } from '../../shared/promo';
import { computeTotals, currencyOf, money, primaryLang, printOf, packageTotals, publicInvoiceSummary, type BillingConfig, type BillingDoc, type DocLang, type Payment } from '../../shared/billing';
import { DocumentA4 } from './DocumentA4';
import { PayOnline } from '../connect/PayOnline';
import { usePrint } from './print';
import './document.css';

/** Fits the 210 mm page into whatever width the screen has. */
export const FitA4 = ({ children }: { children: React.ReactNode }) => {
  const box = useRef<HTMLDivElement>(null);
  const page = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);
  const [h, setH] = useState(1123);
  useEffect(() => {
    const on = () => {
      const w = box.current?.clientWidth || 794;
      setScale(Math.min(1, w / 794));
      setH(page.current?.offsetHeight || 1123);
    };
    on();
    const ro = new ResizeObserver(on);
    if (box.current) ro.observe(box.current);
    if (page.current) ro.observe(page.current);
    return () => ro.disconnect();
  }, []);
  return (
    <div ref={box} className="w-full">
      <div style={{ height: h * scale, width: 794 * scale }} className="mx-auto overflow-hidden rounded-lg shadow-2xl shadow-purple-900/20">
        <div ref={page} style={{ width: 794, transform: `scale(${scale})`, transformOrigin: 'top left' }}>{children}</div>
      </div>
    </div>
  );
};

const shell = (body: React.ReactNode) => (
  <div className="min-h-screen bg-[#efeaf8] pb-16 text-slate-900" style={{ fontFamily: "'Plus Jakarta Sans', 'Hind Siliguri', sans-serif" }}>
    {body}
  </div>
);

/** Words on the client's page, in the document's language. */
const P: Record<string, Record<DocLang, string>> = {
  invoice: { en: 'Invoice', bn: 'ইনভয়েস', ar: 'فاتورة' },
  quotation: { en: 'Quotation', bn: 'কোটেশন', ar: 'عرض سعر' },
  receipt: { en: 'Receipt', bn: 'রসিদ', ar: 'إيصال' },
  pdf: { en: 'Download PDF', bn: 'PDF ডাউনলোড', ar: 'تنزيل PDF' },
  pdfHelp: { en: '“Download PDF” opens your device’s print screen — choose Save as PDF.', bn: '“PDF ডাউনলোড” চাপলে প্রিন্ট স্ক্রিন খুলবে — সেখানে Save as PDF বেছে নিন।', ar: 'يفتح زر «تنزيل PDF» شاشة الطباعة — اختر الحفظ كملف PDF.' },
  genuine: { en: 'Check that this document is genuine at', bn: 'ডকুমেন্টটি আসল কিনা যাচাই করুন:', ar: 'تحقّق من صحة المستند على' },
  accept: { en: 'Accept this quotation', bn: 'কোটেশনটি গ্রহণ করুন', ar: 'قبول عرض السعر' },
  acceptHelp: { en: 'Choose what you want, write your name and tap Accept. We will send the invoice and start the work.', bn: 'যা চান বেছে নিন, আপনার নাম লিখে “গ্রহণ করছি” চাপুন। আমরা ইনভয়েস পাঠিয়ে কাজ শুরু করব।', ar: 'اختر ما تريد واكتب اسمك ثم اضغط «أوافق». سنرسل الفاتورة ونبدأ العمل.' },
  pkg: { en: 'Package', bn: 'প্যাকেজ', ar: 'الباقة' },
  addons: { en: 'Optional add-ons', bn: 'ঐচ্ছিক সংযোজন', ar: 'إضافات اختيارية' },
  name: { en: 'Your full name', bn: 'আপনার পূর্ণ নাম', ar: 'اسمك الكامل' },
  note: { en: 'Comments / message (optional)', bn: 'মতামত / বার্তা (ঐচ্ছিক)', ar: 'ملاحظات / رسالة (اختياري)' },
  total: { en: 'Total', bn: 'সর্বমোট', ar: 'الإجمالي' },
  agree: { en: 'I accept', bn: 'গ্রহণ করছি', ar: 'أوافق' },
  accepted: { en: 'Accepted by', bn: 'গ্রহণ করেছেন', ar: 'وافق عليه' },
  thanks: { en: 'Thank you! We have your acceptance and will be in touch shortly.', bn: 'ধন্যবাদ! আপনার সম্মতি পেয়েছি, শিগগিরই যোগাযোগ করব।', ar: 'شكراً لك! استلمنا موافقتك وسنتواصل معك قريباً.' },
  expired: { en: 'This quotation has expired. Please contact us for an updated one.', bn: 'এই কোটেশনের মেয়াদ শেষ। নতুন কোটেশনের জন্য যোগাযোগ করুন।', ar: 'انتهت صلاحية هذا العرض. يرجى التواصل معنا لعرض محدّث.' },
  paidFull: { en: 'Paid in full', bn: 'সম্পূর্ণ পরিশোধিত', ar: 'مدفوعة بالكامل' },
  paidPartial: { en: 'Partially paid', bn: 'আংশিক পরিশোধিত', ar: 'مدفوعة جزئياً' },
  unpaid: { en: 'Payment pending', bn: 'পেমেন্ট বাকি', ar: 'بانتظار الدفع' },
  voided: { en: 'Voided', bn: 'বাতিল', ar: 'مُبطلة' },
  paidLabel: { en: 'Paid', bn: 'পরিশোধিত', ar: 'المدفوع' },
  dueLabel: { en: 'Balance due', bn: 'বাকি', ar: 'المتبقي' },
  notifyWa: { en: 'I paid — send screenshot on WhatsApp', bn: 'পেমেন্ট করেছি — হোয়াটসঅ্যাপে স্ক্রিনশট পাঠান', ar: 'دفعت — أرسل الإيصال عبر واتساب' },
  finalReceipt: { en: 'Final receipt', bn: 'ফাইনাল রসিদ দেখুন', ar: 'عرض الإيصال النهائي' },
  backInvoice: { en: 'Back to invoice', bn: 'ইনভয়েসে ফিরে যান', ar: 'العودة للفاتورة' },
};

/** The client accepts a quotation: package, add-ons, name and comment. */
const AcceptPanel = ({ doc, cfg, docKey, lang, onDone }: { doc: BillingDoc; cfg: BillingConfig; docKey: string; lang: DocLang; onDone: (d: BillingDoc) => void }) => {
  const pk = packageTotals(doc, cfg.currencies);
  const optional = doc.lines.filter(l => l.optional);
  const [pkgId, setPkgId] = useState(() => (pk.find(x => x.pkg.recommended) || pk[0])?.pkg.id || '');
  const [addons, setAddons] = useState<string[]>(doc.addons || []);
  const [name, setName] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const cur = currencyOf(doc.currency, cfg.currencies);
  const bn = lang === 'bn';
  const picked = { ...doc, chosenPackage: pkgId || undefined, addons };
  // A promo discount follows the package and add-ons picked here, the same way the server works it out on accept
  const total = computeTotals({ ...picked, lines: repricePromoLines(picked, cfg.currencies) }, cfg.currencies).total;
  const tx = (k: keyof typeof P) => P[k][lang];
  const title = (l: { title: string; titleAlt?: string }) => (lang !== 'en' && l.titleAlt) || l.title;
  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true); setErr('');
    try {
      const r = await fetch('/api/billing?action=accept', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'portfolio-doc' }, body: JSON.stringify({ k: docKey, name, note, packageId: pkgId, addons }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || 'Not possible right now.');
      onDone(j.doc);
    } catch (e2: any) { setErr(e2.message); }
    setBusy(false);
  };
  const field = 'w-full rounded-xl border border-purple-200 bg-white px-4 py-3 outline-none focus:border-fuchsia-500';
  return (
    <form onSubmit={submit} dir={lang === 'ar' ? 'rtl' : undefined} className="mx-auto mt-5 max-w-[794px] rounded-2xl border border-fuchsia-200 bg-white p-5 shadow-xl shadow-purple-900/10">
      <h2 className="text-lg font-bold text-purple-900">{tx('accept')}</h2>
      <p className="mt-1 text-sm text-slate-600">{tx('acceptHelp')}</p>
      {pk.length > 0 && (
        <fieldset className="mt-4"><legend className="mb-2 text-xs font-bold uppercase text-slate-500">{tx('pkg')}</legend>
          <div className="grid gap-2 sm:grid-cols-3">
            {pk.map(({ pkg, total: pt }) => (
              <label key={pkg.id} className={`cursor-pointer rounded-xl border p-3 ${pkgId === pkg.id ? 'border-fuchsia-500 bg-fuchsia-50 ring-2 ring-fuchsia-200' : 'border-purple-100'}`}>
                <input type="radio" name="pkg" className="sr-only" checked={pkgId === pkg.id} onChange={() => setPkgId(pkg.id)} />
                <div className="font-bold">{(lang !== 'en' && pkg.nameAlt) || pkg.name}</div>
                <div className="text-lg font-extrabold text-purple-700">{money(pt, cur, { bn })}</div>
                {pkg.note && <div className="text-xs text-slate-500">{pkg.note}</div>}
              </label>
            ))}
          </div>
        </fieldset>
      )}
      {optional.length > 0 && (
        <fieldset className="mt-4"><legend className="mb-2 text-xs font-bold uppercase text-slate-500">{tx('addons')}</legend>
          {optional.map(l => {
            const amount = computeTotals({ ...doc, lines: [{ ...l, optional: undefined }], discount: { type: 'amount', value: 0 }, tax: { rate: 0, label: '' }, packages: undefined }, cfg.currencies).total;
            return <label key={l.id} className="flex items-center gap-2 py-1 text-sm"><input type="checkbox" checked={addons.includes(l.id)} onChange={e => setAddons(e.target.checked ? [...addons, l.id] : addons.filter(x => x !== l.id))} />{title(l)} <b className="ms-auto">+{money(amount, cur, { bn })}</b></label>;
          })}
        </fieldset>
      )}
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <input className={field} required minLength={2} maxLength={80} placeholder={tx('name')} value={name} onChange={e => setName(e.target.value)} />
        <input className={field} maxLength={500} placeholder={tx('note')} value={note} onChange={e => setNote(e.target.value)} />
      </div>
      {err && <p className="mt-3 text-sm font-semibold text-rose-600">{err}</p>}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <div className="text-sm text-slate-600">{tx('total')}: <b className="text-xl text-purple-900">{money(total, cur, { bn })}</b></div>
        <button disabled={busy} className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-purple-600 to-fuchsia-600 px-6 py-3 font-bold text-white shadow-lg shadow-fuchsia-600/30">{busy ? <Loader2 size={16} className="animate-spin" /> : <CheckCircle2 size={16} />}{tx('agree')}</button>
      </div>
    </form>
  );
};

/** /i/<id>.<secret>: the client's copy of an invoice or quotation, with its receipts and a PDF download. */
export const PublicDoc = ({ docKey }: { docKey: string }) => {
  const [data, setData] = useState<{ doc: BillingDoc; cfg: BillingConfig } | null>(null);
  const [err, setErr] = useState('');
  const [receipt, setReceipt] = useState<Payment | null>(null);
  const [accepted, setAccepted] = useState(false);
  const { print, portal } = usePrint();

  useEffect(() => {
    document.title = 'Document';
    const meta = document.createElement('meta'); meta.name = 'robots'; meta.content = 'noindex, nofollow'; document.head.appendChild(meta);
    fetch(`/api/billing?action=view&k=${encodeURIComponent(docKey)}`)
      .then(async r => { const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || 'Not found'); return j; })
      .then(j => { setData(j); const r = new URLSearchParams(window.location.search).get('r'); const rp = r && j.doc.payments.find((x: Payment) => x.id === r); if (rp) setReceipt(rp); document.title = `${j.doc.kind === 'invoice' ? 'Invoice' : 'Quotation'} ${j.doc.number} · ${j.cfg.company.name}`; })
      .catch(e => setErr(e.message));
    return () => { meta.remove(); };
  }, [docKey]);

  if (err) return shell(
    <div className="mx-auto max-w-md px-6 pt-24 text-center">
      <XCircle className="mx-auto text-rose-500" size={40} />
      <h1 className="mt-4 text-xl font-bold">This link does not work · এই লিংকটি কাজ করছে না</h1>
      <p className="mt-2 text-sm text-slate-600">It may be mistyped, or the document was withdrawn. Please ask the sender for a new link.</p>
      <p className="mt-1 text-sm text-slate-600">লিংকটি ভুল হতে পারে অথবা ডকুমেন্টটি প্রত্যাহার করা হয়েছে। অনুগ্রহ করে প্রেরকের কাছ থেকে নতুন লিংক নিন।</p>
    </div>
  );
  if (!data) return shell(<div className="flex justify-center pt-32"><Loader2 className="animate-spin text-fuchsia-600" /></div>);

  const { doc, cfg } = data;
  const link = `${window.location.origin}/i/${docKey}`;
  const verify = `${window.location.host}/verify`;
  const cur = currencyOf(doc.currency, cfg.currencies);
  const t = computeTotals(doc, cfg.currencies);
  const lang = primaryLang(printOf(doc));
  const bn = lang === 'bn';
  const tx = (k: keyof typeof P) => P[k][lang];
  const today = new Date().toISOString().slice(0, 10);
  const canAccept = doc.kind === 'quotation' && doc.status === 'sent' && !receipt;
  const expired = canAccept && !!doc.dueDate && doc.dueDate < today;
  const inv = doc.kind === 'invoice' ? publicInvoiceSummary(doc, cfg, lang) : null;
  const shown = receipt ? <DocumentA4 doc={doc} cfg={cfg} view={{ kind: 'receipt', payment: receipt }} verifyUrl={verify} /> : <DocumentA4 doc={doc} cfg={cfg} viewUrl={link} verifyUrl={verify} />;

  return shell(
    <>
      {portal}
      <header className="sticky top-0 z-10 border-b border-purple-200/60 bg-white/90 backdrop-blur">
        <div className="mx-auto flex max-w-[860px] flex-wrap items-center justify-between gap-3 px-4 py-3">
          <div>
            <div className="text-xs font-semibold uppercase tracking-widest text-fuchsia-600">{cfg.company.name}</div>
            <div className="font-bold">{receipt ? `${tx('receipt')} ${receipt.number}` : `${tx(doc.kind)} ${doc.number}`} · {money(receipt ? receipt.amount : t.total, cur, { bn })}</div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {receipt && (
              <button onClick={() => setReceipt(null)} className="inline-flex items-center gap-1.5 rounded-full border border-purple-200 bg-white px-4 py-2 text-sm font-bold text-purple-800 hover:bg-purple-50">
                {tx('backInvoice')}
              </button>
            )}
            <button onClick={() => print(shown)} className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-purple-600 to-fuchsia-600 px-5 py-2.5 text-sm font-bold text-white shadow-lg shadow-fuchsia-600/30">
              <Download size={16} />{tx('pdf')}
            </button>
          </div>
        </div>
        {doc.payments.length > 0 && (
          <div className="mx-auto flex max-w-[860px] flex-wrap gap-2 px-4 pb-3">
            <button onClick={() => setReceipt(null)} className={`rounded-full px-3 py-1 text-xs font-bold ${!receipt ? 'bg-purple-600 text-white' : 'bg-purple-100 text-purple-700'}`}>{tx('invoice')}</button>
            {doc.payments.map(p => <button key={p.id} onClick={() => setReceipt(p)} className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-bold ${receipt?.id === p.id ? 'bg-purple-600 text-white' : 'bg-purple-100 text-purple-700'}`}><Receipt size={12} />{p.number}</button>)}
          </div>
        )}
      </header>
      <main className="mx-auto max-w-[860px] px-3 pt-5 sm:px-4">
        {doc.kind === 'quotation' && doc.acceptance && !receipt && (
          <div dir={lang === 'ar' ? 'rtl' : undefined} className="mx-auto mb-4 flex max-w-[794px] flex-wrap items-center gap-2 rounded-2xl border border-emerald-300 bg-emerald-50 p-4 text-sm text-emerald-900">
            <CheckCircle2 size={18} />
            <span>{tx('accepted')} <b>{doc.acceptance.name}</b> · {doc.acceptance.at.slice(0, 10)}</span>
            {doc.acceptance.note && <span className="w-full text-xs italic text-emerald-800">“{doc.acceptance.note}”</span>}
          </div>
        )}
        {inv && !receipt && (
          <div dir={lang === 'ar' ? 'rtl' : undefined} data-testid="invoice-status-banner" className={`mx-auto mb-4 flex max-w-[794px] flex-wrap items-center justify-between gap-3 rounded-2xl border p-4 text-sm shadow-sm ${
            inv.state === 'paid'
              ? 'border-emerald-300 bg-emerald-50 text-emerald-950'
              : inv.state === 'partial'
                ? 'border-amber-300 bg-amber-50 text-amber-950'
                : inv.state === 'void'
                  ? 'border-rose-300 bg-rose-50 text-rose-950'
                  : 'border-purple-200 bg-white text-slate-800'
          }`}>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
              <span className="inline-flex items-center gap-1.5 font-bold">
                {inv.state === 'paid' ? <CheckCircle2 size={17} className="text-emerald-600" /> : inv.state === 'void' ? <XCircle size={17} className="text-rose-600" /> : <Clock size={17} className="text-amber-600" />}
                {inv.state === 'paid' ? tx('paidFull') : inv.state === 'partial' ? tx('paidPartial') : inv.state === 'void' ? tx('voided') : tx('unpaid')}
              </span>
              <span>{tx('total')}: <b>{money(inv.total, cur, { bn })}</b></span>
              {inv.paid > 0 && <span>{tx('paidLabel')}: <b className="text-emerald-700">{money(inv.paid, cur, { bn })}</b></span>}
              {inv.remaining > 0 && inv.state !== 'void' && <span>{tx('dueLabel')}: <b className="text-rose-700">{money(inv.remaining, cur, { bn })}</b></span>}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {inv.state === 'paid' && inv.latestReceipt && (
                <button type="button" onClick={() => setReceipt(inv.latestReceipt)} className="inline-flex items-center gap-1.5 rounded-full bg-emerald-600 px-4 py-2 text-xs font-bold text-white shadow hover:bg-emerald-700">
                  <Receipt size={14} />{tx('finalReceipt')}
                </button>
              )}
              {inv.notifyWhatsAppUrl && (
                <a href={inv.notifyWhatsAppUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 rounded-full bg-emerald-600 px-4 py-2 text-xs font-bold text-white shadow hover:bg-emerald-700">
                  <MessageCircle size={14} />{tx('notifyWa')}
                </a>
              )}
            </div>
          </div>
        )}
        {/* Online payment (when on) sits next to the methods and Bangla QR printed on the invoice, never instead of them */}
        {doc.kind === 'invoice' && !receipt && doc.status !== 'paid' && doc.status !== 'void' && <PayOnline purpose="invoice" k={docKey} lang={lang} className="mx-auto mb-4 max-w-[794px]" />}
        <FitA4>{shown}</FitA4>
        {canAccept && (expired
          ? <p className="mx-auto mt-5 max-w-[794px] rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">{tx('expired')}</p>
          : <AcceptPanel doc={doc} cfg={cfg} docKey={docKey} lang={lang} onDone={d => { setData({ doc: d, cfg }); setAccepted(true); window.scrollTo({ top: 0, behavior: 'smooth' }); }} />)}
        {accepted && <p className="mx-auto mt-4 max-w-[794px] text-center font-semibold text-emerald-700">{tx('thanks')}</p>}
        <p className="mt-4 text-center text-xs text-slate-500" dir={lang === 'ar' ? 'rtl' : undefined}>{tx('pdfHelp')} {tx('genuine')} <a className="font-semibold text-fuchsia-700" href="/verify">{verify}</a></p>
      </main>
    </>
  );
};

/** /verify: anyone can check a document number + amount. No client details are shown. */
export const VerifyPage = () => {
  const [lang, setLang] = useState<'en' | 'bn' | 'ar'>(() => {
    const q = new URLSearchParams(window.location.search).get('lang');
    return q === 'bn' || q === 'ar' ? q : 'en';
  });
  const [number, setNumber] = useState('');
  const [amount, setAmount] = useState('');
  const [busy, setBusy] = useState(false);
  const [res, setRes] = useState<null | { found: boolean; doc: null | { kind: string; number: string; date: string | null; amount: number; currency: string; status: string } }>(null);
  const v = {
    en: {
      title: 'Check a document',
      sub: 'Enter the number and exact total (or receipt amount) printed on it.',
      numPh: 'INV-2026-0001 / RCT-2026-0001',
      amtPh: 'Amount, e.g. 25000.00',
      btn: 'Check',
      ok: 'Genuine',
      miss: 'Not found',
      missHelp: 'Check the number and amount again, or contact the sender.',
    },
    bn: {
      title: 'ডকুমেন্ট যাচাই করুন',
      sub: 'ডকুমেন্টের নম্বর ও মোট অঙ্ক (অথবা রসিদের পরিমাণ) লিখুন।',
      numPh: 'INV-2026-0001 / RCT-2026-0001',
      amtPh: 'টাকার পরিমাণ, যেমন 25000.00',
      btn: 'যাচাই করুন',
      ok: 'আসল ডকুমেন্ট',
      miss: 'পাওয়া যায়নি',
      missHelp: 'নম্বর ও পরিমাণ আবার মিলিয়ে দেখুন অথবা প্রেরকের সাথে যোগাযোগ করুন।',
    },
    ar: {
      title: 'التحقق من المستند',
      sub: 'أدخل رقم المستند والمبلغ الإجمالي (أو مبلغ الإيصال) المطبوع عليه.',
      numPh: 'INV-2026-0001 / RCT-2026-0001',
      amtPh: 'المبلغ، مثال 25000.00',
      btn: 'تحقّق',
      ok: 'مستند أصلي',
      miss: 'غير موجود',
      missHelp: 'تحقق من الرقم والمبلغ مرة أخرى أو تواصل مع المرسل.',
    },
  }[lang];
  useEffect(() => {
    document.title = `${v.title} · ডকুমেন্ট যাচাই`;
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
  }, [lang, v.title]);
  const check = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true);
    try { setRes(await (await fetch(`/api/billing?action=verify&number=${encodeURIComponent(number.trim())}&amount=${encodeURIComponent(amount.replace(/,/g, ''))}`)).json()); } catch { setRes({ found: false, doc: null }); }
    setBusy(false);
  };
  const field = 'w-full rounded-xl border border-purple-200 bg-white px-4 py-3 outline-none focus:border-fuchsia-500';
  return shell(
    <div className="mx-auto max-w-md px-5 pt-14" dir={lang === 'ar' ? 'rtl' : undefined}>
      <div className="mb-6 flex justify-center">
        <div className="inline-flex rounded-full border border-purple-200 bg-white p-0.5 text-xs font-bold shadow-sm">
          {(['en', 'bn', 'ar'] as const).map(k => (
            <button key={k} type="button" onClick={() => setLang(k)} className={`rounded-full px-3 py-1 ${lang === k ? 'bg-purple-600 text-white' : 'text-slate-600 hover:text-purple-700'}`}>
              {k === 'en' ? 'EN' : k === 'bn' ? 'বাংলা' : 'العربية'}
            </button>
          ))}
        </div>
      </div>
      <div className="text-center">
        <ShieldCheck className="mx-auto text-fuchsia-600" size={40} />
        <h1 className="mt-3 text-2xl font-bold">{v.title}</h1>
        <p className="mt-1 text-sm text-slate-600">{v.sub}</p>
      </div>
      <form onSubmit={check} className="mt-6 space-y-3 rounded-2xl bg-white p-5 shadow-xl shadow-purple-900/10">
        <input className={field} required placeholder={v.numPh} value={number} onChange={e => setNumber(e.target.value.toUpperCase())} />
        <input className={field} required inputMode="decimal" placeholder={v.amtPh} value={amount} onChange={e => setAmount(e.target.value)} />
        <button type="submit" disabled={busy} className="flex w-full items-center justify-center gap-2 rounded-full bg-gradient-to-r from-purple-600 to-fuchsia-600 py-3 font-bold text-white">{busy ? <Loader2 size={16} className="animate-spin" /> : <SearchCheck size={16} />}{v.btn}</button>
      </form>
      {res && (res.found && res.doc ? (
        <div className="mt-5 rounded-2xl border border-emerald-300 bg-emerald-50 p-5 text-emerald-900">
          <div className="flex items-center gap-2 font-bold"><CheckCircle2 size={18} />{v.ok}</div>
          <p className="mt-1 text-sm">{res.doc.kind} {res.doc.number} · {res.doc.currency} {res.doc.amount.toLocaleString('en-US', { minimumFractionDigits: 2 })} · {res.doc.date} · {res.doc.status.replace('_', ' ')}</p>
        </div>
      ) : (
        <div className="mt-5 rounded-2xl border border-rose-300 bg-rose-50 p-5 text-rose-900">
          <div className="flex items-center gap-2 font-bold"><XCircle size={18} />{v.miss}</div>
          <p className="mt-1 text-sm">{v.missHelp}</p>
        </div>
      ))}
    </div>
  );
};
