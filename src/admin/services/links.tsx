import React, { useEffect, useState } from 'react';
import { Briefcase, Loader2, RotateCcw } from 'lucide-react';
import { Pill, btnGhost, btnPrimary } from '../ui';
import { useT } from '../i18n';
import { daysUntil, fmtDate } from '../billing/shared';
import { money, currencyOf } from '../../../shared/billing';
import type { JobSummary } from '../../../shared/services';
import { adminGo, setServicesIntent, svcApi, type Flash } from './shared';

/**
 * On an accepted quotation (Quotations → the document → Client's answer): "Create job" makes an active job from it in
 * one click, or opens the one already made. Hidden while Active jobs are switched off.
 */
export const QuotationJobButton = ({ quotationId, flash }: { quotationId: string; flash: Flash }) => {
  const t = useT();
  const [state, setState] = useState<{ on: boolean; job: JobSummary | null } | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { svcApi<{ on: boolean; job: JobSummary | null }>('svc_job_for_quote', undefined, `&quotationId=${encodeURIComponent(quotationId)}`).then(setState).catch(() => setState(null)); }, [quotationId]);
  if (!state?.on) return null;
  const openJob = (id: string) => { setServicesIntent(`job:${id}`); adminGo('jobs'); };
  if (state.job) return <button type="button" className={btnGhost} onClick={() => openJob(state.job!.id)}><Briefcase size={14} />{t('Open job {n}', { n: state.job.number })}</button>;
  return (
    <button type="button" className={btnPrimary} disabled={busy} data-testid="quote-create-job" onClick={async () => {
      setBusy(true);
      try {
        const r = await svcApi<{ job: JobSummary; created: boolean }>('svc_job_from_quote', { quotationId });
        flash('ok', t('Job {n} created from the quotation.', { n: r.job.number }));
        setState({ on: true, job: r.job });
        openJob(r.job.id);
      } catch (e: any) { flash('err', e.message); }
      setBusy(false);
    }}>{busy ? <Loader2 size={14} className="animate-spin" /> : <Briefcase size={14} />}{t('Create job')}</button>
  );
};

type Row = { id: string; number: string; title: string; clientName: string; endDate: string; fee: number; currency: string; cycle: 'monthly' | 'yearly' };

/** Money → Renewals: maintenance contracts (AMC plans) ending in the next 60 days, under the domain and hosting renewals. */
export const AmcRenewalRows = () => {
  const t = useT();
  const [rows, setRows] = useState<Row[] | null>(null);
  useEffect(() => { svcApi<{ renewals: Row[] }>('svc_amc_renewals').then(r => setRows(r.renewals)).catch(() => setRows([])); }, []);
  if (!rows?.length) return null;
  return (
    <div className="mt-5" data-testid="amc-renewals">
      <h4 className="mb-2 flex items-center gap-2 text-sm font-bold text-a-ink-2"><RotateCcw size={14} />{t('AMC plans ending')}</h4>
      <ul className="divide-y divide-a-line">
        {rows.map(r => {
          const n = daysUntil(r.endDate);
          return (
            <li key={r.id} className="flex cursor-pointer flex-wrap items-center justify-between gap-2 py-3 text-sm hover:bg-a-soft focus-visible:bg-a-soft focus-visible:outline-none" tabIndex={0}
              onClick={() => { setServicesIntent(`amc:${r.id}`); adminGo('amc'); }} onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setServicesIntent(`amc:${r.id}`); adminGo('amc'); } }}>
              <div><b className="text-a-ink">{r.title}</b><div className="text-xs text-a-muted">{r.clientName} · {r.number} · <bdi>{money(r.fee, currencyOf(r.currency))}</bdi> {r.cycle === 'monthly' ? t('/ month') : t('/ year')}</div></div>
              <Pill tone={n < 0 ? 'red' : n <= 14 ? 'amber' : 'slate'}>{n < 0 ? t('{n} days late', { n: -n }) : n === 0 ? t('today') : t('in {n} days', { n })} · {fmtDate(r.endDate)}</Pill>
            </li>
          );
        })}
      </ul>
    </div>
  );
};
