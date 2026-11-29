import React, { useEffect, useState } from 'react';
import { ExternalLink, Loader2, Plus, Save, Trash2 } from 'lucide-react';
import { adminApi } from '../api';
import { useT } from '../i18n';
import { Card, Field, Toggle, btnGhost, btnPrimary, input } from '../ui';
import { MoneyInput } from '../billing/shared';
import { goSettings } from '../settingsNav';
import { currencyOf } from '../../../shared/billing';
import type { DeliveryArea, ShopSettings, Tri } from '../../../shared/shop';
import type { SectionProps } from '../settings/registry';

/**
 * Settings → Store: each section loads the store settings (shop/settings.json) and saves only its own parts, so two
 * sections never undo each other's changes.
 */
type Loaded = { settings: ShopSettings; currencies: { code: string }[]; gateway: boolean; payMethods: number; qr: boolean };
const useShop = (flash: SectionProps['flash']) => {
  const [data, setData] = useState<Loaded | null>(null);
  const [s, setS] = useState<ShopSettings | null>(null);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  useEffect(() => { adminApi<Loaded>('shop_settings').then(r => { setData(r); setS(r.settings); }).catch(e => setErr(e.message)); }, []);
  const set = (p: Partial<ShopSettings>) => { setS(x => (x ? { ...x, ...p } : x)); setDirty(true); };
  const save = async (keys: (keyof ShopSettings)[], ok: string) => {
    if (!s) return;
    setBusy(true);
    try {
      const patch = Object.fromEntries(keys.map(k => [k, s[k]]));
      const r = await adminApi<{ settings: ShopSettings }>('shop_settings_save', { patch });
      setS(r.settings); setDirty(false); flash('ok', ok);
    } catch (e: any) { flash('err', e.message); }
    setBusy(false);
  };
  return { data, s, set, save, dirty, busy, err };
};

const Loading = ({ err }: { err: string }) => (err ? <p className="text-sm text-rose-600">{err}</p> : <div className="flex justify-center py-6"><Loader2 className="animate-spin text-fuchsia-400" /></div>);
const SaveBtn = ({ busy, dirty, onClick }: { busy: boolean; dirty: boolean; onClick: () => void }) => {
  const t = useT();
  return <div className="mt-5"><button type="button" className={btnPrimary} disabled={busy || !dirty} onClick={onClick}>{busy ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}{t('Save')}</button></div>;
};
const TriFields = ({ label, value, onChange, rows }: { label: string; value: Tri; onChange: (v: Tri) => void; rows?: number }) => {
  const t = useT();
  const one = (k: keyof Tri, l: string, extra: Record<string, string>) => (
    <Field label={`${label} · ${l}`}>{rows ? <textarea rows={rows} className={input} value={value[k]} onChange={e => onChange({ ...value, [k]: e.target.value })} {...extra} /> : <input className={input} value={value[k]} onChange={e => onChange({ ...value, [k]: e.target.value })} {...extra} />}</Field>
  );
  return <div className="grid gap-3 md:grid-cols-3">{one('en', t('English'), {})}{one('bn', t('Bangla'), { lang: 'bn' })}{one('ar', t('Arabic'), { lang: 'ar', dir: 'rtl' })}</div>;
};

/** The shop page: its heading and intro, the currency, order numbers and terms. */
export const ShopPageSection = ({ flash }: SectionProps) => {
  const t = useT();
  const h = useShop(flash);
  if (!h.s || !h.data) return <Card title={t('Shop page')}><Loading err={h.err} /></Card>;
  const s = h.s;
  return (
    <Card title={t('Shop page')} hint={t('What /shop shows at the top, the currency prices are sold in, and the order numbers.')}
      action={<a className={btnGhost} href="/shop" target="_blank" rel="noreferrer"><ExternalLink size={14} />{t('Open the shop')}</a>}>
      <div className="space-y-4">
        <TriFields label={t('Heading')} value={s.title} onChange={title => h.set({ title })} />
        <TriFields label={t('Intro')} value={s.intro} onChange={intro => h.set({ intro })} rows={2} />
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label={t('Currency')} hint={t('A product is sold only when it has a price in this currency (Catalog).')}>
            <select className={input} value={s.currency} onChange={e => h.set({ currency: e.target.value })}>{h.data.currencies.map(c => <option key={c.code}>{c.code}</option>)}</select>
          </Field>
          <Field label={t('Order number prefix')} hint={`${s.prefix || 'ORD'}-${new Date().getFullYear()}-0001`}><input className={input} maxLength={8} dir="ltr" value={s.prefix} onChange={e => h.set({ prefix: e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '') })} /></Field>
        </div>
        <TriFields label={t('Order terms')} value={s.terms} onChange={terms => h.set({ terms })} rows={3} />
        <p className="text-xs text-a-faint">{t('Terms are shown at checkout; the buyer agrees to them before ordering. Leave empty for none.')}</p>
      </div>
      <SaveBtn busy={h.busy} dirty={h.dirty} onClick={() => h.save(['title', 'intro', 'currency', 'prefix', 'terms'], t('Saved.'))} />
    </Card>
  );
};

/** Delivery areas with their charges and days, free delivery from an amount, and cash on delivery. */
export const DeliverySection = ({ flash }: SectionProps) => {
  const t = useT();
  const h = useShop(flash);
  if (!h.s) return <Card title={t('Delivery')}><Loading err={h.err} /></Card>;
  const s = h.s;
  const cur = currencyOf(s.currency);
  const d = s.delivery;
  const setD = (p: Partial<ShopSettings['delivery']>) => h.set({ delivery: { ...d, ...p } });
  const setA = (i: number, p: Partial<DeliveryArea>) => setD({ areas: d.areas.map((a, j) => (j === i ? { ...a, ...p } : a)) });
  return (
    <Card title={t('Delivery')} hint={t('Areas the buyer chooses at checkout for physical products, with their charge and how many days it takes.')}>
      <ul className="space-y-3">
        {d.areas.map((a, i) => (
          <li key={a.id} className="rounded-xl border border-a-line p-3">
            <div className="grid gap-2 md:grid-cols-3">
              <input className={input} aria-label={t('Name (English)')} placeholder="Inside Dhaka" value={a.name.en} onChange={e => setA(i, { name: { ...a.name, en: e.target.value } })} />
              <input className={input} aria-label={t('Name in Bangla')} lang="bn" placeholder="ঢাকার ভেতরে" value={a.name.bn} onChange={e => setA(i, { name: { ...a.name, bn: e.target.value } })} />
              <input className={input} aria-label={t('Name in Arabic')} lang="ar" dir="rtl" placeholder="داخل دكا" value={a.name.ar} onChange={e => setA(i, { name: { ...a.name, ar: e.target.value } })} />
            </div>
            <div className="mt-2 grid items-end gap-2 sm:grid-cols-[1fr_1fr_auto_auto]">
              <Field label={t('Charge ({c})', { c: s.currency })}><MoneyInput value={a.charge} currency={cur} onChange={v => setA(i, { charge: v ?? 0 })} /></Field>
              <Field label={t('Days')}><input className={input} maxLength={20} placeholder="1-2" value={a.days} onChange={e => setA(i, { days: e.target.value })} /></Field>
              <Toggle checked={a.active} onChange={active => setA(i, { active })}>{t('On')}</Toggle>
              <button type="button" className="rounded p-2 text-a-muted hover:bg-a-hover hover:text-rose-600" aria-label={t('Delete')} onClick={() => setD({ areas: d.areas.filter((_, j) => j !== i) })}><Trash2 size={15} /></button>
            </div>
          </li>
        ))}
      </ul>
      <button type="button" className={`${btnGhost} mt-3`} onClick={() => setD({ areas: [...d.areas, { id: `area-${Date.now().toString(36)}`, name: { en: '', bn: '', ar: '' }, charge: 0, days: '', active: true }] })}><Plus size={14} />{t('Add area')}</button>
      <div className="mt-5 grid gap-3 sm:grid-cols-2">
        <Field label={t('Free delivery from ({c})', { c: s.currency })} hint={t('Orders worth this much or more (after discounts) are delivered free. Empty or 0 = never.')}><MoneyInput value={d.freeOver || undefined} currency={cur} onChange={v => setD({ freeOver: v ?? 0 })} placeholder="0" /></Field>
      </div>
      <div className="mt-4 space-y-3">
        <Toggle checked={d.cod} onChange={cod => setD({ cod })}>{t('Cash on delivery (the buyer pays when it arrives)')}</Toggle>
        {d.cod && <TriFields label={t('Cash on delivery note')} value={d.codNote} onChange={codNote => setD({ codNote })} />}
      </div>
      <SaveBtn busy={h.busy} dirty={h.dirty} onClick={() => d.areas.every(a => a.name.en.trim()) ? h.save(['delivery'], t('Saved.')) : flash('err', t('Every area needs a name in English.'))} />
    </Card>
  );
};

/** Orders: how long unpaid orders wait, low stock, and how buyers pay (from Settings → Payments). */
export const OrdersSection = ({ flash }: SectionProps) => {
  const t = useT();
  const h = useShop(flash);
  if (!h.s || !h.data) return <Card title={t('Orders & payment')}><Loading err={h.err} /></Card>;
  const s = h.s;
  return (
    <Card title={t('Orders & payment')} hint={t('Buyers always see your payment methods and Bangla QR from Settings → Payments, and send the transaction ID. Online payment is added next to them when a payment gateway is connected.')}>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label={t('Cancel unpaid orders after (hours)')} hint={t('Only orders that sent no transaction ID. Their stock goes back.')}><input className={input} type="number" min={1} max={720} value={s.unpaidHours} onChange={e => h.set({ unpaidHours: Math.max(1, Math.min(720, Number(e.target.value) || 1)) })} /></Field>
        <Field label={t('Low stock warning at')}><input className={input} type="number" min={0} max={1000} value={s.lowStock} onChange={e => h.set({ lowStock: Math.max(0, Number(e.target.value) || 0) })} /></Field>
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-2 rounded-xl border border-a-line p-3 text-sm text-a-ink-2">
        <span>{t('{n} payment methods', { n: h.data.payMethods })}{h.data.qr ? ` · ${t('Bangla QR')}` : ''} · {h.data.gateway ? t('Online payment: on') : t('Online payment: not connected')}</span>
        <button type="button" className={`${btnGhost} ms-auto`} onClick={() => goSettings('payments')}>{t('Settings → Payments')}</button>
      </div>
      <SaveBtn busy={h.busy} dirty={h.dirty} onClick={() => h.save(['unpaidHours', 'lowStock'], t('Saved.'))} />
    </Card>
  );
};

/** Secure downloads: how many times and how long a link works. */
export const DownloadsSection = ({ flash }: SectionProps) => {
  const t = useT();
  const h = useShop(flash);
  if (!h.s) return <Card title={t('Secure downloads')}><Loading err={h.err} /></Card>;
  const s = h.s;
  return (
    <Card title={t('Secure downloads')} hint={t('After payment, buyers of digital products get their own download links. The file’s real address is never shown.')}>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label={t('Downloads per link')}><input className={input} type="number" min={1} max={100} value={s.downloads.limit} onChange={e => h.set({ downloads: { ...s.downloads, limit: Math.max(1, Math.min(100, Number(e.target.value) || 1)) } })} /></Field>
        <Field label={t('Link works for (days)')}><input className={input} type="number" min={1} max={365} value={s.downloads.days} onChange={e => h.set({ downloads: { ...s.downloads, days: Math.max(1, Math.min(365, Number(e.target.value) || 1)) } })} /></Field>
      </div>
      <SaveBtn busy={h.busy} dirty={h.dirty} onClick={() => h.save(['downloads'], t('Saved.'))} />
    </Card>
  );
};
