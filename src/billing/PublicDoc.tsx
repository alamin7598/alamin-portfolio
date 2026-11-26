import React, { useEffect, useRef, useState } from 'react';
import { CheckCircle2, Download, Loader2, Receipt, SearchCheck, ShieldCheck, XCircle } from 'lucide-react';
import { computeTotals, currencyOf, money, type BillingConfig, type BillingDoc, type Payment } from '../../shared/billing';
import { DocumentA4 } from './DocumentA4';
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

/** /i/<id>.<secret>: the client's copy of an invoice or quotation, with its receipts and a PDF download. */
export const PublicDoc = ({ docKey }: { docKey: string }) => {
  const [data, setData] = useState<{ doc: BillingDoc; cfg: BillingConfig } | null>(null);
  const [err, setErr] = useState('');
  const [receipt, setReceipt] = useState<Payment | null>(null);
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

  if (err) return shell(<div className="mx-auto max-w-md px-6 pt-24 text-center"><XCircle className="mx-auto text-rose-500" size={40} /><h1 className="mt-4 text-xl font-bold">This link does not work</h1><p className="mt-2 text-slate-600">It may be mistyped, or the document was withdrawn. Please ask the sender for a new link.</p></div>);
  if (!data) return shell(<div className="flex justify-center pt-32"><Loader2 className="animate-spin text-fuchsia-600" /></div>);

  const { doc, cfg } = data;
  const link = `${window.location.origin}/i/${docKey}`;
  const verify = `${window.location.host}/verify`;
  const cur = currencyOf(doc.currency, cfg.currencies);
  const t = computeTotals(doc, cfg.currencies);
  const shown = receipt ? <DocumentA4 doc={doc} cfg={cfg} view={{ kind: 'receipt', payment: receipt }} verifyUrl={verify} /> : <DocumentA4 doc={doc} cfg={cfg} viewUrl={link} verifyUrl={verify} />;

  return shell(
    <>
      {portal}
      <header className="sticky top-0 z-10 border-b border-purple-200/60 bg-white/90 backdrop-blur">
        <div className="mx-auto flex max-w-[860px] flex-wrap items-center justify-between gap-3 px-4 py-3">
          <div>
            <div className="text-xs font-semibold uppercase tracking-widest text-fuchsia-600">{cfg.company.name}</div>
            <div className="font-bold">{receipt ? `Receipt ${receipt.number}` : `${doc.kind === 'invoice' ? 'Invoice' : 'Quotation'} ${doc.number}`} · {money(receipt ? receipt.amount : t.total, cur)}</div>
          </div>
          <button onClick={() => print(shown)} className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-purple-600 to-fuchsia-600 px-5 py-2.5 text-sm font-bold text-white shadow-lg shadow-fuchsia-600/30">
            <Download size={16} />Download PDF
          </button>
        </div>
        {doc.payments.length > 0 && (
          <div className="mx-auto flex max-w-[860px] flex-wrap gap-2 px-4 pb-3">
            <button onClick={() => setReceipt(null)} className={`rounded-full px-3 py-1 text-xs font-bold ${!receipt ? 'bg-purple-600 text-white' : 'bg-purple-100 text-purple-700'}`}>Invoice</button>
            {doc.payments.map(p => <button key={p.id} onClick={() => setReceipt(p)} className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-bold ${receipt?.id === p.id ? 'bg-purple-600 text-white' : 'bg-purple-100 text-purple-700'}`}><Receipt size={12} />{p.number}</button>)}
          </div>
        )}
      </header>
      <main className="mx-auto max-w-[860px] px-3 pt-5 sm:px-4">
        <FitA4>{shown}</FitA4>
        <p className="mt-4 text-center text-xs text-slate-500">“Download PDF” opens your device’s print screen — choose <b>Save as PDF</b>. Check that this document is genuine at <a className="font-semibold text-fuchsia-700" href="/verify">{verify}</a>.</p>
      </main>
    </>
  );
};

/** /verify: anyone can check a document number + amount. No client details are shown. */
export const VerifyPage = () => {
  const [number, setNumber] = useState('');
  const [amount, setAmount] = useState('');
  const [busy, setBusy] = useState(false);
  const [res, setRes] = useState<null | { found: boolean; doc: null | { kind: string; number: string; date: string | null; amount: number; currency: string; status: string } }>(null);
  useEffect(() => { document.title = 'Check a document'; }, []);
  const check = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true);
    try { setRes(await (await fetch(`/api/billing?action=verify&number=${encodeURIComponent(number.trim())}&amount=${encodeURIComponent(amount.replace(/,/g, ''))}`)).json()); } catch { setRes({ found: false, doc: null }); }
    setBusy(false);
  };
  const field = 'w-full rounded-xl border border-purple-200 bg-white px-4 py-3 outline-none focus:border-fuchsia-500';
  return shell(
    <div className="mx-auto max-w-md px-5 pt-16">
      <div className="text-center"><ShieldCheck className="mx-auto text-fuchsia-600" size={40} /><h1 className="mt-3 text-2xl font-bold">Check a document</h1><p className="mt-1 text-sm text-slate-600">Enter the number and the exact total (or receipt amount) printed on it. ডকুমেন্টের নম্বর ও মোট অঙ্ক লিখুন।</p></div>
      <form onSubmit={check} className="mt-6 space-y-3 rounded-2xl bg-white p-5 shadow-xl shadow-purple-900/10">
        <input className={field} required placeholder="INV-2026-0001" value={number} onChange={e => setNumber(e.target.value.toUpperCase())} />
        <input className={field} required inputMode="decimal" placeholder="Amount, e.g. 25000.00" value={amount} onChange={e => setAmount(e.target.value)} />
        <button disabled={busy} className="flex w-full items-center justify-center gap-2 rounded-full bg-gradient-to-r from-purple-600 to-fuchsia-600 py-3 font-bold text-white">{busy ? <Loader2 size={16} className="animate-spin" /> : <SearchCheck size={16} />}Check</button>
      </form>
      {res && (res.found && res.doc ? (
        <div className="mt-5 rounded-2xl border border-emerald-300 bg-emerald-50 p-5 text-emerald-900">
          <div className="flex items-center gap-2 font-bold"><CheckCircle2 size={18} />Genuine · আসল</div>
          <p className="mt-1 text-sm">{res.doc.kind} {res.doc.number} · {res.doc.currency} {res.doc.amount.toLocaleString('en-US', { minimumFractionDigits: 2 })} · {res.doc.date} · {res.doc.status.replace('_', ' ')}</p>
        </div>
      ) : (
        <div className="mt-5 rounded-2xl border border-rose-300 bg-rose-50 p-5 text-rose-900"><div className="flex items-center gap-2 font-bold"><XCircle size={18} />Not found · পাওয়া যায়নি</div><p className="mt-1 text-sm">Check the number and amount again, or contact the sender.</p></div>
      ))}
    </div>
  );
};
