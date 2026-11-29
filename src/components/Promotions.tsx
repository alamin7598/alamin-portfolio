import React, { useEffect, useMemo, useRef, useState } from 'react';
import { CalendarCheck, ExternalLink, Megaphone, MessageCircle, Sparkles, X } from 'lucide-react';
import { tl, type Lang } from '../i18n';
import { dateIn, fingerprint, inWindow, pickTri, promoOf, tickerLines } from '../../shared/promotions';

/**
 * The website side of Settings → Promotions: a slim announcement bar above the menu and an offer pop-up.
 * Both stay inside their dates (owner's time zone), are easy to close, and stay out of the way: the bar remembers
 * a close for the visit, the pop-up for the visitor (until the owner changes it). Reduced-motion visitors get a
 * still bar; it pauses on hover and keyboard focus.
 */
type Settings = { promo?: unknown; whatsapp?: string };
const BAR_KEY = 'site-bar-closed';
const POPUP_KEY = 'site-popup-seen';
export const BAR_H = 36; // px

const read = (store: 'local' | 'session', k: string) => { try { return (store === 'local' ? localStorage : sessionStorage).getItem(k) || ''; } catch { return ''; } };
const write = (store: 'local' | 'session', k: string, v: string) => { try { (store === 'local' ? localStorage : sessionStorage).setItem(k, v); } catch { /* storage blocked: closes for this page only */ } };

/** Whether the bar shows (App moves the fixed menu down by BAR_H while it does), its lines, and close(). */
export const useAnnouncement = (settings: Settings, lang: Lang, tz: string) => {
  const t = useMemo(() => promoOf(settings as { promo?: unknown }).ticker, [settings]);
  const id = useMemo(() => fingerprint(t), [t]);
  const [closed, setClosed] = useState(() => read('session', BAR_KEY) === id);
  useEffect(() => { setClosed(read('session', BAR_KEY) === id); }, [id]);
  const lines = tickerLines(t, lang);
  const visible = t.on && !closed && lines.length > 0 && inWindow(t, dateIn(tz));
  return { visible, lines, link: t.link, close: () => { write('session', BAR_KEY, id); setClosed(true); } };
};

export const AnnouncementBar = ({ visible, lines, link, close, lang }: ReturnType<typeof useAnnouncement> & { lang: Lang }) => {
  if (!visible) return null;
  const row = lines.join('   •   ');
  const rtl = lang === 'ar';
  const inner = (
    <div className="promo-ticker-mask min-w-0 flex-1 overflow-hidden">
      {/* Two copies make the loop seamless; screen readers read one. Short text just sits still. */}
      <div className={`promo-ticker-track flex w-max gap-16 whitespace-nowrap ${rtl ? 'promo-ticker-rtl' : ''}`}>
        <span>{row}</span><span aria-hidden="true">{row}</span>
      </div>
    </div>
  );
  return (
    <div role="region" aria-label={tl('Announcement', 'ঘোষণা', 'إعلان')} dir={rtl ? 'rtl' : 'ltr'}
      className="promo-ticker fixed inset-x-0 top-0 z-[60] flex items-center gap-2 bg-gradient-to-r from-[#2a0a5e] via-[#6b21a8] to-[#2a0a5e] ps-3 pe-1 text-[0.8rem] font-medium text-white shadow-md" style={{ height: BAR_H }}>
      <Megaphone size={15} className="shrink-0 text-amber-300" aria-hidden="true" />
      {link
        ? <a href={link} {...(/^https?:/i.test(link) ? { target: '_blank', rel: 'noopener noreferrer' } : {})} className="flex min-w-0 flex-1 items-center gap-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70 rounded">{inner}<ExternalLink size={13} className="shrink-0 opacity-75" aria-hidden="true" /></a>
        : inner}
      <button type="button" onClick={close} aria-label={tl('Close announcement', 'ঘোষণা বন্ধ করুন', 'إغلاق الإعلان')} className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-white/75 hover:bg-white/10 hover:text-white">
        <X size={16} aria-hidden="true" />
      </button>
    </div>
  );
};

/** The offer pop-up: once per visitor for each version the owner saves, after a short delay, never over another dialog. */
export const PromoPopup = ({ settings, lang, tz, bookingsOn }: { settings: Settings; lang: Lang; tz: string; bookingsOn: boolean }) => {
  const u = useMemo(() => promoOf(settings as { promo?: unknown }).popup, [settings]);
  const id = useMemo(() => fingerprint(u), [u]);
  const [open, setOpen] = useState(false);
  const boxRef = useRef<HTMLDivElement>(null);
  const before = useRef<HTMLElement | null>(null);
  const title = pickTri(u.title, lang), body = pickTri(u.body, lang);
  const action = u.action === 'book' && !bookingsOn ? 'none' : u.action === 'link' && !u.link ? 'none' : u.action === 'whatsapp' && !String(settings.whatsapp || '').replace(/\D/g, '') ? 'none' : u.action;

  useEffect(() => {
    if (!u.on || !(title || body) || !inWindow(u, dateIn(tz)) || read('local', POPUP_KEY) === id) return;
    const timer = window.setTimeout(() => {
      if (document.querySelector('[role="dialog"][aria-modal="true"]')) return;
      before.current = document.activeElement as HTMLElement | null;
      setOpen(true);
    }, u.delay * 1000);
    return () => window.clearTimeout(timer);
  }, [u, id, tz, title, body]);

  const close = () => { write('local', POPUP_KEY, id); setOpen(false); before.current?.focus?.({ preventScroll: true }); };
  useEffect(() => {
    if (!open) return;
    boxRef.current?.querySelector<HTMLElement>('button, a')?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close();
      if (e.key === 'Tab' && boxRef.current) {
        // Keep keyboard focus inside the pop-up while it is open
        const items = [...boxRef.current.querySelectorAll<HTMLElement>('button, a')];
        const first = items[0], last = items[items.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last?.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first?.focus(); }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!open) return null;

  const label = pickTri(u.button, lang) || (action === 'book' ? tl('Book a session', 'সেশন বুক করুন', 'احجز جلسة') : action === 'whatsapp' ? tl('Chat on WhatsApp', 'হোয়াটসঅ্যাপে কথা বলুন', 'تحدث عبر واتساب') : tl('Open', 'খুলুন', 'فتح'));
  const btn = 'flex w-full items-center justify-center gap-2 rounded-full bg-gradient-to-r from-purple-600 to-fuchsia-600 py-3 text-sm font-bold text-white shadow-lg shadow-fuchsia-900/30 hover:brightness-110';
  const external = /^https?:/i.test(u.link);
  return (
    <div className="fixed inset-0 z-[300] flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-[#0b0220]/60 backdrop-blur-sm" onClick={close} aria-hidden="true" />
      <div ref={boxRef} role="dialog" aria-modal="true" aria-labelledby="promo-title" aria-describedby={body ? 'promo-body' : undefined} dir={lang === 'ar' ? 'rtl' : 'ltr'}
        className="relative w-full max-w-md overflow-hidden rounded-[1.75rem] bg-white text-slate-800 shadow-2xl dark:bg-[#12042b] dark:text-slate-100">
        <div className="relative bg-gradient-to-br from-purple-700 to-fuchsia-600 px-6 pb-6 pt-7 text-white">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold"><Sparkles size={13} aria-hidden="true" />{tl('Special', 'বিশেষ', 'عرض خاص')}</span>
          <h2 id="promo-title" className="mt-3 pe-8 text-2xl font-extrabold leading-tight">{title}</h2>
          <button type="button" onClick={close} aria-label={tl('Close', 'বন্ধ করুন', 'إغلاق')} className="absolute end-3 top-3 flex h-9 w-9 items-center justify-center rounded-full bg-white/10 hover:bg-white/20"><X size={18} aria-hidden="true" /></button>
        </div>
        <div className="p-6">
          {body && <p id="promo-body" className="whitespace-pre-line text-[0.95rem] leading-relaxed text-slate-600 dark:text-slate-300">{body}</p>}
          {action !== 'none' && (
            <div className="mt-5">
              {action === 'book' && <a href="#appointment" onClick={close} className={btn}><CalendarCheck size={16} aria-hidden="true" />{label}</a>}
              {action === 'whatsapp' && <a href={`https://wa.me/${String(settings.whatsapp).replace(/\D/g, '')}?text=${encodeURIComponent(title)}`} target="_blank" rel="noopener noreferrer" onClick={close} className={btn}><MessageCircle size={16} aria-hidden="true" />{label}</a>}
              {action === 'link' && <a href={u.link} {...(external ? { target: '_blank', rel: 'noopener noreferrer' } : {})} onClick={close} className={btn}>{label}{external && <ExternalLink size={15} aria-hidden="true" />}</a>}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
