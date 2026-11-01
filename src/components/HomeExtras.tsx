import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowLeft, ArrowRight, CalendarCheck, Download, MessageCircle, Sparkles, X } from 'lucide-react';
import { pickL, tl, type Lang } from '../i18n';
import { useSite } from '../data/siteContext';
import { withServiceExtras, type ServiceItem } from '../data/content';
import { startBooking } from './Appointment';
import { CropImg, brandPhoto } from './Brand';

const bnNum = (s: string) => s.replace(/\d/g, d => '০১২৩৪৫৬৭৮৯'[Number(d)]);
const num = (s: string, lang: Lang) => (lang === 'bn' ? bnNum(s) : s);

/** Open the booking section with a service already chosen. */
export const bookService = (typeId: string) => {
  startBooking(typeId);
  // The booking wizard scrolls itself into view; make sure the section exists on this page first.
  if (!document.getElementById('appointment')) window.location.href = '/#appointment';
};

export const waLink = (whatsapp: string, text: string) => `https://wa.me/${(whatsapp || '').replace(/\D/g, '')}?text=${encodeURIComponent(text)}`;

/* ---------- At a glance ---------- */
export const AtAGlance = ({ lang, projects, onResume }: { lang: Lang; projects: number; onResume: (e: React.MouseEvent) => void }) => {
  const { content } = useSite();
  const g = content.glance;
  const b = content.branding;
  const fill = (v: string) => v.replace('{projects}', String(projects)).replace('{services}', String(content.services.length));
  return (
    <section id="at-a-glance" className="section-pad border-t border-fuchsia-200 dark:border-fuchsia-900/30">
      <div className="container-site">
        <div className="grid items-center gap-8 rounded-[2rem] border border-slate-200 bg-white/80 p-6 shadow-xl dark:border-white/10 dark:bg-[#12042b]/80 sm:p-10 lg:grid-cols-[17rem_1fr] lg:gap-12">
          <div className="relative mx-auto h-48 w-48 overflow-hidden rounded-[2rem] border-4 border-white bg-white shadow-2xl shadow-fuchsia-900/30 dark:border-white/90 sm:h-64 sm:w-64">
            <CropImg src={brandPhoto(b)} crop={b.heroCrop} alt={pickL(g.heading, lang)} />
          </div>
          <div>
            <div className="mb-2 text-[13px] font-bold uppercase tracking-widest text-fuchsia-600 dark:text-fuchsia-300">{tl('At a glance', 'এক নজরে আমি', 'لمحة سريعة')}</div>
            <h2 className="font-display text-[clamp(1.6rem,1.2rem+1.6vw,2.5rem)] font-bold leading-tight text-slate-900 dark:text-white">{pickL(g.heading, lang)}</h2>
            <p className="mt-3 text-base leading-relaxed text-slate-600 dark:text-slate-300 sm:text-lg">{pickL(g.intro, lang)}</p>
            <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
              {g.stats.map(s => (
                <div key={s.id} className="rounded-2xl border border-slate-200 bg-slate-50 p-4 dark:border-white/10 dark:bg-white/5">
                  <div className="bg-gradient-to-r from-fuchsia-500 to-amber-400 bg-clip-text font-display text-2xl font-bold text-transparent sm:text-3xl">{num(fill(s.value), lang)}</div>
                  <div className="mt-1 text-[13px] font-semibold text-slate-600 dark:text-slate-300">{pickL(s.label, lang)}</div>
                </div>
              ))}
            </div>
            {g.facts.length > 0 && (
              <ul className="mt-4 flex flex-wrap gap-2">
                {g.facts.map(f => <li key={f.id} className="rounded-full border border-slate-200 bg-white px-3 py-1.5 text-[13px] font-semibold text-slate-700 dark:border-white/10 dark:bg-white/5 dark:text-slate-200">{f.emoji} {pickL(f.text, lang)}</li>)}
              </ul>
            )}
            <div className="mt-6 flex flex-wrap gap-3">
              <a href="/about" className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-purple-600 to-fuchsia-600 px-5 py-3 text-sm font-bold text-white shadow-lg shadow-fuchsia-900/25 hover:brightness-110">{tl('My full profile', 'আমার সম্পূর্ণ পরিচিতি', 'ملفي الكامل')}<ArrowRight size={16} className="rtl:rotate-180" /></a>
              <button type="button" onClick={onResume} className="inline-flex items-center gap-2 rounded-full border border-slate-300 px-5 py-3 text-sm font-bold text-slate-700 hover:border-fuchsia-400 dark:border-white/15 dark:text-slate-200"><Download size={16} />{tl('Download résumé', 'রিজিউম ডাউনলোড', 'تنزيل السيرة الذاتية')}</button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};

/* ---------- "What are you looking for?" + 3-step finder ---------- */
type Who = 'self' | 'family' | 'org';
type When = 'week' | 'month' | 'explore';

const useFinderServices = () => {
  const { content } = useSite();
  return useMemo(() => content.services.map(withServiceExtras), [content.services]);
};

const Choice = ({ on, onClick, children }: { on?: boolean; onClick: () => void; children: React.ReactNode }) => (
  <button type="button" onClick={onClick}
    className={`flex w-full items-center gap-3 rounded-2xl border px-4 py-3.5 text-left text-[15px] font-semibold transition ${on ? 'border-fuchsia-500 bg-fuchsia-500/10 text-slate-900 dark:text-white' : 'border-slate-200 bg-white text-slate-800 hover:border-fuchsia-400 dark:border-white/10 dark:bg-white/5 dark:text-slate-100'}`}>
    {children}
  </button>
);

const FinderModal = ({ lang, whatsapp, start, onClose }: { lang: Lang; whatsapp: string; start?: string; onClose: () => void }) => {
  const services = useFinderServices();
  const { appointments } = useSite();
  const options = services.filter(s => s.finder.show);
  const [need, setNeed] = useState<string>(start || '');
  const [who, setWho] = useState<Who | ''>('');
  const [when, setWhen] = useState<When | ''>('');
  const order: ('need' | 'who' | 'when' | 'result')[] = start ? ['who', 'when', 'result'] : ['need', 'who', 'when', 'result'];
  const [i, setI] = useState(0);
  const step = order[i];
  const next = () => setI(n => Math.min(order.length - 1, n + 1));
  useEffect(() => { const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose(); window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k); }, [onClose]);

  const svc = services.find(s => s.id === need) || options[0];
  const trial = appointments.types.find(t => t.active && t.trial);
  const bookId = svc?.id === 'quran' && who === 'family' && trial ? trial.id : svc?.bookType || '';
  const whoText = { self: tl('for myself', 'নিজের জন্য', 'لنفسي'), family: tl('for my child / family', 'সন্তান / পরিবারের জন্য', 'لطفلي / عائلتي'), org: tl('for a business / institution', 'ব্যবসা / প্রতিষ্ঠানের জন্য', 'لعمل / مؤسسة') };
  const whenText = { week: tl('this week', 'এই সপ্তাহে', 'هذا الأسبوع'), month: tl('this month', 'এই মাসে', 'هذا الشهر'), explore: tl('just exploring', 'শুধু জানতে চাই', 'أستكشف فقط') };
  const advice = when === 'week'
    ? tl('To start quickly, book a time today — the first conversation is where we agree the plan.', 'দ্রুত শুরু করতে আজই একটা সময় বুক করুন — প্রথম আলোচনাতেই পরিকল্পনা ঠিক হবে।', 'للبدء سريعًا احجز موعدًا اليوم — في أول حديث نتفق على الخطة.')
    : when === 'explore'
      ? tl('No pressure — a short call or a WhatsApp message is a good first step.', 'কোনো তাড়া নেই — একটা ছোট কল বা WhatsApp মেসেজ দিয়ে শুরু করতে পারেন।', 'لا عجلة — مكالمة قصيرة أو رسالة واتساب بداية جيدة.')
      : tl('Book a consultation and we will plan the work and timeline together.', 'একটা কনসালটেশন বুক করুন, কাজ আর সময়সূচি একসাথে ঠিক করব।', 'احجز استشارة وسنخطط للعمل والجدول معًا.');
  const waText = `Assalamu alaikum. I'm interested in ${svc?.title.en || ''} (${who ? whoText[who as Who] : ''}, ${when ? whenText[when as When] : ''}).`;

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-[120] flex items-end justify-center bg-black/50 p-0 backdrop-blur-sm sm:items-center sm:p-6" onClick={onClose} role="dialog" aria-modal="true" aria-label={tl('Find the right service', 'সঠিক সার্ভিস খুঁজুন', 'ابحث عن الخدمة المناسبة')}>
      <motion.div initial={{ y: 40, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 40, opacity: 0 }} onClick={e => e.stopPropagation()}
        className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-3xl bg-white p-6 shadow-2xl dark:bg-[#12042b] sm:rounded-3xl sm:p-7">
        <div className="flex items-center justify-between gap-3">
          <span className="text-[12.5px] font-bold uppercase tracking-widest text-fuchsia-600 dark:text-fuchsia-300">{step === 'result' ? tl('Our suggestion', 'আপনার জন্য সুপারিশ', 'اقتراحنا لك') : `${num(String(i + 1), lang)} / ${num(String(order.length - 1), lang)}`}</span>
          <button type="button" onClick={onClose} aria-label={tl('Close', 'বন্ধ করুন', 'إغلاق')} className="rounded-full p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-white/10"><X size={18} /></button>
        </div>
        <div className="mt-3 flex gap-1.5">{order.slice(0, -1).map((_, k) => <span key={k} className={`h-1.5 flex-1 rounded-full ${k <= i ? 'bg-gradient-to-r from-purple-600 to-fuchsia-500' : 'bg-slate-200 dark:bg-white/10'}`} />)}</div>

        {step === 'need' && (<>
          <h3 className="mt-5 font-display text-2xl font-bold text-slate-900 dark:text-white">{tl('What do you need?', 'আপনার কী দরকার?', 'ما الذي تحتاجه؟')}</h3>
          <div className="mt-4 space-y-2">{services.map(s => <Choice key={s.id} on={need === s.id} onClick={() => { setNeed(s.id); next(); }}><span className="text-xl">{s.finder.emoji}</span>{pickL(s.title, lang)}</Choice>)}</div>
        </>)}
        {step === 'who' && (<>
          <h3 className="mt-5 font-display text-2xl font-bold text-slate-900 dark:text-white">{tl('Who is it for?', 'কার জন্য?', 'لمن؟')}</h3>
          <div className="mt-4 space-y-2">{(['self', 'family', 'org'] as Who[]).map(w => <Choice key={w} on={who === w} onClick={() => { setWho(w); next(); }}><span className="text-xl">{w === 'self' ? '🙋' : w === 'family' ? '👨‍👩‍👧' : '🏢'}</span>{whoText[w]}</Choice>)}</div>
        </>)}
        {step === 'when' && (<>
          <h3 className="mt-5 font-display text-2xl font-bold text-slate-900 dark:text-white">{tl('When would you like to start?', 'কবে শুরু করতে চান?', 'متى تودّ البدء؟')}</h3>
          <div className="mt-4 space-y-2">{(['week', 'month', 'explore'] as When[]).map(w => <Choice key={w} on={when === w} onClick={() => { setWhen(w); next(); }}><span className="text-xl">{w === 'week' ? '⚡' : w === 'month' ? '📅' : '🔍'}</span>{whenText[w]}</Choice>)}</div>
        </>)}
        {step === 'result' && svc && (
          <div className="mt-5">
            <div className="rounded-2xl border border-emerald-400/40 bg-gradient-to-br from-emerald-500/10 to-fuchsia-500/10 p-5">
              <div className="text-3xl">{svc.finder.emoji}</div>
              <h3 className="mt-2 font-display text-2xl font-bold text-slate-900 dark:text-white">{pickL(svc.title, lang)}</h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">{pickL(svc.desc, lang)}</p>
              <p className="mt-3 text-sm font-semibold text-slate-800 dark:text-slate-100">{bookId && bookId === trial?.id ? tl('Start with a free trial class.', 'একটা ফ্রি ট্রায়াল ক্লাস দিয়ে শুরু করুন।', 'ابدأ بدرس تجريبي مجاني.') : advice}</p>
            </div>
            <div className="mt-4 grid gap-2 sm:grid-cols-2">
              <button type="button" onClick={() => { onClose(); bookService(bookId); }} className="flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-purple-600 to-fuchsia-600 px-4 py-3 text-sm font-bold text-white shadow-lg shadow-fuchsia-900/25 hover:brightness-110"><CalendarCheck size={16} />{tl('Book a session', 'সেশন বুক করুন', 'احجز جلسة')}</button>
              <a href={waLink(whatsapp, waText)} target="_blank" rel="noopener noreferrer" className="flex items-center justify-center gap-2 rounded-xl bg-[#25D366] px-4 py-3 text-sm font-bold text-white hover:brightness-105"><MessageCircle size={16} />WhatsApp</a>
            </div>
            <a href={svc.link} onClick={onClose} className="mt-3 inline-flex items-center gap-1.5 text-sm font-bold text-fuchsia-600 hover:underline dark:text-fuchsia-300">{tl('See details', 'বিস্তারিত দেখুন', 'عرض التفاصيل')}<ArrowRight size={15} className="rtl:rotate-180" /></a>
          </div>
        )}
        {i > 0 && <button type="button" onClick={() => setI(n => n - 1)} className="mt-5 inline-flex items-center gap-1.5 text-xs font-bold text-slate-500 hover:text-fuchsia-500"><ArrowLeft size={14} className="rtl:rotate-180" />{tl('Back', 'পেছনে', 'رجوع')}</button>}
      </motion.div>
    </motion.div>
  );
};

/** Chips under the hero; each opens the finder with that need already chosen. */
export const ServiceFinder = ({ lang, whatsapp }: { lang: Lang; whatsapp: string }) => {
  const options = useFinderServices().filter(s => s.finder.show);
  const [open, setOpen] = useState<string | null>(null);
  if (!options.length) return null;
  return (
    <section id="finder" className="gutter-x pb-4 pt-2">
      <div className="container-site">
        <div className="rounded-[1.75rem] border border-slate-200 bg-white/80 p-5 shadow-lg dark:border-white/10 dark:bg-[#12042b]/80 sm:p-7">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white sm:text-xl">{tl('What are you looking for?', 'আপনি কী খুঁজছেন?', 'عمّ تبحث؟')}</h2>
            <button type="button" onClick={() => setOpen('')} className="inline-flex items-center gap-1.5 text-[13px] font-bold text-fuchsia-600 hover:underline dark:text-fuchsia-300"><Sparkles size={14} />{tl('Not sure? Answer 3 quick questions', 'নিশ্চিত নন? ৩টা ছোট প্রশ্নের উত্তর দিন', 'لست متأكدًا؟ أجب عن 3 أسئلة قصيرة')}</button>
          </div>
          <div className="mt-4 grid grid-cols-2 gap-2.5 lg:grid-cols-4">
            {options.map(s => (
              <button key={s.id} type="button" onClick={() => setOpen(s.id)}
                className="group flex items-center gap-2.5 rounded-2xl border border-slate-200 bg-white px-3.5 py-3.5 text-left text-[14.5px] font-bold text-slate-800 transition hover:-translate-y-0.5 hover:border-fuchsia-400 hover:shadow-lg dark:border-white/10 dark:bg-white/5 dark:text-white sm:px-4 sm:text-base">
                <span className="text-xl sm:text-2xl">{s.finder.emoji}</span><span className="min-w-0 flex-1 leading-snug">{pickL(s.finder.label, lang)}</span>
                <ArrowRight size={16} className="shrink-0 text-fuchsia-500 transition-transform group-hover:translate-x-0.5 rtl:rotate-180" />
              </button>
            ))}
          </div>
        </div>
      </div>
      <AnimatePresence>{open !== null && <FinderModal lang={lang} whatsapp={whatsapp} start={open || undefined} onClose={() => setOpen(null)} />}</AnimatePresence>
    </section>
  );
};

/* ---------- desktop floating "Book" button ---------- */
export const FloatingBook = ({ enabled }: { enabled: boolean }) => {
  const [show, setShow] = useState(false);
  useEffect(() => {
    if (!enabled) return;
    const on = () => {
      const appt = document.getElementById('appointment');
      const r = appt?.getBoundingClientRect();
      const inView = !!r && r.top < window.innerHeight && r.bottom > 0;
      setShow(window.scrollY > 700 && !inView);
    };
    on();
    window.addEventListener('scroll', on, { passive: true });
    return () => window.removeEventListener('scroll', on);
  }, [enabled]);
  if (!enabled) return null;
  return (
    <AnimatePresence>
      {show && (
        <motion.a href="#appointment" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 20 }}
          onClick={e => { const el = document.getElementById('appointment'); if (el) { e.preventDefault(); el.scrollIntoView({ behavior: 'smooth', block: 'start' }); } }}
          className="fixed bottom-6 left-6 z-[90] hidden items-center gap-2 rounded-full bg-gradient-to-r from-purple-600 to-fuchsia-600 px-5 py-3.5 text-sm font-bold text-white shadow-xl shadow-fuchsia-900/40 hover:brightness-110 md:inline-flex rtl:left-auto rtl:right-6">
          <CalendarCheck size={18} />{tl('Book a session', 'সেশন বুক করুন', 'احجز جلسة')}
        </motion.a>
      )}
    </AnimatePresence>
  );
};

export type { ServiceItem };
