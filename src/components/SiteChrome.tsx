import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowRight, Briefcase, CalendarCheck, Check, ChevronRight, GraduationCap, Headset, Languages, Mail, MessageCircle, Monitor, Moon, Phone, Send, Sun, Type, X } from 'lucide-react';
import { HoverMenu, siteMenuItem, siteMenuPanel } from './HoverMenu';
import { useModalFocus } from './useModalFocus';
import { startBooking } from './Appointment';
import { LANG_LABEL, tl, type Lang } from '../i18n';
import { chooserCategories, pickTri, typesOfCategory, type ActionButton, type ButtonAction, type CallChannel, type CallType, type SiteLook, type ThemeChoice } from '../../shared/siteLook';
import type { Identity } from '../../shared/features';
import type { AppointmentType, BookingCategory } from '../../shared/appointments';
import type { FeatureSettings } from '../../shared/features';

/* ------------------------------------------------------------------ wording */

/** A person says "I / my", an organisation "we / our" (Settings → Modules → Who is this site for). */
export const byWho = (who: Identity, person: string, org: string) => (who === 'organization' ? org : person);

/** The built-in text of a button, by what it does (used while the owner leaves its text empty). */
export const actionLabel = (action: ButtonAction, who: Identity, place: 'header' | 'hero' = 'hero') => {
  switch (action) {
    case 'chooser': return place === 'header' ? tl('Book a Call', 'কল বুক করুন', 'احجز مكالمة') : tl('Book a session', 'সেশন বুক করুন', 'احجز جلسة');
    case 'tutoring': return tl('Book a Class', 'ক্লাস বুক করুন', 'احجز درسًا');
    case 'service': return byWho(who, tl('Hire Me for a Project', 'প্রজেক্টের জন্য আমাকে নিন', 'وظّفني لمشروعك'), tl('Hire Us for a Project', 'প্রজেক্টের জন্য আমাদের নিন', 'وظّفنا لمشروعك'));
    case 'contact': return byWho(who, tl('Contact me', 'যোগাযোগ করুন', 'تواصل معي'), tl('Contact us', 'যোগাযোগ করুন', 'تواصل معنا'));
    case 'whatsapp': return tl('WhatsApp', 'হোয়াটসঅ্যাপ', 'واتساب');
    case 'call': return byWho(who, tl('Call me', 'কল করুন', 'اتصل بي'), tl('Call us', 'কল করুন', 'اتصل بنا'));
    case 'link': return tl('Learn more', 'আরও জানুন', 'اعرف المزيد');
  }
};
export const buttonText = (b: ActionButton, lang: Lang, who: Identity, place: 'header' | 'hero' = 'hero') => pickTri(b.label, lang) || actionLabel(b.action, who, place);

/* ------------------------------------------------------------------ actions */

const OPEN_CHOOSER = 'open-book-chooser';
const OPEN_CALL = 'open-call-menu';
/** Open the Tutoring / Service chooser (or, with a category, that category's booking list straight away). */
export const openBookChooser = (category?: BookingCategory) => window.dispatchEvent(new CustomEvent(OPEN_CHOOSER, { detail: { category } }));
export const openCallMenu = () => window.dispatchEvent(new CustomEvent(OPEN_CALL));
const toSection = (id: string) => {
  const el = document.getElementById(id);
  if (el) { el.scrollIntoView({ behavior: 'smooth', block: 'start' }); return true; }
  return false;
};

/** The address a button links to (also what a visitor without JavaScript, or a search engine, follows). */
export const actionHref = (b: Pick<ActionButton, 'action' | 'href'>, whatsapp: string) => {
  switch (b.action) {
    case 'link': return b.href || '#contact';
    case 'whatsapp': return whatsapp.replace(/\D/g, '') ? `https://wa.me/${whatsapp.replace(/\D/g, '')}` : '#contact';
    case 'contact': case 'call': return '#contact';
    default: return '#appointment';
  }
};

/** A button from the settings (hero, header): a real link, with the booking actions run in the page. */
export const ActionLink = ({ b, whatsapp, className, children, onDone, testId }: { b: ActionButton; whatsapp: string; className: string; children: React.ReactNode; onDone?: () => void; testId?: string }) => {
  const href = actionHref(b, whatsapp);
  const external = /^https?:/.test(href);
  const onClick = (e: React.MouseEvent) => {
    onDone?.();
    if (b.action === 'link' || b.action === 'whatsapp') return;
    e.preventDefault();
    if (b.action === 'chooser') openBookChooser();
    else if (b.action === 'tutoring' || b.action === 'service') openBookChooser(b.action);
    else if (b.action === 'call') openCallMenu();
    else if (!toSection('contact')) window.location.href = '/#contact';
  };
  return <a href={href} onClick={onClick} className={className} data-testid={testId} {...(external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}>{children}</a>;
};

/* ------------------------------------------------------------------ header tools */

const toolBtn = 'relative flex h-[34px] w-[34px] items-center justify-center rounded-full border border-slate-200 dark:border-white/10 bg-white dark:bg-white/[0.06] shadow-sm transition-all hover:scale-105 hover:border-fuchsia-300 dark:hover:border-fuchsia-400/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-fuchsia-400 aria-expanded:border-fuchsia-400';
export const TEXT_SIZES = [0, 1, 2] as const;

/**
 * Language · text size · theme, each a small menu like the dashboard's: hover (mouse), tap or keyboard opens it, one
 * click picks. The language list holds only the languages switched on in Settings → Website → Languages.
 */
export const HeaderTools = ({ id = 'site', lang, langs, onLang, theme, onTheme, dark, size, onSize, show, extra }: {
  id?: string;
  lang: Lang; langs: Lang[]; onLang: (l: Lang) => void;
  theme: ThemeChoice; onTheme: (t: ThemeChoice) => void; dark: boolean;
  size: number; onSize: (n: number) => void;
  show: { language: boolean; theme: boolean; textSize: boolean };
  /** More buttons inside the same pill (the admin shield). */
  extra?: React.ReactNode;
}) => {
  const sizeName = [tl('Small', 'ছোট', 'صغير'), tl('Normal', 'স্বাভাবিক', 'عادي'), tl('Large', 'বড়', 'كبير')];
  const themes: [ThemeChoice, typeof Sun, string][] = [
    ['light', Sun, tl('Light', 'লাইট', 'فاتح')], ['dark', Moon, tl('Dark', 'ডার্ক', 'داكن')], ['system', Monitor, tl('Same as device', 'ডিভাইসের মতো', 'مثل الجهاز')],
  ];
  const any = (show.language && langs.length > 1) || show.textSize || show.theme || extra;
  if (!any) return null;
  return (
    <div role="group" aria-label={tl('Display settings', 'প্রদর্শন সেটিংস', 'إعدادات العرض')} className="flex items-center gap-1 rounded-full border border-slate-200 dark:border-white/10 bg-slate-100/80 dark:bg-slate-800/60 p-1 backdrop-blur">
      {show.language && langs.length > 1 && (
        <HoverMenu id={`${id}-lang`} label={`${tl('Language', 'ভাষা', 'اللغة')}: ${LANG_LABEL[lang]}`} buttonClassName={toolBtn} panelClassName={siteMenuPanel}
          button={<Languages size={15} className="text-amber-500 dark:text-amber-400" aria-hidden />}>
          {close => langs.map(l => (
            <button key={l} type="button" role="menuitemradio" aria-checked={l === lang} lang={l} className={siteMenuItem}
              data-testid={`${id}-lang-${l}`} onClick={() => { onLang(l); close(); }}>
              <span className={l === 'bn' ? 'font-bengali' : l === 'ar' ? 'font-arabic' : ''}>{LANG_LABEL[l]}</span>{l === lang && <Check size={15} aria-hidden />}
            </button>
          ))}
        </HoverMenu>
      )}
      {show.textSize && (
        <HoverMenu id={`${id}-text`} label={`${tl('Text size', 'লেখার আকার', 'حجم الخط')}: ${sizeName[size]}`} buttonClassName={toolBtn} panelClassName={siteMenuPanel}
          button={<><Type size={15} className="text-fuchsia-600 dark:text-fuchsia-300" aria-hidden />{size !== 1 && <span className="absolute -end-0.5 -top-0.5 grid h-3.5 w-3.5 place-items-center rounded-full bg-fuchsia-600 text-[9px] font-black text-white">{size === 2 ? '+' : '−'}</span>}</>}>
          {close => TEXT_SIZES.map(n => (
            <button key={n} type="button" role="menuitemradio" aria-checked={n === size} className={siteMenuItem} data-testid={`${id}-text-${n}`} onClick={() => { onSize(n); close(); }}>
              <span className={n === 0 ? 'text-[13px]' : n === 2 ? 'text-[17px]' : ''}>{sizeName[n]}</span>{n === size && <Check size={15} aria-hidden />}
            </button>
          ))}
        </HoverMenu>
      )}
      {show.theme && (
        <HoverMenu id={`${id}-theme`} label={tl('Theme', 'থিম', 'المظهر')} buttonClassName={toolBtn} panelClassName={siteMenuPanel}
          button={dark ? <Moon size={15} className="text-amber-300" aria-hidden /> : <Sun size={15} className="text-amber-500" aria-hidden />}>
          {close => themes.map(([c, I, name]) => (
            <button key={c} type="button" role="menuitemradio" aria-checked={c === theme} className={siteMenuItem} data-testid={`${id}-theme-${c}`} onClick={() => { onTheme(c); close(); }}>
              <span className="flex items-center gap-2"><I size={15} aria-hidden />{name}</span>{c === theme && <Check size={15} aria-hidden />}
            </button>
          ))}
        </HoverMenu>
      )}
      {extra}
    </div>
  );
};

/* ------------------------------------------------------------------ call menu */

export const WhatsAppGlyph = ({ size = 18 }: { size?: number }) => (
  <svg xmlns="http://www.w3.org/2000/svg" width={size} height={size} fill="currentColor" viewBox="0 0 16 16" aria-hidden="true">
    <path d="M13.601 2.326A7.85 7.85 0 0 0 7.994 0C3.627 0 .068 3.558.064 7.926c0 1.399.366 2.76 1.057 3.965L0 16l4.204-1.102a7.9 7.9 0 0 0 3.79.965h.004c4.368 0 7.926-3.558 7.93-7.93A7.9 7.9 0 0 0 13.6 2.326zM7.994 14.521a6.6 6.6 0 0 1-3.356-.92l-.24-.144-2.494.654.666-2.433-.156-.251a6.56 6.56 0 0 1-1.007-3.505c0-3.626 2.957-6.584 6.591-6.584a6.56 6.56 0 0 1 4.66 1.931 6.56 6.56 0 0 1 1.928 4.66c-.004 3.639-2.961 6.592-6.592 6.592m3.615-4.934c-.197-.099-1.17-.578-1.353-.646-.182-.065-.315-.099-.445.099-.133.197-.513.646-.627.775-.114.133-.232.148-.43.05-.197-.1-.836-.308-1.592-.985-.59-.525-.985-1.175-1.103-1.372-.114-.198-.011-.304.088-.403.087-.088.197-.232.296-.346.1-.114.133-.198.198-.33.065-.134.034-.248-.015-.347-.05-.099-.445-1.076-.612-1.47-.16-.389-.323-.335-.445-.34-.114-.007-.247-.007-.38-.007a.73.73 0 0 0-.529.247c-.182.198-.691.677-.691 1.654s.71 1.916.81 2.049c.098.133 1.394 2.132 3.383 2.992.47.205.84.326 1.129.418.475.152.904.129 1.246.08.38-.058 1.171-.48 1.338-.943.164-.464.164-.86.114-.943-.049-.084-.182-.133-.38-.232" />
  </svg>
);

const CALL_STYLE: Record<CallType, { bg: string; icon: React.ReactNode }> = {
  phone: { bg: 'bg-gradient-to-br from-purple-600 to-fuchsia-600 text-white', icon: <Phone size={17} aria-hidden /> },
  whatsapp: { bg: 'bg-[#25D366] text-white', icon: <WhatsAppGlyph size={17} /> },
  telegram: { bg: 'bg-[#229ED9] text-white', icon: <Send size={16} aria-hidden /> },
  viber: { bg: 'bg-[#7360F2] text-white', icon: <Phone size={16} aria-hidden /> },
  messenger: { bg: 'bg-[#0084FF] text-white', icon: <MessageCircle size={17} aria-hidden /> },
  email: { bg: 'bg-slate-700 text-white dark:bg-white/15', icon: <Mail size={16} aria-hidden /> },
};
export const callTypeName = (t: CallType) => ({
  phone: tl('Call', 'কল', 'اتصال'), whatsapp: 'WhatsApp', telegram: 'Telegram', viber: 'Viber', messenger: 'Messenger', email: tl('Email', 'ইমেইল', 'البريد الإلكتروني'),
}[t]);

/** The list inside the call menu: the fastest two (WhatsApp, a call) as big tiles, the rest as rows. */
const CallList = ({ channels, lang, onPick }: { channels: CallChannel[]; lang: Lang; onPick?: () => void }) => {
  const tiles = channels.filter(c => c.type === 'whatsapp' || c.type === 'phone').slice(0, 2);
  const rest = channels.filter(c => !tiles.includes(c));
  const ext = (h: string) => (/^https?:/.test(h) ? { target: '_blank', rel: 'noopener noreferrer' } : {});
  return (
    <div className="space-y-2">
      {tiles.length > 0 && (
        <div className={`grid gap-2 ${tiles.length > 1 ? 'grid-cols-2' : ''}`}>
          {tiles.map((c, i) => (
            <a key={`t${i}`} href={c.href} onClick={onPick} {...ext(c.href)} className="flex flex-col items-center gap-1.5 rounded-2xl bg-slate-50 p-3 text-center outline-none transition hover:-translate-y-0.5 hover:bg-fuchsia-50 focus-visible:ring-2 focus-visible:ring-fuchsia-400 dark:bg-white/[0.05] dark:hover:bg-white/[0.09]">
              <span className={`flex h-11 w-11 items-center justify-center rounded-full ${CALL_STYLE[c.type].bg}`}>{CALL_STYLE[c.type].icon}</span>
              <span className="text-sm font-extrabold text-slate-900 dark:text-white">{pickTri(c.label, lang) || callTypeName(c.type)}</span>
              <span className="max-w-full truncate text-xs text-slate-500 dark:text-slate-400" dir="ltr">{c.value}</span>
            </a>
          ))}
        </div>
      )}
      {rest.map((c, i) => (
        <a key={`r${i}`} href={c.href} onClick={onPick} {...ext(c.href)} className="group flex items-center gap-3 rounded-2xl p-2 outline-none transition hover:bg-fuchsia-50 focus-visible:bg-fuchsia-50 dark:hover:bg-white/[0.07] dark:focus-visible:bg-white/[0.07]">
          <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${CALL_STYLE[c.type].bg}`}>{CALL_STYLE[c.type].icon}</span>
          <span className="min-w-0 flex-1"><span className="block text-sm font-bold text-slate-900 dark:text-white">{pickTri(c.label, lang) || callTypeName(c.type)}</span><span className="block truncate text-xs text-slate-500 dark:text-slate-400" dir="ltr">{c.value}</span></span>
          <ChevronRight size={15} className="text-slate-400 transition-transform group-hover:translate-x-0.5" aria-hidden />
        </a>
      ))}
    </div>
  );
};

/** The header's (or footer's) call button: a small menu with every way to reach the owner. */
export const CallMenu = ({ id, channels, lang, who, label, buttonClassName, side = 'bottom', align = 'end', withText = false }: {
  id: string; channels: CallChannel[]; lang: Lang; who: Identity; label?: string; buttonClassName: string; side?: 'top' | 'bottom'; align?: 'start' | 'end'; withText?: boolean;
}) => {
  if (!channels.length) return null;
  const text = label || byWho(who, tl('Call or message me', 'কল বা মেসেজ করুন', 'اتصل بي أو راسلني'), tl('Call or message us', 'কল বা মেসেজ করুন', 'اتصل بنا أو راسلنا'));
  return (
    <HoverMenu id={id} label={text} side={side} align={align} hover={false} buttonClassName={buttonClassName} panelClassName={`${siteMenuPanel} w-[min(20rem,calc(100vw-2rem))] p-2`}
      button={<><Headset size={withText ? 15 : 16} aria-hidden />{withText && <span>{text}</span>}</>}>
      {close => <CallList channels={channels} lang={lang} onPick={close} />}
    </HoverMenu>
  );
};

/** Call menu as a sheet, opened by a button whose action is "call" (hero, phone bar). */
export const CallDialog = ({ channels, lang, who }: { channels: CallChannel[]; lang: Lang; who: Identity }) => {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => { const on = () => setOpen(true); window.addEventListener(OPEN_CALL, on); return () => window.removeEventListener(OPEN_CALL, on); }, []);
  useModalFocus(ref, open, () => setOpen(false));
  return (
    <AnimatePresence>
      {open && (
        <motion.div className="fixed inset-0 z-[130] flex items-end justify-center bg-slate-950/50 p-3 backdrop-blur-sm sm:items-center" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setOpen(false)}>
          <motion.div ref={ref} role="dialog" aria-modal="true" aria-labelledby="call-dialog-title" onClick={e => e.stopPropagation()} initial={{ y: 30, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 30, opacity: 0 }}
            className="w-full max-w-sm overflow-hidden rounded-3xl bg-white shadow-2xl dark:bg-[#12052e]">
            <div className="flex items-start justify-between gap-3 bg-gradient-to-r from-purple-600 to-fuchsia-600 px-5 py-4 text-white">
              <div>
                <p id="call-dialog-title" className="flex items-center gap-2 text-lg font-extrabold"><Headset size={18} aria-hidden />{byWho(who, tl('Call or message me', 'কল বা মেসেজ করুন', 'اتصل بي أو راسلني'), tl('Call or message us', 'কল বা মেসেজ করুন', 'اتصل بنا أو راسلنا'))}</p>
                <p className="text-sm text-white/85">{tl('Pick the way that suits you.', 'যেভাবে সুবিধা, সেভাবে যোগাযোগ করুন।', 'اختر الطريقة التي تناسبك.')}</p>
              </div>
              <button type="button" onClick={() => setOpen(false)} aria-label={tl('Close', 'বন্ধ করুন', 'إغلاق')} className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full hover:bg-white/15"><X size={18} /></button>
            </div>
            <div className="p-3"><CallList channels={channels} lang={lang} onPick={() => setOpen(false)} /></div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

/* ------------------------------------------------------------------ booking chooser */

const CARD: Record<BookingCategory, { emoji: string; Icon: typeof GraduationCap; title: () => string; desc: () => string; tint: string }> = {
  tutoring: {
    emoji: '🎓', Icon: GraduationCap, title: () => tl('Tutoring', 'টিউটরিং', 'التدريس'),
    desc: () => tl('Quran classes, a free trial class and programs.', 'কুরআনের ক্লাস, ফ্রি ট্রায়াল ক্লাস ও প্রোগ্রাম।', 'دروس القرآن ودرس تجريبي مجاني وبرامج.'),
    tint: 'from-emerald-500/15 to-teal-500/5 dark:from-emerald-400/15 dark:to-teal-400/5',
  },
  service: {
    emoji: '💼', Icon: Briefcase, title: () => tl('Service', 'সার্ভিস', 'الخدمات'),
    desc: () => tl('Web, AI and IT consultations.', 'ওয়েব, এআই ও আইটি পরামর্শ।', 'استشارات الويب والذكاء الاصطناعي والتقنية.'),
    tint: 'from-sky-500/15 to-indigo-500/5 dark:from-sky-400/15 dark:to-indigo-400/5',
  },
};
export const chooserTitle = (c: BookingCategory, look: SiteLook, lang: Lang) => pickTri(look.chooser[c].title, lang) || CARD[c].title();
export const chooserDesc = (c: BookingCategory, look: SiteLook, lang: Lang) => pickTri(look.chooser[c].desc, lang) || CARD[c].desc();

/** Start booking in one category; with no sessions of that kind, fall back to whatever can be booked, else contact. */
const startCategory = (c: BookingCategory, cats: BookingCategory[]) => {
  if (cats.includes(c)) { window.dispatchEvent(new CustomEvent('start-booking', { detail: { typeId: '', plan: '', category: c } })); return; }
  if (c === 'service' || !cats.length) { if (!toSection('contact')) window.location.href = '/#contact'; return; }
  startBooking('');
};

/**
 * "Book" (header, hero, floating button, phone bar) opens this: two big cards, Tutoring and Service, the owner's
 * first choice first and highlighted. Picking one opens the booking list with only that kind of session. With only
 * one kind bookable the chooser is skipped.
 */
export const BookChooser = ({ types, settings, look, lang }: { types: AppointmentType[]; settings: FeatureSettings; look: SiteLook; lang: Lang }) => {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const cats = chooserCategories(types, settings, look.bookingFirst);
  const catsRef = useRef(cats); catsRef.current = cats;
  useEffect(() => {
    const on = (e: Event) => {
      const want = (e as CustomEvent<{ category?: BookingCategory }>).detail?.category;
      const list = catsRef.current;
      if (want) return startCategory(want, list);
      if (list.length > 1) return setOpen(true);
      if (list.length === 1) return startCategory(list[0], list);
      startBooking('');
    };
    window.addEventListener(OPEN_CHOOSER, on);
    return () => window.removeEventListener(OPEN_CHOOSER, on);
  }, []);
  useModalFocus(ref, open, () => setOpen(false));
  const pick = (c: BookingCategory) => { setOpen(false); setTimeout(() => startCategory(c, catsRef.current), 60); };
  return (
    <AnimatePresence>
      {open && (
        <motion.div className="fixed inset-0 z-[130] flex items-end justify-center bg-slate-950/55 p-3 backdrop-blur-sm sm:items-center sm:p-6" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setOpen(false)} data-testid="book-chooser">
          <motion.div ref={ref} role="dialog" aria-modal="true" aria-labelledby="chooser-title" onClick={e => e.stopPropagation()}
            initial={{ y: 40, opacity: 0, scale: 0.98 }} animate={{ y: 0, opacity: 1, scale: 1 }} exit={{ y: 40, opacity: 0 }} transition={{ type: 'spring', damping: 26, stiffness: 320 }}
            className="relative w-full max-w-2xl overflow-hidden rounded-[1.75rem] border border-white/60 bg-white p-5 shadow-2xl shadow-fuchsia-950/30 dark:border-white/10 dark:bg-[#10042a] sm:p-7">
            <div aria-hidden className="pointer-events-none absolute -top-24 start-1/2 h-48 w-[28rem] -translate-x-1/2 rounded-full bg-fuchsia-500/20 blur-3xl rtl:translate-x-1/2" />
            <div className="relative flex items-start justify-between gap-3">
              <div>
                <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-fuchsia-700 dark:text-fuchsia-300"><CalendarCheck size={14} aria-hidden />{tl('Book a session', 'সেশন বুক করুন', 'احجز جلسة')}</p>
                <h2 id="chooser-title" className="mt-1 font-display text-2xl font-bold text-slate-900 dark:text-white">{tl('What would you like to book?', 'কী বুক করতে চান?', 'ماذا تريد أن تحجز؟')}</h2>
              </div>
              <button type="button" onClick={() => setOpen(false)} aria-label={tl('Close', 'বন্ধ করুন', 'إغلاق')} className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-slate-500 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-white/10"><X size={20} /></button>
            </div>
            <div className="relative mt-5 grid gap-3 sm:grid-cols-2 sm:gap-4">
              {cats.map((c, i) => {
                const k = CARD[c];
                const count = typesOfCategory(types, c).length;
                const first = i === 0;
                return (
                  <button key={c} type="button" onClick={() => pick(c)} data-testid={`chooser-${c}`}
                    className={`group relative flex flex-col items-start overflow-hidden rounded-3xl border-2 bg-gradient-to-br p-5 text-start transition hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-fuchsia-400/40 sm:p-6 ${k.tint} ${first ? 'border-fuchsia-500 shadow-lg shadow-fuchsia-900/15 dark:border-fuchsia-400' : 'border-slate-200 hover:border-fuchsia-300 dark:border-white/10 dark:hover:border-fuchsia-400/50'}`}>
                    {first && <span className="absolute end-4 top-4 rounded-full bg-gradient-to-r from-purple-600 to-fuchsia-600 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-white">{tl('Start here', 'এখান থেকে শুরু', 'ابدأ من هنا')}</span>}
                    <span className="text-5xl leading-none" aria-hidden>{k.emoji}</span>
                    <span className="mt-4 font-display text-xl font-bold text-slate-900 dark:text-white">{chooserTitle(c, look, lang)}</span>
                    <span className="mt-1.5 text-sm leading-relaxed text-slate-600 dark:text-slate-300">{chooserDesc(c, look, lang)}</span>
                    <span className="mt-4 inline-flex items-center gap-1.5 text-sm font-bold text-fuchsia-700 dark:text-fuchsia-300">
                      {count === 1 ? tl('1 session type', '১টি সেশন', 'نوع جلسة واحد') : tl(`${count} session types`, `${count.toLocaleString('bn-BD')}টি সেশন`, `${count} أنواع جلسات`)}
                      <ArrowRight size={15} className="transition-transform group-hover:translate-x-1 rtl:group-hover:-translate-x-1" aria-hidden />
                    </span>
                  </button>
                );
              })}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
