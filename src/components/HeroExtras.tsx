import React, { useEffect, useState } from 'react';
import { Clock, MapPin, Sparkles, FolderGit2, BookOpen, GraduationCap, Briefcase } from 'lucide-react';
import type { Lang } from '../data/siteData';

const periodBn = (h: number) => (h < 5 ? 'রাত' : h < 12 ? 'সকাল' : h < 15 ? 'দুপুর' : h < 18 ? 'বিকাল' : h < 20 ? 'সন্ধ্যা' : 'রাত');

const dhakaParts = (d: Date, lang: Lang) => {
  const loc = lang === 'bn' ? 'bn-BD' : 'en-GB';
  const hour24 = Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Dhaka', hour: '2-digit', hour12: false }).format(d)) % 24;
  const time = new Intl.DateTimeFormat(loc, { timeZone: 'Asia/Dhaka', hour: 'numeric', minute: '2-digit', hour12: true, numberingSystem: lang === 'bn' ? 'beng' : 'latn' })
    .formatToParts(d).filter(p => p.type !== 'dayPeriod').map(p => p.value).join('').trim();
  const sec = new Intl.DateTimeFormat(loc, { timeZone: 'Asia/Dhaka', second: '2-digit', numberingSystem: lang === 'bn' ? 'beng' : 'latn' }).format(d);
  const date = new Intl.DateTimeFormat(loc, { timeZone: 'Asia/Dhaka', weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(d);
  const period = lang === 'bn' ? periodBn(hour24) : hour24 < 12 ? 'AM' : 'PM';
  return { time, sec, date, period };
};

/** Clock · date · location pill (Dhaka time). */
export const GreetingPill = ({ lang }: { lang: Lang }) => {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => { const t = setInterval(() => setNow(new Date()), 1000); return () => clearInterval(t); }, []);
  const p = dhakaParts(now, lang);
  return (
    <div className="inline-flex max-w-full flex-nowrap items-center justify-center gap-x-3 whitespace-nowrap rounded-full border border-fuchsia-300/40 dark:border-fuchsia-500/20 bg-white/60 dark:bg-[#1a0640]/70 px-3.5 py-1.5 text-xs shadow-md shadow-fuchsia-900/20 backdrop-blur-md sm:gap-x-4 sm:px-4">
      <span className="inline-flex items-baseline gap-1.5 font-display text-sm font-bold tabular-nums text-amber-500 dark:text-amber-300">
        <Clock size={14} className="self-center" />
        {lang === 'bn' && <span className="text-xs font-bold text-slate-600 dark:text-slate-300">{p.period}</span>}
        <span>{p.time}<span className="text-[11px] opacity-80">:{p.sec}</span></span>
        {lang !== 'bn' && <span className="text-xs font-bold text-slate-600 dark:text-slate-300">{p.period}</span>}
      </span>
      <span aria-hidden className="h-4 w-px bg-slate-300/60 dark:bg-white/10" />
      <span className="font-semibold text-slate-800 dark:text-white">{p.date}</span>
      <span aria-hidden className="hidden h-4 w-px bg-slate-300/60 dark:bg-white/10 sm:block" />
      <span className="hidden items-center gap-1 font-semibold text-slate-700 dark:text-slate-200 sm:inline-flex"><MapPin size={12} className="text-fuchsia-500" />{lang === 'bn' ? 'উত্তরা, ঢাকা' : 'Uttara, Dhaka'}</span>
    </div>
  );
};

/** Arabic salam — Arabic line is identical in every language; the line below follows the page language. */
export const ArabicSalam = ({ lang }: { lang: Lang }) => (
  <div className="salam text-center">
    <div dir="rtl" lang="ar" className="salam-ar text-2xl leading-[1.6] text-slate-900 dark:text-white sm:text-3xl md:text-[2.6rem]" style={{ textShadow: '0 0 30px rgba(217,70,239,0.45)' }}>
      السَّلَامُ عَلَيْكُمْ وَرَحْمَةُ اللهِ
    </div>
    {lang === 'bn' ? (
      <div className="salam-bn mt-1 text-sm font-semibold text-slate-700 dark:text-slate-200 md:text-base">আসসালামু আলাইকুম ওয়া রাহমাতুল্লাহ</div>
    ) : (
      <div className="salam-en mt-1 text-sm font-semibold text-slate-700 dark:text-slate-200 md:text-base">Assalamu Alaikum Wa Rahmatullah</div>
    )}
  </div>
);

/** Welcome pill. */
export const WelcomePill = ({ lang }: { lang: Lang }) => (
  <div className="inline-flex items-center justify-center gap-2 rounded-full border border-amber-400/40 bg-amber-400/10 px-3.5 py-1.5 text-center text-[13px] sm:text-sm font-bold whitespace-nowrap text-slate-800 dark:text-white">
    <Sparkles size={15} className="shrink-0 text-amber-500 dark:text-amber-300" />
    {lang === 'bn' ? <span>আল আমিন <span className="text-amber-600 dark:text-amber-300">পোর্টফোলিও ওয়েবসাইটে</span> স্বাগতম</span>
      : <span>Welcome to <span className="text-amber-600 dark:text-amber-300">Al Amin Portfolio</span> Website</span>}
  </div>
);

/** Four highlight tiles under the hero buttons, drawn from the resume. */
export const HeroStats = ({ lang, projects, categories }: { lang: Lang; projects: number; categories: number }) => {
  const bn = lang === 'bn';
  const items = [
    { icon: <BookOpen size={15} />, label: bn ? 'হাফেজে কুরআন' : 'Hafez of the Holy Quran', value: bn ? 'হিফজ সম্পন্ন' : 'Hifz completed', sub: bn ? 'দারুল ইহসান ও দারুল উলূম ঢাকা, ২০১১' : 'Darul Ihsan & Darul Uloom Dhaka, 2011' },
    { icon: <GraduationCap size={15} />, label: bn ? 'একাডেমিক যোগ্যতা' : 'Academic', value: bn ? 'মাস্টার্স, আল-কুরআন ও ইসলামিক স্টাডিজ' : "Master's in Al-Quran & Islamic Studies", sub: bn ? 'ইসলামী আরবি বিশ্ববিদ্যালয়, ২০২৪' : 'Islamic Arabic University, 2024' },
    { icon: <Briefcase size={15} />, label: bn ? 'বর্তমান দায়িত্ব' : 'Currently', value: bn ? 'ম্যানেজার — অ্যাডমিন ও আইটি অপারেশনস' : 'Manager — Admin & IT Operations', sub: bn ? '৬+ বছরের পেশাদার অভিজ্ঞতা' : '6+ years of professional experience' },
    { icon: <FolderGit2 size={15} />, label: bn ? 'ডিজিটাল কাজ' : 'Digital work', value: bn ? `${projects}টি লাইভ প্রজেক্ট` : `${projects} live projects`, sub: bn ? `${categories}টি ক্যাটাগরিতে, এআই-চালিত ডেভেলপমেন্ট` : `Across ${categories} categories, AI-driven development` },
  ];
  return (
    <div className="hero-stats mt-8 grid w-full grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
      {items.map((it, i) => (
        <div key={i} className="rounded-xl border border-slate-200/70 dark:border-white/10 bg-white/60 dark:bg-[#1a0640]/60 px-4 py-3.5 text-left backdrop-blur hover:border-fuchsia-400/60 transition-colors">
          <div className="flex items-center gap-1.5 text-[13px] font-bold uppercase tracking-wider text-fuchsia-600 dark:text-fuchsia-300">{it.icon}{it.label}</div>
          <div className="mt-1.5 text-sm font-bold leading-snug text-slate-900 dark:text-white">{it.value}</div>
          <div className="hero-stat-sub mt-1 text-[12.5px] leading-snug text-slate-500 dark:text-slate-300">{it.sub}</div>
        </div>
      ))}
    </div>
  );
};

/** Animated backdrop inside the hero card: drifting aurora blobs, rotating 8-point star, grid, light sweep and a travelling border glow. */
export const HeroCardFx = () => (
  <div aria-hidden className="pointer-events-none absolute inset-0 -z-10 overflow-hidden rounded-[3rem]">
    <div className="hero-aurora hero-aurora-a" />
    <div className="hero-aurora hero-aurora-b" />
    <div className="hero-aurora hero-aurora-c" />
    <div className="hero-grid" />
    <svg className="hero-star" viewBox="-100 -100 200 200">
      {[0, 22.5, 45, 67.5].map(a => (
        <rect key={a} x="-62" y="-62" width="124" height="124" fill="none" stroke="currentColor" strokeWidth="0.6" transform={`rotate(${a})`} />
      ))}
      <circle r="86" fill="none" stroke="currentColor" strokeWidth="0.5" strokeDasharray="2 5" />
      <circle r="44" fill="none" stroke="currentColor" strokeWidth="0.5" />
    </svg>
    <div className="hero-sweep" />
    <div className="hero-border" />
    {Array.from({ length: 14 }).map((_, i) => (
      <span key={i} className="hero-spark" style={{ left: `${(i * 37 + 11) % 100}%`, top: `${(i * 53 + 7) % 100}%`, animationDelay: `${(i % 7) * 0.6}s`, animationDuration: `${4 + (i % 5)}s` }} />
    ))}
  </div>
);
