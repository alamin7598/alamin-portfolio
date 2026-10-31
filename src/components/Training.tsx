import React from 'react';
import { tl } from '../i18n';
import { motion } from 'motion/react';
import { Calendar, GraduationCap, MapPin, Rocket } from 'lucide-react';
import type { Lang } from '../data/siteData';
import { Icon3D } from './Showcase';
import { useBootcampProgress } from './Journey';

type Course = { name: string; institution: string; duration: string; loc: string };

const toWestern = (s: string) => s.replace(/[০-৯]/g, d => String('০১২৩৪৫৬৭৮৯'.indexOf(d)));
const yearOf = (c: Course) => {
  const ys = toWestern(c.duration).match(/\d{4}/g);
  return ys ? Number(ys[ys.length - 1]) : 0;
};
const palette: [string, string][] = [['#f0abfc', '#9333ea'], ['#93c5fd', '#2563eb'], ['#fcd34d', '#d97706'], ['#86efac', '#059669'], ['#fda4af', '#e11d48']];

export const TrainingTimeline = ({ lang, list, heading }: { lang: Lang; list: Course[]; heading: React.ReactNode }) => {
  const BOOTCAMP_PROGRESS = useBootcampProgress();
  const bn = lang === 'bn';
  const sorted = [...list].sort((a, b) => yearOf(b) - yearOf(a));
  return (
    <section id="trainings" className="overflow-x-clip section-pad border-t border-fuchsia-200 dark:border-fuchsia-900/30">
      <div className="container-site">
        {heading}

        {/* ongoing */}
        <motion.div initial={{ opacity: 0, y: 24 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }}
          className="relative mb-10 overflow-hidden rounded-2xl border border-amber-400/40 bg-gradient-to-r from-amber-400/10 via-fuchsia-500/10 to-purple-600/10 p-6 backdrop-blur sm:p-8">
          <div className="flex flex-col items-start gap-5 sm:flex-row sm:items-center">
            <Icon3D icon={Rocket} from="#fcd34d" to="#ea580c" />
            <div className="flex-1">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-green-500/15 px-2.5 py-1 text-[13px] font-bold uppercase tracking-widest text-green-600 dark:text-green-400">
                <span className="relative flex h-2 w-2"><span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-green-400 opacity-75" /><span className="relative inline-flex h-2 w-2 rounded-full bg-green-500" /></span>
                {tl('Currently learning', 'বর্তমানে শিখছি')}
              </span>
              <h4 className="mt-2 font-display text-xl font-bold text-slate-900 dark:text-white md:text-2xl">{tl('Programming Hero — Web Development Bootcamp', 'প্রোগ্রামিং হিরো — ওয়েব ডেভেলপমেন্ট বুটক্যাম্প')}</h4>
              <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">{tl('AI-assisted workflows, Next.js, MongoDB and role-based access control.', 'এআই-সহায়ক ওয়ার্কফ্লো, Next.js, MongoDB ও রোল-বেসড অ্যাক্সেস কন্ট্রোল।')}</p>
              <div className="mt-3 flex items-center gap-3">
                <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-slate-200 dark:bg-white/10">
                  <motion.div className="h-full rounded-full bg-gradient-to-r from-fuchsia-500 to-amber-300" initial={{ width: 0 }} whileInView={{ width: `${BOOTCAMP_PROGRESS}%` }} viewport={{ once: true }} transition={{ duration: 1.4, ease: 'easeOut' }} />
                </div>
                <span className="text-sm font-bold tabular-nums text-fuchsia-600 dark:text-fuchsia-300">{bn ? String(BOOTCAMP_PROGRESS).replace(/\d/g, d => '০১২৩৪৫৬৭৮৯'[Number(d)]) : BOOTCAMP_PROGRESS}%</span>
              </div>
            </div>
          </div>
        </motion.div>

        {/* timeline */}
        <div className="relative">
          <div className="absolute bottom-0 left-5 top-0 w-px bg-gradient-to-b from-fuchsia-500 via-purple-500/40 to-transparent md:left-1/2" />
          <div className="space-y-8">
            {sorted.map((c, i) => {
              const right = i % 2 === 1;
              const [from, to] = palette[i % palette.length];
              const year = yearOf(c);
              return (
                <motion.div key={c.name} initial={{ opacity: 0, x: right ? 30 : -30 }} whileInView={{ opacity: 1, x: 0 }} viewport={{ once: true, margin: '-40px' }} transition={{ duration: 0.5 }}
                  className="relative md:grid md:grid-cols-2 md:gap-14">
                  <span className="absolute left-5 top-8 z-10 -ml-1.5 h-3 w-3 rounded-full bg-fuchsia-500 ring-4 ring-fuchsia-500/20 md:left-1/2" />
                  <div className={`pl-14 md:pl-0 ${right ? 'md:col-start-2' : 'md:col-start-1 md:text-right'}`}>
                    <div className={`group relative rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#12042b]/80 p-6 backdrop-blur transition-all hover:-translate-y-1 hover:border-fuchsia-400/60 hover:shadow-xl hover:shadow-fuchsia-900/20 ${right ? '' : 'md:pr-6'}`}>
                      <div className={`flex items-start gap-4 ${right ? '' : 'md:flex-row-reverse'}`}>
                        <Icon3D icon={GraduationCap} from={from} to={to} />
                        <div className="min-w-0 flex-1">
                          {year > 0 && <span className="mb-2 inline-block rounded-full bg-fuchsia-500/15 px-2.5 py-0.5 text-[12.5px] font-bold tabular-nums text-fuchsia-600 dark:text-fuchsia-300">{bn ? String(year).replace(/\d/g, d => '০১২৩৪৫৬৭৮৯'[Number(d)]) : year}</span>}
                          <h4 className="font-display text-lg font-bold leading-snug text-slate-900 dark:text-white">{c.name}</h4>
                          <p className="mt-1 text-sm font-semibold text-slate-600 dark:text-slate-300">{c.institution}</p>
                          <div className={`mt-3 flex flex-wrap gap-2 text-[12.5px] font-semibold text-slate-500 dark:text-slate-300 ${right ? '' : 'md:justify-end'}`}>
                            <span className="inline-flex items-center gap-1.5 rounded-md bg-slate-100 dark:bg-white/5 px-2 py-1"><Calendar size={12} className="text-fuchsia-500" />{c.duration}</span>
                            <span className="inline-flex items-center gap-1.5 rounded-md bg-slate-100 dark:bg-white/5 px-2 py-1"><MapPin size={12} className="text-fuchsia-500" />{c.loc}</span>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                </motion.div>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
};
