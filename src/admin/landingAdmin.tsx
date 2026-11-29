import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import qrcode from 'qrcode-generator';
import {
  ArrowLeft, BarChart3, CalendarClock, Check, Copy, CopyPlus, Download, ExternalLink, Eye, EyeOff, ImagePlus, Link2, Loader2, Megaphone,
  Monitor, MousePointerClick, Pencil, Plus, QrCode, Rocket, Send, Smartphone, Tag, Trash2, X,
} from 'lucide-react';
import { adminApi } from './api';
import { Card, Empty, Field, ListEditor, PageHead, Pill, Stat, Toggle, btnGhost, btnPrimary, input } from './ui';
import { uploadPhoto } from './mediaAdmin';
import { dateLocale, useT } from './i18n';
import { confirmLeave, useLeaveGuard } from './leaveGuard';
import { LANDING_TEMPLATES } from './landingTemplates';
import type { SiteDocT } from './pages';
import { DEFAULT_CURRENCIES } from '../../shared/billing';
import {
  blankLanding, cleanPromo, lpPath, lpSlugify, offerEnded, savePercent, tx, utmLink,
  type L3, type LandingPage, type LandingSummary, type LpCtaKind, type LpLang, type LpStatus,
} from '../../shared/landing';

/**
 * Dashboard → Website → Landing pages: campaign pages for ads, social posts and QR codes (like the owner's other site).
 * The list shows each page's visits and button clicks; the editor has a live preview in English, Bangla and Arabic
 * rendered by the server's own page code (api/_lib/landingPage.ts), so the preview is exactly what visitors see.
 */
type Flash = (k: 'ok' | 'err', t: string) => void;
type DayRow = { day: string; v: number; c: number };
type RowStats = { views: number; clicks: Record<LpCtaKind, number>; days: DayRow[]; sources: [string, number][] };
type Row = LandingSummary & { stats: RowStats };
type Draft = Omit<LandingPage, 'id' | 'createdAt' | 'updatedAt'> & { id?: string; createdAt?: string; updatedAt?: string };

const LANGS: { id: LpLang; label: string }[] = [{ id: 'en', label: 'English' }, { id: 'bn', label: 'বাংলা' }, { id: 'ar', label: 'العربية' }];
const pageUrl = (slug: string, l: LpLang = 'en') => `${window.location.origin}${lpPath(slug, l)}`;
/**
 * The owner's preview of a draft. Through /api because the sign-in cookie is only sent to /api paths;
 * the page itself answers "not found" to everyone else until it is published.
 */
const previewUrl = (slug: string, l: LpLang) => `/api/blog?action=landing&slug=${encodeURIComponent(slug)}&preview=1${l === 'en' ? '' : `&lang=${l}`}`;
const sum = (r: RowStats['clicks']) => r.book + r.whatsapp + r.contact;
const fmtDate = (iso: string) => (iso ? new Intl.DateTimeFormat(dateLocale(), { dateStyle: 'medium' }).format(new Date(iso)) : '');
/** ISO <-> value for <input type="datetime-local"> in the browser's own timezone. */
const toLocal = (iso: string) => { if (!iso) return ''; const d = new Date(iso); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16); };
const fromLocal = (v: string) => (v ? new Date(v).toISOString() : '');
const decimalsOf = (code: string) => DEFAULT_CURRENCIES.find(c => c.code === code)?.decimals ?? 2;
const toMajor = (minor: number, code: string) => (minor ? String(minor / 10 ** decimalsOf(code)) : '');
const toMinor = (v: string, code: string) => { const n = Number(String(v).replace(/[^\d.]/g, '')); return Number.isFinite(n) && n > 0 ? Math.round(n * 10 ** decimalsOf(code)) : 0; };
const copyText = async (text: string) => { try { await navigator.clipboard.writeText(text); return true; } catch { window.prompt('', text); return false; } };

/* ---------- small pieces ---------- */

/** Visits per day as small bars (time runs left to right in every language). */
const Bars = ({ days, tall = false }: { days: DayRow[]; tall?: boolean }) => {
  const t = useT();
  const max = Math.max(1, ...days.map(d => d.v));
  const h = 40;
  return (
    <div dir="ltr" className={tall ? 'h-24' : 'h-9'}>
      <svg viewBox={`0 0 ${days.length * 6} ${h}`} preserveAspectRatio="none" className="h-full w-full" role="img" aria-label={t('Visits in the last 30 days')}>
        {days.map((d, i) => {
          const bh = d.v ? Math.max(3, (d.v / max) * h) : 1.5;
          return <rect key={d.day} x={i * 6 + 0.5} y={h - bh} width={5} height={bh} rx={1} className={d.v ? 'fill-fuchsia-500' : 'fill-a-track'}><title>{`${d.day}: ${d.v} · ${d.c}`}</title></rect>;
        })}
      </svg>
    </div>
  );
};

const LangTabs = ({ value, onChange, filled }: { value: LpLang; onChange: (l: LpLang) => void; filled?: (l: LpLang) => boolean }) => (
  <div className="inline-flex rounded-lg border border-a-input-line p-0.5" role="tablist">
    {LANGS.map(l => (
      <button key={l.id} type="button" role="tab" aria-selected={value === l.id} onClick={() => onChange(l.id)}
        className={`rounded-md px-3.5 py-1.5 text-xs font-bold ${value === l.id ? 'bg-fuchsia-600 text-white' : 'text-a-ink-2 hover:bg-a-hover'}`}>
        <span lang={l.id}>{l.label}</span>{filled?.(l.id) ? ' •' : ''}
      </button>
    ))}
  </div>
);

/** QR code for a link, with a PNG download for print (flyers, banners, the shop counter). */
const QrBox = ({ text, name }: { text: string; name: string }) => {
  const t = useT();
  const qr = useMemo(() => { const q = qrcode(0, 'M'); q.addData(text); q.make(); return q; }, [text]);
  const svg = useMemo(() => qr.createSvgTag({ cellSize: 4, margin: 2, scalable: true }), [qr]);
  const download = () => {
    const n = qr.getModuleCount();
    const cell = 16, margin = 4 * cell;
    const c = document.createElement('canvas');
    c.width = c.height = n * cell + margin * 2;
    const g = c.getContext('2d');
    if (!g) return;
    g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
    g.fillStyle = '#000';
    for (let r = 0; r < n; r++) for (let k = 0; k < n; k++) if (qr.isDark(r, k)) g.fillRect(margin + k * cell, margin + r * cell, cell, cell);
    c.toBlob(b => {
      if (!b) return;
      const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(b), download: `qr-${name}.png` });
      a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    }, 'image/png');
  };
  return (
    <div className="flex items-center gap-4">
      <div className="h-28 w-28 shrink-0 rounded-xl bg-white p-1.5 [&_svg]:h-full [&_svg]:w-full" role="img" aria-label={t('QR code')} dangerouslySetInnerHTML={{ __html: svg }} />
      <div className="min-w-0 space-y-2 text-sm text-a-muted">
        <p>{t('Print it on flyers or show it at events: people scan it and land on this page.')}</p>
        <button type="button" className={btnGhost} onClick={download}><Download size={14} />{t('Download PNG')}</button>
      </div>
    </div>
  );
};

/** The page exactly as visitors see it, scaled to fit the column (desktop or phone width). */
const PreviewFrame = ({ html, device, busy }: { html: string; device: 'phone' | 'desktop'; busy: boolean }) => {
  const t = useT();
  const box = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(560);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setW(e.contentRect.width));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const vw = device === 'phone' ? 390 : 1280;
  const vh = device === 'phone' ? 800 : 1000;
  const scale = Math.min(1, w / vw);
  return (
    <div ref={box} className="relative overflow-hidden rounded-xl border border-a-line bg-[#030014]" style={{ height: Math.round(vh * scale) }}>
      {html
        ? <iframe title={t('Live preview')} srcDoc={html} sandbox="allow-scripts allow-popups allow-popups-to-escape-sandbox"
            className="absolute top-0 border-0" style={{ width: vw, height: vh, left: Math.max(0, (w - vw * scale) / 2), transform: `scale(${scale})`, transformOrigin: 'top left' }} />
        : <div className="flex h-full items-center justify-center text-white/60"><Loader2 className="animate-spin" /></div>}
      {busy && html && <span className="absolute end-2 top-2 rounded-full bg-black/60 p-1.5 text-white"><Loader2 size={14} className="animate-spin" /></span>}
    </div>
  );
};

/* ---------- editor ---------- */

const Editor = ({ initial, row, doc, flash, onDone }: { initial: Draft; row?: Row; doc: SiteDocT; flash: Flash; onDone: (changed: boolean) => void }) => {
  const t = useT();
  const [d, setD] = useState<Draft>(initial);
  const [lang, setLang] = useState<LpLang>(t.lang === 'bn' ? 'bn' : t.lang === 'ar' ? 'ar' : 'en');
  const [touched, setTouched] = useState(!initial.id);
  const [saving, setSaving] = useState('');
  const [busyImg, setBusyImg] = useState('');
  const [device, setDevice] = useState<'phone' | 'desktop'>('phone');
  const [html, setHtml] = useState('');
  const [previewBusy, setPreviewBusy] = useState(false);
  const [utm, setUtm] = useState({ source: 'facebook', medium: 'paid_social', campaign: '' });
  const heroRef = useRef<HTMLInputElement>(null);
  const ogRef = useRef<HTMLInputElement>(null);
  useLeaveGuard(touched);

  const set = (patch: Partial<Draft>) => { setTouched(true); setD(x => ({ ...x, ...patch })); };
  const setL3 = (v: L3, text: string): L3 => ({ ...v, [lang]: text });
  const offer = d.offer;
  const setOffer = (patch: Partial<Draft['offer']>) => set({ offer: { ...offer, ...patch } });
  const setCta = (patch: Partial<Draft['cta']>) => set({ cta: { ...d.cta, ...patch } });

  // Live preview: the server renders the unsaved draft (debounced while typing).
  const snapshot = JSON.stringify(d);
  useEffect(() => {
    let alive = true;
    setPreviewBusy(true);
    const h = window.setTimeout(async () => {
      try {
        const r = await adminApi<{ html: string }>('landing_preview', { page: JSON.parse(snapshot), lang });
        if (alive) setHtml(r.html);
      } catch { /* keep the last preview */ } finally { if (alive) setPreviewBusy(false); }
    }, 450);
    return () => { alive = false; window.clearTimeout(h); };
  }, [snapshot, lang]);

  const services = doc.content.services;
  const plans = doc.content.teaching.plans.filter(p => p.visible);
  const types = (doc.appointments?.types || []).filter(x => x.active);
  const reviews = (doc.testimonials || []).filter(r => r.visible && !r.sample);
  const bookingsOn = !!doc.appointments?.enabled && !(doc.settings.modulesOff || []).includes('bookings');
  const leadsOn = !(doc.settings.modulesOff || []).includes('leads');
  const hasWa = !!(doc.settings.whatsapp || doc.settings.phone).replace(/\D/g, '');
  const pick = (b: { en: string; bn: string; ar?: string }) => (lang === 'en' ? b.en : lang === 'bn' ? b.bn || b.en : b.ar || b.en);
  const toggleIn = (list: string[], id: string) => (list.includes(id) ? list.filter(x => x !== id) : [...list, id]);
  const filled = (l: LpLang) => !!(d.headline[l] || d.subheadline[l]);
  const slugHint = lpSlugify(d.title.en || d.headline.en) || 'offer';
  const saved = !!d.id;
  const link = saved ? pageUrl(d.slug, lang) : '';
  const campaign = utm.campaign || d.slug || slugHint;
  const adLink = saved ? utmLink(pageUrl(d.slug, lang), utm.source, utm.medium, campaign) : '';
  const ended = offer.enabled && offerEnded(offer);

  const onImage = async (which: 'hero' | 'og', f?: File) => {
    if (!f) return;
    setBusyImg(which);
    try {
      const url = await uploadPhoto(f);
      if (which === 'hero') set({ hero: url }); else set({ seo: { ...d.seo, image: url } });
    } catch (e: any) { flash('err', e.message || t('Upload failed')); }
    finally { setBusyImg(''); for (const r of [heroRef, ogRef]) if (r.current) r.current.value = ''; }
  };

  const save = async (status?: LpStatus) => {
    const next = status ?? d.status;
    if (!d.headline.en.trim() && !d.headline.bn.trim() && !d.headline.ar.trim()) { flash('err', t('Write a headline first.')); return; }
    setSaving(status || 'keep');
    try {
      const wanted = d.slug || slugHint;
      const r = await adminApi<{ page: LandingPage }>('landing_save', { page: { ...d, status: next } });
      setD(r.page);
      setTouched(false);
      if (r.page.slug !== wanted) flash('ok', t('Saved. That address was taken, so the page is at /lp/{slug}.', { slug: r.page.slug }));
      else flash('ok', r.page.status === 'published' ? t('Published — the page is live.') : t('Draft saved. Only you can see it (Preview).'));
    } catch (e: any) { flash('err', e.message); } finally { setSaving(''); }
  };
  const del = async () => {
    if (!d.id || !confirm(t('Delete “{name}”? Its address stops working and its visit counts are removed. This cannot be undone.', { name: tx(d.title, lang) || tx(d.headline, lang) }))) return;
    try { await adminApi('landing_delete', { id: d.id }); setTouched(false); flash('ok', t('Landing page deleted.')); onDone(true); } catch (e: any) { flash('err', e.message); }
  };
  const copy = async (text: string) => { if (await copyText(text)) flash('ok', t('Link copied.')); };

  const ctaKinds: { id: LpCtaKind; label: string; note: string; ok: boolean }[] = [
    { id: 'book', label: t('Book a session'), note: bookingsOn ? t('Opens the booking calendar on the home page.') : t('Bookings are off: the button uses WhatsApp or the enquiry form instead.'), ok: bookingsOn },
    { id: 'whatsapp', label: 'WhatsApp', note: hasWa ? t('Opens a WhatsApp chat with the message below.') : t('No WhatsApp number in Settings: the button falls back to booking or the form.'), ok: hasWa },
    { id: 'contact', label: t('Enquiry form'), note: leadsOn ? t('A short form on the page; enquiries arrive in Free guide & leads.') : t('Leads are switched off: the button opens an email instead.'), ok: leadsOn },
  ];

  return (
    <>
      <PageHead title={saved ? t('Edit landing page') : t('New landing page')} sub={t('One offer per page. Write it in English, Bangla and Arabic — an empty language shows the English text.')}
        action={<button className={btnGhost} onClick={() => { if (confirmLeave(touched)) onDone(false); }}><ArrowLeft size={14} />{t('All landing pages')}</button>} />

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,0.95fr)]">
        <div className="min-w-0 space-y-5">
          <div className="sticky top-16 z-10 -mx-1 flex flex-wrap items-center gap-3 rounded-xl bg-a-page/90 px-1 py-2 backdrop-blur lg:top-2">
            <LangTabs value={lang} onChange={setLang} filled={filled} />
            <span className="text-xs text-a-faint">{t('You are writing the {lang} text.', { lang: LANGS.find(l => l.id === lang)!.label })}</span>
          </div>

          <Card title={t('Page')}>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label={t('Short name (badge above the headline)')}><input className={input} dir="auto" lang={lang} maxLength={80} value={d.title[lang]} onChange={e => set({ title: setL3(d.title, e.target.value) })} placeholder={t('e.g. Website launch offer')} /></Field>
              <Field label={t('Address')} hint={d.status === 'published' ? t('Changing the address of a published page breaks links you already shared.') : t('Letters, digits and dashes. Left empty, it is made from the name.')}>
                <div className="flex items-center rounded-lg border border-a-input-line bg-a-input focus-within:border-fuchsia-500" dir="ltr">
                  <span className="ps-3 text-sm text-a-faint">/lp/</span>
                  <input aria-label={t('Address')} className="min-h-11 w-full bg-transparent px-1 py-2 text-[0.95rem] text-a-ink outline-none" maxLength={60} value={d.slug} placeholder={slugHint}
                    onChange={e => set({ slug: e.target.value.toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/-{2,}/g, '-').slice(0, 60) })} />
                </div>
              </Field>
            </div>
            <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-3">
              <Toggle checked={d.noindex} onChange={v => set({ noindex: v })}>{t('Hide from search engines (for ads only)')}</Toggle>
              <span className="text-sm text-a-muted">{t('Status')}: {d.status === 'published' ? <Pill tone="green">{t('Published')}</Pill> : <Pill>{t('Draft')}</Pill>}</span>
            </div>
          </Card>

          <Card title={t('Headline and photo')} hint={t('The headline is the one big title of the page. Say the result the visitor gets.')}>
            <div className="space-y-4">
              <Field label={t('Headline')}><input className={`${input} !text-lg font-bold`} dir="auto" lang={lang} maxLength={140} value={d.headline[lang]} onChange={e => set({ headline: setL3(d.headline, e.target.value) })} placeholder={t('e.g. A fast business website — live in 14 days')} /></Field>
              <Field label={t('Sub-headline')}><textarea className={input} rows={3} dir="auto" lang={lang} maxLength={320} value={d.subheadline[lang]} onChange={e => set({ subheadline: setL3(d.subheadline, e.target.value) })} /></Field>
              <Field label={t('Hero photo')} hint={t('Shown beside the headline. Without a photo, the price box takes its place.')}>
                <div className="flex flex-wrap items-center gap-3">
                  {d.hero ? <img src={d.hero} alt="" className="h-20 w-28 rounded-lg border border-a-line object-cover" /> : <div className="flex h-20 w-28 items-center justify-center rounded-lg border border-dashed border-a-input-line text-a-faint"><ImagePlus size={20} /></div>}
                  <button type="button" className={btnGhost} onClick={() => heroRef.current?.click()} disabled={busyImg === 'hero'}>{busyImg === 'hero' ? <Loader2 size={14} className="animate-spin" /> : <ImagePlus size={14} />}{t('Upload photo')}</button>
                  {d.hero && <button type="button" className={btnGhost} onClick={() => set({ hero: '' })}><X size={14} />{t('Remove')}</button>}
                  <input ref={heroRef} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={e => onImage('hero', e.target.files?.[0])} />
                </div>
                <input className={`${input} mt-2`} dir="ltr" placeholder={t('…or paste an https:// image link')} value={d.hero.startsWith('/api/') ? '' : d.hero} onChange={e => set({ hero: e.target.value.trim() })} />
              </Field>
            </div>
          </Card>

          <Card title={t('Offer and price')} action={<Toggle checked={offer.enabled} onChange={v => setOffer({ enabled: v })}>{t('Show a price box')}</Toggle>}
            hint={t('A price, the old price crossed out, a countdown to the deadline and what is included.')}>
            {offer.enabled ? (
              <div className="space-y-4">
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label={t('Label')}><input className={input} dir="auto" lang={lang} maxLength={60} value={offer.label[lang]} onChange={e => setOffer({ label: setL3(offer.label, e.target.value) })} placeholder={t('e.g. Launch offer')} /></Field>
                  <Field label={t('Currency')}>
                    <select className={input} value={offer.currency} onChange={e => setOffer({ currency: e.target.value, price: 0, oldPrice: 0 })}>
                      {DEFAULT_CURRENCIES.map(c => <option key={c.code} value={c.code}>{c.code} — {t.lang === 'bn' ? c.name.bn : t.lang === 'ar' ? c.name.ar || c.name.en : c.name.en}</option>)}
                    </select>
                  </Field>
                  <Field label={t('Offer price')} hint={t('0 shows “Free”.')}><input className={input} inputMode="decimal" dir="ltr" value={toMajor(offer.price, offer.currency)} onChange={e => setOffer({ price: toMinor(e.target.value, offer.currency) })} placeholder="0" /></Field>
                  <Field label={t('Old price (crossed out)')} hint={savePercent(offer) ? t('Visitors see “Save {n}%”.', { n: savePercent(offer) }) : t('Leave empty for no discount.')}><input className={input} inputMode="decimal" dir="ltr" value={toMajor(offer.oldPrice, offer.currency)} onChange={e => setOffer({ oldPrice: toMinor(e.target.value, offer.currency) })} placeholder="0" /></Field>
                  <Field label={t('Note under the price')}><input className={input} dir="auto" lang={lang} maxLength={80} value={offer.note[lang]} onChange={e => setOffer({ note: setL3(offer.note, e.target.value) })} placeholder={t('e.g. One-time payment')} /></Field>
                  <Field label={t('Offer ends')} hint={ended ? t('This deadline has passed: the page says the offer has ended.') : t('A countdown is shown until then. Leave empty for no deadline.')}>
                    <div className="flex gap-2"><input type="datetime-local" className={input} value={toLocal(offer.deadline)} onChange={e => setOffer({ deadline: fromLocal(e.target.value) })} />{offer.deadline && <button type="button" aria-label={t('Remove')} className={btnGhost} onClick={() => setOffer({ deadline: '' })}><X size={14} /></button>}</div>
                  </Field>
                </div>
                <Field label={t('What is included (one per line)')}><textarea className={input} rows={5} dir="auto" lang={lang} value={offer.included[lang].join('\n')} onChange={e => setOffer({ included: { ...offer.included, [lang]: e.target.value.split('\n') } })} /></Field>
              </div>
            ) : <p className="text-sm text-a-muted">{t('No price box on this page.')}</p>}
          </Card>

          <Card title={t('Button and promo code')} hint={t('Every button on the page does the same thing, so visitors never have to choose.')}>
            <div className="space-y-4">
              <div className="grid gap-2 sm:grid-cols-3" role="radiogroup" aria-label={t('Main button')}>
                {ctaKinds.map(k => (
                  <button key={k.id} type="button" role="radio" aria-checked={d.cta.kind === k.id} onClick={() => setCta({ kind: k.id })}
                    className={`rounded-xl border p-3 text-start transition ${d.cta.kind === k.id ? 'border-fuchsia-500 bg-fuchsia-500/10' : 'border-a-input-line hover:border-fuchsia-400'}`}>
                    <div className="flex items-center gap-2 text-sm font-bold text-a-ink">{d.cta.kind === k.id && <Check size={14} className="text-fuchsia-600" />}{k.label}</div>
                    <div className={`mt-1 text-xs ${k.ok ? 'text-a-muted' : 'text-amber-600'}`}>{k.note}</div>
                  </button>
                ))}
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label={t('Button text')} hint={t('Left empty, a standard text is used.')}><input className={input} dir="auto" lang={lang} maxLength={40} value={d.cta.label[lang]} onChange={e => setCta({ label: setL3(d.cta.label, e.target.value) })} /></Field>
                {d.cta.kind === 'book' && (
                  <Field label={t('Booking type')}>
                    <select className={input} value={d.cta.bookType} onChange={e => setCta({ bookType: e.target.value })}>
                      <option value="">{t('Let the visitor choose')}</option>
                      {types.map(x => <option key={x.id} value={x.id}>{pick(x.title)}</option>)}
                    </select>
                  </Field>
                )}
                <Field label={t('Promo code')} hint={t('Added to the booking and contact links as ?promo=CODE and to the WhatsApp message.')}>
                  <div className="relative"><Tag size={14} className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-a-faint" />
                    <input className={`${input} ps-9 font-mono uppercase tracking-wider`} dir="ltr" maxLength={24} value={d.promo} onChange={e => set({ promo: cleanPromo(e.target.value) })} placeholder="LAUNCH25" /></div>
                </Field>
              </div>
              <Field label={t('WhatsApp message')} hint={t('Left empty: a greeting that names this offer (and the promo code).')}><textarea className={input} rows={2} dir="auto" lang={lang} maxLength={400} value={d.cta.waText[lang]} onChange={e => setCta({ waText: setL3(d.cta.waText, e.target.value) })} /></Field>
              {d.cta.kind !== 'whatsapp' && <Toggle checked={d.cta.showWhatsApp} onChange={v => setCta({ showWhatsApp: v })}>{t('Also show a WhatsApp button')}</Toggle>}
            </div>
          </Card>

          <Card title={t('Sections')} hint={t('Explain the offer: how it works, who it is for, what happens next. Markdown works (**bold**, lists, links).')}>
            <ListEditor items={d.sections} onChange={v => set({ sections: v })} addLabel={t('Add section')}
              blank={() => ({ id: `s${Date.now().toString(36)}`, heading: { en: '', bn: '', ar: '' }, body: { en: '', bn: '', ar: '' } })}
              title={s => tx(s.heading, lang) || t('Untitled section')}
              render={(s, setS) => (
                <>
                  <Field label={t('Heading')}><input className={input} dir="auto" lang={lang} maxLength={120} value={s.heading[lang]} onChange={e => setS({ ...s, heading: setL3(s.heading, e.target.value) })} /></Field>
                  <Field label={t('Text')}><textarea className={`${input} font-mono text-sm`} rows={6} dir="auto" lang={lang} value={s.body[lang]} onChange={e => setS({ ...s, body: setL3(s.body, e.target.value) })} /></Field>
                </>
              )} />
          </Card>

          <Card title={t('Linked services and plans')} hint={t('Cards from your Services and Teaching pages, always up to date.')}>
            <div className="space-y-4">
              <div>
                <div className="mb-2 text-sm font-semibold text-a-ink-2">{t('Services')}</div>
                <div className="flex flex-wrap gap-2">
                  {services.map(s => {
                    const on = d.services.includes(s.id);
                    return <button key={s.id} type="button" aria-pressed={on} onClick={() => set({ services: toggleIn(d.services, s.id) })} className={`rounded-full border px-3 py-1.5 text-sm font-semibold ${on ? 'border-fuchsia-500 bg-fuchsia-500/10 text-fuchsia-700 dark:text-fuchsia-200' : 'border-a-input-line text-a-ink-2 hover:border-fuchsia-400'}`}>{on ? '✓ ' : ''}{pick(s.title)}</button>;
                  })}
                </div>
              </div>
              {plans.length > 0 && (
                <div>
                  <div className="mb-2 text-sm font-semibold text-a-ink-2">{t('Teaching plans')}</div>
                  <div className="flex flex-wrap gap-2">
                    {plans.map(p => {
                      const on = d.plans.includes(p.id);
                      return <button key={p.id} type="button" aria-pressed={on} onClick={() => set({ plans: toggleIn(d.plans, p.id) })} className={`rounded-full border px-3 py-1.5 text-sm font-semibold ${on ? 'border-fuchsia-500 bg-fuchsia-500/10 text-fuchsia-700 dark:text-fuchsia-200' : 'border-a-input-line text-a-ink-2 hover:border-fuchsia-400'}`}>{on ? '✓ ' : ''}{p.name} · <bdi>{doc.content.teaching.settings.currency}{p.price}</bdi></button>;
                    })}
                  </div>
                </div>
              )}
            </div>
          </Card>

          <Card title={t('Reviews')} hint={t('Pick reviews that fit this offer. Only published reviews can be shown (not the built-in samples).')}>
            {reviews.length ? (
              <div className="grid gap-2 sm:grid-cols-2">
                {reviews.map(r => {
                  const on = d.testimonials.includes(r.id);
                  return (
                    <label key={r.id} className={`flex cursor-pointer gap-3 rounded-xl border p-3 text-sm ${on ? 'border-fuchsia-500 bg-fuchsia-500/5' : 'border-a-input-line'}`}>
                      <input type="checkbox" className="mt-1 h-4 w-4 accent-fuchsia-600" checked={on} onChange={() => set({ testimonials: toggleIn(d.testimonials, r.id) })} />
                      <span className="min-w-0"><span className="font-semibold text-a-ink">{pick(r.name)}</span> <span className="text-amber-500">{'★'.repeat(Math.round(r.rating || 5))}</span>
                        <span className="mt-0.5 line-clamp-2 block text-a-muted">{pick(r.quote)}</span></span>
                    </label>
                  );
                })}
              </div>
            ) : <Empty>{t('No published reviews yet. Approved reviews from Inbox → Reviews appear here.')}</Empty>}
          </Card>

          <Card title={t('Questions and answers')}>
            <ListEditor items={d.faq} onChange={v => set({ faq: v })} addLabel={t('Add question')}
              blank={() => ({ id: `f${Date.now().toString(36)}`, q: { en: '', bn: '', ar: '' }, a: { en: '', bn: '', ar: '' } })}
              title={f => tx(f.q, lang) || t('New question')}
              render={(f, setF) => (
                <>
                  <Field label={t('Question')}><input className={input} dir="auto" lang={lang} maxLength={200} value={f.q[lang]} onChange={e => setF({ ...f, q: setL3(f.q, e.target.value) })} /></Field>
                  <Field label={t('Answer')}><textarea className={input} rows={3} dir="auto" lang={lang} value={f.a[lang]} onChange={e => setF({ ...f, a: setL3(f.a, e.target.value) })} /></Field>
                </>
              )} />
          </Card>

          <Card title={t('Search and sharing')} hint={t('What Google and link previews (Facebook, WhatsApp) show. Left empty, the headline and sub-headline are used.')}>
            <div className="space-y-4">
              <Field label={t('Search title')} hint={t('{n} of 70 characters', { n: d.seo.title[lang].length })}><input className={input} dir="auto" lang={lang} maxLength={70} value={d.seo.title[lang]} onChange={e => set({ seo: { ...d.seo, title: setL3(d.seo.title, e.target.value) } })} /></Field>
              <Field label={t('Search description')} hint={t('{n} of 170 characters', { n: d.seo.description[lang].length })}><textarea className={input} rows={2} dir="auto" lang={lang} maxLength={170} value={d.seo.description[lang]} onChange={e => set({ seo: { ...d.seo, description: setL3(d.seo.description, e.target.value) } })} /></Field>
              <Field label={t('Share image')} hint={t('1200 × 630 works best. Left empty, the hero photo is used.')}>
                <div className="flex flex-wrap items-center gap-3">
                  {d.seo.image && <img src={d.seo.image} alt="" className="h-16 w-28 rounded-lg border border-a-line object-cover" />}
                  <button type="button" className={btnGhost} onClick={() => ogRef.current?.click()} disabled={busyImg === 'og'}>{busyImg === 'og' ? <Loader2 size={14} className="animate-spin" /> : <ImagePlus size={14} />}{t('Upload image')}</button>
                  {d.seo.image && <button type="button" className={btnGhost} onClick={() => set({ seo: { ...d.seo, image: '' } })}><X size={14} />{t('Remove')}</button>}
                  <input ref={ogRef} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={e => onImage('og', e.target.files?.[0])} />
                </div>
              </Field>
            </div>
          </Card>

          <div className="sticky bottom-3 z-10 flex flex-wrap items-center gap-2 rounded-2xl border border-a-line bg-a-surface/95 p-3 shadow-[var(--a-shadow)] backdrop-blur">
            <button className={btnPrimary} disabled={!!saving} onClick={() => save('published')}>{saving === 'published' ? <Loader2 size={14} className="animate-spin" /> : <Rocket size={14} />}{d.status === 'published' ? t('Update live page') : t('Publish')}</button>
            <button className={btnGhost} disabled={!!saving} onClick={() => save('draft')}>{saving === 'draft' ? <Loader2 size={14} className="animate-spin" /> : d.status === 'published' ? <EyeOff size={14} /> : <Send size={14} />}{d.status === 'published' ? t('Unpublish') : t('Save draft')}</button>
            {touched && <span className="text-xs font-semibold text-amber-600">{t('Unsaved changes')}</span>}
            {saved && <button className={`${btnGhost} ms-auto !text-rose-600`} onClick={del}><Trash2 size={14} />{t('Delete')}</button>}
          </div>
        </div>

        <div className="min-w-0 space-y-5 xl:sticky xl:top-4 xl:self-start">
          <Card title={t('Live preview')} action={
            <div className="flex items-center gap-1 rounded-lg border border-a-input-line p-0.5">
              <button type="button" aria-pressed={device === 'phone'} title={t('Phone')} aria-label={t('Phone')} onClick={() => setDevice('phone')} className={`rounded-md p-1.5 ${device === 'phone' ? 'bg-fuchsia-600 text-white' : 'text-a-ink-2'}`}><Smartphone size={15} /></button>
              <button type="button" aria-pressed={device === 'desktop'} title={t('Desktop')} aria-label={t('Desktop')} onClick={() => setDevice('desktop')} className={`rounded-md p-1.5 ${device === 'desktop' ? 'bg-fuchsia-600 text-white' : 'text-a-ink-2'}`}><Monitor size={15} /></button>
            </div>}>
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <LangTabs value={lang} onChange={setLang} filled={filled} />
              {saved && <a className="inline-flex items-center gap-1.5 text-xs font-bold text-fuchsia-600 hover:underline" href={previewUrl(d.slug, lang)} target="_blank" rel="noreferrer"><Eye size={13} />{t('Open in a new tab')}</a>}
            </div>
            <PreviewFrame html={html} device={device} busy={previewBusy} />
            <p className="mt-2 text-xs text-a-faint">{t('Unsaved changes show here at once. Visitors see them after you publish.')}</p>
          </Card>

          <Card title={t('Share')} hint={saved ? undefined : t('Save the page once to get its link and QR code.')}>
            {saved ? (
              <div className="space-y-5">
                <div>
                  <div className="flex items-center gap-2 rounded-lg border border-a-input-line bg-a-input p-1.5 ps-3" dir="ltr">
                    <Link2 size={14} className="shrink-0 text-a-faint" /><span className="min-w-0 flex-1 truncate font-mono text-xs text-a-ink-2">{link}</span>
                    <button type="button" className={btnGhost} onClick={() => copy(link)}><Copy size={14} />{t('Copy link')}</button>
                  </div>
                  {d.status !== 'published' && <p className="mt-1.5 text-xs text-amber-600">{t('This is a draft: the link shows “not found” to visitors until you publish.')}</p>}
                </div>
                <div>
                  <div className="mb-2 text-sm font-semibold text-a-ink-2">{t('Link for an ad or a post (UTM tags)')}</div>
                  <div className="grid gap-2 sm:grid-cols-3">
                    <Field label={t('Source')}><select className={input} value={utm.source} onChange={e => setUtm({ ...utm, source: e.target.value, medium: e.target.value === 'qr' ? 'print' : e.target.value === 'email' ? 'email' : utm.medium })}>
                      {['facebook', 'instagram', 'whatsapp', 'youtube', 'google', 'tiktok', 'linkedin', 'email', 'qr'].map(s => <option key={s} value={s}>{s}</option>)}
                    </select></Field>
                    <Field label={t('Medium')}><select className={input} value={utm.medium} onChange={e => setUtm({ ...utm, medium: e.target.value })}>
                      {['paid_social', 'social', 'cpc', 'email', 'print', 'referral'].map(s => <option key={s} value={s}>{s}</option>)}
                    </select></Field>
                    <Field label={t('Campaign')}><input className={input} dir="ltr" value={utm.campaign} placeholder={d.slug} onChange={e => setUtm({ ...utm, campaign: e.target.value.toLowerCase().replace(/[^a-z0-9_-]+/g, '-').slice(0, 40) })} /></Field>
                  </div>
                  <div className="mt-2 flex items-center gap-2 rounded-lg border border-a-input-line bg-a-input p-1.5 ps-3" dir="ltr">
                    <span className="min-w-0 flex-1 truncate font-mono text-xs text-a-ink-2">{adLink}</span>
                    <button type="button" className={btnGhost} onClick={() => copy(adLink)}><Copy size={14} />{t('Copy')}</button>
                  </div>
                  <p className="mt-1.5 text-xs text-a-faint">{t('Visits are counted by source, so you can see which ad or post brings people.')}</p>
                </div>
                <div>
                  <div className="mb-2 flex items-center gap-2 text-sm font-semibold text-a-ink-2"><QrCode size={15} />{t('QR code')}</div>
                  <QrBox text={utmLink(pageUrl(d.slug, lang), 'qr', 'print', campaign)} name={d.slug} />
                </div>
              </div>
            ) : <Empty>{t('Not saved yet.')}</Empty>}
          </Card>

          {row && <StatsCard row={row} />}
        </div>
      </div>
    </>
  );
};

const StatsCard = ({ row }: { row: Row }) => {
  const t = useT();
  const s = row.stats;
  const v30 = s.days.reduce((a, x) => a + x.v, 0);
  const c30 = s.days.reduce((a, x) => a + x.c, 0);
  return (
    <Card title={t('Visits and clicks')} hint={t('Counted once per visit; bots and your own previews are not counted.')}>
      <div className="grid grid-cols-3 gap-3 text-center">
        <div><div className="font-display text-2xl font-extrabold text-a-ink tabular-nums">{s.views}</div><div className="text-xs text-a-muted">{t('Visits (all time)')}</div></div>
        <div><div className="font-display text-2xl font-extrabold text-a-ink tabular-nums">{v30}</div><div className="text-xs text-a-muted">{t('Last 30 days')}</div></div>
        <div><div className="font-display text-2xl font-extrabold text-a-ink tabular-nums">{v30 ? `${Math.round((c30 / v30) * 100)}%` : '—'}</div><div className="text-xs text-a-muted">{t('Clicked a button')}</div></div>
      </div>
      <div className="mt-4"><Bars days={s.days} tall /></div>
      <div className="mt-1 flex justify-between text-[0.7rem] text-a-faint" dir="ltr"><span>{s.days[0]?.day}</span><span>{s.days[s.days.length - 1]?.day}</span></div>
      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <div>
          <div className="mb-1.5 text-sm font-semibold text-a-ink-2">{t('Button clicks')}</div>
          <ul className="space-y-1 text-sm text-a-muted">
            <li className="flex justify-between"><span>{t('Book a session')}</span><b className="text-a-ink tabular-nums">{s.clicks.book}</b></li>
            <li className="flex justify-between"><span>WhatsApp</span><b className="text-a-ink tabular-nums">{s.clicks.whatsapp}</b></li>
            <li className="flex justify-between"><span>{t('Enquiry form')}</span><b className="text-a-ink tabular-nums">{s.clicks.contact}</b></li>
          </ul>
        </div>
        <div>
          <div className="mb-1.5 text-sm font-semibold text-a-ink-2">{t('Where visitors came from')}</div>
          {s.sources.length ? <ul className="space-y-1 text-sm text-a-muted">{s.sources.map(([k, n]) => <li key={k} className="flex justify-between gap-2"><span className="truncate" dir="ltr">{k === 'direct' ? t('Direct / unknown') : k}</span><b className="text-a-ink tabular-nums">{n}</b></li>)}</ul>
            : <p className="text-sm text-a-faint">{t('No visits yet.')}</p>}
        </div>
      </div>
    </Card>
  );
};

/* ---------- list ---------- */

export const LandingAdminPage = ({ doc, flash }: { doc: SiteDocT; flash: Flash; update?: unknown }) => {
  const t = useT();
  const [rows, setRows] = useState<Row[] | null>(null);
  const [editing, setEditing] = useState<{ draft: Draft; row?: Row } | null>(null);
  const [opening, setOpening] = useState('');
  const lang: LpLang = t.lang === 'bn' ? 'bn' : t.lang === 'ar' ? 'ar' : 'en';

  const load = useCallback(async () => {
    try { setRows((await adminApi<{ pages: Row[] }>('landing_list')).pages); }
    catch (e: any) { flash('err', e.message); setRows([]); }
  }, [flash]);
  useEffect(() => { load(); }, [load]);

  const open = async (r: Row) => {
    setOpening(r.id);
    try { const { page } = await adminApi<{ page: LandingPage }>('landing_get', undefined, `&id=${encodeURIComponent(r.id)}`); setEditing({ draft: page, row: r }); window.scrollTo(0, 0); }
    catch (e: any) { flash('err', e.message); } finally { setOpening(''); }
  };
  const duplicate = async (r: Row) => {
    try { const { page } = await adminApi<{ page: LandingPage }>('landing_duplicate', { id: r.id }); flash('ok', t('Copy made as a draft: /lp/{slug}', { slug: page.slug })); load(); }
    catch (e: any) { flash('err', e.message); }
  };
  const remove = async (r: Row) => {
    if (!confirm(t('Delete “{name}”? Its address stops working and its visit counts are removed. This cannot be undone.', { name: tx(r.title, lang) || tx(r.headline, lang) }))) return;
    try { await adminApi('landing_delete', { id: r.id }); flash('ok', t('Landing page deleted.')); load(); } catch (e: any) { flash('err', e.message); }
  };
  const copy = async (r: Row) => { if (await copyText(pageUrl(r.slug, lang))) flash('ok', t('Link copied.')); };
  const fresh = (draft: Draft) => { setEditing({ draft }); window.scrollTo(0, 0); };

  if (editing) return <Editor key={editing.draft.id || 'new'} initial={editing.draft} row={editing.row} doc={doc} flash={flash} onDone={() => { setEditing(null); load(); }} />;

  const list = rows || [];
  const live = list.filter(r => r.status === 'published').length;
  const v30 = list.reduce((a, r) => a + r.stats.days.reduce((b, x) => b + x.v, 0), 0);
  const c30 = list.reduce((a, r) => a + r.stats.days.reduce((b, x) => b + x.c, 0), 0);

  return (
    <>
      <PageHead title={t('Landing pages')} sub={t('A page for each offer, to link from ads, social posts and QR codes — with its own promo code, button and visit counts.')}
        action={<button className={btnPrimary} onClick={() => fresh(blankLanding())}><Plus size={15} />{t('New landing page')}</button>} />

      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat icon={<Megaphone size={17} />} label={t('Pages')} value={list.length} sub={t('{n} published', { n: live })} />
        <Stat icon={<BarChart3 size={17} />} accent="fuchsia" label={t('Visits')} value={v30} sub={t('Last 30 days')} />
        <Stat icon={<MousePointerClick size={17} />} accent="green" label={t('Button clicks')} value={c30} sub={t('Last 30 days')} />
        <Stat icon={<CalendarClock size={17} />} accent="amber" label={t('Clicked a button')} value={v30 ? `${Math.round((c30 / v30) * 100)}%` : '—'} sub={t('Of visits, last 30 days')} />
      </div>

      {rows === null ? <div className="flex justify-center py-16"><Loader2 className="animate-spin text-fuchsia-500" /></div>
        : !list.length ? <Empty>{t('No landing pages yet. Start from a template below or with a blank page.')}</Empty>
        : (
          <ul className="space-y-3">
            {list.map(r => {
              const name = tx(r.title, lang) || tx(r.headline, lang);
              const v = r.stats.days.reduce((a, x) => a + x.v, 0);
              const ended = !!r.deadline && offerEnded({ deadline: r.deadline });
              return (
                <li key={r.id} className="rounded-2xl border border-a-line bg-a-surface p-4 shadow-[var(--a-shadow)]">
                  <div className="flex flex-wrap items-start gap-4">
                    {r.hero ? <img src={r.hero} alt="" className="hidden h-16 w-24 shrink-0 rounded-lg object-cover sm:block" /> : <div className="hidden h-16 w-24 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-purple-600 to-fuchsia-600 text-white sm:flex"><Megaphone size={20} /></div>}
                    <div className="min-w-0 flex-1">
                      <button type="button" onClick={() => open(r)} className="text-start font-display text-base font-bold text-a-ink hover:text-fuchsia-600">{name}</button>
                      {tx(r.title, lang) && <p className="truncate text-sm text-a-muted">{tx(r.headline, lang)}</p>}
                      <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                        {r.status === 'published' ? <Pill tone="green">{t('Published')}</Pill> : <Pill>{t('Draft')}</Pill>}
                        {r.noindex && <Pill tone="amber">{t('Hidden from search')}</Pill>}
                        {r.promo && <Pill tone="fuchsia"><Tag size={11} />{r.promo}</Pill>}
                        {r.deadline && <Pill tone={ended ? 'red' : 'slate'}><CalendarClock size={11} />{ended ? t('Offer ended') : t('Ends {date}', { date: fmtDate(r.deadline) })}</Pill>}
                        <span className="font-mono text-xs text-a-faint" dir="ltr">/lp/{r.slug}</span>
                      </div>
                    </div>
                    <div className="w-full sm:w-44">
                      <Bars days={r.stats.days} />
                      <div className="mt-1 flex justify-between text-xs text-a-muted"><span>{t('{n} visits', { n: v })}</span><span>{t('{n} clicks', { n: sum(r.stats.clicks) })}</span></div>
                    </div>
                  </div>
                  <div className="mt-3 flex flex-wrap gap-2 border-t border-a-line pt-3">
                    <button className={btnGhost} onClick={() => open(r)} disabled={opening === r.id}>{opening === r.id ? <Loader2 size={14} className="animate-spin" /> : <Pencil size={14} />}{t('Edit')}</button>
                    <a className={btnGhost} href={r.status === 'published' ? lpPath(r.slug, lang) : previewUrl(r.slug, lang)} target="_blank" rel="noreferrer"><ExternalLink size={14} />{r.status === 'published' ? t('Open') : t('Preview')}</a>
                    <button className={btnGhost} onClick={() => copy(r)}><Copy size={14} />{t('Copy link')}</button>
                    <button className={btnGhost} onClick={() => duplicate(r)}><CopyPlus size={14} />{t('Duplicate')}</button>
                    <button className={`${btnGhost} ms-auto !text-rose-600`} onClick={() => remove(r)}><Trash2 size={14} />{t('Delete')}</button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}

      <Card className="mt-6" title={t('Start from a template')} hint={t('Ready-made pages for your own services, in English, Bangla and Arabic. They open as a draft for you to change.')}>
        <div className="grid gap-3 md:grid-cols-3">
          {LANDING_TEMPLATES.map(tp => (
            <button key={tp.id} type="button" onClick={() => fresh(tp.make())} className="rounded-xl border border-a-input-line p-4 text-start transition hover:-translate-y-0.5 hover:border-fuchsia-400">
              <div className="font-display font-bold text-a-ink">{tx(tp.name, lang)}</div>
              <div className="mt-1 text-sm text-a-muted">{tx(tp.about, lang)}</div>
              <div className="mt-3 inline-flex items-center gap-1.5 text-xs font-bold text-fuchsia-600"><Plus size={13} />{t('Use this template')}</div>
            </button>
          ))}
        </div>
      </Card>
    </>
  );
};
