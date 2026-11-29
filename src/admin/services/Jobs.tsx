import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle, CalendarClock, CheckCircle2, ClipboardList, Columns3, ExternalLink, FileText, Hourglass, Link2, List, Loader2, Plus, Receipt, RefreshCw, Save, Search, Trash2, UserRound, X,
} from 'lucide-react';
import { Card, Empty, Field, PageHead, Pill, Stat, btnGhost, btnPrimary, input } from '../ui';
import { useT, type T } from '../i18n';
import { useLeaveGuard } from '../leaveGuard';
import { openBilling } from '../billing/BillingPage';
import { CatalogPicker } from '../billing/DocEditor';
import { MoneyInput, STATUS_LABEL, curOf, fmtDate, type Client } from '../billing/shared';
import { useBillingConfig } from '../money/shared';
import { lineFromCatalog, money, type BillingConfig, type Line } from '../../../shared/billing';
import { doneStageId, jobLate, stageOf, triIn, type Job, type JobStage, type JobSummary } from '../../../shared/services';
import { Drawer, adminGo, chipCls, countCls, svcApi, takeServicesIntent, useClients, useTeamMembers, type Flash } from './shared';

type InvoiceInfo = Record<string, { number: string | null; status: string }>;
type ListData = { jobs: JobSummary[]; stages: JobStage[]; invoices: InvoiceInfo; today: string };
const rid = () => Math.random().toString(36).slice(2, 10);
const VIEW_KEY = 'admin-jobs-view';

/** A stage's name in the dashboard's language (the built-in names are translated, renamed ones shown as typed). */
export const stageLabel = (s: JobStage, t: T) => triIn(s.name, t.lang);

const blankJob = (stages: JobStage[], cfg: BillingConfig | null): Job => ({
  id: '', number: '', clientId: '', clientName: '', title: '', stage: stages[0]?.id || 'not-started', checklist: [], links: [], currency: cfg?.defaultCurrency || 'BDT', lines: [], createdAt: '', updatedAt: '',
});

/** Open a billing document on its page. */
const openDoc = (page: 'invoices' | 'quotations', id: string, go?: (p: string) => void) => { openBilling(`open:${id}`); if (go) go(page); else adminGo(page, { docId: id }); };

/* ------------------------------------------------------------------ editor */

const JobEditor = ({ initial, stages, clients, cfg, invoices, flash, go, onClose, onSaved, onDeleted }: {
  initial: Job; stages: JobStage[]; clients: Client[]; cfg: BillingConfig | null; invoices: InvoiceInfo; flash: Flash; go?: (p: string) => void;
  onClose: () => void; onSaved: (j: Job) => void; onDeleted: (id: string) => void;
}) => {
  const t = useT();
  const members = useTeamMembers();
  const [j, setJ] = useState<Job>(initial);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState('');
  const [item, setItem] = useState('');
  useLeaveGuard(dirty);
  const set = (p: Partial<Job>) => { setDirty(true); setJ(x => ({ ...x, ...p })); };
  const setLine = (i: number, p: Partial<Line>) => set({ lines: j.lines.map((l, k) => (k === i ? { ...l, ...p } : l)) });
  const done = j.stage === doneStageId(stages);
  const cur = cfg ? curOf(j.currency, cfg) : null;
  const total = j.lines.filter(l => !l.priceCurrency || l.priceCurrency === j.currency).reduce((s, l) => s + Math.round(l.qty * l.price), 0);
  const inv = j.invoiceId ? invoices[j.invoiceId] : undefined;
  const close = () => { if (!dirty || confirm(t('Close without saving your changes?'))) onClose(); };

  const save = async (stay = true) => {
    setBusy('save');
    try {
      const r = await svcApi<{ job: Job }>('svc_job_save', { job: { ...j, id: j.id || undefined } });
      setJ(r.job); setDirty(false); onSaved(r.job); flash('ok', t('Job saved.'));
      if (!stay) onClose();
      return r.job;
    } catch (e: any) { flash('err', e.message); return null; } finally { setBusy(''); }
  };
  const makeInvoice = async () => {
    const saved = dirty || !j.id ? await save() : j;
    if (!saved) return;
    setBusy('inv');
    try {
      const r = await svcApi<{ job: Job; invoice: { id: string }; created: boolean }>('svc_job_invoice', { id: saved.id });
      onSaved(r.job); setJ(r.job);
      flash('ok', r.created ? t('Draft invoice made from the job.') : t('This job already has an invoice.'));
      openDoc('invoices', r.invoice.id, go);
    } catch (e: any) { flash('err', e.message); } finally { setBusy(''); }
  };
  const del = async () => {
    if (!confirm(t('Delete job {n}? Its quotation and invoice stay.', { n: j.number }))) return;
    setBusy('del');
    try { await svcApi('svc_job_delete', { id: j.id }); flash('ok', t('Job deleted.')); onDeleted(j.id); } catch (e: any) { flash('err', e.message); } finally { setBusy(''); }
  };

  return (
    <Drawer wide onClose={close} title={j.id ? `${j.number} · ${j.title}` : t('New job')} footer={<>
      {j.id && <button type="button" className={`${btnGhost} me-auto !text-rose-600`} disabled={!!busy} onClick={del}><Trash2 size={14} />{t('Delete')}</button>}
      <button type="button" className={btnGhost} onClick={close}>{t('Close')}</button>
      <button type="button" className={btnPrimary} disabled={!!busy} onClick={() => save()} data-testid="job-save">{busy === 'save' ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}{t('Save')}</button>
    </>}>
      {(j.quotationId || j.invoiceId) && (
        <div className="flex flex-wrap gap-2 text-sm">
          {j.quotationId && <button type="button" className={btnGhost} onClick={() => openDoc('quotations', j.quotationId!, go)}><FileText size={14} />{t('Quotation')} {j.quotationNumber || ''}<ExternalLink size={12} /></button>}
          {j.invoiceId && <button type="button" className={btnGhost} onClick={() => openDoc('invoices', j.invoiceId!, go)}><Receipt size={14} />{t('Invoice')} {inv?.number || t('Draft')}<ExternalLink size={12} /></button>}
          {inv && <Pill tone={STATUS_LABEL[inv.status]?.tone || 'slate'}>{t(STATUS_LABEL[inv.status]?.label || 'Draft')}</Pill>}
        </div>
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t('Client')}>
          <select className={input} value={j.clientId} onChange={e => { const c = clients.find(x => x.id === e.target.value); set({ clientId: e.target.value, clientName: c ? c.company || c.name : '', currency: j.lines.length ? j.currency : c?.currency || j.currency }); }}>
            <option value="">{t('Choose a client…')}</option>
            {clients.map(c => <option key={c.id} value={c.id}>{c.company ? `${c.company} · ${c.name}` : c.name}</option>)}
          </select>
        </Field>
        <Field label={t('Job title')}><input className={input} value={j.title} onChange={e => set({ title: e.target.value })} placeholder={t('e.g. Company website, Logo & brand kit, Office IP phones')} /></Field>
        <Field label={t('Stage')}>
          <select className={input} value={j.stage} onChange={e => set({ stage: e.target.value })}>{stages.map(s => <option key={s.id} value={s.id}>{stageLabel(s, t)}</option>)}</select>
        </Field>
        <Field label={t('Due date')}><input type="date" className={input} value={j.dueDate || ''} onChange={e => set({ dueDate: e.target.value || undefined })} /></Field>
        <Field label={t('Assigned to')} hint={members.length ? undefined : t('A name, or a team member once the Team module is on.')}>
          {members.length
            ? <select className={input} value={j.assigneeId || ''} onChange={e => { const m = members.find(x => x.id === e.target.value); set({ assigneeId: m?.id, assigneeName: m?.name }); }}><option value="">{t('Me')}</option>{members.map(m => <option key={m.id} value={m.id}>{m.name}</option>)}</select>
            : <input className={input} value={j.assigneeName || ''} onChange={e => set({ assigneeName: e.target.value || undefined, assigneeId: undefined })} placeholder={t('Me')} />}
        </Field>
        {cfg && <Field label={t('Currency')}><select className={input} value={j.currency} disabled={!!j.invoiceId} onChange={e => set({ currency: e.target.value })}>{cfg.currencies.map(c => <option key={c.code} value={c.code}>{c.code}</option>)}</select></Field>}
      </div>

      <section aria-labelledby="job-check">
        <h4 id="job-check" className="mb-2 flex items-center gap-2 text-sm font-bold text-a-ink-2"><ClipboardList size={15} />{t('Checklist')}<span className="text-xs font-normal text-a-faint">{j.checklist.filter(c => c.done).length}/{j.checklist.length}</span></h4>
        <ul className="space-y-1.5">
          {j.checklist.map((c, i) => (
            <li key={c.id} className="flex items-center gap-2">
              <input type="checkbox" className="h-4 w-4 accent-fuchsia-600" checked={c.done} aria-label={c.text} onChange={e => set({ checklist: j.checklist.map((x, k) => (k === i ? { ...x, done: e.target.checked } : x)) })} />
              <input className={`${input} !py-1.5 ${c.done ? 'text-a-faint line-through' : ''}`} value={c.text} onChange={e => set({ checklist: j.checklist.map((x, k) => (k === i ? { ...x, text: e.target.value } : x)) })} />
              <button type="button" className="rounded p-1.5 text-a-faint hover:text-rose-600" aria-label={t('Remove')} onClick={() => set({ checklist: j.checklist.filter((_, k) => k !== i) })}><X size={14} /></button>
            </li>
          ))}
        </ul>
        <form className="mt-2 flex gap-2" onSubmit={e => { e.preventDefault(); if (item.trim()) { set({ checklist: [...j.checklist, { id: rid(), text: item.trim(), done: false }] }); setItem(''); } }}>
          <input className={input} value={item} onChange={e => setItem(e.target.value)} placeholder={t('Add a step, e.g. Domain connected, Content received')} aria-label={t('New checklist step')} />
          <button type="submit" className={btnGhost}><Plus size={14} />{t('Add')}</button>
        </form>
      </section>

      <section aria-labelledby="job-lines">
        <h4 id="job-lines" className="mb-1 flex items-center gap-2 text-sm font-bold text-a-ink-2"><Receipt size={15} />{t('What will be invoiced')}</h4>
        <p className="mb-2 text-xs text-a-faint">{j.invoiceId ? t('Invoiced: change the lines on the invoice itself.') : t('From the quotation, or add lines here. "Make invoice" uses them when there is no quotation.')}</p>
        {j.lines.length > 0 && (
          <ul className="divide-y divide-a-line rounded-xl border border-a-line">
            {j.lines.map((l, i) => {
              const lc = cfg ? curOf(l.priceCurrency || j.currency, cfg) : null;
              return (
                <li key={l.id} className="grid gap-2 p-2.5 sm:grid-cols-[minmax(0,1fr)_80px_150px_auto] sm:items-center">
                  <input className={`${input} !py-1.5`} aria-label={t('Item')} value={l.title} disabled={!!j.invoiceId} onChange={e => setLine(i, { title: e.target.value })} />
                  <input className={`${input} !py-1.5 text-end`} type="number" min={0} step="any" aria-label={t('Qty')} value={l.qty} disabled={!!j.invoiceId} onChange={e => setLine(i, { qty: Number(e.target.value) })} />
                  {lc ? <div className="flex items-center gap-1"><span className="text-xs text-a-faint">{lc.code}</span><MoneyInput value={l.price} currency={lc} onChange={v => setLine(i, { price: v ?? 0 })} className="!py-1.5" /></div> : <span />}
                  {!j.invoiceId && <button type="button" className="justify-self-end rounded p-1.5 text-a-faint hover:text-rose-600" aria-label={t('Remove')} onClick={() => set({ lines: j.lines.filter((_, k) => k !== i) })}><X size={14} /></button>}
                </li>
              );
            })}
          </ul>
        )}
        {!j.invoiceId && (
          <div className="mt-2 flex flex-wrap items-center gap-2">
            {cfg && <CatalogPicker cfg={cfg} docCurrency={j.currency} className="min-w-[220px] flex-1" onPick={c => set({ lines: [...j.lines, lineFromCatalog(c, j.currency, rid(), 'en')] })} />}
            <button type="button" className={btnGhost} onClick={() => set({ lines: [...j.lines, { id: rid(), title: '', qty: 1, price: 0 }] })}><Plus size={14} />{t('Add line')}</button>
          </div>
        )}
        {cur && j.lines.length > 0 && <p className="mt-2 text-end text-sm font-semibold text-a-ink">{t('Total')}: <bdi>{money(total, cur)}</bdi></p>}
      </section>

      <Field label={t('Notes')}><textarea rows={3} className={input} value={j.notes || ''} onChange={e => set({ notes: e.target.value || undefined })} placeholder={t('Logins to collect, decisions, what the client asked for …')} /></Field>

      <section aria-labelledby="job-links">
        <h4 id="job-links" className="mb-2 flex items-center gap-2 text-sm font-bold text-a-ink-2"><Link2 size={15} />{t('Files & links')}</h4>
        <ul className="space-y-1.5">
          {j.links.map((l, i) => (
            <li key={l.id} className="grid gap-2 sm:grid-cols-[180px_minmax(0,1fr)_auto] sm:items-center">
              <input className={`${input} !py-1.5`} aria-label={t('Label')} placeholder={t('Label')} value={l.label} onChange={e => set({ links: j.links.map((x, k) => (k === i ? { ...x, label: e.target.value } : x)) })} />
              <input className={`${input} !py-1.5`} dir="ltr" aria-label={t('Link')} placeholder="https://drive.google.com/…" value={l.url} onChange={e => set({ links: j.links.map((x, k) => (k === i ? { ...x, url: e.target.value.trim() } : x)) })} />
              <div className="flex gap-1">{/^https:\/\//.test(l.url) && <a href={l.url} target="_blank" rel="noopener" className="rounded p-1.5 text-a-muted hover:bg-a-hover" aria-label={t('Open')}><ExternalLink size={14} /></a>}<button type="button" className="rounded p-1.5 text-a-faint hover:text-rose-600" aria-label={t('Remove')} onClick={() => set({ links: j.links.filter((_, k) => k !== i) })}><X size={14} /></button></div>
            </li>
          ))}
        </ul>
        <button type="button" className={`${btnGhost} mt-2`} onClick={() => set({ links: [...j.links, { id: rid(), label: '', url: '' }] })}><Plus size={14} />{t('Add link')}</button>
        <p className="mt-1 text-xs text-a-faint">{t('Design files, the staging site, shared folders: https links only.')}</p>
      </section>

      <div className={`rounded-2xl border p-4 ${done ? 'border-emerald-500/40 bg-emerald-500/5' : 'border-a-line bg-a-soft'}`}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="font-semibold text-a-ink">{j.invoiceId ? t('Invoiced') : done ? t('Done — ready to invoice') : t('Invoice when the job is done')}</p>
            <p className="text-xs text-a-muted">{j.quotationId ? t('The invoice is made from the accepted quotation (the quotation shows as invoiced).') : t('The invoice is made from the lines above.')}</p>
          </div>
          <button type="button" className={j.invoiceId ? btnGhost : btnPrimary} disabled={!!busy || (!done && !j.invoiceId)} onClick={makeInvoice} data-testid="job-invoice">
            {busy === 'inv' ? <Loader2 size={14} className="animate-spin" /> : <Receipt size={14} />}{j.invoiceId ? t('Open invoice') : t('Make invoice')}
          </button>
        </div>
      </div>
    </Drawer>
  );
};

/* ------------------------------------------------------------------ page */

/** Services → Active jobs: the work in progress, as a board by stage (drag a card to move it) or as a list. */
export const JobsPage = ({ flash, go }: { flash: Flash; go?: (page: string) => void }) => {
  const t = useT();
  const [data, setData] = useState<ListData | null>(null);
  const [clients] = useClients(flash);
  const [cfg] = useBillingConfig();
  const [view, setViewState] = useState<'board' | 'list'>(() => { try { return localStorage.getItem(VIEW_KEY) === 'list' ? 'list' : 'board'; } catch { return 'board'; } });
  const setView = (v: 'board' | 'list') => { setViewState(v); try { localStorage.setItem(VIEW_KEY, v); } catch { /* ignore */ } };
  const [q, setQ] = useState('');
  const [who, setWho] = useState('');
  const [stageF, setStageF] = useState('');
  const [editing, setEditing] = useState<Job | null>(null);
  const [drag, setDrag] = useState<string | null>(null);
  const [over, setOver] = useState<string | null>(null);

  const load = useCallback(() => svcApi<ListData>('svc_jobs').then(setData).catch(e => { flash('err', e.message); setData({ jobs: [], stages: [], invoices: {}, today: new Date().toISOString().slice(0, 10) }); }), [flash]);
  useEffect(() => { load(); }, [load]);
  const open = async (id: string) => { try { setEditing((await svcApi<{ job: Job }>('svc_job', undefined, `&id=${id}`)).job); } catch (e: any) { flash('err', e.message); } };
  // A quotation's "Create job" or a link from elsewhere asked for one job
  useEffect(() => { const id = takeServicesIntent('job:'); if (id) open(id); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const stages = data?.stages || [];
  const doneId = stages.length ? doneStageId(stages) : '';
  const today = data?.today || new Date().toISOString().slice(0, 10);
  const people = useMemo(() => [...new Set((data?.jobs || []).map(j => j.assigneeName).filter(Boolean) as string[])].sort(), [data]);
  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return (data?.jobs || []).filter(j => (!who || (who === '-' ? !j.assigneeName : j.assigneeName === who)) && (!stageF || j.stage === stageF)
      && (!needle || `${j.number} ${j.title} ${j.clientName} ${j.quotationNumber || ''}`.toLowerCase().includes(needle)));
  }, [data, q, who, stageF]);

  const move = async (id: string, stage: string) => {
    const j = data?.jobs.find(x => x.id === id);
    if (!j || j.stage === stage) return;
    setData(d => d && { ...d, jobs: d.jobs.map(x => (x.id === id ? { ...x, stage } : x)) });
    try { const r = await svcApi<{ job: Job }>('svc_job_move', { id, stage }); setData(d => d && { ...d, jobs: d.jobs.map(x => (x.id === id ? { ...x, stage: r.job.stage, doneAt: r.job.doneAt } : x)) }); }
    catch (e: any) { flash('err', e.message); load(); }
  };
  const saved = () => load();

  if (!data) return <div className="flex justify-center py-24"><Loader2 className="animate-spin text-fuchsia-400" /></div>;
  const openJobs = data.jobs.filter(j => j.stage !== doneId);
  const late = openJobs.filter(j => jobLate(j, stages, today));
  const waiting = data.jobs.filter(j => j.stage === 'waiting');
  const month = today.slice(0, 7);
  const doneMonth = data.jobs.filter(j => j.stage === doneId && j.doneAt?.startsWith(month));
  const toInvoice = data.jobs.filter(j => j.stage === doneId && !j.invoiceId);

  const Due = ({ j }: { j: JobSummary }) => !j.dueDate ? null : (
    <Pill tone={jobLate(j, stages, today) ? 'red' : j.stage === doneId ? 'slate' : 'amber'}><CalendarClock size={11} />{fmtDate(j.dueDate)}</Pill>
  );
  const Progress = ({ j }: { j: JobSummary }) => !j.checklistTotal ? null : (
    <div className="mt-2 flex items-center gap-2" title={t('{d} of {n} steps done', { d: j.checklistDone, n: j.checklistTotal })}>
      <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-a-hover"><div className="h-full rounded-full bg-gradient-to-r from-purple-600 to-fuchsia-600" style={{ width: `${Math.round((j.checklistDone / j.checklistTotal) * 100)}%` }} /></div>
      <span className="text-[0.7rem] tabular-nums text-a-faint">{j.checklistDone}/{j.checklistTotal}</span>
    </div>
  );
  const amount = (j: JobSummary) => (cfg && j.total ? money(j.total, curOf(j.currency, cfg)) : '');

  return (
    <>
      <PageHead title={t('Active jobs')} sub={t('Work in progress for your clients: website builds, branding, email setups, IP telephone installs. Drag a card to its next stage; when it is done, make the invoice.')}
        action={<>
          <div className="inline-flex rounded-xl border border-a-line p-0.5" role="group" aria-label={t('View')}>
            <button type="button" aria-pressed={view === 'board'} onClick={() => setView('board')} className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-semibold ${view === 'board' ? 'bg-a-hover text-a-ink' : 'text-a-muted'}`}><Columns3 size={14} />{t('Board')}</button>
            <button type="button" aria-pressed={view === 'list'} onClick={() => setView('list')} className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-semibold ${view === 'list' ? 'bg-a-hover text-a-ink' : 'text-a-muted'}`}><List size={14} />{t('List')}</button>
          </div>
          <button type="button" className={btnGhost} onClick={load} aria-label={t('Refresh')}><RefreshCw size={14} /></button>
          <button type="button" className={btnPrimary} onClick={() => setEditing(blankJob(stages, cfg))} data-testid="job-new"><Plus size={15} />{t('New job')}</button>
        </>} />

      <div className="mb-5 grid grid-cols-2 gap-3 xl:grid-cols-4">
        <Stat icon={<ClipboardList size={17} />} accent="fuchsia" label={t('Open jobs')} value={openJobs.length} sub={t('{n} waiting for client', { n: waiting.length })} onClick={() => setStageF('')} />
        <Stat icon={<AlertTriangle size={17} />} accent="rose" label={t('Late')} value={late.length} sub={late[0] ? `${late[0].number} · ${late[0].clientName}` : t('nothing late')} alert={late.length > 0} />
        <Stat icon={<Receipt size={17} />} accent="amber" label={t('Done, not invoiced')} value={toInvoice.length} sub={toInvoice[0] ? `${toInvoice[0].number} · ${toInvoice[0].clientName}` : t('all invoiced')} alert={toInvoice.length > 0} onClick={() => doneId && setStageF(doneId)} />
        <Stat icon={<CheckCircle2 size={17} />} accent="green" label={t('Done this month')} value={doneMonth.length} sub={t('{n} jobs in all', { n: data.jobs.length })} />
      </div>

      <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        {view === 'list' ? (
          <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1">
            <button type="button" className={chipCls(!stageF)} onClick={() => setStageF('')}>{t('All')}<span className={countCls(!stageF)}>{data.jobs.length}</span></button>
            {stages.map(s => <button key={s.id} type="button" className={chipCls(stageF === s.id)} onClick={() => setStageF(s.id)}>{stageLabel(s, t)}<span className={countCls(stageF === s.id)}>{data.jobs.filter(j => j.stage === s.id).length}</span></button>)}
          </div>
        ) : <span />}
        <div className="flex flex-wrap items-center gap-2">
          {people.length > 0 && (
            <select className={`${input} !w-auto`} aria-label={t('Assigned to')} value={who} onChange={e => setWho(e.target.value)}>
              <option value="">{t('Everyone')}</option><option value="-">{t('Not assigned')}</option>{people.map(p => <option key={p} value={p}>{p}</option>)}
            </select>
          )}
          <div className="relative min-w-[220px] flex-1"><Search size={14} className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-a-faint" /><input className={`${input} ps-9`} placeholder={t('Search job, client, quotation')} aria-label={t('Search job, client, quotation')} value={q} onChange={e => setQ(e.target.value)} /></div>
        </div>
      </div>

      {!data.jobs.length ? (
        <Empty>{t('No jobs yet. Make one here, or press "Create job" on an accepted quotation.')} <button type="button" className="text-fuchsia-600 underline" onClick={() => setEditing(blankJob(stages, cfg))}>{t('New job')}</button></Empty>
      ) : view === 'board' ? (
        <div className="-mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-3 sm:mx-0 sm:px-0" data-testid="jobs-board">
          {stages.map(s => {
            const col = shown.filter(j => j.stage === s.id || (!stages.some(x => x.id === j.stage) && s.id === stages[0].id));
            return (
              <section key={s.id} aria-label={stageLabel(s, t)}
                onDragOver={e => { if (drag) { e.preventDefault(); setOver(s.id); } }} onDragLeave={() => setOver(o => (o === s.id ? null : o))}
                onDrop={e => { e.preventDefault(); if (drag) move(drag, s.id); setDrag(null); setOver(null); }}
                className={`flex w-[82vw] max-w-[300px] shrink-0 snap-start flex-col rounded-2xl border p-2.5 sm:w-[280px] ${over === s.id ? 'border-fuchsia-500 bg-fuchsia-500/5' : 'border-a-line bg-a-soft'}`}>
                <header className="mb-2 flex items-center justify-between px-1">
                  <h3 className="flex items-center gap-2 text-sm font-bold text-a-ink">{s.id === doneId ? <CheckCircle2 size={15} className="text-emerald-600" /> : s.id === 'waiting' ? <Hourglass size={15} className="text-amber-600" /> : <span className="h-2 w-2 rounded-full bg-fuchsia-500" />}{stageLabel(s, t)}</h3>
                  <span className="rounded-full bg-a-hover px-2 text-xs font-semibold text-a-muted">{col.length}</span>
                </header>
                <ul className="flex min-h-[80px] flex-1 flex-col gap-2">
                  {col.map(j => (
                    <li key={j.id} draggable onDragStart={e => { setDrag(j.id); e.dataTransfer.effectAllowed = 'move'; }} onDragEnd={() => { setDrag(null); setOver(null); }}
                      className={`rounded-xl border bg-a-surface p-3 shadow-sm transition ${drag === j.id ? 'opacity-50' : ''} ${jobLate(j, stages, today) ? 'border-rose-400/50' : 'border-a-line'} hover:border-fuchsia-400/60`}>
                      <button type="button" className="block w-full text-start" onClick={() => open(j.id)}>
                        <div className="flex items-start justify-between gap-2"><span className="font-mono text-[0.7rem] font-bold text-a-faint" dir="ltr">{j.number}</span>{j.invoiceId ? <Pill tone="green"><Receipt size={11} />{data.invoices[j.invoiceId]?.number || t('Draft')}</Pill> : j.quotationNumber ? <Pill tone="slate"><FileText size={11} />{j.quotationNumber}</Pill> : null}</div>
                        <div className="mt-1 font-semibold leading-snug text-a-ink">{j.title}</div>
                        <div className="mt-0.5 truncate text-xs text-a-muted">{j.clientName}{amount(j) ? ` · ${amount(j)}` : ''}</div>
                        <Progress j={j} />
                      </button>
                      <div className="mt-2 flex flex-wrap items-center gap-1.5">
                        <Due j={j} />
                        {j.assigneeName && <span className="inline-flex items-center gap-1 text-xs text-a-muted"><UserRound size={11} />{j.assigneeName}</span>}
                        <select className="ms-auto rounded-lg border border-a-line bg-transparent px-1.5 py-0.5 text-xs text-a-muted" aria-label={t('Move {n} to stage', { n: j.number })} value={j.stage} onChange={e => move(j.id, e.target.value)}>
                          {stages.map(x => <option key={x.id} value={x.id}>{stageLabel(x, t)}</option>)}
                        </select>
                      </div>
                    </li>
                  ))}
                  {!col.length && <li className="rounded-xl border border-dashed border-a-line p-4 text-center text-xs text-a-faint">{t('Drop a job here')}</li>}
                </ul>
              </section>
            );
          })}
        </div>
      ) : (
        <Card>
          {!shown.length ? <Empty>{t('Nothing matches.')}</Empty> : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[760px] text-start text-sm">
                <thead className="text-xs uppercase tracking-wider text-a-faint"><tr><th className="py-2 pe-3 text-start">{t('Job')}</th><th className="py-2 pe-3 text-start">{t('Client')}</th><th className="py-2 pe-3 text-start">{t('Stage')}</th><th className="py-2 pe-3 text-start">{t('Due')}</th><th className="py-2 pe-3 text-start">{t('Assigned to')}</th><th className="py-2 pe-3 text-start">{t('Checklist')}</th><th className="py-2 text-start">{t('Invoice')}</th></tr></thead>
                <tbody className="divide-y divide-a-line">
                  {shown.map(j => (
                    <tr key={j.id} className="cursor-pointer hover:bg-a-soft" tabIndex={0} onClick={() => open(j.id)} onKeyDown={e => { if (e.key === 'Enter') open(j.id); }}>
                      <td className="py-2.5 pe-3"><div className="font-semibold text-a-ink">{j.title}</div><div className="font-mono text-xs text-a-faint" dir="ltr">{j.number}</div></td>
                      <td className="py-2.5 pe-3 text-a-ink-2">{j.clientName}</td>
                      <td className="py-2.5 pe-3"><Pill tone={j.stage === doneId ? 'green' : j.stage === 'waiting' ? 'amber' : 'fuchsia'}>{stageLabel(stageOf(j, stages), t)}</Pill></td>
                      <td className="py-2.5 pe-3"><Due j={j} />{!j.dueDate && <span className="text-a-faint">—</span>}</td>
                      <td className="py-2.5 pe-3 text-a-muted">{j.assigneeName || '—'}</td>
                      <td className="py-2.5 pe-3 tabular-nums text-a-muted">{j.checklistTotal ? `${j.checklistDone}/${j.checklistTotal}` : '—'}</td>
                      <td className="py-2.5">{j.invoiceId ? <Pill tone="green">{data.invoices[j.invoiceId]?.number || t('Draft')}</Pill> : j.stage === doneId ? <Pill tone="amber">{t('to invoice')}</Pill> : <span className="text-a-faint">—</span>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}

      {editing && clients && <JobEditor key={editing.id || 'new'} initial={editing} stages={stages} clients={clients} cfg={cfg} invoices={data.invoices} flash={flash} go={go}
        onClose={() => setEditing(null)} onSaved={j => { saved(); setEditing(e => (e && !e.id ? j : e)); }} onDeleted={() => { setEditing(null); load(); }} />}
    </>
  );
};
