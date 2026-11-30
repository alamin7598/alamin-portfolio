import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, ExternalLink, ImagePlus, Link2, Loader2, Lock, Save, ShoppingBag, Trash2 } from 'lucide-react';
import { adminApi, AdminError } from '../api';
import { useT } from '../i18n';
import { Field, Toggle, btnGhost, btnPrimary, input } from '../ui';
import { uploadPhoto } from '../mediaAdmin';
import { slugFrom, type ShopProduct, type Tri } from '../../../shared/shop';
import type { Flash } from './shared';

type Loaded = {
  exists: boolean; kind: 'service' | 'physical' | 'digital' | null; product: ShopProduct | null; stock: number | null; currency: string; hasPrice: boolean; shopUrl: string;
  parts: { physical: boolean; digital: boolean; delivery: boolean; downloads: boolean; promos: boolean };
};
type Draft = Omit<ShopProduct, 'updatedAt' | 'trackStock'> & { trackStock: boolean; stock: string };

const blank = (itemId: string, title: string): Draft => ({ itemId, published: false, slug: slugFrom(title), images: [], description: { en: '', bn: '', ar: '' }, trackStock: false, maxPerOrder: 10, stock: '0' });

/**
 * The shop details of one catalog item (physical or digital): shown in Catalog → item editor and in Orders →
 * Products. Saved on its own (the catalog keeps names, details, category and prices).
 */
export const ProductPanel = ({ itemId, title, flash: outer, onSaved, compact }: { itemId: string; title: string; flash?: Flash; onSaved?: () => void; compact?: boolean }) => {
  const t = useT();
  const [msg, setMsg] = useState<{ k: 'ok' | 'err'; text: string } | null>(null);
  // Inside the catalog editor there is no page message bar: messages show in the panel itself.
  const flash: Flash = outer || ((k, text) => setMsg({ k, text }));
  const [data, setData] = useState<Loaded | null>(null);
  const [off, setOff] = useState(false);
  const [d, setD] = useState<Draft | null>(null);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [link, setLink] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);
  const loadedStock = useRef<string>('');

  useEffect(() => {
    let live = true;
    adminApi<Loaded>('shop_product', undefined, `&id=${encodeURIComponent(itemId)}`).then(r => {
      if (!live) return;
      setData(r);
      const p = r.product;
      const draft: Draft = p ? { ...p, stock: String(r.stock ?? 0) } : blank(itemId, title);
      loadedStock.current = draft.stock;
      setD(draft); setDirty(false);
    }).catch(e => { if (!live) return; if (e instanceof AdminError && (e.code === 'module_off' || e.status === 404)) setOff(true); else flash('err', e.message); });
    return () => { live = false; };
  }, [itemId]); // eslint-disable-line react-hooks/exhaustive-deps

  if (off) return null;
  if (!data || !d) return <div className="flex justify-center py-4"><Loader2 size={16} className="animate-spin text-fuchsia-400" /></div>;
  if (!data.exists) return <p className="rounded-lg border border-dashed border-a-line p-3 text-sm text-a-muted">{t('Save the catalog first, then set the shop details.')}</p>;
  if (data.kind !== 'physical' && data.kind !== 'digital') return null;
  const kindOff = (data.kind === 'physical' && !data.parts.physical) || (data.kind === 'digital' && !data.parts.digital);

  const put = (p: Partial<Draft>) => { setD(x => (x ? { ...x, ...p } : x)); setDirty(true); };
  const setTri = (k: keyof Tri, v: string) => put({ description: { ...d.description, [k]: v } });
  const move = (i: number, by: number) => { const a = [...d.images]; const [x] = a.splice(i, 1); a.splice(i + by, 0, x); put({ images: a }); };
  const upload = async (files: FileList | null) => {
    if (!files?.length) return;
    setBusy(true);
    const added: string[] = [];
    try {
      for (const f of Array.from(files).slice(0, 8 - d.images.length)) {
        try { added.push(await uploadPhoto(f)); } catch (e: any) { flash('err', `${f.name}: ${e.message}`); }
      }
      if (added.length) put({ images: [...d.images, ...added].slice(0, 8) });
    } finally { setBusy(false); if (fileRef.current) fileRef.current.value = ''; }
  };
  const addLink = () => {
    const u = link.trim();
    if (!/^https:\/\/\S{4,}$/i.test(u)) return flash('err', t('Photos must be uploaded photos or https links.'));
    put({ images: [...d.images, u].slice(0, 8) }); setLink('');
  };
  const save = async () => {
    setBusy(true);
    try {
      const body: Record<string, unknown> = { ...d, itemId };
      // Stock is sent only when you changed it: orders change it meanwhile.
      if (d.stock === loadedStock.current) delete body.stock;
      const r = await adminApi<{ product: ShopProduct; stock: number | null }>('shop_product_save', body);
      const next = { ...r.product, stock: String(r.stock ?? 0) };
      loadedStock.current = next.stock;
      setD(next); setDirty(false);
      flash('ok', t('Shop details saved.'));
      onSaved?.();
    } catch (e: any) { flash('err', e.message); }
    setBusy(false);
  };
  const url = `/shop/${d.slug}`;

  return (
    <div className={compact ? 'space-y-4' : 'mt-4 space-y-4 rounded-xl border border-fuchsia-500/30 bg-fuchsia-500/5 p-4'} data-testid="shop-panel">
      {!compact && <h5 className="flex items-center gap-2 text-sm font-bold text-a-ink"><ShoppingBag size={15} />{t('In the shop')}</h5>}
      {kindOff && <p className="rounded-lg bg-amber-500/10 px-3 py-2 text-xs text-amber-700">{data.kind === 'physical' ? t('Physical products are switched off in Settings → Modules: this item is not shown in the shop.') : t('Digital products are switched off in Settings → Modules: this item is not shown in the shop.')}</p>}
      {!data.hasPrice && <p className="rounded-lg bg-amber-500/10 px-3 py-2 text-xs text-amber-700">{t('This item has no price in {c}. Give it one in the catalog to sell it in the shop.', { c: data.currency })}</p>}
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
        <Toggle checked={d.published} onChange={published => put({ published })}>{t('Published in the shop')}</Toggle>
        <Toggle checked={!!d.featured} onChange={featured => put({ featured: featured || undefined })}>{t('Show first')}</Toggle>
        {d.published && !dirty && <a className={btnGhost} href={url} target="_blank" rel="noreferrer"><ExternalLink size={13} />{t('Open page')}</a>}
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label={t('Address')} hint={t('Small letters, digits and dashes.')}>
          <div className="flex items-center gap-1"><span className="shrink-0 text-sm text-a-faint" dir="ltr">/shop/</span><input className={input} dir="ltr" value={d.slug} onChange={e => put({ slug: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '') })} /></div>
        </Field>
        <Field label={t('Most per order')}><input className={input} type="number" min={1} max={99} value={d.maxPerOrder} onChange={e => put({ maxPerOrder: Math.max(1, Math.min(99, Number(e.target.value) || 1)) })} /></Field>
      </div>

      <div>
        <div className="mb-1.5 text-sm font-semibold text-a-ink-2">{t('Photos')}</div>
        <div className="flex flex-wrap gap-2">
          {d.images.map((src, i) => (
            <div key={src + i} className="relative h-24 w-24 overflow-hidden rounded-lg border border-a-line bg-a-hover">
              <img src={src} alt="" className="h-full w-full object-cover" />
              <div className="absolute inset-x-0 bottom-0 flex justify-between bg-black/55 p-0.5">
                <button type="button" className="rounded p-1 text-white disabled:opacity-30" disabled={i === 0} onClick={() => move(i, -1)} aria-label={t('Move up')}><ArrowLeft size={12} className="rtl:rotate-180" /></button>
                <button type="button" className="rounded p-1 text-white hover:text-rose-300" onClick={() => put({ images: d.images.filter((_, j) => j !== i) })} aria-label={t('Remove')}><Trash2 size={12} /></button>
                <button type="button" className="rounded p-1 text-white disabled:opacity-30" disabled={i === d.images.length - 1} onClick={() => move(i, 1)} aria-label={t('Move down')}><ArrowRight size={12} className="rtl:rotate-180" /></button>
              </div>
              {i === 0 && <span className="absolute start-1 top-1 rounded bg-fuchsia-600 px-1 text-[10px] font-bold text-white">{t('Main')}</span>}
            </div>
          ))}
          {d.images.length < 8 && (
            <label className="grid h-24 w-24 cursor-pointer place-items-center rounded-lg border border-dashed border-a-input-line text-a-muted hover:bg-a-hover">
              {busy ? <Loader2 size={18} className="animate-spin" /> : <span className="grid justify-items-center gap-1 text-xs"><ImagePlus size={18} />{t('Upload')}</span>}
              <input ref={fileRef} type="file" accept="image/*" multiple className="sr-only" onChange={e => upload(e.target.files)} />
            </label>
          )}
        </div>
        <div className="mt-2 flex gap-2"><input className={input} dir="ltr" placeholder="https://…" aria-label={t('Photo link')} value={link} onChange={e => setLink(e.target.value)} /><button type="button" className={btnGhost} onClick={addLink}><Link2 size={13} />{t('Add link')}</button></div>
      </div>

      <div className="grid gap-3 md:grid-cols-3">
        <Field label={t('Description (English)')}><textarea rows={4} className={input} value={d.description.en} onChange={e => setTri('en', e.target.value)} /></Field>
        <Field label={t('Description in Bangla')}><textarea rows={4} className={input} lang="bn" value={d.description.bn} onChange={e => setTri('bn', e.target.value)} /></Field>
        <Field label={t('Description in Arabic')}><textarea rows={4} className={input} lang="ar" dir="rtl" value={d.description.ar} onChange={e => setTri('ar', e.target.value)} /></Field>
      </div>
      <p className="-mt-2 text-xs text-a-faint">{t('The name, short detail, category and price come from the catalog. Markdown works here: **bold**, lists, links.')}</p>

      {data.kind === 'physical' ? (
        <div className="grid gap-3 sm:grid-cols-4">
          <div className="sm:col-span-4"><Toggle checked={d.trackStock} onChange={trackStock => put({ trackStock })}>{t('Count the stock')}</Toggle></div>
          {d.trackStock && <Field label={t('In stock')} hint={t('Orders take from it; cancelled orders give it back.')}><input className={input} type="number" min={0} value={d.stock} onChange={e => put({ stock: String(Math.max(0, Math.round(Number(e.target.value) || 0))) })} /></Field>}
          <Field label={t('Weight (grams)')}><input className={input} type="number" min={0} value={d.weight ?? ''} onChange={e => put({ weight: Number(e.target.value) > 0 ? Math.round(Number(e.target.value)) : undefined })} /></Field>
          <Field label={t('Size')}><input className={input} maxLength={60} value={d.size || ''} placeholder="20 × 14 cm" onChange={e => put({ size: e.target.value || undefined })} /></Field>
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label={t('Private file address')} className="sm:col-span-2" hint={t('Google Drive, Dropbox or your own storage (https). Never shown on the website: buyers get download links that expire after payment.')}>
            <div className="relative"><Lock size={13} className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-a-faint" /><input className={`${input} ps-8`} dir="ltr" placeholder="https://…" value={d.file || ''} onChange={e => put({ file: e.target.value.trim() || undefined })} /></div>
          </Field>
          <Field label={t('File name (for you)')}><input className={input} maxLength={120} value={d.fileName || ''} onChange={e => put({ fileName: e.target.value || undefined })} /></Field>
          {!data.parts.downloads && <p className="text-xs text-amber-700 sm:col-span-3">{t('Secure downloads are switched off in Settings → Modules: you send the file to buyers yourself.')}</p>}
        </div>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className={btnPrimary} onClick={save} disabled={busy || !dirty}>{busy ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}{t('Save shop details')}</button>
        {dirty && <span className="text-xs text-amber-700">{t('Not saved yet')}</span>}
        {msg && <span role="status" className={`text-xs ${msg.k === 'ok' ? 'text-emerald-600' : 'text-rose-600'}`}>{msg.text}</span>}
      </div>
    </div>
  );
};
