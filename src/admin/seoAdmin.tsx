import React, { useRef, useState } from 'react';
import { ImagePlus, Loader2, RotateCcw, Search } from 'lucide-react';
import { Card, Field, PageHead, Pill, btnGhost, input } from './ui';
import { uploadPhoto } from './mediaAdmin';
import { useT } from './i18n';
import type { SiteDocT } from './pages';
import type { SiteSeo } from '../data/siteData';
import { isGaId } from '../../shared/legal';
import { SEO_DEFAULTS, SEO_LIMITS, cleanVerify, seoDescription, seoTitle } from '../../shared/seo';

type P = { doc: SiteDocT; update: (patch: Partial<SiteDocT> | ((d: SiteDocT) => Partial<SiteDocT>)) => void; flash: (k: 'ok' | 'err', t: string) => void };
type L = 'en' | 'bn' | 'ar';
const LANGS: { l: L; label: string }[] = [{ l: 'en', label: 'English' }, { l: 'bn', label: 'বাংলা' }, { l: 'ar', label: 'العربية' }];

/** One text per language, with the built-in text as placeholder and a length counter. */
const TriText = ({ label, hint, value, defaults, max, multiline, onChange }: {
  label: string; hint: string; value: SiteSeo['title']; defaults: Record<L, string>; max: number; multiline?: boolean; onChange: (v: SiteSeo['title']) => void;
}) => {
  const t = useT();
  return (
    <div className="space-y-3">
      <div><p className="text-sm font-bold text-a-ink">{label}</p><p className="text-xs text-a-muted">{hint}</p></div>
      {LANGS.map(({ l, label: ll }) => {
        const v = value?.[l] || '';
        const n = v.trim().length;
        const props = {
          className: `${input} ${l === 'bn' ? 'font-bengali' : l === 'ar' ? 'font-arabic' : ''}`,
          dir: l === 'ar' ? 'rtl' as const : 'ltr' as const, lang: l, placeholder: defaults[l], maxLength: max, value: v,
          onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => onChange({ ...value, [l]: e.target.value }),
        };
        return (
          <label key={l} className="block">
            <span className="mb-1 flex items-center justify-between text-xs font-bold text-a-ink-2">
              {ll}
              <span className={`tabular-nums ${n > max - 10 ? 'text-amber-500' : 'text-a-faint'}`}>{n ? `${n}/${max}` : t('Built-in text')}</span>
            </span>
            {multiline ? <textarea rows={3} {...props} /> : <input {...props} />}
          </label>
        );
      })}
    </div>
  );
};

/** Site settings & SEO: what search engines and shared links show. Empty fields keep the built-in text. */
export const SeoPage = ({ doc, update, flash }: P) => {
  const t = useT();
  const s = doc.settings;
  const seo: SiteSeo = s.seo || {};
  const set = (patch: Partial<SiteSeo>) => update({ settings: { ...s, seo: { ...seo, ...patch } } });
  const [busy, setBusy] = useState(false);
  const [lang, setLang] = useState<L>('en');
  const fileRef = useRef<HTMLInputElement>(null);
  const origin = (s.website || window.location.origin).replace(/\/+$/, '');
  const image = seo.image?.trim() || '/og-image.jpg';

  const upload = async (f?: File) => {
    if (!f) return;
    setBusy(true);
    try {
      const image = await uploadPhoto(f);
      // Merge into the settings as they are now: the owner may have edited other fields during the upload.
      update(d => ({ settings: { ...d.settings, seo: { ...(d.settings.seo || {}), image } } }));
      flash('ok', t('Uploaded — it goes live when the change is saved (automatically in a moment, or press "Save now").'));
    } catch (e: any) { flash('err', e.message); }
    finally { setBusy(false); if (fileRef.current) fileRef.current.value = ''; }
  };

  const verifyField = (k: 'google' | 'bing', label: string, hint: string, ph: string) => {
    const raw = seo[k] || '';
    const code = cleanVerify(raw);
    return (
      <Field label={label} hint={hint}>
        <input className={input} placeholder={ph} value={raw} onChange={e => set({ [k]: e.target.value.trim() })} />
        <span className="mt-1 block text-xs">
          {!raw ? <span className="text-a-muted">{t('Off')}</span>
            : code ? <span className="text-emerald-500">{t('✓ Added to the home page after you save')}</span>
            : <span className="text-amber-500">{t('This does not look like a verification code.')}</span>}
        </span>
      </Field>
    );
  };

  return (
    <>
      <PageHead eyebrow={t('Website')} title={t('Site settings & SEO')} sub={t('What Google, Bing, AI assistants and shared links show about your site. Leave a field empty to keep the built-in text.')} />
      <div className="space-y-6">
        <Card title={t('Search result preview')} hint={t('Roughly how the home page appears in Google.')}>
          <div className="mb-3 inline-flex gap-1 rounded-full border border-a-line p-1">
            {LANGS.map(x => (
              <button key={x.l} type="button" onClick={() => setLang(x.l)}
                className={`rounded-full px-3 py-1 text-xs font-bold ${lang === x.l ? 'bg-fuchsia-600 text-white' : 'text-a-ink-2 hover:bg-a-hover'}`}>{x.label}</button>
            ))}
          </div>
          <div dir={lang === 'ar' ? 'rtl' : 'ltr'} lang={lang} className={`rounded-2xl border border-a-line bg-white p-4 text-left shadow-sm ${lang === 'bn' ? 'font-bengali' : lang === 'ar' ? 'font-arabic' : ''}`}>
            <p className="flex items-center gap-2 text-xs text-slate-600" dir="ltr"><Search size={12} />{origin.replace(/^https?:\/\//, '')}</p>
            <p className="mt-1 text-lg leading-snug text-[#1a0dab]">{seoTitle(seo, lang)}</p>
            <p className="mt-1 text-sm leading-relaxed text-slate-700">{seoDescription(seo, lang)}</p>
          </div>
        </Card>

        <Card title={t('Home page title and description')}>
          <div className="grid gap-8 lg:grid-cols-2">
            <TriText label={t('Title')} hint={t('Shown in the browser tab and as the blue link in search results. About 50–60 characters.')}
              value={seo.title} defaults={SEO_DEFAULTS.title} max={SEO_LIMITS.title} onChange={title => set({ title })} />
            <TriText label={t('Description')} hint={t('The grey text under the link. About 140–160 characters. The English one is also the summary AI assistants read.')}
              value={seo.description} defaults={SEO_DEFAULTS.description} max={SEO_LIMITS.description} multiline onChange={description => set({ description })} />
          </div>
        </Card>

        <Card title={t('Image for shared links')} hint={t('Shown when someone shares your site on Facebook, WhatsApp, LinkedIn or X. Best size: 1200 × 630 pixels.')}>
          <div className="grid gap-5 sm:grid-cols-[minmax(0,20rem)_1fr] sm:items-center">
            <div className="overflow-hidden rounded-2xl border border-a-line bg-black/10">
              <img src={image} alt={t('Preview')} className="aspect-[1200/630] w-full object-cover" />
            </div>
            <div className="space-y-3">
              <div className="flex flex-wrap gap-2">
                <button type="button" className={btnGhost} disabled={busy} onClick={() => fileRef.current?.click()}>
                  {busy ? <Loader2 size={14} className="animate-spin" /> : <ImagePlus size={14} />}{t('Upload image')}
                </button>
                {seo.image && <button type="button" className={btnGhost} onClick={() => set({ image: '' })}><RotateCcw size={14} />{t('Use the built-in image')}</button>}
              </div>
              <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={e => upload(e.target.files?.[0])} />
              <p>{seo.image ? <Pill tone="fuchsia">{t('Your image')}</Pill> : <Pill>{t('Built-in image')}</Pill>}</p>
              <p className="text-xs text-a-muted">{t('Facebook and WhatsApp keep an old preview for a while. After a change, paste your link into the Facebook Sharing Debugger and press "Scrape again".')}</p>
            </div>
          </div>
        </Card>

        <Card title={t('Search engine verification')} hint={t('Proves to Google and Bing that the site is yours, so you can see search statistics and send the sitemap.')}>
          <div className="grid gap-4 sm:grid-cols-2">
            {verifyField('google', 'Google Search Console', t('Search Console → Add property → URL prefix → HTML tag. Paste the code or the whole tag.'), 'google-site-verification=…')}
            {verifyField('bing', 'Bing Webmaster Tools', t('Bing Webmaster Tools → Add site → HTML Meta Tag. Paste the code or the whole tag.'), 'msvalidate.01')}
          </div>
          <p className="mt-4 text-xs text-a-muted">{t('Sitemap to submit:')} <code className="rounded bg-a-hover px-1.5 py-0.5" dir="ltr">{origin}/sitemap.xml</code></p>
        </Card>

        <Card title={t('Visitor statistics (Google Analytics 4)')} hint={t('Counts visits on every host (Hostinger, Vercel, Google Cloud). Empty = off. Your private dashboard is never counted, and the Privacy Policy updates itself when this is on.')}>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Measurement ID" hint={t('Google Analytics → Admin → Data streams → your website → Measurement ID.')}>
              <input className={input} placeholder="G-XXXXXXXXXX" value={s.gaId || ''} onChange={e => update({ settings: { ...s, gaId: e.target.value.trim().toUpperCase() } })} />
            </Field>
            <div className="self-end pb-2 text-sm">
              {!s.gaId ? <span className="text-a-muted">{t('Off')}</span>
                : isGaId(s.gaId) ? <span className="text-emerald-500">{t('✓ On after you save')}</span>
                : <span className="text-amber-500">{t('This does not look like a GA4 ID (it starts with G-).')}</span>}
            </div>
          </div>
        </Card>
      </div>
    </>
  );
};
