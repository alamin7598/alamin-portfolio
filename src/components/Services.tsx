import React, { useState } from 'react';
import { motion } from 'motion/react';
import {
  BookOpen, Code2, Server, Bot, Palette, School, MessageCircle, Mail, Send, CheckCircle2, ArrowRight
} from 'lucide-react';
import type { Lang, SiteSettings } from '../data/siteData';
import { useSite } from '../data/siteContext';
import { getIcon } from '../data/content';

/** Services come from the dashboard-editable site content. */
export const useServices = () => {
  const { content } = useSite();
  return content.services.map(s => { const I = getIcon(s.icon); return { ...s, icon: <I size={26} /> }; });
};

type Bi = { en: string; bn: string };
export const ServicesSection = ({ lang, heading }: { lang: Lang; heading: React.ReactNode }) => {
  const services = useServices();

  return (
    <motion.section initial={{ opacity: 0, y: 50 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, margin: '-50px' }} transition={{ duration: 0.6 }} id="services" className="py-24 px-6 border-t border-fuchsia-200 dark:border-fuchsia-900/30">
      <div className="max-w-[1520px] mx-auto">
        {heading}

        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {services.map((s, i) => (
            <motion.div key={s.id} initial={{ opacity: 0, y: 24 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ delay: (i % 3) * 0.08 }}
              className="group relative overflow-hidden rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#12042b]/80 p-7 shadow-sm hover:border-fuchsia-400 dark:hover:border-fuchsia-500/60 hover:shadow-xl hover:shadow-fuchsia-900/20 transition-all hover:-translate-y-1">
              <div className={`mb-5 flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br ${s.accent} text-white shadow-lg group-hover:scale-110 group-hover:-rotate-3 transition-transform`}>{s.icon}</div>
              <h4 className="font-display text-lg font-bold text-slate-900 dark:text-white">{s.title[lang]}</h4>
              <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400">{s.desc[lang]}</p>
              <ul className="mt-4 space-y-1.5">
                {s.points[lang].map(p => (
                  <li key={p} className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-300"><CheckCircle2 size={14} className="text-fuchsia-500 shrink-0" />{p}</li>
                ))}
              </ul>
            </motion.div>
          ))}
        </div>
      </div>
    </motion.section>
  );
};

/* ---------- FAQ ---------- */

export const FaqSection = ({ lang, heading }: { lang: Lang; heading: React.ReactNode }) => {
  const faqs = useSite().content.faqs;
  const [open, setOpen] = useState<number | null>(0);
  const half = Math.ceil(faqs.length / 2);
  const col = (items: typeof faqs, offset: number) => (
    <div className="space-y-3">
      {items.map((f, i) => {
        const idx = i + offset;
        const isOpen = open === idx;
        return (
          <div key={idx} className={`rounded-xl border bg-white dark:bg-[#12042b]/80 transition-colors ${isOpen ? 'border-fuchsia-400 dark:border-fuchsia-500/60' : 'border-slate-200 dark:border-white/10'}`}>
            <button type="button" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : idx)} className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left">
              <span className="text-sm font-bold text-slate-900 dark:text-white">{f.q[lang]}</span>
              <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-fuchsia-500/10 text-fuchsia-500 transition-transform ${isOpen ? 'rotate-45' : ''}`}>+</span>
            </button>
            {isOpen && <div className="px-5 pb-4 text-sm leading-relaxed text-slate-600 dark:text-slate-400">{f.a[lang]}</div>}
          </div>
        );
      })}
    </div>
  );
  return (
    <motion.section initial={{ opacity: 0, y: 50 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, margin: '-50px' }} transition={{ duration: 0.6 }} id="faq" className="py-24 px-6 border-t border-fuchsia-200 dark:border-fuchsia-900/30">
      <div className="max-w-[1520px] mx-auto">
        {heading}
        <div className="grid gap-3 md:grid-cols-2 md:gap-6">{col(faqs.slice(0, half), 0)}{col(faqs.slice(half), half)}</div>
      </div>
    </motion.section>
  );
};
