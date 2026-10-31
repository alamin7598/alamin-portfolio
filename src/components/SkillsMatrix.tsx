import React, { useState } from 'react';
import { tl } from '../i18n';
import { AnimatePresence, motion } from 'motion/react';
import { PolarAngleAxis, PolarGrid, PolarRadiusAxis, Radar, RadarChart, ResponsiveContainer } from 'recharts';
import { Bot, Cpu, Languages, Layers, LayoutGrid, Package } from 'lucide-react';
import type { Lang } from '../data/siteData';

type Group = { category: string; skills: { name: string; pct: number }[] };

const catMeta: Record<string, { bn: string; icon: React.ReactNode; color: string }> = {
  Languages: { bn: 'ভাষা', icon: <Languages size={14} />, color: '#22d3ee' },
  'AI Tools & Automation': { bn: 'এআই টুলস ও অটোমেশন', icon: <Bot size={14} />, color: '#d946ef' },
  'Software & Productivity': { bn: 'সফটওয়্যার ও প্রোডাক্টিভিটি', icon: <Package size={14} />, color: '#a855f7' },
  'Operating Systems': { bn: 'অপারেটিং সিস্টেম', icon: <Cpu size={14} />, color: '#fbbf24' },
};

const level = (pct: number, bn: boolean) =>
  pct >= 90 ? (tl('Expert', 'এক্সপার্ট')) : pct >= 75 ? (tl('Advanced', 'অ্যাডভান্সড')) : pct >= 50 ? (tl('Intermediate', 'মধ্যম')) : (tl('Basic', 'প্রাথমিক'));

export const SkillsMatrix = ({ lang, radar, groups, core, heading, domainTitle, coreTitle }: {
  lang: Lang; radar: { subject: string; A: number; fullMark: number }[]; groups: Group[]; core: string[];
  heading: React.ReactNode; domainTitle: string; coreTitle: string;
}) => {
  const bn = lang === 'bn';
  const [tab, setTab] = useState<string>('all');
  const all = groups.flatMap(g => g.skills.map(s => ({ ...s, cat: g.category })));
  const shown = tab === 'all' ? all : all.filter(s => s.cat === tab);
  const sorted = [...shown].sort((a, b) => b.pct - a.pct);

  return (
    <section id="skills" className="section-pad border-t border-fuchsia-200 dark:border-fuchsia-900/30">
      <div className="container-site">
        {heading}
        <div className="grid gap-8 lg:grid-cols-12">
          {/* left: radar + core */}
          <div className="flex flex-col gap-6 lg:col-span-5">
            <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#12042b]/80 p-6 backdrop-blur">
              <h3 className="mb-2 text-center text-lg font-bold text-slate-900 dark:text-white">{domainTitle}</h3>
              <div className="h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <RadarChart cx="50%" cy="50%" outerRadius="62%" margin={{ top: 8, right: 36, bottom: 8, left: 36 }} data={radar}>
                    <PolarGrid stroke="#a855f7" strokeOpacity={0.3} />
                    <PolarAngleAxis dataKey="subject" tick={{ fill: '#94a3b8', fontSize: 10 }} />
                    <PolarRadiusAxis angle={30} domain={[0, 100]} tick={false} axisLine={false} />
                    <Radar name="Al Amin" dataKey="A" stroke="#d946ef" fill="#d946ef" fillOpacity={0.4} />
                  </RadarChart>
                </ResponsiveContainer>
              </div>
            </div>
            <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#12042b]/80 p-6 backdrop-blur">
              <h3 className="mb-4 text-lg font-bold text-slate-900 dark:text-white">{coreTitle}</h3>
              <div className="flex flex-wrap gap-2">
                {core.map(c => (
                  <span key={c} className="rounded-full border border-fuchsia-400/30 bg-fuchsia-500/10 px-3 py-1.5 text-xs font-bold text-fuchsia-700 dark:text-fuchsia-200 transition-colors hover:border-fuchsia-400">{c}</span>
                ))}
              </div>
            </div>
          </div>

          {/* right: tabs + bars */}
          <div className="lg:col-span-7">
            <div className="mb-5 flex flex-wrap gap-2" role="tablist">
              {[{ id: 'all', label: tl('All', 'সবগুলো'), icon: <LayoutGrid size={14} />, count: all.length }, ...groups.map(g => ({ id: g.category, label: bn ? catMeta[g.category]?.bn ?? g.category : tl(g.category, g.category), icon: catMeta[g.category]?.icon ?? <Layers size={14} />, count: g.skills.length }))].map(t => (
                <button key={t.id} role="tab" aria-selected={tab === t.id} onClick={() => setTab(t.id)}
                  className={`inline-flex items-center gap-2 rounded-lg border px-3.5 py-2 text-xs font-bold uppercase tracking-wider transition-all ${tab === t.id ? 'border-transparent bg-gradient-to-r from-purple-600 to-fuchsia-600 text-white shadow-lg shadow-fuchsia-900/30' : 'border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300 hover:border-fuchsia-400'}`}>
                  {t.icon}{t.label}<span className={`rounded-full px-1.5 text-[13px] ${tab === t.id ? 'bg-white/25' : 'bg-slate-100 dark:bg-white/10'}`}>{t.count}</span>
                </button>
              ))}
            </div>
            <div key={tab} className="grid gap-3 sm:grid-cols-2">
              <AnimatePresence initial={false}>
                {sorted.map((s, i) => {
                  const color = catMeta[s.cat]?.color ?? '#d946ef';
                  return (
                    <motion.div key={s.cat + s.name} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.03 }}
                      className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#12042b]/80 p-4 backdrop-blur transition-colors hover:border-fuchsia-400/60">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-bold text-slate-800 dark:text-slate-100">{s.name}</span>
                        <span className="text-sm font-bold tabular-nums" style={{ color }}>{s.pct}%</span>
                      </div>
                      <div className="mt-2.5 h-2 overflow-hidden rounded-full bg-slate-200 dark:bg-white/10">
                        <motion.div className="h-full rounded-full" style={{ background: `linear-gradient(90deg, ${color}, ${color}aa)`, boxShadow: `0 0 10px ${color}88` }}
                          initial={{ width: 0 }} animate={{ width: `${s.pct}%` }} transition={{ duration: 1, delay: 0.1 + i * 0.03, ease: 'easeOut' }} />
                      </div>
                      <div className="mt-2 text-[13px] font-bold uppercase tracking-widest text-slate-500">{level(s.pct, bn)}</div>
                    </motion.div>
                  );
                })}
              </AnimatePresence>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
