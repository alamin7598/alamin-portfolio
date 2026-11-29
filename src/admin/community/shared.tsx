import React, { useCallback, useEffect, useState } from 'react';
import { adminApi } from '../api';
import { useT, dateLocale, type T } from '../i18n';
import { currencyOf, money as fmtMoney } from '../../../shared/billing';
import { FUNDS, type CampaignStatus, type CampaignSummary, type CommunitySettings, type DonationStatus, type Fund, type FundAmounts, type VolunteerStatus } from '../../../shared/community';
import type { SiteDocT } from '../pages';

/** Props every Community page gets from the dashboard. */
export type Flash = (k: 'ok' | 'err', t: string) => void;
export type PageProps = { doc: SiteDocT; flash: Flash; go?: (page: string) => void };

export const money = (minor: number, code: string) => fmtMoney(minor, currencyOf(code));
export const tx = (b: { en?: string; bn?: string; ar?: string } | undefined, l: 'en' | 'bn' | 'ar') => (b ? (b[l] || '').trim() || b.en || b.bn || b.ar || '' : '');
export const fmtDay = (ymd: string) => (ymd ? new Intl.DateTimeFormat(dateLocale(), { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${ymd.slice(0, 10)}T00:00:00Z`)) : '—');
export const todayYmd = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

/* ---------- labels (stored values stay English) ---------- */
export const fundLabel = (t: T, f: Fund) => (f === 'general' ? t('General donation') : f === 'sadaqah' ? t('Sadaqah') : t('Zakat'));
export const FUND_DOT: Record<Fund, string> = { general: 'bg-purple-500', sadaqah: 'bg-sky-500', zakat: 'bg-emerald-500' };
export const FUND_TEXT: Record<Fund, string> = { general: 'text-purple-600', sadaqah: 'text-sky-600', zakat: 'text-emerald-600' };
export const FundTag = ({ fund }: { fund: Fund }) => {
  const t = useT();
  return <span className={`inline-flex items-center gap-1.5 whitespace-nowrap text-xs font-bold ${FUND_TEXT[fund]}`}><span className={`h-2 w-2 rounded-full ${FUND_DOT[fund]}`} aria-hidden />{fundLabel(t, fund)}</span>;
};
export const campaignStatusLabel = (t: T, s: CampaignStatus) => (s === 'draft' ? t('Draft') : s === 'running' ? t('Running') : s === 'completed' ? t('Completed') : t('Archived'));
export const campaignTone = (s: CampaignStatus) => (s === 'running' ? 'green' : s === 'completed' ? 'fuchsia' : s === 'draft' ? 'amber' : 'slate') as 'green' | 'fuchsia' | 'amber' | 'slate';
export const donationStatusLabel = (t: T, s: DonationStatus) => (s === 'pending' ? t('Not paid yet') : s === 'submitted' ? t('To verify') : s === 'verified' ? t('Verified') : t('Rejected'));
export const donationTone = (s: DonationStatus) => (s === 'verified' ? 'green' : s === 'submitted' ? 'amber' : s === 'rejected' ? 'red' : 'slate') as 'green' | 'amber' | 'red' | 'slate';
export const volunteerStatusLabel = (t: T, s: VolunteerStatus) => (s === 'new' ? t('New') : s === 'active' ? t('Active') : t('Inactive'));
export const volunteerTone = (s: VolunteerStatus) => (s === 'new' ? 'amber' : s === 'active' ? 'green' : 'slate') as 'amber' | 'green' | 'slate';

/** Amounts of each fund on their own line (funds are never added together). */
export const FundLines = ({ amounts, currency, empty }: { amounts: FundAmounts; currency: string; empty?: React.ReactNode }) => {
  const list = FUNDS.filter(f => (amounts[f] || 0) !== 0);
  if (!list.length) return <>{empty ?? <span className="text-a-faint">—</span>}</>;
  return <span className="grid gap-0.5">{list.map(f => <span key={f} className="flex items-center justify-between gap-3"><FundTag fund={f} /><b className="tabular-nums text-a-ink">{money(amounts[f]!, currency)}</b></span>)}</span>;
};

/** A thin bar with one segment per fund. */
export const FundBar = ({ goal, amounts }: { goal: number; amounts: FundAmounts }) => {
  let room = 100;
  return (
    <div className="flex h-2 overflow-hidden rounded-full bg-a-track" aria-hidden>
      {FUNDS.map(f => {
        const pct = goal > 0 ? Math.min(room, ((amounts[f] || 0) / goal) * 100) : 0;
        room -= pct;
        return pct > 0 ? <span key={f} className={FUND_DOT[f]} style={{ width: `${pct}%` }} /> : null;
      })}
    </div>
  );
};

export type Totals = Record<string, Record<string, FundAmounts>>;
export type Overview = { campaigns: CampaignSummary[]; totals: Totals; tz: string; currency: string };

/** Campaigns and verified totals (Campaigns, Impact). */
export const useOverview = (flash: Flash) => {
  const [data, setData] = useState<Overview | null>(null);
  const load = useCallback(() => adminApi<Overview>('com_overview').then(setData).catch(e => flash('err', e.message)), [flash]);
  useEffect(() => { void load(); }, [load]);
  return { data, load };
};

/** Settings → Community (each card has its own Save). */
export const useCommunitySettings = (flash: Flash) => {
  const [s, setS] = useState<CommunitySettings | null>(null);
  const [busy, setBusy] = useState(false);
  const [dirty, setDirty] = useState(false);
  useEffect(() => { adminApi<{ settings: CommunitySettings }>('com_settings').then(r => setS(r.settings)).catch(e => flash('err', e.message)); }, [flash]);
  const set = (fn: (x: CommunitySettings) => CommunitySettings) => { setS(x => (x ? fn(x) : x)); setDirty(true); };
  const save = async (ok: string) => {
    if (!s) return;
    setBusy(true);
    try { const r = await adminApi<{ settings: CommunitySettings }>('com_settings_save', { settings: s }); setS(r.settings); setDirty(false); flash('ok', ok); } catch (e: any) { flash('err', e.message); } finally { setBusy(false); }
  };
  return { s, set, save, busy, dirty };
};

export const Spinner = () => <div className="flex justify-center py-24"><span className="h-6 w-6 animate-spin rounded-full border-2 border-fuchsia-500 border-t-transparent" aria-label="…" /></div>;
