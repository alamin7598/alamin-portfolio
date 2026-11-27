import React, { useMemo, useRef, useState } from 'react';
import { useModalFocus } from './useModalFocus';
import { pickL, tl } from '../i18n';
import { AnimatePresence, motion } from 'motion/react';
import { BookOpen, Clock, GraduationCap, Headphones, Images, Play, X, Youtube } from 'lucide-react';
import type { Lang, SiteSettings } from '../data/siteData';
import { useSite } from '../data/siteContext';
import type { MediaCategory, MediaItem, PhotoItem } from '../data/content';

/** Accepts watch / youtu.be / shorts / embed / live links and returns the 11-char video id. */
export const youtubeId = (url: string): string => {
  const m = url.trim().match(/(?:youtu\.be\/|youtube(?:-nocookie)?\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/|live\/|v\/))([\w-]{11})/);
  return m ? m[1] : '';
};

const TONES: [string, string][] = [['#10b981', '#0d9488'], ['#d946ef', '#7c3aed'], ['#f59e0b', '#ea580c'], ['#38bdf8', '#2563eb'], ['#f43f5e', '#be123c'], ['#a3e635', '#16a34a']];
const ICONS = [BookOpen, Headphones, GraduationCap, Play, Images, Clock];
type Cat = { id: string; icon: React.ReactNode; label: { en: string; bn: string; ar?: string }; tone: [string, string] };
const toCats = (cats: MediaCategory[]): Cat[] => cats.map((c, i) => {
  const Icon = ICONS[i % ICONS.length];
  return { id: c.id, icon: <Icon size={16} />, label: c.name, tone: TONES[i % TONES.length] };
});

/** Generated cover for items that have no YouTube link yet. */
const Cover = ({ item, cats, big = false }: { item: MediaItem; cats: Cat[]; big?: boolean }) => {
  const cat = cats.find(c => c.id === item.category) || cats[0];
  const [a, c] = cat.tone;
  return (
    <div className="absolute inset-0 overflow-hidden" style={{ background: `linear-gradient(135deg, ${a}33, #12042b 55%, ${c}55)` }}>
      <svg viewBox="0 0 200 100" preserveAspectRatio="none" className="absolute inset-x-0 bottom-0 h-1/2 w-full opacity-60" aria-hidden>
        {Array.from({ length: 40 }, (_, i) => {
          const h = 10 + ((i * 37) % 31) + (i % 5) * 4;
          return <rect key={i} x={i * 5 + 1} y={100 - h} width="2.4" height={h} rx="1.2" fill={a} opacity={0.35 + (i % 4) * 0.15} />;
        })}
      </svg>
      <div className="absolute -right-8 -top-8 h-32 w-32 rounded-full blur-3xl" style={{ background: c, opacity: 0.35 }} />
      {big && <span className="absolute left-4 top-4 flex items-center gap-1.5 rounded-full bg-black/40 px-3 py-1 text-[12.5px] font-bold uppercase tracking-widest text-white backdrop-blur">{cat.icon}{pickL(cat.label)}</span>}
    </div>
  );
};

const Thumb = ({ item, cats, className = '', big = false }: { item: MediaItem; cats: Cat[]; className?: string; big?: boolean }) => {
  const id = youtubeId(item.url);
  return (
    <div className={`overflow-hidden bg-[#0b0220] ${className}`}>
      {id ? <img src={`https://i.ytimg.com/vi/${id}/hqdefault.jpg`} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover" /> : <Cover item={item} cats={cats} big={big} />}
    </div>
  );
};

export const MediaSection = ({ lang, settings, heading }: { lang: Lang; settings: SiteSettings; heading: React.ReactNode }) => {
  const bn = lang === 'bn';
  const media = useSite().content.media;
  const CATS = useMemo(() => toCats(media.categories), [media.categories]);
  const present = useMemo(() => CATS.filter(c => media.items.some(i => i.category === c.id)), [media.items, CATS]);
  const [cat, setCat] = useState('');
  const active = (cat && present.some(c => c.id === cat) ? cat : present[0]?.id) as string | undefined;
  const list = media.items.filter(i => i.category === active);
  const [pickedId, setPickedId] = useState('');
  const current = list.find(i => i.id === pickedId) || list[0];
  const [playing, setPlaying] = useState('');

  const photoBlock = <PhotoGallery lang={lang} />;
  if (!media.items.length || !current) return media.photos.length ? <section id="media" className="section-pad border-t border-fuchsia-200 dark:border-fuchsia-900/30"><div className="container-site">{heading}{photoBlock}</div></section> : null;
  const vid = youtubeId(current.url);
  const isPlaying = playing === current.id;
  const channel = settings.youtube;

  return (
    <section id="media" className="section-pad border-t border-fuchsia-200 dark:border-fuchsia-900/30">
      <div className="container-site">
        {heading}
        <p className="-mt-6 mb-8 max-w-2xl text-sm leading-relaxed text-slate-600 dark:text-slate-300">{media.text[lang]}</p>

        <div className="mb-6 flex flex-wrap items-center gap-2">
          {present.map(c => {
            const on = c.id === active;
            const n = media.items.filter(i => i.category === c.id).length;
            return (
              <button key={c.id} type="button" onClick={() => { setCat(c.id); setPickedId(''); }} aria-pressed={on}
                className={`inline-flex items-center gap-2 rounded-full border px-4 py-2 text-xs font-bold transition-all ${on ? 'border-transparent bg-gradient-to-r from-purple-600 to-fuchsia-600 text-white shadow-lg shadow-fuchsia-900/30' : 'border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300 hover:border-fuchsia-400'}`}>
                {c.icon}{c.label[lang]}<span className={`rounded-full px-1.5 text-[13px] ${on ? 'bg-white/20' : 'bg-slate-100 dark:bg-white/10'}`}>{bn ? String(n).replace(/\d/g, d => '০১২৩৪৫৬৭৮৯'[Number(d)]) : n}</span>
              </button>
            );
          })}
          {channel && (
            <a href={channel} target="_blank" rel="noreferrer" className="ml-auto inline-flex items-center gap-2 rounded-full bg-red-600 px-4 py-2 text-xs font-bold text-white shadow-lg shadow-red-900/30 hover:bg-red-500">
              <Youtube size={15} />{tl('YouTube channel', 'ইউটিউব চ্যানেল')}
            </a>
          )}
        </div>

        <div className="grid gap-6 lg:grid-cols-12">
          {/* player */}
          <div className="lg:col-span-8">
            <div className="relative aspect-video overflow-hidden rounded-3xl border border-fuchsia-300/40 dark:border-fuchsia-500/20 bg-black shadow-2xl shadow-fuchsia-900/30">
              {isPlaying && vid ? (
                <iframe title={current.title[lang]} className="absolute inset-0 h-full w-full" src={`https://www.youtube-nocookie.com/embed/${vid}?autoplay=1&rel=0`} allow="accelerometer; autoplay; clipboard-write; encrypted-media; picture-in-picture" allowFullScreen />
              ) : (
                <button type="button" onClick={() => setPlaying(current.id)} aria-label={tl('Play video', 'ভিডিও চালান')} className="group absolute inset-0 block w-full">
                  <Thumb item={current} cats={CATS} big className="absolute inset-0" />
                  <span className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/10 to-transparent" />
                  <span className="absolute left-1/2 top-1/2 flex h-20 w-20 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-white/15 text-white ring-1 ring-white/40 backdrop-blur transition-transform group-hover:scale-110">
                    <span className="flex h-14 w-14 items-center justify-center rounded-full bg-gradient-to-br from-fuchsia-500 to-purple-600 shadow-xl shadow-fuchsia-900/50"><Play size={26} className="ml-1" fill="currentColor" /></span>
                  </span>
                  {isPlaying && !vid && (
                    <span className="absolute inset-x-6 bottom-20 rounded-xl bg-black/70 px-4 py-3 text-center text-xs text-amber-200 backdrop-blur">
                      {tl('Demo placeholder — add the real YouTube link from the dashboard and it will play here.', 'ডেমো ভিডিও — ড্যাশবোর্ড থেকে আসল ইউটিউব লিংক বসালে এখানে চলবে।')}
                    </span>
                  )}
                </button>
              )}
              <span className="pointer-events-none absolute right-4 top-4 inline-flex items-center gap-1.5 rounded-full bg-black/50 px-3 py-1 text-[12.5px] font-bold text-white backdrop-blur"><Clock size={12} />{current.duration}</span>
            </div>
            <AnimatePresence mode="wait">
              <motion.div key={current.id} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="mt-5">
                <h3 className="font-display text-2xl font-bold text-slate-900 dark:text-white">{current.title[lang]}</h3>
                <p className="mt-2 max-w-3xl text-sm leading-relaxed text-slate-600 dark:text-slate-300">{current.desc[lang]}</p>
                {!vid && <span className="mt-3 inline-flex rounded-full bg-amber-400/15 px-3 py-1 text-[13px] font-bold uppercase tracking-widest text-amber-600 dark:text-amber-300">{tl('Demo content', 'ডেমো কনটেন্ট')}</span>}
              </motion.div>
            </AnimatePresence>
          </div>

          {/* playlist */}
          <div className="lg:col-span-4">
            <div className="rounded-3xl border border-slate-200 dark:border-white/10 bg-white/70 dark:bg-[#12042b]/70 p-3 backdrop-blur lg:max-h-[34rem] lg:overflow-y-auto">
              <div className="px-2 pb-2 pt-1 text-[13px] font-bold uppercase tracking-widest text-slate-500">{tl('Playlist', 'প্লেলিস্ট')} · {list.length}</div>
              <ul className="space-y-2">
                {list.map((it, i) => {
                  const on = it.id === current.id;
                  return (
                    <li key={it.id}>
                      <button type="button" onClick={() => { setPickedId(it.id); setPlaying(''); }} aria-current={on}
                        className={`flex w-full items-center gap-3 rounded-2xl p-2 text-left transition-all ${on ? 'bg-fuchsia-500/15 ring-1 ring-fuchsia-500/40' : 'hover:bg-slate-100 dark:hover:bg-white/5'}`}>
                        <span className="relative h-16 w-28 shrink-0 overflow-hidden rounded-xl">
                          <Thumb item={it} cats={CATS} className="absolute inset-0" />
                          <span className="absolute bottom-1 right-1 rounded bg-black/70 px-1.5 text-[13px] font-bold text-white">{it.duration}</span>
                          {on && <span className="absolute inset-0 flex items-center justify-center bg-black/40"><Play size={18} className="text-white" fill="currentColor" /></span>}
                        </span>
                        <span className="min-w-0">
                          <span className="block text-[13px] font-bold text-fuchsia-500">{String(i + 1).padStart(2, '0')}</span>
                          <span className="line-clamp-2 text-sm font-semibold leading-snug text-slate-900 dark:text-white">{it.title[lang]}</span>
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          </div>
        </div>
        {photoBlock}
      </div>
    </section>
  );
};

const nbn = (n: number, bn: boolean) => (bn ? String(n).replace(/\d/g, d => '০১২৩৪৫৬৭৮৯'[Number(d)]) : String(n));

/** Photo gallery: category chips, responsive grid and a keyboard-friendly lightbox. */
const PhotoGallery = ({ lang }: { lang: Lang }) => {
  const bn = lang === 'bn';
  const media = useSite().content.media;
  const cats = useMemo(() => toCats(media.photoCategories), [media.photoCategories]);
  const present = useMemo(() => cats.filter(c => media.photos.some(p => p.category === c.id)), [cats, media.photos]);
  const [cat, setCat] = useState('');
  const active = cat && present.some(c => c.id === cat) ? cat : present[0]?.id;
  const list = media.photos.filter(p => p.category === active);
  const [open, setOpen] = useState<number | null>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  useModalFocus(boxRef, open !== null);
  const step = (d: number) => setOpen(o => (o === null ? o : (o + d + list.length) % list.length));

  React.useEffect(() => {
    if (open === null) return;
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(null); else if (e.key === 'ArrowRight') step(1); else if (e.key === 'ArrowLeft') step(-1); };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [open, list.length]);

  if (!present.length) return null;
  const cur: PhotoItem | undefined = open === null ? undefined : list[open];
  return (
    <div className="mt-16">
      <h3 className="mb-5 flex items-center gap-2 font-display text-2xl font-bold text-slate-900 dark:text-white"><Images className="text-fuchsia-500" size={22} />{media.photoHeading?.[lang] || (tl('Photo gallery', 'ফটো গ্যালারি'))}</h3>
      <div className="mb-6 flex flex-wrap gap-2">
        {present.map(c => {
          const on = c.id === active;
          return (
            <button key={c.id} type="button" aria-pressed={on} onClick={() => setCat(c.id)}
              className={`inline-flex items-center gap-2 rounded-full border px-4 py-2 text-xs font-bold transition-all ${on ? 'border-transparent bg-gradient-to-r from-purple-600 to-fuchsia-600 text-white shadow-lg shadow-fuchsia-900/30' : 'border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300 hover:border-fuchsia-400'}`}>
              {c.label[lang]}<span className={`rounded-full px-1.5 text-[13px] ${on ? 'bg-white/20' : 'bg-slate-100 dark:bg-white/10'}`}>{nbn(media.photos.filter(p => p.category === c.id).length, bn)}</span>
            </button>
          );
        })}
      </div>
      <div className="columns-2 gap-3 sm:columns-3 lg:columns-4">
        {list.map((p, i) => (
          <button key={p.id} type="button" onClick={() => setOpen(i)} aria-label={p.title[lang] || (tl('View photo', 'ছবি দেখুন'))}
            className="group relative mb-3 block w-full overflow-hidden rounded-2xl border border-slate-200 dark:border-white/10 bg-slate-100 dark:bg-[#12042b]">
            <img src={p.src} alt={p.title[lang]} loading="lazy" className="w-full transition-transform duration-500 group-hover:scale-105" />
            {p.title[lang] && <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 to-transparent p-3 pt-8 text-left text-xs font-semibold text-white opacity-0 transition-opacity group-hover:opacity-100">{p.title[lang]}</span>}
          </button>
        ))}
      </div>
      <AnimatePresence>
        {cur && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} ref={boxRef} role="dialog" aria-modal="true" aria-label={cur.title[lang] || tl('Photo', 'ছবি', 'صورة')}
            className="fixed inset-0 z-[300] flex items-center justify-center bg-black/90 p-4" onClick={() => setOpen(null)}>
            <button type="button" aria-label={tl('Close', 'বন্ধ করুন', 'إغلاق')} onClick={() => setOpen(null)} className="absolute right-4 top-4 rounded-full bg-white/10 p-2 text-white hover:bg-white/20"><X size={20} /></button>
            {list.length > 1 && <button type="button" aria-label={tl('Previous', 'আগেরটি', 'السابق')} onClick={e => { e.stopPropagation(); step(-1); }} className="absolute left-3 rounded-full bg-white/10 px-3 py-2 text-xl text-white hover:bg-white/20">‹</button>}
            <figure className="max-h-full max-w-5xl" onClick={e => e.stopPropagation()}>
              <img src={cur.src} alt={cur.title[lang]} className="max-h-[80vh] w-auto rounded-xl object-contain" />
              {cur.title[lang] && <figcaption className="mt-3 text-center text-sm text-white/90">{cur.title[lang]}</figcaption>}
            </figure>
            {list.length > 1 && <button type="button" aria-label={tl('Next', 'পরেরটি', 'التالي')} onClick={e => { e.stopPropagation(); step(1); }} className="absolute right-3 rounded-full bg-white/10 px-3 py-2 text-xl text-white hover:bg-white/20">›</button>}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
