import React, { useState } from 'react';
import { motion } from 'motion/react';
import { BookOpen, CalendarCheck, MessageCircle, CheckCircle2, ArrowRight } from 'lucide-react';
import type { Lang, SiteSettings } from '../data/siteData';
import { useSite } from '../data/siteContext';
import { getIcon, withServiceExtras, type Bi } from '../data/content';
import { pickL, tl } from '../i18n';
import { pick } from '../../shared/blog';
import { useBlogPosts } from './Blog';
import { priceTag } from './Appointment';
import { bookService, waLink } from './HomeExtras';

/** Services come from the dashboard-editable site content. */
export const useServices = () => {
  const { content } = useSite();
  return content.services.map(s => { const x = withServiceExtras(s); const I = getIcon(s.icon); return { ...x, icon: <I size={26} /> }; });
};

const SERVICE_MSG: Bi = { en: 'Assalamu alaikum, I am interested in: ', bn: 'আসসালামু আলাইকুম, আমি এই সার্ভিসটি নিয়ে জানতে চাই: ', ar: 'السلام عليكم، أنا مهتم بخدمة: ' };

export const ServicesSection = ({ lang, heading, whatsapp = '' }: { lang: Lang; heading: React.ReactNode; whatsapp?: string }) => {
  const services = useServices();
  const { appointments } = useSite();
  const posts = useBlogPosts();
  const bn = lang === 'bn';

  return (
    <motion.section initial={{ opacity: 0, y: 50 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, margin: '-50px' }} transition={{ duration: 0.6 }} id="services" className="section-pad border-t border-fuchsia-200 dark:border-fuchsia-900/30">
      <div className="container-site">
        {heading}

        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3 lg:[&>*:last-child:nth-child(3n+1)]:col-start-2">
          {services.map((s, i) => {
            const type = appointments.types.find(t => t.active && t.id === s.bookType);
            const related = (posts ?? []).filter(p => s.blogCategory && p.category === s.blogCategory).slice(0, 2);
            const title = pickL(s.title, lang);
            return (
            <motion.div key={s.id} initial={{ opacity: 0, y: 24 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ delay: (i % 3) * 0.08 }}
              className="group relative flex flex-col overflow-hidden rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#12042b]/80 p-7 shadow-sm hover:border-fuchsia-400 dark:hover:border-fuchsia-500/60 hover:shadow-xl hover:shadow-fuchsia-900/20 transition-all">
              <div className="mb-5 flex items-start justify-between gap-3">
                <div className={`flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br ${s.accent} text-white shadow-lg group-hover:scale-110 group-hover:-rotate-3 transition-transform`}>{s.icon}</div>
                {type && <span className="rounded-full bg-amber-400/15 px-3 py-1 text-xs font-bold text-amber-700 dark:text-amber-300">{priceTag(type, bn)}</span>}
              </div>
              <h4 className="font-display text-lg font-bold text-slate-900 dark:text-white">{title}</h4>
              <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">{pickL(s.desc, lang)}</p>
              <ul className="mt-4 space-y-1.5">
                {(s.points[lang] ?? s.points.en).map(p => (
                  <li key={p} className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-300"><CheckCircle2 size={14} className="text-fuchsia-500 shrink-0" />{p}</li>
                ))}
              </ul>

              {related.length > 0 && (
                <div className="mt-5 border-t border-slate-100 pt-4 dark:border-white/10">
                  <div className="mb-2 text-[11.5px] font-bold uppercase tracking-widest text-slate-400">{tl('Read more', 'আরও পড়ুন', 'اقرأ المزيد')}</div>
                  <ul className="space-y-1.5">
                    {related.map(p => (
                      <li key={p.slug}><a href={`/blog/${p.slug}`} className="flex items-start gap-2 text-[13px] font-semibold leading-snug text-slate-700 hover:text-fuchsia-600 dark:text-slate-200 dark:hover:text-fuchsia-300">
                        <BookOpen size={14} className="mt-0.5 shrink-0 text-fuchsia-500" /><span className="line-clamp-2">{pick(p.title, lang)}</span></a></li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="mt-auto pt-6">
                <div className="flex flex-wrap gap-2">
                  {type && <button type="button" onClick={() => bookService(type.id)}
                    className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-full bg-gradient-to-r from-purple-600 to-fuchsia-600 px-4 py-2.5 text-[13px] font-bold text-white shadow-md shadow-fuchsia-900/20 transition hover:brightness-110">
                    <CalendarCheck size={15} />{tl('Book a session', 'সেশন বুক করুন', 'احجز جلسة')}</button>}
                  {whatsapp && <a href={waLink(whatsapp, pickL(SERVICE_MSG, lang) + title)} target="_blank" rel="noopener noreferrer"
                    className="inline-flex items-center justify-center gap-1.5 rounded-full border border-emerald-500/40 px-4 py-2.5 text-[13px] font-bold text-emerald-700 transition hover:bg-emerald-50 dark:text-emerald-300 dark:hover:bg-emerald-500/10">
                    <MessageCircle size={15} />WhatsApp</a>}
                </div>
                {s.link && <a href={s.link} className="mt-3 inline-flex items-center gap-1 text-[13px] font-bold text-fuchsia-600 hover:underline dark:text-fuchsia-300">
                  {tl('See details', 'বিস্তারিত দেখুন', 'عرض التفاصيل')}<ArrowRight size={14} className="rtl:rotate-180" /></a>}
              </div>
            </motion.div>
          );})}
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
            {isOpen && <div className="px-5 pb-4 text-sm leading-relaxed text-slate-600 dark:text-slate-300">{f.a[lang]}</div>}
          </div>
        );
      })}
    </div>
  );
  return (
    <motion.section initial={{ opacity: 0, y: 50 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, margin: '-50px' }} transition={{ duration: 0.6 }} id="faq" className="section-pad border-t border-fuchsia-200 dark:border-fuchsia-900/30">
      <div className="container-site">
        {heading}
        <div className="grid gap-3 md:grid-cols-2 md:gap-6">{col(faqs.slice(0, half), 0)}{col(faqs.slice(half), half)}</div>
      </div>
    </motion.section>
  );
};
