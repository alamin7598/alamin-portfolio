import React, { useEffect, useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, BellRing, Eye, ImagePlus, Loader2, Plus, RotateCcw, Save, Send, Trash2 } from 'lucide-react';
import { DEFAULT_CATALOG, DEFAULT_REMINDERS, currencyOf, type ReminderSettings, type BillingConfig, type CatalogItem, type Currency } from '../../../shared/billing';
import { uploadPhoto } from '../mediaAdmin';
import { dateLocale, useT } from '../i18n';
import { useLeaveGuard } from '../leaveGuard';
import { Card, Field, Toggle, btnGhost, btnPrimary, input, label } from '../ui';
import { MoneyInput, PRINT_HINT, PRINT_OPTIONS, billingApi, type Flash } from './shared';

/** Services and products for the "Add from catalog" picker in quotations and invoices. */
const CatalogEditor = ({ c, set }: { c: BillingConfig; set: (p: Partial<BillingConfig>) => void }) => {
  const t = useT();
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
        {['all', ...cats].map(x => <button key={x} onClick={() => setCat(x)} className={`rounded-full px-3 py-1 text-xs font-semibold ${cat === x ? 'bg-a-hover text-a-ink' : 'text-a-muted hover:text-a-ink'}`}>{x === 'all' ? t('All ({n})', { n: list.length }) : t(x)}</button>)}
      </div>
      <datalist id="cat-groups">{cats.map(x => <option key={x} value={x} />)}</datalist>
      <ul className="divide-y divide-a-line rounded-xl border border-a-line">
        {list.map((x, i) => (cat === 'all' || (x.category || 'Other') === cat) && (
          <li key={x.id} className="p-3">
            <div className="flex flex-wrap items-center gap-2">
              <button className="min-w-0 flex-1 text-left" onClick={() => setOpen(open === x.id ? null : x.id)}>
                <div className={`truncate text-sm font-semibold ${x.active ? 'text-a-ink' : 'text-a-faint line-through'}`}>{(t.lang === 'bn' && x.titleAlt) || x.title || t('New item')}</div>
                <div className="truncate text-xs text-a-muted">{t(x.category || 'Other')} · {x.price ? `${x.currency} ${(x.price / 100).toLocaleString('en-US')}` : t('price per job')}{x.unit ? ` / ${t(x.unit)}` : ''}{x.yearly ? ` · ${t('renews yearly')}` : ''}</div>
              </button>
              <button className="rounded p-1.5 text-a-muted hover:bg-a-hover disabled:opacity-30" disabled={i === 0} onClick={() => move(i, -1)} aria-label={t('Up')}><ArrowUp size={14} /></button>
              <button className="rounded p-1.5 text-a-muted hover:bg-a-hover disabled:opacity-30" disabled={i === list.length - 1} onClick={() => move(i, 1)} aria-label={t('Down')}><ArrowDown size={14} /></button>
              <button className="rounded p-1.5 text-a-muted hover:bg-a-hover hover:text-red-300" onClick={() => confirm(x.title ? t('Remove “{title}” from the catalog? Documents that use it keep their lines.', { title: x.title }) : t('Remove this item from the catalog? Documents that use it keep their lines.')) && set({ catalog: list.filter(y => y.id !== x.id) })} aria-label={t('Remove')}><Trash2 size={14} /></button>
            </div>
            {open === x.id && (
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                <Field label={t('Name (English)')}><input className={input} value={x.title} onChange={e => put(x.id, { title: e.target.value })} /></Field>
                <Field label={t('Name in Bangla')}><input className={input} value={x.titleAlt || ''} onChange={e => put(x.id, { titleAlt: e.target.value })} /></Field>
                <Field label={t('Detail (English)')}><input className={input} value={x.detail || ''} onChange={e => put(x.id, { detail: e.target.value })} /></Field>
                <Field label={t('Detail in Bangla')}><input className={input} value={x.detailAlt || ''} onChange={e => put(x.id, { detailAlt: e.target.value })} /></Field>
                <Field label={t('Group')}><input className={input} list="cat-groups" value={x.category} onChange={e => put(x.id, { category: e.target.value })} /></Field>
                <div className="grid grid-cols-[90px_minmax(0,1fr)_minmax(0,1fr)] gap-2">
                  <Field label={t('Currency')}><select className={input} value={x.currency} onChange={e => put(x.id, { currency: e.target.value })}>{c.currencies.map(y => <option key={y.code}>{y.code}</option>)}</select></Field>
                  <Field label={t('Price')}><MoneyInput value={x.price} currency={currencyOf(x.currency, c.currencies)} onChange={v => put(x.id, { price: v ?? 0 })} placeholder={t('0 = per job')} /></Field>
                  <Field label={t('Per')}><input className={input} list="bill-units-s" placeholder="—" value={x.unit || ''} onChange={e => put(x.id, { unit: e.target.value || undefined })} /></Field>
                </div>
                <div className="flex flex-wrap gap-x-5 gap-y-2 sm:col-span-2">
                  <Toggle checked={!!x.yearly} onChange={yearly => put(x.id, { yearly })}>{t('Renews every year (adds a renewal reminder)')}</Toggle>
                  <Toggle checked={!!x.cardPurchase} onChange={cardPurchase => put(x.id, { cardPurchase: cardPurchase || undefined })}>{t('Paid with my card abroad (card rate + card fee)')}</Toggle>
                  <Toggle checked={x.active} onChange={active => put(x.id, { active })}>{t('Show in the picker')}</Toggle>
                </div>
              </div>
            )}
          </li>
        ))}
      </ul>
      <datalist id="bill-units-s">{['month', 'year', 'page', 'extension', 'set', 'mailbox', 'design', 'visit', 'hour'].map(u => <option key={u} value={u} />)}</datalist>
      <div className="flex flex-wrap gap-2">
        <button className={btnGhost} onClick={add}><Plus size={14} />{t('Add item')}</button>
        {missing.length > 0 && <button className={btnGhost} onClick={() => set({ catalog: [...list, ...missing] })}><RotateCcw size={14} />{missing.length === 1 ? t('Add the 1 suggested item') : t('Add the {n} suggested items', { n: missing.length })}</button>}
      </div>
    </div>
  );
};

const Upload = ({ value, onChange, flash, labelText }: { value?: string; onChange: (url: string) => void; flash: Flash; labelText: string }) => {
  const t = useT();
  const [busy, setBusy] = useState(false);
  const pick = async (f?: File) => { if (!f) return; setBusy(true); try { onChange(await uploadPhoto(f)); } catch (e: any) { flash('err', e.message); } setBusy(false); };
  return (
    <div className="flex flex-wrap items-center gap-3">
      {value && <img src={value} alt="" className="h-16 w-16 rounded-lg bg-white object-contain p-1" />}
      <label className={`${btnGhost} cursor-pointer`}>{busy ? <Loader2 size={14} className="animate-spin" /> : <ImagePlus size={14} />}{labelText}<input type="file" accept="image/*" hidden onChange={e => { pick(e.target.files?.[0]); e.target.value = ''; }} /></label>
      {value && <button className={btnGhost} onClick={() => onChange('')}>{t('Remove')}</button>}
    </div>
  );
};

type RunItem = { docId: string; number: string; client: string; kind: 'before_due' | 'due' | 'overdue' | 'renewal'; to: string; ok: boolean; note?: string };
type RunResult = { day: string; dryRun: boolean; sent: RunItem[]; digest: string; emailReady: boolean };
type RemStatus = { status: { lastRunAt?: string; last?: { sent: number; failed: number; digest: string } }; live: boolean; cron: boolean };

/** Automatic reminders: when they go out, a preview of today's, and a button to send them now. */
const RemindersCard = ({ c, set, saveBtn, flash }: { c: BillingConfig; set: (p: Partial<BillingConfig>) => void; saveBtn: React.ReactNode; flash: Flash }) => {
  const t = useT();
  const r: ReminderSettings = { ...DEFAULT_REMINDERS, ...(c.reminders || {}) };
  const setR = (p: Partial<ReminderSettings>) => set({ reminders: { ...r, ...p } });
  // The list is typed as text ("7, 30"): keep what is typed, store the parsed numbers, tidy the text on blur.
  const parseDays = (txt: string) => [...new Set(txt.split(/[^\d]+/).map(x => Math.round(Number(x))).filter(x => x > 0 && x <= 120))].sort((a, b) => a - b).slice(0, 4);
  const [daysText, setDaysTextRaw] = useState(() => r.renewalDays.join(', '));
  const setDaysText = (txt: string) => { setDaysTextRaw(txt); setR({ renewalDays: parseDays(txt) }); };
  const [st, setSt] = useState<RemStatus | null>(null);
  const [res, setRes] = useState<RunResult | null>(null);
  const [busy, setBusy] = useState<'' | 'dry' | 'send'>('');
  const load = () => billingApi<RemStatus>('reminders_status').then(setSt).catch(() => undefined);
  useEffect(() => { load(); }, []);
  const run = async (dryRun: boolean) => {
    if (!dryRun && !confirm(t('Send the reminders that are due today now?'))) return;
    setBusy(dryRun ? 'dry' : 'send');
    try { const { result } = await billingApi<{ result: RunResult }>('reminders_run', { dryRun }); setRes(result); if (!dryRun) { flash('ok', t('Done.')); load(); } }
    catch (e: any) { flash('err', e.message); }
    setBusy('');
  };
  const KIND: Record<RunItem['kind'], string> = { before_due: t('Before the due date'), due: t('Due today'), overdue: t('Overdue'), renewal: t('Renewal') };
  const num = (v: string, min: number, max: number) => Math.max(min, Math.min(max, Math.round(Number(v) || 0)));
  const when = st?.status.lastRunAt ? new Date(st.status.lastRunAt).toLocaleString(dateLocale(), { dateStyle: 'medium', timeStyle: 'short' }) : t('not yet');
  return (
    <Card title={<span className="flex items-center gap-2"><BellRing size={16} className="text-fuchsia-500" />{t('Automatic reminders')}</span>} action={saveBtn}
      hint={t('Emails clients before an invoice is due, on the due date and while it stays unpaid, and before a renewal. You get one short summary a day. Each reminder goes out once; record a payment and they stop.')}>
      <div className="space-y-4">
        <Toggle checked={r.enabled} onChange={enabled => setR({ enabled })}>{t('Send reminders to clients')}</Toggle>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Field label={t('Days before the due date')} hint={t('0 = no early reminder')}><input className={input} inputMode="numeric" value={String(r.beforeDue)} onChange={e => setR({ beforeDue: num(e.target.value, 0, 30) })} /></Field>
          <Field label={t('After the due date, every (days)')} hint={t('0 = no overdue reminders')}><input className={input} inputMode="numeric" value={String(r.overdueEvery)} onChange={e => setR({ overdueEvery: num(e.target.value, 0, 60) })} /></Field>
          <Field label={t('At most (overdue reminders)')}><input className={input} inputMode="numeric" value={String(r.overdueMax)} onChange={e => setR({ overdueMax: num(e.target.value, 0, 10) })} /></Field>
          <Field label={t('Renewal reminders (days before)')} hint={t('Comma separated, e.g. 30, 7')}><input className={input} value={daysText} onChange={e => setDaysText(e.target.value)} onBlur={() => setDaysText(parseDays(daysText).join(', '))} /></Field>
        </div>
        <div className="flex flex-wrap gap-x-8 gap-y-3">
          <Toggle checked={r.onDue} onChange={onDue => setR({ onDue })}>{t('Also on the due date')}</Toggle>
          <Toggle checked={r.renewalToClient} onChange={renewalToClient => setR({ renewalToClient })}>{t('Email clients about renewals')}</Toggle>
          <Toggle checked={r.ownerDigest} onChange={ownerDigest => setR({ ownerDigest })}>{t('Daily summary to me')}</Toggle>
          <label className="inline-flex items-center gap-2 text-sm text-a-ink-2">{t('Summary language')}
            <select className={`${input} !min-h-9 w-auto`} value={r.ownerLang} onChange={e => setR({ ownerLang: e.target.value === 'en' ? 'en' : 'bn' })}><option value="bn">বাংলা</option><option value="en">English</option></select>
          </label>
        </div>
        <p className="text-xs text-a-muted">{t('Reminders are written in each invoice’s language and go to the client’s email. Clients without an email appear in your summary with a WhatsApp button. Pause them for one invoice from that invoice’s page.')}</p>
        <div className="rounded-xl border border-a-line bg-a-surface p-3 text-sm">
          <p className="text-a-ink-2">{t('Last run: {when}', { when })}{st?.status.last ? ` · ${t('{n} sent', { n: st.status.last.sent })}${st.status.last.failed ? ` · ${t('{n} failed', { n: st.status.last.failed })}` : ''}` : ''}</p>
          <p className="mt-1 text-xs text-a-muted">{st?.cron ? t('A cron job secret is set: reminders run when your cron job calls the site, and also once a day with the first visit after 9:00.') : t('They run once a day with the first visit to the site after 9:00 (your time). For an exact time, add a cron job (see the owner guide).')}</p>
          {st && !st.live && <p className="mt-1 text-xs text-amber-500">{t('This is not the live address, so nothing is sent from here. Preview works.')}</p>}
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" className={btnGhost} disabled={!!busy} onClick={() => run(true)}>{busy === 'dry' ? <Loader2 size={14} className="animate-spin" /> : <Eye size={14} />}{t('Preview today’s reminders')}</button>
            {st?.live && <button type="button" className={btnPrimary} disabled={!!busy} onClick={() => run(false)}>{busy === 'send' ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} />}{t('Send now')}</button>}
          </div>
          {res && (
            <div className="mt-3">
              {!res.emailReady && <p className="text-xs text-amber-500">{t('Email is not set up yet (Settings → Integrations), so no client reminder can go out.')}</p>}
              {res.sent.length === 0 ? <p className="text-xs text-a-muted">{t('Nothing is due for a reminder today.')}</p> : (
                <ul className="mt-1 divide-y divide-a-line text-sm">
                  {res.sent.map((x, i) => <li key={i} className="flex flex-wrap justify-between gap-2 py-1.5"><span><b>{x.number}</b> · {x.client}</span><span className="text-a-muted">{KIND[x.kind]} · {x.to}{res.dryRun ? '' : x.ok ? ' ✓' : ` ✗ ${x.note || ''}`}</span></li>)}
                </ul>
              )}
            </div>
          )}
        </div>
      </div>
    </Card>
  );
};

/** Which part of the billing settings to show: Settings → Invoices & documents, Payments or Reminders (all when missing). */
export type BillingSection = 'documents' | 'payments' | 'reminders';

export const BillingSettings = ({ cfg, onSaved, flash, site, section }: { cfg: BillingConfig; onSaved: (c: BillingConfig) => void; flash: Flash; site: { email: string; phone: string; address: string; website: string }; section?: BillingSection }) => {
  const show = (x: BillingSection) => !section || section === x;
  const t = useT();
  const [c, setC] = useState<BillingConfig>(() => ({ ...cfg, company: { ...cfg.company, email: cfg.company.email || site.email, phone: cfg.company.phone || site.phone, address: cfg.company.address || site.address, website: cfg.company.website || site.website } }));
  const [busy, setBusy] = useState(false);
  // Unsaved edits: compared with what was loaded (or last saved), so leaving the page asks first.
  const [base, setBase] = useState(() => JSON.stringify(c));
  const dirty = useMemo(() => JSON.stringify(c) !== base, [c, base]);
  useLeaveGuard(dirty);
  const set = (p: Partial<BillingConfig>) => setC(x => ({ ...x, ...p }));
  // From the latest config, not this render's copy: an upload can finish after other fields were edited.
  const co = (p: Partial<BillingConfig['company']>) => setC(x => ({ ...x, company: { ...x.company, ...p } }));
  const setCur = (i: number, p: Partial<Currency>) => set({ currencies: c.currencies.map((x, j) => (j === i ? { ...x, ...p } : x)) });
  const save = async () => {
    setBusy(true);
    try { const { config } = await billingApi<{ config: BillingConfig }>('config_save', { config: c }); onSaved(config); setC(config); setBase(JSON.stringify(config)); flash('ok', t('Billing settings saved.')); } catch (e: any) { flash('err', e.message); }
    setBusy(false);
  };
  const saveBtn = <button className={btnPrimary} disabled={busy} onClick={save}>{busy ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}{t('Save settings')}</button>;

  return (
    <div className="space-y-5">
      {show('documents') && <Card title={t('Your details on documents')} action={saveBtn}>
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label={t('Name')}><input className={input} value={c.company.name} onChange={e => co({ name: e.target.value })} /></Field>
          <Field label={t('Name in Bangla')}><input className={input} value={c.company.nameAlt || ''} onChange={e => co({ nameAlt: e.target.value })} /></Field>
          <Field label={t('Initials (when no logo)')}><input className={input} value={c.company.initials} onChange={e => co({ initials: e.target.value.slice(0, 3) })} /></Field>
          <Field label={t('Tagline')}><input className={input} value={c.company.tagline} onChange={e => co({ tagline: e.target.value })} /></Field>
          <Field label={t('Tagline in Bangla')}><input className={input} value={c.company.taglineAlt || ''} onChange={e => co({ taglineAlt: e.target.value })} /></Field>
          {/* One source: phone, email, address and website come from Settings → Profile & business. */}
          <div className="rounded-xl border border-a-line bg-a-hover/40 p-3 text-sm sm:col-span-3">
            <div className="mb-1 text-xs font-semibold text-a-muted">{t('Contact details on documents (from Settings → Profile & business)')}</div>
            <div className="grid gap-x-6 gap-y-1 sm:grid-cols-2">
              {([['Phone', site.phone || c.company.phone], ['Email', site.email || c.company.email], ['Address', site.address || c.company.address], ['Website', site.website || c.company.website]] as const).map(([k, v]) => (
                <div key={k} className="flex gap-2"><span className="w-20 shrink-0 text-a-muted">{t(k)}</span><span className="truncate text-a-ink">{v || '—'}</span></div>
              ))}
            </div>
          </div>
          <Field label={t('Logo (square works best)')} hint={t('Empty = the logo from Settings → Branding.')}><Upload value={c.company.logo} onChange={logo => co({ logo })} flash={flash} labelText={t('Upload logo')} /></Field>
          <Field label={t('Signature (transparent PNG)')}><Upload value={c.company.signature} onChange={signature => co({ signature })} flash={flash} labelText={t('Upload signature')} /></Field>
          <Field label={t('Footer line')}><input className={input} value={c.footer} onChange={e => set({ footer: e.target.value })} /></Field>
        </div>
        <div className="mt-5 text-xs font-bold uppercase tracking-widest text-fuchsia-300">{t('For Bangla documents')}</div>
        <div className="mt-3 grid gap-4 sm:grid-cols-3">
          <Field label={t('Address in Bangla')}><input className={input} value={c.company.addressAlt || ''} onChange={e => co({ addressAlt: e.target.value })} placeholder="উত্তরা, ঢাকা" /></Field>
          <Field label={t('Footer line in Bangla')} className="sm:col-span-2"><input className={input} value={c.footerBn || ''} onChange={e => set({ footerBn: e.target.value })} /></Field>
        </div>
        <div className="mt-5 text-xs font-bold uppercase tracking-widest text-fuchsia-300">{t('For Arabic documents')}</div>
        <div className="mt-3 grid gap-4 sm:grid-cols-2">
          <Field label={t('Name in Arabic')}><input dir="rtl" className={input} value={c.company.nameAr || ''} onChange={e => co({ nameAr: e.target.value })} placeholder="الأمين" /></Field>
          <Field label={t('Tagline in Arabic')}><input dir="rtl" className={input} value={c.company.taglineAr || ''} onChange={e => co({ taglineAr: e.target.value })} /></Field>
          <Field label={t('Address in Arabic')}><input dir="rtl" className={input} value={c.company.addressAr || ''} onChange={e => co({ addressAr: e.target.value })} /></Field>
          <Field label={t('Footer line in Arabic')}><input dir="rtl" className={input} value={c.footerAr || ''} onChange={e => set({ footerAr: e.target.value })} /></Field>
        </div>
      </Card>}

      {show('documents') && <Card title={t('Currencies & exchange rates')} hint={t('Rates are BDT for 1 unit — use your bank’s card selling rate (Islami Bank dual-currency card: from the SMS or statement). Each document keeps the rate it was made with.')}>
        <div className="space-y-3">
          {c.currencies.map((x, i) => (
            <div key={i} className="grid items-end gap-3 rounded-xl border border-a-line p-3 sm:grid-cols-[80px_80px_1fr_1fr_1fr_130px_auto]">
              <Field label={t('Code')}><input className={input} value={x.code} disabled={x.code === 'BDT'} onChange={e => setCur(i, { code: e.target.value.toUpperCase().slice(0, 3) })} /></Field>
              <Field label={t('Symbol')}><input className={input} value={x.symbol} onChange={e => setCur(i, { symbol: e.target.value })} /></Field>
              <Field label={t('Name')}><input className={input} value={x.name.en} onChange={e => setCur(i, { name: { ...x.name, en: e.target.value } })} /></Field>
              <Field label={t('In words (EN: major, minor)')}><input className={input} value={x.words.en.join(', ')} onChange={e => { const [a = '', b = ''] = e.target.value.split(',').map(s => s.trim()); setCur(i, { words: { ...x.words, en: [a, b] } }); }} /></Field>
              <Field label="কথায় (BN: major, minor)"><input className={input} value={x.words.bn.join(', ')} onChange={e => { const [a = '', b = ''] = e.target.value.split(',').map(s => s.trim()); setCur(i, { words: { ...x.words, bn: [a, b] } }); }} /></Field>
              {x.code === 'BDT' ? <div className="pb-2 text-sm text-a-muted">{t('Base currency')}</div> : (
                <Field label={`1 ${x.code} = BDT`}><input className={`${input} text-right`} inputMode="decimal" value={String(c.fx.rates[x.code] ?? '')} onChange={e => set({ fx: { ...c.fx, rates: { ...c.fx.rates, [x.code]: Number(e.target.value.replace(/[^\d.]/g, '')) || 0 } } })} /></Field>
              )}
              {x.code !== 'BDT' ? <button className="mb-1 rounded p-2 text-a-muted hover:bg-a-hover hover:text-red-300" onClick={() => set({ currencies: c.currencies.filter((_, j) => j !== i) })} aria-label={t('Remove')}><Trash2 size={15} /></button> : <span />}
            </div>
          ))}
          <button className={btnGhost} onClick={() => set({ currencies: [...c.currencies, { code: '', symbol: '', decimals: 2, name: { en: '', bn: '' }, words: { en: ['', 'cents'], bn: ['', 'সেন্ট'] } }] })}><Plus size={14} />{t('Add currency')}</button>
          <div className="grid gap-4 pt-2 sm:grid-cols-3">
            <Field label={t('Default currency for new documents')}><select className={input} value={c.defaultCurrency} onChange={e => set({ defaultCurrency: e.target.value })}>{c.currencies.map(x => <option key={x.code} value={x.code}>{x.code}</option>)}</select></Field>
            <Field label={t('Bank card fee %')} hint={t('Added to lines marked “bought with my card”. Check your bank’s schedule of charges.')}><input className={`${input} text-right`} inputMode="decimal" value={String(c.fx.cardFeePct)} onChange={e => set({ fx: { ...c.fx, cardFeePct: Number(e.target.value.replace(/[^\d.]/g, '')) || 0 } })} /></Field>
            <Field label={t('Rate note printed on documents')}><input className={input} value={c.fx.note || ''} onChange={e => set({ fx: { ...c.fx, note: e.target.value } })} placeholder="Islami Bank card selling rate" /></Field>
          </div>
        </div>
      </Card>}

      {show('payments') && <Card title={t('How clients pay: Bangla QR')} action={section ? saveBtn : undefined} hint={t('One way to pay. The QR from your bank app prints on every invoice, with the account details beside it. No gateway fee is added.')}>
        <div className="grid gap-5 md:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
          <div className="space-y-2">
            <div className={label}>{t('Bangla QR image')}</div>
            <Upload value={c.qrs[0]?.image} flash={flash} labelText={t('Upload QR image')}
              onChange={image => setC(x => ({ ...x, qrs: image ? [{ id: x.qrs[0]?.id || 'qr1', label: x.qrs[0]?.label || 'Bangla QR', image, caption: x.qrs[0]?.caption || '' }] : [] }))} />
            {c.qrs[0] && <input className={input} placeholder={t('Under the QR, e.g. Islami Bank')} value={c.qrs[0].caption || ''} onChange={e => set({ qrs: [{ ...c.qrs[0], caption: e.target.value }] })} />}
          </div>
          <Field label={t('Bank account (printed next to the QR)')} hint={t('One line each. “Label: value” lines print as a neat table.')}>
            <textarea rows={5} className={input} value={c.bankDetails} onChange={e => set({ bankDetails: e.target.value })}
              placeholder={'Bank: Islami Bank Bangladesh PLC\nAccount name: …\nAccount no: …\nBranch: …\nRouting no: …'} />
          </Field>
        </div>
      </Card>}

      {show('documents') && <Card title={t('Service catalog')} action={saveBtn} hint={t('What you sell, with your usual price. In a quotation or invoice, pick from the list and the line fills itself; you can still change it there. Changing a price here never changes documents already made.')}>
        <CatalogEditor c={c} set={set} />
      </Card>}

      {show('reminders') && <RemindersCard c={c} set={set} saveBtn={saveBtn} flash={flash} />}
      {show('documents') && <Card title={t('Numbers, dates & default text')} action={saveBtn}>
        <Field label={t('Language of new documents')} className="mb-4" hint={`${t(PRINT_HINT[c.defaultPrint || 'en'])} ${t('A client can have its own language, and each document can be changed in its editor.')}`}>
          <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label={t('Language of new documents')}>
            {PRINT_OPTIONS.map(o => (
              <button key={o.id} type="button" role="radio" aria-checked={(c.defaultPrint || 'en') === o.id} onClick={() => set({ defaultPrint: o.id })}
                className={`rounded-lg border px-3 py-1.5 text-sm transition-colors ${(c.defaultPrint || 'en') === o.id ? 'border-fuchsia-500 bg-fuchsia-500/15 font-semibold text-a-ink' : 'border-a-line text-a-muted hover:bg-a-hover'}`}>
                {o.label}
              </button>
            ))}
          </div>
        </Field>
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label={t('Quotation prefix')} hint="QT-2026-0001"><input className={input} value={c.prefixes.quotation} onChange={e => set({ prefixes: { ...c.prefixes, quotation: e.target.value.toUpperCase() } })} /></Field>
          <Field label={t('Invoice prefix')} hint="INV-2026-0001"><input className={input} value={c.prefixes.invoice} onChange={e => set({ prefixes: { ...c.prefixes, invoice: e.target.value.toUpperCase() } })} /></Field>
          <Field label={t('Receipt prefix')} hint="RCP-2026-0001"><input className={input} value={c.prefixes.receipt} onChange={e => set({ prefixes: { ...c.prefixes, receipt: e.target.value.toUpperCase() } })} /></Field>
          <Field label={t('Invoice due after (days)')}><input className={input} inputMode="numeric" value={String(c.dueDays)} onChange={e => set({ dueDays: Number(e.target.value) || 0 })} /></Field>
          <Field label={t('Quotation valid for (days)')}><input className={input} inputMode="numeric" value={String(c.validDays)} onChange={e => set({ validDays: Number(e.target.value) || 0 })} /></Field>
          <Field label={t('Default tax % · label')}><div className="flex gap-2"><input className={`${input} w-24 text-right`} value={String(c.tax.rate)} onChange={e => set({ tax: { ...c.tax, rate: Number(e.target.value) || 0 } })} /><input className={input} value={c.tax.label} onChange={e => set({ tax: { ...c.tax, label: e.target.value } })} /></div></Field>
        </div>
        <div className="mt-4 grid gap-4 md:grid-cols-2">
          <Field label={t('Default invoice terms (English)')}><textarea rows={4} className={input} value={c.terms.invoice} onChange={e => set({ terms: { ...c.terms, invoice: e.target.value } })} /></Field>
          <Field label={t('Default quotation terms (English)')}><textarea rows={4} className={input} value={c.terms.quotation} onChange={e => set({ terms: { ...c.terms, quotation: e.target.value } })} /></Field>
          <Field label={t('Invoice terms (Bangla)')}><textarea rows={4} className={input} value={c.termsBn.invoice} onChange={e => set({ termsBn: { ...c.termsBn, invoice: e.target.value } })} /></Field>
          <Field label={t('Quotation terms (Bangla)')}><textarea rows={4} className={input} value={c.termsBn.quotation} onChange={e => set({ termsBn: { ...c.termsBn, quotation: e.target.value } })} /></Field>
          <Field label={t('Invoice terms (Arabic)')}><textarea rows={4} dir="rtl" className={input} value={c.termsAr.invoice} onChange={e => set({ termsAr: { ...c.termsAr, invoice: e.target.value } })} /></Field>
          <Field label={t('Quotation terms (Arabic)')}><textarea rows={4} dir="rtl" className={input} value={c.termsAr.quotation} onChange={e => set({ termsAr: { ...c.termsAr, quotation: e.target.value } })} /></Field>
        </div>
      </Card>}
    </div>
  );
};
