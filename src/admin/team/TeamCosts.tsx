import React from 'react';
import { UsersRound } from 'lucide-react';
import type { BillingConfig } from '../../../shared/billing';
import { csvAmount, type PerCurrency } from '../../../shared/money';
import { useT } from '../i18n';
import { Card } from '../ui';
import { BarChart, CsvButton, PerCur, downloadCsv, fmtMoney, monthName } from '../money/shared';

/** What api/_lib/reports.ts adds to the report (api/_lib/team.ts teamCostsFor). */
export type TeamCosts = { byMonth: { month: string; amounts: PerCurrency }[]; total: PerCurrency; count: number; net: PerCurrency };

/**
 * Reports → Team costs: payouts to the team per month (in the chosen currency) and Net = income − team costs per
 * currency. Shown only when the period has payouts.
 */
export const TeamCostsCard = ({ costs, received, code, codes, cfg, main, from, to }: {
  costs?: TeamCosts; received: PerCurrency; code: string; codes: string[]; cfg: BillingConfig; main: string; from: string; to: string;
}) => {
  const t = useT();
  if (!costs || !costs.count) return null;
  const dec = (k: string) => cfg.currencies.find(x => x.code === k)?.decimals ?? 2;
  const all = [...new Set([...codes, ...Object.keys(costs.total)])];
  const months = costs.byMonth.map(m => ({ key: m.month, label: monthName(m.month), value: m.amounts[code] || 0, display: fmtMoney(m.amounts[code] || 0, code, cfg) }));
  return (
    <Card className="lg:col-span-3" title={<span className="flex items-center gap-2"><UsersRound size={17} className="text-fuchsia-500" />{t('Team costs')}</span>}
      hint={t('Payouts to your team in this period ({code}), and what is left of the income after them.', { code })}
      action={<CsvButton label={t('Team costs')} onClick={() => downloadCsv(`team-costs-${from}-${to}`, ['Month', ...all], costs.byMonth.map(m => [m.month, ...all.map(k => csvAmount(m.amounts[k] || 0, dec(k)))]))} />}>
      <div className="grid gap-5 lg:grid-cols-3">
        <div className="lg:col-span-2"><BarChart data={months} scale={10 ** dec(code)} label={`${t('Team costs')} (${code})`} /></div>
        <dl className="space-y-3 self-center">
          <div className="flex items-start justify-between gap-3 border-b border-a-line pb-2"><dt className="text-sm text-a-ink-2">{t('Received')}</dt><dd className="text-end font-bold"><PerCur m={received} cfg={cfg} main={main} className="items-end" /></dd></div>
          <div className="flex items-start justify-between gap-3 border-b border-a-line pb-2"><dt className="text-sm text-a-ink-2">{t('Team costs')}<span className="block text-xs text-a-muted">{costs.count === 1 ? t('One payout') : t('{n} payouts', { n: costs.count })}</span></dt><dd className="text-end font-bold text-rose-600"><PerCur m={costs.total} cfg={cfg} main={main} className="items-end" /></dd></div>
          <div className="flex items-start justify-between gap-3"><dt className="font-bold text-a-ink">{t('Net (income − team costs)')}</dt><dd className="text-end font-extrabold text-a-ink"><PerCur m={costs.net} cfg={cfg} main={main} className="items-end" /></dd></div>
        </dl>
      </div>
    </Card>
  );
};
