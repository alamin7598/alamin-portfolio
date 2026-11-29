import React, { useCallback, useEffect, useMemo, useState } from 'react';
import qrcode from 'qrcode-generator';
import { Check, Copy, Download, Loader2, Pencil, Plus, Save, Shuffle, Tag, Trash2, X } from 'lucide-react';
import { categoryName, currencyOf, money, type BillingDoc, type CatalogCategory, type Line } from '../../../shared/billing';
import { PROMO_PARAM, promoState, promoValueText, type Promo, type PromoScope } from '../../../shared/promo';
import type { Bi } from '../../../shared/appointments';
import { adminApi } from '../api';
import { useT } from '../i18n';
import { useLeaveGuard } from '../leaveGuard';
import { Card, Empty, Field, PageHead, Pill, Toggle, btnGhost, btnPrimary, input } from '../ui';
import { MoneyInput, type Flash } from '../billing/shared';
import { fmtDay, useBillingConfig } from './shared';

type ListData = {
  promos: Promo[]; today: string; currencies: string[]; categories: CatalogCategory[];
  items: { id: string; title: string; titleAlt?: string; titleAr?: string; categoryId?: string; active: boolean }[];
  types: { id: string; title: Bi; price: number; active: boolean }[];
};
type Form = {
  id?: string; code: string; kind: 'percent' | 'fixed'; percent: string; amounts: Record<string, number | undefined>;
  validFrom: string; validTo: string; maxUses: string; scope: PromoScope; categoryIds: string[]; itemIds: string[]; typeIds: string[];
  label: { en: string; bn: string; ar: string }; note: string; active: boolean;
};
const blank = (): Form => ({ code: '', kind: 'percent', percent: '10', amounts: {}, validFrom: '', validTo: '', maxUses: '', scope: 'all', categoryIds: [], itemIds: [], typeIds: [], label: { en: '', bn: '', ar: '' }, note: '', active: true });
const toForm = (p: Promo): Form => ({
  id: p.id, code: p.code, kind: p.kind, percent: String(p.percent ?? ''), amounts: { ...(p.amounts || {}) }, validFrom: p.validFrom || '', validTo: p.validTo || '',
  maxUses: p.maxUses ? String(p.maxUses) : '', scope: p.scope, categoryIds: p.categoryIds || [], itemIds: p.itemIds || [], typeIds: p.typeIds || [],
  label: { en: p.label?.en || '', bn: p.label?.bn || '', ar: p.label?.ar || '' }, note: p.note || '', active: p.active,
});
const randomCode = () => Array.from({ length: 8 }, () => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[Math.floor(Math.random() * 32)]).join('');

const STATE: Record<ReturnType<typeof promoState>, { label: string; tone: 'green' | 'slate' | 'amber' | 'red' }> = {
  live: { label: 'Live', tone: 'green' }, inactive: { label: 'Off', tone: 'slate' }, notStarted: { label: 'Not started', tone: 'amber' }, expired: { label: 'Expired', tone: 'slate' }, usedUp: { label: 'Used up', tone: 'red' },
};
const SCOPE_LABEL: Record<PromoScope, string> = { all: 'Everything (invoices and bookings)', categories: 'Some catalog categories', items: 'Some catalog items', bookings: 'Bookings (session types)' };

/** A QR code (as an image) for a link, to print on flyers. */
const qrDataUrl = (text: string) => { const q = qrcode(0, 'M'); q.addData(text); q.make(); return q.createDataURL(5, 2); };

const CopyLink = ({ url, label }: { url: string; label: string }) => {
  const t = useT();
  const [done, setDone] = useState(false);
  return (
    <button type="button" className={`${btnGhost} !h-8 !px-3 !text-xs`} onClick={async () => { try { await navigator.clipboard.writeText(url); setDone(true); setTimeout(() => setDone(false), 1800); } catch { window.prompt(t('Copy this link:'), url); } }}>
      {done ? <Check size={13} /> : <Copy size={13} />}{done ? t('Copied') : label}
    </button>
  );
};

/** The add / change form: code, percent or amount per currency, dates, limit, what it applies to, labels. */
const PromoForm = ({ form, set, data, cfgCurrencies, busy, onSave, onCancel }: {
  form: Form; set: (p: Partial<Form>) => void; data: ListData; cfgCurrencies: ReturnType<typeof currencyOf>[]; busy: boolean; onSave: () => void; onCancel: () => void;
}) => {
  const t = useT();
  const toggle = (k: 'categoryIds' | 'itemIds' | 'typeIds', id: string) => set({ [k]: form[k].includes(id) ? form[k].filter(x => x !== id) : [...form[k], id] } as Partial<Form>);
  const lang = t.lang;
  const box = 'flex items-center gap-2 rounded-lg border border-a-line px-3 py-2 text-sm hover:bg-a-hover';
  return (
    <form className="space-y-5" onSubmit={e => { e.preventDefault(); onSave(); }}>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Field label={t('Code')} hint={t('Letters, digits and dashes. People type it, or it comes in a link.')}>
          <div className="flex gap-2">
            <input className={`${input} font-mono uppercase`} aria-label={t('Code')} dir="ltr" required maxLength={32} value={form.code} onChange={e => set({ code: e.target.value.toUpperCase().replace(/[^A-Z0-9-]/g, '') })} placeholder="EID-2026" />
            <button type="button" className={btnGhost} onClick={() => set({ code: randomCode() })} aria-label={t('Make a random code')} title={t('Make a random code')}><Shuffle size={14} /></button>
          </div>
        </Field>
        <Field label={t('Discount')}>
          <div className="flex gap-1.5" role="radiogroup" aria-label={t('Discount')}>
            {(['percent', 'fixed'] as const).map(k => <button key={k} type="button" role="radio" aria-checked={form.kind === k} onClick={() => set({ kind: k })} className={`flex-1 rounded-lg border px-3 py-2 text-sm ${form.kind === k ? 'border-fuchsia-500 bg-fuchsia-500/15 font-semibold text-a-ink' : 'border-a-line text-a-muted hover:bg-a-hover'}`}>{k === 'percent' ? t('Percent off') : t('Amount off')}</button>)}
          </div>
        </Field>
        <Field label={t('Valid from')} hint={t('Empty = from today.')}><input type="date" dir="ltr" className={input} value={form.validFrom} max={form.validTo || undefined} onChange={e => set({ validFrom: e.target.value })} /></Field>
        <Field label={t('Valid until')} hint={t('Empty = no end date. The last day counts.')}><input type="date" dir="ltr" className={input} value={form.validTo} min={form.validFrom || undefined} onChange={e => set({ validTo: e.target.value })} /></Field>
      </div>
      {form.kind === 'percent' ? (
        <Field label={t('Percent off')} className="max-w-xs"><div className="relative"><input className={`${input} pe-9 text-end`} inputMode="decimal" dir="ltr" value={form.percent} onChange={e => set({ percent: e.target.value.replace(/[^\d.]/g, '') })} /><span className="pointer-events-none absolute end-3 top-1/2 -translate-y-1/2 text-a-muted">%</span></div></Field>
      ) : (
        <fieldset>
          <legend className="mb-1.5 text-sm font-semibold text-a-ink-2">{t('Amount off, per currency')}</legend>
          <p className="mb-2 text-xs text-a-faint">{t('A document in a currency without an amount here cannot use the code.')}</p>
          <div className="grid gap-2 sm:grid-cols-3">
            {cfgCurrencies.map(c => <label key={c.code} className="block text-xs font-bold text-a-ink-2">{c.code}<MoneyInput value={form.amounts[c.code]} currency={c} onChange={v => set({ amounts: { ...form.amounts, [c.code]: v } })} /></label>)}
          </div>
        </fieldset>
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t('Applies to')}>
          <select className={input} value={form.scope} onChange={e => set({ scope: e.target.value as PromoScope })}>{(Object.keys(SCOPE_LABEL) as PromoScope[]).map(s => <option key={s} value={s}>{t(SCOPE_LABEL[s])}</option>)}</select>
        </Field>
        <Field label={t('How many times it can be used')} hint={t('Empty = no limit. Bookings and issued invoices count.')}><input className={input} inputMode="numeric" dir="ltr" value={form.maxUses} onChange={e => set({ maxUses: e.target.value.replace(/\D/g, '') })} placeholder="∞" /></Field>
      </div>
      {form.scope === 'categories' && (
        <fieldset><legend className="mb-1.5 text-sm font-semibold text-a-ink-2">{t('Categories')}</legend>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">{data.categories.map(c => <label key={c.id} className={box}><input type="checkbox" checked={form.categoryIds.includes(c.id)} onChange={() => toggle('categoryIds', c.id)} />{categoryName(c, lang)}<span className="ms-auto text-xs text-a-faint">{c.kind === 'product' ? t('Product') : t('Service')}</span></label>)}</div>
        </fieldset>
      )}
      {form.scope === 'items' && (
        <fieldset><legend className="mb-1.5 text-sm font-semibold text-a-ink-2">{t('Items')}</legend>
          <div className="max-h-72 space-y-3 overflow-y-auto rounded-xl border border-a-line p-3">
            {data.categories.map(c => { const list = data.items.filter(it => it.categoryId === c.id); return list.length ? (
              <div key={c.id}><div className="mb-1 text-xs font-bold uppercase tracking-wider text-a-faint">{categoryName(c, lang)}</div>
                <div className="grid gap-1.5 sm:grid-cols-2">{list.map(it => <label key={it.id} className={box}><input type="checkbox" checked={form.itemIds.includes(it.id)} onChange={() => toggle('itemIds', it.id)} /><span className={it.active ? '' : 'text-a-faint line-through'}>{(lang === 'bn' && it.titleAlt) || (lang === 'ar' && it.titleAr) || it.title}</span></label>)}</div>
              </div>) : null; })}
          </div>
        </fieldset>
      )}
      {form.scope === 'bookings' && (
        <fieldset><legend className="mb-1.5 text-sm font-semibold text-a-ink-2">{t('Session types')}</legend>
          <p className="mb-2 text-xs text-a-faint">{t('Tick none for every paid session. Free sessions never need a code.')}</p>
          <div className="grid gap-2 sm:grid-cols-2">{data.types.filter(x => x.price > 0).map(x => <label key={x.id} className={box}><input type="checkbox" checked={form.typeIds.includes(x.id)} onChange={() => toggle('typeIds', x.id)} /><span className={x.active ? '' : 'text-a-faint line-through'}>{(lang !== 'en' && x.title[lang]) || x.title.en}</span><span className="ms-auto text-xs text-a-faint" dir="ltr">৳{x.price}</span></label>)}</div>
        </fieldset>
      )}
      <fieldset>
        <legend className="mb-1.5 text-sm font-semibold text-a-ink-2">{t('Label visitors see (optional)')}</legend>
        <div className="grid gap-2 sm:grid-cols-3">
          <input className={input} aria-label={`${t('Label visitors see (optional)')} — English`} placeholder="Eid offer" maxLength={60} value={form.label.en} onChange={e => set({ label: { ...form.label, en: e.target.value } })} />
          <input className={input} aria-label={`${t('Label visitors see (optional)')} — বাংলা`} lang="bn" placeholder="ঈদ অফার" maxLength={60} value={form.label.bn} onChange={e => set({ label: { ...form.label, bn: e.target.value } })} />
          <input className={input} aria-label={`${t('Label visitors see (optional)')} — العربية`} lang="ar" dir="rtl" placeholder="عرض العيد" maxLength={60} value={form.label.ar} onChange={e => set({ label: { ...form.label, ar: e.target.value } })} />
        </div>
      </fieldset>
      <Field label={t('Note (only you see it)')}><input className={input} maxLength={300} value={form.note} onChange={e => set({ note: e.target.value })} placeholder={t('Where it was shared, who it is for …')} /></Field>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Toggle checked={form.active} onChange={active => set({ active })}>{t('Active')}</Toggle>
        <div className="flex gap-2">
          <button type="button" className={btnGhost} onClick={onCancel}><X size={14} />{t('Cancel')}</button>
          <button type="submit" className={btnPrimary} disabled={busy}>{busy ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}{t('Save code')}</button>
        </div>
      </div>
    </form>
  );
};

/**
 * Dashboard → Money → Promo codes: money off on invoices (as a discount line) and bookings (worked out on the server
 * when the guest books). Each code shows its state, uses and what it gave, with share links and a QR code.
 */
export const PromosPage = ({ flash }: { flash: Flash }) => {
  const t = useT();
  const [cfg] = useBillingConfig();
  const [data, setData] = useState<ListData | null>(null);
  const [form, setForm] = useState<Form | null>(null);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState('');
  const [qr, setQr] = useState<string | null>(null);
  useLeaveGuard(dirty);

  const load = useCallback(async () => { try { setData(await adminApi<ListData>('promo_list')); } catch (e: any) { flash('err', e.message); } }, [flash]);
  useEffect(() => { load(); }, [load]);
  const set = (p: Partial<Form>) => { setDirty(true); setForm(f => (f ? { ...f, ...p } : f)); };
  const currencies = useMemo(() => (cfg ? cfg.currencies : []), [cfg]);

  if (!data || !cfg) return <div className="flex justify-center py-24"><Loader2 className="animate-spin text-fuchsia-400" /></div>;
  const origin = window.location.origin;
  const fmt = (minor: number, code: string) => money(minor, currencyOf(code, cfg.currencies));
  const catName = (id: string) => { const c = data.categories.find(x => x.id === id); return c ? categoryName(c, t.lang) : id; };
  const typeName = (id: string) => { const x = data.types.find(y => y.id === id); return x ? (t.lang !== 'en' && x.title[t.lang]) || x.title.en : id; };
  const scopeText = (p: Promo) => p.scope === 'all' ? t('Everything') : p.scope === 'categories' ? `${t('Categories')}: ${(p.categoryIds || []).map(catName).join(', ')}`
    : p.scope === 'items' ? t('{n} catalog items', { n: p.itemIds?.length || 0 }) : p.typeIds?.length ? `${t('Bookings')}: ${p.typeIds.map(typeName).join(', ')}` : t('Every paid booking');

  const save = async () => {
    if (!form) return;
    setBusy('save');
    try {
      await adminApi('promo_save', { promo: { ...form, percent: Number(form.percent), maxUses: form.maxUses ? Number(form.maxUses) : undefined, amounts: Object.fromEntries(Object.entries(form.amounts).filter(([, v]) => v)) } });
      flash('ok', t('Promo code {code} saved.', { code: form.code }));
      setForm(null); setDirty(false); await load();
    } catch (e: any) { flash('err', e.message); }
    setBusy('');
  };
  const remove = async (p: Promo) => {
    if (!confirm(t('Delete the code {code}? Bookings and invoices that used it keep their discount.', { code: p.code }))) return;
    setBusy(`del:${p.id}`);
    try { await adminApi('promo_delete', { id: p.id }); flash('ok', t('Promo code {code} deleted.', { code: p.code })); await load(); } catch (e: any) { flash('err', e.message); }
    setBusy('');
  };
  const quickToggle = async (p: Promo) => {
    setBusy(`on:${p.id}`);
    try { await adminApi('promo_save', { promo: { ...p, active: !p.active } }); await load(); } catch (e: any) { flash('err', e.message); }
    setBusy('');
  };
  const cancel = () => { if (!dirty || confirm(t('You have unsaved changes on this page. Leave without saving them?'))) { setForm(null); setDirty(false); } };
  const live = data.promos.filter(p => promoState(p, data.today) === 'live').length;

  return (
    <>
      <PageHead title={t('Promo codes')} sub={t('Money off for a campaign or a landing page: on bookings, or as a discount line on an invoice. Prices are always checked on the server.')}
        action={!form && <button className={btnPrimary} onClick={() => { setForm(blank()); setDirty(false); }}><Plus size={15} />{t('New code')}</button>} />

      {form && (
        <Card className="mb-5" title={form.id ? t('Change {code}', { code: form.code }) : t('New promo code')}>
          <PromoForm form={form} set={set} data={data} cfgCurrencies={currencies} busy={busy === 'save'} onSave={save} onCancel={cancel} />
        </Card>
      )}

      <Card title={t('Codes')} hint={t('{n} live of {total}. A landing page link with ?promo=CODE fills the code in for the visitor.', { n: live, total: data.promos.length })}>
        {!data.promos.length ? <Empty><Tag className="mx-auto mb-2 text-fuchsia-500" size={22} />{t('No promo codes yet.')} <button className="text-fuchsia-600 underline" onClick={() => setForm(blank())}>{t('Make the first one')}</button></Empty> : (
          <ul className="space-y-3">
            {data.promos.map(p => {
              const st = STATE[promoState(p, data.today)];
              const home = `${origin}/?${PROMO_PARAM}=${encodeURIComponent(p.code)}`;
              const book = `${origin}/?${PROMO_PARAM}=${encodeURIComponent(p.code)}#appointment`;
              const forBookings = p.scope === 'all' || p.scope === 'bookings';
              const given = Object.entries(p.given || {}).filter(([, v]) => v > 0);
              return (
                <li key={p.id} className="rounded-xl border border-a-line bg-a-surface p-4">
                  <div className="flex flex-wrap items-start gap-4">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-lg font-bold text-a-ink" dir="ltr">{p.code}</span>
                        <Pill tone={st.tone}>{t(st.label)}</Pill>
                        <Pill tone="fuchsia"><span dir="ltr">{promoValueText(p, fmt)}</span> {t('off')}</Pill>
                      </div>
                      <p className="mt-1 text-sm text-a-ink-2">{scopeText(p)}{p.label?.en ? <span className="text-a-muted"> · “{(t.lang !== 'en' && p.label[t.lang]) || p.label.en}”</span> : null}</p>
                      <dl className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1 text-xs text-a-muted sm:grid-cols-4">
                        <div><dt className="inline">{t('Used')}: </dt><dd className="inline font-semibold text-a-ink" dir="ltr">{p.used} / {p.maxUses || '∞'}</dd></div>
                        <div><dt className="inline">{t('Bookings')}: </dt><dd className="inline font-semibold text-a-ink">{p.bookings || 0}</dd></div>
                        <div><dt className="inline">{t('Invoices')}: </dt><dd className="inline font-semibold text-a-ink">{p.invoices || 0}</dd></div>
                        <div><dt className="inline">{t('Given')}: </dt><dd className="inline font-semibold text-a-ink" dir="ltr">{given.length ? given.map(([c, v]) => fmt(v, c)).join(' · ') : '—'}</dd></div>
                        <div className="col-span-2 sm:col-span-4"><dt className="inline">{t('Valid')}: </dt><dd className="inline font-semibold text-a-ink">{p.validFrom || p.validTo ? `${p.validFrom ? fmtDay(p.validFrom) : '…'} – ${p.validTo ? fmtDay(p.validTo) : '…'}` : t('any day')}</dd></div>
                      </dl>
                      {p.note && <p className="mt-1 text-xs text-a-faint">{p.note}</p>}
                      <div className="mt-3 flex flex-wrap gap-1.5">
                        <CopyLink url={home} label={t('Copy website link')} />
                        {forBookings && <CopyLink url={book} label={t('Copy booking link')} />}
                        <button type="button" className={`${btnGhost} !h-8 !px-3 !text-xs`} onClick={() => setQr(qr === p.id ? null : p.id)} aria-expanded={qr === p.id}>QR</button>
                      </div>
                    </div>
                    <div className="flex shrink-0 flex-wrap gap-1.5">
                      <Toggle checked={p.active} onChange={() => quickToggle(p)}><span className="sr-only">{t('Active')}</span></Toggle>
                      <button type="button" className={`${btnGhost} !h-9 !px-3`} onClick={() => { setForm(toForm(p)); setDirty(false); window.scrollTo({ top: 0, behavior: 'smooth' }); }} aria-label={t('Change {code}', { code: p.code })}><Pencil size={14} /></button>
                      <button type="button" className={`${btnGhost} !h-9 !px-3 hover:!text-rose-600`} onClick={() => remove(p)} disabled={busy === `del:${p.id}`} aria-label={t('Delete')}>{busy === `del:${p.id}` ? <Loader2 size={14} className="animate-spin" /> : <Trash2 size={14} />}</button>
                    </div>
                  </div>
                  {qr === p.id && (
                    <div className="mt-3 flex flex-wrap items-center gap-4 border-t border-a-line pt-3">
                      <img src={qrDataUrl(forBookings ? book : home)} alt={t('QR code for {code}', { code: p.code })} width={132} height={132} className="rounded-lg border border-a-line bg-white p-1" />
                      <div className="text-sm text-a-muted">
                        <p className="break-all" dir="ltr">{forBookings ? book : home}</p>
                        <a className={`${btnGhost} mt-2 !h-8 !px-3 !text-xs`} href={qrDataUrl(forBookings ? book : home)} download={`promo-${p.code}.gif`}><Download size={13} />{t('Download QR')}</a>
                      </div>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </Card>
    </>
  );
};

/** Invoice / quotation editor: type a promo code and add its discount line (worked out on the server). */
export const PromoApply = ({ doc, onLine }: { doc: Pick<BillingDoc, 'currency' | 'alt' | 'fx' | 'lines' | 'packages' | 'chosenPackage' | 'addons'>; onLine: (line: Line) => void }) => {
  const t = useT();
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const apply = async () => {
    if (!code.trim()) return;
    setBusy(true); setErr('');
    try {
      const r = await adminApi<{ line: Line }>('promo_line', { code, doc: { currency: doc.currency, alt: doc.alt, fx: doc.fx, lines: doc.lines.filter(l => l.title.trim()), packages: doc.packages, chosenPackage: doc.chosenPackage, addons: doc.addons } });
      onLine(r.line); setCode('');
    } catch (e: any) { setErr(e.message); }
    setBusy(false);
  };
  return (
    <div>
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative w-44"><Tag size={14} className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-a-faint" /><input className={`${input} ps-9 font-mono uppercase`} dir="ltr" aria-label={t('Promo code')} placeholder={t('Promo code')} value={code} maxLength={32}
          onChange={e => { setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9-]/g, '')); setErr(''); }} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); apply(); } }} /></div>
        <button type="button" className={btnGhost} onClick={apply} disabled={busy || !code.trim()}>{busy ? <Loader2 size={14} className="animate-spin" /> : <Plus size={14} />}{t('Add discount')}</button>
      </div>
      {err && <p role="alert" className="mt-1.5 text-xs text-rose-600">{err}</p>}
    </div>
  );
};
