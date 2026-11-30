import React, { useState } from 'react';
import { ExternalLink, ImagePlus, Loader2, X } from 'lucide-react';
import { btnGhost, input } from '../ui';
import { useT, dateLocale } from '../i18n';
import { uploadPhoto } from '../mediaAdmin';
import { localDate, localTime, zonedToUtc } from '../../../shared/tutoring';
import { e3, t3, type L3 } from '../../../shared/knowledge';
import type { SiteDocT } from '../pages';

/** Props every Knowledge page gets from the dashboard. */
export type Flash = (k: 'ok' | 'err', t: string) => void;
export type KPageProps = { doc: SiteDocT; flash: Flash; go?: (page: string) => void };

/** The dashboard language's text of a three-language field (English when empty). */
export const useTx = () => { const t = useT(); return (v: Partial<L3> | undefined) => t3(v, t.lang); };
export const filled = (v: Partial<L3> | undefined): L3 => ({ ...e3(), ...(v || {}) });

/** 'YYYY-MM-DDTHH:MM' in the owner's timezone ↔ UTC ISO. */
export const toInput = (iso: string, tz: string) => (iso ? `${localDate(Date.parse(iso), tz)}T${localTime(Date.parse(iso), tz)}` : '');
export const fromInput = (v: string, tz: string) => (v ? new Date(zonedToUtc(v.slice(0, 10), v.slice(11, 16), tz)).toISOString() : '');

export const fmtWhen = (iso: string, tz: string) => {
  if (!iso) return '—';
  try { return new Intl.DateTimeFormat(dateLocale(), { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: tz }).format(new Date(iso)); } catch { return iso; }
};
export const fmtDate = (ymd: string) => (ymd ? new Intl.DateTimeFormat(dateLocale(), { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${ymd.slice(0, 10)}T00:00:00Z`)) : '—');

/** Comma-separated tags as typed (kept as text while editing, split on save). */
export const TagsInput = ({ value, onChange, placeholder, label }: { value: string[]; onChange: (v: string[]) => void; placeholder?: string; label: string }) => {
  const [text, setText] = useState(value.join(', '));
  return <input className={input} aria-label={label} placeholder={placeholder} value={text} onChange={e => { setText(e.target.value); onChange(e.target.value.split(',').map(x => x.trim()).filter(Boolean)); }} />;
};

/** Upload or paste an image (cover). */
export const ImageField = ({ value, onChange, flash, wide }: { value: string; onChange: (v: string) => void; flash: Flash; wide?: boolean }) => {
  const t = useT();
  const [busy, setBusy] = useState(false);
  const pick = async (f?: File) => {
    if (!f) return;
    setBusy(true);
    try { onChange(await uploadPhoto(f)); } catch (e: any) { flash('err', e.message); } finally { setBusy(false); }
  };
  return (
    <div className="flex flex-wrap items-center gap-2">
      {value ? <img src={value} alt="" className={`${wide ? 'h-12 w-20' : 'h-16 w-11'} rounded-md border border-a-line object-cover`} /> : null}
      <label className={`${btnGhost} cursor-pointer`}>{busy ? <Loader2 size={14} className="animate-spin" /> : <ImagePlus size={14} />}{t('Upload')}<input type="file" accept="image/*" className="hidden" onChange={e => pick(e.target.files?.[0])} /></label>
      <input className={`${input} !w-auto min-w-0 flex-1`} dir="ltr" placeholder="https://…" aria-label={t('Image address')} value={value} onChange={e => onChange(e.target.value.trim())} />
      {value && <button type="button" className="grid h-9 w-9 place-items-center rounded-lg text-rose-500 hover:bg-a-hover" aria-label={t('Remove')} onClick={() => onChange('')}><X size={14} /></button>}
    </div>
  );
};

/** "View on the website" for a public address. */
export const ViewLink = ({ href }: { href: string }) => {
  const t = useT();
  return <a className="grid h-9 w-9 place-items-center rounded-lg text-a-muted hover:bg-a-hover hover:text-fuchsia-600" href={href} target="_blank" rel="noreferrer" title={t('View on the website')} aria-label={t('View on the website')}><ExternalLink size={15} /></a>;
};

/** Small segmented control. */
export function Segments<K extends string>({ value, onChange, items, label }: { value: K; onChange: (k: K) => void; items: { id: K; label: string; icon?: React.ReactNode }[]; label: string }) {
  return (
    <div className="flex flex-wrap gap-2" role="radiogroup" aria-label={label}>
      {items.map(x => (
        <button key={x.id} type="button" role="radio" aria-checked={value === x.id} onClick={() => onChange(x.id)}
          className={`flex items-center gap-2 rounded-xl border px-4 py-2 text-sm font-semibold ${value === x.id ? 'border-fuchsia-500 bg-fuchsia-500/10 text-fuchsia-700 [.admin-ui:not(.a-light)_&]:text-fuchsia-200' : 'border-a-line text-a-muted hover:text-a-ink'}`}>
          {x.icon}{x.label}
        </button>
      ))}
    </div>
  );
}

export const plain = (s: string) => s.replace(/[#*_>`~[\]()!]/g, ' ').replace(/\s+/g, ' ').trim();
