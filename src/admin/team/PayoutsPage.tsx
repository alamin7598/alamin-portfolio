import React, { useCallback, useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, Clock, FileText, HandCoins, Loader2, Percent, Printer, Receipt, Trash2, Wallet } from 'lucide-react';
import { adminApi } from '../api';
import { useT } from '../i18n';
import { Card, Empty, Field, PageHead, Pill, Stat, btnGhost, btnPrimary, input } from '../ui';
import { MoneyInput } from '../billing/shared';
import { useBillingConfig } from '../money/shared';
import { usePrint } from '../../billing/print';
import { FitA4 } from '../../billing/PublicDoc';
import { currencyOf } from '../../../shared/billing';
import { currenciesOf, type PerCurrency } from '../../../shared/money';
import { waChatLink, type Commission, type HoursEntry, type Member, type MonthPay, type Payout, type TeamLang, type TeamSettings } from '../../../shared/team';
import { Avatar, Drawer, WaButton, fmtDay, fmtMoney, fmtMonth, localToday, payTypeLabel, perCur, roleLabel, shiftMonth, type Flash } from './shared';
import { PayoutSlip, hoursText, type SlipData } from './PayoutSlip';

type Row = { member: Pick<Member, 'id' | 'name' | 'photo' | 'phone' | 'role' | 'status' | 'lang' | 'startDate' | 'pay'>; payoutDay: number; pay: MonthPay };
type Data = {
  month: string; today: string; settings: TeamSettings; currencies: string[]; defaultCurrency: string; rows: Row[];
  totals: { total: PerCurrency; paid: PerCurrency; due: PerCurrency }; hours: HoursEntry[]; commissions: Commission[]; payouts: Payout[];
};
type Dialog =
  | { kind: 'payout'; memberId: string; amount: number; currency: string }
  | { kind: 'hours'; memberId: string }
  | { kind: 'commission'; memberId: string; pct: number; currency: string };

const METHODS = ['Cash', 'bKash', 'Nagad', 'Rocket', 'Bank transfer', 'Card'];

const PayoutForm = ({ d, data, onClose, onSaved, flash }: { d: Extract<Dialog, { kind: 'payout' }>; data: Data; onClose: () => void; onSaved: (p: Payout) => void; flash: Flash }) => {
  const t = useT();
  const [cfg] = useBillingConfig();
  const [f, setF] = useState({ memberId: d.memberId, date: localToday(), period: data.month, amount: d.amount, currency: d.currency, method: 'Cash', reference: '', note: '' });
  const [busy, setBusy] = useState(false);
  const set = (p: Partial<typeof f>) => setF(x => ({ ...x, ...p }));
  const save = async () => {
    setBusy(true);
    try { const r = await adminApi<{ payout: Payout }>('team_payout_save', { payout: f }); flash('ok', t('Payout {n} recorded.', { n: r.payout.number })); onSaved(r.payout); }
    catch (e: any) { flash('err', e.message); } finally { setBusy(false); }
  };
  return (
    <Drawer title={t('Record payout')} onClose={onClose} footer={<><button className={btnPrimary} disabled={busy} onClick={save}>{busy && <Loader2 size={14} className="animate-spin" />}{t('Save and make slip')}</button><button className={btnGhost} onClick={onClose}>{t('Cancel')}</button></>}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t('Team member')} className="sm:col-span-2"><select className={input} value={f.memberId} onChange={e => set({ memberId: e.target.value })}>{data.rows.map(r => <option key={r.member.id} value={r.member.id}>{r.member.name}</option>)}</select></Field>
        <Field label={t('Amount paid')}><MoneyInput value={f.amount || undefined} currency={currencyOf(f.currency, cfg?.currencies)} onChange={v => set({ amount: v || 0 })} /></Field>
        <Field label={t('Currency')}><select className={input} value={f.currency} onChange={e => set({ currency: e.target.value })}>{data.currencies.map(c => <option key={c} value={c}>{c}</option>)}</select></Field>
        <Field label={t('Date paid')}><input type="date" dir="ltr" className={input} value={f.date} onChange={e => set({ date: e.target.value })} /></Field>
        <Field label={t('For the month')}><input type="month" dir="ltr" className={input} value={f.period} onChange={e => set({ period: e.target.value })} /></Field>
        <Field label={t('Method')}><input className={input} list="team-pay-methods" value={f.method} onChange={e => set({ method: e.target.value })} /><datalist id="team-pay-methods">{METHODS.map(m => <option key={m} value={m} />)}</datalist></Field>
        <Field label={t('Reference / transaction ID')}><input className={input} dir="ltr" value={f.reference} onChange={e => set({ reference: e.target.value })} /></Field>
        <Field label={t('Note')} className="sm:col-span-2"><input className={input} value={f.note} onChange={e => set({ note: e.target.value })} /></Field>
      </div>
      <p className="text-sm text-a-muted">{t('Payouts count as team costs in Reports.')}</p>
    </Drawer>
  );
};

const HoursForm = ({ d, data, onClose, onSaved, flash }: { d: Extract<Dialog, { kind: 'hours' }>; data: Data; onClose: () => void; onSaved: () => void; flash: Flash }) => {
  const t = useT();
  const inMonth = localToday().startsWith(data.month) ? localToday() : `${data.month}-01`;
  const [f, setF] = useState({ memberId: d.memberId, date: inMonth, hours: '', note: '' });
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    try { await adminApi('team_hours_log', { entry: { ...f, hours: Number(f.hours) } }); flash('ok', t('Saved.')); onSaved(); } catch (e: any) { flash('err', e.message); } finally { setBusy(false); }
  };
  return (
    <Drawer title={t('Log hours')} onClose={onClose} footer={<><button className={btnPrimary} disabled={busy} onClick={save}>{busy && <Loader2 size={14} className="animate-spin" />}{t('Save')}</button><button className={btnGhost} onClick={onClose}>{t('Cancel')}</button></>}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t('Team member')} className="sm:col-span-2"><select className={input} value={f.memberId} onChange={e => setF({ ...f, memberId: e.target.value })}>{data.rows.filter(r => r.member.pay.types.includes('hourly')).map(r => <option key={r.member.id} value={r.member.id}>{r.member.name}</option>)}</select></Field>
        <Field label={t('Date')}><input type="date" dir="ltr" className={input} value={f.date} onChange={e => setF({ ...f, date: e.target.value })} /></Field>
        <Field label={t('Hours')} hint={t('e.g. 1.5 for an hour and a half')}><input type="number" min={0.25} max={24} step={0.25} className={input} value={f.hours} onChange={e => setF({ ...f, hours: e.target.value })} /></Field>
        <Field label={t('What was done')} className="sm:col-span-2"><input className={input} value={f.note} onChange={e => setF({ ...f, note: e.target.value })} /></Field>
      </div>
    </Drawer>
  );
};

const CommissionForm = ({ d, data, onClose, onSaved, flash }: { d: Extract<Dialog, { kind: 'commission' }>; data: Data; onClose: () => void; onSaved: () => void; flash: Flash }) => {
  const t = useT();
  const [cfg] = useBillingConfig();
  const [f, setF] = useState({ memberId: d.memberId, month: data.month, invoice: '', pct: d.pct ? String(d.pct) : '', base: 0, currency: d.currency, note: '' });
  const [busy, setBusy] = useState(false);
  const set = (p: Partial<typeof f>) => setF(x => ({ ...x, ...p }));
  const save = async () => {
    setBusy(true);
    try { await adminApi('team_commission_save', { commission: { ...f, pct: Number(f.pct) } }); flash('ok', t('Saved.')); onSaved(); } catch (e: any) { flash('err', e.message); } finally { setBusy(false); }
  };
  return (
    <Drawer title={t('Add commission')} onClose={onClose} footer={<><button className={btnPrimary} disabled={busy} onClick={save}>{busy && <Loader2 size={14} className="animate-spin" />}{t('Save')}</button><button className={btnGhost} onClick={onClose}>{t('Cancel')}</button></>}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t('Team member')} className="sm:col-span-2"><select className={input} value={f.memberId} onChange={e => set({ memberId: e.target.value })}>{data.rows.filter(r => r.member.pay.types.includes('commission')).map(r => <option key={r.member.id} value={r.member.id}>{r.member.name}</option>)}</select></Field>
        <Field label={t('Client invoice number')} hint={t('e.g. INV-2026-0012. The commission follows what the client has paid on it.')}><input className={input} dir="ltr" value={f.invoice} onChange={e => set({ invoice: e.target.value.trim() })} /></Field>
        <Field label={t('Commission %')}><input type="number" min={0.01} max={100} step="0.01" className={input} value={f.pct} onChange={e => set({ pct: e.target.value })} /></Field>
        <Field label={t('For the month')}><input type="month" dir="ltr" className={input} value={f.month} onChange={e => set({ month: e.target.value })} /></Field>
        <Field label={t('Note')}><input className={input} value={f.note} onChange={e => set({ note: e.target.value })} /></Field>
      </div>
      <fieldset className="rounded-xl border border-dashed border-a-line p-4">
        <legend className="px-1 text-sm font-semibold text-a-ink-2">{t('No invoice in billing? Enter the amount it is worked out from')}</legend>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t('Amount')}><MoneyInput value={f.base || undefined} currency={currencyOf(f.currency, cfg?.currencies)} onChange={v => set({ base: v || 0 })} /></Field>
          <Field label={t('Currency')}><select className={input} value={f.currency} onChange={e => set({ currency: e.target.value })}>{data.currencies.map(c => <option key={c} value={c}>{c}</option>)}</select></Field>
        </div>
      </fieldset>
    </Drawer>
  );
};

/** Preview of one slip with Print / Save as PDF, in the member's language (changeable). */
const SlipPreview = ({ id, onClose, flash }: { id: string; onClose: () => void; flash: Flash }) => {
  const t = useT();
  const [cfg] = useBillingConfig();
  const [d, setD] = useState<SlipData | null>(null);
  const [lang, setLang] = useState<TeamLang>('en');
  const { print, portal } = usePrint();
  useEffect(() => {
    adminApi<SlipData & { member: { lang?: TeamLang } }>('team_payout_slip', undefined, `&id=${encodeURIComponent(id)}`).then(r => { setD(r); setLang(r.member.lang || 'en'); }).catch(e => { flash('err', e.message); onClose(); });
  }, [id]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <Drawer title={d ? t('Payout slip {n}', { n: d.payout.number }) : t('Payout slip')} onClose={onClose}
      footer={<>
        <button className={btnPrimary} disabled={!d} onClick={() => d && print(<PayoutSlip d={d} lang={lang} cfg={cfg} />)}><Printer size={14} />{t('Print / save as PDF')}</button>
        <select aria-label={t('Slip language')} className={`${input} !min-h-10 !w-auto !py-1.5`} value={lang} onChange={e => setLang(e.target.value as TeamLang)}><option value="en">English</option><option value="bn">বাংলা</option><option value="ar">العربية</option></select>
        <button className={`${btnGhost} ms-auto`} onClick={onClose}>{t('Close')}</button>
      </>}>
      {!d ? <div className="flex justify-center py-20"><Loader2 className="animate-spin text-fuchsia-400" /></div> : <div className="rounded-xl bg-[#e9e4f5] p-2"><FitA4><PayoutSlip d={d} lang={lang} cfg={cfg} /></FitA4></div>}
      {portal}
    </Drawer>
  );
};

/**
 * Dashboard → Pay & payouts: each member's agreement (monthly salary, per task, per hour, commission on a client
 * invoice), what they are owed for the month (salary + done tasks + hours × rate + commissions), payouts with a
 * printable slip, and what is still due. Payouts count as team costs in Reports.
 */
export const PayoutsPage = ({ flash }: { flash: Flash }) => {
  const t = useT();
  const [cfg] = useBillingConfig();
  const [month, setMonth] = useState(() => localToday().slice(0, 7));
  const [data, setData] = useState<Data | null>(null);
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [slip, setSlip] = useState<string | null>(null);
  const load = useCallback(() => adminApi<Data>('team_pay', undefined, `&month=${month}`).then(setData).catch(e => flash('err', e.message)), [month, flash]);
  useEffect(() => { load(); }, [load]);

  if (!data) return <div className="flex justify-center py-24"><Loader2 className="animate-spin text-fuchsia-400" /></div>;
  const main = data.defaultCurrency;
  const name = (id: string) => data.rows.find(r => r.member.id === id)?.member.name || '—';
  const del = async (action: string, id: string, msg: string) => {
    if (!confirm(msg)) return;
    try { await adminApi(action, { id }); flash('ok', t('Deleted.')); load(); } catch (e: any) { flash('err', e.message); }
  };
  const monthPayouts = data.payouts.filter(p => p.period === data.month);
  const anyHourly = data.rows.some(r => r.member.pay.types.includes('hourly'));
  const anyCommission = data.rows.some(r => r.member.pay.types.includes('commission'));

  return (
    <>
      <PageHead title={t('Pay & payouts')} sub={t('What each team member is owed for the month, what you paid, and a slip for every payout.')}
        action={data.rows.length ? <button className={btnPrimary} onClick={() => setDialog({ kind: 'payout', memberId: data.rows[0].member.id, amount: 0, currency: data.rows[0].member.pay.currency })}><HandCoins size={15} />{t('Record payout')}</button> : undefined} />

      <div className="mb-5 flex flex-wrap items-center gap-2">
        <button className={`${btnGhost} !w-10 !px-0`} aria-label={t('Previous month')} onClick={() => setMonth(shiftMonth(month, -1))}><ChevronLeft size={16} className="rtl:rotate-180" /></button>
        <input type="month" dir="ltr" aria-label={t('Month')} className={`${input} !min-h-10 !w-auto !py-1.5`} value={month} onChange={e => e.target.value && setMonth(e.target.value)} />
        <button className={`${btnGhost} !w-10 !px-0`} aria-label={t('Next month')} onClick={() => setMonth(shiftMonth(month, 1))}><ChevronRight size={16} className="rtl:rotate-180" /></button>
        <span className="ms-2 font-display text-lg font-bold text-a-ink">{fmtMonth(data.month)}</span>
      </div>

      <div className="mb-5 grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Stat icon={<FileText size={17} />} label={t('Owed for the month')} value={<span className="text-[0.8em]" dir="ltr">{perCur(data.totals.total, cfg, main, '0')}</span>} sub={t('salary, tasks, hours and commissions')} />
        <Stat icon={<Wallet size={17} />} accent="green" label={t('Paid')} value={<span className="text-[0.8em]" dir="ltr">{perCur(data.totals.paid, cfg, main, '0')}</span>} sub={monthPayouts.length === 1 ? t('One payout for this month') : t('{n} payouts for this month', { n: monthPayouts.length })} />
        <Stat icon={<HandCoins size={17} />} accent="amber" alert={Object.values(data.totals.due).some(v => v > 0)} label={t('Still due')} value={<span className="text-[0.8em]" dir="ltr">{perCur(Object.fromEntries(Object.entries(data.totals.due).filter(([, v]) => v > 0)), cfg, main, '0')}</span>} />
      </div>

      {!data.rows.length ? <Empty>{t('Add team members and their pay agreement on the Team page first.')}</Empty> : (
        <div className="mb-5 grid gap-4 xl:grid-cols-2">
          {data.rows.map(({ member: m, pay, payoutDay }) => {
            const codes = currenciesOf({ ...pay.total, ...pay.paid }, m.pay.currency);
            const dueCodes = codes.filter(c => (pay.due[c] || 0) > 0);
            const lines: { label: string; value: string }[] = [];
            if (Object.keys(pay.salary).length) lines.push({ label: t('Monthly salary'), value: perCur(pay.salary, cfg, main) });
            if (pay.tasks.count) lines.push({ label: pay.tasks.count === 1 ? t('One task done') : t('{n} tasks done', { n: pay.tasks.count }), value: perCur(pay.tasks.amounts, cfg, main) });
            if (pay.hours.minutes) lines.push({ label: t('{h} hours × {rate}', { h: hoursText(pay.hours.minutes), rate: fmtMoney(m.pay.hourlyRate, m.pay.currency, cfg) }), value: perCur(pay.hours.amounts, cfg, main) });
            for (const c of pay.commissions) lines.push({ label: `${t('Commission')} ${c.pct}% × ${fmtMoney(c.base, c.currency, cfg)}${c.invoiceRef ? ` · ${c.invoiceRef}` : ''}${c.fromInvoice ? '' : ` (${t('typed')})`}`, value: fmtMoney(c.amount, c.currency, cfg) });
            return (
              <Card key={m.id}>
                <div className="mb-4 flex items-start gap-3">
                  <Avatar name={m.name} photo={m.photo} size={44} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-bold text-a-ink">{m.name}</p>
                    <p className="text-xs text-a-muted">{m.role ? `${roleLabel(data.settings.roles, m.role, t)} · ` : ''}{m.pay.types.length ? m.pay.types.map(p => payTypeLabel(t, p)).join(' + ') : t('No pay agreement yet')}</p>
                    <p className="text-xs text-a-muted">{t('Pay day: {d} of each month', { d: payoutDay })}{m.pay.contractEnd ? ` · ${t('Contract ends {date}', { date: fmtDay(m.pay.contractEnd) })}` : ''}</p>
                  </div>
                  {dueCodes.length ? <Pill tone="amber">{t('Due')}</Pill> : codes.length ? <Pill tone="green">{t('Paid')}</Pill> : null}
                </div>
                {lines.length ? (
                  <dl className="space-y-1.5 text-sm">
                    {lines.map((l, i) => <div key={i} className="flex justify-between gap-3"><dt className="text-a-muted">{l.label}</dt><dd className="whitespace-nowrap font-semibold tabular-nums text-a-ink-2" dir="ltr">{l.value}</dd></div>)}
                    <div className="flex justify-between gap-3 border-t border-a-line pt-1.5"><dt className="font-bold text-a-ink">{t('Total for the month')}</dt><dd className="font-bold tabular-nums" dir="ltr">{perCur(pay.total, cfg, main)}</dd></div>
                    <div className="flex justify-between gap-3"><dt className="text-emerald-600">{t('Paid')}</dt><dd className="tabular-nums text-emerald-600" dir="ltr">{perCur(pay.paid, cfg, main, '0')}</dd></div>
                    <div className="flex justify-between gap-3"><dt className={dueCodes.length ? 'font-bold text-rose-600' : 'text-a-muted'}>{t('Still due')}</dt><dd className={`tabular-nums ${dueCodes.length ? 'font-bold text-rose-600' : 'text-a-muted'}`} dir="ltr">{perCur(pay.due, cfg, main, '0')}</dd></div>
                  </dl>
                ) : <p className="text-sm text-a-muted">{t('Nothing owed for this month yet.')}</p>}
                <div className="mt-4 flex flex-wrap gap-2">
                  {(dueCodes.length ? dueCodes : [m.pay.currency]).map(c => (
                    <button key={c} className={`${btnGhost} !h-9`} onClick={() => setDialog({ kind: 'payout', memberId: m.id, amount: Math.max(0, pay.due[c] || 0), currency: c })}><HandCoins size={14} />{dueCodes.length > 1 ? t('Pay {code}', { code: c }) : t('Record payout')}</button>
                  ))}
                  {m.pay.types.includes('hourly') && <button className={`${btnGhost} !h-9`} onClick={() => setDialog({ kind: 'hours', memberId: m.id })}><Clock size={14} />{t('Log hours')}</button>}
                  {m.pay.types.includes('commission') && <button className={`${btnGhost} !h-9`} onClick={() => setDialog({ kind: 'commission', memberId: m.id, pct: m.pay.commissionPct, currency: m.pay.currency })}><Percent size={14} />{t('Add commission')}</button>}
                  <WaButton href={waChatLink(m.phone, '')} label={`WhatsApp ${m.name}`} compact />
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {(anyHourly || data.hours.length > 0 || anyCommission || data.commissions.length > 0) && (
        <div className="mb-5 grid gap-5 lg:grid-cols-2">
          {(anyHourly || data.hours.length > 0) && (
            <Card title={<span className="flex items-center gap-2"><Clock size={17} className="text-fuchsia-500" />{t('Hours this month')}</span>}>
              {!data.hours.length ? <p className="text-sm text-a-muted">{t('No hours logged this month.')}</p> : (
                <ul className="divide-y divide-a-line text-sm">
                  {data.hours.sort((a, b) => b.date.localeCompare(a.date)).map(h => (
                    <li key={h.id} className="flex items-center gap-3 py-2">
                      <span className="w-24 shrink-0 text-a-muted">{fmtDay(h.date)}</span>
                      <span className="min-w-0 flex-1 truncate"><b className="text-a-ink">{name(h.memberId)}</b>{h.note && ` · ${h.note}`}</span>
                      <span className="font-semibold tabular-nums">{hoursText(h.minutes)} h</span>
                      <button className="rounded p-1.5 text-a-faint hover:text-rose-600" aria-label={t('Delete')} onClick={() => del('team_hours_delete', h.id, t('Delete this entry?'))}><Trash2 size={14} /></button>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          )}
          {(anyCommission || data.commissions.length > 0) && (
            <Card title={<span className="flex items-center gap-2"><Percent size={17} className="text-fuchsia-500" />{t('Commissions this month')}</span>}>
              {!data.commissions.length ? <p className="text-sm text-a-muted">{t('No commissions this month.')}</p> : (
                <ul className="divide-y divide-a-line text-sm">
                  {data.commissions.map(c => (
                    <li key={c.id} className="flex items-center gap-3 py-2">
                      <span className="min-w-0 flex-1 truncate"><b className="text-a-ink">{name(c.memberId)}</b> · {c.pct}% {c.invoiceRef ? <bdi dir="ltr" className="font-mono text-xs">{c.invoiceRef}</bdi> : t('typed amount')}{c.note && ` · ${c.note}`}</span>
                      <button className="rounded p-1.5 text-a-faint hover:text-rose-600" aria-label={t('Delete')} onClick={() => del('team_commission_delete', c.id, t('Delete this entry?'))}><Trash2 size={14} /></button>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          )}
        </div>
      )}

      <Card title={<span className="flex items-center gap-2"><Receipt size={17} className="text-fuchsia-500" />{t('Payouts')}</span>} hint={t('Every payout, newest first. Open a slip to print it or save it as PDF.')}>
        {!data.payouts.length ? <p className="text-sm text-a-muted">{t('No payouts yet.')}</p> : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-sm">
              <thead><tr className="text-start text-xs uppercase tracking-wider text-a-muted">
                <th scope="col" className="py-2 text-start font-semibold">{t('Slip')}</th><th scope="col" className="py-2 text-start font-semibold">{t('Date')}</th>
                <th scope="col" className="py-2 text-start font-semibold">{t('Team member')}</th><th scope="col" className="py-2 text-start font-semibold">{t('For the month')}</th>
                <th scope="col" className="py-2 text-start font-semibold">{t('Method')}</th><th scope="col" className="py-2 text-end font-semibold">{t('Amount')}</th><th scope="col" className="py-2"><span className="sr-only">{t('Actions')}</span></th>
              </tr></thead>
              <tbody className="divide-y divide-a-line">
                {data.payouts.map(p => (
                  <tr key={p.id} className={p.period === data.month ? 'bg-fuchsia-500/[0.04]' : ''}>
                    <td className="py-2.5"><button className="font-mono text-xs font-bold text-fuchsia-600 hover:underline" onClick={() => setSlip(p.id)}>{p.number}</button></td>
                    <td className="py-2.5 text-a-muted">{fmtDay(p.date)}</td>
                    <td className="py-2.5 font-semibold text-a-ink">{p.memberName}</td>
                    <td className="py-2.5 text-a-muted">{fmtMonth(p.period)}</td>
                    <td className="py-2.5 text-a-muted">{p.method}{p.reference && <bdi dir="ltr" className="ms-1 text-xs">· {p.reference}</bdi>}</td>
                    <td className="py-2.5 text-end font-bold tabular-nums" dir="ltr">{fmtMoney(p.amount, p.currency, cfg)}</td>
                    <td className="py-2.5 text-end">
                      <button className="rounded p-1.5 text-a-muted hover:text-fuchsia-600" aria-label={t('Open slip')} onClick={() => setSlip(p.id)}><Printer size={14} /></button>
                      <button className="rounded p-1.5 text-a-faint hover:text-rose-600" aria-label={t('Delete')} onClick={() => del('team_payout_delete', p.id, t('Delete payout {n}?', { n: p.number }))}><Trash2 size={14} /></button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {dialog?.kind === 'payout' && <PayoutForm d={dialog} data={data} flash={flash} onClose={() => setDialog(null)} onSaved={p => { setDialog(null); load(); setSlip(p.id); }} />}
      {dialog?.kind === 'hours' && <HoursForm d={dialog} data={data} flash={flash} onClose={() => setDialog(null)} onSaved={() => { setDialog(null); load(); }} />}
      {dialog?.kind === 'commission' && <CommissionForm d={dialog} data={data} flash={flash} onClose={() => setDialog(null)} onSaved={() => { setDialog(null); load(); }} />}
      {slip && <SlipPreview id={slip} flash={flash} onClose={() => setSlip(null)} />}
    </>
  );
};
