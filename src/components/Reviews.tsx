import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { isRtl, tl } from '../i18n';
import { useReducedMotion } from 'motion/react';
import { ChevronLeft, ChevronRight, MessageSquarePlus, Pause, Play, Quote, Star } from 'lucide-react';
import type { Lang, Testimonial } from '../data/siteData';
import { SERVICE_LABEL, type ReviewService } from '../../shared/reviews';

const grads = ['from-fuchsia-500 to-purple-600', 'from-sky-500 to-indigo-600', 'from-amber-400 to-orange-600', 'from-emerald-500 to-teal-600', 'from-pink-500 to-rose-600'];
const SPEED = 34; // px per second while drifting
const GAP = 24;   // px between cards (matches gap-6)

const ReviewCard = ({ t, lang, i }: { t: Testimonial; lang: Lang; i: number }) => {
  const svc = t.service && t.service in SERVICE_LABEL ? SERVICE_LABEL[t.service as ReviewService][lang] : '';
  return (
    <figure dir={isRtl(lang) ? 'rtl' : 'ltr'} className="relative flex w-[78vw] max-w-[340px] shrink-0 flex-col rounded-2xl border border-slate-200 bg-white p-6 shadow-sm transition-colors hover:border-fuchsia-400/60 dark:border-white/10 dark:bg-[#12042b]/90 sm:w-[340px] sm:max-w-none sm:p-7 lg:w-[360px]">
      <Quote size={40} className="absolute end-5 top-5 text-fuchsia-500/15" aria-hidden="true" />
      <div className="flex items-center gap-2">
        <div className="flex gap-0.5" role="img" aria-label={`${t.rating} / 5`}>
          {[1, 2, 3, 4, 5].map(n => <Star key={n} size={15} className={n <= t.rating ? 'text-amber-400' : 'text-slate-300 dark:text-white/20'} fill={n <= t.rating ? 'currentColor' : 'none'} />)}
        </div>
        {t.sample && <span className="rounded-full border border-slate-300 px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:border-white/15 dark:text-slate-400">{tl('Sample', 'নমুনা', 'نموذج')}</span>}
      </div>
      <blockquote className="mt-4 flex-1 text-[15px] leading-relaxed text-slate-600 dark:text-slate-300">“{t.quote[lang] || t.quote.en}”</blockquote>
      <figcaption className="mt-6 flex items-center gap-3">
        {t.photo
          ? <img src={t.photo} alt="" loading="lazy" className="h-11 w-11 shrink-0 rounded-full object-cover ring-2 ring-fuchsia-500/30" />
          : <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-gradient-to-br ${grads[i % grads.length]} text-sm font-bold text-white shadow-lg`}>{(t.name[lang] || t.name.en).charAt(0)}</span>}
        <span className="min-w-0">
          <span className="block truncate text-sm font-bold text-slate-900 dark:text-white">{t.name[lang] || t.name.en}</span>
          <span className="block truncate text-[12.5px] font-semibold uppercase tracking-wider text-fuchsia-600 dark:text-fuchsia-300">{t.role[lang] || t.role.en}</span>
        </span>
      </figcaption>
      {svc && <span className="mt-4 self-start rounded-full bg-fuchsia-500/10 px-3 py-1 text-xs font-semibold text-fuchsia-700 dark:text-fuchsia-300">{svc}</span>}
    </figure>
  );
};

/**
 * Reviews drift slowly and continuously (a seamless loop of two copies). Hover, focus or touch pauses it;
 * the side arrows glide one card; dragging or swiping moves it by hand. Short lists that fit simply sit centred.
 */
export const ReviewsCarousel = ({ lang, items, heading }: { lang: Lang; items: Testimonial[]; heading: React.ReactNode }) => {
  const list = items.filter(t => t.visible);
  const reduce = useReducedMotion();
  const viewRef = useRef<HTMLDivElement>(null);
  const setRef = useRef<HTMLDivElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const [loop, setLoop] = useState(true);
  const st = useRef({ offset: 0, pending: 0, setW: 0, hover: false, focus: false, drag: false, touchHold: 0, lastX: 0, moved: 0, stopped: false });
  // A visible pause button (WCAG 2.2.2): touch users cannot hover to stop the moving reviews.
  const [stopped, setStopped] = useState(false);
  st.current.stopped = stopped;

  // Measure one copy: loop only when the cards are wider than the space available.
  useLayoutEffect(() => {
    const measure = () => {
      const set = setRef.current, view = viewRef.current;
      if (!set || !view) return;
      st.current.setW = set.offsetWidth + GAP;
      setLoop(set.offsetWidth > view.clientWidth);
    };
    measure();
    const ro = new ResizeObserver(measure);
    if (setRef.current) ro.observe(setRef.current);
    if (viewRef.current) ro.observe(viewRef.current);
    return () => ro.disconnect();
  }, [list.length, lang]);

  useEffect(() => {
    if (!loop) { if (trackRef.current) trackRef.current.style.transform = ''; return; }
    let raf = 0, last = performance.now();
    const frame = (now: number) => {
      const s = st.current;
      const dt = Math.max(0, Math.min(0.05, (now - last) / 1000)); // a frame's timestamp can precede the effect's start
      last = now;
      const paused = s.stopped || s.hover || s.focus || s.drag || now < s.touchHold;
      if (!paused && !reduce) s.offset += SPEED * dt;
      if (s.pending) {
        const step = s.pending * (1 - Math.exp(-dt * 9));
        s.offset += step; s.pending -= step;
        if (Math.abs(s.pending) < 0.5) { s.offset += s.pending; s.pending = 0; }
      }
      if (s.setW > 0) s.offset = ((s.offset % s.setW) + s.setW) % s.setW;
      if (trackRef.current) trackRef.current.style.transform = `translate3d(${-s.offset}px,0,0)`;
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [loop, reduce]);

  const nudge = useCallback((dir: 1 | -1) => {
    const card = setRef.current?.firstElementChild as HTMLElement | null;
    st.current.pending += dir * ((card?.offsetWidth || 340) + GAP);
  }, []);

  const onPointerDown = (e: React.PointerEvent) => {
    if (!loop || (e.pointerType === 'mouse' && e.button !== 0)) return;
    const s = st.current;
    s.drag = true; s.lastX = e.clientX; s.moved = 0; s.pending = 0;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };
  const onPointerMove = (e: React.PointerEvent) => {
    const s = st.current;
    if (!s.drag) return;
    const dx = e.clientX - s.lastX;
    s.lastX = e.clientX; s.moved += Math.abs(dx);
    s.offset -= dx;
  };
  const endDrag = (e: React.PointerEvent) => {
    const s = st.current;
    if (!s.drag) return;
    s.drag = false;
    if (e.pointerType !== 'mouse') s.touchHold = performance.now() + 2500; // let a reader finish after a swipe
  };

  const arrow = 'absolute top-1/2 z-10 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full border border-slate-200 bg-white/90 text-slate-700 shadow-lg backdrop-blur transition hover:scale-105 hover:border-fuchsia-400 hover:text-fuchsia-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-fuchsia-400 dark:border-white/15 dark:bg-[#12042b]/90 dark:text-slate-200 dark:hover:text-fuchsia-300';
  const cards = (copy: number) => list.map((t, i) => <ReviewCard key={`${copy}-${t.id}`} t={t} lang={lang} i={i} />);

  return (
    <section id="testimonials" className="section-pad border-t border-fuchsia-200 dark:border-fuchsia-900/30">
      <div className="container-site">
        <div className="flex flex-wrap items-end justify-between gap-4">
          {heading}
          <a href="#review" className="-mt-6 mb-8 inline-flex sm:mt-0 sm:mb-12 items-center gap-2 rounded-xl border border-fuchsia-400/40 bg-fuchsia-500/10 px-4 py-2.5 text-xs font-bold uppercase tracking-widest text-fuchsia-700 transition hover:bg-fuchsia-500/20 dark:text-fuchsia-300">
            <MessageSquarePlus size={15} />{tl('Write a review', 'রিভিউ দিন', 'اكتب مراجعة')}
          </a>
        </div>

        {list.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-fuchsia-400/40 p-12 text-center text-sm text-slate-500">{tl('No reviews yet — be the first to share one.', 'এখনো কোনো রিভিউ নেই — প্রথম রিভিউটি আপনিই দিন।', 'لا توجد مراجعات بعد — كن أول من يشارك.')}</div>
        ) : (
          <div className="relative" role="region" aria-roledescription="carousel" aria-label={tl('Client and student reviews', 'ক্লায়েন্ট ও শিক্ষার্থীদের রিভিউ', 'مراجعات العملاء والطلاب')}
            onMouseEnter={() => { st.current.hover = true; }} onMouseLeave={() => { st.current.hover = false; }}
            onFocus={() => { st.current.focus = true; }} onBlur={() => { st.current.focus = false; }}>
            <div ref={viewRef} dir="ltr" className="overflow-hidden py-2"
              style={loop ? { maskImage: 'linear-gradient(to right, transparent, #000 6%, #000 94%, transparent)', WebkitMaskImage: 'linear-gradient(to right, transparent, #000 6%, #000 94%, transparent)' } : undefined}>
              <div ref={trackRef} className={`flex w-max items-stretch gap-6 will-change-transform ${loop ? 'cursor-grab select-none active:cursor-grabbing' : 'mx-auto'}`} style={{ touchAction: 'pan-y' }}
                onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={endDrag} onPointerCancel={endDrag}>
                <div ref={setRef} className="flex items-stretch gap-6">{cards(0)}</div>
                {loop && <div className="flex items-stretch gap-6" aria-hidden="true">{cards(1)}</div>}
              </div>
            </div>
            {loop && (
              <>
                <button type="button" onClick={() => nudge(-1)} aria-label={tl('Previous review', 'আগের রিভিউ', 'المراجعة السابقة')} className={`${arrow} -left-1 sm:-left-5`}><ChevronLeft size={20} style={{ transform: 'none' }} /></button>
                <button type="button" onClick={() => nudge(1)} aria-label={tl('Next review', 'পরের রিভিউ', 'المراجعة التالية')} className={`${arrow} -right-1 sm:-right-5`}><ChevronRight size={20} style={{ transform: 'none' }} /></button>
                {!reduce && <button type="button" onClick={() => setStopped(v => !v)} aria-pressed={stopped}
                  aria-label={stopped ? tl('Play the reviews', 'রিভিউ চালু করুন', 'تشغيل المراجعات') : tl('Pause the reviews', 'রিভিউ থামান', 'إيقاف المراجعات مؤقتًا')}
                  className="absolute -bottom-12 end-1 inline-flex h-10 items-center gap-1.5 rounded-full border border-slate-200 bg-white/80 px-3.5 text-xs font-bold text-slate-600 backdrop-blur hover:border-fuchsia-400 dark:border-white/10 dark:bg-white/5 dark:text-slate-300">
                  {stopped ? <Play size={14} /> : <Pause size={14} />}{stopped ? tl('Play', 'চালু', 'تشغيل') : tl('Pause', 'থামান', 'إيقاف')}
                </button>}
              </>
            )}
          </div>
        )}
      </div>
    </section>
  );
};
