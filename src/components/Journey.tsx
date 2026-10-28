import React, { useEffect, useRef } from 'react';
import { animate, motion, useInView } from 'motion/react';
import { ArrowRight, Check, Database, FileCode2, Loader2, MonitorPlay, Rocket, ShieldCheck, Sparkles, Zap } from 'lucide-react';
import type { Lang } from '../data/siteData';

type Bi = { en: string; bn: string };

/** Bootcamp progress — edit these numbers to update the section. */
export const BOOTCAMP_PROGRESS = 80;

const skills: { icon: React.ReactNode; name: Bi; stack: Bi; pct: number; color: string }[] = [
  { icon: <MonitorPlay size={18} />, color: '#38bdf8', pct: 90, name: { en: 'Frontend Engineering', bn: 'ফ্রন্টএন্ড ইঞ্জিনিয়ারিং' }, stack: { en: 'React, Next.js, Tailwind CSS', bn: 'React, Next.js, Tailwind CSS' } },
  { icon: <Database size={18} />, color: '#a78bfa', pct: 80, name: { en: 'Backend APIs & Database', bn: 'ব্যাকএন্ড এপিআই ও ডেটাবেস' }, stack: { en: 'Node.js, Express, MongoDB', bn: 'Node.js, Express, MongoDB' } },
  { icon: <FileCode2 size={18} />, color: '#818cf8', pct: 75, name: { en: 'TypeScript & ES6+', bn: 'টাইপস্ক্রিপ্ট ও ES6+' }, stack: { en: 'Advanced concepts', bn: 'অ্যাডভান্সড কনসেপ্ট' } },
  { icon: <Sparkles size={18} />, color: '#e879f9', pct: 85, name: { en: 'AI-Assisted Coding', bn: 'এআই-সহায়ক কোডিং' }, stack: { en: 'Cursor, agentic dev, AI tools', bn: 'Cursor, এজেন্টিক ডেভ, এআই টুলস' } },
  { icon: <ShieldCheck size={18} />, color: '#f472b6', pct: 70, name: { en: 'Auth, Security & Payments', bn: 'অথেনটিকেশন, সিকিউরিটি ও পেমেন্ট' }, stack: { en: 'RBAC, secure login, payment integration', bn: 'RBAC, নিরাপদ লগইন, পেমেন্ট ইন্টিগ্রেশন' } },
];

const phases: { title: Bi; state: 'done' | 'doing' | 'next' }[] = [
  { title: { en: 'Frontend with React & Next.js', bn: 'React ও Next.js দিয়ে ফ্রন্টএন্ড' }, state: 'done' },
  { title: { en: 'Backend APIs & MongoDB', bn: 'ব্যাকএন্ড এপিআই ও MongoDB' }, state: 'done' },
  { title: { en: 'TypeScript & AI-assisted workflow', bn: 'টাইপস্ক্রিপ্ট ও এআই-সহায়ক ওয়ার্কফ্লো' }, state: 'done' },
  { title: { en: 'Auth, security & payment integration', bn: 'অথ, সিকিউরিটি ও পেমেন্ট ইন্টিগ্রেশন' }, state: 'doing' },
  { title: { en: 'Final projects & deployment', bn: 'ফাইনাল প্রজেক্ট ও ডিপ্লয়মেন্ট' }, state: 'next' },
];

const bnDigits = (n: number | string) => String(n).replace(/\d/g, d => '০১২৩৪৫৬৭৮৯'[Number(d)]);

const BigRing = ({ pct, lang }: { pct: number; lang: Lang }) => {
  const ref = useRef<HTMLSpanElement>(null);
  const wrap = useRef<HTMLDivElement>(null);
  const inView = useInView(wrap, { once: true });
  const r = 88, c = 2 * Math.PI * r;
  useEffect(() => {
    if (!inView) return;
    const a = animate(0, pct, { duration: 2, ease: 'easeOut', onUpdate: v => { if (ref.current) ref.current.textContent = (lang === 'bn' ? bnDigits(Math.round(v)) : String(Math.round(v))); } });
    return () => a.stop();
  }, [inView, pct, lang]);
  return (
    <div ref={wrap} className="relative mx-auto h-56 w-56">
      <div className="absolute inset-4 rounded-full bg-fuchsia-600/25 blur-2xl" />
      <svg viewBox="0 0 200 200" className="relative h-full w-full -rotate-90 overflow-visible">
        <defs>
          <linearGradient id="bootcampGrad" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#d946ef" /><stop offset="55%" stopColor="#a855f7" /><stop offset="100%" stopColor="#fbbf24" />
          </linearGradient>
        </defs>
        <circle cx="100" cy="100" r={r} fill="none" stroke="currentColor" strokeOpacity="0.12" strokeWidth="12" className="text-slate-400 dark:text-white" />
        <motion.circle cx="100" cy="100" r={r} fill="none" stroke="url(#bootcampGrad)" strokeWidth="12" strokeLinecap="round" strokeDasharray={c}
          initial={{ strokeDashoffset: c }} whileInView={{ strokeDashoffset: c * (1 - pct / 100) }} viewport={{ once: true }} transition={{ duration: 2, ease: 'easeOut' }}
          style={{ filter: 'drop-shadow(0 0 10px rgba(217,70,239,.7))' }} />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <div className="font-display text-6xl font-bold text-slate-900 dark:text-white"><span ref={ref}>0</span><span className="text-3xl text-fuchsia-500">%</span></div>
        <div className="mt-1 text-[11px] font-bold uppercase tracking-widest text-amber-500 dark:text-amber-300">{lang === 'bn' ? 'সম্পন্ন' : 'Complete'}</div>
      </div>
    </div>
  );
};

export const JourneySection = ({ lang }: { lang: Lang }) => {
  const bn = lang === 'bn';
  const left = 100 - BOOTCAMP_PROGRESS;
  return (
    <section id="journey" className="relative overflow-hidden px-6 py-24 border-t border-fuchsia-200 dark:border-fuchsia-900/30">
      <div className="mx-auto max-w-[1720px] relative z-10">
        <div className="mb-12 max-w-3xl">
          <h2 className="mb-2 flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-purple-500">
            <span className="h-1.5 w-1.5 rounded-full bg-purple-500" />{bn ? 'বর্তমান ফোকাস' : 'Current focus'}
          </h2>
          <h3 className="flex items-center gap-3 font-display text-3xl font-bold tracking-tight text-slate-900 dark:text-white md:text-4xl">
            <Sparkles className="shrink-0 text-fuchsia-500" size={30} />{bn ? 'এআই-চালিত ফুল স্ট্যাক ওয়েব ইঞ্জিনিয়ারিং' : 'AI-Driven Full Stack Web Engineering'}
          </h3>
          <p className="mt-4 text-sm leading-relaxed text-slate-600 dark:text-slate-400 md:text-base">
            {bn
              ? <><span className="font-bold text-slate-900 dark:text-white">প্রোগ্রামিং হিরো</span>-এর বুটক্যাম্প এখন শেষ পর্যায়ে — আধুনিক ওয়েব ইঞ্জিনিয়ারিংয়ের প্রায় সবটাই শেখা হয়ে গেছে। এআই-চালিত ওয়ার্কফ্লো, Next.js, MongoDB ও রোল-বেসড অ্যাক্সেস কন্ট্রোল (RBAC) এখন আমার প্রতিদিনের টুল।</>
              : <>My <span className="font-bold text-slate-900 dark:text-white">Programming Hero</span> bootcamp is in its final stretch — most of modern web engineering is already behind me. AI-assisted workflows, Next.js, MongoDB and role-based access control (RBAC) are now part of my daily toolkit.</>}
          </p>
        </div>

        <div className="grid gap-8 lg:grid-cols-12">
          {/* skills */}
          <div className="space-y-4 lg:col-span-7">
            {skills.map((s, i) => (
              <motion.div key={s.name.en} initial={{ opacity: 0, x: -24 }} whileInView={{ opacity: 1, x: 0 }} viewport={{ once: true }} transition={{ delay: i * 0.08 }}
                className="group relative overflow-hidden rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#12042b]/80 p-5 backdrop-blur transition-colors hover:border-fuchsia-400/60">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-slate-200 dark:border-white/10 bg-slate-100 dark:bg-white/5" style={{ color: s.color }}>{s.icon}</span>
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-bold text-slate-900 dark:text-white">{s.name[lang]}</span>
                      <span className="block truncate text-[11px] text-slate-500 dark:text-slate-400">{s.stack[lang]}</span>
                    </span>
                  </div>
                  <span className="shrink-0 rounded-full px-2.5 py-1 text-xs font-bold tabular-nums" style={{ color: s.color, background: `${s.color}22` }}>{bn ? bnDigits(s.pct) : s.pct}%</span>
                </div>
                <div className="mt-4 h-2.5 overflow-hidden rounded-full bg-slate-200 dark:bg-white/10">
                  <motion.div className="h-full rounded-full" style={{ background: `linear-gradient(90deg, ${s.color}, ${s.color}99)`, boxShadow: `0 0 12px ${s.color}99` }}
                    initial={{ width: 0 }} whileInView={{ width: `${s.pct}%` }} viewport={{ once: true }} transition={{ duration: 1.5, delay: 0.15 + i * 0.1, ease: 'easeOut' }} />
                </div>
              </motion.div>
            ))}
          </div>

          {/* progress ring + roadmap */}
          <motion.div initial={{ opacity: 0, y: 24 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }}
            className="relative overflow-hidden rounded-3xl border border-fuchsia-300/40 dark:border-fuchsia-500/20 bg-white dark:bg-[#12042b]/80 p-7 backdrop-blur lg:col-span-5">
            <div className="pointer-events-none absolute -right-16 -top-16 h-56 w-56 rounded-full bg-fuchsia-600/20 blur-3xl" />
            <div className="relative text-center">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-green-500/15 px-3 py-1 text-[10px] font-bold uppercase tracking-widest text-green-600 dark:text-green-400">
                <span className="relative flex h-2 w-2"><span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-green-400 opacity-75" /><span className="relative inline-flex h-2 w-2 rounded-full bg-green-500" /></span>
                {bn ? 'চূড়ান্ত পর্যায়' : 'Final stretch'}
              </span>
              <h4 className="mt-3 font-display text-lg font-bold text-slate-900 dark:text-white">{bn ? 'প্রোগ্রামিং হিরো বুটক্যাম্প' : 'Programming Hero Bootcamp'}</h4>
              <div className="mt-5"><BigRing pct={BOOTCAMP_PROGRESS} lang={lang} /></div>
              <p className="mt-4 text-xs text-slate-500 dark:text-slate-400">{bn ? `আর মাত্র ${bnDigits(left)}% বাকি` : `Only ${left}% left to go`}</p>
            </div>

            <ol className="relative mt-7 space-y-3.5 border-t border-slate-200 dark:border-white/10 pt-6">
              {phases.map(p => (
                <li key={p.title.en} className="flex items-center gap-3">
                  <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full ${p.state === 'done' ? 'bg-green-500/20 text-green-500' : p.state === 'doing' ? 'bg-amber-400/20 text-amber-500 dark:text-amber-300' : 'bg-slate-200 dark:bg-white/10 text-slate-400'}`}>
                    {p.state === 'done' ? <Check size={15} /> : p.state === 'doing' ? <Loader2 size={15} className="animate-spin" /> : <Rocket size={14} />}
                  </span>
                  <span className={`text-sm font-semibold ${p.state === 'next' ? 'text-slate-400 dark:text-slate-500' : 'text-slate-800 dark:text-slate-100'}`}>{p.title[lang]}</span>
                  {p.state === 'doing' && <span className="ml-auto rounded-full bg-amber-400/20 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-amber-600 dark:text-amber-300">{bn ? 'চলছে' : 'In progress'}</span>}
                </li>
              ))}
            </ol>

            <a href="#projects" className="relative mt-7 flex items-center justify-between rounded-2xl bg-gradient-to-r from-purple-600 to-fuchsia-600 px-5 py-4 text-sm font-bold text-white shadow-lg shadow-fuchsia-900/30 transition-opacity hover:opacity-90">
              <span className="flex items-center gap-2"><Zap size={16} />{bn ? 'ইতিমধ্যে তৈরি প্রজেক্টগুলো দেখুন' : 'See what I have already built'}</span><ArrowRight size={16} />
            </a>
          </motion.div>
        </div>
      </div>
    </section>
  );
};
