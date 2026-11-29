import React, { useState } from 'react';
import { CalendarCheck, ExternalLink, Megaphone, MessageCircle, Sparkles, Star, X } from 'lucide-react';
import { BiField, Card, Field, Pill, Toggle, input } from './ui';
import { useT } from './i18n';
import type { SiteDocT } from './pages';
import {
  REVIEW_PAGES, applyReviewDisplay, safeLink, dateIn, inWindow, pickTri, promoOf, reviewDisplayOf, tickerLines,
  type Popup, type PopupAction, type ReviewDisplay, type ReviewOrder, type ReviewPage, type Ticker,
} from '../../shared/promotions';

/**
 * Settings → Promotions: the things the owner changes often, kept apart from the site's fixed content (like the
 * owner's other project): a scrolling announcement bar, an offer pop-up and how the reviews show on the website.
 * Stored in the site settings and saved with the dashboard's autosave; the public site shows them
 * (src/components/Promotions.tsx).
 */
type P = { doc: SiteDocT; update: (patch: Partial<SiteDocT>) => void };
type L = 'en' | 'bn' | 'ar';
const LANGS: { l: L; label: string }[] = [{ l: 'en', label: 'English' }, { l: 'bn', label: 'বাংলা' }, { l: 'ar', label: 'العربية' }];

const usePromo = ({ doc, update }: P) => {
  const promo = promoOf(doc.settings, { raw: true });
  const tz = doc.appointments?.timezone || 'Asia/Dhaka';
  const set = (patch: Partial<typeof promo>) => update({ settings: { ...doc.settings, promo: { ...promo, ...patch } } });
  return { promo, set, today: dateIn(tz), tz };
};

/** On, scheduled, ended or off — what a visitor would see today. */
const LiveState = ({ on, from, until, today }: { on: boolean; from: string; until: string; today: string }) => {
  const t = useT();
  if (!on) return <Pill>{t('Off')}</Pill>;
  if (from && today < from) return <Pill tone="amber">{t('Starts {date}', { date: from })}</Pill>;
  if (until && today > until) return <Pill tone="red">{t('Ended {date}', { date: until })}</Pill>;
  return <Pill tone="green">{t('Showing now')}</Pill>;
};

const Schedule = ({ from, until, tz, onChange }: { from: string; until: string; tz: string; onChange: (v: { from: string; until: string }) => void }) => {
  const t = useT();
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Field label={t('Show from')} hint={t('Optional. Empty = from now.')}><input type="date" className={input} value={from} onChange={e => onChange({ from: e.target.value, until })} /></Field>
      <Field label={t('Show until')} hint={t('Optional, inclusive. Dates are in your time zone ({tz}).', { tz })}><input type="date" className={input} min={from || undefined} value={until} onChange={e => onChange({ from, until: e.target.value })} /></Field>
    </div>
  );
};

const LangPick = ({ lang, onChange }: { lang: L; onChange: (l: L) => void }) => (
  <div className="inline-flex gap-1 rounded-full border border-a-line p-1">
    {LANGS.map(x => <button key={x.l} type="button" onClick={() => onChange(x.l)} className={`rounded-full px-3 py-1 text-xs font-bold ${lang === x.l ? 'bg-fuchsia-600 text-white' : 'text-a-ink-2 hover:bg-a-hover'}`}>{x.label}</button>)}
  </div>
);

/** Settings → Promotions → Announcement bar. */
export const TickerCard = (p: P) => {
  const t = useT();
  const { promo, set, today, tz } = usePromo(p);
  const k = promo.ticker;
  const setK = (patch: Partial<Ticker>) => set({ ticker: { ...k, ...patch } });
  const [lang, setLang] = useState<L>('en');
  const lines = tickerLines(k, lang);
  return (
    <Card title={<span className="flex flex-wrap items-center gap-2">{t('Announcement bar')} <LiveState on={k.on} from={k.from} until={k.until} today={today} /></span>}
      hint={t('A slim scrolling bar above the menu on every page, for news and offers. Visitors can close it; it stays closed for the rest of their visit.')}>
      <div className="space-y-5">
        <Toggle checked={k.on} onChange={on => setK({ on })}>{t('Show the announcement bar on the website')}</Toggle>
        <BiField label={t('Notices (one per line)')} rows={3} value={k.text} onChange={text => setK({ text: { en: text.en, bn: text.bn, ar: text.ar || '' } })} />
        <p className="-mt-3 text-xs text-a-faint">{t('Empty Bangla or Arabic = the English text is shown.')}</p>
        <Field label={t('Link (optional)')} hint={k.link && !safeLink(k.link) ? t('This link will not be used: start it with /, # or https://') : t('Where a click on the bar goes: a page like /blog, a section like #appointment, or a full https:// link.')}>
          <input className={input} dir="ltr" placeholder="#appointment" value={k.link} onChange={e => setK({ link: e.target.value.trim() })} />
        </Field>
        <Schedule from={k.from} until={k.until} tz={tz} onChange={setK} />
        <div>
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2"><span className="text-sm font-bold text-a-ink">{t('Preview')}</span><LangPick lang={lang} onChange={setLang} /></div>
          <div dir={lang === 'ar' ? 'rtl' : 'ltr'} lang={lang} className="flex h-9 items-center gap-2 overflow-hidden rounded-xl bg-gradient-to-r from-[#2a0a5e] via-[#6b21a8] to-[#2a0a5e] px-3 text-[0.82rem] font-medium text-white">
            <Megaphone size={15} className="shrink-0 text-amber-300" aria-hidden />
            <span className="min-w-0 flex-1 truncate">{lines.length ? lines.join('   •   ') : <span className="opacity-60">{t('Write a notice above to see it here.')}</span>}</span>
            {k.link && <ExternalLink size={13} className="shrink-0 opacity-70" aria-hidden />}
            <X size={15} className="shrink-0 opacity-70" aria-hidden />
          </div>
        </div>
      </div>
    </Card>
  );
};

/** Settings → Promotions → Offer pop-up. */
export const PopupCard = (p: P) => {
  const t = useT();
  const { promo, set, today, tz } = usePromo(p);
  const u = promo.popup;
  const setU = (patch: Partial<Popup>) => set({ popup: { ...u, ...patch } });
  const [lang, setLang] = useState<L>('en');
  const actions: { v: PopupAction; label: string }[] = [
    { v: 'book', label: t('Open the booking form') }, { v: 'whatsapp', label: t('Open WhatsApp') },
    { v: 'link', label: t('Go to a page or link') }, { v: 'none', label: t('No button') },
  ];
  const defaultBtn = u.action === 'book' ? t('Book a session') : u.action === 'whatsapp' ? t('Chat on WhatsApp') : t('Open');
  const title = pickTri(u.title, lang), body = pickTri(u.body, lang), btn = pickTri(u.button, lang);
  return (
    <Card title={<span className="flex flex-wrap items-center gap-2">{t('Offer pop-up')} <LiveState on={u.on} from={u.from} until={u.until} today={today} /></span>}
      hint={t('A small window a few seconds after a visitor opens the site. Each visitor sees it once; after you change it, they see the new one once.')}>
      <div className="space-y-5">
        <Toggle checked={u.on} onChange={on => setU({ on })}>{t('Show the pop-up on the website')}</Toggle>
        <BiField label={t('Title')} value={u.title} onChange={v => setU({ title: { en: v.en, bn: v.bn, ar: v.ar || '' } })} />
        <BiField label={t('Message')} rows={3} value={u.body} onChange={v => setU({ body: { en: v.en, bn: v.bn, ar: v.ar || '' } })} />
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label={t('Button')}>
            <select className={input} value={u.action} onChange={e => setU({ action: e.target.value as PopupAction })}>{actions.map(a => <option key={a.v} value={a.v}>{a.label}</option>)}</select>
          </Field>
          {u.action === 'link' && <Field label={t('Link')} hint={u.link && !safeLink(u.link) ? t('This link will not be used: start it with /, # or https://') : t('A page like /blog or a full https:// link.')}><input className={input} dir="ltr" placeholder="/blog" value={u.link} onChange={e => setU({ link: e.target.value.trim() })} /></Field>}
          <Field label={t('Show after (seconds)')}><input type="number" min={0} max={60} className={input} value={u.delay} onChange={e => setU({ delay: Number(e.target.value) })} /></Field>
        </div>
        {u.action !== 'none' && <BiField label={t('Button text (optional)')} value={u.button} onChange={v => setU({ button: { en: v.en, bn: v.bn, ar: v.ar || '' } })} />}
        <Schedule from={u.from} until={u.until} tz={tz} onChange={setU} />
        <div>
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2"><span className="text-sm font-bold text-a-ink">{t('Preview')}</span><LangPick lang={lang} onChange={setLang} /></div>
          <div dir={lang === 'ar' ? 'rtl' : 'ltr'} lang={lang} className="mx-auto max-w-sm overflow-hidden rounded-[1.5rem] border border-a-line bg-white text-slate-800 shadow-xl">
            <div className="relative bg-gradient-to-br from-purple-700 to-fuchsia-600 px-5 pb-5 pt-6 text-white">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-2.5 py-0.5 text-[0.7rem] font-bold"><Sparkles size={12} aria-hidden />{t('Offer')}</span>
              <p className="mt-2 text-xl font-extrabold leading-tight">{title || <span className="opacity-60">{t('Title')}</span>}</p>
              <X size={18} className="absolute end-3 top-3 opacity-80" aria-hidden />
            </div>
            <div className="p-5">
              <p className="whitespace-pre-line text-sm">{body || <span className="text-slate-400">{t('Message')}</span>}</p>
              {u.action !== 'none' && <span className="mt-4 flex w-full items-center justify-center gap-2 rounded-full bg-gradient-to-r from-purple-600 to-fuchsia-600 py-2.5 text-sm font-bold text-white">
                {u.action === 'book' ? <CalendarCheck size={15} aria-hidden /> : u.action === 'whatsapp' ? <MessageCircle size={15} aria-hidden /> : <ExternalLink size={15} aria-hidden />}{btn || defaultBtn}
              </span>}
            </div>
          </div>
        </div>
      </div>
    </Card>
  );
};

/** Settings → Promotions → Reviews display: which approved reviews the website shows, in what order and where. */
export const ReviewDisplayCard = ({ doc, update, onOpenReviews }: P & { onOpenReviews?: () => void }) => {
  const t = useT();
  const d = reviewDisplayOf(doc.settings);
  const set = (patch: Partial<ReviewDisplay>) => update({ settings: { ...doc.settings, reviewDisplay: { ...d, ...patch } } });
  const shown = applyReviewDisplay(doc.testimonials, d);
  const visible = doc.testimonials.filter(x => x.visible).length;
  const orders: { v: ReviewOrder; label: string }[] = [{ v: 'manual', label: t('My order (Reviews page)') }, { v: 'newest', label: t('Newest first') }, { v: 'rating', label: t('Highest rating first') }];
  const pages: Record<ReviewPage, string> = { home: t('Home'), teaching: t('Teaching'), projects: t('Projects') };
  return (
    <Card title={t('Reviews display')} hint={t('How approved reviews appear on the website. Approving, hiding and editing single reviews stays on the Reviews page.')}
      action={onOpenReviews && <button type="button" onClick={onOpenReviews} className="text-sm font-semibold text-fuchsia-600 hover:underline">{t('Open Reviews')}</button>}>
      <div className="space-y-5">
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label={t('Lowest rating shown')}>
            <select className={input} value={d.minRating} onChange={e => set({ minRating: Number(e.target.value) })}>
              {[1, 2, 3, 4, 5].map(n => <option key={n} value={n}>{n === 1 ? t('All ratings') : t('{n} stars and up', { n })}</option>)}
            </select>
          </Field>
          <Field label={t('How many')} hint={t('0 = all')}><input type="number" min={0} max={50} className={input} value={d.max} onChange={e => set({ max: Number(e.target.value) })} /></Field>
          <Field label={t('Order')}><select className={input} value={d.order} onChange={e => set({ order: e.target.value as ReviewOrder })}>{orders.map(o => <option key={o.v} value={o.v}>{o.label}</option>)}</select></Field>
        </div>
        <Toggle checked={d.hideSamples} onChange={hideSamples => set({ hideSamples })}>{t('Hide the built-in sample reviews')}</Toggle>
        <div>
          <p className="mb-2 text-sm font-bold text-a-ink">{t('Show the reviews on')}</p>
          <div className="flex flex-wrap gap-x-6 gap-y-2">
            {REVIEW_PAGES.map(pg => <Toggle key={pg} checked={d.pages.includes(pg)} onChange={on => set({ pages: on ? REVIEW_PAGES.filter(x => x === pg || d.pages.includes(x)) : d.pages.filter(x => x !== pg) })}>{pages[pg]}</Toggle>)}
          </div>
        </div>
        <div className="rounded-xl border border-a-line bg-a-hover/40 p-3.5 text-sm text-a-ink-2">
          <p className="font-semibold">{t('{n} of {total} visible reviews are shown.', { n: shown.length, total: visible })}</p>
          <ul className="mt-2 space-y-1">
            {shown.slice(0, 5).map(r => <li key={r.id} className="flex items-center gap-2 truncate"><span className="inline-flex shrink-0 items-center gap-0.5 text-amber-500">{r.rating}<Star size={12} fill="currentColor" aria-hidden /></span><span className="truncate">{r.name.en} — “{r.quote.en}”</span></li>)}
            {shown.length > 5 && <li className="text-a-faint">{t('and {n} more', { n: shown.length - 5 })}</li>}
          </ul>
        </div>
      </div>
    </Card>
  );
};

/** Is anything from Promotions on the site today? (for the tab header) */
export const promoLive = (doc: SiteDocT) => {
  const p = promoOf(doc.settings);
  const today = dateIn(doc.appointments?.timezone || 'Asia/Dhaka');
  return (p.ticker.on && inWindow(p.ticker, today) ? 1 : 0) + (p.popup.on && inWindow(p.popup, today) ? 1 : 0);
};
