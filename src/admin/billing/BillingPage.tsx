import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, FilePlus2, FileText, Loader2, Plus, RefreshCw, RotateCcw, Search, Send, Wallet } from 'lucide-react';
import { DEFAULT_BILLING, altOfPrint, currencyOf, money, type BillingConfig, type BillingDoc } from '../../../shared/billing';
import { useT } from '../i18n';
import { Card, Empty, PageHead, Pill, Stat, btnGhost, btnPrimary, input } from '../ui';
import { BillingSettings } from './Settings';
import { ClientsTab } from './Clients';
import { DocEditor } from './DocEditor';
import { DocView } from './DocView';
import { STATUS_LABEL, billingApi, daysUntil, fmtDate, isOverdue, type Client, type Flash, type Summary } from './shared';
import '../../billing/document.css';
import { AmcRenewalRows } from '../services/links';

export type BillingTab = 'invoices' | 'quotations' | 'receipts' | 'clients' | 'renewals' | 'settings';
type Tab = BillingTab;
type Screen = { kind: 'list' } | { kind: 'edit'; doc: Partial<BillingDoc> & { kind: BillingDoc['kind']; lines: BillingDoc['lines'] } } | { kind: 'view'; doc: BillingDoc };

const HEAD: Record<Tab, { group: string; title: string; sub: string }> = {
  clients: { group: 'Clients & sales', title: 'Clients', sub: 'Everyone you quote and bill. Their language and currency carry into new documents.' },
  quotations: { group: 'Clients & sales', title: 'Quotations', sub: 'Price it, send it, and let the client accept online. Accepted quotations become invoices in one tap.' },
  invoices: { group: 'Clients & sales', title: 'Invoices', sub: 'Numbers are given only when you issue, so there are never gaps.' },
  receipts: { group: 'Money', title: 'Receipts', sub: 'Every payment you record gives a numbered receipt.' },
  renewals: { group: 'Money', title: 'Renewals', sub: 'Domains and hosting due in the next 60 days.' },
  settings: { group: 'Money', title: 'Billing settings', sub: 'Your details, Bangla QR and bank account, currencies, service catalog and default terms.' },
};

/** In the order the work happens: client → quotation → invoice → receipt → renewal. */
const TABS: [Tab, string][] = [['clients', 'Clients'], ['quotations', 'Quotations'], ['invoices', 'Invoices'], ['receipts', 'Receipts'], ['renewals', 'Renewals'], ['settings', 'Settings']];

/** Shortcuts from the Overview page (and the phone home screen) open Billing at the right place. */
export const openBilling = (intent: 'new-quotation' | 'new-invoice' | 'new-client' | 'record-payment' | Tab | `open:${string}`) => { try { sessionStorage.setItem('billing-intent', intent); } catch { /* ignore */ } };

/** Dashboard → Billing: quotations, invoices, receipts, clients, renewals and settings. */
export const BillingPage = ({ flash, site, tab: initialTab, onTab }: { flash: Flash; site: { email: string; phone: string; address: string; website: string }; tab?: Tab; onTab?: (t: Tab) => void }) => {
  const t = useT();
  const [cfg, setCfg] = useState<BillingConfig | null>(null);
  const [clients, setClients] = useState<Client[]>([]);
  const [docs, setDocs] = useState<Summary[] | null>(null);
  const [tab, setTabState] = useState<Tab>(initialTab || 'quotations');
  const setTab = (x: Tab) => (onTab ? onTab(x) : setTabState(x));
  const [newClient, setNewClient] = useState(false);
  const [screen, setScreen] = useState<Screen>({ kind: 'list' });
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState('all');
  const [receipts, setReceipts] = useState<{ doc: Summary; p: BillingDoc['payments'][number] }[] | null>(null);

  const load = useCallback(async () => {
    try {
      const [c, cl, l] = await Promise.all([billingApi<{ config: BillingConfig }>('config'), billingApi<{ clients: Client[] }>('clients'), billingApi<{ docs: Summary[] }>('list')]);
      setCfg(c.config); setClients(cl.clients); setDocs(l.docs);
    } catch (e: any) { flash('err', e.message); setCfg(DEFAULT_BILLING); setDocs([]); }
  }, [flash]);
  useEffect(() => { load(); }, [load]);
  // Each screen (list, editor, document) starts at the top, also on phones
  useEffect(() => { window.scrollTo(0, 0); }, [screen]);

  // Receipts tab: read the paid invoices once (each invoice keeps its own receipts)
  useEffect(() => {
    if (tab !== 'receipts' || !docs || receipts) return;
    Promise.all(docs.filter(d => d.kind === 'invoice' && (d.receipts ?? (d.paid !== 0 ? 1 : 0)) > 0).map(d => billingApi<{ doc: BillingDoc }>('get', undefined, `&id=${d.id}`).then(r => r.doc.payments.map(p => ({ doc: d, p })))))
      .then(all => setReceipts(all.flat().sort((a, b) => b.p.paidAt.localeCompare(a.p.paidAt)))).catch(() => setReceipts([]));
  }, [tab, docs, receipts]);

  const open = async (id: string) => { try { setScreen({ kind: 'view', doc: (await billingApi<{ doc: BillingDoc }>('get', undefined, `&id=${id}`)).doc }); } catch (e: any) { flash('err', e.message); } };
  const back = () => { setScreen({ kind: 'list' }); setReceipts(null); load(); };
  const create = (kind: BillingDoc['kind']) => setScreen({ kind: 'edit', doc: { kind, currency: cfg?.defaultCurrency, print: cfg?.defaultPrint || 'en', alt: altOfPrint(cfg?.defaultPrint || 'en'), lines: [{ id: 'l1', title: '', qty: 1, price: 0 }] } });
  // A shortcut asked for a new quotation or invoice: open the editor once the settings are in
  useEffect(() => {
    if (!cfg) return;
    let intent: string | null = null;
    try { intent = sessionStorage.getItem('billing-intent'); sessionStorage.removeItem('billing-intent'); } catch { /* ignore */ }
    if (intent === 'new-quotation') create('quotation');
    if (intent === 'new-invoice') create('invoice');
    if (intent === 'new-client') setNewClient(true);
    if (intent === 'record-payment') setFilter('unpaid'); // pick the invoice, then “Record payment”
    if (intent?.startsWith('open:')) open(intent.slice(5)); // the bell or the search box opens one document
  }, [cfg]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!cfg || !docs) return <div className="flex justify-center py-24"><Loader2 className="animate-spin text-fuchsia-400" /></div>;

  if (screen.kind === 'edit') return <DocEditor cfg={cfg} clients={clients} initial={screen.doc} onClients={setClients} flash={flash} onDone={saved => (saved ? setScreen({ kind: 'view', doc: saved }) : back())} />;
  if (screen.kind === 'view') return <DocView key={screen.doc.id + screen.doc.updatedAt} doc={screen.doc} cfg={cfg} flash={flash} onBack={back} onEdit={d => setScreen({ kind: 'edit', doc: d })} onOpen={d => setScreen({ kind: 'view', doc: d })} />;

  const kind = tab === 'quotations' ? 'quotation' : 'invoice';
  const totalsBy = (list: Summary[], pick: (s: Summary) => number) => {
    const by: Record<string, number> = {};
    list.forEach(s => { by[s.currency] = (by[s.currency] || 0) + pick(s); });
    return Object.entries(by).filter(([, v]) => v).map(([c, v]) => money(v, currencyOf(c, cfg.currencies))).join(' · ') || '0';
  };
  const invoices = docs.filter(d => d.kind === 'invoice');
  const open_ = invoices.filter(d => d.status === 'issued' || d.status === 'partially_paid');
  const overdue = open_.filter(d => isOverdue(d));
  const month = new Date().toISOString().slice(0, 7);
  const renewals = docs.flatMap(d => d.renewals.map(r => ({ ...r, doc: d }))).filter(r => daysUntil(r.date) <= 60).sort((a, b) => a.date.localeCompare(b.date));

  const shown = docs.filter(d => d.kind === kind)
    .filter(d => filter === 'all' || (filter === 'overdue' ? isOverdue(d) : filter === 'unpaid' ? d.status === 'issued' || d.status === 'partially_paid' : d.status === filter))
    .filter(d => !q.trim() || `${d.number} ${d.clientName} ${d.title}`.toLowerCase().includes(q.trim().toLowerCase()));
  const filters = kind === 'invoice' ? ['all', 'unpaid', 'draft', 'issued', 'partially_paid', 'overdue', 'paid', 'void'] : ['all', 'draft', 'sent', 'accepted', 'converted', 'rejected'];
  const quotes = docs.filter(d => d.kind === 'quotation');

  return (
    <>
      <PageHead title={t(HEAD[tab].title)} sub={t(HEAD[tab].sub)}
        action={<>
          <button className={btnGhost} onClick={() => { setReceipts(null); load(); }} aria-label={t('Refresh')}><RefreshCw size={14} /><span className="hidden sm:inline">{t('Refresh')}</span></button>
          {tab === 'quotations' && <button className={btnPrimary} onClick={() => create('quotation')}><FileText size={15} />{t('New quotation')}</button>}
          {tab === 'invoices' && <button className={btnPrimary} onClick={() => create('invoice')}><FilePlus2 size={15} />{t('New invoice')}</button>}
        </>} />

      {(tab === 'invoices' || tab === 'quotations') && (
        <div className="mb-5 grid grid-cols-2 gap-3 xl:grid-cols-4">
          {tab === 'invoices' ? <>
            <Stat icon={<Wallet size={17} />} accent="fuchsia" label={t('Outstanding')} value={totalsBy(open_, s => s.total - s.paid)} sub={t('{n} not fully paid', { n: open_.length })} onClick={() => setFilter('unpaid')} />
            <Stat icon={<FilePlus2 size={17} />} accent="purple" label={t('Invoiced this month')} value={totalsBy(invoices.filter(d => d.issueDate?.startsWith(month) && d.status !== 'void'), s => s.total)} sub={t('issued this month')} />
            <Stat icon={<AlertTriangle size={17} />} accent="rose" label={t('Overdue')} value={overdue.length} sub={overdue.length ? totalsBy(overdue, s => s.total - s.paid) : t('nothing late')} alert={overdue.length > 0} onClick={() => setFilter('overdue')} />
            <Stat icon={<RotateCcw size={17} />} accent="amber" label={t('Renewals · 60 days')} value={renewals.length} sub={renewals[0] ? `${renewals[0].title} · ${fmtDate(renewals[0].date)}` : t('none coming up')} onClick={() => setTab('renewals')} />
          </> : <>
            <Stat icon={<Send size={17} />} accent="sky" label={t('Waiting for reply')} value={quotes.filter(d => d.status === 'sent').length} sub={totalsBy(quotes.filter(d => d.status === 'sent'), s => s.total)} onClick={() => setFilter('sent')} />
            <Stat icon={<CheckCircle2 size={17} />} accent="green" label={t('Accepted · make invoice')} value={quotes.filter(d => d.status === 'accepted').length} sub={totalsBy(quotes.filter(d => d.status === 'accepted'), s => s.total)} alert={quotes.some(d => d.status === 'accepted')} onClick={() => setFilter('accepted')} />
            <Stat icon={<FileText size={17} />} accent="purple" label={t('Drafts')} value={quotes.filter(d => d.status === 'draft').length} sub={t('not sent yet')} onClick={() => setFilter('draft')} />
            <Stat icon={<FilePlus2 size={17} />} accent="fuchsia" label={t('Invoiced')} value={quotes.filter(d => d.status === 'converted').length} sub={t('turned into invoices')} onClick={() => setFilter('converted')} />
          </>}
        </div>
      )}
      {!onTab && (
        <div className="-mx-1 mb-4 flex gap-1.5 overflow-x-auto px-1 pb-1 sm:flex-wrap sm:overflow-visible">
          {TABS.map(([id, l]) => <button key={id} onClick={() => { setTab(id); setFilter('all'); }} className={`shrink-0 rounded-full px-4 py-1.5 text-sm font-semibold ${tab === id ? 'bg-gradient-to-r from-purple-600 to-fuchsia-600 text-white' : 'border border-a-line text-a-ink-2 hover:bg-a-soft'}`}>{t(l)}</button>)}
        </div>
      )}

      {(tab === 'invoices' || tab === 'quotations') && (
        <Card>
          <div className="mb-4 flex flex-col-reverse gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="relative w-full lg:order-2 lg:max-w-xs"><Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-a-faint" /><input className={`${input} pl-9`} placeholder={t('Search number, client, project')} value={q} onChange={e => setQ(e.target.value)} /></div>
            <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1 sm:flex-wrap">{filters.map(f => {
              const n = f === 'all' ? docs.filter(d => d.kind === kind).length : f === 'overdue' ? docs.filter(d => d.kind === kind && isOverdue(d)).length : f === 'unpaid' ? docs.filter(d => d.kind === kind && (d.status === 'issued' || d.status === 'partially_paid')).length : docs.filter(d => d.kind === kind && d.status === f).length;
              return <button key={f} onClick={() => setFilter(f)} className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-sm font-semibold transition ${filter === f ? 'border-transparent bg-[#1b0b3a] text-white' : 'border-a-line text-a-ink-2 hover:bg-a-hover'}`}>{f === 'all' ? t('All') : f === 'overdue' ? t('Overdue') : f === 'unpaid' ? t('Not fully paid') : STATUS_LABEL[f] ? t(STATUS_LABEL[f].label) : f}{n > 0 && <span className={`rounded-full px-1.5 text-xs ${filter === f ? 'bg-white/15' : 'bg-a-hover'}`}>{n}</span>}</button>;
            })}</div>
          </div>
          {!shown.length ? <Empty>{docs.some(d => d.kind === kind) ? t('Nothing matches.') : <>{kind === 'invoice' ? t('No invoices yet.') : t('No quotations yet.')} <button className="text-fuchsia-300 underline" onClick={() => create(kind)}>{t('Create the first one')}</button></>}</Empty> : (
            <>
            {/* Phones: one card per document */}
            <ul className="divide-y divide-a-line sm:hidden">
              {shown.map(d => {
                const c = currencyOf(d.currency, cfg.currencies);
                const st = isOverdue(d) ? { label: t('Overdue {n} d', { n: -daysUntil(d.dueDate!) }), tone: 'red' as const } : STATUS_LABEL[d.status] || STATUS_LABEL.draft;
                return (
                  <li key={d.id}><button className="flex w-full items-start justify-between gap-3 py-3 text-left" onClick={() => open(d.id)}>
                    <div className="min-w-0"><div className="font-semibold text-a-ink">{d.number || <span className="text-a-muted">{t('Draft')}</span>} <span className="font-normal text-a-muted">· {d.clientName}</span></div><div className="truncate text-xs text-a-muted">{d.title || '—'} · {fmtDate(d.issueDate)}</div></div>
                    <div className="shrink-0 text-right"><div className="tabular-nums text-a-ink">{money(d.total, c)}</div><Pill tone={st.tone}>{t(st.label)}</Pill></div>
                  </button></li>
                );
              })}
            </ul>
            <div className="hidden overflow-x-auto sm:block">
              <table className="w-full min-w-[760px] text-left text-sm">
                <thead className="text-xs uppercase tracking-wider text-a-faint"><tr><th className="py-2 pr-3">{t('Number')}</th><th className="py-2 pr-3">{t('Client')}</th><th className="py-2 pr-3">{t('For')}</th><th className="py-2 pr-3">{t('Issued')}</th><th className="py-2 pr-3">{kind === 'invoice' ? t('Due') : t('Valid until')}</th><th className="py-2 pr-3 text-right">{t('Total')}</th>{kind === 'invoice' && <th className="py-2 pr-3 text-right">{t('Balance')}</th>}<th className="py-2">{t('Status')}</th></tr></thead>
                <tbody className="divide-y divide-a-line">
                  {shown.map(d => {
                    const c = currencyOf(d.currency, cfg.currencies);
                    const st = isOverdue(d) ? { label: t('Overdue {n} d', { n: -daysUntil(d.dueDate!) }), tone: 'red' as const } : STATUS_LABEL[d.status] || STATUS_LABEL.draft;
                    return (
                      <tr key={d.id} className="cursor-pointer hover:bg-a-soft focus-visible:bg-a-soft focus-visible:outline-none" onClick={() => open(d.id)} tabIndex={0} onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(d.id); } }}>
                        <td className="py-2.5 pr-3 font-semibold text-a-ink">{d.number || <span className="text-a-muted">{t('Draft')}</span>}</td>
                        <td className="py-2.5 pr-3 text-a-ink-2">{d.clientName}</td>
                        <td className="max-w-[220px] truncate py-2.5 pr-3 text-a-muted">{d.title}</td>
                        <td className="py-2.5 pr-3 text-a-muted">{fmtDate(d.issueDate)}</td>
                        <td className="py-2.5 pr-3 text-a-muted">{fmtDate(d.dueDate)}</td>
                        <td className="py-2.5 pr-3 text-right tabular-nums text-a-ink">{money(d.total, c)}</td>
                        {kind === 'invoice' && <td className="py-2.5 pr-3 text-right tabular-nums text-a-ink-2">{d.status === 'draft' || d.status === 'void' ? '—' : money(Math.max(0, d.total - d.paid), c)}</td>}
                        <td className="py-2.5"><Pill tone={st.tone}>{t(st.label)}</Pill></td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            </>
          )}
        </Card>
      )}

      {tab === 'receipts' && (
        <Card hint={t('Every payment you record gives a numbered receipt. Open the invoice to print one.')}>
          {!receipts ? <Loader2 className="animate-spin text-fuchsia-400" /> : !receipts.length ? <Empty>{t('No payments recorded yet.')}</Empty> : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[640px] text-left text-sm">
                <thead className="text-xs uppercase tracking-wider text-a-faint"><tr><th className="py-2 pr-3">{t('Receipt')}</th><th className="py-2 pr-3">{t('Invoice')}</th><th className="py-2 pr-3">{t('Client')}</th><th className="py-2 pr-3">{t('Date')}</th><th className="py-2 pr-3">{t('Method')}</th><th className="py-2 text-right">{t('Amount')}</th></tr></thead>
                <tbody className="divide-y divide-a-line">
                  {receipts.map(({ doc, p }) => (
                    <tr key={p.id} className="cursor-pointer hover:bg-a-soft focus-visible:bg-a-soft focus-visible:outline-none" onClick={() => open(doc.id)} tabIndex={0} onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(doc.id); } }}>
                      <td className="py-2.5 pr-3 font-semibold text-a-ink">{p.number}</td><td className="py-2.5 pr-3 text-a-ink-2">{doc.number}</td><td className="py-2.5 pr-3 text-a-ink-2">{doc.clientName}</td>
                      <td className="py-2.5 pr-3 text-a-muted">{fmtDate(p.paidAt)}</td><td className="py-2.5 pr-3 text-a-muted">{p.method}</td>
                      <td className={`py-2.5 text-right tabular-nums ${p.amount < 0 ? 'text-rose-300' : 'text-a-ink'}`}>{money(p.amount, currencyOf(doc.currency, cfg.currencies))}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}

      {tab === 'clients' && <ClientsTab key={String(newClient)} startNew={newClient} clients={clients} docs={docs} flash={flash} onClients={setClients} />}

      {tab === 'renewals' && (
        <Card hint={t('Domain and hosting lines with a renewal date, due in the next 60 days (or already past). Tap one to open the invoice, then Duplicate it for the new year.')}>
          {!renewals.length ? <Empty>{t('Nothing to renew in the next 60 days.')}</Empty> : (
            <ul className="divide-y divide-a-line">
              {renewals.map((r, i) => {
                const n = daysUntil(r.date);
                return (
                  <li key={i} className="flex cursor-pointer flex-wrap items-center justify-between gap-2 py-3 text-sm hover:bg-a-soft focus-visible:bg-a-soft focus-visible:outline-none" onClick={() => open(r.doc.id)} tabIndex={0} onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(r.doc.id); } }}>
                    <div><b className="text-a-ink">{r.title}</b><div className="text-xs text-a-muted">{r.doc.clientName} · {r.doc.number || t('draft')}</div></div>
                    <Pill tone={n < 0 ? 'red' : n <= 14 ? 'amber' : 'slate'}>{n < 0 ? t('{n} days late', { n: -n }) : n === 0 ? t('today') : t('in {n} days', { n })} · {fmtDate(r.date)}</Pill>
                  </li>
                );
              })}
            </ul>
          )}
          {/* Services → AMC plans ending soon (nothing when AMC plans are off) */}
          <AmcRenewalRows />
        </Card>
      )}

      {tab === 'settings' && <BillingSettings cfg={cfg} site={site} flash={flash} onSaved={setCfg} />}

      {tab !== 'settings' && !cfg.qrs.length && <p className="mt-5 text-sm text-amber-300"><Plus size={13} className="inline" /> {t('Add your Bangla QR under')} <button className="underline" onClick={() => setTab('settings')}>{t('Settings')}</button> {t('so it prints on every invoice.')}</p>}
    </>
  );
};
