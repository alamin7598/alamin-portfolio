import React, { useEffect, useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, ArrowLeft, ChevronDown, Copy, Eye, Loader2, Plus, Save, Send, Sparkles, Tag, Trash2 } from 'lucide-react';
import { PLAN_50_30_20, altOfPrint, amountsLocked, catalogCategories, categoryName, computeTotals, currencyOf, defaultTerms, docLang, itemCategory, itemKind, itemPriceIn, primaryLang, printOf, secondLang, type PrintLang, lineFromCatalog, money, packageTotals, stageAmounts, type BillingConfig, type BillingDoc, type CatalogCategory, type CatalogItem, type CatalogKind, type Line, type Pkg, type Stage } from '../../../shared/billing';
import { PromoApply } from '../money/Promos';
import { kindLabel } from '../money/shared';
import { DocumentA4 } from '../../billing/DocumentA4';
import { FitA4 } from '../../billing/PublicDoc';
import { useT } from '../i18n';
import { confirmLeave, useLeaveGuard } from '../leaveGuard';
import { Card, Field, Toggle, btnGhost, btnPrimary, input, label } from '../ui';
import { MoneyInput, PRINT_HINT, PRINT_OPTIONS, billingApi, curOf, today, type Client, type Flash } from './shared';
import { ClientForm } from './Clients';

const newLineId = () => Math.random().toString(36).slice(2, 10);
const blankLine = (): Line => ({ id: newLineId(), title: '', qty: 1, price: 0 });
const nextYear = (ymd: string) => { const d = new Date(`${ymd}T00:00:00Z`); d.setUTCFullYear(d.getUTCFullYear() + 1); return d.toISOString().slice(0, 10); };

/** Typical delivery plan, filled in with one tap and then edited. */
const PLAN_TEMPLATE = 'Requirements & content collection: Week 1\nDesign approval: Week 2\nDevelopment & setup: Week 3–4\nTesting & staff training: Week 5\nHandover & go-live: Week 6';

type Draft = Partial<BillingDoc> & { kind: BillingDoc['kind']; lines: Line[] };


/**
 * Catalog picker: a native select (best on phones), grouped by the catalog's categories in their order (services
 * first, then products), in the dashboard's language, with the price in the document's currency when the item has one.
 */
export const CatalogPicker = ({ cfg, docCurrency, onPick, className = '' }: { cfg: BillingConfig; docCurrency: string; onPick: (c: CatalogItem) => void; className?: string }) => {
  const t = useT();
  const groups = useMemo(() => {
    const cats = catalogCategories(cfg).filter(c => c.active);
    const live = cfg.catalog.filter(c => c.active);
    const byKind = (k: CatalogKind) => cats.filter(c => c.kind === k).map(c => ({ c, list: live.filter(it => itemCategory(it, cats)?.id === c.id && itemKind(it, c) === k) }));
    // Tutoring plans and session types (read only, from other parts of the site) come last
    const linked = (cfg.linked?.categories || []).map(c => ({ c: c as CatalogCategory, list: (cfg.linked?.items || []).filter(it => it.categoryId === c.id) }));
    return [...byKind('service'), ...byKind('physical'), ...byKind('digital'), ...linked].filter(g => g.list.length);
  }, [cfg]);
  if (!groups.length) return null;
  const title = (c: CatalogItem) => (t.lang === 'bn' && c.titleAlt) || (t.lang === 'ar' && c.titleAr) || c.title;
  const price = (c: CatalogItem) => {
    const own = itemPriceIn(c, docCurrency);
    const v = own ?? c.price;
    const code = own !== undefined ? docCurrency : c.currency;
    return v ? ` — ${money(v, currencyOf(code, cfg.currencies))}${c.unit ? ` / ${c.unit}` : ''}` : '';
  };
  return (
    <div className={`relative ${className}`}>
      <Sparkles size={14} className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-fuchsia-300" />
      <select className={`${input} ps-9 font-semibold text-fuchsia-100`} value="" aria-label={t('Add from catalog')}
        onChange={e => { const c = cfg.catalog.find(x => x.id === e.target.value) || cfg.linked?.items.find(x => x.id === e.target.value); if (c) onPick(c); }}>
        <option value="">{t('Add from service catalog…')}</option>
        {groups.map(({ c, list }) => (
          <optgroup key={c.id} label={`${categoryName(c, t.lang)}${c.kind !== 'service' ? ` · ${kindLabel(c.kind, t)}` : ''}`}>
            {list.map(it => <option key={it.id} value={it.id}>{title(it)}{price(it)}</option>)}
          </optgroup>
        ))}
      </select>
    </div>
  );
};

export const DocEditor = ({ cfg, clients, initial, onClients, onDone, flash }: {
  cfg: BillingConfig; clients: Client[]; initial: Draft; onClients: (c: Client[]) => void; onDone: (d?: BillingDoc) => void; flash: Flash;
}) => {
  const t = useT();
  const [d, setD] = useState<Draft>(initial);
  const [busy, setBusy] = useState('');
  const [newClient, setNewClient] = useState(false);
  const [showPreview, setShowPreview] = useState(false);
  const [more, setMore] = useState<Record<string, boolean>>({});
  // Any edit by the owner marks the draft as changed (the defaults filled in on opening do not).
  const [touched, setTouched] = useState(false);
  useLeaveGuard(touched);
  const set = (patch: Partial<Draft>) => { setTouched(true); setD(x => ({ ...x, ...patch })); };
  const setLine = (i: number, patch: Partial<Line>) => { setTouched(true); setD(x => ({ ...x, lines: x.lines.map((l, j) => (j === i ? { ...l, ...patch } : l)) })); };
  const move = (i: number, by: number) => { const a = [...d.lines]; const [x] = a.splice(i, 1); a.splice(i + by, 0, x); set({ lines: a }); };
  const locked = !!d.status && amountsLocked({ kind: d.kind || 'invoice', status: d.status, payments: d.payments || [] });
  const cur = curOf(d.currency || cfg.defaultCurrency, cfg);
  const client = clients.find(c => c.id === d.clientId);

  const preview: BillingDoc = useMemo(() => ({
    id: d.id || 'preview', kind: d.kind, number: d.number || null, status: d.status || 'draft', clientId: d.clientId || '',
    client: client ? { name: client.name, company: client.company, phone: client.phone, email: client.email, address: client.address, country: client.country } : d.client || { name: '—' },
    currency: d.currency || cfg.defaultCurrency, alt: d.alt ?? '', print: d.print, termsAlt: d.termsAlt, issueDate: d.issueDate || null, dueDate: d.dueDate || null, project: d.project,
    lines: d.lines.filter(l => l.title), discount: d.discount || { type: 'amount', value: 0 }, tax: d.tax || cfg.tax, fx: d.fx || cfg.fx,
    showBdt: d.showBdt !== false, notes: d.notes, terms: d.terms, scope: d.scope, timeline: d.timeline, payments: d.payments || [], token: '', createdAt: '', updatedAt: '',
    packages: d.kind === 'quotation' ? d.packages?.map(p => ({ ...p, lineIds: p.lineIds.filter(id => d.lines.some(l => l.id === id && l.title)) })) : undefined,
    chosenPackage: d.chosenPackage, addons: d.addons, schedule: d.schedule, acceptance: d.acceptance,
  }), [d, client, cfg]);
  const totals = computeTotals(preview, cfg.currencies);
  const pkgTotals = packageTotals(preview, cfg.currencies);
  const setPkg = (i: number, p: Partial<Pkg>) => set({ packages: (d.packages || []).map((x, j) => (j === i ? { ...x, ...p } : x)) });
  const setStage = (i: number, p: Partial<Stage>) => set({ schedule: (d.schedule || []).map((x, j) => (j === i ? { ...x, ...p } : x)) });
  const stageSum = (d.schedule || []).reduce((s2, x) => s2 + (Number(x.percent) || 0), 0);
  const stageAmt = stageAmounts(d.schedule, totals.total);
  const foreignCodes = [...new Set([preview.currency, ...preview.lines.map(l => l.priceCurrency || preview.currency)])].filter(c => c !== 'BDT');

  /** `list`: a client list newer than this render's (a client just created in the form below). */
  const pickClient = (id: string, list: Client[] = clients) => {
    const c = list.find(x => x.id === id);
    // A new document takes the client's currency and print language (missing = the default from Billing settings).
    if (c && !d.id) { set({ clientId: id, currency: c.currency || d.currency }); changeLang(c.print || cfg.defaultPrint || 'en'); }
    else set({ clientId: id });
  };

  /** Adds a catalog item; an empty first line is replaced instead of left behind. */
  const addFromCatalog = (c: CatalogItem) => {
    const l = lineFromCatalog(c, d.currency || cfg.defaultCurrency, newLineId(), docLang(d.alt ?? ''));
    if (c.yearly) l.renewsOn = nextYear(d.issueDate || today());
    setTouched(true);
    setD(x => ({ ...x, lines: [...x.lines.filter(y => y.title.trim() || y.price), l] }));
    flash('ok', t('Added: {title}', { title: c.title }));
  };

  /** The print language now (documents from before print languages follow their old language). */
  const print = printOf({ print: d.print, alt: d.alt });
  /**
   * Switching the language also switches the default terms (unless you wrote your own): the main terms follow
   * the main language, and a bilingual document gets the second language's default terms underneath.
   */
  const changeLang = (next: PrintLang) => {
    setTouched(true);
    setD(x => {
      const was = printOf({ print: x.print, alt: x.alt });
      const mainBefore = defaultTerms(cfg, x.kind, primaryLang(was));
      const s2 = secondLang(next);
      const altBefore = secondLang(was) ? defaultTerms(cfg, x.kind, secondLang(was)!) : '';
      return {
        ...x, print: next, alt: altOfPrint(next),
        ...(!x.terms || x.terms === mainBefore ? { terms: defaultTerms(cfg, x.kind, primaryLang(next)) } : {}),
        ...(!x.termsAlt || x.termsAlt === altBefore ? { termsAlt: s2 ? defaultTerms(cfg, x.kind, s2) : undefined } : {}),
      };
    });
  };
  /** Language of the second texts typed on lines (Bangla or Arabic boxes appear for it). */
  const altLang = docLang(d.alt ?? '');
  const second = secondLang(print);
  const allOptional = d.lines.filter(l => l.title.trim()).length > 0 && d.lines.filter(l => l.title.trim()).every(l => l.optional);
  const buildScope = () => set({ scope: preview.lines.map(l => l.title).join('\n') });

  const save = async (then?: 'issue') => {
    setBusy(then === 'issue' ? 'Issuing…' : 'Saving…');
    try {
      let saved = (await billingApi<{ doc: BillingDoc }>('save', { doc: { ...d, lines: d.lines.filter(l => l.title.trim()) } })).doc;
      // Keep the stored id at once: if issuing fails, a second try updates this draft instead of creating another.
      setD(x => ({ ...x, id: saved.id, status: saved.status }));
      setTouched(false);
      if (then === 'issue') saved = (await billingApi<{ doc: BillingDoc }>('issue', { id: saved.id })).doc;
      flash('ok', then === 'issue' ? t('{number} is ready to share.', { number: saved.number || '' }) : t('Saved.'));
      onDone(saved);
    } catch (e: any) { flash('err', e.message); }
    setBusy('');
  };

  useEffect(() => {
    if (d.fx) return;
    setD(x => {
      const p = printOf({ print: x.print, alt: x.alt });
      const s2 = secondLang(p);
      return { ...x, fx: cfg.fx, tax: cfg.tax, terms: x.terms ?? defaultTerms(cfg, x.kind, primaryLang(p)), termsAlt: x.termsAlt ?? (s2 ? defaultTerms(cfg, x.kind, s2) : undefined) };
    });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const isNew = !d.id;
  const inv = d.kind === 'invoice';
  const canIssue = isNew || d.status === 'draft';
  const saveBtn = (cls = btnGhost) => <button className={cls} disabled={!!busy} onClick={() => save()}>{busy === 'Saving…' ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}{d.status && d.status !== 'draft' ? t('Save') : t('Save draft')}</button>;
  const issueBtn = canIssue && <button className={btnPrimary} disabled={!!busy} onClick={() => save('issue')}>{busy === 'Issuing…' ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} />}{d.kind === 'invoice' ? t('Issue invoice') : t('Send quotation')}</button>;
  const page = <DocumentA4 doc={preview} cfg={cfg} />;

  return (
    <div className="pb-24 2xl:pb-0">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <button className={btnGhost} onClick={() => { if (confirmLeave(touched)) onDone(); }} aria-label={t('Back')}><ArrowLeft size={14} /><span className="hidden sm:inline">{t('Back')}</span></button>
          <div className="min-w-0">
            <h1 className="font-display text-xl font-bold text-a-ink sm:text-2xl">{isNew ? (inv ? t('New invoice') : t('New quotation')) : d.number ? t('Edit {number}', { number: d.number }) : inv ? t('Edit draft invoice') : t('Edit draft quotation')}</h1>
            <p className="text-xs text-a-muted sm:text-sm">{d.status === 'draft' || isNew ? t('The number is given when you issue it, so there are never gaps.') : locked ? t('Amounts are locked because this document was issued or answered. You can still change notes, terms and the due date. To change amounts, duplicate it.') : t('Sent — changes update the client’s link.')}</p>
          </div>
        </div>
        <div className="hidden flex-wrap gap-2 sm:flex">{saveBtn()}{issueBtn}</div>
      </div>

      <div className="grid gap-6 2xl:grid-cols-[minmax(0,1fr)_460px]">
        <div className="min-w-0 space-y-5">
          <Card title={t('Client & details')}>
            <div className="grid gap-4 sm:grid-cols-3">
              <Field label={t('Client')} className="sm:col-span-2">
                <div className="flex gap-2">
                  <select className={input} value={d.clientId || ''} disabled={!!d.status && d.status !== 'draft'} onChange={e => pickClient(e.target.value)}>
                    <option value="">{t('— choose —')}</option>
                    {clients.map(c => <option key={c.id} value={c.id}>{c.company ? `${c.company} · ${c.name}` : c.name}{c.country ? ` (${c.country})` : ''}</option>)}
                  </select>
                  <button className={btnGhost} type="button" onClick={() => setNewClient(true)}><Plus size={14} />{t('New')}</button>
                </div>
              </Field>
              <Field label={t('Currency')}>
                <select className={input} value={d.currency || cfg.defaultCurrency} disabled={locked} onChange={e => set({ currency: e.target.value })}>
                  {cfg.currencies.map(c => <option key={c.code} value={c.code}>{c.code} · {c.name.en}</option>)}
                </select>
              </Field>
              <Field label={t('Project')} className="sm:col-span-2"><input className={input} value={d.project?.title || ''} onChange={e => set({ project: { ...d.project, title: e.target.value } })} placeholder={t('Website, accounts system & IP-PBX')} /></Field>
              <Field label={t('Document language')} className="sm:col-span-2" hint={t(PRINT_HINT[print])}>
                <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label={t('Document language')}>
                  {PRINT_OPTIONS.map(o => (
                    <button key={o.id} type="button" role="radio" aria-checked={print === o.id} onClick={() => changeLang(o.id)}
                      className={`rounded-lg border px-3 py-1.5 text-sm transition-colors ${print === o.id ? 'border-fuchsia-500 bg-fuchsia-500/15 font-semibold text-a-ink' : 'border-a-line text-a-muted hover:bg-a-hover'}`}>
                      {o.label}
                    </button>
                  ))}
                </div>
              </Field>
              <Field label={t('Issue date')} hint={t('Empty = the day you issue it.')}><input type="date" className={input} value={d.issueDate || ''} disabled={!!d.status && d.status !== 'draft'} onChange={e => set({ issueDate: e.target.value || null })} /></Field>
              <Field label={d.kind === 'invoice' ? t('Due date') : t('Valid until')} hint={t('Empty = {n} days after issue.', { n: d.kind === 'invoice' ? cfg.dueDays : cfg.validDays })}><input type="date" className={input} value={d.dueDate || ''} onChange={e => set({ dueDate: e.target.value || null })} /></Field>
              <div className="grid grid-cols-2 gap-4 sm:col-span-1 sm:grid-cols-1">
                <Field label={t('Reference')}><input className={input} value={d.project?.ref || ''} onChange={e => set({ project: { ...d.project, ref: e.target.value } })} placeholder={t('PO / order no.')} /></Field>
              </div>
              <Field label={t('Period')}><input className={input} value={d.project?.period || ''} onChange={e => set({ project: { ...d.project, period: e.target.value } })} placeholder="Dec 2026 – Jan 2027" /></Field>
            </div>
            {newClient && <div className="mt-5 rounded-xl border border-fuchsia-500/30 bg-fuchsia-500/5 p-4"><ClientForm flash={flash} onCancel={() => setNewClient(false)} onSaved={(c, all) => { onClients(all); pickClient(c.id, all); setNewClient(false); }} /></div>}
          </Card>

          <Card title={t('Items')} hint={locked ? t('Locked: this document was issued or answered.') : t('Pick services from your catalog, or type your own. Original price + your price shows the discount struck through.')}>
            {!locked && <CatalogPicker cfg={cfg} docCurrency={cur.code} onPick={addFromCatalog} className="mb-4" />}
            <div className="space-y-3">
              {d.lines.map((l, i) => {
                // A promo code's discount line: worked out on the server, so it is shown, not edited (remove it to change it)
                if (l.promo) {
                  const pc = totals.lines[preview.lines.indexOf(l)];
                  return (
                    <div key={l.id} className="flex flex-wrap items-center gap-3 rounded-xl border border-fuchsia-500/40 bg-fuchsia-500/5 p-3">
                      <Tag size={16} className="text-fuchsia-500" />
                      <div className="min-w-0 flex-1"><div className="truncate text-sm font-semibold text-a-ink">{l.title}</div><div className="text-xs text-a-muted">{t('Promo code discount')}</div></div>
                      <div className="font-bold tabular-nums text-rose-600" dir="ltr">{money(pc ? pc.amount : l.price, cur)}</div>
                      {!locked && <button className="rounded p-1.5 text-a-muted hover:bg-a-hover hover:text-red-300" onClick={() => set({ lines: d.lines.filter((_, j) => j !== i) })} aria-label={t('Remove')}><Trash2 size={14} /></button>}
                    </div>
                  );
                }
                const lc = curOf(l.priceCurrency || cur.code, cfg);
                const showList = l.listPrice !== undefined;
                const calc = totals.lines[preview.lines.indexOf(l)];
                const open = !!more[l.id];
                return (
                  <div key={l.id} className="rounded-xl border border-a-line bg-a-soft p-3">
                    <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_300px]">
                      <div className="space-y-2">
                        <input className={input} placeholder={t('Item (English)')} value={l.title} disabled={locked} onChange={e => setLine(i, { title: e.target.value })} />
                        {altLang !== 'en' && <input className={input} placeholder={altLang === 'ar' ? 'اسم البند بالعربية (printed)' : 'বাংলায় নাম (ডকুমেন্টে ছাপা হবে)'} dir={altLang === 'ar' ? 'rtl' : undefined} value={l.titleAlt || ''} disabled={locked} onChange={e => setLine(i, { titleAlt: e.target.value })} />}
                      </div>
                      <div className="grid grid-cols-[64px_minmax(0,1fr)_minmax(0,1.4fr)] gap-2">
                        <div><label className={label}>{t('Qty')}</label><input className={`${input} text-right`} inputMode="decimal" value={String(l.qty)} disabled={locked} onChange={e => setLine(i, { qty: Number(e.target.value.replace(/[^\d.]/g, '')) || 0 })} /></div>
                        <div><label className={label}>{t('Unit')}</label><input className={input} list="bill-units" placeholder="—" value={l.unit || ''} disabled={locked} onChange={e => setLine(i, { unit: e.target.value || undefined })} /></div>
                        <div>
                          <label className={label}>{t('Price ({code})', { code: lc.code })}</label>
                          {locked ? <div className="py-2 text-right text-sm">{money(l.price, lc)}</div> : <MoneyInput value={l.price} currency={lc} onChange={v => setLine(i, { price: v ?? 0 })} placeholder={t('0 = free')} />}
                        </div>
                      </div>
                    </div>
                    {!locked && <div className="mt-2 flex flex-wrap items-center gap-2 text-sm">
                      {calc && <span className="text-xs text-a-muted">= <b className={calc.included ? 'text-a-ink-2' : 'text-a-faint line-through'}>{money(calc.amount, cur)}</b>{calc.converted ? ` (${t('converted')})` : ''}{l.optional ? ` · ${t('optional')}` : ''}{!calc.included && !l.optional ? ` · ${t('not in this package')}` : ''}</span>}
                      <button className="ml-auto inline-flex items-center gap-1 rounded px-2 py-1 text-xs text-a-ink-2 hover:bg-a-hover" onClick={() => setMore({ ...more, [l.id]: !open })}>{t('More')}<ChevronDown size={13} className={open ? 'rotate-180' : ''} /></button>
                      <button className="rounded p-1.5 text-a-muted hover:bg-a-hover disabled:opacity-30" disabled={i === 0} onClick={() => move(i, -1)} aria-label={t('Up')}><ArrowUp size={14} /></button>
                      <button className="rounded p-1.5 text-a-muted hover:bg-a-hover disabled:opacity-30" disabled={i === d.lines.length - 1} onClick={() => move(i, 1)} aria-label={t('Down')}><ArrowDown size={14} /></button>
                      <button className="rounded p-1.5 text-a-muted hover:bg-a-hover" onClick={() => set({ lines: [...d.lines.slice(0, i + 1), { ...l, id: newLineId() }, ...d.lines.slice(i + 1)] })} aria-label={t('Duplicate')}><Copy size={14} /></button>
                      <button className="rounded p-1.5 text-a-muted hover:bg-a-hover hover:text-red-300" onClick={() => set({ lines: d.lines.filter((_, j) => j !== i) })} aria-label={t('Remove')}><Trash2 size={14} /></button>
                    </div>}
                    {!locked && open && <div className="mt-3 space-y-3 border-t border-a-line pt-3">
                      <div className="grid gap-3 md:grid-cols-2">
                        <input className={input} placeholder={t('Detail in English (optional)')} value={l.detail || ''} onChange={e => setLine(i, { detail: e.target.value })} />
                        {altLang !== 'en' && <input className={input} dir={altLang === 'ar' ? 'rtl' : undefined} placeholder={altLang === 'ar' ? 'التفاصيل بالعربية' : 'বিস্তারিত (বাংলায়)'} value={l.detailAlt || ''} onChange={e => setLine(i, { detailAlt: e.target.value })} />}
                        <input className={input} placeholder={t('Tag: Website, Hosting…')} value={l.category || ''} onChange={e => setLine(i, { category: e.target.value })} />
                        <select className={input} value={l.priceCurrency && l.priceCurrency !== cur.code ? l.priceCurrency : ''} onChange={e => setLine(i, { priceCurrency: e.target.value || undefined, cardPurchase: e.target.value ? l.cardPurchase : false })}>
                          <option value="">{t('Priced in {code}', { code: cur.code })}</option>
                          {cfg.currencies.filter(c => c.code !== cur.code).map(c => <option key={c.code} value={c.code}>{t('Priced in {code} (converted)', { code: c.code })}</option>)}
                        </select>
                        <label className="flex items-center gap-2 text-xs text-a-muted">{t('Renews on')}<input type="date" className={input} value={l.renewsOn || ''} onChange={e => setLine(i, { renewsOn: e.target.value || undefined })} /></label>
                      </div>
                      <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
                        <Toggle checked={showList} onChange={on => setLine(i, { listPrice: on ? Math.max(l.price, 1) : undefined })}>{t('Show original price (discount)')}</Toggle>
                        {showList && <div className="flex items-center gap-2"><span className="text-a-muted">{t('Original')}</span><MoneyInput className="w-36" value={l.listPrice} currency={lc} onChange={v => setLine(i, { listPrice: v })} /></div>}
                        {l.priceCurrency && l.priceCurrency !== cur.code && <Toggle checked={!!l.cardPurchase} onChange={cardPurchase => setLine(i, { cardPurchase })}>{t('Bought with my card (+ bank card fee)')}</Toggle>}
                        <Toggle checked={!!l.upfront} onChange={upfront => setLine(i, { upfront: upfront || undefined })}>{t('Pay in advance (hosting, domain, licences…)')}</Toggle>
                        <Toggle checked={!!l.optional} onChange={optional => setLine(i, { optional: optional || undefined })}>{t('Optional: the client decides (not in the total until chosen)')}</Toggle>
                        {l.optional && <Toggle checked={!!d.addons?.includes(l.id)} onChange={on => set({ addons: on ? [...(d.addons || []), l.id] : (d.addons || []).filter(x => x !== l.id) })}>{t('Client chose it (counts in the total)')}</Toggle>}
                      </div>
                    </div>}
                  </div>
                );
              })}
              {allOptional && <p className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-sm text-amber-200">{t('Every item is marked optional, so nothing is required. Turn “Optional” off on the items the client must take.')}</p>}
              {!locked && <div className="flex flex-wrap items-start justify-between gap-3">
                <button className={btnGhost} onClick={() => set({ lines: [...d.lines, blankLine()] })}><Plus size={14} />{t('Add your own item')}</button>
                <PromoApply doc={{ currency: cur.code, alt: d.alt ?? '', fx: d.fx || cfg.fx, lines: d.lines, packages: d.packages, chosenPackage: d.chosenPackage, addons: d.addons }}
                  onLine={line => { set({ lines: [...d.lines.filter(x => x.promo !== line.promo), line] }); flash('ok', t('Discount added: {title}', { title: line.title })); }} />
              </div>}
              <datalist id="bill-units">{['month', 'year', 'page', 'extension', 'set', 'mailbox', 'design', 'visit', 'hour'].map(u => <option key={u} value={u} />)}</datalist>
            </div>
          </Card>

          <Card title={t('Scope of work & timeline')} hint={t('Printed under the items. Clients see exactly what they get and when — the most convincing part of a quotation.')}>
            <div className="grid gap-4 md:grid-cols-2">
              <Field label={t('Scope of work (one point per line)')}>
                <textarea rows={6} className={input} value={d.scope || ''} onChange={e => set({ scope: e.target.value })} placeholder={'Bilingual website with admin panel\nAccounts & fee management\nIP-PBX with 10 extensions'} />
                {preview.lines.length > 0 && <button className="mt-2 text-xs font-semibold text-fuchsia-300 hover:underline" onClick={buildScope}>{t('Fill from the items')}</button>}
              </Field>
              <Field label={t('Timeline (one step per line: “Step: when”)')}>
                <textarea rows={6} className={input} value={d.timeline || ''} onChange={e => set({ timeline: e.target.value })} placeholder={'Design approval: Week 2\nHandover: Week 6'} />
                <button className="mt-2 text-xs font-semibold text-fuchsia-300 hover:underline" onClick={() => set({ timeline: PLAN_TEMPLATE })}>{t('Use the standard 6-week plan')}</button>
              </Field>
            </div>
          </Card>

          {d.kind === 'quotation' && !locked && (
            <Card title={t('Packages (Basic / Standard / Premium)')} hint={t('Optional. Lines you tick in no package are part of every package. The client picks one on the quotation link; the invoice then gets that package.')}>
              {!d.packages?.length ? (
                <button className={btnGhost} onClick={() => set({ packages: [
                  { id: 'basic', name: 'Basic', nameAlt: 'বেসিক', lineIds: [] },
                  { id: 'standard', name: 'Standard', nameAlt: 'স্ট্যান্ডার্ড', lineIds: [], recommended: true },
                  { id: 'premium', name: 'Premium', nameAlt: 'প্রিমিয়াম', lineIds: [] },
                ] })}><Plus size={14} />{t('Offer packages')}</button>
              ) : (
                <div className="space-y-4">
                  <div className="grid gap-3 lg:grid-cols-3">
                    {d.packages.map((p, i) => {
                      const tot = pkgTotals.find(x => x.pkg.id === p.id)?.total;
                      return (
                        <div key={p.id} className={`rounded-xl border p-3 ${p.recommended ? 'border-fuchsia-500/50 bg-fuchsia-500/5' : 'border-a-line'}`}>
                          <div className="grid grid-cols-2 gap-2">
                            <input className={input} value={p.name} onChange={e => setPkg(i, { name: e.target.value })} placeholder={t('Name')} />
                            <input className={input} value={p.nameAlt || ''} onChange={e => setPkg(i, { nameAlt: e.target.value })} placeholder="বাংলা নাম" />
                          </div>
                          <input className={`${input} mt-2`} value={p.note || ''} onChange={e => setPkg(i, { note: e.target.value })} placeholder={t('One line, e.g. Best for most madrasas')} />
                          <div className="mt-2 max-h-56 space-y-1 overflow-y-auto">
                            {d.lines.filter(l => l.title && !l.optional).map(l => (
                              <label key={l.id} className="flex items-start gap-2 text-sm text-a-ink-2">
                                <input type="checkbox" className="mt-1" checked={p.lineIds.includes(l.id)} onChange={e => setPkg(i, { lineIds: e.target.checked ? [...p.lineIds, l.id] : p.lineIds.filter(x => x !== l.id) })} />{l.title}
                              </label>
                            ))}
                          </div>
                          <div className="mt-2 flex items-center justify-between text-sm">
                            <label className="flex items-center gap-2 text-a-ink-2"><input type="radio" name="rec" checked={!!p.recommended} onChange={() => set({ packages: d.packages!.map((x, j) => ({ ...x, recommended: j === i || undefined })) })} />{t('Recommended')}</label>
                            <b className="text-a-ink">{tot !== undefined && p.lineIds.length ? money(tot, cur) : '—'}</b>
                          </div>
                          <button className="mt-1 text-xs text-a-muted hover:text-red-300" onClick={() => set({ packages: d.packages!.filter((_, j) => j !== i) })}>{t('Remove package')}</button>
                        </div>
                      );
                    })}
                  </div>
                  <div className="flex flex-wrap items-center gap-3 text-sm">
                    <span className="text-a-muted">{t('Total shown for')}</span>
                    <select className={`${input} w-auto`} value={d.chosenPackage || ''} onChange={e => set({ chosenPackage: e.target.value || undefined })}>
                      <option value="">{t('the recommended package')}</option>
                      {d.packages.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
                    </select>
                    {d.packages.length < 4 && <button className={btnGhost} onClick={() => set({ packages: [...d.packages!, { id: `p${Date.now().toString(36)}`, name: 'Package', lineIds: [] }] })}><Plus size={14} />{t('Package')}</button>}
                    <button className="text-xs text-a-muted hover:text-red-300" onClick={() => set({ packages: undefined, chosenPackage: undefined })}>{t('No packages')}</button>
                  </div>
                </div>
              )}
            </Card>
          )}

          <Card title={t('Payment schedule (installments)')} hint={t('Optional. Printed as a table; on the invoice each stage shows Paid or Due now, and the pay steps ask for the stage that is due.')}>
            {!d.schedule?.length ? (
              <div className="flex flex-wrap gap-2">
                <button className={btnGhost} onClick={() => set({ schedule: PLAN_50_30_20.map(x => ({ ...x })) })}><Plus size={14} />{t('50 / 30 / 20 plan')}</button>
                <button className={btnGhost} onClick={() => set({ schedule: [{ id: 's1', label: 'Advance', labelAlt: 'অগ্রিম', percent: 50, when: 'On confirmation' }, { id: 's2', label: 'On handover', labelAlt: 'হস্তান্তরের সময়', percent: 50, when: 'On delivery' }] })}><Plus size={14} />{t('50 / 50 plan')}</button>
              </div>
            ) : (
              <div className="space-y-2">
                {d.schedule.map((x, i) => (
                  <div key={x.id} className="grid grid-cols-[minmax(0,1fr)_70px] gap-2 rounded-xl border border-a-line p-2 md:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_70px_minmax(0,0.8fr)_120px_32px]">
                    <input className={input} value={x.label} onChange={e => setStage(i, { label: e.target.value })} placeholder={t('Stage')} />
                    <input className={`${input} text-right md:order-3`} inputMode="decimal" value={String(x.percent)} onChange={e => setStage(i, { percent: Number(e.target.value.replace(/[^\d.]/g, '')) || 0 })} aria-label={t('Percent')} />
                    <input className={`${input} md:order-2`} value={x.labelAlt || ''} onChange={e => setStage(i, { labelAlt: e.target.value })} placeholder="বাংলায়" />
                    <input className={`${input} md:order-4`} value={x.when || ''} onChange={e => setStage(i, { when: e.target.value })} placeholder={t('When')} />
                    <div className="self-center text-right text-sm text-a-ink-2 md:order-5">{money(stageAmt[i] || 0, cur)}</div>
                    <button className="self-center rounded p-1.5 text-a-muted hover:bg-a-hover hover:text-red-300 md:order-6" onClick={() => set({ schedule: d.schedule!.filter((_, j) => j !== i) })} aria-label={t('Remove')}><Trash2 size={14} /></button>
                  </div>
                ))}
                <div className="flex flex-wrap items-center gap-3">
                  <button className={btnGhost} onClick={() => set({ schedule: [...d.schedule!, { id: `s${Date.now().toString(36)}`, label: '', percent: Math.max(0, 100 - stageSum) }] })}><Plus size={14} />{t('Stage')}</button>
                  <span className={`text-sm ${stageSum === 100 ? 'text-emerald-300' : 'text-amber-300'}`}>{t('{n}% of the total', { n: stageSum })}{stageSum !== 100 ? ` — ${t('should add up to 100%')}` : ''}</span>
                  <button className="ml-auto text-xs text-a-muted hover:text-red-300" onClick={() => set({ schedule: undefined })}>{t('No schedule')}</button>
                </div>
              </div>
            )}
          </Card>

          <Card title={t('Rates, discount & tax')}>
            <div className="grid gap-4 sm:grid-cols-3">
              {foreignCodes.map(code => (
                <Field key={code} label={`1 ${code} = ? BDT`} hint={t('Bank card selling rate on the purchase day.')}>
                  <input className={`${input} text-right`} inputMode="decimal" disabled={locked} value={String(d.fx?.rates?.[code] ?? cfg.fx.rates[code] ?? '')}
                    onChange={e => set({ fx: { ...(d.fx || cfg.fx), rates: { ...(d.fx || cfg.fx).rates, [code]: Number(e.target.value.replace(/[^\d.]/g, '')) || 0 } } })} />
                </Field>
              ))}
              {preview.lines.some(l => l.cardPurchase) && <Field label={t('Bank card fee %')} hint={t('Added on lines bought with your card.')}><input className={`${input} text-right`} inputMode="decimal" disabled={locked} value={String(d.fx?.cardFeePct ?? cfg.fx.cardFeePct)} onChange={e => set({ fx: { ...(d.fx || cfg.fx), cardFeePct: Number(e.target.value.replace(/[^\d.]/g, '')) || 0 } })} /></Field>}
              {foreignCodes.length > 0 && <Field label={t('Rate note (printed)')}><input className={input} disabled={locked} value={d.fx?.note ?? cfg.fx.note ?? ''} onChange={e => set({ fx: { ...(d.fx || cfg.fx), note: e.target.value } })} placeholder="Islami Bank card rate, 26 Nov 2026" /></Field>}
              <Field label={t('Extra discount on the total')}>
                <div className="flex gap-2">
                  <select className={`${input} w-24`} disabled={locked} value={d.discount?.type || 'amount'} onChange={e => set({ discount: { type: e.target.value as 'amount' | 'percent', value: 0 } })}><option value="amount">{cur.code}</option><option value="percent">%</option></select>
                  {(d.discount?.type || 'amount') === 'percent'
                    ? <input className={`${input} text-right`} inputMode="decimal" disabled={locked} value={String(d.discount?.value || '')} onChange={e => set({ discount: { type: 'percent', value: Number(e.target.value.replace(/[^\d.]/g, '')) || 0 } })} />
                    : <MoneyInput value={d.discount?.value || undefined} currency={cur} onChange={v => set({ discount: { type: 'amount', value: v || 0 } })} />}
                </div>
              </Field>
              <Field label={t('Tax %')}><input className={`${input} text-right`} inputMode="decimal" disabled={locked} value={String(d.tax?.rate ?? cfg.tax.rate)} onChange={e => set({ tax: { ...(d.tax || cfg.tax), rate: Number(e.target.value.replace(/[^\d.]/g, '')) || 0 } })} /></Field>
              <Field label={t('Tax label')}><input className={input} disabled={locked} value={d.tax?.label ?? cfg.tax.label} onChange={e => set({ tax: { ...(d.tax || cfg.tax), label: e.target.value } })} /></Field>
            </div>
            {cur.code !== 'BDT' && <div className="mt-4"><Toggle checked={d.showBdt !== false} onChange={showBdt => set({ showBdt })}>{t('Show the total in BDT too')}</Toggle></div>}
            {totals.missingRates.length > 0 && <p className="mt-3 text-sm text-amber-300">{t('Add the rate for {codes} to calculate the total.', { codes: totals.missingRates.join(', ') })}</p>}
          </Card>

          <Card title={t('Terms & notes (printed)')}>
            <div className="grid gap-4 md:grid-cols-2">
              <Field label={t('Terms')}><textarea rows={4} className={input} value={d.terms || ''} onChange={e => set({ terms: e.target.value })} /></Field>
              {second && <Field label={second === 'ar' ? t('Terms in Arabic (printed under the English)') : t('Terms in Bangla (printed under the English)')}><textarea rows={4} className={input} dir={second === 'ar' ? 'rtl' : undefined} value={d.termsAlt || ''} onChange={e => set({ termsAlt: e.target.value })} /></Field>}
              <Field label={t('Note to the client')}><textarea rows={4} className={input} value={d.notes || ''} onChange={e => set({ notes: e.target.value })} /></Field>
            </div>
          </Card>

          {/* Phones and tablets: the preview opens on demand under the form */}
          <div className="2xl:hidden">
            <button className={`${btnGhost} w-full justify-center`} onClick={() => setShowPreview(v => !v)}><Eye size={14} />{showPreview ? t('Hide preview') : t('Preview the document')}</button>
            {showPreview && <div className="mt-3 rounded-xl bg-[#e9e4f5] p-2 sm:p-4"><FitA4>{page}</FitA4></div>}
          </div>
        </div>

        <div className="hidden 2xl:sticky 2xl:top-20 2xl:block 2xl:self-start">
          <div className="mb-3 flex items-center justify-between text-sm">
            <span className="text-a-muted">{t('Live preview')}</span>
            <b className="text-a-ink">{money(totals.total, cur)}</b>
          </div>
          <div className="max-h-[calc(100vh-7rem)] overflow-y-auto rounded-xl bg-[#e9e4f5] p-3"><FitA4>{page}</FitA4></div>
        </div>
      </div>

      {/* Phones: total and the two actions stay at the bottom of the screen */}
      <div className="fixed inset-x-0 bottom-0 z-50 border-t border-a-line bg-a-topbar px-4 py-3 backdrop-blur sm:hidden" style={{ paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))' }}>
        <div className="mb-2 flex items-center justify-between text-sm"><span className="text-a-muted">{t('Total')}</span><b className="text-a-ink">{money(totals.total, cur)}</b></div>
        <div className="flex gap-2 [&>button]:flex-1 [&>button]:justify-center">{saveBtn()}{issueBtn}</div>
      </div>
    </div>
  );
};
