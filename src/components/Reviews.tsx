import React, { useCallback, useEffect, useState } from 'react';
import { tl } from '../i18n';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowLeft, ArrowRight, MessageSquarePlus, Quote, Star } from 'lucide-react';
import type { Lang, SiteSettings, Testimonial } from '../data/siteData';

const grads = ['from-fuchsia-500 to-purple-600', 'from-sky-500 to-indigo-600', 'from-amber-400 to-orange-600', 'from-emerald-500 to-teal-600', 'from-pink-500 to-rose-600'];

const useVisibleCount = () => {
  const [n, setN] = useState(3);
  useEffect(() => {
    const f = () => setN(window.innerWidth >= 1536 ? 4 : window.innerWidth >= 1024 ? 3 : window.innerWidth >= 700 ? 2 : 1);
    f(); window.addEventListener('resize', f); return () => window.removeEventListener('resize', f);
  }, []);
  return n;
};

export const ReviewsCarousel = ({ lang, items, settings, heading }: { lang: Lang; items: Testimonial[]; settings: SiteSettings; heading: React.ReactNode }) => {
  const bn = lang === 'bn';
  const list = items.filter(t => t.visible);
  const per = useVisibleCount();
  const pages = Math.max(1, Math.ceil(list.length / per));
  const [page, setPage] = useState(0);
  const [paused, setPaused] = useState(false);

  useEffect(() => { if (page >= pages) setPage(0); }, [pages, page]);
  const go = useCallback((d: number) => setPage(p => (p + d + pages) % pages), [pages]);
  useEffect(() => {
    if (paused || pages < 2) return;
    const t = setInterval(() => go(1), 6500);
    return () => clearInterval(t);
  }, [paused, pages, go]);

  const msg = encodeURIComponent(tl("Assalamu Alaikum, I'd like to share a review about your work.", 'আসসালামু আলাইকুম, আমি আপনার কাজ সম্পর্কে একটি রিভিউ দিতে চাই।'));
  const slice = list.slice(page * per, page * per + per);

  return (
    <section id="testimonials" className="section-pad border-t border-fuchsia-200 dark:border-fuchsia-900/30" onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)}>
      <div className="container-site">
        <div className="flex flex-wrap items-end justify-between gap-4">
          {heading}
          <a href={`https://wa.me/${settings.whatsapp}?text=${msg}`} target="_blank" rel="noreferrer" className="mb-12 inline-flex items-center gap-2 rounded-xl border border-fuchsia-400/40 bg-fuchsia-500/10 px-4 py-2.5 text-xs font-bold uppercase tracking-widest text-fuchsia-600 dark:text-fuchsia-300 transition-colors hover:bg-fuchsia-500/20">
            <MessageSquarePlus size={15} />{tl('Write a review', 'রিভিউ দিন')}
          </a>
        </div>

        {list.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-fuchsia-400/40 p-12 text-center text-sm text-slate-500">{tl('No reviews yet — be the first to share one.', 'এখনো কোনো রিভিউ নেই — প্রথম রিভিউটি আপনার হতে পারে।')}</div>
        ) : (
          <>
            <div className="grid gap-6" style={{ gridTemplateColumns: `repeat(${per}, minmax(0, 1fr))` }}>
              <AnimatePresence mode="wait">
                {slice.map((t, i) => (
                  <motion.figure key={t.id + page} initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -12 }} transition={{ duration: 0.4, delay: i * 0.08 }}
                    className="group relative flex flex-col overflow-hidden rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#12042b]/80 p-7 backdrop-blur transition-colors hover:border-fuchsia-400/60">
                    <Quote size={44} className="absolute right-5 top-5 text-fuchsia-500/15" />
                    <div className="flex gap-0.5" aria-label={`${t.rating} / 5`}>
                      {[1, 2, 3, 4, 5].map(n => <Star key={n} size={16} className={n <= t.rating ? 'text-amber-400' : 'text-slate-300 dark:text-white/20'} fill={n <= t.rating ? 'currentColor' : 'none'} />)}
                    </div>
                    <blockquote className="relative mt-4 flex-1 text-sm leading-relaxed text-slate-600 dark:text-slate-300">“{t.quote[lang]}”</blockquote>
                    <figcaption className="mt-6 flex items-center gap-3">
                      <span className={`flex h-11 w-11 items-center justify-center rounded-full bg-gradient-to-br ${grads[(page * per + i) % grads.length]} text-sm font-bold text-white shadow-lg`}>{t.name[lang].charAt(0)}</span>
                      <span>
                        <span className="block text-sm font-bold text-slate-900 dark:text-white">{t.name[lang]}</span>
                        <span className="block text-[12.5px] font-semibold uppercase tracking-wider text-fuchsia-600 dark:text-fuchsia-300">{t.role[lang]}</span>
                      </span>
                    </figcaption>
                  </motion.figure>
                ))}
              </AnimatePresence>
            </div>
            {pages > 1 && (
              <div className="mt-8 flex items-center justify-center gap-4">
                <button onClick={() => go(-1)} aria-label="Previous" className="flex h-10 w-10 items-center justify-center rounded-full border border-slate-300 dark:border-white/20 text-slate-600 dark:text-slate-300 hover:border-fuchsia-500 hover:text-fuchsia-500"><ArrowLeft size={16} /></button>
                <div className="flex gap-2">
                  {Array.from({ length: pages }).map((_, i) => (
                    <button key={i} onClick={() => setPage(i)} aria-label={`Page ${i + 1}`} className={`h-2 rounded-full transition-all ${i === page ? 'w-7 bg-fuchsia-500' : 'w-2 bg-slate-300 dark:bg-white/25'}`} />
                  ))}
                </div>
                <button onClick={() => go(1)} aria-label="Next" className="flex h-10 w-10 items-center justify-center rounded-full border border-slate-300 dark:border-white/20 text-slate-600 dark:text-slate-300 hover:border-fuchsia-500 hover:text-fuchsia-500"><ArrowRight size={16} /></button>
              </div>
            )}
          </>
        )}
      </div>
    </section>
  );
};
