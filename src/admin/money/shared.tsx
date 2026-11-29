import React, { useEffect, useId, useState } from 'react';
import { Download } from 'lucide-react';
import { DEFAULT_BILLING, currencyOf, money, type BillingConfig, type CatalogKind } from '../../../shared/billing';
import { RANGE_PRESETS, currenciesOf, presetRange, toCsv, type PerCurrency, type RangePreset } from '../../../shared/money';
import { dateLocale, useT } from '../i18n';
import { billingApi } from '../billing/shared';
import { btnGhost, input } from '../ui';

/** Billing settings (currencies, catalog) for the money pages; falls back to the defaults when it cannot load. */
export const useBillingConfig = () => {
  const [cfg, setCfg] = useState<BillingConfig | null>(null);
  useEffect(() => { billingApi<{ config: BillingConfig }>('config').then(r => setCfg(r.config)).catch(() => setCfg(DEFAULT_BILLING)); }, []);
  return [cfg, setCfg] as const;
};

export const fmtMoney = (minor: number, code: string, cfg?: BillingConfig | null) => money(minor, currencyOf(code, cfg?.currencies));

/** Amounts in several currencies, one under the other (never added together). */
export const PerCur = ({ m, cfg, main = 'BDT', className = '', empty = '—' }: { m: PerCurrency | undefined; cfg?: BillingConfig | null; main?: string; className?: string; empty?: React.ReactNode }) => {
  const codes = currenciesOf(m || {}, main);
  if (!codes.length) return <span className={className}>{empty}</span>;
  return <span className={`inline-flex flex-col tabular-nums ${className}`}>{codes.map(c => <span key={c} dir="ltr" className={(m![c] || 0) < 0 ? 'text-rose-600' : ''}>{fmtMoney(m![c], c, cfg)}</span>)}</span>;
};
/** The same on one line: "৳1,000.00 · QAR 50.00". */
export const perCurText = (m: PerCurrency | undefined, cfg?: BillingConfig | null, main = 'BDT') => currenciesOf(m || {}, main).map(c => fmtMoney(m![c], c, cfg)).join(' · ') || '0';

/** "1 payment" / "3 payments" (the dictionary has both forms). */
export const countText = (t: (en: string, v?: Record<string, string | number>) => string, n: number, one: string, many: string) => (n === 1 ? t(one) : t(many, { n }));

/** Date for the dashboard in its language (Latin digits). */
export const fmtDay = (ymd?: string | null) => (ymd ? new Intl.DateTimeFormat(dateLocale(), { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${ymd.slice(0, 10)}T00:00:00Z`)) : '—');
export const fmtDateTime = (iso: string) => new Intl.DateTimeFormat(dateLocale(), { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }).format(new Date(iso));
export const monthName = (ym: string) => new Intl.DateTimeFormat(dateLocale(), { month: 'short', year: '2-digit', timeZone: 'UTC' }).format(new Date(`${ym}-01T00:00:00Z`));
export const localToday = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

/** Saves a CSV file (with a byte-order mark, so Excel reads Bangla and Arabic names correctly). */
export const downloadCsv = (name: string, head: string[], rows: (string | number | null | undefined)[][]) => {
  const blob = new Blob(['﻿', toCsv(head, rows)], { type: 'text/csv;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `${name}.csv`;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
};

export const CsvButton = ({ onClick, label }: { onClick: () => void; label?: string }) => {
  const t = useT();
  return <button type="button" className={`${btnGhost} !h-9 !px-3`} onClick={onClick} aria-label={label ? `${t('Export CSV')} — ${label}` : t('Export CSV')}><Download size={14} /><span className="hidden sm:inline">CSV</span></button>;
};

const PRESET_LABEL: Record<RangePreset, string> = {
  'this-month': 'This month', 'last-month': 'Last month', 'this-quarter': 'This quarter', 'this-year': 'This year', 'last-year': 'Last year', 'last-12': 'Last 12 months', all: 'All time',
};

/** Date range: a ready-made period or your own from / to dates. */
export const RangePicker = ({ from, to, onChange, today, allowAll = true }: { from: string; to: string; onChange: (from: string, to: string) => void; today: string; allowAll?: boolean }) => {
  const t = useT();
  const id = useId();
  const preset = RANGE_PRESETS.find(p => { const [a, b] = presetRange(p, today); return a === from && b === to; }) || 'custom';
  return (
    <div className="flex flex-wrap items-end gap-2" role="group" aria-label={t('Period')}>
      <div>
        <label htmlFor={`${id}-p`} className="mb-1 block text-xs font-semibold text-a-muted">{t('Period')}</label>
        <select id={`${id}-p`} className={`${input} !min-h-10 !py-1.5`} value={preset} onChange={e => { if (e.target.value === 'custom') return; const [a, b] = presetRange(e.target.value as RangePreset, today); onChange(a, b); }}>
          {RANGE_PRESETS.filter(p => allowAll || p !== 'all').map(p => <option key={p} value={p}>{t(PRESET_LABEL[p])}</option>)}
          <option value="custom">{t('Custom dates')}</option>
        </select>
      </div>
      <div>
        <label htmlFor={`${id}-f`} className="mb-1 block text-xs font-semibold text-a-muted">{t('From')}</label>
        <input id={`${id}-f`} type="date" dir="ltr" className={`${input} !min-h-10 !py-1.5`} value={from} max={to || undefined} onChange={e => onChange(e.target.value, to)} />
      </div>
      <div>
        <label htmlFor={`${id}-t`} className="mb-1 block text-xs font-semibold text-a-muted">{t('To')}</label>
        <input id={`${id}-t`} type="date" dir="ltr" className={`${input} !min-h-10 !py-1.5`} value={to} min={from || undefined} onChange={e => onChange(from, e.target.value)} />
      </div>
    </div>
  );
};

/** Short numbers for chart labels: 12.5K, 1.2M (Latin digits, like the rest of the dashboard). */
const compact = (n: number) => new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 }).format(n);

/**
 * A single-series bar chart in plain SVG (no chart library): one colour, rounded tops, a light grid, values on the
 * bars, a title per bar for hover and screen readers. In Arabic the time axis runs right to left.
 */
export const BarChart = ({ data, label, height = 220, scale = 1 }: { data: { key: string; label: string; value: number; display: string }[]; label: string; height?: number; /** Divide values by this for the short labels (100 for minor units). */ scale?: number }) => {
  const id = useId();
  const rtl = typeof document !== 'undefined' && document.documentElement.dir === 'rtl';
  const rows = rtl ? [...data].reverse() : data;
  const max = Math.max(1, ...rows.map(d => d.value));
  const W = Math.max(320, rows.length * 56), H = height, top = 22, bottom = 28, left = 8;
  const plot = H - top - bottom;
  const slot = (W - left * 2) / Math.max(1, rows.length);
  const bw = Math.min(36, slot * 0.62);
  const grid = [0.25, 0.5, 0.75, 1].map(f => top + plot - plot * f);
  return (
    <div className="w-full overflow-x-auto">
      <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full min-w-[320px] text-fuchsia-600" role="img" aria-labelledby={`${id}-t`}>
        <title id={`${id}-t`}>{label}</title>
        {grid.map((y, i) => <line key={i} x1={0} x2={W} y1={y} y2={y} stroke="currentColor" strokeOpacity={0.12} />)}
        <line x1={0} x2={W} y1={top + plot} y2={top + plot} stroke="currentColor" strokeOpacity={0.3} />
        {rows.map((d, i) => {
          const h = d.value > 0 ? Math.max(2, (d.value / max) * plot) : 0;
          const x = left + i * slot + (slot - bw) / 2;
          const y = top + plot - h;
          return (
            <g key={d.key}>
              <title>{`${d.label}: ${d.display}`}</title>
              <rect x={left + i * slot} y={top} width={slot} height={plot} fill="transparent" />
              {h > 0 && <g opacity={0.85}><rect x={x} y={y} width={bw} height={h} rx={Math.min(4, h / 2)} fill="currentColor" /><rect x={x} y={y + h / 2} width={bw} height={h / 2} fill="currentColor" /></g>}
              {d.value > 0 && <text x={x + bw / 2} y={y - 6} textAnchor="middle" fontSize={11} fontWeight={700} fill="currentColor">{compact(d.value / scale)}</text>}
              <text x={x + bw / 2} y={H - 9} textAnchor="middle" fontSize={11} fill="currentColor" fillOpacity={0.65}>{d.label}</text>
            </g>
          );
        })}
      </svg>
    </div>
  );
};

/** Horizontal share bars for a small breakdown; the amounts are printed too, so the bar is only a guide. */
export const Breakdown = ({ rows, empty }: { rows: { key: string; label: React.ReactNode; extra?: React.ReactNode; value: number; display: React.ReactNode }[]; empty: string }) => {
  if (!rows.length) return <p className="text-sm text-a-muted">{empty}</p>;
  const max = Math.max(1, ...rows.map(r => Math.abs(r.value)));
  return (
    <ul className="divide-y divide-a-line">
      {rows.map(r => (
        <li key={r.key} className="flex items-center gap-3 py-2.5">
          <div className="min-w-0 flex-1">
            <div className="truncate text-sm font-semibold text-a-ink">{r.label}</div>
            {r.extra && <div className="text-xs text-a-muted">{r.extra}</div>}
            <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-a-hover" aria-hidden>
              <div className={`h-full rounded-full ${r.value < 0 ? 'bg-rose-500/70' : 'bg-gradient-to-r from-purple-600 to-fuchsia-600'}`} style={{ width: `${Math.max(2, (Math.abs(r.value) / max) * 100)}%` }} />
            </div>
          </div>
          <div className="shrink-0 text-end text-sm font-bold tabular-nums text-a-ink" dir="ltr">{r.display}</div>
        </li>
      ))}
    </ul>
  );
};

/** Currency tabs for a chart or breakdown (shown only when there is more than one). */
export const CurrencyTabs = ({ codes, value, onChange }: { codes: string[]; value: string; onChange: (c: string) => void }) => {
  const t = useT();
  if (codes.length < 2) return null;
  return (
    <div className="flex flex-wrap gap-1.5" role="tablist" aria-label={t('Currency')}>
      {codes.map(c => <button key={c} type="button" role="tab" aria-selected={value === c} onClick={() => onChange(c)} className={`rounded-full px-3 py-1 text-xs font-bold ${value === c ? 'bg-[#1b0b3a] text-white' : 'border border-a-line text-a-ink-2 hover:bg-a-hover'}`}>{c}</button>)}
    </div>
  );
};

/** "Show as a table" under a chart (the same numbers, for screen readers and copying). */
export const TableToggle = ({ children }: { children: React.ReactNode }) => {
  const t = useT();
  return <details className="mt-3"><summary className="cursor-pointer text-sm font-semibold text-fuchsia-600">{t('Show as a table')}</summary><div className="mt-2 overflow-x-auto">{children}</div></details>;
};

export const th = 'py-2 pe-3 text-start text-xs font-bold uppercase tracking-wider text-a-faint';
export const td = 'py-2.5 pe-3';

/** "Service", "Physical product", "Digital product" in the dashboard's language. */
export const kindLabel = (k: CatalogKind | undefined, t: (s: string) => string) => (k === 'physical' ? t('Physical product') : k === 'digital' ? t('Digital product') : t('Service'));
