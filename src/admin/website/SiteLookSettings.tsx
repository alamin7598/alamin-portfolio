import React from 'react';
import { Monitor, Moon, Palette, RotateCcw, Sparkles, Sun, Wallpaper } from 'lucide-react';
import { Card, btnGhost, input, label } from '../ui';
import { useT } from '../i18n';
import { BrandingPage } from '../brandingAdmin';
import { ChoiceCard, useLook, type SectionProps } from './shared';
import {
  BACKGROUNDS, DARK_PAGE, PALETTES, contrast, lookColours, scaleOf,
  type BackgroundStyle, type Look, type PaletteId, type ThemeChoice,
} from '../../../shared/siteLook';

/**
 * Settings → Site look: colours (gradient presets or your own two colours), the theme visitors first see, the page
 * background, and the photo / logo (the existing branding editor). The brand preset with the moving background is how
 * the site has always looked.
 */

/** A small drawing of the site in one look: header, the gradient button, an outline button, a link and a chip. */
export const LookPreview = ({ look, dark }: { look: Look; dark: boolean }) => {
  const t = useT();
  const { primary, secondary } = lookColours(look);
  const p = scaleOf(primary), s = scaleOf(secondary);
  const page = dark ? DARK_PAGE : '#f8fafc';
  const ink = dark ? '#ffffff' : '#0f172a';
  const bg = look.background === 'plain' ? page
    : look.background === 'aurora' && dark ? `radial-gradient(120% 80% at 10% -10%, ${s[500]}66, transparent 60%), radial-gradient(90% 70% at 100% 0%, ${p[500]}3a, transparent 60%), linear-gradient(180deg, ${s[950]}, ${page})`
    : `${look.background === 'pattern' ? `radial-gradient(${p[500]}33 1px, transparent 1.4px) 0 0 / 12px 12px, ` : ''}radial-gradient(120% 80% at 0% -10%, ${(dark ? s[500] : s[300])}${dark ? '55' : '44'}, transparent 60%), radial-gradient(90% 70% at 100% 0%, ${(dark ? p[500] : p[300])}${dark ? '33' : '3a'}, transparent 60%), ${page}`;
  return (
    <div className="overflow-hidden rounded-2xl border border-a-line" style={{ background: bg, color: ink }} aria-label={dark ? t('Dark preview') : t('Light preview')} role="img">
      <div className="flex items-center gap-2 border-b px-3 py-2" style={{ borderColor: dark ? '#ffffff1a' : '#e2e8f0', background: dark ? '#05011af0' : '#ffffffee' }}>
        <span className="h-5 w-5 rounded-full" style={{ background: `linear-gradient(135deg, ${s[600]}, ${p[600]})` }} />
        <span className="text-[11px] font-black tracking-wide">AL AMIN</span>
        <span className="ms-auto flex gap-2 text-[10px] font-bold" style={{ color: dark ? '#cbd5e1' : '#475569' }}><span>Home</span><span>Blog</span></span>
        <span className="rounded-full px-2 py-0.5 text-[10px] font-bold text-white" style={{ background: `linear-gradient(90deg, ${s[600]}, ${p[600]})` }}>Book</span>
      </div>
      <div className="space-y-2.5 p-4">
        <p className="text-[10px] font-bold uppercase tracking-widest" style={{ color: dark ? p[400] : p[700] }}>• {t('Services')}</p>
        <p className="font-display text-lg font-bold leading-tight">I&apos;M <span style={{ backgroundImage: `linear-gradient(90deg, ${p[400]}, ${s[400]}, #fcd34d)`, WebkitBackgroundClip: 'text', backgroundClip: 'text', color: 'transparent' }}>AL AMIN</span></p>
        <div className="flex flex-wrap gap-2">
          <span className="rounded-full px-3 py-1.5 text-[11px] font-bold text-white shadow" style={{ background: `linear-gradient(90deg, ${s[600]}, ${p[600]})` }}>{t('Book a Class')}</span>
          <span className="rounded-full border-2 px-3 py-1 text-[11px] font-bold" style={{ borderColor: `${p[400]}b3`, color: dark ? p[100] : p[700] }}>{t('Hire Me for a Project')}</span>
        </div>
        <span className="inline-block rounded-full px-2 py-0.5 text-[10px] font-bold" style={{ background: `${p[500]}1f`, color: dark ? p[300] : p[700] }}>{t('Free trial')}</span>
      </div>
    </div>
  );
};

/** Colours & background: gradient presets, your own two colours, a live preview. */
export const ColoursCard = (props: SectionProps) => {
  const t = useT();
  const { look, set } = useLook(props);
  const l = look.look;
  const setLook = (patch: Partial<Look>) => set(x => ({ ...x, look: { ...x.look, ...patch } }));
  const NAMES: Record<PaletteId, string> = {
    brand: t('Brand (purple & fuchsia)'), violet: t('Violet night'), berry: t('Berry'), rose: t('Rose'), ocean: t('Ocean'),
    emerald: t('Emerald'), sunset: t('Sunset'), midnight: t('Midnight'), custom: t('My own colours'),
  };
  const custom = l.custom;
  // Our scale darkens or lightens a colour where white text or dark-mode text would be hard to read.
  const adjusted = l.palette === 'custom' && [custom.primary, custom.secondary].some(c => contrast(c, '#ffffff') < 3 || contrast(scaleOf(c)[400], DARK_PAGE) < 4.5);
  return (
    <Card title={<span className="flex items-center gap-2"><Palette size={18} className="text-fuchsia-600" aria-hidden />{t('Colours')}</span>}
      hint={t('The colour of buttons, links, gradients and accents across the website. The first preset is how the site looks today. The dashboard keeps its own colours.')}>
      <div className="grid gap-3 sm:grid-cols-3 xl:grid-cols-5" role="radiogroup" aria-label={t('Colours')} data-testid="look-palettes">
        {[...PALETTES, { id: 'custom' as const, primary: custom.primary, secondary: custom.secondary }].map(p => (
          <ChoiceCard key={p.id} name="look-palette" on={l.palette === p.id} onPick={() => setLook({ palette: p.id })} testId={`look-palette-${p.id}`}>
            <span className="block h-14 rounded-xl" style={{ background: `linear-gradient(120deg, ${scaleOf(p.secondary)[600]}, ${scaleOf(p.primary)[500]})` }} aria-hidden />
            <span className="mt-2 flex items-center gap-1.5 px-0.5 text-sm font-bold text-a-ink">{p.id === 'custom' && <Sparkles size={13} className="text-fuchsia-600" aria-hidden />}{NAMES[p.id]}</span>
            {p.id === 'brand' && <span className="px-0.5 text-xs text-a-faint">{t('Default')}</span>}
          </ChoiceCard>
        ))}
      </div>

      {l.palette === 'custom' && (
        <div className="mt-5 grid gap-4 rounded-2xl border border-a-line p-4 sm:grid-cols-2" data-testid="look-custom">
          {([['primary', t('Main colour'), t('Buttons, links and highlights.')], ['secondary', t('Second colour'), t('The other end of gradients and the dark background.')]] as const).map(([k, name, hint]) => (
            <div key={k}>
              <span className={label}>{name}</span>
              <div className="flex items-center gap-2">
                <input type="color" aria-label={name} className="h-11 w-14 cursor-pointer rounded-lg border border-a-input-line bg-a-input p-1" value={custom[k]} onChange={e => setLook({ custom: { ...custom, [k]: e.target.value } })} />
                <input className={`${input} font-mono`} dir="ltr" aria-label={`${name} (hex)`} maxLength={7} value={custom[k]}
                  onChange={e => { const v = e.target.value.trim(); if (/^#[0-9a-f]{6}$/i.test(v)) setLook({ custom: { ...custom, [k]: v.toLowerCase() } }); }} />
              </div>
              <p className="mt-1.5 text-[0.8rem] text-a-faint">{hint}</p>
            </div>
          ))}
          {adjusted && <p className="text-sm font-semibold text-amber-700 sm:col-span-2" role="note">{t('One colour is very light or very dark: the website uses a slightly deeper or lighter shade of it where text must stay readable.')}</p>}
        </div>
      )}

      <div className="mt-5 grid gap-3 md:grid-cols-2">
        <div><p className="mb-1.5 text-xs font-bold uppercase tracking-wider text-a-faint">{t('Light')}</p><LookPreview look={l} dark={false} /></div>
        <div><p className="mb-1.5 text-xs font-bold uppercase tracking-wider text-a-faint">{t('Dark')}</p><LookPreview look={l} dark /></div>
      </div>
      {l.palette !== 'brand' && <button type="button" className={`${btnGhost} mt-4`} onClick={() => setLook({ palette: 'brand' })}><RotateCcw size={14} />{t('Back to the brand colours')}</button>}
    </Card>
  );
};

/** The theme a first-time visitor sees (they can still switch in the header). */
export const ThemeCard = (props: SectionProps) => {
  const t = useT();
  const { look, set } = useLook(props);
  const opts: [ThemeChoice, React.ReactNode, string, string][] = [
    ['dark', <Moon size={18} />, t('Dark'), t('Deep purple night look (today’s default).')],
    ['light', <Sun size={18} />, t('Light'), t('Bright and white.')],
    ['system', <Monitor size={18} />, t('Same as device'), t('Follows the visitor’s phone or computer setting.')],
  ];
  return (
    <Card title={t('Theme for visitors')} hint={t('What a visitor sees the first time. Everyone can still pick Light, Dark or Same as device in the header; their choice is remembered.')}>
      <div className="grid gap-3 sm:grid-cols-3" role="radiogroup" aria-label={t('Theme for visitors')}>
        {opts.map(([v, icon, name, hint]) => (
          <ChoiceCard key={v} name="look-theme" on={look.look.theme === v} onPick={() => set(x => ({ ...x, look: { ...x.look, theme: v } }))} testId={`look-theme-${v}`}>
            <span className="flex items-center gap-2 px-1 pt-1 font-bold text-a-ink"><span className="text-fuchsia-600">{icon}</span>{name}</span>
            <span className="block px-1 pb-1 text-xs text-a-muted">{hint}</span>
          </ChoiceCard>
        ))}
      </div>
    </Card>
  );
};

/** Page background: the moving 3D background (today), plain, a soft gradient, or a soft gradient with dots. */
export const BackgroundCard = (props: SectionProps) => {
  const t = useT();
  const { look, set } = useLook(props);
  const names: Record<BackgroundStyle, [string, string]> = {
    aurora: [t('Moving 3D'), t('Today’s look: soft lights and slowly moving shapes.')],
    plain: [t('Plain'), t('One calm colour, nothing moves.')],
    soft: [t('Soft gradient'), t('Gentle colour glows in the corners.')],
    pattern: [t('Dots'), t('The soft gradient with a fine dot pattern.')],
  };
  return (
    <Card title={<span className="flex items-center gap-2"><Wallpaper size={18} className="text-fuchsia-600" aria-hidden />{t('Background')}</span>} hint={t('Behind every page of the website, in both themes.')}>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4" role="radiogroup" aria-label={t('Background')}>
        {BACKGROUNDS.map(b => (
          <ChoiceCard key={b} name="look-bg" on={look.look.background === b} onPick={() => set(x => ({ ...x, look: { ...x.look, background: b } }))} testId={`look-bg-${b}`}>
            <div className="h-20 overflow-hidden rounded-xl"><LookPreviewMini look={{ ...look.look, background: b }} /></div>
            <span className="mt-2 block px-0.5 text-sm font-bold text-a-ink">{names[b][0]}</span>
            <span className="block px-0.5 text-xs text-a-muted">{names[b][1]}</span>
          </ChoiceCard>
        ))}
      </div>
    </Card>
  );
};

const LookPreviewMini = ({ look }: { look: Look }) => {
  const { primary, secondary } = lookColours(look);
  const p = scaleOf(primary), s = scaleOf(secondary);
  const bg = look.background === 'plain' ? DARK_PAGE
    : look.background === 'aurora' ? `radial-gradient(80% 90% at 15% 0%, ${s[500]}88, transparent 60%), radial-gradient(60% 70% at 95% 10%, ${p[500]}55, transparent 60%), linear-gradient(180deg, ${s[950]}, ${DARK_PAGE})`
    : `${look.background === 'pattern' ? `radial-gradient(${p[400]}55 1px, transparent 1.4px) 0 0 / 10px 10px, ` : ''}radial-gradient(80% 90% at 10% 0%, ${s[500]}66, transparent 60%), radial-gradient(60% 70% at 95% 0%, ${p[500]}40, transparent 60%), ${DARK_PAGE}`;
  return (
    <div className="relative h-full w-full" style={{ background: bg }} aria-hidden>
      {look.background === 'aurora' && <>
        <span className="absolute start-4 top-4 h-5 w-5 rotate-12 rounded border" style={{ borderColor: `${p[400]}aa` }} />
        <span className="absolute bottom-3 end-6 h-7 w-7 -rotate-12 rounded border" style={{ borderColor: `${s[400]}aa` }} />
        {[12, 30, 52, 70, 86].map((x, i) => <span key={x} className="absolute h-1 w-1 rounded-full" style={{ insetInlineStart: `${x}%`, top: `${20 + ((i * 37) % 60)}%`, background: i % 2 ? p[300] : s[300] }} />)}
      </>}
    </div>
  );
};

/** Logo & photo: the existing branding editor (photo, header mark, framing), without the phone bar (Header & footer has it). */
export const LogoPhotoSection = (props: SectionProps) => <BrandingPage {...props} parts="brand" />;
