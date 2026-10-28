import React, { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { BookOpen, Clock, GraduationCap, Headphones, Play, Youtube } from 'lucide-react';
import type { Lang, SiteSettings } from '../data/siteData';
import { useSite } from '../data/siteContext';
import type { MediaCategory, MediaItem } from '../data/content';

/** Accepts watch / youtu.be / shorts / embed / live links and returns the 11-char video id. */
export const youtubeId = (url: string): string => {
  const m = url.trim().match(/(?:youtu\.be\/|youtube(?:-nocookie)?\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/|live\/|v\/))([\w-]{11})/);
  return m ? m[1] : '';
};

const CATS: { id: MediaCategory; icon: React.ReactNode; label: { en: string; bn: string }; tone: [string, string] }[] = [
  { id: 'prayer', icon: <BookOpen size={16} />, label: { en: 'Salah teaching', bn: 'নামাজ শিক্ষা' }, tone: ['#10b981', '#0d9488'] },
  { id: 'recitation', icon: <Headphones size={16} />, label: { en: 'Quran recitation', bn: 'কুরআন তিলাওয়াত' }, tone: ['#d946ef', '#7c3aed'] },
  { id: 'class', icon: <GraduationCap size={16} />, label: { en: 'Class recordings', bn: 'ক্লাস রেকর্ডিং' }, tone: ['#f59e0b', '#ea580c'] },
];

/** Generated cover for items that have no YouTube link yet. */
const Cover = ({ item, big = false }: { item: MediaItem; big?: boolean }) => {
  const cat = CATS.find(c => c.id === item.category)!;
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
      {big && <span className="absolute left-4 top-4 flex items-center gap-1.5 rounded-full bg-black/40 px-3 py-1 text-[11px] font-bold uppercase tracking-widest text-white backdrop-blur">{cat.icon}{cat.label.en}</span>}
    </div>
  );
};

const Thumb = ({ item, className = '', big = false }: { item: MediaItem; className?: string; big?: boolean }) => {
  const id = youtubeId(item.url);
  return (
    <div className={`overflow-hidden bg-[#0b0220] ${className}`}>
      {id ? <img src={`https://i.ytimg.com/vi/${id}/hqdefault.jpg`} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover" /> : <Cover item={item} big={big} />}
    </div>
  );
};

export const MediaSection = ({ lang, settings, heading }: { lang: Lang; settings: SiteSettings; heading: React.ReactNode }) => {
  const bn = lang === 'bn';
  const media = useSite().content.media;
  const present = useMemo(() => CATS.filter(c => media.items.some(i => i.category === c.id)), [media.items]);
  const [cat, setCat] = useState<MediaCategory | ''>('');
  const active = (cat && present.some(c => c.id === cat) ? cat : present[0]?.id) as MediaCategory | undefined;
  const list = media.items.filter(i => i.category === active);
  const [pickedId, setPickedId] = useState('');
  const current = list.find(i => i.id === pickedId) || list[0];
  const [playing, setPlaying] = useState('');

  if (!media.items.length || !current) return null;
  const vid = youtubeId(current.url);
  const isPlaying = playing === current.id;
  const channel = settings.youtube;

  return (
    <section id="media" className="px-6 py-24 border-t border-fuchsia-200 dark:border-fuchsia-900/30">
      <div className="mx-auto max-w-[1520px]">
        {heading}
        <p className="-mt-6 mb-8 max-w-2xl text-sm leading-relaxed text-slate-600 dark:text-slate-300">{media.text[lang]}</p>

        <div className="mb-6 flex flex-wrap items-center gap-2">
          {present.map(c => {
            const on = c.id === active;
            const n = media.items.filter(i => i.category === c.id).length;
            return (
              <button key={c.id} type="button" onClick={() => { setCat(c.id); setPickedId(''); }} aria-pressed={on}
                className={`inline-flex items-center gap-2 rounded-full border px-4 py-2 text-xs font-bold transition-all ${on ? 'border-transparent bg-gradient-to-r from-purple-600 to-fuchsia-600 text-white shadow-lg shadow-fuchsia-900/30' : 'border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300 hover:border-fuchsia-400'}`}>
                {c.icon}{c.label[lang]}<span className={`rounded-full px-1.5 text-[10px] ${on ? 'bg-white/20' : 'bg-slate-100 dark:bg-white/10'}`}>{bn ? String(n).replace(/\d/g, d => '০১২৩৪৫৬৭৮৯'[Number(d)]) : n}</span>
              </button>
            );
          })}
          {channel && (
            <a href={channel} target="_blank" rel="noreferrer" className="ml-auto inline-flex items-center gap-2 rounded-full bg-red-600 px-4 py-2 text-xs font-bold text-white shadow-lg shadow-red-900/30 hover:bg-red-500">
              <Youtube size={15} />{bn ? 'ইউটিউব চ্যানেল' : 'YouTube channel'}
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
                <button type="button" onClick={() => setPlaying(current.id)} aria-label={bn ? 'ভিডিও চালান' : 'Play video'} className="group absolute inset-0 block w-full">
                  <Thumb item={current} big className="absolute inset-0" />
                  <span className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/10 to-transparent" />
                  <span className="absolute left-1/2 top-1/2 flex h-20 w-20 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-white/15 text-white ring-1 ring-white/40 backdrop-blur transition-transform group-hover:scale-110">
                    <span className="flex h-14 w-14 items-center justify-center rounded-full bg-gradient-to-br from-fuchsia-500 to-purple-600 shadow-xl shadow-fuchsia-900/50"><Play size={26} className="ml-1" fill="currentColor" /></span>
                  </span>
                  {isPlaying && !vid && (
                    <span className="absolute inset-x-6 bottom-20 rounded-xl bg-black/70 px-4 py-3 text-center text-xs text-amber-200 backdrop-blur">
                      {bn ? 'ডেমো ভিডিও — ড্যাশবোর্ড থেকে আসল ইউটিউব লিংক বসালে এখানে চলবে।' : 'Demo placeholder — add the real YouTube link from the dashboard and it will play here.'}
                    </span>
                  )}
                </button>
              )}
              <span className="pointer-events-none absolute right-4 top-4 inline-flex items-center gap-1.5 rounded-full bg-black/50 px-3 py-1 text-[11px] font-bold text-white backdrop-blur"><Clock size={12} />{current.duration}</span>
            </div>
            <AnimatePresence mode="wait">
              <motion.div key={current.id} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="mt-5">
                <h3 className="font-display text-2xl font-bold text-slate-900 dark:text-white">{current.title[lang]}</h3>
                <p className="mt-2 max-w-3xl text-sm leading-relaxed text-slate-600 dark:text-slate-400">{current.desc[lang]}</p>
                {!vid && <span className="mt-3 inline-flex rounded-full bg-amber-400/15 px-3 py-1 text-[10px] font-bold uppercase tracking-widest text-amber-600 dark:text-amber-300">{bn ? 'ডেমো কনটেন্ট' : 'Demo content'}</span>}
              </motion.div>
            </AnimatePresence>
          </div>

          {/* playlist */}
          <div className="lg:col-span-4">
            <div className="rounded-3xl border border-slate-200 dark:border-white/10 bg-white/70 dark:bg-[#12042b]/70 p-3 backdrop-blur lg:max-h-[34rem] lg:overflow-y-auto">
              <div className="px-2 pb-2 pt-1 text-[10px] font-bold uppercase tracking-widest text-slate-500">{bn ? 'প্লেলিস্ট' : 'Playlist'} · {list.length}</div>
              <ul className="space-y-2">
                {list.map((it, i) => {
                  const on = it.id === current.id;
                  return (
                    <li key={it.id}>
                      <button type="button" onClick={() => { setPickedId(it.id); setPlaying(''); }} aria-current={on}
                        className={`flex w-full items-center gap-3 rounded-2xl p-2 text-left transition-all ${on ? 'bg-fuchsia-500/15 ring-1 ring-fuchsia-500/40' : 'hover:bg-slate-100 dark:hover:bg-white/5'}`}>
                        <span className="relative h-16 w-28 shrink-0 overflow-hidden rounded-xl">
                          <Thumb item={it} className="absolute inset-0" />
                          <span className="absolute bottom-1 right-1 rounded bg-black/70 px-1.5 text-[10px] font-bold text-white">{it.duration}</span>
                          {on && <span className="absolute inset-0 flex items-center justify-center bg-black/40"><Play size={18} className="text-white" fill="currentColor" /></span>}
                        </span>
                        <span className="min-w-0">
                          <span className="block text-[10px] font-bold text-fuchsia-500">{String(i + 1).padStart(2, '0')}</span>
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
      </div>
    </section>
  );
};
