import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Check, CircleDollarSign, Copy, Download, HandHeart, Loader2, Plus, RefreshCw, StickyNote, Wallet, X } from 'lucide-react';
import { adminApi } from '../api';
import { Card, Empty, Field, PageHead, Pill, Stat, Toggle, btnGhost, btnPrimary, input } from '../ui';
import { useT } from '../i18n';
import { MoneyInput } from '../billing/shared';
import { Chips, ContactButtons, Modal, downloadText } from '../tutoring/shared';
import { currencyOf } from '../../../shared/billing';
import { featureOn } from '../../../shared/features';
import { DONATION_STATUSES, FUNDS, type CampaignSummary, type Donation, type DonationStatus, type Fund } from '../../../shared/community';
import { FundTag, Spinner, donationStatusLabel, donationTone, fmtDay, fundLabel, money, todayYmd, tx, type PageProps, type Totals } from './shared';

type Data = { donations: Donation[]; campaigns: CampaignSummary[]; totals: Totals; currency: string };
const keyOf = (d: Pick<Donation, 'campaignId'>) => d.campaignId || 'general';

/** Offline cash (or a transfer received directly): entered here, verified at once with its receipt. */
const AddDonation = ({ data, doc, onClose, onDone, flash }: { data: Data; doc: PageProps['doc']; onClose: () => void; onDone: () => void; flash: PageProps['flash'] }) => {
  const t = useT();
  const zakatOn = featureOn(doc.settings, 'community.zakat');
  const campaigns = data.campaigns.filter(c => c.status !== 'archived');
  const [d, setD] = useState({ campaignId: '', fund: 'general' as Fund, amount: 0, date: todayYmd(), name: '', anonymous: false, showName: false, phone: '', email: '', method: t('Cash'), txId: '', note: '', sendReceipt: true, lang: t.lang });
  const [busy, setBusy] = useState(false);
  const c = campaigns.find(x => x.id === d.campaignId);
  const currency = c?.currency || data.currency || 'BDT';
  const funds = FUNDS.filter(f => (!c || c.funds.includes(f)) && (f !== 'zakat' || zakatOn));
  const go = async () => {
    setBusy(true);
    try { await adminApi('com_donation_add', { donation: { ...d, fund: funds.includes(d.fund) ? d.fund : funds[0], currency } }); flash('ok', t('Added and verified. The receipt number is ready.')); onDone(); }
    catch (e: any) { flash('err', e.message); } finally { setBusy(false); }
  };
  return (
    <Modal title={t('Add an offline donation')} onClose={onClose} wide>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label={t('Campaign')}><select className={input} value={d.campaignId} onChange={e => setD({ ...d, campaignId: e.target.value })}><option value="">{t('Where most needed (no campaign)')}</option>{campaigns.map(x => <option key={x.id} value={x.id}>{tx(x.title, t.lang)}</option>)}</select></Field>
        <Field label={t('Fund')}><select className={input} value={funds.includes(d.fund) ? d.fund : funds[0]} onChange={e => setD({ ...d, fund: e.target.value as Fund })}>{funds.map(f => <option key={f} value={f}>{fundLabel(t, f)}</option>)}</select></Field>
        <Field label={t('Amount ({currency})', { currency })}><MoneyInput value={d.amount || undefined} currency={currencyOf(currency)} onChange={amount => setD({ ...d, amount: amount || 0 })} /></Field>
        <Field label={t('Date')}><input type="date" className={input} value={d.date} onChange={e => setD({ ...d, date: e.target.value })} /></Field>
        <Field label={t('Donor name')}><input className={input} value={d.name} onChange={e => setD({ ...d, name: e.target.value })} /></Field>
        <Field label={t('Phone / WhatsApp')}><input className={input} dir="ltr" value={d.phone} onChange={e => setD({ ...d, phone: e.target.value })} /></Field>
        <Field label={t('Email')}><input type="email" className={input} dir="ltr" value={d.email} onChange={e => setD({ ...d, email: e.target.value })} /></Field>
        <Field label={t('Paid with')}><input className={input} value={d.method} onChange={e => setD({ ...d, method: e.target.value })} /></Field>
        <Field label={t('Reference (optional)')}><input className={input} dir="ltr" value={d.txId} onChange={e => setD({ ...d, txId: e.target.value })} /></Field>
        <Field label={t('Receipt language')}><select className={input} value={d.lang} onChange={e => setD({ ...d, lang: e.target.value as typeof d.lang })}><option value="en">English</option><option value="bn">বাংলা</option><option value="ar">العربية</option></select></Field>
        <Field label={t('Notes')} className="sm:col-span-2"><input className={input} value={d.note} onChange={e => setD({ ...d, note: e.target.value })} /></Field>
        <div className="flex flex-col gap-3 sm:col-span-2">
          <Toggle checked={d.anonymous} onChange={anonymous => setD({ ...d, anonymous, showName: anonymous ? false : d.showName })}>{t('Anonymous')}</Toggle>
          {!d.anonymous && <Toggle checked={d.showName} onChange={showName => setD({ ...d, showName })}>{t('The donor agreed to be on the public donor list')}</Toggle>}
          {d.email && <Toggle checked={d.sendReceipt} onChange={sendReceipt => setD({ ...d, sendReceipt })}>{t('Email the receipt')}</Toggle>}
        </div>
      </div>
      <div className="mt-5 flex gap-2"><button className={btnPrimary} disabled={busy || d.amount <= 0 || !funds.length} onClick={go}>{busy ? <Loader2 size={14} className="animate-spin" /> : <Plus size={14} />}{t('Add')}</button><button className={btnGhost} onClick={onClose}>{t('Cancel')}</button></div>
    </Modal>
  );
};

/** Verified money per fund for each campaign (never added across funds). */
const TotalsTable = ({ data }: { data: Data }) => {
  const t = useT();
  const rows = [{ id: 'general', title: t('Where most needed (no campaign)'), currency: '' }, ...data.campaigns.map(c => ({ id: c.id, title: tx(c.title, t.lang) || c.slug, currency: c.currency }))]
    .flatMap(r => Object.entries(data.totals[r.id] || {}).map(([cur, a]) => ({ ...r, cur, a })));
  if (!rows.length) return null;
  return (
    <Card title={t('Totals per campaign and fund')} hint={t('Verified money only. Each fund is counted on its own; zakat is never added to the others.')}>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[34rem] text-sm">
          <thead><tr className="text-left text-xs uppercase tracking-wide text-a-faint"><th className="py-2 pe-3 text-start">{t('Campaign')}</th>{FUNDS.map(f => <th key={f} className="px-2 py-2 text-end"><FundTag fund={f} /></th>)}</tr></thead>
          <tbody className="divide-y divide-a-line">
            {rows.map(r => <tr key={r.id + r.cur}><td className="py-2 pe-3 text-a-ink">{r.title}</td>{FUNDS.map(f => <td key={f} className="px-2 py-2 text-end tabular-nums text-a-ink-2">{r.a[f] ? money(r.a[f]!, r.cur) : '—'}</td>)}</tr>)}
          </tbody>
        </table>
      </div>
    </Card>
  );
};

/** Community → Donations: verify or reject, offline cash, totals per fund, CSV. */
export const DonationsPage = ({ doc, flash }: PageProps) => {
  const t = useT();
  const [data, setData] = useState<Data | null>(null);
  const [campaign, setCampaign] = useState('');
  const [fund, setFund] = useState<'all' | Fund>('all');
  const [status, setStatus] = useState<'all' | DonationStatus>('all');
  const [adding, setAdding] = useState(false);
  const [busy, setBusy] = useState('');
  const [noteOf, setNoteOf] = useState<Donation | null>(null);
  const load = useCallback(() => adminApi<Data>('com_donations').then(setData).catch(e => flash('err', e.message)), [flash]);
  useEffect(() => { void load(); }, [load]);
  const titles = useMemo(() => new Map((data?.campaigns || []).map(c => [c.id, tx(c.title, t.lang) || c.slug])), [data, t.lang]);
  if (!data) return <Spinner />;
  const list = data.donations.filter(d => (!campaign || keyOf(d) === campaign) && (fund === 'all' || d.fund === fund) && (status === 'all' || d.status === status));
  const toVerify = data.donations.filter(d => d.status === 'submitted');
  const byFund = (f: Fund) => {
    const sums: Record<string, number> = {};
    for (const k of Object.values(data.totals)) for (const [cur, a] of Object.entries(k)) if (a[f]) sums[cur] = (sums[cur] || 0) + a[f]!;
    return Object.entries(sums).map(([cur, v]) => money(v, cur)).join(' · ') || '—';
  };
  const act = async (key: string, fn: () => Promise<unknown>, ok: string) => {
    setBusy(key);
    try { await fn(); flash('ok', ok); await load(); } catch (e: any) { flash('err', e.message); } finally { setBusy(''); }
  };
  const verify = (d: Donation) => act(d.id, () => adminApi('com_donation_verify', { key: keyOf(d), id: d.id }), t('Verified. The receipt is ready.'));
  const reject = (d: Donation) => {
    const reason = prompt(d.status === 'verified' ? t('Cancel this verified donation? Write why (the donor sees it).') : t('Reject this donation? Write why (the donor sees it).'), '');
    if (reason === null) return;
    void act(d.id, () => adminApi('com_donation_reject', { key: keyOf(d), id: d.id, reason }), t('Rejected.'));
  };
  const csv = async () => {
    const qs = `${campaign ? `&campaign=${campaign}` : ''}${fund !== 'all' ? `&fund=${fund}` : ''}${status !== 'all' ? `&status=${status}` : ''}`;
    try { const r = await adminApi<{ name: string; csv: string }>('com_donations_csv', undefined, qs); downloadText(r.name, r.csv); } catch (e: any) { flash('err', e.message); }
  };
  const link = (d: Donation) => `${location.origin}/donation?t=${encodeURIComponent(d.token)}${d.lang === 'en' ? '' : `&lang=${d.lang}`}`;
  const zakatOn = featureOn(doc.settings, 'community.zakat');
  return (
    <>
      <PageHead title={t('Donations')} sub={t('Check each payment, then verify it: the donor gets a receipt (zakat receipts say so). Totals count verified money only, fund by fund.')} action={<>
        <button className={btnGhost} disabled={busy === 'recount'} onClick={() => act('recount', () => adminApi('com_totals_recount', {}), t('Totals recounted.'))}><RefreshCw size={14} className={busy === 'recount' ? 'animate-spin' : ''} />{t('Recount')}</button>
        <button className={btnGhost} onClick={csv}><Download size={14} />{t('Export CSV')}</button>
        <button className={btnPrimary} onClick={() => setAdding(true)}><Plus size={14} />{t('Add offline donation')}</button>
      </>} />
      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat icon={<Wallet size={17} />} label={t('To verify')} value={toVerify.length} accent="amber" alert={toVerify.length > 0} onClick={() => setStatus('submitted')} />
        <Stat icon={<HandHeart size={17} />} label={fundLabel(t, 'general')} value={<span className="text-base sm:text-lg">{byFund('general')}</span>} accent="purple" />
        <Stat icon={<CircleDollarSign size={17} />} label={fundLabel(t, 'sadaqah')} value={<span className="text-base sm:text-lg">{byFund('sadaqah')}</span>} accent="sky" />
        {(zakatOn || data.donations.some(d => d.fund === 'zakat')) && <Stat icon={<HandHeart size={17} />} label={t('Zakat fund (separate)')} value={<span className="text-base sm:text-lg">{byFund('zakat')}</span>} accent="green" />}
      </div>
      <div className="mb-6"><TotalsTable data={data} /></div>
      <Card>
        <div className="mb-4 flex flex-col gap-3">
          <select className={`${input} sm:max-w-sm`} value={campaign} onChange={e => setCampaign(e.target.value)} aria-label={t('Campaign')}>
            <option value="">{t('All campaigns')}</option><option value="general">{t('Where most needed (no campaign)')}</option>
            {data.campaigns.map(c => <option key={c.id} value={c.id}>{titles.get(c.id)}</option>)}
          </select>
          <Chips<'all' | Fund> value={fund} onChange={setFund} items={[{ id: 'all', label: t('All funds') }, ...FUNDS.map(f => ({ id: f, label: fundLabel(t, f), n: data.donations.filter(d => d.fund === f).length }))]} />
          <Chips<'all' | DonationStatus> value={status} onChange={setStatus} items={[{ id: 'all', label: t('All'), n: data.donations.length }, ...DONATION_STATUSES.map(s => ({ id: s, label: donationStatusLabel(t, s), n: data.donations.filter(d => d.status === s).length }))]} />
        </div>
        {!list.length ? <Empty>{data.donations.length ? t('Nothing here.') : t('No donations yet. They arrive from the donate forms, or add an offline one.')}</Empty> : (
          <ul className="divide-y divide-a-line">
            {list.map(d => (
              <li key={d.id} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-start">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <b className="truncate text-a-ink">{d.name || t('Anonymous')}</b>
                    {d.anonymous && <Pill tone="slate">{t('Anonymous')}</Pill>}
                    <b className="tabular-nums text-a-ink">{money(d.amount, d.currency)}</b>
                    <FundTag fund={d.fund} />
                    <Pill tone={donationTone(d.status)}>{donationStatusLabel(t, d.status)}</Pill>
                  </div>
                  <p className="mt-0.5 text-xs text-a-muted">
                    {fmtDay(d.date)} · {d.campaignId ? titles.get(d.campaignId) || '—' : t('Where most needed')}
                    {d.method && <> · {d.method}{d.txId && <> · <span dir="ltr" className="font-mono">{d.txId}</span></>}</>}{d.sender && <> · {t('from')} <span dir="ltr">{d.sender}</span></>}
                    {d.receipt && <> · <span dir="ltr" className="font-semibold text-a-ink-2">{d.receipt}</span></>}
                    {d.showName && <> · {t('On the donor list')}</>}
                  </p>
                  {d.message && <p className="mt-1 text-sm text-a-ink-2">“{d.message}”</p>}
                  {d.note && <p className="mt-1 text-xs text-a-faint"><StickyNote size={11} className="me-1 inline" />{d.note}</p>}
                  {d.status === 'rejected' && d.reason && <p className="mt-1 text-xs text-rose-600">{d.reason}</p>}
                </div>
                <div className="flex flex-wrap items-center gap-1">
                  <ContactButtons phone={d.phone} email={d.email} text={d.name ? t('Assalamu alaikum {name}. Thank you for your donation.', { name: d.name }) : ''} />
                  {(d.status === 'submitted' || d.status === 'pending' || d.status === 'rejected') && <button className={btnPrimary} disabled={busy === d.id} onClick={() => verify(d)}>{busy === d.id ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />}{t('Verify')}</button>}
                  {d.status !== 'rejected' && <button className={btnGhost} disabled={busy === d.id} onClick={() => reject(d)}><X size={14} />{d.status === 'verified' ? t('Cancel') : t('Reject')}</button>}
                  <button className="grid h-9 w-9 place-items-center rounded-lg text-a-muted hover:bg-a-hover" title={t('Copy the donor’s link')} aria-label={t('Copy the donor’s link')} onClick={() => { void navigator.clipboard?.writeText(link(d)); flash('ok', t('Link copied.')); }}><Copy size={15} /></button>
                  <button className="grid h-9 w-9 place-items-center rounded-lg text-a-muted hover:bg-a-hover" title={t('Notes')} aria-label={t('Notes')} onClick={() => setNoteOf(d)}><StickyNote size={15} /></button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>
      {adding && <AddDonation data={data} doc={doc} flash={flash} onClose={() => setAdding(false)} onDone={() => { setAdding(false); void load(); }} />}
      {noteOf && <NoteModal d={noteOf} flash={flash} onClose={() => setNoteOf(null)} onDone={() => { setNoteOf(null); void load(); }} />}
    </>
  );
};

const NoteModal = ({ d, onClose, onDone, flash }: { d: Donation; onClose: () => void; onDone: () => void; flash: PageProps['flash'] }) => {
  const t = useT();
  const [note, setNote] = useState(d.note);
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    try { await adminApi('com_donation_note', { key: keyOf(d), id: d.id, note }); flash('ok', t('Saved.')); onDone(); } catch (e: any) { flash('err', e.message); } finally { setBusy(false); }
  };
  return (
    <Modal title={t('Notes')} onClose={onClose}>
      <Field label={t('Only you see this note.')}><textarea rows={4} className={input} value={note} onChange={e => setNote(e.target.value)} maxLength={1000} /></Field>
      <div className="mt-4 flex gap-2"><button className={btnPrimary} disabled={busy} onClick={save}>{busy ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />}{t('Save')}</button><button className={btnGhost} onClick={onClose}>{t('Cancel')}</button></div>
    </Modal>
  );
};
