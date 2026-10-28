import React, { useEffect, useState } from 'react';
import { Clock, MapPin, Sparkles, FolderGit2, Languages, BookOpen } from 'lucide-react';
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
    <div className="flex w-full max-w-xl flex-wrap items-center justify-center gap-x-4 gap-y-2 rounded-2xl border border-fuchsia-300/40 dark:border-fuchsia-500/20 bg-white/60 dark:bg-[#1a0640]/70 px-4 py-3 shadow-lg shadow-fuchsia-900/20 backdrop-blur-md">
      <div className="flex items-center gap-2.5">
        <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-400/15 text-amber-500 dark:text-amber-300 ring-1 ring-amber-400/30"><Clock size={18} /></span>
        <span className="font-display text-xl font-bold tabular-nums text-amber-500 dark:text-amber-300">
          <span className="mr-1 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-300">{p.period}</span>{p.time}
        </span>
        <span className="rounded-md bg-amber-400/20 px-1.5 py-0.5 text-[10px] font-bold tabular-nums text-amber-600 dark:text-amber-300">{p.sec}</span>
      </div>
      <span className="hidden h-8 w-px bg-slate-300/60 dark:bg-white/10 sm:block" />
      <div className="text-left">
        <div className="text-[9px] font-bold uppercase tracking-widest text-fuchsia-600 dark:text-fuchsia-300">{lang === 'bn' ? 'আজকের তারিখ' : "Today's date"}</div>
        <div className="text-[12px] font-bold text-slate-800 dark:text-white">{p.date}</div>
      </div>
      <div className="flex items-center gap-2 rounded-xl border border-slate-300/60 dark:border-white/10 bg-slate-100/70 dark:bg-white/5 px-3 py-1.5">
        <MapPin size={14} className="text-fuchsia-500" />
        <div className="text-left leading-tight">
          <div className="text-[12px] font-bold text-slate-800 dark:text-white">{lang === 'bn' ? 'উত্তরা, ঢাকা' : 'Uttara, Dhaka'}</div>
          <div className="text-[9px] text-slate-500 dark:text-slate-400">{lang === 'bn' ? 'বাংলাদেশ সময়' : 'Bangladesh time'}</div>
        </div>
      </div>
    </div>
  );
};

/** Arabic salam — identical in every language (fonts are pinned via .salam). */
export const ArabicSalam = () => (
  <div className="salam text-center">
    <div dir="rtl" lang="ar" className="salam-ar text-3xl leading-[1.7] text-slate-900 dark:text-white sm:text-4xl md:text-6xl" style={{ textShadow: '0 0 30px rgba(217,70,239,0.45)' }}>
      السَّلَامُ عَلَيْكُمْ وَرَحْمَةُ اللهِ
    </div>
    <div className="salam-en mt-1 text-sm font-semibold text-slate-700 dark:text-slate-200 md:text-base">Assalamu Alaikum Wa Rahmatullah</div>
    <div className="salam-bn mt-0.5 text-sm text-slate-500 dark:text-slate-300 md:text-base">আসসালামু আলাইকুম ওয়া রাহমাতুল্লাহ</div>
  </div>
);

/** Welcome pill. */
export const WelcomePill = ({ lang }: { lang: Lang }) => (
  <div className="inline-flex flex-wrap items-center justify-center gap-x-2 gap-y-1 rounded-xl border border-amber-400/40 bg-amber-400/10 px-4 py-2 text-center text-sm font-bold">
    <Sparkles size={15} className="text-amber-500 dark:text-amber-300" />
    <span className="text-amber-600 dark:text-amber-300">{lang === 'bn' ? 'আল আমিন • ঢাকা' : 'Al Amin • Dhaka'}</span>
    <span className="text-slate-400">|</span>
    <span className="text-slate-800 dark:text-white">{lang === 'bn' ? 'আপনাকে স্বাগতম!' : 'Welcome to my portfolio!'}</span>
  </div>
);

/** Four quick-fact tiles under the hero buttons. */
export const HeroStats = ({ lang, projects }: { lang: Lang; projects: number }) => {
  const items = [
    { icon: <BookOpen size={14} />, label: lang === 'bn' ? 'হাফেজে কুরআন' : 'Hafez of Quran', value: lang === 'bn' ? 'কুরআন ও তাজবীদ' : 'Quran & Tajweed' },
    { icon: <Clock size={14} />, label: lang === 'bn' ? 'অভিজ্ঞতা' : 'Experience', value: lang === 'bn' ? '৬+ বছর' : '6+ Years' },
    { icon: <FolderGit2 size={14} />, label: lang === 'bn' ? 'লাইভ প্রজেক্ট' : 'Live projects', value: `${projects}` },
    { icon: <Languages size={14} />, label: lang === 'bn' ? 'ভাষা' : 'Languages', value: lang === 'bn' ? 'বাংলা • English • عربي' : 'Bangla • English • Arabic' },
  ];
  return (
    <div className="mt-8 grid w-full grid-cols-2 gap-3 md:grid-cols-4">
      {items.map((it, i) => (
        <div key={i} className="rounded-xl border border-slate-200/70 dark:border-white/10 bg-white/60 dark:bg-[#1a0640]/60 px-3 py-3 text-left backdrop-blur hover:border-fuchsia-400/60 transition-colors">
          <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-fuchsia-600 dark:text-fuchsia-300">{it.icon}{it.label}</div>
          <div className="mt-1 text-sm font-bold text-slate-900 dark:text-white">{it.value}</div>
        </div>
      ))}
    </div>
  );
};
