import React, { useEffect, useState } from 'react';
import { ArrowRight, Briefcase, GraduationCap, Settings, TrendingUp } from 'lucide-react';
import { adminApi } from './api';
import { useT } from './i18n';
import { currencyOf, money } from '../../shared/billing';
import { featureOn, moneyOn, pageOn, type FeatureSettings } from '../../shared/features';
import type { Pipeline } from '../../api/_lib/pipeline';

/**
 * Dashboard → Overview, under the hero: one card per business that is switched on, showing how work flows
 * (Tutoring: enquiries → students → fees due; Services: leads → clients → unpaid invoices; Sales: money in today).
 * Numbers come from the `overview_pipeline` action (api/_lib/pipeline.ts); "—" means that data does not exist yet.
 */
type Step = { page: string; label: string; value: React.ReactNode; sub?: React.ReactNode; alert?: boolean; testid: string };

const amounts = (m: Record<string, number> | undefined) => {
  const list = Object.entries(m || {}).filter(([, v]) => v);
  return list.length ? list.map(([c, v]) => money(v, currencyOf(c))).join(' · ') : '';
};

const Card = ({ icon, title, tint, steps, go, onSettings, settingsLabel, testid }: {
  icon: React.ReactNode; title: string; tint: string; steps: Step[]; go: (id: string) => void; onSettings?: () => void; settingsLabel: string; testid: string;
}) => (
  <section data-testid={testid} className="rounded-2xl border border-a-line bg-a-surface p-4 shadow-[var(--a-shadow)] sm:p-5">
    <header className="mb-3 flex items-center gap-2.5">
      <span className={`grid h-9 w-9 place-items-center rounded-xl ${tint}`} aria-hidden>{icon}</span>
      <h3 className="min-w-0 flex-1 truncate font-display text-base font-bold text-a-ink">{title}</h3>
      {onSettings && <button type="button" onClick={onSettings} aria-label={settingsLabel} title={settingsLabel} className="grid h-8 w-8 place-items-center rounded-lg text-a-faint hover:bg-a-hover hover:text-fuchsia-600"><Settings size={15} /></button>}
    </header>
    {/* A funnel read top to bottom: each step is a row (label and note, then the number), joined by a line. */}
    <ol className="relative space-y-1.5">
      {steps.map((s, i) => (
        <li key={s.page + i} className="relative">
          {i > 0 && <span aria-hidden className="absolute -top-1.5 start-[1.05rem] h-1.5 w-px bg-a-line" />}
          <button type="button" onClick={() => go(s.page)} data-testid={s.testid}
            className={`flex w-full items-center gap-3 rounded-xl border px-3 py-2 text-start transition hover:border-fuchsia-400/60 hover:bg-a-hover ${s.alert ? 'border-rose-500/40 bg-rose-500/5' : 'border-a-line'}`}>
            <span className={`grid h-5 w-5 shrink-0 place-items-center rounded-full text-[0.65rem] font-extrabold tabular-nums ${s.alert ? 'bg-rose-500/15 text-rose-600' : 'bg-a-hover text-a-muted'}`} aria-hidden>{i + 1}</span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[0.85rem] font-semibold text-a-ink-2">{s.label}</span>
              {s.sub && <span className={`block truncate text-[0.72rem] ${s.alert ? 'font-semibold text-rose-600' : 'text-a-faint'}`}>{s.sub}</span>}
            </span>
            <span className="shrink-0 font-display text-lg font-extrabold tabular-nums text-a-ink" data-value>{s.value}</span>
            <ArrowRight size={14} className="shrink-0 text-a-faint rtl:-scale-x-100" aria-hidden />
          </button>
        </li>
      ))}
    </ol>
  </section>
);

export const PipelineCards = ({ settings, go, openSettings }: {
  settings: FeatureSettings; go: (id: string) => void; openSettings?: (group: 'tutoring' | 'services') => void;
}) => {
  const t = useT();
  const [p, setP] = useState<Pipeline | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => { adminApi<Pipeline>('overview_pipeline').then(setP).catch(() => setFailed(true)); }, []);
  const dash = '—';
  const v = (n: number | undefined) => (p ? n ?? dash : failed ? dash : '…');
  const on = (page: string) => pageOn(settings, page);

  const cards: React.ReactNode[] = [];
  if (featureOn(settings, 'tutoring')) {
    const fees = p?.tutoring.feesDue;
    const steps: Step[] = [
      { page: 'enquiries', label: t('Enquiries'), value: v(p?.tutoring.enquiries), sub: t('not enrolled yet'), testid: 'pipe-enquiries' },
      { page: 'students', label: t('Students'), value: v(p?.tutoring.students), sub: t('enrolled'), testid: 'pipe-students' },
      { page: 'fees', label: t('Fees due this month'), value: p ? (fees ? fees.count : dash) : v(undefined), sub: fees ? amounts(fees.amounts) || undefined : p ? t('Fees arrive with Fees & Packages') : undefined, testid: 'pipe-fees' },
    ].filter(s => on(s.page));
    if (steps.length) cards.push(<Card key="tutoring" testid="pipeline-tutoring" icon={<GraduationCap size={17} />} tint="bg-violet-500/10 text-violet-600" title={t('Tutoring')} steps={steps} go={go}
      onSettings={openSettings && (() => openSettings('tutoring'))} settingsLabel={t('Tutoring settings')} />);
  }
  if (featureOn(settings, 'services')) {
    const unpaid = p?.services.unpaid;
    const overdue = p?.services.overdue || 0;
    const steps: Step[] = [
      { page: 'leads', label: t('Leads'), value: v(p?.services.leads), sub: p ? t('{n} this month', { n: p.services.leadsThisMonth }) : undefined, testid: 'pipe-leads' },
      { page: 'clients', label: t('Clients'), value: v(p?.services.clients), testid: 'pipe-clients' },
      { page: 'invoices', label: t('Unpaid invoices'), value: p ? unpaid?.count ?? dash : v(undefined), alert: overdue > 0,
        sub: p ? (overdue ? t('{n} overdue', { n: overdue }) + (amounts(unpaid?.amounts) ? ` · ${amounts(unpaid?.amounts)}` : '') : amounts(unpaid?.amounts) || t('nothing owed')) : undefined, testid: 'pipe-unpaid' },
    ].filter(s => on(s.page));
    if (steps.length) cards.push(<Card key="services" testid="pipeline-services" icon={<Briefcase size={17} />} tint="bg-sky-500/10 text-sky-600" title={t('Services & Clients')} steps={steps} go={go}
      onSettings={openSettings && (() => openSettings('services'))} settingsLabel={t('Services settings')} />);
  }
  if (moneyOn(settings)) {
    const steps: Step[] = [
      { page: 'payments', label: t("Today's income"), value: p ? amounts(p.sales.today.amounts) || '0' : v(undefined), sub: p ? (p.sales.today.count === 1 ? t('{n} payment', { n: 1 }) : t('{n} payments', { n: p.sales.today.count })) : undefined, testid: 'pipe-today' },
      { page: 'reports', label: t('This month'), value: p ? amounts(p.sales.month.amounts) || '0' : v(undefined), sub: p ? (p.sales.month.count === 1 ? t('{n} payment', { n: 1 }) : t('{n} payments', { n: p.sales.month.count })) : undefined, testid: 'pipe-month' },
      ...(featureOn(settings, 'store') ? [{ page: featureOn(settings, 'store.orders') ? 'orders' : 'catalog', label: t('Store orders'), value: p?.sales.orders ? p.sales.orders.count : dash, sub: p?.sales.orders ? amounts(p.sales.orders.amounts) || undefined : t('Online orders come later'), testid: 'pipe-orders' }] : []),
    ].filter(s => on(s.page));
    if (steps.length) cards.push(<Card key="sales" testid="pipeline-sales" icon={<TrendingUp size={17} />} tint="bg-emerald-500/10 text-emerald-600" title={t('Sales')} steps={steps} go={go} settingsLabel="" />);
  }
  if (!cards.length) return null;
  return <div className={`mb-4 grid gap-3 ${cards.length >= 3 ? 'xl:grid-cols-3' : cards.length === 2 ? 'lg:grid-cols-2' : ''}`} data-testid="pipeline">{cards}</div>;
};
