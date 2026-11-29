import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, ExternalLink, Loader2, Mail, MessageCircle, Receipt, Search, Wallet } from 'lucide-react';
import { adminApi } from '../api';
import { Card, Empty, Field, PageHead, Pill, Stat, Toggle, btnGhost, btnPrimary, input } from '../ui';
import { useT } from '../i18n';
import { MoneyInput } from '../billing/shared';
import { currencyOf } from '../../../shared/billing';
import type { FeeDue, FeeStatus, TutoringSettings } from '../../../shared/tutoring';
import { Chips, Modal, fmtDay, money, monthLabel, waLink, type PageProps } from './shared';
import { PortalFeeClaims } from '../portal/PortalAccess';

type Totals = Record<string, Record<string, { expected: number; received: number; outstanding: number; count: number; paid: number }>>;
type Data = { today: string; dues: FeeDue[]; totals: Totals; months: string[]; settings: TutoringSettings; reminders: Record<string, { kind: string; at: string }[]> };
type Filter = 'month' | 'overdue' | 'unpaid' | 'paid' | 'all';

const statusTone = (s: FeeStatus) => (s === 'paid' ? 'green' : s === 'overdue' ? 'red' : s === 'partial' ? 'fuchsia' : s === 'due' ? 'amber' : 'slate') as 'green' | 'red' | 'fuchsia' | 'amber' | 'slate';

const PayForm = ({ due, methods, onClose, onDone, flash }: { due: FeeDue; methods: string[]; onClose: () => void; onDone: () => void; flash: PageProps['flash'] }) => {
  const t = useT();
  const [f, setF] = useState({ amount: due.balance as number | undefined, method: methods[0] || 'Cash', reference: '', paidAt: new Date().toISOString().slice(0, 10), email: !!due.email });
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<{ receipt: string; link: string } | null>(null);
  const go = async () => {
    setBusy(true);
    try {
      const r = await adminApi<{ receipt: string; link: string }>('tut_fee_pay', { studentId: due.studentId, month: due.month, amount: f.amount, method: f.method, reference: f.reference, paidAt: `${f.paidAt}T12:00:00.000Z`, email: f.email });
      setDone(r); flash('ok', t('Payment recorded — receipt {n}.', { n: r.receipt })); onDone();
    } catch (e: any) { flash('err', e.message); } finally { setBusy(false); }
  };
  return (
    <Modal title={t('Record payment — {name}', { name: due.name })} onClose={onClose}>
      {done ? (
        <div className="space-y-4 text-center">
          <CheckCircle2 size={40} className="mx-auto text-emerald-500" />
          <p className="text-sm text-a-ink-2">{t('Receipt {n} was made through billing.', { n: done.receipt })}</p>
          <div className="flex flex-wrap justify-center gap-2">
            <a className={btnPrimary} href={done.link} target="_blank" rel="noreferrer"><Receipt size={14} />{t('Open receipt')}</a>
            {due.phone && <a className={btnGhost} href={waLink(due.phone, t('Assalamu alaikum. We received the fee for {name} ({month}). Your receipt: {link}', { name: due.name, month: monthLabel(due.month), link: done.link }))} target="_blank" rel="noreferrer"><MessageCircle size={14} />{t('Send on WhatsApp')}</a>}
            <button className={btnGhost} onClick={onClose}>{t('Close')}</button>
          </div>
        </div>
      ) : (
        <>
          <p className="mb-4 text-sm text-a-muted">{monthLabel(due.month)} · {t('due {date}', { date: fmtDay(due.dueDate) })} · {t('balance {amount}', { amount: money(due.balance, due.currency) })}</p>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t('Amount received')}><MoneyInput value={f.amount} currency={currencyOf(due.currency)} onChange={amount => setF({ ...f, amount })} /></Field>
            <Field label={t('Date')}><input type="date" className={input} value={f.paidAt} onChange={e => setF({ ...f, paidAt: e.target.value })} /></Field>
            <Field label={t('Method')}>
              <input className={input} list="fee-methods" value={f.method} onChange={e => setF({ ...f, method: e.target.value })} />
              <datalist id="fee-methods">{methods.map(m => <option key={m} value={m} />)}</datalist>
            </Field>
            <Field label={t('Reference / transaction ID')}><input className={input} value={f.reference} onChange={e => setF({ ...f, reference: e.target.value })} /></Field>
            {due.email && <div className="sm:col-span-2"><Toggle checked={f.email} onChange={email => setF({ ...f, email })}>{t('Email the receipt to {email}', { email: due.email })}</Toggle></div>}
          </div>
          <div className="mt-5 flex gap-2">
            <button className={btnPrimary} disabled={busy || !f.amount} onClick={go}>{busy ? <Loader2 size={14} className="animate-spin" /> : <Wallet size={14} />}{t('Record payment')}</button>
            <button className={btnGhost} onClick={onClose}>{t('Cancel')}</button>
          </div>
        </>
      )}
    </Modal>
  );
};

/**
 * Tutoring → Fees & packages (PageId 'fees'): monthly dues worked out from each student's fee and fee day (no cron);
 * recording a payment issues that month's invoice and receipt through billing. Reminders by WhatsApp and email.
 */
export const FeesPage = ({ doc, flash, go }: PageProps) => {
  const t = useT();
  const [d, setD] = useState<Data | null>(null);
  const [filter, setFilter] = useState<Filter>('month');
  const [q, setQ] = useState('');
  const [paying, setPaying] = useState<FeeDue | null>(null);
  const [busy, setBusy] = useState('');
  const load = useCallback(() => adminApi<Data>('tut_fees').then(setD).catch(e => flash('err', e.message)), [flash]);
  useEffect(() => { load(); }, [load]);
  const month = d?.today.slice(0, 7) || '';
  const rows = useMemo(() => (d?.dues || []).filter(x => filter === 'all' ? true : filter === 'month' ? x.month === month : filter === 'overdue' ? x.status === 'overdue' || (x.status === 'partial' && x.daysLate > (d?.settings.overdueAfter || 0)) : filter === 'unpaid' ? x.balance > 0 : x.status === 'paid' && x.month === month)
    .filter(x => !q || `${x.name} ${x.plan} ${x.phone}`.toLowerCase().includes(q.toLowerCase())), [d, filter, q, month]);
  const methods = [...new Set(['Cash', ...doc.appointments.payment.methods.map(m => m.label), 'Bank transfer'])];
  const cur = d?.totals[month] || {};
  const overdue = (d?.dues || []).filter(x => x.status === 'overdue');
  const overdueAmt: Record<string, number> = {};
  for (const x of overdue) overdueAmt[x.currency] = (overdueAmt[x.currency] || 0) + x.balance;
  const fmt = (m: Record<string, number>) => Object.entries(m).filter(([, v]) => v).map(([c, v]) => money(v, c)).join(' · ') || '—';
  const pick = (k: 'expected' | 'received' | 'outstanding') => Object.fromEntries(Object.entries(cur).map(([c, v]) => [c, v[k]]));
  const reminderText = (x: FeeDue) => t('Assalamu alaikum. A gentle reminder: the fee for {name} for {month} ({amount}) is due on {date}. If you have already paid, please ignore this message. JazakAllahu khairan.', { name: x.name, month: monthLabel(x.month), amount: money(x.balance, x.currency), date: fmtDay(x.dueDate) });
  const noteWa = (x: FeeDue) => { adminApi('tut_fee_note', { key: x.key, kind: 'whatsapp' }).catch(() => undefined); };
  const email = async (x: FeeDue) => {
    setBusy(x.key);
    try { await adminApi('tut_fee_email', { key: x.key }); flash('ok', t('Reminder sent by email.')); load(); } catch (e: any) { flash('err', e.message); } finally { setBusy(''); }
  };
  const statusLabel = (s: FeeStatus) => (s === 'paid' ? t('Paid') : s === 'partial' ? t('Part paid') : s === 'upcoming' ? t('Upcoming') : s === 'due' ? t('Due') : t('Overdue'));
  const last = (x: FeeDue) => (d?.reminders[x.key] || []).slice(-1)[0];

  return (
    <>
      <PageHead title={t('Fees & packages')} sub={t('Each student’s monthly fee and fee day make the dues below. Recording a payment issues the month’s receipt through billing.')}
        action={go ? <button className={btnGhost} onClick={() => go('students')}>{t('Students and fees')}</button> : undefined} />
      <PortalFeeClaims doc={doc} flash={flash} onChanged={load} />
      {!d ? <div className="flex justify-center py-24"><Loader2 className="animate-spin text-fuchsia-500" /></div> : <>
        <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Stat icon={<Wallet size={17} />} label={t('Expected this month')} value={fmt(pick('expected'))} sub={monthLabel(month)} accent="purple" onClick={() => setFilter('month')} />
          <Stat icon={<CheckCircle2 size={17} />} label={t('Received this month')} value={fmt(pick('received'))} sub={t('{n} paid', { n: Object.values(cur).reduce((n, v) => n + v.paid, 0) })} accent="green" onClick={() => setFilter('paid')} />
          <Stat icon={<Receipt size={17} />} label={t('Still due this month')} value={fmt(pick('outstanding'))} accent="amber" />
          <Stat icon={<AlertTriangle size={17} />} label={t('Overdue')} value={fmt(overdueAmt)} sub={t('{n} fees', { n: overdue.length })} accent="rose" alert={overdue.length > 0} onClick={() => setFilter('overdue')} />
        </div>
        <Card>
          <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-center">
            <Chips<Filter> value={filter} onChange={setFilter} items={[
              { id: 'month', label: monthLabel(month), n: d.dues.filter(x => x.month === month).length },
              { id: 'overdue', label: t('Overdue'), n: overdue.length },
              { id: 'unpaid', label: t('All unpaid'), n: d.dues.filter(x => x.balance > 0).length },
              { id: 'paid', label: t('Paid this month'), n: d.dues.filter(x => x.status === 'paid' && x.month === month).length },
              { id: 'all', label: t('All'), n: d.dues.length },
            ]} />
            <label className="relative lg:ms-auto lg:w-64"><Search size={14} className="absolute start-3 top-1/2 -translate-y-1/2 text-a-faint" /><input className={`${input} !ps-9`} placeholder={t('Search students')} value={q} onChange={e => setQ(e.target.value)} /></label>
          </div>
          {!rows.length ? <Empty>{d.dues.length ? t('Nothing here.') : t('No fees yet. Give students a monthly fee (Students → edit, or when you enrol them) and their dues appear here.')}</Empty> : (
            <ul className="divide-y divide-a-line">
              {rows.map(x => {
                const r = last(x);
                return (
                  <li key={x.key} className="flex flex-wrap items-center gap-x-3 gap-y-2 py-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2"><span className="text-sm font-semibold text-a-ink">{x.name}</span>{x.plan && <span className="text-xs font-semibold text-fuchsia-600">{x.plan}</span>}<Pill tone={statusTone(x.status)}>{statusLabel(x.status)}</Pill></div>
                      <div className="mt-0.5 text-xs text-a-faint">{[monthLabel(x.month), t('due {date}', { date: fmtDay(x.dueDate) }), x.status === 'overdue' ? t('{n} days late', { n: x.daysLate }) : '', r ? t('reminded {date}', { date: fmtDay(r.at) }) : ''].filter(Boolean).join(' · ')}</div>
                    </div>
                    <div className="text-end">
                      <div className="text-sm font-bold tabular-nums text-a-ink">{money(x.balance > 0 ? x.balance : x.amount, x.currency)}</div>
                      {x.paid > 0 && x.balance > 0 && <div className="text-xs text-a-faint">{t('{paid} of {total} paid', { paid: money(x.paid, x.currency), total: money(x.amount, x.currency) })}</div>}
                    </div>
                    {x.balance > 0 && x.phone && <a className="grid h-9 w-9 place-items-center rounded-lg text-emerald-600 hover:bg-a-hover" href={waLink(x.phone, reminderText(x))} target="_blank" rel="noreferrer" onClick={() => noteWa(x)} title={t('Remind on WhatsApp')} aria-label={t('Remind on WhatsApp')}><MessageCircle size={15} /></a>}
                    {x.balance > 0 && x.email && <button className="grid h-9 w-9 place-items-center rounded-lg text-a-ink-2 hover:bg-a-hover" disabled={!!busy} onClick={() => email(x)} title={t('Remind by email')} aria-label={t('Remind by email')}>{busy === x.key ? <Loader2 size={15} className="animate-spin" /> : <Mail size={15} />}</button>}
                    {x.invoiceId && go && <button className="grid h-9 w-9 place-items-center rounded-lg text-a-muted hover:bg-a-hover" onClick={() => go('receipts')} title={t('Receipts')} aria-label={t('Receipts')}><ExternalLink size={15} /></button>}
                    {x.balance > 0 ? <button className={btnPrimary} onClick={() => setPaying(x)}><Wallet size={14} />{t('Record payment')}</button> : <CheckCircle2 size={18} className="mx-2 text-emerald-500" />}
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
        <Card className="mt-6" title={t('Totals by month')} hint={t('Fees expected and received per month. Tutoring income also shows on its own in Money → Reports.')}>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[520px] text-sm">
              <thead><tr className="border-b border-a-line text-xs uppercase tracking-wide text-a-faint"><th className="py-2 text-start">{t('Month')}</th><th className="text-end">{t('Expected')}</th><th className="text-end">{t('Received')}</th><th className="text-end">{t('Still due')}</th><th className="text-end">{t('Paid')}</th></tr></thead>
              <tbody>
                {[...d.months].reverse().map(m => {
                  const row = d.totals[m] || {};
                  const sum = (k: 'expected' | 'received' | 'outstanding') => fmt(Object.fromEntries(Object.entries(row).map(([c, v]) => [c, v[k]])));
                  const total = Object.values(row);
                  const pct = total.reduce((n, v) => n + v.expected, 0) ? Math.round((total.reduce((n, v) => n + v.received, 0) / total.reduce((n, v) => n + v.expected, 0)) * 100) : 0;
                  return (
                    <tr key={m} className="border-b border-a-line/60">
                      <td className="py-2.5 font-semibold text-a-ink">{monthLabel(m)}</td>
                      <td className="text-end tabular-nums">{sum('expected')}</td><td className="text-end tabular-nums text-emerald-600">{sum('received')}</td><td className="text-end tabular-nums text-amber-600">{sum('outstanding')}</td>
                      <td className="text-end"><span className="inline-flex items-center gap-2"><span className="h-1.5 w-16 overflow-hidden rounded-full bg-a-track"><span className="block h-full rounded-full bg-emerald-500" style={{ width: `${pct}%` }} /></span><span className="text-xs tabular-nums text-a-muted">{pct}%</span></span></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      </>}
      {paying && <PayForm due={paying} methods={methods} flash={flash} onClose={() => setPaying(null)} onDone={load} />}
    </>
  );
};
