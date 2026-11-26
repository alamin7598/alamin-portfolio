import React, { useEffect, useRef } from 'react';
import { tl } from '../i18n';
import { animate, motion, useInView } from 'motion/react';
import {
  Atom, Wind, Database, Sparkles, Bot, Palette, Cloud, Terminal, Triangle, Server, Layers, Code2,
  type LucideIcon
} from 'lucide-react';
import type { Lang } from '../data/siteData';

/* ---------- 3D glass icon (used on experience / education cards) ---------- */
export const Icon3D = ({ icon: Icon, from, to, className = '' }: { icon: LucideIcon; from: string; to: string; className?: string }) => (
  <div className={`h-14 w-14 shrink-0 ${className || "relative"}`} style={{ perspective: 400 }}>
    <div className="absolute -bottom-2 left-1/2 h-2.5 w-10 -translate-x-1/2 rounded-full bg-black/40 blur-[5px]" />
    <div
      className="icon3d absolute inset-0 flex items-center justify-center rounded-2xl text-white"
      style={{
        background: `linear-gradient(145deg, ${from}, ${to})`,
        boxShadow: `0 14px 28px -8px ${to}99, inset 0 2px 3px rgba(255,255,255,.55), inset 0 -6px 10px rgba(0,0,0,.25)`,
      }}
    >
      <span className="absolute left-1.5 top-1 h-5 w-8 rounded-full bg-white/30 blur-[3px]" />
      <Icon size={26} className="relative drop-shadow" />
    </div>
  </div>
);

/* ---------- counter ---------- */
const Counter = ({ to, suffix = '' }: { to: number; suffix?: string }) => {
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: true });
  useEffect(() => {
    if (!inView) return;
    const c = animate(0, to, { duration: 1.8, ease: 'easeOut', onUpdate: v => { if (ref.current) ref.current.textContent = Math.round(v) + suffix; } });
    return () => c.stop();
  }, [inView, to, suffix]);
  return <span ref={ref}>0{suffix}</span>;
};

/* ---------- Biography statement + animated counters ---------- */
export const BioStatement = ({ lang, stats }: { lang: Lang; stats: { years: number; projects: number; categories: number; techs: number } }) => {
  const bn = lang === 'bn';
  const tiles = [
    { v: stats.years, s: '+', l: tl('Years experience', 'বছরের অভিজ্ঞতা') },
    { v: stats.projects, s: '', l: tl('Live projects', 'লাইভ প্রজেক্ট') },
    { v: stats.categories, s: '', l: tl('Project categories', 'প্রজেক্ট ক্যাটাগরি') },
    { v: stats.techs, s: '+', l: tl('Technologies used', 'প্রযুক্তি ও টুল') },
  ];
  return (
    <section className="section-pad">
      <div className="container-site">
        <div className="grid gap-8 lg:grid-cols-12">
          <div className="lg:col-span-3">
            <span className="inline-flex items-center gap-2 rounded-full border border-fuchsia-400/40 bg-fuchsia-500/10 px-3 py-1 text-[12.5px] font-bold uppercase tracking-widest text-fuchsia-600 dark:text-fuchsia-300">
              <span className="h-1.5 w-1.5 rounded-full bg-fuchsia-500" />{tl('Biography', 'সংক্ষিপ্ত পরিচিতি')}
            </span>
          </div>
          <motion.p
            initial={{ opacity: 0, y: 30 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, margin: '-60px' }} transition={{ duration: 0.7 }}
            className="font-display text-2xl font-semibold leading-snug tracking-tight text-slate-900 dark:text-white md:text-4xl lg:col-span-9"
          >
            {bn
              ? <>হাফেজে কুরআন, ইসলামিক প্রশিক্ষক ও আইটি অপারেশনস ম্যানেজার — <span className="text-transparent bg-clip-text bg-gradient-to-r from-fuchsia-400 via-purple-400 to-amber-300">এআই-এর সাহায্যে</span> ক্লাসরুম থেকে কর্পোরেট সিস্টেম পর্যন্ত পরিচ্ছন্ন, দ্রুত ও অর্থবহ ডিজিটাল অভিজ্ঞতা গড়ছি।</>
              : lang === 'ar'
              ? <>حافظ للقرآن الكريم، ومعلّم للعلوم الإسلامية، ومدير لعمليات تقنية المعلومات — أبني تجارب رقمية أنيقة وسريعة وهادفة <span className="text-transparent bg-clip-text bg-gradient-to-r from-fuchsia-400 via-purple-400 to-amber-300">بالذكاء الاصطناعي</span>، من الفصول الدراسية إلى أنظمة الشركات.</>
              : <>Hafez of the Quran, Islamic instructor and IT operations manager — building clean, fast and meaningful digital experiences <span className="text-transparent bg-clip-text bg-gradient-to-r from-fuchsia-400 via-purple-400 to-amber-300">with AI</span>, from classrooms to corporate systems.</>}
          </motion.p>
        </div>
        <div className="mt-12 grid grid-cols-2 gap-4 lg:grid-cols-4">
          {tiles.map((t, i) => (
            <motion.div key={i} initial={{ opacity: 0, y: 24 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ delay: i * 0.08 }}
              className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#12042b]/70 p-6 backdrop-blur hover:border-fuchsia-400/60 transition-colors">
              <div className="font-display text-5xl font-bold tracking-tight text-slate-300 dark:text-white/30 md:text-6xl">
                <span className="bg-gradient-to-br from-fuchsia-400 to-amber-300 bg-clip-text text-transparent"><Counter to={t.v} suffix={t.s} /></span>
              </div>
              <div className="mt-2 text-sm font-medium text-slate-500 dark:text-slate-300">{t.l}</div>
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  );
};

/* ---------- AI toolkit progress rings ---------- */
const ringIcons: LucideIcon[] = [Bot, Palette, Terminal, Sparkles, Code2, Layers];
const ringColors = ['#d946ef', '#a855f7', '#6366f1', '#22d3ee', '#fbbf24', '#f472b6'];

const Ring = ({ pct, color, children }: { pct: number; color: string; children: React.ReactNode }) => {
  const r = 46, c = 2 * Math.PI * r;
  return (
    <div className="relative h-32 w-32">
      <svg viewBox="0 0 110 110" className="h-full w-full -rotate-90">
        <circle cx="55" cy="55" r={r} fill="none" stroke="currentColor" strokeOpacity="0.12" strokeWidth="6" className="text-slate-400 dark:text-white" />
        <motion.circle
          cx="55" cy="55" r={r} fill="none" stroke={color} strokeWidth="6" strokeLinecap="round" strokeDasharray={c}
          initial={{ strokeDashoffset: c }} whileInView={{ strokeDashoffset: c * (1 - pct / 100) }} viewport={{ once: true }} transition={{ duration: 1.6, ease: 'easeOut' }}
          style={{ filter: `drop-shadow(0 0 6px ${color})` }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">{children}</div>
    </div>
  );
};

export const ToolkitRings = ({ lang, items, heading }: { lang: Lang; items: { name: string; pct: number }[]; heading: React.ReactNode }) => (
  <section id="toolkit" className="section-pad border-t border-fuchsia-200 dark:border-fuchsia-900/30">
    <div className="container-site">
      {heading}
      <div className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-6">
        {items.map((it, i) => {
          const Icon = ringIcons[i % ringIcons.length];
          return (
            <motion.div key={it.name} initial={{ opacity: 0, y: 24 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ delay: i * 0.07 }}
              className="group flex flex-col items-center rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#12042b]/70 px-3 py-6 text-center backdrop-blur hover:-translate-y-1 hover:border-fuchsia-400/60 hover:shadow-xl hover:shadow-fuchsia-900/20 transition-all">
              <Ring pct={it.pct} color={ringColors[i % ringColors.length]}>
                <Icon size={20} style={{ color: ringColors[i % ringColors.length] }} />
                <span className="mt-1 font-display text-lg font-bold text-slate-900 dark:text-white">{it.pct}%</span>
              </Ring>
              <div className="mt-4 text-[13px] font-bold leading-snug text-slate-800 dark:text-slate-100">{it.name}</div>
            </motion.div>
          );
        })}
      </div>
      <p className="mt-6 text-center text-xs text-slate-500">{tl('Self-assessed proficiency', 'ব্যক্তিগত দক্ষতার স্ব-মূল্যায়ন')}</p>
    </div>
  </section>
);

/* ---------- Tech-stack orbit ---------- */
type Orb = { label: string; icon?: LucideIcon; text?: string; color: string };
const rings: { r: number; dur: number; items: Orb[] }[] = [
  { r: 120, dur: 26, items: [
    { label: 'React', icon: Atom, color: '#22d3ee' },
    { label: 'Next.js', text: 'N', color: '#e2e8f0' },
    { label: 'TypeScript', text: 'TS', color: '#3b82f6' },
    { label: 'Tailwind CSS', icon: Wind, color: '#38bdf8' },
  ] },
  { r: 205, dur: 38, items: [
    { label: 'Node.js', icon: Server, color: '#4ade80' },
    { label: 'MongoDB', icon: Database, color: '#22c55e' },
    { label: 'JavaScript', text: 'JS', color: '#facc15' },
    { label: 'Vercel', icon: Triangle, color: '#f8fafc' },
    { label: 'Cloud', icon: Cloud, color: '#a78bfa' },
  ] },
  { r: 290, dur: 52, items: [
    { label: 'Gemini', icon: Sparkles, color: '#c084fc' },
    { label: 'Claude', text: 'AI', color: '#fb923c' },
    { label: 'ChatGPT', icon: Bot, color: '#34d399' },
    { label: 'Canva', icon: Palette, color: '#2dd4bf' },
    { label: 'Adobe CC', text: 'Ai', color: '#f97316' },
    { label: 'Google Workspace', text: 'G', color: '#60a5fa' },
  ] },
];

export const TechOrbit = ({ lang, photo, heading }: { lang: Lang; photo: React.ReactNode; heading: React.ReactNode }) => {
  const bn = lang === 'bn';
  return (
    <section id="stack" className="relative overflow-hidden section-pad border-t border-fuchsia-200 dark:border-fuchsia-900/30">
      <div className="container-site">
        {heading}
        <p className="mx-auto -mt-6 mb-10 max-w-2xl text-center text-sm leading-relaxed text-slate-600 dark:text-slate-300 md:text-base">
          {bn
            ? <>আমি এমন টিম ও ক্লায়েন্টদের সাথে কাজ করতে আগ্রহী যারা <span className="font-bold text-purple-500">দ্রুত, সহজলভ্য ও এআই-সহায়ক</span> ডিজিটাল পণ্যকে গুরুত্ব দেন।</>
            : lang === 'ar'
            ? <>أستمتع بالعمل مع الفرق والعملاء الذين يقدّرون المنتجات الرقمية <span className="font-bold text-purple-500">السريعة وسهلة الوصول والمدعومة بالذكاء الاصطناعي</span>.</>
            : <>I enjoy working with teams and clients who value <span className="font-bold text-purple-500">fast, accessible, AI-assisted</span> digital products.</>}
        </p>
        <div className="relative mx-auto h-[360px] w-full max-w-[640px] sm:h-[640px]">
          <div className="absolute left-1/2 top-1/2 h-[640px] w-[640px] -translate-x-1/2 -translate-y-1/2 scale-[0.56] sm:scale-100">
            <div className="absolute left-1/2 top-1/2 h-72 w-72 -translate-x-1/2 -translate-y-1/2 rounded-full bg-fuchsia-600/25 blur-3xl" />
            {rings.map((ring, ri) => (
              <React.Fragment key={ri}>
                <div className="absolute left-1/2 top-1/2 rounded-full border border-fuchsia-400/30" style={{ width: ring.r * 2, height: ring.r * 2, marginLeft: -ring.r, marginTop: -ring.r, boxShadow: '0 0 30px rgba(217,70,239,.12), inset 0 0 30px rgba(217,70,239,.08)' }} />
                <div className="orbit-ring absolute left-1/2 top-1/2" style={{ width: 0, height: 0, animationDuration: `${ring.dur}s`, animationDirection: ri % 2 ? 'reverse' : 'normal' }}>
                  {ring.items.map((it, i) => {
                    const a = (360 / ring.items.length) * i;
                    const Icon = it.icon;
                    return (
                      <div key={it.label} className="absolute left-0 top-0" style={{ transform: `rotate(${a}deg) translateX(${ring.r}px) rotate(${-a}deg)` }}>
                        <div className="orbit-counter" style={{ animationDuration: `${ring.dur}s`, animationDirection: ri % 2 ? 'normal' : 'reverse' }}>
                          <div className="group relative -ml-6 -mt-6 flex h-12 w-12 items-center justify-center rounded-full border border-white/15 bg-[#1a0640]/90 shadow-lg backdrop-blur transition-transform hover:scale-125" style={{ color: it.color, boxShadow: `0 0 18px ${it.color}55` }}>
                            {Icon ? <Icon size={20} /> : <span className="text-[13px] font-extrabold">{it.text}</span>}
                            <span className="pointer-events-none absolute -bottom-7 whitespace-nowrap rounded bg-black/80 px-2 py-0.5 text-[13px] font-semibold text-white opacity-0 transition-opacity group-hover:opacity-100">{it.label === 'Cloud' ? tl('Cloud', 'ক্লাউড', 'السحابة') : it.label}</span>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </React.Fragment>
            ))}
            <div className="absolute left-1/2 top-1/2 h-28 w-28 -translate-x-1/2 -translate-y-1/2 rounded-full p-[3px] shadow-2xl shadow-fuchsia-900/50" style={{ background: 'conic-gradient(from 0deg, #d946ef, #6366f1, #22d3ee, #fbbf24, #d946ef)' }}>
              <div className="relative h-full w-full overflow-hidden rounded-full bg-white">{photo}</div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
