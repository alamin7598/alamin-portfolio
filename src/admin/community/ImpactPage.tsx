import React, { useCallback, useEffect, useState } from 'react';
import { ExternalLink, FileBarChart, Loader2, Plus, Printer, Receipt, Save, Trash2, Users } from 'lucide-react';
import { adminApi } from '../api';
import { BiField, Card, Empty, Field, PageHead, Pill, Stat, Toggle, btnGhost, btnPrimary, input } from '../ui';
import { useT } from '../i18n';
import { MoneyInput } from '../billing/shared';
import { currencyOf } from '../../../shared/billing';
import { FUNDS, campaignPath, emptyTri, type Campaign, type Fund, type FundAmounts, type Spending, type Tri } from '../../../shared/community';
import { FundTag, Spinner, campaignStatusLabel, campaignTone, fmtDay, fundLabel, money, todayYmd, tx, useOverview, type PageProps } from './shared';
import { PhotoInput, PhotoList } from './CampaignsPage';

type Books = { campaign: Campaign; spending: Spending[]; received: FundAmounts; spent: FundAmounts; funds: { fund: Fund; received: number; spent: number; balance: number }[]; zakatLeft: number };

const Detail = ({ id, flash }: { id: string; flash: PageProps['flash'] }) => {
  const t = useT();
  const [b, setB] = useState<Books | null>(null);
  const [report, setReport] = useState<Campaign['report'] | null>(null);
  const [entry, setEntry] = useState<{ date: string; fund: Fund; amount: number; what: string; receipt: string }>({ date: todayYmd(), fund: 'general', amount: 0, what: '', receipt: '' });
  const [busy, setBusy] = useState('');
  const [dirty, setDirty] = useState(false);
  const take = (r: Books) => { setB(r); setReport(r.campaign.report); setDirty(false); };
  const load = useCallback(() => adminApi<Books>('com_books', undefined, `&id=${id}`).then(take).catch(e => flash('err', e.message)), [id, flash]);
  useEffect(() => { setB(null); void load(); }, [load]);
  if (!b || !report) return <Spinner />;
  const c = b.campaign;
  const cur = currencyOf(c.currency);
  const funds = FUNDS.filter(f => c.funds.includes(f) || (b.received[f] || 0) > 0);
  const fund = funds.includes(entry.fund) ? entry.fund : funds[0];
  const call = async (key: string, action: string, body: unknown, ok: string) => {
    setBusy(key);
    try { take(await adminApi<Books>(action, body)); flash('ok', ok); return true; } catch (e: any) { flash('err', e.message); return false; } finally { setBusy(''); }
  };
  const setR = (patch: Partial<Campaign['report']>) => { setReport(r => (r ? { ...r, ...patch } : r)); setDirty(true); };
  const zakatOver = fund === 'zakat' && entry.amount > b.zakatLeft;
  const live = c.status === 'running' || c.status === 'completed';
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-2">
        <Pill tone={campaignTone(c.status)}>{campaignStatusLabel(t, c.status)}</Pill>
        {report.published ? <Pill tone="green">{t('Report published')}</Pill> : <Pill tone="slate">{t('Report not published')}</Pill>}
        {live && <a className={btnGhost} href={`${campaignPath(c.slug)}#impact`} target="_blank" rel="noreferrer"><ExternalLink size={14} />{t('View on the campaign page')}</a>}
        {live && report.published && <a className={btnGhost} href={`/campaigns/${c.slug}/report`} target="_blank" rel="noreferrer"><Printer size={14} />{t('Printable report')}</a>}
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        {FUNDS.filter(f => funds.includes(f)).map(f => {
          const row = b.funds.find(x => x.fund === f) || { received: 0, spent: 0, balance: 0 };
          return (
            <div key={f} className={`rounded-2xl border bg-a-surface p-4 ${f === 'zakat' ? 'border-emerald-500/40' : 'border-a-line'}`}>
              <div className="mb-2 flex items-center justify-between"><FundTag fund={f} />{f === 'zakat' && <span className="text-[0.7rem] font-bold uppercase tracking-wide text-emerald-600">{t('Kept apart')}</span>}</div>
              <dl className="grid grid-cols-3 gap-2 text-sm">
                <div><dt className="text-xs text-a-faint">{t('Received')}</dt><dd className="font-bold tabular-nums text-a-ink">{money(row.received, c.currency)}</dd></div>
                <div><dt className="text-xs text-a-faint">{t('Spent')}</dt><dd className="font-bold tabular-nums text-a-ink">{money(row.spent, c.currency)}</dd></div>
                <div><dt className="text-xs text-a-faint">{t('Balance')}</dt><dd className={`font-bold tabular-nums ${row.balance < 0 ? 'text-rose-600' : 'text-a-ink'}`}>{money(row.balance, c.currency)}</dd></div>
              </dl>
            </div>
          );
        })}
      </div>

      <Card title={t('Spending')} hint={t('Every entry names its fund. Zakat can only be spent up to the zakat this campaign received ({amount} left).', { amount: money(b.zakatLeft, c.currency) })}>
        {b.spending.length ? (
          <ul className="mb-4 divide-y divide-a-line">
            {b.spending.map(s => (
              <li key={s.id} className="flex items-center gap-3 py-2">
                <div className="min-w-0 flex-1"><div className="flex flex-wrap items-center gap-2"><b className="text-sm text-a-ink">{s.what}</b><FundTag fund={s.fund} /></div><p className="text-xs text-a-faint">{fmtDay(s.date)}</p></div>
                {s.receipt && <a className="grid h-9 w-9 place-items-center rounded-lg text-sky-600 hover:bg-a-hover" href={s.receipt} target="_blank" rel="noreferrer" aria-label={t('Receipt photo')} title={t('Receipt photo')}><Receipt size={15} /></a>}
                <b className="tabular-nums text-a-ink">{money(s.amount, c.currency)}</b>
                <button className="grid h-9 w-9 place-items-center rounded-lg text-rose-500 hover:bg-rose-500/10" aria-label={t('Delete')} disabled={!!busy} onClick={() => { if (confirm(t('Delete this entry?'))) void call(s.id, 'com_spending_delete', { campaignId: c.id, entryId: s.id }, t('Deleted.')); }}><Trash2 size={14} /></button>
              </li>
            ))}
          </ul>
        ) : <p className="mb-4 text-sm text-a-faint">{t('No spending yet.')}</p>}
        <div className="grid gap-3 rounded-xl bg-a-soft p-3 sm:grid-cols-2 lg:grid-cols-4">
          <Field label={t('Date')}><input type="date" className={input} value={entry.date} onChange={e => setEntry({ ...entry, date: e.target.value })} /></Field>
          <Field label={t('Fund')}><select className={input} value={fund} onChange={e => setEntry({ ...entry, fund: e.target.value as Fund })}>{funds.map(f => <option key={f} value={f}>{fundLabel(t, f)}</option>)}</select></Field>
          <Field label={t('Amount ({currency})', { currency: c.currency })}><MoneyInput value={entry.amount || undefined} currency={cur} onChange={amount => setEntry({ ...entry, amount: amount || 0 })} /></Field>
          <Field label={t('What it was for')}><input className={input} value={entry.what} onChange={e => setEntry({ ...entry, what: e.target.value })} placeholder={t('e.g. 200 iftar boxes')} /></Field>
          <div className="sm:col-span-2 lg:col-span-4"><PhotoInput label={t('Receipt photo (optional)')} value={entry.receipt} onChange={receipt => setEntry({ ...entry, receipt })} flash={flash} /></div>
          <div className="sm:col-span-2 lg:col-span-4">
            {zakatOver && <p className="mb-2 text-sm font-semibold text-rose-600">{t('This is more zakat than the campaign has received.')}</p>}
            <button className={btnPrimary} disabled={!!busy || !fund || entry.amount <= 0 || entry.what.trim().length < 2 || zakatOver}
              onClick={async () => { if (await call('add', 'com_spending_add', { campaignId: c.id, entry: { ...entry, fund } }, t('Added.'))) setEntry({ ...entry, amount: 0, what: '', receipt: '' }); }}>
              {busy === 'add' ? <Loader2 size={14} className="animate-spin" /> : <Plus size={14} />}{t('Add spending')}</button>
          </div>
        </div>
      </Card>

      <Card title={t('The report')} hint={t('Published: the campaign page shows the money per fund, people helped, the photos and this text, with a printable copy.')}>
        <div className="space-y-4">
          <Field label={t('People helped')} className="sm:max-w-xs"><input type="number" min={0} className={input} value={report.people || ''} onChange={e => setR({ people: Math.max(0, Number(e.target.value) || 0) })} /></Field>
          <BiField label={t('Short report (Markdown)')} rows={5} value={report.text} onChange={v => setR({ text: { ...emptyTri(), ...v, ar: v.ar || '' } as Tri })} />
          <PhotoList label={t('Distribution photos')} value={report.photos} onChange={photos => setR({ photos })} flash={flash} max={40} />
          <Toggle checked={report.published} onChange={published => setR({ published })}>{t('Publish the report on the campaign page')}</Toggle>
          <div><button className={btnPrimary} disabled={!!busy || !dirty} onClick={() => call('report', 'com_report_save', { id: c.id, report }, t('Saved.'))}>{busy === 'report' ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}{t('Save report')}</button></div>
        </div>
      </Card>
    </div>
  );
};

/** Community → Impact reports: per campaign, spending per fund, people helped, photos, the published report. */
export const ImpactPage = ({ flash }: PageProps) => {
  const t = useT();
  const { data } = useOverview(flash);
  const [id, setId] = useState('');
  if (!data) return <Spinner />;
  const list = data.campaigns.filter(c => c.status !== 'archived' || c.id === id);
  const pick = id || list.find(c => c.status === 'running')?.id || list[0]?.id || '';
  const published = data.campaigns.filter(c => c.reportPublished).length;
  return (
    <>
      <PageHead title={t('Impact Reports')} sub={t('What came in and what went out, fund by fund, for each campaign — then publish the report with photos.')} />
      {!list.length ? <Empty>{t('Make a campaign first (Community → Campaigns).')}</Empty> : (
        <>
          <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Stat icon={<FileBarChart size={17} />} label={t('Reports published')} value={`${published} / ${data.campaigns.length}`} accent="fuchsia" />
            <Stat icon={<Users size={17} />} label={t('Campaigns')} value={data.campaigns.filter(c => c.status === 'running').length} sub={t('running')} accent="purple" />
          </div>
          <Field label={t('Campaign')} className="mb-5 sm:max-w-md">
            <select className={input} value={pick} onChange={e => setId(e.target.value)}>{list.map(c => <option key={c.id} value={c.id}>{tx(c.title, t.lang) || c.slug} · {campaignStatusLabel(t, c.status)}</option>)}</select>
          </Field>
          {pick && <Detail key={pick} id={pick} flash={flash} />}
        </>
      )}
    </>
  );
};
