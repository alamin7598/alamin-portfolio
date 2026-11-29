import React, { useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, Copy, ExternalLink, EyeOff, FileDown, FolderCog, Link2, Loader2, Lock, Package, Plus, RotateCcw, Save, Search, Trash2, Wrench } from 'lucide-react';
import {
  DEFAULT_CATALOG, catalogCategories, categoryName, itemCategory, itemKind, itemPriceIn, money,
  type BillingConfig, type CatalogCategory, type CatalogItem, type CatalogKind,
} from '../../../shared/billing';
import { useT } from '../i18n';
import { useLeaveGuard } from '../leaveGuard';
import { Card, Empty, Field, PageHead, Pill, Toggle, btnGhost, btnPrimary, input } from '../ui';
import { MoneyInput, billingApi, type Flash } from '../billing/shared';
import { kindLabel, useBillingConfig } from './shared';
import { ProductPanel } from '../shop/ProductPanel';

type Patch = { catalog: CatalogItem[]; categories: CatalogCategory[] };
const newId = (p: string) => `${p}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;
const UNITS = ['month', 'year', 'page', 'extension', 'set', 'mailbox', 'design', 'visit', 'hour', 'day', 'week', 'user'];

/** An item's name in the dashboard's language (English when that language has none). */
export const itemTitle = (it: Pick<CatalogItem, 'title' | 'titleAlt' | 'titleAr'>, lang: 'en' | 'bn' | 'ar') => (lang === 'bn' && it.titleAlt) || (lang === 'ar' && it.titleAr) || it.title;

/** Every price an item has, one per currency: "৳35,000.00 · $250.00". */
const priceText = (it: CatalogItem, cfg: BillingConfig) => cfg.currencies.map(c => ({ c, v: itemPriceIn(it, c.code) })).filter(x => x.v !== undefined && (x.v > 0 || x.c.code === it.currency)).map(x => money(x.v!, x.c)).join(' · ');

export const KindIcon = ({ kind, size = 14 }: { kind: CatalogKind; size?: number }) => (kind === 'physical' ? <Package size={size} /> : kind === 'digital' ? <FileDown size={size} /> : <Wrench size={size} />);
const KINDS: CatalogKind[] = ['service', 'physical', 'digital'];

/** The categories: names in three languages, service or product, order, shown or hidden. */
const CategoriesPanel = ({ cats, items, onChange }: { cats: CatalogCategory[]; items: CatalogItem[]; onChange: (cats: CatalogCategory[], items?: CatalogItem[]) => void }) => {
  const t = useT();
  const put = (i: number, p: Partial<CatalogCategory>) => onChange(cats.map((c, j) => (j === i ? { ...c, ...p } : c)));
  const move = (i: number, by: number) => { const a = [...cats]; const [x] = a.splice(i, 1); a.splice(i + by, 0, x); onChange(a.map((c, k) => ({ ...c, order: k }))); };
  const remove = (i: number) => {
    const c = cats[i];
    const used = items.filter(it => itemCategory(it, cats)?.id === c.id);
    const target = cats.find((x, j) => j !== i && x.kind === c.kind) || cats.find((_, j) => j !== i);
    if (used.length && !target) return alert(t('Add another category first: its items need somewhere to go.'));
    if (!confirm(used.length ? t('Delete “{name}”? Its {n} items move to “{to}”.', { name: c.name.en, n: used.length, to: target!.name.en }) : t('Delete “{name}”?', { name: c.name.en }))) return;
    const ids = new Set(used.map(it => it.id));
    onChange(cats.filter((_, j) => j !== i), used.length ? items.map(it => (ids.has(it.id) ? { ...it, categoryId: target!.id, category: target!.name.en } : it)) : undefined);
  };
  return (
    <div className="space-y-3">
      <ul className="divide-y divide-a-line rounded-xl border border-a-line">
        {cats.map((c, i) => {
          const n = items.filter(it => itemCategory(it, cats)?.id === c.id).length;
          return (
            <li key={c.id} className="p-3">
              <div className="grid gap-2 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)_130px_auto] md:items-center">
                <input className={input} aria-label={t('Name (English)')} placeholder="English" value={c.name.en} onChange={e => put(i, { name: { ...c.name, en: e.target.value } })} />
                <input className={input} aria-label={t('Name in Bangla')} placeholder="বাংলা" lang="bn" value={c.name.bn || ''} onChange={e => put(i, { name: { ...c.name, bn: e.target.value } })} />
                <input className={input} aria-label={t('Name in Arabic')} placeholder="العربية" lang="ar" dir="rtl" value={c.name.ar || ''} onChange={e => put(i, { name: { ...c.name, ar: e.target.value } })} />
                <select className={input} aria-label={t('Kind')} value={c.kind} onChange={e => put(i, { kind: e.target.value as CatalogKind })}>{KINDS.map(k => <option key={k} value={k}>{kindLabel(k, t)}</option>)}</select>
                <div className="flex items-center gap-1">
                  <button type="button" className="rounded p-2 text-a-muted hover:bg-a-hover disabled:opacity-30" disabled={i === 0} onClick={() => move(i, -1)} aria-label={t('Move up')}><ArrowUp size={14} /></button>
                  <button type="button" className="rounded p-2 text-a-muted hover:bg-a-hover disabled:opacity-30" disabled={i === cats.length - 1} onClick={() => move(i, 1)} aria-label={t('Move down')}><ArrowDown size={14} /></button>
                  <button type="button" className="rounded p-2 text-a-muted hover:bg-a-hover hover:text-rose-600" onClick={() => remove(i)} aria-label={t('Delete')}><Trash2 size={14} /></button>
                </div>
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-3 text-xs text-a-muted">
                <Toggle checked={c.active} onChange={active => put(i, { active })}>{t('Shown in the picker')}</Toggle>
                <span>{t('{n} items', { n })}</span>
              </div>
            </li>
          );
        })}
      </ul>
      <button type="button" className={btnGhost} onClick={() => onChange([...cats, { id: newId('cat-'), kind: 'service', name: { en: 'New category' }, order: cats.length, active: true }])}><Plus size={14} />{t('Add category')}</button>
    </div>
  );
};

/** One item's editor: names and details in three languages, kind, category, unit and a price per currency. */
const ItemEditor = ({ it, cats, cfg, put }: { it: CatalogItem; cats: CatalogCategory[]; cfg: BillingConfig; put: (p: Partial<CatalogItem>) => void }) => {
  const t = useT();
  const cat = itemCategory(it, cats);
  const kind = itemKind(it, cat);
  const setPrice = (code: string, v: number | undefined) => {
    if (code === it.currency) { put({ price: v ?? 0, prices: it.prices ? { ...it.prices, [code]: v ?? 0 } : undefined }); return; }
    const prices = { ...(it.prices || {}), [it.currency]: it.price };
    if (v === undefined) delete prices[code]; else prices[code] = v;
    put({ prices: Object.keys(prices).length > 1 ? prices : undefined });
  };
  const setMain = (code: string) => {
    const prices = { ...(it.prices || {}), [it.currency]: it.price };
    put({ currency: code, price: prices[code] ?? 0, prices });
  };
  return (
    <div className="mt-3 space-y-4 border-t border-a-line pt-4">
      <div className="grid gap-3 sm:grid-cols-3">
        <Field label={t('Kind')}>
          <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label={t('Kind')}>
            {KINDS.map(k => <button key={k} type="button" role="radio" aria-checked={kind === k} onClick={() => put({ kind: k })} className={`inline-flex flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border px-2.5 py-2 text-sm ${kind === k ? 'border-fuchsia-500 bg-fuchsia-500/15 font-semibold text-a-ink' : 'border-a-line text-a-muted hover:bg-a-hover'}`}><KindIcon kind={k} />{kindLabel(k, t)}</button>)}
          </div>
        </Field>
        <Field label={t('Category')}>
          <select className={input} value={cat?.id || ''} onChange={e => { const c = cats.find(x => x.id === e.target.value); if (c) put({ categoryId: c.id, category: c.name.en, kind: it.kind || c.kind }); }}>
            {cats.map(c => <option key={c.id} value={c.id}>{categoryName(c, t.lang)}{c.kind !== 'service' ? ` · ${kindLabel(c.kind, t)}` : ''}</option>)}
          </select>
        </Field>
        <Field label={t('Unit')} hint={t('Printed after the quantity: month, page, set …')}><input className={input} list="money-units" placeholder="—" value={it.unit || ''} onChange={e => put({ unit: e.target.value || undefined })} /></Field>
      </div>
      <div className="grid gap-3 md:grid-cols-3">
        <Field label={t('Name (English)')}><input className={input} value={it.title} onChange={e => put({ title: e.target.value })} /></Field>
        <Field label={t('Name in Bangla')}><input className={input} lang="bn" value={it.titleAlt || ''} onChange={e => put({ titleAlt: e.target.value || undefined })} /></Field>
        <Field label={t('Name in Arabic')}><input className={input} lang="ar" dir="rtl" value={it.titleAr || ''} onChange={e => put({ titleAr: e.target.value || undefined })} /></Field>
        <Field label={t('Detail (English)')}><textarea rows={2} className={input} value={it.detail || ''} onChange={e => put({ detail: e.target.value || undefined })} /></Field>
        <Field label={t('Detail in Bangla')}><textarea rows={2} className={input} lang="bn" value={it.detailAlt || ''} onChange={e => put({ detailAlt: e.target.value || undefined })} /></Field>
        <Field label={t('Detail in Arabic')}><textarea rows={2} className={input} lang="ar" dir="rtl" value={it.detailAr || ''} onChange={e => put({ detailAr: e.target.value || undefined })} /></Field>
      </div>
      <fieldset>
        <legend className="mb-1.5 text-sm font-semibold text-a-ink-2">{t('Prices')}</legend>
        <p className="mb-2 text-xs text-a-faint">{t('The main price converts to other currencies at the document’s rate. Set a price in another currency to use it as it is. 0 = price agreed per job.')}</p>
        <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
          {cfg.currencies.map(c => {
            const v = itemPriceIn(it, c.code);
            const isMain = c.code === it.currency;
            return (
              <div key={c.code} className={`rounded-lg border p-2.5 ${isMain ? 'border-fuchsia-500/50 bg-fuchsia-500/5' : 'border-a-line'}`}>
                <div className="mb-1.5 flex items-center justify-between gap-2 text-xs">
                  <span className="font-bold text-a-ink-2">{c.code}</span>
                  <label className="inline-flex items-center gap-1.5 text-a-muted"><input type="radio" name={`main-${it.id}`} checked={isMain} onChange={() => setMain(c.code)} />{t('Main price')}</label>
                </div>
                <MoneyInput value={v} currency={c} onChange={x => setPrice(c.code, x)} placeholder={isMain ? '0' : t('converted')} />
              </div>
            );
          })}
        </div>
      </fieldset>
      <div className="flex flex-wrap gap-x-5 gap-y-2">
        <Toggle checked={!!it.yearly} onChange={yearly => put({ yearly: yearly || undefined })}>{t('Renews every year (adds a renewal reminder)')}</Toggle>
        <Toggle checked={!!it.cardPurchase} onChange={cardPurchase => put({ cardPurchase: cardPurchase || undefined })}>{t('Paid with my card abroad (card rate + card fee)')}</Toggle>
        <Toggle checked={it.active} onChange={active => put({ active })}>{t('Show in the picker')}</Toggle>
      </div>
      {/* Store → shop: photos, address, stock or the private file (src/admin/shop; hidden while the shop is off) */}
      {kind !== 'service' && <ProductPanel itemId={it.id} title={it.title} />}
    </div>
  );
};

/**
 * The price catalog: services and products in categories, with prices per currency. One list, used by the
 * quotation and invoice editors (Billing settings show the same list). Controlled: changes go to `onChange`.
 */
export const CatalogManager = ({ cfg, onChange }: { cfg: BillingConfig; onChange: (p: Patch) => void }) => {
  const t = useT();
  const cats = useMemo(() => catalogCategories(cfg), [cfg]);
  const items = cfg.catalog;
  const [kind, setKind] = useState<'all' | CatalogKind>('all');
  const [catF, setCatF] = useState('');
  const [q, setQ] = useState('');
  const [hidden, setHidden] = useState(true);
  const [open, setOpen] = useState<string | null>(null);
  const [showCats, setShowCats] = useState(false);
  const emit = (catalog: CatalogItem[], categories: CatalogCategory[] = cats) => onChange({ catalog, categories });
  const put = (id: string, p: Partial<CatalogItem>) => emit(items.map(x => (x.id === id ? { ...x, ...p } : x)));
  const move = (id: string, by: number) => { const i = items.findIndex(x => x.id === id); const j = i + by; if (j < 0 || j >= items.length) return; const a = [...items]; [a[i], a[j]] = [a[j], a[i]]; emit(a); };
  const add = () => {
    const c = cats.find(x => x.id === catF) || cats.find(x => kind === 'all' || x.kind === kind) || cats[0];
    const it: CatalogItem = { id: newId('i'), title: '', category: c?.name.en || 'Other', categoryId: c?.id, kind: kind === 'all' ? c?.kind : kind, price: 0, currency: cfg.defaultCurrency, active: true };
    emit([...items, it]);
    setOpen(it.id); setQ(''); setHidden(true);
  };
  const missing = DEFAULT_CATALOG.filter(x => !items.some(y => y.id === x.id));
  const kindOf = (it: CatalogItem) => itemKind(it, itemCategory(it, cats));
  const count = { all: items.length, service: items.filter(x => kindOf(x) === 'service').length, physical: items.filter(x => kindOf(x) === 'physical').length, digital: items.filter(x => kindOf(x) === 'digital').length };
  const needle = q.trim().toLowerCase();
  const shown = items.filter(it => (kind === 'all' || kindOf(it) === kind) && (!catF || itemCategory(it, cats)?.id === catF) && (hidden || it.active)
    && (!needle || `${it.title} ${it.titleAlt || ''} ${it.titleAr || ''} ${it.detail || ''}`.toLowerCase().includes(needle)) || it.id === open);
  const groups = [...cats.map(c => ({ c, list: shown.filter(it => itemCategory(it, cats)?.id === c.id) })), { c: null as CatalogCategory | null, list: shown.filter(it => !itemCategory(it, cats)) }].filter(g => g.list.length);
  const chip = (on: boolean) => `inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-sm font-semibold transition ${on ? 'border-transparent bg-[#1b0b3a] text-white' : 'border-a-line text-a-ink-2 hover:bg-a-hover'}`;

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1" role="tablist" aria-label={t('Kind')}>
          {(['all', ...KINDS] as const).map(k => (
            <button key={k} type="button" role="tab" aria-selected={kind === k} className={chip(kind === k)} onClick={() => { setKind(k); setCatF(''); }}>
              {k !== 'all' && <KindIcon kind={k} />}{k === 'all' ? t('All') : k === 'service' ? t('Services') : k === 'physical' ? t('Physical products') : t('Digital products')}<span className={`rounded-full px-1.5 text-xs ${kind === k ? 'bg-white/15' : 'bg-a-hover'}`}>{count[k]}</span>
            </button>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-[200px] flex-1"><Search size={14} className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-a-faint" /><input className={`${input} ps-9`} placeholder={t('Search the catalog')} aria-label={t('Search the catalog')} value={q} onChange={e => setQ(e.target.value)} /></div>
          <Toggle checked={hidden} onChange={setHidden}>{t('Show hidden')}</Toggle>
        </div>
      </div>
      <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1">
        <button type="button" className={`shrink-0 whitespace-nowrap rounded-full px-3 py-1 text-xs font-semibold ${!catF ? 'bg-a-hover text-a-ink' : 'text-a-muted hover:text-a-ink'}`} onClick={() => setCatF('')}>{t('Every category')}</button>
        {cats.filter(c => kind === 'all' || c.kind === kind).map(c => <button key={c.id} type="button" className={`shrink-0 whitespace-nowrap rounded-full px-3 py-1 text-xs font-semibold ${catF === c.id ? 'bg-a-hover text-a-ink' : 'text-a-muted hover:text-a-ink'} ${c.active ? '' : 'line-through'}`} onClick={() => setCatF(c.id)}>{categoryName(c, t.lang)}</button>)}
        <button type="button" className="ms-auto inline-flex shrink-0 items-center whitespace-nowrap gap-1 rounded-full px-3 py-1 text-xs font-semibold text-fuchsia-600 hover:bg-fuchsia-500/10" aria-expanded={showCats} onClick={() => setShowCats(!showCats)}><FolderCog size={13} />{t('Categories ({n})', { n: cats.length })}</button>
      </div>
      {showCats && <div className="rounded-xl border border-fuchsia-500/30 bg-fuchsia-500/5 p-3"><CategoriesPanel cats={cats} items={items} onChange={(c, it) => emit(it || items, c)} /></div>}

      {!groups.length ? <Empty>{items.length ? t('Nothing matches.') : t('The catalog is empty. Add your first service or product.')}</Empty> : groups.map(g => (
        <section key={g.c?.id || 'none'} aria-label={g.c ? categoryName(g.c, t.lang) : t('No category')}>
          <h4 className="mb-2 flex items-center gap-2 text-sm font-bold text-a-ink-2">
            {g.c && <KindIcon kind={g.c.kind} />}{g.c ? categoryName(g.c, t.lang) : t('No category')}
            <span className="rounded-full bg-a-hover px-1.5 text-xs font-semibold text-a-muted">{g.list.length}</span>
            {g.c && !g.c.active && <Pill tone="slate"><EyeOff size={11} />{t('hidden')}</Pill>}
          </h4>
          <ul className="mb-4 divide-y divide-a-line rounded-xl border border-a-line">
            {g.list.map(it => {
              const i = items.findIndex(x => x.id === it.id);
              return (
                <li key={it.id} className="p-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <button type="button" className="min-w-0 flex-1 text-start" aria-expanded={open === it.id} onClick={() => setOpen(open === it.id ? null : it.id)}>
                      <div className={`truncate text-sm font-semibold ${it.active ? 'text-a-ink' : 'text-a-faint line-through'}`}>{itemTitle(it, t.lang) || t('New item')}</div>
                      <div className="truncate text-xs text-a-muted"><span dir="ltr">{it.price || it.prices ? priceText(it, cfg) : t('price per job')}</span>{it.unit ? ` / ${it.unit}` : ''}{it.yearly ? ` · ${t('renews yearly')}` : ''}{it.cardPurchase ? ` · ${t('card purchase')}` : ''}</div>
                    </button>
                    <button type="button" className="rounded p-1.5 text-a-muted hover:bg-a-hover disabled:opacity-30" disabled={i === 0} onClick={() => move(it.id, -1)} aria-label={t('Move up')}><ArrowUp size={14} /></button>
                    <button type="button" className="rounded p-1.5 text-a-muted hover:bg-a-hover disabled:opacity-30" disabled={i === items.length - 1} onClick={() => move(it.id, 1)} aria-label={t('Move down')}><ArrowDown size={14} /></button>
                    <button type="button" className="rounded p-1.5 text-a-muted hover:bg-a-hover" onClick={() => { const c = { ...it, id: newId('i'), title: `${it.title} (copy)` }; const a = [...items]; a.splice(i + 1, 0, c); emit(a); setOpen(c.id); }} aria-label={t('Duplicate')}><Copy size={14} /></button>
                    <button type="button" className="rounded p-1.5 text-a-muted hover:bg-a-hover hover:text-rose-600" onClick={() => confirm(it.title ? t('Remove “{title}” from the catalog? Documents that use it keep their lines.', { title: it.title }) : t('Remove this item from the catalog? Documents that use it keep their lines.')) && emit(items.filter(y => y.id !== it.id))} aria-label={t('Remove')}><Trash2 size={14} /></button>
                  </div>
                  {open === it.id && <ItemEditor it={it} cats={cats} cfg={cfg} put={p => put(it.id, p)} />}
                </li>
              );
            })}
          </ul>
        </section>
      ))}
      <datalist id="money-units">{UNITS.map(u => <option key={u} value={u} />)}</datalist>
      <div className="flex flex-wrap gap-2">
        <button type="button" className={btnGhost} onClick={add}><Plus size={14} />{t('Add item')}</button>
        {missing.length > 0 && <button type="button" className={btnGhost} onClick={() => emit([...items, ...missing])}><RotateCcw size={14} />{missing.length === 1 ? t('Add the 1 suggested item') : t('Add the {n} suggested items', { n: missing.length })}</button>}
      </div>
    </div>
  );
};

/**
 * Rows made from other parts of the site: tutoring plans and courses, and bookable session types. Read only here
 * (edited where they come from), offered in the quotation and invoice picker like the catalog's own items.
 */
const LinkedRows = ({ cfg, go }: { cfg: BillingConfig; go?: (page: string, tab?: string) => void }) => {
  const t = useT();
  const linked = cfg.linked;
  if (!linked?.categories.length) return null;
  return (
    <Card className="mt-6" title={<span className="flex items-center gap-2"><Link2 size={16} />{t('From other parts of your site')}</span>}
      hint={t('Tutoring plans and session types appear in the quotation and invoice picker too. Change them where they are made.')}>
      <div className="space-y-5" data-testid="catalog-linked">
        {linked.categories.map(c => {
          const list = linked.items.filter(it => it.categoryId === c.id);
          return (
            <section key={c.id} aria-label={categoryName(c, t.lang)}>
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <h4 className="flex items-center gap-2 text-sm font-bold text-a-ink-2"><Lock size={13} className="text-a-faint" />{categoryName(c, t.lang)}<span className="rounded-full bg-a-hover px-1.5 text-xs font-semibold text-a-muted">{list.length}</span></h4>
                {go && (c.source === 'tutoring'
                  ? <button type="button" className={btnGhost} onClick={() => go('teaching')}><ExternalLink size={13} />{t('Edit in Plans & courses')}</button>
                  : <button type="button" className={btnGhost} onClick={() => go('settings', 'bookings')}><ExternalLink size={13} />{t('Edit in Settings')}</button>)}
              </div>
              <ul className="divide-y divide-a-line rounded-xl border border-dashed border-a-line">
                {list.map(it => (
                  <li key={it.id} className="flex flex-wrap items-center justify-between gap-2 p-3 text-sm">
                    <div className="min-w-0"><div className="truncate font-semibold text-a-ink">{itemTitle(it, t.lang)}</div>{it.detail && <div className="truncate text-xs text-a-muted">{(t.lang === 'bn' && it.detailAlt) || (t.lang === 'ar' && it.detailAr) || it.detail}</div>}</div>
                    <span className="text-xs text-a-muted" dir="ltr">{it.price ? `${priceText(it, cfg)}${it.unit ? ` / ${it.unit}` : ''}` : c.source === 'sessions' ? t('Free') : t('price per job')}</span>
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
      </div>
    </Card>
  );
};

/** Dashboard → Money → Catalog: the price list of services and products, saved with its own button. */
export const CatalogPage = ({ flash, go }: { flash: Flash; go?: (page: string, tab?: string) => void }) => {
  const t = useT();
  const [cfg, setCfg] = useBillingConfig();
  const [draft, setDraft] = useState<Patch | null>(null);
  const [busy, setBusy] = useState(false);
  useLeaveGuard(!!draft);
  if (!cfg) return <div className="flex justify-center py-24"><Loader2 className="animate-spin text-fuchsia-400" /></div>;
  const view: BillingConfig = draft ? { ...cfg, ...draft } : cfg;
  const save = async () => {
    if (!draft) return;
    if (draft.catalog.some(x => !x.title.trim())) return flash('err', t('Every item needs a name in English.'));
    if (draft.categories.some(x => !x.name.en.trim())) return flash('err', t('Every category needs a name in English.'));
    setBusy(true);
    try { const r = await billingApi<{ config: BillingConfig }>('config_save', { config: draft }); setCfg(r.config); setDraft(null); flash('ok', t('Catalog saved.')); }
    catch (e: any) { flash('err', e.message); }
    setBusy(false);
  };
  const kinds = view.catalog.map(x => itemKind(x, itemCategory(x, catalogCategories(view))));
  const services = kinds.filter(k => k === 'service').length;
  return (
    <>
      <PageHead title={t('Catalog')} sub={t('Services and products you sell, in categories, with a price per currency. Quotations and invoices pick from this list.')}
        action={<>
          {draft && <button className={btnGhost} onClick={() => setDraft(null)}>{t('Discard changes')}</button>}
          <button className={btnPrimary} onClick={save} disabled={!draft || busy}>{busy ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}{t('Save')}</button>
        </>} />
      {draft && <p role="status" className="mb-4 rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-2 text-sm text-amber-700">{t('You have unsaved changes. Save to use them in new quotations and invoices.')}</p>}
      <Card hint={t('{s} services, {p} physical and {d} digital products in {c} categories. Changing a price never changes documents already made.', { s: services, p: kinds.filter(k => k === 'physical').length, d: kinds.filter(k => k === 'digital').length, c: catalogCategories(view).length })}>
        <CatalogManager cfg={view} onChange={setDraft} />
      </Card>
      <LinkedRows cfg={cfg} go={go} />
      <p className="mt-3 text-xs text-a-faint">{t('Currencies and exchange rates are in Settings → Invoices & documents.')}</p>
    </>
  );
};
