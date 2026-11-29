import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle, ArrowLeft, Ban, CalendarClock, CalendarRange, CheckCircle2, Clock, ExternalLink, FileSignature, Loader2, MessageCircle, Pencil, Plus, Receipt, RefreshCw, RotateCcw, Save, Search, Trash2, Wrench, X,
} from 'lucide-react';
import { Card, Empty, Field, PageHead, Pill, Stat, Toggle, btnGhost, btnPrimary, input } from '../ui';
import { useT, type T } from '../i18n';
import { useLeaveGuard } from '../leaveGuard';
import { openBilling } from '../billing/BillingPage';
import { MoneyInput, STATUS_LABEL, curOf, fmtDate, type Client } from '../billing/shared';
import { useBillingConfig } from '../money/shared';
import { itemTitle } from '../money/Catalog';
import { money, waNumber, type BillingConfig } from '../../../shared/billing';
import {
  AMC_STATUSES, amcSoonDays, amcStatus, contractMonths, daysBetweenYmd, durationText, minutesByMonth, nextMonthToInvoice, nextTerm, termEnd, termFee,
  type AmcContract, type AmcDefaults, type AmcLog, type AmcStatus, type AmcSummary,
} from '../../../shared/services';
import { Drawer, adminGo, chipCls, countCls, svcApi, takeServicesIntent, useClients, type Flash } from './shared';

type InvInfo = Record<string, { number: string | null; status: string; total: number; paid: number }>;
type ListData = { contracts: AmcSummary[]; defaults: AmcDefaults; invoices: InvInfo; today: string };
const rid = () => Math.random().toString(36).slice(2, 10);

export const amcStatusLabel = (s: AmcStatus, t: T) => ({ active: t('Active'), expiring: t('Expiring soon'), expired: t('Expired'), renewed: t('Renewed'), cancelled: t('Cancelled') }[s]);
const TONE: Record<AmcStatus, 'slate' | 'green' | 'red' | 'amber' | 'fuchsia'> = { active: 'green', expiring: 'amber', expired: 'red', renewed: 'fuchsia', cancelled: 'slate' };
const monthName = (ym: string, lang: string) => new Intl.DateTimeFormat(lang === 'bn' ? 'bn-BD' : lang === 'ar' ? 'ar' : 'en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${ym}-01T00:00:00Z`));
const openInvoice = (id: string, go?: (p: string) => void) => { openBilling(`open:${id}`); if (go) go('invoices'); else adminGo('invoices', { docId: id }); };

/* ------------------------------------------------------------------ the contract form */

const AmcForm = ({ initial, cfg, clients, defaults, flash, onClose, onSaved }: { initial: AmcContract; cfg: BillingConfig; clients: Client[]; defaults: AmcDefaults; flash: Flash; onClose: () => void; onSaved: (c: AmcContract) => void }) => {
  const t = useT();
  const [c, setC] = useState<AmcContract>(initial);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [typed, setTyped] = useState('');
  useLeaveGuard(dirty);
  const set = (p: Partial<AmcContract>) => { setDirty(true); setC(x => ({ ...x, ...p })); };
  const cur = curOf(c.currency, cfg);
  const months = Math.max(1, contractMonths(c).length);
  const save = async () => {
    setBusy(true);
    try { const r = await svcApi<{ contract: AmcContract }>('svc_amc_save', { contract: { ...c, id: c.id || undefined } }); setDirty(false); flash('ok', t('AMC plan saved.')); onSaved(r.contract); }
    catch (e: any) { flash('err', e.message); }
    setBusy(false);
  };
  const close = () => { if (!dirty || confirm(t('Close without saving your changes?'))) onClose(); };
  const catalog = cfg.catalog.filter(x => x.active);
  const toggleItem = (id: string, title: string) => set({ items: c.items.some(i => i.catalogId === id) ? c.items.filter(i => i.catalogId !== id) : [...c.items, { catalogId: id, title }] });
  return (
    <Drawer wide onClose={close} title={c.id ? `${c.number} · ${c.title}` : t('New AMC plan')} footer={<>
      <button type="button" className={btnGhost} onClick={close}>{t('Cancel')}</button>
      <button type="button" className={btnPrimary} disabled={busy} onClick={save} data-testid="amc-save">{busy ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}{t('Save')}</button>
    </>}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t('Client')}>
          <select className={input} value={c.clientId} onChange={e => { const cl = clients.find(x => x.id === e.target.value); set({ clientId: e.target.value, clientName: cl ? cl.company || cl.name : '' }); }}>
            <option value="">{t('Choose a client…')}</option>
            {clients.map(cl => <option key={cl.id} value={cl.id}>{cl.company ? `${cl.company} · ${cl.name}` : cl.name}</option>)}
          </select>
        </Field>
        <Field label={t('Plan name')}><input className={input} value={c.title} onChange={e => set({ title: e.target.value })} placeholder={t('e.g. Monthly website care, Office IT support')} /></Field>
        <Field label={t('Start date')}><input type="date" className={input} value={c.startDate} onChange={e => { const s = e.target.value; if (s) set({ startDate: s, endDate: c.id ? c.endDate : termEnd(s, defaults.months) }); }} /></Field>
        <Field label={t('End date')} hint={t('{n} months', { n: months })}><input type="date" className={input} value={c.endDate} onChange={e => e.target.value && set({ endDate: e.target.value })} /></Field>
        <Field label={t('Billed')}>
          <div className="flex gap-1.5" role="radiogroup" aria-label={t('Billed')}>
            {(['monthly', 'yearly'] as const).map(k => <button key={k} type="button" role="radio" aria-checked={c.cycle === k} onClick={() => set({ cycle: k, autoInvoice: k === 'yearly' ? false : c.autoInvoice })} className={`flex-1 rounded-lg border px-3 py-2 text-sm ${c.cycle === k ? 'border-fuchsia-500 bg-fuchsia-500/15 font-semibold text-a-ink' : 'border-a-line text-a-muted hover:bg-a-hover'}`}>{k === 'monthly' ? t('Every month') : t('Every year')}</button>)}
          </div>
        </Field>
        <Field label={c.cycle === 'monthly' ? t('Fee per month') : t('Fee per year')}>
          <div className="flex gap-2">
            <select className={`${input} !w-24`} aria-label={t('Currency')} value={c.currency} onChange={e => set({ currency: e.target.value })}>{cfg.currencies.map(x => <option key={x.code} value={x.code}>{x.code}</option>)}</select>
            <MoneyInput value={c.fee} currency={cur} onChange={v => set({ fee: v ?? 0 })} />
          </div>
        </Field>
      </div>
      {c.fee > 0 && <p className="-mt-2 text-sm text-a-muted">{t('Whole term')}: <b className="text-a-ink"><bdi>{money(termFee(c), cur)}</bdi></b></p>}
      {c.cycle === 'monthly' && <Toggle checked={c.autoInvoice} onChange={autoInvoice => set({ autoInvoice })}>{t('Make a draft invoice at the start of every month')}</Toggle>}

      <section aria-labelledby="amc-items">
        <h4 id="amc-items" className="mb-1 text-sm font-bold text-a-ink-2">{t('Services included')}</h4>
        <p className="mb-2 text-xs text-a-faint">{t('Pick from your catalog, or type one.')}</p>
        <div className="flex flex-wrap gap-1.5">
          {catalog.map(it => { const on = c.items.some(i => i.catalogId === it.id); return <button key={it.id} type="button" aria-pressed={on} onClick={() => toggleItem(it.id, it.title)} className={`rounded-full border px-3 py-1 text-xs font-semibold ${on ? 'border-fuchsia-500 bg-fuchsia-500/10 text-fuchsia-700 dark:text-fuchsia-200' : 'border-a-line text-a-muted hover:border-fuchsia-400'}`}>{on ? '✓ ' : ''}{itemTitle(it, t.lang)}</button>; })}
        </div>
        {c.items.filter(i => !i.catalogId).length > 0 && (
          <ul className="mt-2 flex flex-wrap gap-1.5">{c.items.filter(i => !i.catalogId).map((i, k) => <li key={k} className="inline-flex items-center gap-1 rounded-full bg-a-hover px-3 py-1 text-xs font-semibold text-a-ink-2">{i.title}<button type="button" aria-label={t('Remove')} onClick={() => set({ items: c.items.filter(x => x !== i) })}><X size={12} /></button></li>)}</ul>
        )}
        <form className="mt-2 flex gap-2" onSubmit={e => { e.preventDefault(); if (typed.trim()) { set({ items: [...c.items, { title: typed.trim() }] }); setTyped(''); } }}>
          <input className={input} value={typed} onChange={e => setTyped(e.target.value)} placeholder={t('e.g. Monthly backup check, 2 content updates')} aria-label={t('Add a service')} />
          <button type="submit" className={btnGhost}><Plus size={14} />{t('Add')}</button>
        </form>
      </section>
      <Field label={t('Notes')}><textarea rows={3} className={input} value={c.notes || ''} onChange={e => set({ notes: e.target.value || undefined })} placeholder={t('Response time, what is not included, access details to collect …')} /></Field>
    </Drawer>
  );
};

/* ------------------------------------------------------------------ work log entry */

const LogForm = ({ contract, initial, flash, onClose, onSaved }: { contract: AmcContract; initial?: AmcLog; flash: Flash; onClose: () => void; onSaved: (c: AmcContract) => void }) => {
  const t = useT();
  const [l, setL] = useState<AmcLog>(initial || { id: '', date: new Date().toISOString().slice(0, 10), work: '', minutes: 30, links: [] });
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    try { const r = await svcApi<{ contract: AmcContract }>('svc_amc_log', { id: contract.id, log: { ...l, id: l.id || undefined } }); flash('ok', t('Work saved in the log.')); onSaved(r.contract); }
    catch (e: any) { flash('err', e.message); }
    setBusy(false);
  };
  return (
    <Drawer onClose={onClose} title={initial ? t('Edit work entry') : t('Log work')} footer={<>
      <button type="button" className={btnGhost} onClick={onClose}>{t('Cancel')}</button>
      <button type="button" className={btnPrimary} disabled={busy} onClick={save} data-testid="amc-log-save">{busy ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}{t('Save')}</button>
    </>}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t('Date')}><input type="date" className={input} value={l.date} min={contract.startDate} onChange={e => setL({ ...l, date: e.target.value })} /></Field>
        <Field label={t('Time spent (minutes)')}><input type="number" min={0} step={5} className={input} value={l.minutes} onChange={e => setL({ ...l, minutes: Math.max(0, Number(e.target.value) || 0) })} /></Field>
      </div>
      <Field label={t('What was done')}><textarea rows={4} className={input} value={l.work} onChange={e => setL({ ...l, work: e.target.value })} placeholder={t('e.g. Updated plugins, renewed SSL, added 3 news posts, fixed the contact form')} /></Field>
      <section>
        <h4 className="mb-2 text-sm font-bold text-a-ink-2">{t('Attachments')}</h4>
        {l.links.map((x, i) => (
          <div key={x.id} className="mb-1.5 grid gap-2 sm:grid-cols-[150px_minmax(0,1fr)_auto]">
            <input className={`${input} !py-1.5`} placeholder={t('Label')} aria-label={t('Label')} value={x.label} onChange={e => setL({ ...l, links: l.links.map((y, k) => (k === i ? { ...y, label: e.target.value } : y)) })} />
            <input className={`${input} !py-1.5`} dir="ltr" placeholder="https://…" aria-label={t('Link')} value={x.url} onChange={e => setL({ ...l, links: l.links.map((y, k) => (k === i ? { ...y, url: e.target.value.trim() } : y)) })} />
            <button type="button" className="rounded p-1.5 text-a-faint hover:text-rose-600" aria-label={t('Remove')} onClick={() => setL({ ...l, links: l.links.filter((_, k) => k !== i) })}><X size={14} /></button>
          </div>
        ))}
        <button type="button" className={btnGhost} onClick={() => setL({ ...l, links: [...l.links, { id: rid(), label: '', url: '' }] })}><Plus size={14} />{t('Add link')}</button>
        <p className="mt-1 text-xs text-a-faint">{t('Screenshots, reports or files: paste a share link (https).')}</p>
      </section>
    </Drawer>
  );
};

/* ------------------------------------------------------------------ one contract */

const AmcDetail = ({ id, cfg, data, flash, go, onBack, onChanged, onEdit, openOther }: {
  id: string; cfg: BillingConfig; data: ListData; flash: Flash; go?: (p: string) => void; onBack: () => void; onChanged: () => void; onEdit: (c: AmcContract) => void; openOther: (id: string) => void;
}) => {
  const t = useT();
  const [c, setC] = useState<AmcContract | null>(null);
  const [busy, setBusy] = useState('');
  const [log, setLog] = useState<AmcLog | 'new' | null>(null);
  const [clients] = useClients();
  useEffect(() => { svcApi<{ contract: AmcContract }>('svc_amc_get', undefined, `&id=${id}`).then(r => setC(r.contract)).catch(e => { flash('err', e.message); onBack(); }); }, [id]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!c) return <div className="flex justify-center py-24"><Loader2 className="animate-spin text-fuchsia-400" /></div>;
  const cur = curOf(c.currency, cfg);
  const st = amcStatus(c, data.today, amcSoonDays(data.defaults));
  const left = daysBetweenYmd(data.today, c.endDate);
  const mins = minutesByMonth(c.logs);
  const months = contractMonths(c).filter(m => m <= data.today.slice(0, 7) || mins[m]).reverse();
  const nextMonth = c.cycle === 'monthly' ? nextMonthToInvoice(c) : null;
  const term = nextTerm(c);
  const hasRenewalInv = c.invoices.some(i => i.kind === 'renewal');
  const client = clients?.find(x => x.id === c.clientId);
  const wa = waNumber(client?.phone);
  const act = async (label: string, fn: () => Promise<AmcContract | void>, ok?: string) => {
    setBusy(label);
    try { const r = await fn(); if (r) setC(r); if (ok) flash('ok', ok); onChanged(); } catch (e: any) { flash('err', e.message); }
    setBusy('');
  };
  const invoice = (kind: 'renewal' | 'monthly' | 'term', period?: string) => act(kind, async () => {
    const r = await svcApi<{ contract: AmcContract; invoice: { id: string }; created: boolean }>('svc_amc_invoice', { id: c.id, kind, period });
    flash('ok', r.created ? t('Draft invoice made. Check it and issue it.') : t('This period already has an invoice.'));
    openInvoice(r.invoice.id, go);
    return r.contract;
  });
  const waText = t('Assalamu alaikum {name}, your maintenance plan {plan} ends on {date}. Shall we renew it for the next term?', { name: client?.name || c.clientName, plan: c.title, date: fmtDate(c.endDate) });

  return (
    <>
      <PageHead title={c.title} sub={`${c.number} · ${c.clientName}`} action={<>
        <button type="button" className={btnGhost} onClick={onBack}><ArrowLeft size={14} className="rtl:rotate-180" />{t('All plans')}</button>
        {!c.cancelled && <button type="button" className={btnGhost} onClick={() => onEdit(c)}><Pencil size={14} />{t('Edit')}</button>}
      </>} />
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Pill tone={TONE[st]}>{amcStatusLabel(st, t)}</Pill>
        {st !== 'cancelled' && st !== 'renewed' && <span className="text-sm text-a-muted">{left < 0 ? t('ended {n} days ago', { n: -left }) : left === 0 ? t('ends today') : t('ends in {n} days', { n: left })}</span>}
        {c.renewedFromId && <button type="button" className="text-sm text-fuchsia-600 underline" onClick={() => openOther(c.renewedFromId!)}>{t('Renewal of an earlier plan')}</button>}
        {c.renewedToId && <button type="button" className="text-sm text-fuchsia-600 underline" onClick={() => openOther(c.renewedToId!)}>{t('Renewed as {n}', { n: c.renewedToNumber || '' })}</button>}
      </div>
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card title={t('Work log')} hint={t('What you did each month and how long it took. Share it with the client at renewal.')} action={!c.cancelled && <button type="button" className={btnPrimary} onClick={() => setLog('new')} data-testid="amc-log-new"><Plus size={14} />{t('Log work')}</button>}>
            {!c.logs.length ? <Empty>{t('Nothing logged yet.')}</Empty> : (
              <div className="space-y-5">
                {months.map(m => {
                  const rows = c.logs.filter(l => l.date.startsWith(m));
                  if (!rows.length) return null;
                  return (
                    <section key={m} aria-label={monthName(m, t.lang)}>
                      <h4 className="mb-2 flex items-center justify-between text-sm font-bold text-a-ink-2"><span>{monthName(m, t.lang)}</span><span className="inline-flex items-center gap-1 text-xs font-semibold text-a-muted"><Clock size={12} />{durationText(mins[m] || 0)}</span></h4>
                      <ul className="divide-y divide-a-line rounded-xl border border-a-line">
                        {rows.map(l => (
                          <li key={l.id} className="flex flex-wrap items-start gap-3 p-3">
                            <div className="w-16 shrink-0 text-xs font-semibold text-a-muted">{fmtDate(l.date)}</div>
                            <div className="min-w-0 flex-1">
                              <p className="whitespace-pre-line text-sm text-a-ink">{l.work}</p>
                              {l.links.length > 0 && <div className="mt-1 flex flex-wrap gap-2">{l.links.map(x => <a key={x.id} href={x.url} target="_blank" rel="noopener" className="inline-flex items-center gap-1 text-xs text-fuchsia-600 hover:underline"><ExternalLink size={11} />{x.label || x.url.replace(/^https:\/\//, '').slice(0, 30)}</a>)}</div>}
                            </div>
                            <span className="text-xs tabular-nums text-a-muted">{durationText(l.minutes)}</span>
                            {!c.cancelled && <div className="flex gap-1">
                              <button type="button" className="rounded p-1.5 text-a-muted hover:bg-a-hover" aria-label={t('Edit')} onClick={() => setLog(l)}><Pencil size={13} /></button>
                              <button type="button" className="rounded p-1.5 text-a-faint hover:text-rose-600" aria-label={t('Delete')} onClick={() => confirm(t('Delete this work entry?')) && act('log', () => svcApi<{ contract: AmcContract }>('svc_amc_log', { id: c.id, log: { id: l.id, remove: true } }).then(r => r.contract))}><Trash2 size={13} /></button>
                            </div>}
                          </li>
                        ))}
                      </ul>
                    </section>
                  );
                })}
              </div>
            )}
          </Card>
          <Card title={t('Invoices')}>
            {c.invoices.length > 0 && (
              <ul className="mb-4 divide-y divide-a-line">
                {[...c.invoices].sort((a, b) => b.at.localeCompare(a.at)).map(i => {
                  const info = data.invoices[i.id];
                  const s = info ? STATUS_LABEL[info.status] : undefined;
                  return (
                    <li key={i.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
                      <button type="button" className="font-semibold text-a-ink hover:text-fuchsia-600" onClick={() => openInvoice(i.id, go)}>{info?.number || i.number || t('Draft')}</button>
                      <span className="text-a-muted">{i.kind === 'monthly' ? monthName(i.period, t.lang) : i.period.replace('/', ' – ')} · {i.kind === 'renewal' ? t('Renewal') : i.kind === 'monthly' ? t('Monthly') : t('Whole term')}</span>
                      {s ? <Pill tone={s.tone}>{t(s.label)}</Pill> : <Pill tone="slate">{t('Draft')}</Pill>}
                    </li>
                  );
                })}
              </ul>
            )}
            {c.cancelled ? <p className="text-sm text-a-muted">{t('This contract is cancelled.')}</p> : !c.fee ? <p className="text-sm text-amber-700">{t('Set the fee to make invoices.')}</p> : (
              <div className="flex flex-wrap gap-2">
                {c.cycle === 'monthly' && nextMonth && <button type="button" className={btnGhost} disabled={!!busy} onClick={() => invoice('monthly', nextMonth)} data-testid="amc-month-invoice">{busy === 'monthly' ? <Loader2 size={14} className="animate-spin" /> : <Receipt size={14} />}{t('Invoice {month}', { month: monthName(nextMonth, t.lang) })}</button>}
                {c.cycle === 'yearly' && !c.invoices.some(i => i.kind === 'term') && <button type="button" className={btnGhost} disabled={!!busy} onClick={() => invoice('term')}><Receipt size={14} />{t('Invoice this term')}</button>}
                {!c.renewedToId && <button type="button" className={btnPrimary} disabled={!!busy} onClick={() => invoice('renewal')} data-testid="amc-renewal-invoice">{busy === 'renewal' ? <Loader2 size={14} className="animate-spin" /> : <FileSignature size={14} />}{hasRenewalInv ? t('Open renewal invoice') : t('Make renewal invoice')}</button>}
              </div>
            )}
            {!c.renewedToId && !c.cancelled && c.fee > 0 && <p className="mt-2 text-xs text-a-faint">{t('Renewal invoice: the next term, {from} – {to}.', { from: fmtDate(term.start), to: fmtDate(term.end) })}</p>}
          </Card>
        </div>
        <div className="space-y-6">
          <Card title={t('Contract')}>
            <dl className="space-y-2.5 text-sm">
              <div><dt className="text-xs text-a-faint">{t('Client')}</dt><dd className="font-semibold text-a-ink">{c.clientName}</dd></div>
              <div><dt className="text-xs text-a-faint">{t('Term')}</dt><dd className="text-a-ink-2">{fmtDate(c.startDate)} – {fmtDate(c.endDate)}</dd></div>
              <div><dt className="text-xs text-a-faint">{t('Fee')}</dt><dd className="text-a-ink-2"><bdi>{money(c.fee, cur)}</bdi> {c.cycle === 'monthly' ? t('per month') : t('per year')}{c.autoInvoice ? ` · ${t('invoiced every month')}` : ''}</dd></div>
              <div><dt className="text-xs text-a-faint">{t('Services included')}</dt><dd>{c.items.length ? <ul className="mt-1 space-y-1">{c.items.map((i, k) => <li key={k} className="flex items-start gap-1.5 text-a-ink-2"><CheckCircle2 size={13} className="mt-0.5 shrink-0 text-emerald-600" />{i.title}</li>)}</ul> : '—'}</dd></div>
              {c.notes && <div><dt className="text-xs text-a-faint">{t('Notes')}</dt><dd className="whitespace-pre-line text-a-ink-2">{c.notes}</dd></div>}
            </dl>
          </Card>
          {!c.cancelled && (
            <Card>
              <div className="flex flex-col gap-2">
                {!c.renewedToId && <button type="button" className={btnPrimary} disabled={!!busy} onClick={() => confirm(t('Renew {n} for the next term ({from} – {to})?', { n: c.number, from: fmtDate(term.start), to: fmtDate(term.end) })) && act('renew', async () => { const r = await svcApi<{ contract: AmcContract; next: AmcContract }>('svc_amc_renew', { id: c.id }); flash('ok', t('Renewed as {n}.', { n: r.next.number })); return r.contract; })} data-testid="amc-renew"><RotateCcw size={14} />{t('Renew contract')}</button>}
                {wa && !c.renewedToId && <a className={btnGhost} href={`https://wa.me/${wa}?text=${encodeURIComponent(waText)}`} target="_blank" rel="noopener"><MessageCircle size={14} />{t('Remind on WhatsApp')}</a>}
                <button type="button" className={`${btnGhost} !text-rose-600`} disabled={!!busy} onClick={() => confirm(t('Cancel this contract? Its log and invoices stay.')) && act('cancel', () => svcApi<{ contract: AmcContract }>('svc_amc_cancel', { id: c.id, cancel: true }).then(r => r.contract), t('Contract cancelled.'))}><Ban size={14} />{t('Cancel contract')}</button>
              </div>
            </Card>
          )}
          {c.cancelled && <button type="button" className={btnGhost} disabled={!!busy} onClick={() => act('reopen', () => svcApi<{ contract: AmcContract }>('svc_amc_cancel', { id: c.id, cancel: false }).then(r => r.contract), t('Contract reopened.'))}><RefreshCw size={14} />{t('Reopen contract')}</button>}
          {!c.invoices.length && <button type="button" className={`${btnGhost} !text-rose-600`} onClick={async () => { if (!confirm(t('Delete {n}? This cannot be undone.', { n: c.number }))) return; try { await svcApi('svc_amc_delete', { id: c.id }); flash('ok', t('Deleted.')); onChanged(); onBack(); } catch (e: any) { flash('err', e.message); } }}><Trash2 size={14} />{t('Delete contract')}</button>}
        </div>
      </div>
      {log && <LogForm contract={c} initial={log === 'new' ? undefined : log} flash={flash} onClose={() => setLog(null)} onSaved={r => { setC(r); setLog(null); onChanged(); }} />}
    </>
  );
};

/* ------------------------------------------------------------------ page */

/** Services → AMC plans: maintenance contracts (monthly website care, IT support), their work log, renewals and invoices. */
export const AmcPage = ({ flash, go }: { flash: Flash; go?: (page: string) => void }) => {
  const t = useT();
  const [data, setData] = useState<ListData | null>(null);
  const [cfg] = useBillingConfig();
  const [clients] = useClients(flash);
  const [status, setStatus] = useState<'all' | AmcStatus>('all');
  const [q, setQ] = useState('');
  const [detail, setDetail] = useState<string | null>(() => takeServicesIntent('amc:') || null);
  const [form, setForm] = useState<AmcContract | null>(null);
  const load = useCallback(() => svcApi<ListData>('svc_amc').then(setData).catch(e => flash('err', e.message)), [flash]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => { window.scrollTo(0, 0); }, [detail]);

  const soon = data ? amcSoonDays(data.defaults) : 30;
  const rows = useMemo(() => (data?.contracts || []).map(c => ({ c, st: amcStatus(c, data!.today, soon) })), [data, soon]);
  if (!data || !cfg) return <div className="flex justify-center py-24"><Loader2 className="animate-spin text-fuchsia-400" /></div>;
  const blank = (): AmcContract => {
    const d = data.defaults;
    const start = data.today;
    return { id: '', number: '', clientId: '', clientName: '', title: '', items: d.items.map(id => cfg.catalog.find(x => x.id === id)).filter(Boolean).map(x => ({ catalogId: x!.id, title: x!.title })), fee: d.fee, currency: d.currency, cycle: d.cycle, startDate: start, endDate: termEnd(start, d.months), autoInvoice: d.cycle === 'monthly' && d.autoInvoice, logs: [], invoices: [], createdAt: '', updatedAt: '' };
  };
  const formEl = form && clients && <AmcForm initial={form} cfg={cfg} clients={clients} defaults={data.defaults} flash={flash} onClose={() => setForm(null)} onSaved={c => { setForm(null); load(); setDetail(c.id); }} />;
  if (detail) return <><AmcDetail key={detail} id={detail} cfg={cfg} data={data} flash={flash} go={go} onBack={() => setDetail(null)} onChanged={load} onEdit={c => setForm(c)} openOther={setDetail} />{formEl}</>;

  const by = (s: AmcStatus) => rows.filter(r => r.st === s);
  const live = rows.filter(r => r.st === 'active' || r.st === 'expiring');
  const monthly: Record<string, number> = {};
  for (const { c } of live) monthly[c.currency] = (monthly[c.currency] || 0) + (c.cycle === 'monthly' ? c.fee : Math.round(c.fee / 12));
  const monthlyText = Object.entries(monthly).map(([k, v]) => money(v, curOf(k, cfg))).join(' · ') || '0';
  const month = data.today.slice(0, 7);
  const minutes = live.reduce((s, r) => s + (r.c.minutes[month] || 0), 0);
  const needle = q.trim().toLowerCase();
  const shown = rows.filter(r => (status === 'all' || r.st === status) && (!needle || `${r.c.number} ${r.c.title} ${r.c.clientName}`.toLowerCase().includes(needle)))
    .sort((a, b) => (a.st === 'expiring' ? -1 : 0) - (b.st === 'expiring' ? -1 : 0) || a.c.endDate.localeCompare(b.c.endDate));

  return (
    <>
      <PageHead title={t('AMC plans')} sub={t('Maintenance contracts: monthly website care, IT and telephone support. Log the work each month; renew and invoice before they end.')}
        action={<>
          <button type="button" className={btnGhost} onClick={load} aria-label={t('Refresh')}><RefreshCw size={14} /></button>
          <button type="button" className={btnPrimary} onClick={() => setForm(blank())} data-testid="amc-new"><Plus size={15} />{t('New AMC plan')}</button>
        </>} />
      <div className="mb-5 grid grid-cols-2 gap-3 xl:grid-cols-4">
        <Stat icon={<Wrench size={17} />} accent="green" label={t('Active plans')} value={live.length} sub={t('{n} hours logged this month', { n: Math.round(minutes / 6) / 10 })} onClick={() => setStatus('active')} />
        <Stat icon={<CalendarClock size={17} />} accent="amber" label={t('Expiring soon')} value={by('expiring').length} sub={by('expiring')[0] ? `${by('expiring')[0].c.clientName} · ${fmtDate(by('expiring')[0].c.endDate)}` : t('none in the next {n} days', { n: soon })} alert={by('expiring').length > 0} onClick={() => setStatus('expiring')} />
        <Stat icon={<AlertTriangle size={17} />} accent="rose" label={t('Expired')} value={by('expired').length} sub={t('not renewed yet')} onClick={() => setStatus('expired')} />
        <Stat icon={<CalendarRange size={17} />} accent="purple" label={t('Monthly value')} value={monthlyText} sub={t('from active plans')} />
      </div>
      <Card>
        <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1" role="tablist" aria-label={t('Status')}>
            {(['all', ...AMC_STATUSES] as const).map(s => <button key={s} type="button" role="tab" aria-selected={status === s} className={chipCls(status === s)} onClick={() => setStatus(s)}>{s === 'all' ? t('All') : amcStatusLabel(s, t)}<span className={countCls(status === s)}>{s === 'all' ? rows.length : by(s).length}</span></button>)}
          </div>
          <div className="relative w-full lg:max-w-xs"><Search size={14} className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-a-faint" /><input className={`${input} ps-9`} placeholder={t('Search plan, client, number')} aria-label={t('Search plan, client, number')} value={q} onChange={e => setQ(e.target.value)} /></div>
        </div>
        {!rows.length ? <Empty>{t('No AMC plans yet. Make one for a client who wants monthly care of their website or IT.')} <button type="button" className="text-fuchsia-600 underline" onClick={() => setForm(blank())}>{t('New AMC plan')}</button></Empty>
          : !shown.length ? <Empty>{t('Nothing matches.')}</Empty> : (
            <ul className="divide-y divide-a-line" data-testid="amc-list">
              {shown.map(({ c, st }) => {
                const left = daysBetweenYmd(data.today, c.endDate);
                return (
                  <li key={c.id}>
                    <button type="button" className="flex w-full flex-wrap items-center gap-3 py-3 text-start hover:bg-a-soft" onClick={() => setDetail(c.id)}>
                      <div className="min-w-0 flex-1">
                        <div className="font-semibold text-a-ink">{c.title} <span className="font-mono text-xs font-normal text-a-faint" dir="ltr">{c.number}</span></div>
                        <div className="truncate text-xs text-a-muted">{c.clientName} · {fmtDate(c.startDate)} – {fmtDate(c.endDate)} · {t('{n} services', { n: c.items })}{c.minutes[month] ? ` · ${durationText(c.minutes[month])} ${t('this month')}` : ''}</div>
                      </div>
                      <div className="text-end">
                        <div className="tabular-nums text-sm text-a-ink"><bdi>{money(c.fee, curOf(c.currency, cfg))}</bdi> <span className="text-xs text-a-faint">{c.cycle === 'monthly' ? t('/ month') : t('/ year')}</span></div>
                        <div className="mt-0.5 flex items-center justify-end gap-1.5">
                          {st === 'expiring' && <span className="text-xs text-amber-700">{t('in {n} days', { n: left })}</span>}
                          <Pill tone={TONE[st]}>{amcStatusLabel(st, t)}</Pill>
                        </div>
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
      </Card>
      {formEl}
    </>
  );
};
