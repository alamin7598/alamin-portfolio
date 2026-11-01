import React, { useRef, useState } from 'react';
import { Circle, ImagePlus, Loader2, RotateCcw, Square, SquareDashed, Type, UserRound } from 'lucide-react';
import { Card, Field, PageHead, Toggle, btnGhost, btnPrimary, input } from './ui';
import { uploadPhoto } from './mediaAdmin';
import type { SiteDocT } from './pages';
import { MOBILE_NAV_KEYS, defaultBranding, defaultMobileNav, type BrandMark as Mark, type BrandShape, type Branding, type Crop, type MobileNavKey } from '../data/content';
import { BrandMark, CropImg, brandPhoto, shapeRadius } from '../components/Brand';
import { MOBILE_NAV_ITEMS, MOBILE_NAV_LABELS } from '../components/MobileNav';

type P = { doc: SiteDocT; update: (patch: Partial<SiteDocT>) => void; flash: (k: 'ok' | 'err', t: string) => void };

const Seg = <T extends string>({ value, options, onChange }: { value: T; options: { v: T; label: string; icon?: React.ReactNode }[]; onChange: (v: T) => void }) => (
  <div className="inline-flex flex-wrap gap-1 rounded-xl border border-white/10 bg-black/20 p-1">
    {options.map(o => (
      <button key={o.v} type="button" onClick={() => onChange(o.v)}
        className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition ${value === o.v ? 'bg-fuchsia-600 text-white shadow' : 'text-slate-300 hover:bg-white/10'}`}>
        {o.icon}{o.label}
      </button>
    ))}
  </div>
);

const Slider = ({ label: l, value, min, max, step = 1, unit = '', onChange }: { label: string; value: number; min: number; max: number; step?: number; unit?: string; onChange: (v: number) => void }) => (
  <label className="block">
    <span className="mb-1 flex items-center justify-between text-xs font-bold text-slate-300">{l}<span className="tabular-nums text-fuchsia-300">{value}{unit}</span></span>
    <input type="range" min={min} max={max} step={step} value={value} onChange={e => onChange(Number(e.target.value))} className="w-full accent-fuchsia-500" />
  </label>
);

/** Zoom + focus-point sliders with a large live preview of the framed photo. */
const Framing = ({ src, crop, shape, onChange, onReset, round = false }: { src: string; crop: Crop; shape: BrandShape; onChange: (c: Crop) => void; onReset: () => void; round?: boolean }) => (
  <div className="grid gap-5 sm:grid-cols-[10rem_1fr] sm:items-center">
    <div className="relative mx-auto h-40 w-40 overflow-hidden bg-white ring-2 ring-fuchsia-500/60" style={{ borderRadius: round ? '9999px' : shapeRadius[shape] }}>
      <CropImg src={src} crop={crop} alt="Preview" />
    </div>
    <div className="space-y-3">
      <Slider label="Zoom" value={crop.zoom} min={100} max={300} step={5} unit="%" onChange={zoom => onChange({ ...crop, zoom })} />
      <Slider label="Left ↔ right" value={crop.x} min={0} max={100} unit="%" onChange={x => onChange({ ...crop, x })} />
      <Slider label="Up ↕ down" value={crop.y} min={0} max={100} unit="%" onChange={y => onChange({ ...crop, y })} />
      <button type="button" className={btnGhost} onClick={onReset}><RotateCcw size={14} />Reset framing</button>
    </div>
  </div>
);

export const BrandingPage = ({ doc, update, flash }: P) => {
  const b = doc.content.branding;
  const nav = doc.content.mobileNav;
  const set = (patch: Partial<Branding>) => update({ content: { ...doc.content, branding: { ...b, ...patch } } });
  const setNav = (patch: Partial<typeof nav>) => update({ content: { ...doc.content, mobileNav: { ...nav, ...patch } } });
  const [busy, setBusy] = useState<'' | 'photo' | 'logo'>('');
  const photoRef = useRef<HTMLInputElement>(null);
  const logoRef = useRef<HTMLInputElement>(null);

  const upload = async (kind: 'photo' | 'logo', f?: File) => {
    if (!f) return;
    setBusy(kind);
    try {
      const url = await uploadPhoto(f);
      set(kind === 'photo' ? { photo: url } : { logo: url, mark: 'logo' });
      flash('ok', 'Uploaded — press "Save & publish" to make it live.');
    } catch (e: any) { flash('err', e.message); } finally {
      setBusy('');
      (kind === 'photo' ? photoRef : logoRef).current && ((kind === 'photo' ? photoRef : logoRef).current!.value = '');
    }
  };

  const slots: MobileNavKey[] = Array.from({ length: 5 }, (_, i) => nav.items[i]).filter(Boolean) as MobileNavKey[];
  const setSlot = (i: number, k: MobileNavKey | '') => {
    const next = [...nav.items];
    if (k) next[i] = k; else next.splice(i, 1);
    const clean = next.filter((v, j) => v && next.indexOf(v) === j).slice(0, 5);
    if (clean.length < 3) return flash('err', 'Keep at least 3 buttons.');
    setNav({ items: clean });
  };

  return (
    <>
      <PageHead title="Branding & logo" sub="Your photo, the mark in the header and footer, and the phone bottom bar. Changes show in the preview straight away." />
      <div className="space-y-6">
        <Card title="Live preview" hint="How the header looks on a phone and on a computer.">
          <div className="space-y-4">
            <div className="flex items-center justify-between rounded-2xl border border-white/10 bg-[#0b0222] px-4 py-3">
              <span className="flex items-center gap-3"><BrandMark b={b} size={Math.min(b.size, 44)} /><span className={`font-display text-lg font-bold text-white ${b.showName ? '' : 'opacity-30 line-through'}`}>আল আমিন</span></span>
              <span className="text-[11px] font-semibold text-slate-500">Phone header</span>
            </div>
            <div className="flex items-center justify-between rounded-2xl border border-white/10 bg-[#0b0222] px-5 py-4">
              <span className="flex items-center gap-3"><BrandMark b={b} /><span className={`font-display text-lg font-bold uppercase text-white ${b.showName ? '' : 'opacity-30 line-through'}`}>Al Amin</span></span>
              <span className="text-[11px] font-semibold text-slate-500">Desktop header · {b.size}px</span>
            </div>
          </div>
        </Card>

        <Card title="Profile photo" hint="Used in the hero, the header (when the mark is your photo), the footer and the profile card. A square photo, at least 600×600, from the chest up works best.">
          <div className="flex flex-wrap items-center gap-4">
            <div className="relative h-24 w-24 overflow-hidden rounded-2xl bg-white ring-1 ring-white/10"><img src={brandPhoto(b)} alt="" className="h-full w-full object-cover" /></div>
            <div className="flex flex-wrap gap-2">
              <button type="button" className={btnPrimary} disabled={busy === 'photo'} onClick={() => photoRef.current?.click()}>{busy === 'photo' ? <Loader2 size={14} className="animate-spin" /> : <ImagePlus size={14} />}Upload new photo</button>
              {b.photo && <button type="button" className={btnGhost} onClick={() => set({ photo: '' })}><RotateCcw size={14} />Use original photo</button>}
            </div>
            <input ref={photoRef} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={e => upload('photo', e.target.files?.[0])} />
          </div>
        </Card>

        <Card title="Header mark" hint="What appears next to your name at the top of every page.">
          <div className="space-y-5">
            <Field label="Show">
              <Seg<Mark> value={b.mark} onChange={mark => set({ mark })} options={[
                { v: 'photo', label: 'My photo', icon: <UserRound size={14} /> },
                { v: 'logo', label: 'Brand logo', icon: <ImagePlus size={14} /> },
                { v: 'initials', label: 'Initials', icon: <Type size={14} /> },
              ]} />
            </Field>
            {b.mark === 'logo' && (
              <Field label="Brand logo" hint="PNG with a transparent background looks best. It is fitted inside the shape without cropping.">
                <div className="flex flex-wrap items-center gap-3">
                  {b.logo && <span className="flex h-16 w-16 items-center justify-center rounded-xl bg-white p-2"><img src={b.logo} alt="" className="max-h-full max-w-full object-contain" /></span>}
                  <button type="button" className={btnPrimary} disabled={busy === 'logo'} onClick={() => logoRef.current?.click()}>{busy === 'logo' ? <Loader2 size={14} className="animate-spin" /> : <ImagePlus size={14} />}{b.logo ? 'Replace logo' : 'Upload logo'}</button>
                  {b.logo && <button type="button" className={btnGhost} onClick={() => set({ logo: '' })}>Remove</button>}
                  <input ref={logoRef} type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={e => upload('logo', e.target.files?.[0])} />
                </div>
              </Field>
            )}
            {b.mark === 'initials' && (
              <Field label="Initials" hint="Up to 3 letters, shown on the site's gradient.">
                <input className={`${input} max-w-[8rem] text-center font-bold uppercase`} maxLength={3} value={b.initials} onChange={e => set({ initials: e.target.value.toUpperCase().slice(0, 3) })} />
              </Field>
            )}
            <div className="grid gap-5 sm:grid-cols-2">
              <Field label="Shape">
                <Seg<BrandShape> value={b.shape} onChange={shape => set({ shape })} options={[
                  { v: 'circle', label: 'Circle', icon: <Circle size={14} /> },
                  { v: 'rounded', label: 'Rounded', icon: <SquareDashed size={14} /> },
                  { v: 'square', label: 'Square', icon: <Square size={14} /> },
                ]} />
              </Field>
              <Slider label="Size on computers (phones use up to 44px)" value={b.size} min={32} max={64} unit="px" onChange={size => set({ size })} />
            </div>
            {(b.mark === 'photo' || (b.mark === 'logo' && !b.logo)) && (
              <Field label="Photo framing in the header" hint="Zoom out and move the focus so your face and shoulders fit — not just your head.">
                <Framing src={brandPhoto(b)} crop={b.headerCrop} shape={b.shape} onChange={headerCrop => set({ headerCrop })} onReset={() => set({ headerCrop: defaultBranding.headerCrop })} />
              </Field>
            )}
            <div className="flex flex-wrap gap-x-6 gap-y-3">
              <Toggle checked={b.ring} onChange={ring => set({ ring })}>Coloured ring</Toggle>
              <Toggle checked={b.status} onChange={status => set({ status })}>Green "available" dot</Toggle>
              <Toggle checked={b.showName} onChange={showName => set({ showName })}>Show name next to the mark</Toggle>
            </div>
            <button type="button" className={btnGhost} onClick={() => confirm('Restore the original header settings?') && set({ ...defaultBranding, photo: b.photo, logo: b.logo })}><RotateCcw size={14} />Restore defaults</button>
          </div>
        </Card>

        <Card title="Hero photo framing" hint="The large round photo at the top of the home page.">
          <Framing src={brandPhoto(b)} crop={b.heroCrop} shape="circle" round onChange={heroCrop => set({ heroCrop })} onReset={() => set({ heroCrop: defaultBranding.heroCrop })} />
        </Card>

        <Card title="Phone bottom bar" hint="A fixed bar at the bottom of the screen on phones, like an app. The middle button is raised and highlighted — use it for your most important action.">
          <div className="space-y-5">
            <Toggle checked={nav.enabled} onChange={enabled => setNav({ enabled })}>Show the bottom bar on phones</Toggle>
            <div className="grid gap-3 sm:grid-cols-5">
              {Array.from({ length: 5 }, (_, i) => (
                <Field key={i} label={i === 2 ? 'Middle (highlighted)' : `Button ${i + 1}`}>
                  <select className={input} value={nav.items[i] || ''} onChange={e => setSlot(i, e.target.value as MobileNavKey | '')}>
                    {i >= 3 && <option value="">— none —</option>}
                    {MOBILE_NAV_KEYS.map(k => <option key={k} value={k}>{MOBILE_NAV_LABELS[k]}</option>)}
                  </select>
                </Field>
              ))}
            </div>
            <div className="mx-auto max-w-sm overflow-hidden rounded-2xl border border-white/10 bg-[#07011a]">
              <div className="grid h-16 items-center" style={{ gridTemplateColumns: `repeat(${slots.length}, minmax(0,1fr))` }}>
                {slots.map((k, i) => { const it = MOBILE_NAV_ITEMS[k]; const Icon = it.icon; const mid = i === Math.floor(slots.length / 2); return (
                  <span key={k} className={`flex flex-col items-center gap-1 text-[10.5px] font-bold ${mid ? 'text-fuchsia-300' : 'text-slate-400'}`}>
                    <span className={mid ? 'flex h-10 w-10 items-center justify-center rounded-full bg-gradient-to-br from-purple-600 to-fuchsia-600 text-white' : ''}><Icon size={mid ? 20 : 18} /></span>{it.label()}
                  </span>
                ); })}
              </div>
            </div>
            <button type="button" className={btnGhost} onClick={() => setNav(defaultMobileNav)}><RotateCcw size={14} />Restore default buttons</button>
          </div>
        </Card>

        <Card title="Computer: floating “Book” button" hint="A small button at the bottom-left on laptops and desktops. It appears after the visitor scrolls past the top of the page and hides when the booking form is on screen.">
          <Toggle checked={nav.desktopButton !== false} onChange={desktopButton => setNav({ desktopButton })}>Show the floating “Book a session” button on computers</Toggle>
        </Card>
      </div>
    </>
  );
};
