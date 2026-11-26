import React, { useEffect, useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, ArrowLeft, Copy, Loader2, Plus, Save, Send, Trash2 } from 'lucide-react';
import { computeTotals, money, type BillingConfig, type BillingDoc, type Line } from '../../../shared/billing';
import { DocumentA4 } from '../../billing/DocumentA4';
import { Card, Field, Toggle, btnGhost, btnPrimary, input, label } from '../ui';
import { MoneyInput, billingApi, curOf, type Client, type Flash } from './shared';
import { ClientForm } from './Clients';

const newLineId = () => Math.random().toString(36).slice(2, 10);
const blankLine = (): Line => ({ id: newLineId(), title: '', qty: 1, price: 0 });

/** Scales the A4 page down to the width it gets. */
export const ScaledDoc = ({ children, width }: { children: React.ReactNode; width: number }) => {
  const scale = width / 794; // 210mm at 96dpi
  return (
    <div style={{ width, height: 1123 * scale, overflow: 'hidden' }} className="rounded-lg bg-white shadow-xl">
      <div style={{ transform: `scale(${scale})`, transformOrigin: 'top left', width: 794 }}>{children}</div>
    </div>
  );
};

type Draft = Partial<BillingDoc> & { kind: BillingDoc['kind']; lines: Line[] };

export const DocEditor = ({ cfg, clients, initial, onClients, onDone, flash }: {
  cfg: BillingConfig; clients: Client[]; initial: Draft; onClients: (c: Client[]) => void; onDone: (d?: BillingDoc) => void; flash: Flash;
}) => {
  const [d, setD] = useState<Draft>(initial);
  const [busy, setBusy] = useState('');
  const [newClient, setNewClient] = useState(false);
  const set = (patch: Partial<Draft>) => setD(x => ({ ...x, ...patch }));
  const setLine = (i: number, patch: Partial<Line>) => set({ lines: d.lines.map((l, j) => (j === i ? { ...l, ...patch } : l)) });
  const move = (i: number, by: number) => { const a = [...d.lines]; const [x] = a.splice(i, 1); a.splice(i + by, 0, x); set({ lines: a }); };
  const locked = !!d.payments?.length;
  const cur = curOf(d.currency || cfg.defaultCurrency, cfg);
  const client = clients.find(c => c.id === d.clientId);

  const preview: BillingDoc = useMemo(() => ({
    id: d.id || 'preview', kind: d.kind, number: d.number || null, status: d.status || 'draft', clientId: d.clientId || '',
    client: client ? { name: client.name, company: client.company, phone: client.phone, email: client.email, address: client.address, country: client.country } : d.client || { name: '—' },
    currency: d.currency || cfg.defaultCurrency, alt: d.alt ?? 'bn', issueDate: d.issueDate || null, dueDate: d.dueDate || null, project: d.project,
    lines: d.lines.filter(l => l.title), discount: d.discount || { type: 'amount', value: 0 }, tax: d.tax || cfg.tax, fx: d.fx || cfg.fx,
    showBdt: d.showBdt !== false, notes: d.notes, terms: d.terms, payments: d.payments || [], token: '', createdAt: '', updatedAt: '',
  }), [d, client, cfg]);
  const totals = computeTotals(preview, cfg.currencies);
  const foreignCodes = [...new Set([preview.currency, ...preview.lines.map(l => l.priceCurrency || preview.currency)])].filter(c => c !== 'BDT');

  const pickClient = (id: string) => {
    const c = clients.find(x => x.id === id);
    set({ clientId: id, ...(c && !d.id ? { currency: c.currency || d.currency, alt: c.alt ?? d.alt } : {}) });
  };

  const save = async (then?: 'issue') => {
    setBusy(then === 'issue' ? 'Issuing…' : 'Saving…');
    try {
      let saved = (await billingApi<{ doc: BillingDoc }>('save', { doc: { ...d, lines: d.lines.filter(l => l.title.trim()) } })).doc;
      if (then === 'issue') saved = (await billingApi<{ doc: BillingDoc }>('issue', { id: saved.id })).doc;
      flash('ok', then === 'issue' ? `${saved.number} is ready to share.` : 'Saved.');
      onDone(saved);
    } catch (e: any) { flash('err', e.message); }
    setBusy('');
  };

  useEffect(() => { if (!d.fx) set({ fx: cfg.fx, tax: cfg.tax, terms: d.terms ?? (d.kind === 'invoice' ? cfg.terms.invoice : cfg.terms.quotation) }); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const isNew = !d.id;
  const noun = d.kind === 'invoice' ? 'invoice' : 'quotation';
  return (
    <div>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button className={btnGhost} onClick={() => onDone()}><ArrowLeft size={14} />Back</button>
          <div>
            <h1 className="font-display text-2xl font-bold text-white">{isNew ? `New ${noun}` : `Edit ${d.number || `draft ${noun}`}`}</h1>
            <p className="text-sm text-slate-400">{d.status === 'draft' || isNew ? 'The number is given when you issue it, so there are never gaps.' : locked ? 'Payments are recorded, so amounts are locked. You can still change notes, terms and dates.' : 'Issued — changes update the client’s link.'}</p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <button className={btnGhost} disabled={!!busy} onClick={() => save()}>{busy === 'Saving…' ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}Save{d.status && d.status !== 'draft' ? '' : ' draft'}</button>
          {(isNew || d.status === 'draft') && <button className={btnPrimary} disabled={!!busy} onClick={() => save('issue')}>{busy === 'Issuing…' ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} />}{d.kind === 'invoice' ? 'Issue invoice' : 'Send quotation'}</button>}
        </div>
      </div>

      <div className="grid gap-6 2xl:grid-cols-[minmax(0,1fr)_430px]">
        <div className="space-y-5">
          <Card title="Client & details">
            <div className="grid gap-4 sm:grid-cols-3">
              <Field label="Client" className="sm:col-span-2">
                <div className="flex gap-2">
                  <select className={input} value={d.clientId || ''} disabled={!!d.status && d.status !== 'draft'} onChange={e => pickClient(e.target.value)}>
                    <option value="">— choose —</option>
                    {clients.map(c => <option key={c.id} value={c.id}>{c.company ? `${c.company} · ${c.name}` : c.name}{c.country ? ` (${c.country})` : ''}</option>)}
                  </select>
                  <button className={btnGhost} type="button" onClick={() => setNewClient(true)}><Plus size={14} />New</button>
                </div>
              </Field>
              <Field label="Currency">
                <select className={input} value={d.currency || cfg.defaultCurrency} disabled={locked} onChange={e => set({ currency: e.target.value })}>
                  {cfg.currencies.map(c => <option key={c.code} value={c.code}>{c.code} · {c.name.en}</option>)}
                </select>
              </Field>
              <Field label="Second language on the document">
                <select className={input} value={d.alt ?? 'bn'} onChange={e => set({ alt: e.target.value as Draft['alt'] })}>
                  <option value="bn">বাংলা (Bangla)</option><option value="ar">العربية (Arabic)</option><option value="">English only</option>
                </select>
              </Field>
              <Field label="Issue date" hint="Empty = the day you issue it."><input type="date" className={input} value={d.issueDate || ''} onChange={e => set({ issueDate: e.target.value || null })} /></Field>
              <Field label={d.kind === 'invoice' ? 'Due date' : 'Valid until'} hint={`Empty = ${d.kind === 'invoice' ? cfg.dueDays : cfg.validDays} days after issue.`}><input type="date" className={input} value={d.dueDate || ''} onChange={e => set({ dueDate: e.target.value || null })} /></Field>
              <Field label="Project (optional)"><input className={input} value={d.project?.title || ''} onChange={e => set({ project: { ...d.project, title: e.target.value } })} placeholder="School website + hosting" /></Field>
              <Field label="Reference"><input className={input} value={d.project?.ref || ''} onChange={e => set({ project: { ...d.project, ref: e.target.value } })} placeholder="PO / order no." /></Field>
              <Field label="Period"><input className={input} value={d.project?.period || ''} onChange={e => set({ project: { ...d.project, period: e.target.value } })} placeholder="Nov – Dec 2026" /></Field>
            </div>
            {newClient && <div className="mt-5 rounded-xl border border-fuchsia-500/30 bg-fuchsia-500/5 p-4"><ClientForm flash={flash} onCancel={() => setNewClient(false)} onSaved={(c, all) => { onClients(all); pickClient(c.id); setNewClient(false); }} /></div>}
          </Card>

          <Card title="Items" hint={locked ? 'Locked because payments are recorded.' : 'Original price + your price shows the discount struck through. Price 0 with an original price prints “Complimentary”.'}>
            <div className="space-y-3">
              {d.lines.map((l, i) => {
                const lc = curOf(l.priceCurrency || cur.code, cfg);
                const showList = l.listPrice !== undefined;
                return (
                  <div key={l.id} className="rounded-xl border border-white/10 bg-white/[0.02] p-3">
                    <div className="grid gap-3 md:grid-cols-[minmax(0,1fr)_80px_150px]">
                      <div className="space-y-2">
                        <input className={input} placeholder="Item (English)" value={l.title} disabled={locked} onChange={e => setLine(i, { title: e.target.value })} />
                        <input className={input} placeholder={(d.alt ?? 'bn') === 'ar' ? 'الوصف بالعربية (optional)' : 'বাংলায় বিবরণ (optional)'} dir={(d.alt ?? 'bn') === 'ar' ? 'rtl' : undefined} value={l.titleAlt || ''} disabled={locked} onChange={e => setLine(i, { titleAlt: e.target.value })} />
                      </div>
                      <div><label className={label}>Qty</label><input className={`${input} text-right`} inputMode="decimal" value={String(l.qty)} disabled={locked} onChange={e => setLine(i, { qty: Number(e.target.value.replace(/[^\d.]/g, '')) || 0 })} /></div>
                      <div>
                        <label className={label}>Price ({lc.code})</label>
                        {locked ? <div className="py-2 text-right text-sm">{money(l.price, lc)}</div> : <MoneyInput value={l.price} currency={lc} onChange={v => setLine(i, { price: v ?? 0 })} placeholder="0 = free" />}
                      </div>
                    </div>
                    {!locked && <div className="mt-3 grid gap-3 md:grid-cols-4">
                      <input className={input} placeholder="Note / detail (optional)" value={l.detail || ''} onChange={e => setLine(i, { detail: e.target.value })} />
                      <input className={input} placeholder="Tag: Website, Hosting…" value={l.category || ''} onChange={e => setLine(i, { category: e.target.value })} />
                      <select className={input} value={l.priceCurrency || ''} onChange={e => setLine(i, { priceCurrency: e.target.value || undefined, cardPurchase: e.target.value ? l.cardPurchase : false })}>
                        <option value="">Priced in {cur.code}</option>
                        {cfg.currencies.filter(c => c.code !== cur.code).map(c => <option key={c.code} value={c.code}>Priced in {c.code} (converted)</option>)}
                      </select>
                      <div><input type="date" className={input} title="Renews on (domains, hosting)" value={l.renewsOn || ''} onChange={e => setLine(i, { renewsOn: e.target.value || undefined })} /></div>
                    </div>}
                    {!locked && <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm">
                      <Toggle checked={showList} onChange={on => setLine(i, { listPrice: on ? Math.max(l.price, 1) : undefined })}>Show original price (discount)</Toggle>
                      {showList && <div className="flex items-center gap-2"><span className="text-slate-400">Original</span><MoneyInput className="w-36" value={l.listPrice} currency={lc} onChange={v => setLine(i, { listPrice: v })} /></div>}
                      {l.priceCurrency && <Toggle checked={!!l.cardPurchase} onChange={cardPurchase => setLine(i, { cardPurchase })}>Bought with my card (+ bank card fee)</Toggle>}
                      <div className="ml-auto flex gap-1">
                        <button className="rounded p-1.5 text-slate-400 hover:bg-white/10 disabled:opacity-30" disabled={i === 0} onClick={() => move(i, -1)} aria-label="Up"><ArrowUp size={14} /></button>
                        <button className="rounded p-1.5 text-slate-400 hover:bg-white/10 disabled:opacity-30" disabled={i === d.lines.length - 1} onClick={() => move(i, 1)} aria-label="Down"><ArrowDown size={14} /></button>
                        <button className="rounded p-1.5 text-slate-400 hover:bg-white/10" onClick={() => set({ lines: [...d.lines.slice(0, i + 1), { ...l, id: newLineId() }, ...d.lines.slice(i + 1)] })} aria-label="Duplicate"><Copy size={14} /></button>
                        <button className="rounded p-1.5 text-slate-400 hover:bg-white/10 hover:text-red-300" onClick={() => set({ lines: d.lines.filter((_, j) => j !== i) })} aria-label="Remove"><Trash2 size={14} /></button>
                      </div>
                    </div>}
                    {totals.lines[preview.lines.indexOf(l)]?.converted && <p className="mt-2 text-xs text-sky-300">= {money(totals.lines[preview.lines.indexOf(l)].amount, cur)} on the document</p>}
                  </div>
                );
              })}
              {!locked && <button className={btnGhost} onClick={() => set({ lines: [...d.lines, blankLine()] })}><Plus size={14} />Add item</button>}
            </div>
          </Card>

          <Card title="Rates, discount & tax">
            <div className="grid gap-4 sm:grid-cols-3">
              {foreignCodes.map(code => (
                <Field key={code} label={`1 ${code} = ? BDT`} hint="Bank card selling rate on the purchase day.">
                  <input className={`${input} text-right`} inputMode="decimal" disabled={locked} value={String(d.fx?.rates?.[code] ?? cfg.fx.rates[code] ?? '')}
                    onChange={e => set({ fx: { ...(d.fx || cfg.fx), rates: { ...(d.fx || cfg.fx).rates, [code]: Number(e.target.value.replace(/[^\d.]/g, '')) || 0 } } })} />
                </Field>
              ))}
              {preview.lines.some(l => l.cardPurchase) && <Field label="Bank card fee %" hint="Added on lines bought with your card."><input className={`${input} text-right`} inputMode="decimal" disabled={locked} value={String(d.fx?.cardFeePct ?? cfg.fx.cardFeePct)} onChange={e => set({ fx: { ...(d.fx || cfg.fx), cardFeePct: Number(e.target.value.replace(/[^\d.]/g, '')) || 0 } })} /></Field>}
              {foreignCodes.length > 0 && <Field label="Rate note (printed)"><input className={input} disabled={locked} value={d.fx?.note ?? cfg.fx.note ?? ''} onChange={e => set({ fx: { ...(d.fx || cfg.fx), note: e.target.value } })} placeholder="Islami Bank card rate, 26 Nov 2026" /></Field>}
              <Field label="Extra discount on the total">
                <div className="flex gap-2">
                  <select className={`${input} w-24`} disabled={locked} value={d.discount?.type || 'amount'} onChange={e => set({ discount: { type: e.target.value as 'amount' | 'percent', value: 0 } })}><option value="amount">{cur.code}</option><option value="percent">%</option></select>
                  {(d.discount?.type || 'amount') === 'percent'
                    ? <input className={`${input} text-right`} inputMode="decimal" disabled={locked} value={String(d.discount?.value || '')} onChange={e => set({ discount: { type: 'percent', value: Number(e.target.value.replace(/[^\d.]/g, '')) || 0 } })} />
                    : <MoneyInput value={d.discount?.value || undefined} currency={cur} onChange={v => set({ discount: { type: 'amount', value: v || 0 } })} />}
                </div>
              </Field>
              <Field label="Tax %"><input className={`${input} text-right`} inputMode="decimal" disabled={locked} value={String(d.tax?.rate ?? cfg.tax.rate)} onChange={e => set({ tax: { ...(d.tax || cfg.tax), rate: Number(e.target.value.replace(/[^\d.]/g, '')) || 0 } })} /></Field>
              <Field label="Tax label"><input className={input} disabled={locked} value={d.tax?.label ?? cfg.tax.label} onChange={e => set({ tax: { ...(d.tax || cfg.tax), label: e.target.value } })} /></Field>
            </div>
            {cur.code !== 'BDT' && <div className="mt-4"><Toggle checked={d.showBdt !== false} onChange={showBdt => set({ showBdt })}>Show the total in BDT too</Toggle></div>}
            {totals.missingRates.length > 0 && <p className="mt-3 text-sm text-amber-300">Add the rate for {totals.missingRates.join(', ')} to calculate the total.</p>}
          </Card>

          <Card title="Terms & notes (printed)">
            <div className="grid gap-4 md:grid-cols-2">
              <Field label="Terms"><textarea rows={4} className={input} value={d.terms || ''} onChange={e => set({ terms: e.target.value })} /></Field>
              <Field label="Note to the client"><textarea rows={4} className={input} value={d.notes || ''} onChange={e => set({ notes: e.target.value })} /></Field>
            </div>
          </Card>
        </div>

        <div className="2xl:sticky 2xl:top-20 2xl:self-start">
          <div className="mb-3 flex items-center justify-between text-sm">
            <span className="text-slate-400">Live preview</span>
            <b className="text-white">{money(totals.total, cur)}</b>
          </div>
          <ScaledDoc width={430}><DocumentA4 doc={preview} cfg={cfg} /></ScaledDoc>
        </div>
      </div>
    </div>
  );
};
