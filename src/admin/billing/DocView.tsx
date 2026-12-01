import React, { useState } from 'react';
import { ArrowLeft, Ban, BellRing, Check, Copy, CopyPlus, FileText, Link2, Loader2, Mail, MessageCircle, Pencil, Printer, Receipt, Trash2, X } from 'lucide-react';
import { activePackage, computeTotals, dueNowAmount, money, primaryLang, printOf, stagePlan, waNumber, type BillingConfig, type BillingDoc, type Payment } from '../../../shared/billing';
import { DocumentA4 } from '../../billing/DocumentA4';
import { usePrint } from '../../billing/print';
import { FitA4 } from '../../billing/PublicDoc';
import { useT } from '../i18n';
import { Card, Field, Pill, Toggle, btnGhost, btnPrimary, input } from '../ui';
import { MoneyInput, STATUS_LABEL, billingApi, curOf, fmtDate, isOverdue, publicLink, today, type Flash } from './shared';
import { QuotationJobButton } from '../services/links';

export const DocView = ({ doc: initial, cfg, onBack, onEdit, onOpen, flash }: {
  doc: BillingDoc; cfg: BillingConfig; onBack: () => void; onEdit: (d: BillingDoc) => void; onOpen: (d: BillingDoc) => void; flash: Flash;
}) => {
  const t = useT();
  const [d, setD] = useState(initial);
  const [busy, setBusy] = useState('');
  const [pay, setPay] = useState<{ amount?: number; method: string; reference: string; date: string; note: string; refund: boolean; notify: boolean } | null>(null);
  const [sent, setSent] = useState<{ paymentId: string; emailed: boolean } | null>(null);
  const [voiding, setVoiding] = useState<string | null>(null);
  const { print, portal } = usePrint();
  const cur = curOf(d.currency, cfg);
  const tot = computeTotals(d, cfg.currencies);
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
  /** A WhatsApp button; without a client phone number it is shown disabled and explains why. */
  const noPhone = t("Add the client's phone number to send on WhatsApp.");
  const WaBtn = ({ text, className, children, label }: { text: string; className: string; children: React.ReactNode; label?: string }) => phone
    ? <a className={className} href={wa(text)} target="_blank" rel="noopener" aria-label={label}>{children}</a>
    : <button type="button" className={`${className} cursor-not-allowed opacity-50`} disabled title={noPhone} aria-label={label ? `${label} — ${noPhone}` : noPhone}>{children}</button>;
  const lang = primaryLang(printOf(d)); // messages go in the document's main language (English for bilingual ones)
  const m = (x: number) => money(x, cur, { bn: lang === 'bn' });
  const now = d.kind === 'invoice' ? dueNowAmount(d, tot) : 0;
  const steps = stagePlan(d.schedule, tot.total, d.kind === 'invoice' ? tot.paid : 0);
  // "Due now" in messages: the advance or the next plan step (shared/billing.ts dueNowAmount)
  const plan = { ...steps, next: now > 0 && now < tot.balance ? { remaining: now } : null };
  const pkg = activePackage(d);
  const proj = d.project?.title || '';
  /** The message to the client, written in the document's language only. */
  const msg = (() => {
    // The client reads this, so the date follows the document's language, not the dashboard's
    const due = d.dueDate ? fmtDate(d.dueDate, lang === 'bn' ? 'bn-BD' : lang === 'ar' ? 'ar-QA-u-nu-latn' : 'en-GB') : '';
    if (lang === 'bn') return d.kind === 'invoice'
      ? `আসসালামু আলাইকুম ${d.client.name},\nআপনার ইনভয়েস ${d.number}${proj ? ` (${proj})` : ''}: মোট ${m(tot.total)}${tot.paid > 0 ? `, বাকি ${m(Math.max(0, tot.balance))}` : ''}${plan.next ? `, এখন পরিশোধযোগ্য ${m(plan.next.remaining)}` : ''}${due ? `, শেষ তারিখ ${due}` : ''}।\nদেখুন ও PDF ডাউনলোড করুন: ${link}\nইনভয়েসের বাংলা QR স্ক্যান করে পরিশোধ করতে পারবেন।`
      : `আসসালামু আলাইকুম ${d.client.name},\nআমাদের কোটেশন ${d.number}${proj ? ` (${proj})` : ''}: মোট ${m(tot.total)}${due ? `, মেয়াদ ${due} পর্যন্ত` : ''}।\nদেখুন, প্যাকেজ বেছে নিন ও অনলাইনে গ্রহণ করুন: ${link}`;
    if (lang === 'ar') return d.kind === 'invoice'
      ? `السلام عليكم ${d.client.name}،\nفاتورتكم ${d.number}${proj ? ` (${proj})` : ''}: الإجمالي ${m(tot.total)}${tot.paid > 0 ? `، المتبقي ${m(Math.max(0, tot.balance))}` : ''}${due ? `، تاريخ الاستحقاق ${due}` : ''}.\nللعرض وتنزيل PDF: ${link}`
      : `السلام عليكم ${d.client.name}،\nعرض السعر ${d.number}${proj ? ` (${proj})` : ''}: الإجمالي ${m(tot.total)}${due ? `، صالح حتى ${due}` : ''}.\nللعرض والموافقة عبر الإنترنت: ${link}`;
    return d.kind === 'invoice'
      ? `Assalamu alaikum ${d.client.name},\nYour invoice ${d.number}${proj ? ` for ${proj}` : ''}: ${m(tot.total)}${tot.paid > 0 ? `, balance ${m(Math.max(0, tot.balance))}` : ''}${plan.next ? `, due now ${m(plan.next.remaining)}` : ''}${due ? `, due ${due}` : ''}.\nView & download PDF: ${link}`
      : `Assalamu alaikum ${d.client.name},\nOur quotation ${d.number}${proj ? ` for ${proj}` : ''}: ${m(tot.total)}${due ? `, valid until ${due}` : ''}.\nView, choose a package and accept online: ${link}`;
  })();
  const emailDoc = () => act('maildoc', async () => {
    const r = await billingApi<{ result: string }>('email_doc', { id: d.id });
    const why: Record<string, string> = {
      no_email: t('This client has no email address. Add one under Clients.'),
      not_set_up: t('Email is not set up yet (Settings → Integrations → Resend). The Email app button below still works.'),
      failed: t('The email service refused it. Check the Resend key and sender in Settings → Integrations.'),
      draft: t('Issue it first.'),
    };
    if (r.result !== 'sent') throw new Error(why[r.result] || t('Not sent.'));
  }, d.kind === 'invoice' ? t('Invoice {number} emailed to {email}.', { number: d.number || '', email: d.client.email || '' }) : t('Quotation {number} emailed to {email}.', { number: d.number || '', email: d.client.email || '' }));

  const savePayment = () => pay && act('pay', async () => {
    if (!pay.amount) throw new Error(t('Enter the amount.'));
    const r = await billingApi<{ doc: BillingDoc; paymentId: string; emailed: boolean }>('pay', { id: d.id, notify: pay.notify, payment: { amount: pay.refund ? -pay.amount : pay.amount, method: pay.method, reference: pay.reference, note: pay.note, paidAt: new Date(`${pay.date}T12:00:00`).toISOString() } });
    setPay(null);
    setSent({ paymentId: r.paymentId, emailed: r.emailed });
    return r.doc;
  }, pay.refund ? t('Refund recorded.') : t('Payment recorded — the receipt is ready.'));

  /** WhatsApp message for one receipt: amount, what is still due, and the link that opens that receipt. */
  const receiptMsg = (p: Payment) => {
    const upTo = d.payments.findIndex(x => x.id === p.id);
    const paid = d.payments.slice(0, upTo + 1).reduce((s2, x) => s2 + x.amount, 0);
    const due = Math.max(0, tot.total - paid);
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
    if (!r.emailed) throw new Error(t('Not sent: the email service (Settings → Integrations) is not set up, or the client has no email.'));
  }, t('Receipt {number} emailed to {email}.', { number: p.number, email: d.client.email || '' }));

  return (
    <div>
      {portal}
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <button className={btnGhost} onClick={onBack} aria-label={t('Back')}><ArrowLeft size={14} /><span className="hidden sm:inline">{t('Back')}</span></button>
          <div className="min-w-0">
            <h1 className="flex flex-wrap items-center gap-2 font-display text-xl font-bold text-a-ink sm:text-2xl">{d.number || (d.kind === 'invoice' ? t('Draft invoice') : t('Draft quotation'))} <Pill tone={isOverdue(d) ? 'red' : st.tone}>{isOverdue(d) ? t('Overdue') : t(st.label)}</Pill></h1>
            <p className="text-sm text-a-muted">{d.client.company || d.client.name} · {money(tot.total, cur)}{d.kind === 'invoice' && d.status !== 'draft' ? ` · ${t('balance {amount}', { amount: money(Math.max(0, tot.balance), cur) })}` : ''}</p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <button className={btnGhost} onClick={() => print(doc())}><Printer size={14} />{t('Download PDF')}</button>
          {d.status !== 'void' && d.status !== 'converted' && <button className={btnGhost} onClick={() => onEdit(d)}><Pencil size={14} />{t('Edit')}</button>}
          <button className={btnGhost} disabled={!!busy} onClick={() => act('dup', async () => { const n = await call('duplicate', { id: d.id }); onOpen(n); }, t('Copied as a new draft.'))}><CopyPlus size={14} />{t('Duplicate')}</button>
          {d.status === 'draft' && <button className={btnPrimary} disabled={!!busy} onClick={() => act('issue', () => call('issue', { id: d.id }), d.kind === 'invoice' ? t('Invoice issued.') : t('Quotation sent.'))}>{busy === 'issue' && <Loader2 size={14} className="animate-spin" />}<Check size={14} />{d.kind === 'invoice' ? t('Issue invoice') : t('Mark as sent')}</button>}
        </div>
      </div>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_380px]">
        <div className="order-2 min-w-0 rounded-xl bg-[#e9e4f5] p-2 sm:p-5 xl:order-1"><FitA4>{doc()}</FitA4></div>

        <div className="order-1 min-w-0 space-y-5 xl:order-2">
          {!link && d.status === 'draft' && (
            <Card title={t('Share with the client')} hint={d.kind === 'quotation'
              ? t('Mark this quotation as sent to create its private online link, WhatsApp and Email buttons. Your client can view, comment and accept online without logging in.')
              : t('Issue this invoice to create its private online link, WhatsApp and Email buttons. Your client can view balances, pay via QR and download receipts online.')}>
              <button className={btnPrimary} disabled={!!busy} onClick={() => act('issue', () => call('issue', { id: d.id }), d.kind === 'invoice' ? t('Invoice issued.') : t('Quotation sent.'))}>
                {busy === 'issue' && <Loader2 size={14} className="animate-spin" />}
                <Check size={14} />{d.kind === 'invoice' ? t('Issue invoice') : t('Mark as sent')}
              </button>
            </Card>
          )}
          {link && (
            <Card title={t('Share with the client')} hint={t('The link shows this document with a Download PDF button. It is private: only people with the link can open it.')}>
              <div className="flex gap-2"><input className={`${input} text-xs`} readOnly value={link} onFocus={e => e.target.select()} /><button className={btnGhost} onClick={() => { navigator.clipboard?.writeText(link); flash('ok', t('Link copied.')); }} aria-label={t('Copy link')}><Copy size={14} /></button></div>
              <div className="mt-3 flex flex-wrap gap-2">
                <WaBtn className={btnPrimary} text={msg}><MessageCircle size={14} />WhatsApp</WaBtn>
                {d.client.email && d.status !== 'void' && <button className={btnPrimary} disabled={!!busy} onClick={emailDoc}>{busy === 'maildoc' ? <Loader2 size={14} className="animate-spin" /> : <Mail size={14} />}{t('Send email')}</button>}
                {d.client.email && <a className={btnGhost} href={`mailto:${d.client.email}?subject=${encodeURIComponent(`${d.kind === 'invoice' ? 'Invoice' : 'Quotation'} ${d.number}`)}&body=${encodeURIComponent(msg)}`}><Mail size={14} />{t('Email app')}</a>}
                <a className={btnGhost} href={link} target="_blank" rel="noopener"><Link2 size={14} />{t('Open')}</a>
                {typeof navigator !== 'undefined' && 'share' in navigator && <button className={btnGhost} onClick={() => navigator.share({ title: `${d.kind === 'invoice' ? 'Invoice' : 'Quotation'} ${d.number}`, text: msg, url: link }).catch(() => {})}><Link2 size={14} />{t('Share…')}</button>}
              </div>
              {!phone && <p className="mt-2 text-xs text-amber-500">{noPhone}</p>}
            </Card>
          )}

          {d.kind === 'quotation' && d.status !== 'draft' && (
            <Card title={t("Client's answer")}>
              {d.acceptance && (
                <div className="mb-3 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-sm text-emerald-100">
                  {t('Accepted online by')} <b>{d.acceptance.name}</b> · {fmtDate(d.acceptance.at)}{pkg ? <> · {t('package')} <b>{pkg.name}</b></> : null}
                  {d.addons?.length ? <div className="text-xs">{t('Add-ons:')} {d.lines.filter(l => d.addons!.includes(l.id)).map(l => l.title).join(', ')}</div> : null}
                  {d.acceptance.note && <div className="mt-1 text-xs italic">“{d.acceptance.note}”</div>}
                </div>
              )}
              {/* Services → Active jobs: an accepted quotation becomes a job in one click */}
              {(d.status === 'accepted' || d.status === 'converted') && <div className="mb-3"><QuotationJobButton quotationId={d.id} flash={flash} /></div>}
              {d.status === 'converted' ? <p className="text-sm text-emerald-300">{t('Turned into an invoice.')}</p> : (
                <div className="flex flex-wrap gap-2">
                  <button className={btnPrimary} disabled={!!busy} onClick={() => act('convert', async () => { const inv = await call('convert', { id: d.id }); onOpen(inv); }, t('Draft invoice created from the quotation.'))}><FileText size={14} />{t('Accepted → make invoice')}</button>
                  {d.status !== 'rejected' && <button className={btnGhost} disabled={!!busy} onClick={() => act('rej', () => call('quote_status', { id: d.id, status: 'rejected' }), t('Marked as declined.'))}><X size={14} />{t('Declined')}</button>}
                  {d.status === 'rejected' && <button className={btnGhost} disabled={!!busy} onClick={() => act('sent', () => call('quote_status', { id: d.id, status: 'sent' }))}>{t('Reopen')}</button>}
                </div>
              )}
            </Card>
          )}

          {d.kind === 'invoice' && d.status !== 'draft' && (
            <Card title={t('Payments & receipts')} hint={t('Paid {paid} of {total}.', { paid: money(tot.paid, cur), total: money(tot.total, cur) })}>
              {sent && (() => { const p = d.payments.find(x => x.id === sent.paymentId); return p ? (
                <div className="mb-4 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-sm text-emerald-100">
                  <b>{p.number}</b> {t('saved.')} {sent.emailed ? t('Emailed to {email} ✓', { email: d.client.email || '' }) : d.client.email ? t('Not emailed (set up email in Settings → Integrations).') : t('No email on file for this client.')}
                  <WaBtn className={`${btnPrimary} mt-2`} text={receiptMsg(p)}><MessageCircle size={14} />{t('Send on WhatsApp')}</WaBtn>
                </div>
              ) : null; })()}
              {d.payments.length > 0 && (
                <ul className="mb-4 divide-y divide-a-line">
                  {d.payments.map((p: Payment) => (
                    <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm">
                      <div><b className={p.amount < 0 ? 'text-rose-300' : 'text-a-ink'}>{money(p.amount, cur)}</b> <span className="text-a-muted">· {p.method} · {fmtDate(p.paidAt)}</span><div className="text-xs text-a-faint">{p.number}{p.reference ? ` · ${p.reference}` : ''}</div></div>
                      <div className="flex flex-wrap gap-1">
                        <button className={btnGhost} onClick={() => print(doc({ kind: 'receipt', payment: p }))}><Receipt size={14} />{t('Receipt')}</button>
                        <WaBtn className={btnGhost} text={receiptMsg(p)} label={t('Send on WhatsApp')}><MessageCircle size={14} /></WaBtn>
                        {d.client.email && <button className={btnGhost} disabled={!!busy} onClick={() => emailOne(p)} aria-label={t('Email again')}><Mail size={14} /></button>}
                        {d.status !== 'void' && <button className="rounded p-2 text-a-muted hover:bg-a-hover hover:text-red-300" aria-label={t('Remove')} onClick={() => confirm(t('Remove {number}? Use this only for a mistake — for money returned, record a refund.', { number: p.number })) && act('unpay', () => call('unpay', { id: d.id, paymentId: p.id }), t('Removed.'))}><Trash2 size={14} /></button>}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
              {plan.rows.length > 0 && (
                <ul className="mb-4 space-y-1.5 text-sm">
                  {plan.rows.map((r, i) => (
                    <li key={r.stage.id} className="flex flex-wrap items-center gap-2">
                      <span className={`flex h-6 w-6 items-center justify-center rounded-full text-xs font-bold ${r.paid ? 'bg-emerald-500/20 text-emerald-300' : 'bg-a-hover text-a-ink-2'}`}>{i + 1}</span>
                      <span className="text-a-ink-2">{r.stage.label}</span><span className="text-a-faint">{r.stage.percent}% · {money(r.amount, cur)}</span>
                      {r.paid ? <span className="ml-auto text-xs font-bold text-emerald-300">{t('Paid ✓')}</span>
                        : d.status !== 'void' && <button className="ml-auto rounded-full bg-fuchsia-600/80 px-3 py-1 text-xs font-bold text-white hover:bg-fuchsia-600" onClick={() => setPay({ amount: r.remaining, method: cfg.methods.find(x => x.active)?.label || 'Bank transfer', reference: '', date: today(), note: r.stage.label, refund: false, notify: true })}>{t('Record {amount}', { amount: money(r.remaining, cur) })}</button>}
                    </li>
                  ))}
                </ul>
              )}
              {d.status !== 'void' && (pay ? (
                <div className="space-y-3">
                  <div className="grid grid-cols-2 gap-3">
                    <Field label={t('Amount ({code})', { code: cur.code })}><MoneyInput value={pay.amount} currency={cur} onChange={amount => setPay({ ...pay, amount })} /></Field>
                    <Field label={t('Date')}><input type="date" className={input} value={pay.date} onChange={e => setPay({ ...pay, date: e.target.value })} /></Field>
                    <Field label={t('Method')}><select className={input} value={pay.method} onChange={e => setPay({ ...pay, method: e.target.value })}>{cfg.methods.map(m => <option key={m.id}>{m.label}</option>)}</select></Field>
                    <Field label={t('Reference / TrxID')}><input className={input} value={pay.reference} onChange={e => setPay({ ...pay, reference: e.target.value })} /></Field>
                  </div>
                  <Field label={t('Note on the receipt (optional)')}><input className={input} value={pay.note} onChange={e => setPay({ ...pay, note: e.target.value })} /></Field>
                  <label className="flex items-center gap-2 text-sm text-a-ink-2"><input type="checkbox" checked={pay.refund} onChange={e => setPay({ ...pay, refund: e.target.checked })} />{t('This is a refund (money returned)')}</label>
                  {d.client.email ? <label className="flex items-center gap-2 text-sm text-a-ink-2"><input type="checkbox" checked={pay.notify} onChange={e => setPay({ ...pay, notify: e.target.checked })} />{t('Email the receipt to {email}', { email: d.client.email })}</label>
                    : <p className="text-xs text-a-muted">{t('No email on file — you can send the receipt on WhatsApp after saving.')}</p>}
                  <div className="flex gap-2"><button className={btnPrimary} disabled={!!busy} onClick={savePayment}>{busy === 'pay' && <Loader2 size={14} className="animate-spin" />}{t('Save payment')}</button><button className={btnGhost} onClick={() => setPay(null)}>{t('Cancel')}</button></div>
                </div>
              ) : tot.balance > 0 || tot.paid > 0 ? (
                <div className="flex flex-wrap gap-2">
                  {tot.balance > 0 && <button className={btnPrimary} onClick={() => setPay({ amount: tot.balance, method: cfg.methods.find(m => m.active)?.label || 'Bank transfer', reference: '', date: today(), note: '', refund: false, notify: true })}><Receipt size={14} />{t('Record payment')}</button>}
                  {tot.paid > 0 && <button className={btnGhost} onClick={() => setPay({ amount: undefined, method: cfg.methods.find(m => m.active)?.label || 'Bank transfer', reference: '', date: today(), note: '', refund: true, notify: true })}>{t('Refund')}</button>}
                </div>
              ) : null)}
            </Card>
          )}

          {d.kind === 'invoice' && d.status !== 'draft' && d.status !== 'void' && (
            <Card title={<span className="flex items-center gap-2"><BellRing size={15} className="text-fuchsia-500" />{t('Automatic reminders')}</span>}
              hint={!d.client.email ? t('This client has no email, so reminders cannot go out. They appear in your daily summary with a WhatsApp button.') : undefined}>
              <Toggle checked={!d.remindersOff} onChange={on => act('rem', () => call('reminders_pause', { id: d.id, off: !on }), on ? t('Reminders on for this invoice.') : t('Reminders paused for this invoice.'))}>{t('Send automatic reminders for this invoice')}</Toggle>
              {(d.reminders || []).length > 0 ? (
                <ul className="mt-3 divide-y divide-a-line text-sm">
                  {[...(d.reminders || [])].reverse().map(x => (
                    <li key={x.key + x.at} className="flex flex-wrap justify-between gap-2 py-1.5">
                      <span className="text-a-ink">{({ before_due: t('Before the due date'), due: t('Due today'), overdue: t('Overdue'), renewal: t('Renewal') } as Record<string, string>)[x.kind]}</span>
                      <span className={x.ok ? 'text-a-muted' : 'text-rose-400'}>{fmtDate(x.at.slice(0, 10))} · {x.to}{x.pending ? ` … ${t('not confirmed yet')}` : x.ok ? ' ✓' : ` ✗ ${t('not sent, will retry')}`}</span>
                    </li>
                  ))}
                </ul>
              ) : <p className="mt-2 text-xs text-a-muted">{t('No reminder sent yet.')}</p>}
            </Card>
          )}

          {d.kind === 'invoice' && d.status !== 'draft' && d.status !== 'void' && (
            <Card title={t('Cancel this invoice')}>
              {voiding === null ? <button className={btnGhost} onClick={() => setVoiding('')}><Ban size={14} />{t('Void invoice')}</button> : (
                <div className="space-y-2">
                  <input className={input} placeholder={t('Reason (kept with the invoice)')} value={voiding} onChange={e => setVoiding(e.target.value)} />
                  <div className="flex gap-2"><button className={btnPrimary} disabled={!!busy} onClick={() => act('void', () => call('void', { id: d.id, reason: voiding }), t('Invoice voided.')).then(() => setVoiding(null))}>{t('Void invoice')}</button><button className={btnGhost} onClick={() => setVoiding(null)}>{t('Cancel')}</button></div>
                </div>
              )}
            </Card>
          )}
          {d.status === 'void' && d.voidReason && <Card title={t('Voided')}><p className="text-sm text-a-ink-2">{d.voidReason}</p></Card>}

          {d.status === 'draft' && (
            <Card title={t('Draft')}>
              <button className={btnGhost} disabled={!!busy} onClick={() => confirm(t('Delete this draft?')) && act('del', async () => { await billingApi('delete', { id: d.id }); onBack(); }, t('Draft deleted.'))}><Trash2 size={14} />{t('Delete draft')}</button>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
};
