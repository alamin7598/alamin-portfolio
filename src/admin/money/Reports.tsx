import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { BarChart3, CheckCircle2, FileText, Loader2, Receipt, RefreshCw, Wallet } from 'lucide-react';
import { categoryName } from '../../../shared/billing';
import { AGING_BUCKETS, currenciesOf, csvAmount, presetRange, type AgingBucket, type OpenInvoice, type PerCurrency } from '../../../shared/money';
import type { Bi } from '../../../shared/appointments';
import { adminApi } from '../api';
import { useT } from '../i18n';
import { Card, PageHead, Pill, Stat, btnGhost } from '../ui';
import type { Flash } from '../billing/shared';
import { TeamCostsCard, type TeamCosts } from '../team/TeamCosts';
import { BarChart, Breakdown, countText, CsvButton, CurrencyTabs, PerCur, RangePicker, TableToggle, downloadCsv, fmtMoney, localToday, monthName, perCurText, td, th, useBillingConfig } from './shared';

type Report = {
  from: string; to: string; today: string; defaultCurrency: string;
  received: PerCurrency; invoiced: PerCurrency; promoOff: PerCurrency;
  revenueByMonth: { month: string; amounts: PerCurrency }[];
  aging: { buckets: Record<AgingBucket, { count: number; amounts: PerCurrency }>; total: PerCurrency; count: number };
  open: OpenInvoice[];
  byCategory: { id: string; name: { en: string; bn?: string; ar?: string } | null; kind?: string; amounts: PerCurrency }[];
  topClients: { client: string; currency: string; received: number; payments: number }[];
  bookingsByType: { typeId: string; title: Bi; total: number; confirmed: number; cancelled: number; paid: number; revenue: number; promoOff: number }[];
  /** Team payouts and income − team costs (api/_lib/team.ts). */
  teamCosts?: TeamCosts;
  quotations: { sent: number; accepted: number; declined: number; waiting: number; expired: number; rate: number; decidedRate: number; value: PerCurrency; wonValue: PerCurrency };
};

const AGING_LABEL: Record<AgingBucket, string> = { current: 'Not due yet', d1_30: '1–30 days late', d31_60: '31–60 days late', d61_90: '61–90 days late', d90p: 'Over 90 days late' };

/**
 * Dashboard → Money → Reports: revenue by month, what clients owe and how late, sales by category, top clients,
 * bookings by session type and how many quotations were accepted, for any period. Each table exports to CSV.
 */
export const ReportsPage = ({ flash }: { flash: Flash }) => {
  const t = useT();
  const [cfg] = useBillingConfig();
  const [range, setRange] = useState<[string, string]>(() => presetRange('this-year', localToday()));
  const [r, setR] = useState<Report | null>(null);
  const [loading, setLoading] = useState(false);
  const [cur, setCur] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try { setR(await adminApi<Report>('money_reports', undefined, `&from=${range[0]}&to=${range[1]}`)); } catch (e: any) { flash('err', e.message); }
    setLoading(false);
  }, [range, flash]);
  useEffect(() => { load(); }, [load]);

  const codes = useMemo(() => {
    if (!r) return [];
    const all: PerCurrency = { ...r.received, ...r.invoiced, ...r.aging.total };
    r.revenueByMonth.forEach(m => Object.assign(all, m.amounts));
    r.byCategory.forEach(c => Object.assign(all, c.amounts));
    Object.assign(all, r.teamCosts?.total || {});
    return currenciesOf(Object.fromEntries(Object.keys(all).map(k => [k, 1])), r.defaultCurrency);
  }, [r]);
  const c = codes.includes(cur) ? cur : codes[0] || r?.defaultCurrency || 'BDT';

  if (!r || !cfg) return <div className="flex justify-center py-24"><Loader2 className="animate-spin text-fuchsia-400" /></div>;
  const main = r.defaultCurrency;
  const dec = (code: string) => cfg.currencies.find(x => x.code === code)?.decimals ?? 2;
  const csvName = (what: string) => `${what}-${r.from}-${r.to}`;
  const lang = t.lang;
  const catLabel = (x: Report['byCategory'][number]) => (x.id === '' ? t('No category') : x.name ? categoryName({ name: x.name }, lang) : x.id);
  const typeLabel = (b: Bi) => (lang !== 'en' && b[lang]) || b.en;
  const months = r.revenueByMonth.map(m => ({ key: m.month, label: monthName(m.month), value: m.amounts[c] || 0, display: fmtMoney(m.amounts[c] || 0, c, cfg) }));
  const monthTotal = months.reduce((s, m) => s + m.value, 0);
  const cats = r.byCategory.filter(x => x.amounts[c]).sort((a, b) => (b.amounts[c] || 0) - (a.amounts[c] || 0));
  const clients = r.topClients.filter(x => x.currency === c).slice(0, 10);
  const q = r.quotations;

  return (
    <>
      <PageHead title={t('Reports')} sub={t('Your money at a glance: what came in, what is owed, what sells and what converts. Amounts stay in their own currency.')}
        action={<button className={btnGhost} onClick={load} aria-label={t('Refresh')}>{loading ? <Loader2 size={14} className="animate-spin" /> : <RefreshCw size={14} />}<span className="hidden sm:inline">{t('Refresh')}</span></button>} />

      <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <RangePicker from={range[0]} to={range[1]} today={r.today} allowAll={false} onChange={(a, b) => { if (a && b) setRange([a, b]); }} />
        <CurrencyTabs codes={codes} value={c} onChange={setCur} />
      </div>

      <div className="mb-5 grid grid-cols-2 gap-3 xl:grid-cols-4">
        <Stat icon={<Wallet size={17} />} accent="green" label={t('Received')} value={<PerCur m={r.received} cfg={cfg} main={main} empty={fmtMoney(0, main, cfg)} />} sub={t('payments in this period')} />
        <Stat icon={<FileText size={17} />} accent="purple" label={t('Invoiced')} value={<PerCur m={r.invoiced} cfg={cfg} main={main} empty={fmtMoney(0, main, cfg)} />} sub={t('invoices issued in this period')} />
        <Stat icon={<Receipt size={17} />} accent="amber" label={t('Owed to you now')} value={<PerCur m={r.aging.total} cfg={cfg} main={main} empty={fmtMoney(0, main, cfg)} />} sub={countText(t, r.aging.count, 'One invoice', '{n} invoices')} />
        <Stat icon={<CheckCircle2 size={17} />} accent="sky" label={t('Quotations accepted')} value={`${q.rate}%`} sub={t('{a} of {n} sent', { a: q.accepted, n: q.sent })} />
      </div>

      <div className="grid gap-5 lg:grid-cols-3">
        <Card className="lg:col-span-2" title={<span className="flex items-center gap-2"><BarChart3 size={17} className="text-fuchsia-500" />{t('Revenue by month')}</span>}
          hint={`${t('Payments received, {code}.', { code: c })} ${t('Total')}: ${fmtMoney(monthTotal, c, cfg)}`}
          action={<CsvButton label={t('Revenue by month')} onClick={() => downloadCsv(csvName('revenue-by-month'), ['Month', ...codes], r.revenueByMonth.map(m => [m.month, ...codes.map(k => csvAmount(m.amounts[k] || 0, dec(k)))]))} />}>
          <BarChart data={months} scale={10 ** dec(c)} label={`${t('Revenue by month')} (${c}): ${fmtMoney(monthTotal, c, cfg)}`} />
          <TableToggle>
            <table className="w-full text-sm">
              <thead><tr><th scope="col" className={th}>{t('Month')}</th>{codes.map(k => <th key={k} scope="col" className={`${th} text-end`}>{k}</th>)}</tr></thead>
              <tbody className="divide-y divide-a-line">{r.revenueByMonth.map(m => <tr key={m.month}><td className={td}>{monthName(m.month)}</td>{codes.map(k => <td key={k} className={`${td} text-end tabular-nums`} dir="ltr">{fmtMoney(m.amounts[k] || 0, k, cfg)}</td>)}</tr>)}</tbody>
            </table>
          </TableToggle>
        </Card>

        <Card title={t('What clients owe')} hint={t('Today, by how late it is.')}
          action={<CsvButton label={t('What clients owe')} onClick={() => downloadCsv(`receivables-aging-${r.today}`, ['Bucket', 'Invoices', ...codes], AGING_BUCKETS.map(b => [AGING_LABEL[b], r.aging.buckets[b].count, ...codes.map(k => csvAmount(r.aging.buckets[b].amounts[k] || 0, dec(k)))]))} />}>
          <dl className="space-y-2">
            {AGING_BUCKETS.map(b => {
              const x = r.aging.buckets[b];
              return (
                <div key={b} className="flex items-start justify-between gap-3 border-b border-a-line pb-2 last:border-0">
                  <dt className="text-sm text-a-ink-2">{t(AGING_LABEL[b])}<span className="block text-xs text-a-muted">{countText(t, x.count, 'One invoice', '{n} invoices')}</span></dt>
                  <dd className={`text-end font-bold ${(b === 'd61_90' || b === 'd90p') && x.count ? 'text-rose-600' : 'text-a-ink'}`}><PerCur m={x.amounts} cfg={cfg} main={main} className="items-end" /></dd>
                </div>
              );
            })}
            <div className="flex items-start justify-between gap-3 pt-1"><dt className="font-bold text-a-ink">{t('Total')}</dt><dd className="text-end font-extrabold text-a-ink"><PerCur m={r.aging.total} cfg={cfg} main={main} className="items-end" /></dd></div>
          </dl>
          {r.open.length > 0 && (
            <ul className="mt-4 space-y-1 border-t border-a-line pt-3 text-sm">
              {r.open.slice(0, 6).map(o => (
                <li key={o.id} className="flex justify-between gap-2"><span className="min-w-0 truncate"><bdi dir="ltr" className="font-mono text-xs font-semibold">{o.number}</bdi> {o.client}</span><span className="whitespace-nowrap tabular-nums" dir="ltr">{fmtMoney(o.balance, o.currency, cfg)}</span></li>
              ))}
            </ul>
          )}
        </Card>

        <Card title={t('Sales by category')} hint={t('Invoice lines issued in this period, {code}, before tax. From your catalog categories.', { code: c })}
          action={<CsvButton label={t('Sales by category')} onClick={() => downloadCsv(csvName('sales-by-category'), ['Category', 'Kind', ...codes], [...r.byCategory.map(x => [catLabel(x), x.kind || '', ...codes.map(k => csvAmount(x.amounts[k] || 0, dec(k)))]), ...(Object.keys(r.promoOff).length ? [['Promo discounts', '', ...codes.map(k => csvAmount(-(r.promoOff[k] || 0), dec(k)))]] : [])])} />}>
          <Breakdown empty={t('No invoices issued in this period.')} rows={[
            ...cats.map(x => ({ key: x.id || 'none', label: catLabel(x), extra: x.kind ? (x.kind === 'product' ? t('Product') : t('Service')) : undefined, value: x.amounts[c] || 0, display: fmtMoney(x.amounts[c] || 0, c, cfg) })),
            ...(r.promoOff[c] ? [{ key: 'promo', label: t('Promo discounts'), value: -(r.promoOff[c] || 0), display: fmtMoney(-(r.promoOff[c] || 0), c, cfg) }] : []),
          ]} />
        </Card>

        <Card title={t('Top clients')} hint={t('Money received in this period, {code}.', { code: c })}
          action={<CsvButton label={t('Top clients')} onClick={() => downloadCsv(csvName('top-clients'), ['Client', 'Currency', 'Received', 'Payments'], r.topClients.map(x => [x.client, x.currency, csvAmount(x.received, dec(x.currency)), x.payments]))} />}>
          <Breakdown empty={t('No payments in this period.')} rows={clients.map((x, i) => ({ key: `${x.client}-${i}`, label: x.client, extra: countText(t, x.payments, 'One payment', '{n} payments'), value: x.received, display: fmtMoney(x.received, x.currency, cfg) }))} />
        </Card>

        <Card title={t('Quotation conversion')} hint={t('Quotations sent in this period and what became of them.')}
          action={<CsvButton label={t('Quotation conversion')} onClick={() => downloadCsv(csvName('quotation-conversion'), ['Sent', 'Accepted', 'Declined', 'Waiting', 'Expired', 'Accepted %', 'Accepted % of decided', ...codes.map(k => `Value sent ${k}`), ...codes.map(k => `Value accepted ${k}`)],
            [[q.sent, q.accepted, q.declined, q.waiting, q.expired, q.rate, q.decidedRate, ...codes.map(k => csvAmount(q.value[k] || 0, dec(k))), ...codes.map(k => csvAmount(q.wonValue[k] || 0, dec(k)))]])} />}>
          <div className="flex items-center gap-4">
            <div className="relative h-24 w-24 shrink-0" role="img" aria-label={t('{p}% accepted', { p: q.rate })}>
              <svg viewBox="0 0 36 36" className="h-24 w-24 -rotate-90 text-fuchsia-600"><circle cx="18" cy="18" r="15.9" fill="none" stroke="currentColor" strokeOpacity={0.12} strokeWidth="3.5" /><circle cx="18" cy="18" r="15.9" fill="none" stroke="currentColor" strokeWidth="3.5" strokeDasharray={`${q.rate} 100`} strokeLinecap="round" /></svg>
              <span className="absolute inset-0 flex items-center justify-center font-display text-lg font-extrabold text-a-ink">{q.rate}%</span>
            </div>
            <dl className="grid flex-1 grid-cols-2 gap-x-3 gap-y-1 text-sm">
              <dt className="text-a-muted">{t('Sent')}</dt><dd className="text-end font-bold tabular-nums">{q.sent}</dd>
              <dt className="text-a-muted">{t('Accepted')}</dt><dd className="text-end font-bold tabular-nums text-emerald-600">{q.accepted}</dd>
              <dt className="text-a-muted">{t('Declined')}</dt><dd className="text-end font-bold tabular-nums text-rose-600">{q.declined}</dd>
              <dt className="text-a-muted">{t('Waiting for reply')}</dt><dd className="text-end font-bold tabular-nums">{q.waiting}</dd>
              <dt className="text-a-muted">{t('Expired')}</dt><dd className="text-end font-bold tabular-nums">{q.expired}</dd>
            </dl>
          </div>
          <p className="mt-3 text-xs text-a-muted">{t('Of the ones answered: {p}% accepted.', { p: q.decidedRate })}</p>
          <p className="mt-1 text-xs text-a-muted">{t('Accepted value')}: <span dir="ltr">{perCurText(q.wonValue, cfg, main)}</span> / <span dir="ltr">{perCurText(q.value, cfg, main)}</span></p>
        </Card>

        <Card className="lg:col-span-2" title={t('Bookings by session type')} hint={t('Sessions that start in this period. Revenue counts payments you verified, in taka.')}
          action={<CsvButton label={t('Bookings by session type')} onClick={() => downloadCsv(csvName('bookings-by-type'), ['Session type', 'Bookings', 'Confirmed', 'Cancelled', 'Paid', 'Revenue BDT', 'Promo discount BDT'], r.bookingsByType.map(b => [typeLabel(b.title), b.total, b.confirmed, b.cancelled, b.paid, csvAmount(b.revenue), csvAmount(b.promoOff)]))} />}>
          {!r.bookingsByType.length ? <p className="text-sm text-a-muted">{t('No bookings in this period.')}</p> : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[560px] text-sm">
                <caption className="sr-only">{t('Bookings by session type')}</caption>
                <thead><tr><th scope="col" className={th}>{t('Session type')}</th><th scope="col" className={`${th} text-end`}>{t('Bookings')}</th><th scope="col" className={`${th} text-end`}>{t('Confirmed')}</th><th scope="col" className={`${th} text-end`}>{t('Cancelled')}</th><th scope="col" className={`${th} text-end`}>{t('Paid')}</th><th scope="col" className={`${th} text-end`}>{t('Revenue')}</th></tr></thead>
                <tbody className="divide-y divide-a-line">
                  {r.bookingsByType.map(b => (
                    <tr key={b.typeId}>
                      <td className={`${td} font-semibold text-a-ink`}>{typeLabel(b.title)}{b.promoOff > 0 && <span className="ms-2"><Pill tone="fuchsia">{t('promo')} −{fmtMoney(b.promoOff, 'BDT', cfg)}</Pill></span>}</td>
                      <td className={`${td} text-end tabular-nums`}>{b.total}</td>
                      <td className={`${td} text-end tabular-nums text-emerald-600`}>{b.confirmed}</td>
                      <td className={`${td} text-end tabular-nums text-a-muted`}>{b.cancelled}</td>
                      <td className={`${td} text-end tabular-nums`}>{b.paid}</td>
                      <td className={`${td} text-end font-semibold tabular-nums`} dir="ltr">{fmtMoney(b.revenue, 'BDT', cfg)}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot><tr className="border-t-2 border-a-line font-bold"><th scope="row" className={`${td} text-start`}>{t('Total')}</th><td className={`${td} text-end`}>{r.bookingsByType.reduce((s, b) => s + b.total, 0)}</td><td className={`${td} text-end`}>{r.bookingsByType.reduce((s, b) => s + b.confirmed, 0)}</td><td className={`${td} text-end`}>{r.bookingsByType.reduce((s, b) => s + b.cancelled, 0)}</td><td className={`${td} text-end`}>{r.bookingsByType.reduce((s, b) => s + b.paid, 0)}</td><td className={`${td} text-end`} dir="ltr">{fmtMoney(r.bookingsByType.reduce((s, b) => s + b.revenue, 0), 'BDT', cfg)}</td></tr></tfoot>
              </table>
            </div>
          )}
        </Card>

        <TeamCostsCard costs={r.teamCosts} received={r.received} code={c} codes={codes} cfg={cfg} main={main} from={r.from} to={r.to} />
      </div>
    </>
  );
};
