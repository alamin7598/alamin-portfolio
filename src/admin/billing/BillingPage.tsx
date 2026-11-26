import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { FilePlus2, FileText, Loader2, Plus, RefreshCw, Search } from 'lucide-react';
import { DEFAULT_BILLING, currencyOf, money, type BillingConfig, type BillingDoc } from '../../../shared/billing';
import { Card, Empty, PageHead, Pill, btnGhost, btnPrimary, input } from '../ui';
import { BillingSettings } from './Settings';
import { ClientsTab } from './Clients';
import { DocEditor } from './DocEditor';
import { DocView } from './DocView';
import { STATUS_LABEL, billingApi, daysUntil, fmtDate, isOverdue, type Client, type Flash, type Summary } from './shared';
import '../../billing/document.css';

type Tab = 'invoices' | 'quotations' | 'receipts' | 'clients' | 'renewals' | 'settings';
type Screen = { kind: 'list' } | { kind: 'edit'; doc: Partial<BillingDoc> & { kind: BillingDoc['kind']; lines: BillingDoc['lines'] } } | { kind: 'view'; doc: BillingDoc };

/** In the order the work happens: client → quotation → invoice → receipt → renewal. */
const TABS: [Tab, string][] = [['clients', 'Clients'], ['quotations', 'Quotations'], ['invoices', 'Invoices'], ['receipts', 'Receipts'], ['renewals', 'Renewals'], ['settings', 'Settings']];

/** Shortcuts from the Overview page (and the phone home screen) open Billing at the right place. */
export const openBilling = (intent: 'new-quotation' | 'new-invoice' | Tab) => { try { sessionStorage.setItem('billing-intent', intent); } catch { /* ignore */ } };

/** Dashboard → Billing: quotations, invoices, receipts, clients, renewals and settings. */
export const BillingPage = ({ flash, site }: { flash: Flash; site: { email: string; phone: string; address: string; website: string } }) => {
  const [cfg, setCfg] = useState<BillingConfig | null>(null);
  const [clients, setClients] = useState<Client[]>([]);
  const [docs, setDocs] = useState<Summary[] | null>(null);
  const [tab, setTab] = useState<Tab>(() => { try { const t = sessionStorage.getItem('billing-intent') as Tab; return TABS.some(([x]) => x === t) ? t : 'quotations'; } catch { return 'quotations'; } });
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
  const create = (kind: BillingDoc['kind']) => setScreen({ kind: 'edit', doc: { kind, currency: cfg?.defaultCurrency, alt: 'bn', lines: [{ id: 'l1', title: '', qty: 1, price: 0 }] } });
  // A shortcut asked for a new quotation or invoice: open the editor once the settings are in
  useEffect(() => {
    if (!cfg) return;
    let intent: string | null = null;
    try { intent = sessionStorage.getItem('billing-intent'); sessionStorage.removeItem('billing-intent'); } catch { /* ignore */ }
    if (intent === 'new-quotation') create('quotation');
    if (intent === 'new-invoice') create('invoice');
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
    .filter(d => filter === 'all' || (filter === 'overdue' ? isOverdue(d) : d.status === filter))
    .filter(d => !q.trim() || `${d.number} ${d.clientName} ${d.title}`.toLowerCase().includes(q.trim().toLowerCase()));
  const filters = kind === 'invoice' ? ['all', 'draft', 'issued', 'partially_paid', 'overdue', 'paid', 'void'] : ['all', 'draft', 'sent', 'converted', 'rejected'];

  return (
    <>
      <PageHead title="Billing" sub="Quotation → invoice → receipt. Numbers are given only when you issue, so there are never gaps."
        action={<div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto"><button className={`${btnGhost} justify-center`} onClick={() => create('quotation')}><FileText size={14} />New quotation</button><button className={`${btnPrimary} justify-center`} onClick={() => create('invoice')}><FilePlus2 size={14} />New invoice</button></div>} />

      <div className="mb-5 grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        {[
          ['Outstanding', totalsBy(open_, s => s.total - s.paid), `${open_.length} invoice${open_.length === 1 ? '' : 's'} not fully paid`, ''],
          ['Invoiced this month', totalsBy(invoices.filter(d => d.issueDate?.startsWith(month) && d.status !== 'void'), s => s.total), 'issued this month', ''],
          ['Overdue', String(overdue.length), overdue.length ? totalsBy(overdue, s => s.total - s.paid) : 'nothing late', overdue.length ? 'text-rose-300' : ''],
          ['Renewals · 60 days', String(renewals.length), renewals[0] ? `${renewals[0].title} · ${fmtDate(renewals[0].date)}` : 'none coming up', renewals.length ? 'text-amber-300' : ''],
        ].map(([l, v, s, cls]) => (
          <div key={l} className="rounded-2xl border border-white/10 bg-[#0f0630] p-4">
            <div className="text-xs uppercase tracking-widest text-slate-400">{l}</div>
            <div className={`mt-1.5 font-display text-xl font-bold text-white ${cls}`}>{v}</div>
            <div className="mt-0.5 truncate text-xs text-slate-400">{s}</div>
          </div>
        ))}
      </div>

      <div className="-mx-1 mb-4 flex gap-1.5 overflow-x-auto px-1 pb-1 sm:flex-wrap sm:overflow-visible">
        {TABS.map(([id, l]) => <button key={id} onClick={() => { setTab(id); setFilter('all'); }} className={`shrink-0 rounded-full px-4 py-1.5 text-sm font-semibold ${tab === id ? 'bg-gradient-to-r from-purple-600 to-fuchsia-600 text-white' : 'border border-white/10 text-slate-300 hover:bg-white/5'}`}>{l}{id === 'renewals' && renewals.length ? ` (${renewals.length})` : ''}</button>)}
        <button className={`${btnGhost} ml-auto`} onClick={() => { setReceipts(null); load(); }}><RefreshCw size={14} />Refresh</button>
      </div>

      {(tab === 'invoices' || tab === 'quotations') && (
        <Card>
          <div className="mb-4 flex flex-wrap items-center gap-2">
            <div className="relative w-full sm:max-w-xs"><Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" /><input className={`${input} pl-9`} placeholder="Search number, client, project" value={q} onChange={e => setQ(e.target.value)} /></div>
            <div className="flex flex-wrap gap-1">{filters.map(f => <button key={f} onClick={() => setFilter(f)} className={`rounded-full px-3 py-1 text-xs font-semibold ${filter === f ? 'bg-white/15 text-white' : 'text-slate-400 hover:text-white'}`}>{f === 'all' ? 'All' : f === 'overdue' ? 'Overdue' : STATUS_LABEL[f]?.label || f}</button>)}</div>
          </div>
          {!shown.length ? <Empty>{docs.some(d => d.kind === kind) ? 'Nothing matches.' : <>No {kind}s yet. <button className="text-fuchsia-300 underline" onClick={() => create(kind)}>Create the first one</button>.</>}</Empty> : (
            <>
            {/* Phones: one card per document */}
            <ul className="divide-y divide-white/10 sm:hidden">
              {shown.map(d => {
                const c = currencyOf(d.currency, cfg.currencies);
                const st = isOverdue(d) ? { label: `Overdue ${-daysUntil(d.dueDate!)} d`, tone: 'red' as const } : STATUS_LABEL[d.status] || STATUS_LABEL.draft;
                return (
                  <li key={d.id}><button className="flex w-full items-start justify-between gap-3 py-3 text-left" onClick={() => open(d.id)}>
                    <div className="min-w-0"><div className="font-semibold text-white">{d.number || <span className="text-slate-400">Draft</span>} <span className="font-normal text-slate-400">· {d.clientName}</span></div><div className="truncate text-xs text-slate-400">{d.title || '—'} · {fmtDate(d.issueDate)}</div></div>
                    <div className="shrink-0 text-right"><div className="tabular-nums text-white">{money(d.total, c)}</div><Pill tone={st.tone}>{st.label}</Pill></div>
                  </button></li>
                );
              })}
            </ul>
            <div className="hidden overflow-x-auto sm:block">
              <table className="w-full min-w-[760px] text-left text-sm">
                <thead className="text-xs uppercase tracking-wider text-slate-500"><tr><th className="py-2 pr-3">Number</th><th className="py-2 pr-3">Client</th><th className="py-2 pr-3">For</th><th className="py-2 pr-3">Issued</th><th className="py-2 pr-3">{kind === 'invoice' ? 'Due' : 'Valid until'}</th><th className="py-2 pr-3 text-right">Total</th>{kind === 'invoice' && <th className="py-2 pr-3 text-right">Balance</th>}<th className="py-2">Status</th></tr></thead>
                <tbody className="divide-y divide-white/5">
                  {shown.map(d => {
                    const c = currencyOf(d.currency, cfg.currencies);
                    const st = isOverdue(d) ? { label: `Overdue ${-daysUntil(d.dueDate!)} d`, tone: 'red' as const } : STATUS_LABEL[d.status] || STATUS_LABEL.draft;
                    return (
                      <tr key={d.id} className="cursor-pointer hover:bg-white/[0.03]" onClick={() => open(d.id)}>
                        <td className="py-2.5 pr-3 font-semibold text-white">{d.number || <span className="text-slate-400">Draft</span>}</td>
                        <td className="py-2.5 pr-3 text-slate-200">{d.clientName}</td>
                        <td className="max-w-[220px] truncate py-2.5 pr-3 text-slate-400">{d.title}</td>
                        <td className="py-2.5 pr-3 text-slate-400">{fmtDate(d.issueDate)}</td>
                        <td className="py-2.5 pr-3 text-slate-400">{fmtDate(d.dueDate)}</td>
                        <td className="py-2.5 pr-3 text-right tabular-nums text-white">{money(d.total, c)}</td>
                        {kind === 'invoice' && <td className="py-2.5 pr-3 text-right tabular-nums text-slate-300">{d.status === 'draft' || d.status === 'void' ? '—' : money(Math.max(0, d.total - d.paid), c)}</td>}
                        <td className="py-2.5"><Pill tone={st.tone}>{st.label}</Pill></td>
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
        <Card hint="Every payment you record gives a numbered receipt. Open the invoice to print one.">
          {!receipts ? <Loader2 className="animate-spin text-fuchsia-400" /> : !receipts.length ? <Empty>No payments recorded yet.</Empty> : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[640px] text-left text-sm">
                <thead className="text-xs uppercase tracking-wider text-slate-500"><tr><th className="py-2 pr-3">Receipt</th><th className="py-2 pr-3">Invoice</th><th className="py-2 pr-3">Client</th><th className="py-2 pr-3">Date</th><th className="py-2 pr-3">Method</th><th className="py-2 text-right">Amount</th></tr></thead>
                <tbody className="divide-y divide-white/5">
                  {receipts.map(({ doc, p }) => (
                    <tr key={p.id} className="cursor-pointer hover:bg-white/[0.03]" onClick={() => open(doc.id)}>
                      <td className="py-2.5 pr-3 font-semibold text-white">{p.number}</td><td className="py-2.5 pr-3 text-slate-300">{doc.number}</td><td className="py-2.5 pr-3 text-slate-300">{doc.clientName}</td>
                      <td className="py-2.5 pr-3 text-slate-400">{fmtDate(p.paidAt)}</td><td className="py-2.5 pr-3 text-slate-400">{p.method}</td>
                      <td className={`py-2.5 text-right tabular-nums ${p.amount < 0 ? 'text-rose-300' : 'text-white'}`}>{money(p.amount, currencyOf(doc.currency, cfg.currencies))}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}

      {tab === 'clients' && <ClientsTab clients={clients} docs={docs} flash={flash} onClients={setClients} />}

      {tab === 'renewals' && (
        <Card hint="Domain and hosting lines with a renewal date, due in the next 60 days (or already past). Tap one to open the invoice, then Duplicate it for the new year.">
          {!renewals.length ? <Empty>Nothing to renew in the next 60 days.</Empty> : (
            <ul className="divide-y divide-white/10">
              {renewals.map((r, i) => {
                const n = daysUntil(r.date);
                return (
                  <li key={i} className="flex cursor-pointer flex-wrap items-center justify-between gap-2 py-3 text-sm hover:bg-white/[0.03]" onClick={() => open(r.doc.id)}>
                    <div><b className="text-white">{r.title}</b><div className="text-xs text-slate-400">{r.doc.clientName} · {r.doc.number || 'draft'}</div></div>
                    <Pill tone={n < 0 ? 'red' : n <= 14 ? 'amber' : 'slate'}>{n < 0 ? `${-n} days late` : n === 0 ? 'today' : `in ${n} days`} · {fmtDate(r.date)}</Pill>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
      )}

      {tab === 'settings' && <BillingSettings cfg={cfg} site={site} flash={flash} onSaved={setCfg} />}

      {tab !== 'settings' && !cfg.qrs.length && <p className="mt-5 text-sm text-amber-300"><Plus size={13} className="inline" /> Add your Bangla QR under <button className="underline" onClick={() => setTab('settings')}>Settings</button> so it prints on every invoice.</p>}
    </>
  );
};
