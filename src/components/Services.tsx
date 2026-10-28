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


const steps: { title: Bi; desc: Bi }[] = [
  { title: { en: 'Tell me what you need', bn: 'আপনার প্রয়োজন জানান' }, desc: { en: 'Message me on WhatsApp or email with a short description of your goal.', bn: 'হোয়াটসঅ্যাপ বা ইমেইলে আপনার লক্ষ্যের সংক্ষিপ্ত বিবরণ পাঠান।' } },
  { title: { en: 'We plan the scope', bn: 'পরিধি ঠিক করি' }, desc: { en: 'We agree on features, timeline and the best approach together.', bn: 'ফিচার, সময়সীমা ও সেরা পদ্ধতি আমরা একসাথে ঠিক করি।' } },
  { title: { en: 'I build & support', bn: 'তৈরি ও সহায়তা' }, desc: { en: 'I deliver the work, then stay available for changes and support.', bn: 'আমি কাজ বুঝিয়ে দিই, তারপর পরিবর্তন ও সহায়তার জন্য পাশে থাকি।' } },
];

const timelines: { id: string; label: Bi }[] = [
  { id: 'asap', label: { en: 'As soon as possible', bn: 'যত দ্রুত সম্ভব' } },
  { id: '1m', label: { en: 'Within a month', bn: 'এক মাসের মধ্যে' } },
  { id: 'flex', label: { en: 'Flexible', bn: 'নমনীয়' } },
];

export const ServicesSection = ({ lang, settings, heading }: { lang: Lang; settings: SiteSettings; heading: React.ReactNode }) => {
  const services = useServices();
  const [picked, setPicked] = useState<string[]>([]);
  const [timeline, setTimeline] = useState('flex');
  const [name, setName] = useState('');
  const [note, setNote] = useState('');
  const bn = lang === 'bn';

  const toggle = (id: string) => setPicked(p => (p.includes(id) ? p.filter(x => x !== id) : [...p, id]));

  const buildMessage = () => {
    const sel = services.filter(s => picked.includes(s.id)).map(s => s.title[lang]).join(', ') || (bn ? 'নির্দিষ্ট করিনি' : 'Not specified');
    const tl = timelines.find(t => t.id === timeline)!.label[lang];
    return bn
      ? `আসসালামু আলাইকুম, আমি ${name || '—'}।\nসার্ভিস: ${sel}\nসময়সীমা: ${tl}\n${note ? `বিস্তারিত: ${note}` : ''}`.trim()
      : `Assalamu Alaikum, I'm ${name || '—'}.\nService: ${sel}\nTimeline: ${tl}\n${note ? `Details: ${note}` : ''}`.trim();
  };
  const waHref = `https://wa.me/${settings.whatsapp}?text=${encodeURIComponent(buildMessage())}`;
  const mailHref = `mailto:${settings.email}?subject=${encodeURIComponent(bn ? 'পোর্টফোলিও থেকে অনুসন্ধান' : 'Portfolio enquiry')}&body=${encodeURIComponent(buildMessage())}`;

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

        <div className="mt-16 grid gap-8 lg:grid-cols-5">
          {/* how it works */}
          <div className="lg:col-span-2">
            <h3 className="font-display text-2xl font-bold text-slate-900 dark:text-white">{bn ? 'কীভাবে কাজ করব' : 'How we work together'}</h3>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{bn ? 'তিনটি সহজ ধাপে শুরু করুন।' : 'Get started in three simple steps.'}</p>
            <ol className="mt-6 space-y-4">
              {steps.map((st, i) => (
                <li key={i} className="flex gap-4 rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#12042b]/80 p-4">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-fuchsia-500 to-purple-600 text-sm font-bold text-white">{bn ? ['১', '২', '৩'][i] : i + 1}</span>
                  <div>
                    <div className="font-bold text-slate-900 dark:text-white">{st.title[lang]}</div>
                    <div className="mt-0.5 text-sm text-slate-600 dark:text-slate-400">{st.desc[lang]}</div>
                  </div>
                </li>
              ))}
            </ol>
          </div>

          {/* quick enquiry builder */}
          <div className="lg:col-span-3 rounded-2xl border border-fuchsia-300/40 dark:border-fuchsia-500/20 bg-white dark:bg-[#12042b]/80 p-6 sm:p-8 shadow-lg shadow-fuchsia-900/10">
            <h3 className="font-display text-2xl font-bold text-slate-900 dark:text-white">{bn ? 'কুইক এনকোয়্যারি' : 'Quick enquiry'}</h3>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{bn ? 'সার্ভিস বেছে নিন — বার্তা তৈরি হয়ে যাবে, আপনি শুধু পাঠান।' : 'Pick what you need — your message is written for you, just send it.'}</p>

            <div className="mt-5 flex flex-wrap gap-2">
              {services.map(s => {
                const on = picked.includes(s.id);
                return (
                  <button key={s.id} type="button" onClick={() => toggle(s.id)} aria-pressed={on}
                    className={`rounded-lg border px-3 py-2 text-xs font-bold transition-all ${on ? 'border-transparent bg-gradient-to-r from-purple-600 to-fuchsia-600 text-white shadow-lg shadow-fuchsia-900/30' : 'border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300 hover:border-fuchsia-400'}`}>
                    {s.title[lang]}
                  </button>
                );
              })}
            </div>

            <div className="mt-5 grid gap-4 sm:grid-cols-2">
              <label className="block">
                <span className="mb-1.5 block text-[10px] font-bold uppercase tracking-widest text-slate-500">{bn ? 'আপনার নাম' : 'Your name'}</span>
                <input value={name} onChange={e => setName(e.target.value)} className="w-full rounded-lg border border-slate-200 dark:border-white/10 bg-slate-100 dark:bg-[#0d0436] px-3 py-2.5 text-sm text-slate-900 dark:text-white focus:border-fuchsia-500 focus:outline-none" />
              </label>
              <label className="block">
                <span className="mb-1.5 block text-[10px] font-bold uppercase tracking-widest text-slate-500">{bn ? 'সময়সীমা' : 'Timeline'}</span>
                <select value={timeline} onChange={e => setTimeline(e.target.value)} className="w-full rounded-lg border border-slate-200 dark:border-white/10 bg-slate-100 dark:bg-[#0d0436] px-3 py-2.5 text-sm text-slate-900 dark:text-white focus:border-fuchsia-500 focus:outline-none">
                  {timelines.map(t => <option key={t.id} value={t.id}>{t.label[lang]}</option>)}
                </select>
              </label>
              <label className="block sm:col-span-2">
                <span className="mb-1.5 block text-[10px] font-bold uppercase tracking-widest text-slate-500">{bn ? 'সংক্ষিপ্ত বিবরণ (ঐচ্ছিক)' : 'Short details (optional)'}</span>
                <textarea rows={3} value={note} onChange={e => setNote(e.target.value)} className="w-full resize-none rounded-lg border border-slate-200 dark:border-white/10 bg-slate-100 dark:bg-[#0d0436] px-3 py-2.5 text-sm text-slate-900 dark:text-white focus:border-fuchsia-500 focus:outline-none" />
              </label>
            </div>

            <div className="mt-6 flex flex-wrap gap-3">
              <a href={waHref} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 rounded-xl bg-[#25D366] px-5 py-3 text-xs font-bold uppercase tracking-widest text-white shadow-lg shadow-green-900/30 hover:bg-[#1ebd5a] transition-colors"><MessageCircle size={16} />{bn ? 'হোয়াটসঅ্যাপে পাঠান' : 'Send on WhatsApp'}</a>
              <a href={mailHref} className="inline-flex items-center gap-2 rounded-xl border border-slate-300 dark:border-white/20 px-5 py-3 text-xs font-bold uppercase tracking-widest text-slate-700 dark:text-slate-200 hover:border-fuchsia-500 hover:text-fuchsia-500 transition-colors"><Mail size={16} />{bn ? 'ইমেইলে পাঠান' : 'Send by email'}</a>
            </div>
          </div>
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

/* ---------- CTA banner ---------- */
export const CtaBanner = ({ lang, settings }: { lang: Lang; settings: SiteSettings }) => {
  const bn = lang === 'bn';
  const chips = bn ? ['বিজনেস ওয়েবসাইট', 'সাস অ্যাপ', 'এআই অটোমেশন', 'ল্যান্ডিং পেজ'] : ['Business websites', 'SaaS apps', 'AI automation', 'Landing pages'];
  return (
    <section className="px-6 pb-16">
      <div className="mx-auto max-w-[1520px] overflow-hidden rounded-3xl border border-amber-400/30 bg-gradient-to-br from-[#2a0a52] via-[#1a0640] to-[#12042b] p-8 shadow-2xl shadow-fuchsia-900/30 md:p-12">
        <div className="grid items-center gap-8 md:grid-cols-5">
          <div className="md:col-span-3">
            <span className="inline-flex rounded-full bg-amber-400 px-3 py-1 text-[10px] font-bold uppercase tracking-widest text-black">{bn ? 'ওয়েবসাইট ও অ্যাপ ডেভেলপমেন্ট' : 'Web & app development'}</span>
            <h3 className="mt-4 font-display text-3xl font-bold leading-tight text-white md:text-4xl">{bn ? 'আপনার ব্যবসার জন্য একটি ওয়েবসাইট চান?' : 'Need a website for your business?'}</h3>
            <p className="mt-3 text-sm leading-relaxed text-slate-300">{bn ? 'আধুনিক, দ্রুত ও রেসপন্সিভ ওয়েবসাইট — বাংলা ও ইংরেজি দুই ভাষায়। আসুন একসাথে আপনার আইডিয়াকে বাস্তব করি।' : 'Modern, fast and responsive websites in Bangla and English. Let’s turn your idea into something real.'}</p>
            <div className="mt-5 flex flex-wrap gap-2">
              {chips.map(c => <span key={c} className="rounded-full border border-white/15 bg-white/5 px-3 py-1 text-xs font-semibold text-slate-200">{c}</span>)}
            </div>
          </div>
          <div className="space-y-3 md:col-span-2">
            <a href={`https://wa.me/${settings.whatsapp}`} target="_blank" rel="noreferrer" className="flex items-center justify-between gap-3 rounded-2xl bg-[#25D366] px-5 py-4 font-bold text-white shadow-lg hover:bg-[#1ebd5a] transition-colors">
              <span className="flex items-center gap-3"><MessageCircle size={20} />{bn ? 'হোয়াটসঅ্যাপে কথা বলুন' : 'Chat on WhatsApp'}</span><ArrowRight size={18} />
            </a>
            <a href={`mailto:${settings.email}`} className="flex items-center justify-between gap-3 rounded-2xl border border-white/15 bg-white/5 px-5 py-4 font-semibold text-white hover:border-fuchsia-400 transition-colors">
              <span className="flex min-w-0 items-center gap-3"><Send size={18} className="shrink-0" /><span className="truncate">{settings.email}</span></span><ArrowRight size={18} />
            </a>
          </div>
        </div>
      </div>
    </section>
  );
};
