import React, { useState } from 'react';
import { ArrowLeft, Ban, Check, Copy, CopyPlus, FileText, Link2, Loader2, Mail, MessageCircle, Pencil, Printer, Receipt, Trash2, X } from 'lucide-react';
import { activePackage, computeTotals, docLang, money, stagePlan, waNumber, type BillingConfig, type BillingDoc, type Payment } from '../../../shared/billing';
import { DocumentA4 } from '../../billing/DocumentA4';
import { usePrint } from '../../billing/print';
import { FitA4 } from '../../billing/PublicDoc';
import { Card, Field, Pill, btnGhost, btnPrimary, input } from '../ui';
import { MoneyInput, STATUS_LABEL, billingApi, curOf, fmtDate, isOverdue, publicLink, today, type Flash } from './shared';

export const DocView = ({ doc: initial, cfg, onBack, onEdit, onOpen, flash }: {
  doc: BillingDoc; cfg: BillingConfig; onBack: () => void; onEdit: (d: BillingDoc) => void; onOpen: (d: BillingDoc) => void; flash: Flash;
}) => {
  const [d, setD] = useState(initial);
  const [busy, setBusy] = useState('');
  const [pay, setPay] = useState<{ amount?: number; method: string; reference: string; date: string; note: string; refund: boolean; notify: boolean } | null>(null);
  const [sent, setSent] = useState<{ paymentId: string; emailed: boolean } | null>(null);
  const [voiding, setVoiding] = useState<string | null>(null);
  const { print, portal } = usePrint();
  const cur = curOf(d.currency, cfg);
  const t = computeTotals(d, cfg.currencies);
  const st = STATUS_LABEL[d.status] || STATUS_LABEL.draft;
  const link = d.status !== 'draft' ? publicLink(d) : '';
  const verify = `${window.location.host}/verify`;
  const doc = (view?: Parameters<typeof DocumentA4>[0]['view']) => <DocumentA4 doc={d} cfg={cfg} view={view} viewUrl={link || undefined} verifyUrl={d.status !== 'draft' ? verify : undefined} />;

  const act = async (label: string, fn: () => Promise<BillingDoc | void>, ok?: string) => {
    setBusy(label);
    try { const r = await fn(); if (r) setD(r); if (ok) flash('ok', ok); } catch (e: any) { flash('err', e.message); }
    setBusy('');
  };
  const call = (action: string, body: object) => billingApi<{ doc: BillingDoc }>(action, body).then(r => r.doc);

  const phone = waNumber(d.client.phone);
  const wa = (text: string) => `https://wa.me/${phone}?text=${encodeURIComponent(text)}`;
  const kindWord = d.kind === 'invoice' ? 'invoice' : 'quotation';
  const lang = docLang(d.alt);
  const m = (x: number) => money(x, cur, { bn: lang === 'bn' });
  const plan = stagePlan(d.schedule, t.total, d.kind === 'invoice' ? t.paid : 0);
  const pkg = activePackage(d);
  const proj = d.project?.title || '';
  /** The message to the client, written in the document's language only. */
  const msg = (() => {
    const due = d.dueDate ? fmtDate(d.dueDate) : '';
    if (lang === 'bn') return d.kind === 'invoice'
      ? `আসসালামু আলাইকুম ${d.client.name},\nআপনার ইনভয়েস ${d.number}${proj ? ` (${proj})` : ''}: মোট ${m(t.total)}${t.paid > 0 ? `, বাকি ${m(Math.max(0, t.balance))}` : ''}${plan.next ? `, এখন পরিশোধযোগ্য ${m(plan.next.remaining)}` : ''}${due ? `, শেষ তারিখ ${due}` : ''}।\nদেখুন ও PDF ডাউনলোড করুন: ${link}\nইনভয়েসের বাংলা QR স্ক্যান করে পরিশোধ করতে পারবেন।`
      : `আসসালামু আলাইকুম ${d.client.name},\nআমাদের কোটেশন ${d.number}${proj ? ` (${proj})` : ''}: মোট ${m(t.total)}${due ? `, মেয়াদ ${due} পর্যন্ত` : ''}।\nদেখুন, প্যাকেজ বেছে নিন ও অনলাইনে গ্রহণ করুন: ${link}`;
    if (lang === 'ar') return d.kind === 'invoice'
      ? `السلام عليكم ${d.client.name}،\nفاتورتكم ${d.number}${proj ? ` (${proj})` : ''}: الإجمالي ${m(t.total)}${t.paid > 0 ? `، المتبقي ${m(Math.max(0, t.balance))}` : ''}${due ? `، تاريخ الاستحقاق ${due}` : ''}.\nللعرض وتنزيل PDF: ${link}`
      : `السلام عليكم ${d.client.name}،\nعرض السعر ${d.number}${proj ? ` (${proj})` : ''}: الإجمالي ${m(t.total)}${due ? `، صالح حتى ${due}` : ''}.\nللعرض والموافقة عبر الإنترنت: ${link}`;
    return d.kind === 'invoice'
      ? `Assalamu alaikum ${d.client.name},\nYour invoice ${d.number}${proj ? ` for ${proj}` : ''}: ${m(t.total)}${t.paid > 0 ? `, balance ${m(Math.max(0, t.balance))}` : ''}${plan.next ? `, due now ${m(plan.next.remaining)}` : ''}${due ? `, due ${due}` : ''}.\nView & download PDF: ${link}`
      : `Assalamu alaikum ${d.client.name},\nOur quotation ${d.number}${proj ? ` for ${proj}` : ''}: ${m(t.total)}${due ? `, valid until ${due}` : ''}.\nView, choose a package and accept online: ${link}`;
  })();
  const emailDoc = () => act('maildoc', async () => {
    const r = await billingApi<{ result: string }>('email_doc', { id: d.id });
    const why: Record<string, string> = {
      no_email: 'This client has no email address. Add one under Clients.',
      not_set_up: 'Email is not set up yet (Dashboard → Meet / Zoom / Email → Resend). The Email app button below still works.',
      failed: 'The email service refused it. Check the Resend key and sender on the Meet / Zoom / Email page.',
      draft: 'Issue it first.',
    };
    if (r.result !== 'sent') throw new Error(why[r.result] || 'Not sent.');
  }, `${d.kind === 'invoice' ? 'Invoice' : 'Quotation'} ${d.number} emailed to ${d.client.email}.`);

  const savePayment = () => pay && act('pay', async () => {
    if (!pay.amount) throw new Error('Enter the amount.');
    const r = await billingApi<{ doc: BillingDoc; paymentId: string; emailed: boolean }>('pay', { id: d.id, notify: pay.notify, payment: { amount: pay.refund ? -pay.amount : pay.amount, method: pay.method, reference: pay.reference, note: pay.note, paidAt: new Date(`${pay.date}T12:00:00`).toISOString() } });
    setPay(null);
    setSent({ paymentId: r.paymentId, emailed: r.emailed });
    return r.doc;
  }, pay.refund ? 'Refund recorded.' : 'Payment recorded — the receipt is ready.');

  /** WhatsApp message for one receipt: amount, what is still due, and the link that opens that receipt. */
  const receiptMsg = (p: Payment) => {
    const upTo = d.payments.findIndex(x => x.id === p.id);
    const paid = d.payments.slice(0, upTo + 1).reduce((s2, x) => s2 + x.amount, 0);
    const due = Math.max(0, t.total - paid);
    const rl = `${link}?r=${encodeURIComponent(p.id)}`;
    if (lang === 'bn') return p.amount < 0
      ? `আসসালামু আলাইকুম ${d.client.name}, ইনভয়েস ${d.number} এর ${m(-p.amount)} ফেরত দেওয়া হয়েছে। রসিদ ${p.number}: ${rl}`
      : `আসসালামু আলাইকুম ${d.client.name}, ধন্যবাদ — ইনভয়েস ${d.number} এর জন্য ${m(p.amount)} পেয়েছি। ${due > 0 ? `বাকি: ${m(due)}।` : 'ইনভয়েস সম্পূর্ণ পরিশোধিত।'} রসিদ ${p.number}: ${rl}`;
    if (lang === 'ar') return p.amount < 0
      ? `السلام عليكم ${d.client.name}، أعدنا ${m(-p.amount)} من الفاتورة ${d.number}. الإيصال ${p.number}: ${rl}`
      : `السلام عليكم ${d.client.name}، شكراً لكم — استلمنا ${m(p.amount)} للفاتورة ${d.number}. ${due > 0 ? `المتبقي: ${m(due)}.` : 'تم سداد الفاتورة بالكامل.'} الإيصال ${p.number}: ${rl}`;
    return p.amount < 0
      ? `Assalamu alaikum ${d.client.name}, we have refunded ${m(-p.amount)} for invoice ${d.number}. Receipt ${p.number}: ${rl}`
      : `Assalamu alaikum ${d.client.name}, thank you — we received ${m(p.amount)} for invoice ${d.number}. ${due > 0 ? `Remaining: ${m(due)}.` : 'The invoice is now paid in full.'} Receipt ${p.number}: ${rl}`;
  };
  const emailOne = (p: Payment) => act('mail', async () => {
    const r = await billingApi<{ emailed: boolean }>('email_receipt', { id: d.id, paymentId: p.id });
    if (!r.emailed) throw new Error('Not sent: the email service (Meet / Zoom / Email page) is not set up, or the client has no email.');
  }, `Receipt ${p.number} emailed to ${d.client.email}.`);

  return (
    <div>
      {portal}
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <button className={btnGhost} onClick={onBack} aria-label="Back"><ArrowLeft size={14} /><span className="hidden sm:inline">Back</span></button>
          <div className="min-w-0">
            <h1 className="flex flex-wrap items-center gap-2 font-display text-xl font-bold text-white sm:text-2xl">{d.number || `Draft ${kindWord}`} <Pill tone={isOverdue(d) ? 'red' : st.tone}>{isOverdue(d) ? 'Overdue' : st.label}</Pill></h1>
            <p className="text-sm text-slate-400">{d.client.company || d.client.name} · {money(t.total, cur)}{d.kind === 'invoice' && d.status !== 'draft' ? ` · balance ${money(Math.max(0, t.balance), cur)}` : ''}</p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <button className={btnGhost} onClick={() => print(doc())}><Printer size={14} />Download PDF</button>
          {d.status !== 'void' && d.status !== 'converted' && <button className={btnGhost} onClick={() => onEdit(d)}><Pencil size={14} />Edit</button>}
          <button className={btnGhost} disabled={!!busy} onClick={() => act('dup', async () => { const n = await call('duplicate', { id: d.id }); onOpen(n); }, 'Copied as a new draft.')}><CopyPlus size={14} />Duplicate</button>
          {d.status === 'draft' && <button className={btnPrimary} disabled={!!busy} onClick={() => act('issue', () => call('issue', { id: d.id }), d.kind === 'invoice' ? 'Invoice issued.' : 'Quotation sent.')}>{busy === 'issue' && <Loader2 size={14} className="animate-spin" />}<Check size={14} />{d.kind === 'invoice' ? 'Issue invoice' : 'Mark as sent'}</button>}
        </div>
      </div>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_380px]">
        <div className="order-2 min-w-0 rounded-xl bg-[#e9e4f5] p-2 sm:p-5 xl:order-1"><FitA4>{doc()}</FitA4></div>

        <div className="order-1 min-w-0 space-y-5 xl:order-2">
          {link && (
            <Card title="Share with the client" hint="The link shows this document with a Download PDF button. It is private: only people with the link can open it.">
              <div className="flex gap-2"><input className={`${input} text-xs`} readOnly value={link} onFocus={e => e.target.select()} /><button className={btnGhost} onClick={() => { navigator.clipboard?.writeText(link); flash('ok', 'Link copied.'); }}><Copy size={14} /></button></div>
              <div className="mt-3 flex flex-wrap gap-2">
                <a className={btnPrimary} href={wa(msg)} target="_blank" rel="noopener"><MessageCircle size={14} />WhatsApp</a>
                {d.client.email && d.status !== 'void' && <button className={btnPrimary} disabled={!!busy} onClick={emailDoc}>{busy === 'maildoc' ? <Loader2 size={14} className="animate-spin" /> : <Mail size={14} />}Send email</button>}
                {d.client.email && <a className={btnGhost} href={`mailto:${d.client.email}?subject=${encodeURIComponent(`${d.kind === 'invoice' ? 'Invoice' : 'Quotation'} ${d.number}`)}&body=${encodeURIComponent(msg)}`}><Mail size={14} />Email app</a>}
                <a className={btnGhost} href={link} target="_blank" rel="noopener"><Link2 size={14} />Open</a>
                {typeof navigator !== 'undefined' && 'share' in navigator && <button className={btnGhost} onClick={() => navigator.share({ title: `${d.kind === 'invoice' ? 'Invoice' : 'Quotation'} ${d.number}`, text: msg, url: link }).catch(() => {})}><Link2 size={14} />Share…</button>}
              </div>
            </Card>
          )}

          {d.kind === 'quotation' && d.status !== 'draft' && (
            <Card title="Client's answer">
              {d.acceptance && (
                <div className="mb-3 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-sm text-emerald-100">
                  Accepted online by <b>{d.acceptance.name}</b> · {fmtDate(d.acceptance.at)}{pkg ? <> · package <b>{pkg.name}</b></> : null}
                  {d.addons?.length ? <div className="text-xs">Add-ons: {d.lines.filter(l => d.addons!.includes(l.id)).map(l => l.title).join(', ')}</div> : null}
                  {d.acceptance.note && <div className="mt-1 text-xs italic">“{d.acceptance.note}”</div>}
                </div>
              )}
              {d.status === 'converted' ? <p className="text-sm text-emerald-300">Turned into an invoice.</p> : (
                <div className="flex flex-wrap gap-2">
                  <button className={btnPrimary} disabled={!!busy} onClick={() => act('convert', async () => { const inv = await call('convert', { id: d.id }); onOpen(inv); }, 'Draft invoice created from the quotation.')}><FileText size={14} />Accepted → make invoice</button>
                  {d.status !== 'rejected' && <button className={btnGhost} disabled={!!busy} onClick={() => act('rej', () => call('quote_status', { id: d.id, status: 'rejected' }), 'Marked as declined.')}><X size={14} />Declined</button>}
                  {d.status === 'rejected' && <button className={btnGhost} disabled={!!busy} onClick={() => act('sent', () => call('quote_status', { id: d.id, status: 'sent' }))}>Reopen</button>}
                </div>
              )}
            </Card>
          )}

          {d.kind === 'invoice' && d.status !== 'draft' && (
            <Card title="Payments & receipts" hint={`Paid ${money(t.paid, cur)} of ${money(t.total, cur)}.`}>
              {sent && (() => { const p = d.payments.find(x => x.id === sent.paymentId); return p ? (
                <div className="mb-4 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-sm text-emerald-100">
                  <b>{p.number}</b> saved. {sent.emailed ? <>Emailed to {d.client.email} ✓</> : d.client.email ? 'Not emailed (set up email under Meet / Zoom / Email).' : 'No email on file for this client.'}
                  <a className={`${btnPrimary} mt-2`} href={wa(receiptMsg(p))} target="_blank" rel="noopener"><MessageCircle size={14} />Send on WhatsApp</a>
                </div>
              ) : null; })()}
              {d.payments.length > 0 && (
                <ul className="mb-4 divide-y divide-white/10">
                  {d.payments.map((p: Payment) => (
                    <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm">
                      <div><b className={p.amount < 0 ? 'text-rose-300' : 'text-white'}>{money(p.amount, cur)}</b> <span className="text-slate-400">· {p.method} · {fmtDate(p.paidAt)}</span><div className="text-xs text-slate-500">{p.number}{p.reference ? ` · ${p.reference}` : ''}</div></div>
                      <div className="flex flex-wrap gap-1">
                        <button className={btnGhost} onClick={() => print(doc({ kind: 'receipt', payment: p }))}><Receipt size={14} />Receipt</button>
                        <a className={btnGhost} href={wa(receiptMsg(p))} target="_blank" rel="noopener" aria-label="Send on WhatsApp"><MessageCircle size={14} /></a>
                        {d.client.email && <button className={btnGhost} disabled={!!busy} onClick={() => emailOne(p)} aria-label="Email again"><Mail size={14} /></button>}
                        <button className="rounded p-2 text-slate-400 hover:bg-white/10 hover:text-red-300" aria-label="Remove" onClick={() => confirm(`Remove ${p.number}? Use this only for a mistake — for money returned, record a refund.`) && act('unpay', () => call('unpay', { id: d.id, paymentId: p.id }), 'Removed.')}><Trash2 size={14} /></button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
              {plan.rows.length > 0 && (
                <ul className="mb-4 space-y-1.5 text-sm">
                  {plan.rows.map((r, i) => (
                    <li key={r.stage.id} className="flex flex-wrap items-center gap-2">
                      <span className={`flex h-6 w-6 items-center justify-center rounded-full text-xs font-bold ${r.paid ? 'bg-emerald-500/20 text-emerald-300' : 'bg-white/10 text-slate-300'}`}>{i + 1}</span>
                      <span className="text-slate-200">{r.stage.label}</span><span className="text-slate-500">{r.stage.percent}% · {money(r.amount, cur)}</span>
                      {r.paid ? <span className="ml-auto text-xs font-bold text-emerald-300">Paid ✓</span>
                        : d.status !== 'void' && <button className="ml-auto rounded-full bg-fuchsia-600/80 px-3 py-1 text-xs font-bold text-white hover:bg-fuchsia-600" onClick={() => setPay({ amount: r.remaining, method: cfg.methods.find(x => x.active)?.label || 'Bank transfer', reference: '', date: today(), note: r.stage.label, refund: false, notify: true })}>Record {money(r.remaining, cur)}</button>}
                    </li>
                  ))}
                </ul>
              )}
              {d.status !== 'void' && (pay ? (
                <div className="space-y-3">
                  <div className="grid grid-cols-2 gap-3">
                    <Field label={`Amount (${cur.code})`}><MoneyInput value={pay.amount} currency={cur} onChange={amount => setPay({ ...pay, amount })} /></Field>
                    <Field label="Date"><input type="date" className={input} value={pay.date} onChange={e => setPay({ ...pay, date: e.target.value })} /></Field>
                    <Field label="Method"><select className={input} value={pay.method} onChange={e => setPay({ ...pay, method: e.target.value })}>{cfg.methods.map(m => <option key={m.id}>{m.label}</option>)}</select></Field>
                    <Field label="Reference / TrxID"><input className={input} value={pay.reference} onChange={e => setPay({ ...pay, reference: e.target.value })} /></Field>
                  </div>
                  <Field label="Note on the receipt (optional)"><input className={input} value={pay.note} onChange={e => setPay({ ...pay, note: e.target.value })} /></Field>
                  <label className="flex items-center gap-2 text-sm text-slate-300"><input type="checkbox" checked={pay.refund} onChange={e => setPay({ ...pay, refund: e.target.checked })} />This is a refund (money returned)</label>
                  {d.client.email ? <label className="flex items-center gap-2 text-sm text-slate-300"><input type="checkbox" checked={pay.notify} onChange={e => setPay({ ...pay, notify: e.target.checked })} />Email the receipt to {d.client.email}</label>
                    : <p className="text-xs text-slate-400">No email on file — you can send the receipt on WhatsApp after saving.</p>}
                  <div className="flex gap-2"><button className={btnPrimary} disabled={!!busy} onClick={savePayment}>{busy === 'pay' && <Loader2 size={14} className="animate-spin" />}Save payment</button><button className={btnGhost} onClick={() => setPay(null)}>Cancel</button></div>
                </div>
              ) : t.balance > 0 || t.paid > 0 ? (
                <div className="flex flex-wrap gap-2">
                  {t.balance > 0 && <button className={btnPrimary} onClick={() => setPay({ amount: t.balance, method: cfg.methods.find(m => m.active)?.label || 'Bank transfer', reference: '', date: today(), note: '', refund: false, notify: true })}><Receipt size={14} />Record payment</button>}
                  {t.paid > 0 && <button className={btnGhost} onClick={() => setPay({ amount: undefined, method: cfg.methods.find(m => m.active)?.label || 'Bank transfer', reference: '', date: today(), note: '', refund: true, notify: true })}>Refund</button>}
                </div>
              ) : null)}
            </Card>
          )}

          {d.kind === 'invoice' && d.status !== 'draft' && d.status !== 'void' && (
            <Card title="Cancel this invoice">
              {voiding === null ? <button className={btnGhost} onClick={() => setVoiding('')}><Ban size={14} />Void invoice</button> : (
                <div className="space-y-2">
                  <input className={input} placeholder="Reason (kept with the invoice)" value={voiding} onChange={e => setVoiding(e.target.value)} />
                  <div className="flex gap-2"><button className={btnPrimary} disabled={!!busy} onClick={() => act('void', () => call('void', { id: d.id, reason: voiding }), 'Invoice voided.').then(() => setVoiding(null))}>Void</button><button className={btnGhost} onClick={() => setVoiding(null)}>Cancel</button></div>
                </div>
              )}
            </Card>
          )}
          {d.status === 'void' && d.voidReason && <Card title="Voided"><p className="text-sm text-slate-300">{d.voidReason}</p></Card>}

          {d.status === 'draft' && (
            <Card title="Draft">
              <button className={btnGhost} disabled={!!busy} onClick={() => confirm('Delete this draft?') && act('del', async () => { await billingApi('delete', { id: d.id }); onBack(); }, 'Draft deleted.')}><Trash2 size={14} />Delete draft</button>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
};
