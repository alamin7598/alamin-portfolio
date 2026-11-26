import React, { useState } from 'react';
import { ArrowDown, ArrowUp, ImagePlus, Loader2, Plus, RotateCcw, Save, Trash2 } from 'lucide-react';
import { DEFAULT_CATALOG, currencyOf, type BillingConfig, type CatalogItem, type Currency } from '../../../shared/billing';
import { uploadPhoto } from '../mediaAdmin';
import { Card, Field, Toggle, btnGhost, btnPrimary, input, label } from '../ui';
import { MoneyInput, billingApi, type Flash } from './shared';

/** Services and products for the "Add from catalog" picker in quotations and invoices. */
const CatalogEditor = ({ c, set }: { c: BillingConfig; set: (p: Partial<BillingConfig>) => void }) => {
  const [open, setOpen] = useState<string | null>(null);
  const [cat, setCat] = useState('all');
  const list = c.catalog;
  const cats = [...new Set(list.map(x => x.category || 'Other'))];
  const put = (id: string, p: Partial<CatalogItem>) => set({ catalog: list.map(x => (x.id === id ? { ...x, ...p } : x)) });
  const move = (i: number, by: number) => { const a = [...list]; const [x] = a.splice(i, 1); a.splice(i + by, 0, x); set({ catalog: a }); };
  const add = () => {
    const id = `c${Date.now().toString(36)}`;
    set({ catalog: [...list, { id, category: cat !== 'all' ? cat : cats[0] || 'Other', title: '', price: 0, currency: c.defaultCurrency, active: true }] });
    setOpen(id);
  };
  const missing = DEFAULT_CATALOG.filter(x => !list.some(y => y.id === x.id));
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-1.5">
        {['all', ...cats].map(x => <button key={x} onClick={() => setCat(x)} className={`rounded-full px-3 py-1 text-xs font-semibold ${cat === x ? 'bg-white/15 text-white' : 'text-slate-400 hover:text-white'}`}>{x === 'all' ? `All (${list.length})` : x}</button>)}
      </div>
      <datalist id="cat-groups">{cats.map(x => <option key={x} value={x} />)}</datalist>
      <ul className="divide-y divide-white/10 rounded-xl border border-white/10">
        {list.map((x, i) => (cat === 'all' || (x.category || 'Other') === cat) && (
          <li key={x.id} className="p-3">
            <div className="flex flex-wrap items-center gap-2">
              <button className="min-w-0 flex-1 text-left" onClick={() => setOpen(open === x.id ? null : x.id)}>
                <div className={`truncate text-sm font-semibold ${x.active ? 'text-white' : 'text-slate-500 line-through'}`}>{x.title || 'New item'}</div>
                <div className="truncate text-xs text-slate-400">{x.category} · {x.price ? `${x.currency} ${(x.price / 100).toLocaleString('en-US')}` : 'price per job'}{x.unit ? ` / ${x.unit}` : ''}{x.yearly ? ' · renews yearly' : ''}</div>
              </button>
              <button className="rounded p-1.5 text-slate-400 hover:bg-white/10 disabled:opacity-30" disabled={i === 0} onClick={() => move(i, -1)} aria-label="Up"><ArrowUp size={14} /></button>
              <button className="rounded p-1.5 text-slate-400 hover:bg-white/10 disabled:opacity-30" disabled={i === list.length - 1} onClick={() => move(i, 1)} aria-label="Down"><ArrowDown size={14} /></button>
              <button className="rounded p-1.5 text-slate-400 hover:bg-white/10 hover:text-red-300" onClick={() => confirm(`Remove “${x.title || 'this item'}” from the catalog? Documents that use it keep their lines.`) && set({ catalog: list.filter(y => y.id !== x.id) })} aria-label="Remove"><Trash2 size={14} /></button>
            </div>
            {open === x.id && (
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                <Field label="Name (English)"><input className={input} value={x.title} onChange={e => put(x.id, { title: e.target.value })} /></Field>
                <Field label="Name in Bangla"><input className={input} value={x.titleAlt || ''} onChange={e => put(x.id, { titleAlt: e.target.value })} /></Field>
                <Field label="Detail (English)"><input className={input} value={x.detail || ''} onChange={e => put(x.id, { detail: e.target.value })} /></Field>
                <Field label="Detail in Bangla"><input className={input} value={x.detailAlt || ''} onChange={e => put(x.id, { detailAlt: e.target.value })} /></Field>
                <Field label="Group"><input className={input} list="cat-groups" value={x.category} onChange={e => put(x.id, { category: e.target.value })} /></Field>
                <div className="grid grid-cols-[90px_minmax(0,1fr)_minmax(0,1fr)] gap-2">
                  <Field label="Currency"><select className={input} value={x.currency} onChange={e => put(x.id, { currency: e.target.value })}>{c.currencies.map(y => <option key={y.code}>{y.code}</option>)}</select></Field>
                  <Field label="Price"><MoneyInput value={x.price} currency={currencyOf(x.currency, c.currencies)} onChange={v => put(x.id, { price: v ?? 0 })} placeholder="0 = per job" /></Field>
                  <Field label="Per"><input className={input} list="bill-units-s" placeholder="—" value={x.unit || ''} onChange={e => put(x.id, { unit: e.target.value || undefined })} /></Field>
                </div>
                <div className="flex flex-wrap gap-x-5 gap-y-2 sm:col-span-2">
                  <Toggle checked={!!x.yearly} onChange={yearly => put(x.id, { yearly })}>Renews every year (adds a renewal reminder)</Toggle>
                  <Toggle checked={!!x.cardPurchase} onChange={cardPurchase => put(x.id, { cardPurchase: cardPurchase || undefined })}>Paid with my card abroad (card rate + card fee)</Toggle>
                  <Toggle checked={x.active} onChange={active => put(x.id, { active })}>Show in the picker</Toggle>
                </div>
              </div>
            )}
          </li>
        ))}
      </ul>
      <datalist id="bill-units-s">{['month', 'year', 'page', 'extension', 'set', 'mailbox', 'design', 'visit', 'hour'].map(u => <option key={u} value={u} />)}</datalist>
      <div className="flex flex-wrap gap-2">
        <button className={btnGhost} onClick={add}><Plus size={14} />Add item</button>
        {missing.length > 0 && <button className={btnGhost} onClick={() => set({ catalog: [...list, ...missing] })}><RotateCcw size={14} />Add the {missing.length} suggested item{missing.length === 1 ? '' : 's'}</button>}
      </div>
    </div>
  );
};

const Upload = ({ value, onChange, flash, labelText }: { value?: string; onChange: (url: string) => void; flash: Flash; labelText: string }) => {
  const [busy, setBusy] = useState(false);
  const pick = async (f?: File) => { if (!f) return; setBusy(true); try { onChange(await uploadPhoto(f)); } catch (e: any) { flash('err', e.message); } setBusy(false); };
  return (
    <div className="flex flex-wrap items-center gap-3">
      {value && <img src={value} alt="" className="h-16 w-16 rounded-lg bg-white object-contain p-1" />}
      <label className={`${btnGhost} cursor-pointer`}>{busy ? <Loader2 size={14} className="animate-spin" /> : <ImagePlus size={14} />}{labelText}<input type="file" accept="image/*" hidden onChange={e => { pick(e.target.files?.[0]); e.target.value = ''; }} /></label>
      {value && <button className={btnGhost} onClick={() => onChange('')}>Remove</button>}
    </div>
  );
};

export const BillingSettings = ({ cfg, onSaved, flash, site }: { cfg: BillingConfig; onSaved: (c: BillingConfig) => void; flash: Flash; site: { email: string; phone: string; address: string; website: string } }) => {
  const [c, setC] = useState<BillingConfig>(() => ({ ...cfg, company: { ...cfg.company, email: cfg.company.email || site.email, phone: cfg.company.phone || site.phone, address: cfg.company.address || site.address, website: cfg.company.website || site.website } }));
  const [busy, setBusy] = useState(false);
  const set = (p: Partial<BillingConfig>) => setC(x => ({ ...x, ...p }));
  const co = (p: Partial<BillingConfig['company']>) => set({ company: { ...c.company, ...p } });
  const setCur = (i: number, p: Partial<Currency>) => set({ currencies: c.currencies.map((x, j) => (j === i ? { ...x, ...p } : x)) });
  const save = async () => {
    setBusy(true);
    try { const { config } = await billingApi<{ config: BillingConfig }>('config_save', { config: c }); onSaved(config); setC(config); flash('ok', 'Billing settings saved.'); } catch (e: any) { flash('err', e.message); }
    setBusy(false);
  };
  const saveBtn = <button className={btnPrimary} disabled={busy} onClick={save}>{busy ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}Save settings</button>;

  return (
    <div className="space-y-5">
      <Card title="Your details on documents" action={saveBtn}>
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Name"><input className={input} value={c.company.name} onChange={e => co({ name: e.target.value })} /></Field>
          <Field label="Name in Bangla"><input className={input} value={c.company.nameAlt || ''} onChange={e => co({ nameAlt: e.target.value })} /></Field>
          <Field label="Initials (when no logo)"><input className={input} value={c.company.initials} onChange={e => co({ initials: e.target.value.slice(0, 3) })} /></Field>
          <Field label="Tagline"><input className={input} value={c.company.tagline} onChange={e => co({ tagline: e.target.value })} /></Field>
          <Field label="Tagline in Bangla"><input className={input} value={c.company.taglineAlt || ''} onChange={e => co({ taglineAlt: e.target.value })} /></Field>
          <Field label="Website"><input className={input} value={c.company.website} onChange={e => co({ website: e.target.value })} /></Field>
          <Field label="Phone"><input className={input} value={c.company.phone} onChange={e => co({ phone: e.target.value })} /></Field>
          <Field label="Email"><input className={input} value={c.company.email} onChange={e => co({ email: e.target.value })} /></Field>
          <Field label="Address"><input className={input} value={c.company.address} onChange={e => co({ address: e.target.value })} /></Field>
          <Field label="Logo (square works best)"><Upload value={c.company.logo} onChange={logo => co({ logo })} flash={flash} labelText="Upload logo" /></Field>
          <Field label="Signature (transparent PNG)"><Upload value={c.company.signature} onChange={signature => co({ signature })} flash={flash} labelText="Upload signature" /></Field>
          <Field label="Footer line"><input className={input} value={c.footer} onChange={e => set({ footer: e.target.value })} /></Field>
        </div>
        <div className="mt-5 text-xs font-bold uppercase tracking-widest text-fuchsia-300">For Bangla documents</div>
        <div className="mt-3 grid gap-4 sm:grid-cols-3">
          <Field label="Address in Bangla"><input className={input} value={c.company.addressAlt || ''} onChange={e => co({ addressAlt: e.target.value })} placeholder="উত্তরা, ঢাকা" /></Field>
          <Field label="Footer line in Bangla" className="sm:col-span-2"><input className={input} value={c.footerBn || ''} onChange={e => set({ footerBn: e.target.value })} /></Field>
        </div>
        <div className="mt-5 text-xs font-bold uppercase tracking-widest text-fuchsia-300">For Arabic documents</div>
        <div className="mt-3 grid gap-4 sm:grid-cols-2">
          <Field label="Name in Arabic"><input dir="rtl" className={input} value={c.company.nameAr || ''} onChange={e => co({ nameAr: e.target.value })} placeholder="الأمين" /></Field>
          <Field label="Tagline in Arabic"><input dir="rtl" className={input} value={c.company.taglineAr || ''} onChange={e => co({ taglineAr: e.target.value })} /></Field>
          <Field label="Address in Arabic"><input dir="rtl" className={input} value={c.company.addressAr || ''} onChange={e => co({ addressAr: e.target.value })} /></Field>
          <Field label="Footer line in Arabic"><input dir="rtl" className={input} value={c.footerAr || ''} onChange={e => set({ footerAr: e.target.value })} /></Field>
        </div>
      </Card>

      <Card title="Currencies & exchange rates" hint="Rates are BDT for 1 unit — use your bank’s card selling rate (Islami Bank dual-currency card: from the SMS or statement). Each document keeps the rate it was made with.">
        <div className="space-y-3">
          {c.currencies.map((x, i) => (
            <div key={i} className="grid items-end gap-3 rounded-xl border border-white/10 p-3 sm:grid-cols-[80px_80px_1fr_1fr_1fr_130px_auto]">
              <Field label="Code"><input className={input} value={x.code} disabled={x.code === 'BDT'} onChange={e => setCur(i, { code: e.target.value.toUpperCase().slice(0, 3) })} /></Field>
              <Field label="Symbol"><input className={input} value={x.symbol} onChange={e => setCur(i, { symbol: e.target.value })} /></Field>
              <Field label="Name"><input className={input} value={x.name.en} onChange={e => setCur(i, { name: { ...x.name, en: e.target.value } })} /></Field>
              <Field label="In words (EN: major, minor)"><input className={input} value={x.words.en.join(', ')} onChange={e => { const [a = '', b = ''] = e.target.value.split(',').map(s => s.trim()); setCur(i, { words: { ...x.words, en: [a, b] } }); }} /></Field>
              <Field label="কথায় (BN: major, minor)"><input className={input} value={x.words.bn.join(', ')} onChange={e => { const [a = '', b = ''] = e.target.value.split(',').map(s => s.trim()); setCur(i, { words: { ...x.words, bn: [a, b] } }); }} /></Field>
              {x.code === 'BDT' ? <div className="pb-2 text-sm text-slate-400">Base currency</div> : (
                <Field label={`1 ${x.code} = BDT`}><input className={`${input} text-right`} inputMode="decimal" value={String(c.fx.rates[x.code] ?? '')} onChange={e => set({ fx: { ...c.fx, rates: { ...c.fx.rates, [x.code]: Number(e.target.value.replace(/[^\d.]/g, '')) || 0 } } })} /></Field>
              )}
              {x.code !== 'BDT' ? <button className="mb-1 rounded p-2 text-slate-400 hover:bg-white/10 hover:text-red-300" onClick={() => set({ currencies: c.currencies.filter((_, j) => j !== i) })} aria-label="Remove"><Trash2 size={15} /></button> : <span />}
            </div>
          ))}
          <button className={btnGhost} onClick={() => set({ currencies: [...c.currencies, { code: '', symbol: '', decimals: 2, name: { en: '', bn: '' }, words: { en: ['', 'cents'], bn: ['', 'সেন্ট'] } }] })}><Plus size={14} />Add currency</button>
          <div className="grid gap-4 pt-2 sm:grid-cols-3">
            <Field label="Default currency for new documents"><select className={input} value={c.defaultCurrency} onChange={e => set({ defaultCurrency: e.target.value })}>{c.currencies.map(x => <option key={x.code} value={x.code}>{x.code}</option>)}</select></Field>
            <Field label="Bank card fee %" hint="Added to lines marked “bought with my card”. Check your bank’s schedule of charges."><input className={`${input} text-right`} inputMode="decimal" value={String(c.fx.cardFeePct)} onChange={e => set({ fx: { ...c.fx, cardFeePct: Number(e.target.value.replace(/[^\d.]/g, '')) || 0 } })} /></Field>
            <Field label="Rate note printed on documents"><input className={input} value={c.fx.note || ''} onChange={e => set({ fx: { ...c.fx, note: e.target.value } })} placeholder="Islami Bank card selling rate" /></Field>
          </div>
        </div>
      </Card>

      <Card title="How clients pay: Bangla QR" hint="One way to pay. The QR from your bank app prints on every invoice, with the account details beside it. No gateway fee is added.">
        <div className="grid gap-5 md:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
          <div className="space-y-2">
            <div className={label}>Bangla QR image</div>
            <Upload value={c.qrs[0]?.image} flash={flash} labelText="Upload QR image"
              onChange={image => set({ qrs: image ? [{ id: c.qrs[0]?.id || 'qr1', label: c.qrs[0]?.label || 'Bangla QR', image, caption: c.qrs[0]?.caption || '' }] : [] })} />
            {c.qrs[0] && <input className={input} placeholder="Under the QR, e.g. Islami Bank" value={c.qrs[0].caption || ''} onChange={e => set({ qrs: [{ ...c.qrs[0], caption: e.target.value }] })} />}
          </div>
          <Field label="Bank account (printed next to the QR)" hint="One line each. “Label: value” lines print as a neat table.">
            <textarea rows={5} className={input} value={c.bankDetails} onChange={e => set({ bankDetails: e.target.value })}
              placeholder={'Bank: Islami Bank Bangladesh PLC\nAccount name: …\nAccount no: …\nBranch: …\nRouting no: …'} />
          </Field>
        </div>
      </Card>

      <Card title="Service catalog" action={saveBtn} hint="What you sell, with your usual price. In a quotation or invoice, pick from the list and the line fills itself; you can still change it there. Changing a price here never changes documents already made.">
        <CatalogEditor c={c} set={set} />
      </Card>

      <Card title="Numbers, dates & default text" action={saveBtn}>
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Quotation prefix" hint="QT-2026-0001"><input className={input} value={c.prefixes.quotation} onChange={e => set({ prefixes: { ...c.prefixes, quotation: e.target.value.toUpperCase() } })} /></Field>
          <Field label="Invoice prefix" hint="INV-2026-0001"><input className={input} value={c.prefixes.invoice} onChange={e => set({ prefixes: { ...c.prefixes, invoice: e.target.value.toUpperCase() } })} /></Field>
          <Field label="Receipt prefix" hint="RCP-2026-0001"><input className={input} value={c.prefixes.receipt} onChange={e => set({ prefixes: { ...c.prefixes, receipt: e.target.value.toUpperCase() } })} /></Field>
          <Field label="Invoice due after (days)"><input className={input} inputMode="numeric" value={String(c.dueDays)} onChange={e => set({ dueDays: Number(e.target.value) || 0 })} /></Field>
          <Field label="Quotation valid for (days)"><input className={input} inputMode="numeric" value={String(c.validDays)} onChange={e => set({ validDays: Number(e.target.value) || 0 })} /></Field>
          <Field label="Default tax % · label"><div className="flex gap-2"><input className={`${input} w-24 text-right`} value={String(c.tax.rate)} onChange={e => set({ tax: { ...c.tax, rate: Number(e.target.value) || 0 } })} /><input className={input} value={c.tax.label} onChange={e => set({ tax: { ...c.tax, label: e.target.value } })} /></div></Field>
        </div>
        <div className="mt-4 grid gap-4 md:grid-cols-2">
          <Field label="Default invoice terms (English)"><textarea rows={4} className={input} value={c.terms.invoice} onChange={e => set({ terms: { ...c.terms, invoice: e.target.value } })} /></Field>
          <Field label="Default quotation terms (English)"><textarea rows={4} className={input} value={c.terms.quotation} onChange={e => set({ terms: { ...c.terms, quotation: e.target.value } })} /></Field>
          <Field label="Invoice terms (Bangla)"><textarea rows={4} className={input} value={c.termsBn.invoice} onChange={e => set({ termsBn: { ...c.termsBn, invoice: e.target.value } })} /></Field>
          <Field label="Quotation terms (Bangla)"><textarea rows={4} className={input} value={c.termsBn.quotation} onChange={e => set({ termsBn: { ...c.termsBn, quotation: e.target.value } })} /></Field>
          <Field label="Invoice terms (Arabic)"><textarea rows={4} dir="rtl" className={input} value={c.termsAr.invoice} onChange={e => set({ termsAr: { ...c.termsAr, invoice: e.target.value } })} /></Field>
          <Field label="Quotation terms (Arabic)"><textarea rows={4} dir="rtl" className={input} value={c.termsAr.quotation} onChange={e => set({ termsAr: { ...c.termsAr, quotation: e.target.value } })} /></Field>
        </div>
      </Card>
    </div>
  );
};
