import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertTriangle, CalendarDays, CalendarRange, CheckCircle2, ExternalLink, Loader2, Mail, MessageCircle, RefreshCw, Search, Wallet, Receipt, X } from 'lucide-react';
import { waNumber, type BillingDoc } from '../../../shared/billing';
import { currenciesOf, csvAmount, inRange, methodTotals, presetRange, sumBy, type OpenInvoice, type PaymentRow, type PerCurrency } from '../../../shared/money';
import { adminApi } from '../api';
import { useT } from '../i18n';
import { Card, Empty, PageHead, Pill, Stat, btnGhost, input } from '../ui';
import { DocView } from '../billing/DocView';
import { DocEditor } from '../billing/DocEditor';
import { billingApi, type Client, type Flash } from '../billing/shared';
import { Breakdown, CsvButton, countText, PerCur, RangePicker, downloadCsv, fmtDay, fmtMoney, localToday, perCurText, td, th, useBillingConfig } from './shared';

type Data = {
  today: string; rows: PaymentRow[]; chase: OpenInvoice[]; currencies: string[]; defaultCurrency: string;
  kpis: { thisMonth: PerCurrency; lastMonth: PerCurrency; thisYear: PerCurrency; outstanding: { amounts: PerCurrency; count: number }; overdue: { amounts: PerCurrency; count: number } };
};
type Screen = { kind: 'list' } | { kind: 'view'; doc: BillingDoc } | { kind: 'edit'; doc: BillingDoc };

/** The reminder a client reads, in the invoice's language (the dashboard's language does not matter here). */
const reminderText = (o: OpenInvoice, balance: string, link: string) => {
  const due = o.dueDate ? new Intl.DateTimeFormat(o.lang === 'bn' ? 'bn-BD' : o.lang === 'ar' ? 'ar-QA-u-nu-latn' : 'en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${o.dueDate}T00:00:00Z`)) : '';
  if (o.lang === 'bn') return `আসসালামু আলাইকুম ${o.client},\nএকটি বিনীত স্মরণ: ইনভয়েস ${o.number}-এর ${balance} এখনো বাকি আছে${due ? ` (শেষ তারিখ ${due})` : ''}।\nদেখুন ও পরিশোধ করুন: ${link}\nইতিমধ্যে পরিশোধ করে থাকলে ধন্যবাদ, এই বার্তাটি উপেক্ষা করুন।`;
  if (o.lang === 'ar') return `السلام عليكم ${o.client}،\nتذكير لطيف: الفاتورة ${o.number} عليها مبلغ ${balance} مستحق${due ? ` (تاريخ الاستحقاق ${due})` : ''}.\nللعرض والدفع: ${link}\nإن كنتم قد دفعتم بالفعل فشكرًا لكم، يرجى تجاهل هذه الرسالة.`;
  return `Assalamu alaikum ${o.client},\nA friendly reminder: invoice ${o.number} has ${balance} outstanding${due ? ` (due ${due})` : ''}.\nView & pay: ${link}\nIf you have already paid, thank you — please ignore this message.`;
};

/**
 * Dashboard → Money → Payments: every payment received (invoice receipts and verified booking payments), what came
 * in this month, last month and this year, how it came in, what is still owed and the invoices to chase.
 * Totals are kept per currency.
 */
export const PaymentsPage = ({ flash }: { flash: Flash }) => {
  const t = useT();
  const [cfg] = useBillingConfig();
  const [data, setData] = useState<Data | null>(null);
  const [screen, setScreen] = useState<Screen>({ kind: 'list' });
  const [clients, setClients] = useState<Client[] | null>(null);
  const today = data?.today || localToday();
  const [range, setRange] = useState<[string, string]>(() => presetRange('this-month', localToday()));
  const [method, setMethod] = useState('');
  const [client, setClient] = useState('');
  const [currency, setCurrency] = useState('');
  const [q, setQ] = useState('');
  const [limit, setLimit] = useState(100);
  const [busy, setBusy] = useState('');

  const load = useCallback(async () => {
    try { setData(await adminApi<Data>('money_payments')); } catch (e: any) { flash('err', e.message); setData({ today: localToday(), rows: [], chase: [], currencies: ['BDT'], defaultCurrency: 'BDT', kpis: { thisMonth: {}, lastMonth: {}, thisYear: {}, outstanding: { amounts: {}, count: 0 }, overdue: { amounts: {}, count: 0 } } }); }
  }, [flash]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => { window.scrollTo(0, 0); }, [screen.kind]);

  const shown = useMemo(() => (data?.rows || [])
    .filter(r => inRange(r.date, range[0] || undefined, range[1] || undefined))
    .filter(r => !method || r.method === method)
    .filter(r => !client || (r.clientId || `b:${r.client}`) === client)
    .filter(r => !currency || r.currency === currency)
    .filter(r => !q.trim() || `${r.number} ${r.docNumber || ''} ${r.client} ${r.reference || ''} ${r.method}`.toLowerCase().includes(q.trim().toLowerCase())), [data, range, method, client, currency, q]);

  const open = async (id: string) => {
    setBusy(`open:${id}`);
    try { setScreen({ kind: 'view', doc: (await billingApi<{ doc: BillingDoc }>('get', undefined, `&id=${id}`)).doc }); } catch (e: any) { flash('err', e.message); }
    setBusy('');
  };
  const back = () => { setScreen({ kind: 'list' }); load(); };
  const edit = async (doc: BillingDoc) => {
    try { if (!clients) setClients((await billingApi<{ clients: Client[] }>('clients')).clients); setScreen({ kind: 'edit', doc }); } catch (e: any) { flash('err', e.message); }
  };
  const emailReminder = async (o: OpenInvoice) => {
    setBusy(`mail:${o.id}`);
    try {
      const r = await billingApi<{ result: string }>('email_doc', { id: o.id });
      const why: Record<string, string> = {
        no_email: t('This client has no email address. Add one under Clients.'),
        not_set_up: t('Email is not set up yet (Settings → Integrations → Resend).'),
        failed: t('The email service refused it. Check the Resend key and sender in Settings → Integrations.'),
      };
      if (r.result !== 'sent') throw new Error(why[r.result] || t('Not sent.'));
      flash('ok', t('Reminder for {number} emailed to {email}.', { number: o.number, email: o.email || '' }));
    } catch (e: any) { flash('err', e.message); }
    setBusy('');
  };

  if (!data || !cfg) return <div className="flex justify-center py-24"><Loader2 className="animate-spin text-fuchsia-400" /></div>;
  if (screen.kind === 'view') return <DocView key={screen.doc.id + screen.doc.updatedAt} doc={screen.doc} cfg={cfg} flash={flash} onBack={back} onEdit={edit} onOpen={d => setScreen({ kind: 'view', doc: d })} />;
  if (screen.kind === 'edit') return <DocEditor cfg={cfg} clients={clients || []} initial={screen.doc} onClients={setClients} flash={flash} onDone={saved => (saved ? setScreen({ kind: 'view', doc: saved }) : back())} />;

  const main = data.defaultCurrency;
  const k = data.kpis;
  const first = (m: PerCurrency) => { const c = currenciesOf(m, main); return c.length ? fmtMoney(m[c[0]], c[0], cfg) : fmtMoney(0, main, cfg); };
  const rest = (m: PerCurrency) => currenciesOf(m, main).slice(1).map(c => fmtMoney(m[c], c, cfg)).join(' · ');
  const methods = methodTotals(shown);
  const methodNames = [...new Set(data.rows.map(r => r.method))].sort();
  const clientOpts = [...new Map(data.rows.map(r => [r.clientId || `b:${r.client}`, r.client])).entries()].sort((a, b) => a[1].localeCompare(b[1]));
  const codes = [...new Set(data.rows.map(r => r.currency))];
  const totals = sumBy(shown, r => r.currency, r => r.amount);
  const filtered = !!(method || client || currency || q.trim());
  const origin = window.location.origin;
  const setPeriod = (p: 'this-month' | 'last-month' | 'this-year') => { setRange(presetRange(p, today)); setLimit(100); document.getElementById('payments-list')?.scrollIntoView({ behavior: 'smooth', block: 'start' }); };

  const exportCsv = () => downloadCsv(`payments-${range[0] || 'all'}-${range[1] || today}`,
    ['Date', 'Receipt / reference', 'Client', 'Invoice', 'Source', 'Method', 'Transaction / reference', 'Currency', 'Amount', 'Note'],
    shown.map(r => [r.date, r.number, r.client, r.docNumber || '', r.source, r.method, r.reference || '', r.currency, csvAmount(r.amount, cfg.currencies.find(c => c.code === r.currency)?.decimals ?? 2), r.note || '']));

  return (
    <>
      <PageHead title={t('Payments')} sub={t('Every payment received, from invoices and paid bookings: what came in, how, and what is still owed.')}
        action={<>
          <button className={btnGhost} onClick={load} aria-label={t('Refresh')}><RefreshCw size={14} /><span className="hidden sm:inline">{t('Refresh')}</span></button>
          <CsvButton onClick={exportCsv} label={t('Payments')} />
        </>} />

      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-3 xl:grid-cols-5">
        <Stat icon={<CalendarDays size={17} />} accent="green" label={t('This month')} value={first(k.thisMonth)} sub={rest(k.thisMonth) || t('received')} onClick={() => setPeriod('this-month')} />
        <Stat icon={<CalendarRange size={17} />} accent="sky" label={t('Last month')} value={first(k.lastMonth)} sub={rest(k.lastMonth) || t('received')} onClick={() => setPeriod('last-month')} />
        <Stat icon={<Wallet size={17} />} accent="purple" label={t('This year')} value={first(k.thisYear)} sub={rest(k.thisYear) || t('received')} onClick={() => setPeriod('this-year')} />
        <Stat icon={<Receipt size={17} />} accent="amber" label={t('Outstanding')} value={first(k.outstanding.amounts)} sub={[rest(k.outstanding.amounts), countText(t, k.outstanding.count, 'One invoice', '{n} invoices')].filter(Boolean).join(' · ')} onClick={() => document.getElementById('to-chase')?.scrollIntoView({ behavior: 'smooth' })} />
        <Stat icon={<AlertTriangle size={17} />} accent="rose" label={t('Overdue')} value={first(k.overdue.amounts)} sub={[rest(k.overdue.amounts), countText(t, k.overdue.count, 'One invoice', '{n} invoices')].filter(Boolean).join(' · ')} alert={k.overdue.count > 0} onClick={() => document.getElementById('to-chase')?.scrollIntoView({ behavior: 'smooth' })} />
      </div>

      <div className="mb-5 grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)]">
        <Card title={t('By payment method')} hint={t('For the period and filters below.')}>
          <Breakdown empty={t('No payments in this period.')} rows={methods.map(m => {
            const c = currenciesOf(m.amounts, main);
            return { key: m.method, label: m.method === '—' ? t('Method not given') : m.method, extra: countText(t, m.count, 'One payment', '{n} payments'), value: m.amounts[c[0]] || 0, display: <PerCur m={m.amounts} cfg={cfg} main={main} className="items-end" /> };
          })} />
        </Card>

        <div id="to-chase" className="scroll-mt-24">
          <Card title={t('To chase')} hint={t('Invoices not fully paid, the latest first. Open one to record a payment, or send a reminder.')}>
            {!data.chase.length ? <Empty><CheckCircle2 className="mx-auto mb-2 text-emerald-500" size={22} />{t('Nothing is owed. Every issued invoice is paid.')}</Empty> : (
              <ul className="divide-y divide-a-line">
                {data.chase.slice(0, 12).map(o => {
                  const balance = fmtMoney(o.balance, o.currency, cfg);
                  const phone = waNumber(o.phone);
                  return (
                    <li key={o.id} className="py-3">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <button type="button" className="min-w-0 flex-1 text-start" onClick={() => open(o.id)}>
                          <div className="truncate font-semibold text-a-ink">{o.client}</div>
                          <div className="text-xs text-a-muted"><bdi dir="ltr">{o.number}</bdi> · {o.dueDate ? t('due {date}', { date: fmtDay(o.dueDate) }) : t('no due date')}{o.lastReminder ? ` · ${t('last reminder {date}', { date: fmtDay(o.lastReminder) })}` : ''}</div>
                        </button>
                        <div className="text-end">
                          <div className="font-bold tabular-nums text-a-ink" dir="ltr">{balance}</div>
                          {o.daysLate > 0 ? <Pill tone="red">{countText(t, o.daysLate, 'One day late', '{n} days late')}</Pill> : <Pill tone="slate">{o.daysLate === 0 ? t('due today') : countText(t, -o.daysLate, 'due tomorrow', 'due in {n} days')}</Pill>}
                        </div>
                      </div>
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        <button type="button" className={`${btnGhost} !h-8 !px-3 !text-xs`} onClick={() => open(o.id)} disabled={busy === `open:${o.id}`}>{busy === `open:${o.id}` ? <Loader2 size={13} className="animate-spin" /> : <ExternalLink size={13} />}{t('Open')}</button>
                        <button type="button" className={`${btnGhost} !h-8 !px-3 !text-xs`} onClick={() => emailReminder(o)} disabled={!o.email || busy === `mail:${o.id}`} title={o.email ? o.email : t('This client has no email address. Add one under Clients.')}>{busy === `mail:${o.id}` ? <Loader2 size={13} className="animate-spin" /> : <Mail size={13} />}{t('Email reminder')}</button>
                        {phone
                          ? <a className={`${btnGhost} !h-8 !px-3 !text-xs`} href={`https://wa.me/${phone}?text=${encodeURIComponent(reminderText(o, balance, origin + o.link))}`} target="_blank" rel="noopener"><MessageCircle size={13} />WhatsApp</a>
                          : <button type="button" className={`${btnGhost} !h-8 !px-3 !text-xs`} disabled title={t("Add the client's phone number to send on WhatsApp.")}><MessageCircle size={13} />WhatsApp</button>}
                      </div>
                    </li>
                  );
                })}
                {data.chase.length > 12 && <li className="pt-3 text-sm text-a-muted">{t('{n} more not fully paid: see Invoices → Not fully paid.', { n: data.chase.length - 12 })}</li>}
              </ul>
            )}
          </Card>
        </div>
      </div>

      <section id="payments-list" aria-labelledby="payments-list-title" className="scroll-mt-24">
        <Card>
          <div className="mb-4 flex flex-col gap-3">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <h3 id="payments-list-title" className="font-display text-lg font-bold text-a-ink">{t('Payments received')}</h3>
                <p className="text-sm text-a-muted">{countText(t, shown.length, 'One payment', '{n} payments')} · <span dir="ltr">{perCurText(totals, cfg, main)}</span></p>
              </div>
              <RangePicker from={range[0]} to={range[1]} today={today} onChange={(a, b) => { setRange([a, b]); setLimit(100); }} />
            </div>
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-[minmax(0,1.4fr)_repeat(3,minmax(0,1fr))_auto]">
              <div className="relative"><Search size={14} className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-a-faint" /><input className={`${input} ps-9`} placeholder={t('Search receipt, client, reference')} aria-label={t('Search')} value={q} onChange={e => setQ(e.target.value)} /></div>
              <select className={input} aria-label={t('Method')} value={method} onChange={e => setMethod(e.target.value)}><option value="">{t('All methods')}</option>{methodNames.map(m => <option key={m} value={m}>{m}</option>)}</select>
              <select className={input} aria-label={t('Client')} value={client} onChange={e => setClient(e.target.value)}><option value="">{t('All clients')}</option>{clientOpts.map(([id, name]) => <option key={id} value={id}>{name}</option>)}</select>
              <select className={input} aria-label={t('Currency')} value={currency} onChange={e => setCurrency(e.target.value)}><option value="">{t('All currencies')}</option>{codes.map(c => <option key={c} value={c}>{c}</option>)}</select>
              {filtered ? <button type="button" className={btnGhost} onClick={() => { setMethod(''); setClient(''); setCurrency(''); setQ(''); }}><X size={14} />{t('Clear')}</button> : <span />}
            </div>
          </div>

          {!shown.length ? <Empty>{data.rows.length ? t('No payments match. Try another period or clear the filters.') : t('No payments recorded yet. Open an invoice and record a payment, or verify a booking payment.')}</Empty> : (
            <>
              <ul className="divide-y divide-a-line sm:hidden">
                {shown.slice(0, limit).map(r => (
                  <li key={`${r.source}:${r.id}`}>
                    <button type="button" className="flex w-full items-start justify-between gap-3 py-3 text-start" onClick={() => r.docId && open(r.docId)} disabled={!r.docId}>
                      <div className="min-w-0"><div className="truncate font-semibold text-a-ink">{r.client}</div><div className="truncate text-xs text-a-muted">{fmtDay(r.date)} · {r.method} · <bdi dir="ltr">{r.docNumber || t('Booking')}</bdi></div></div>
                      <div className={`shrink-0 font-bold tabular-nums ${r.amount < 0 ? 'text-rose-600' : 'text-a-ink'}`} dir="ltr">{fmtMoney(r.amount, r.currency, cfg)}</div>
                    </button>
                  </li>
                ))}
              </ul>
              <div className="hidden overflow-x-auto sm:block">
                <table className="w-full min-w-[760px] text-sm">
                  <caption className="sr-only">{t('Payments received')}</caption>
                  <thead><tr><th scope="col" className={th}>{t('Date')}</th><th scope="col" className={th}>{t('Receipt')}</th><th scope="col" className={th}>{t('Client')}</th><th scope="col" className={th}>{t('For')}</th><th scope="col" className={th}>{t('Method')}</th><th scope="col" className={`${th} text-end`}>{t('Amount')}</th></tr></thead>
                  <tbody className="divide-y divide-a-line">
                    {shown.slice(0, limit).map(r => (
                      <tr key={`${r.source}:${r.id}`} className={r.docId ? 'cursor-pointer hover:bg-a-soft focus-visible:bg-a-soft focus-visible:outline-none' : ''} tabIndex={r.docId ? 0 : undefined}
                        onClick={() => r.docId && open(r.docId)} onKeyDown={e => { if (r.docId && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); open(r.docId); } }}>
                        <td className={`${td} whitespace-nowrap text-a-muted`}>{fmtDay(r.date)}</td>
                        <td className={`${td} font-semibold text-a-ink`}><bdi dir="ltr">{r.source === 'booking' ? '—' : r.number}</bdi></td>
                        <td className={`${td} text-a-ink-2`}>{r.client}</td>
                        <td className={`${td} text-a-muted`}>{r.source === 'booking' ? <Pill tone="fuchsia">{t('Booking')}</Pill> : <bdi dir="ltr">{r.docNumber}</bdi>}{r.note ? <span className="ms-1 text-xs">· {r.note}</span> : null}</td>
                        <td className={`${td} text-a-muted`}>{r.method}{r.reference ? <span className="ms-1 text-xs text-a-faint" dir="ltr">· {r.reference}</span> : null}</td>
                        <td className={`${td} text-end font-semibold tabular-nums ${r.amount < 0 ? 'text-rose-600' : 'text-a-ink'}`} dir="ltr">{fmtMoney(r.amount, r.currency, cfg)}{r.amount < 0 && <span className="ms-1"><Pill tone="red">{t('Refund')}</Pill></span>}</td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot><tr className="border-t-2 border-a-line"><th scope="row" colSpan={5} className={`${td} text-start font-bold text-a-ink`}>{t('Total')}</th><td className={`${td} text-end font-extrabold text-a-ink`}><PerCur m={totals} cfg={cfg} main={main} className="items-end" /></td></tr></tfoot>
                </table>
              </div>
              {shown.length > limit && <div className="mt-4 text-center"><button type="button" className={btnGhost} onClick={() => setLimit(limit + 200)}>{t('Show more ({n} left)', { n: shown.length - limit })}</button></div>}
            </>
          )}
        </Card>
      </section>
    </>
  );
};
