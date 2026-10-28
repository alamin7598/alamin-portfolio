import React, { useState } from 'react';
import { motion } from 'motion/react';
import { BookOpen, CalendarCheck, ExternalLink, GraduationCap, Globe2, MessageCircle, Mic2, PauseCircle, Send, Star, Users } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type { Lang, SiteSettings } from '../data/siteData';
import { Icon3D } from './Showcase';

type Bi = { en: string; bn: string };

/** Update these when teaching resumes or the TeacherOn profile changes. */
export const TEACHERON_URL = 'https://www.teacheron.com/tutor/9uzX';
export const TEACHING_OPEN = false;

const bnDigits = (n: number | string) => String(n).replace(/\d/g, d => '০১২৩৪৫৬৭৮৯'[Number(d)]);

const stats: { icon: React.ReactNode; value: string; label: Bi; hint?: Bi }[] = [
  { icon: <Star size={20} />, value: '8', label: { en: 'Years teaching', bn: 'বছর শিক্ষকতা' }, hint: { en: 'Professional experience', bn: 'পেশাদার অভিজ্ঞতা' } },
  { icon: <Users size={20} />, value: '1100+', label: { en: 'Online lessons', bn: 'অনলাইন ক্লাস' }, hint: { en: 'Since 2019', bn: '২০১৯ সাল থেকে' } },
  { icon: <Globe2 size={20} />, value: '9', label: { en: 'Countries', bn: 'দেশের ছাত্র' }, hint: { en: 'UK, Finland, Japan, UAE, Saudi Arabia, Germany, Switzerland, Canada, Bangladesh', bn: 'যুক্তরাজ্য, ফিনল্যান্ড, জাপান, UAE, সৌদি আরব, জার্মানি, সুইজারল্যান্ড, কানাডা, বাংলাদেশ' } },
  { icon: <GraduationCap size={20} />, value: '', label: { en: 'Hafez · Master’s (Kamil)', bn: 'হাফেজ · মাস্টার্স (কামিল)' }, hint: { en: 'Islamic Arabic University, Dhaka', bn: 'ইসলামিক আরবি বিশ্ববিদ্যালয়, ঢাকা' } },
];

const subjects: { icon: LucideIcon; title: Bi; text: Bi; tags: Bi[] }[] = [
  { icon: BookOpen, title: { en: 'Quran Recitation', bn: 'কুরআন তিলাওয়াত' }, text: { en: 'Noorani Qaida, correct pronunciation, Juz 1–30', bn: 'নূরানী কায়েদা, সহীহ উচ্চারণ, ১–৩০ পারা' }, tags: [{ en: 'Kids', bn: 'শিশু' }, { en: 'Adults', bn: 'প্রাপ্তবয়স্ক' }, { en: 'Beginner–Expert', bn: 'নতুন থেকে এক্সপার্ট' }] },
  { icon: Mic2, title: { en: 'Tajweed & Hifz', bn: 'তাজবীদ ও হিফজ' }, text: { en: 'Tajweed rules and Quran memorization', bn: 'নিয়মসহ তিলাওয়াত ও কুরআন মুখস্থ' }, tags: [{ en: 'Nazera', bn: 'নাজেরা' }, { en: 'Hifz', bn: 'হিফজ' }, { en: 'Tajweed', bn: 'তাজবীদ' }] },
  { icon: GraduationCap, title: { en: 'Islamic Studies', bn: 'দ্বীনিয়াত' }, text: { en: 'Salat step-by-step, Dua & Hadith, 99 Names, etiquette', bn: 'নামাজ শেখা, দোয়া-হাদিস, ৯৯ নাম, আদব ও ইতিহাস' }, tags: [{ en: 'Bangla', bn: 'বাংলা' }, { en: 'All ages', bn: 'সব বয়স' }] },
];

const courses: { name: string; level: Bi; points: Bi[]; hot?: boolean }[] = [
  { name: 'Quran Revolution 01', level: { en: 'Basic', bn: 'বেসিক' }, hot: true, points: [
    { en: 'Qaida & Tajweed (modern method)', bn: 'কায়েদা ও তাজবীদ (আধুনিক পদ্ধতি)' },
    { en: 'Quran reading & purification', bn: 'তিলাওয়াত ও কুরআন পিউরিফিকেশন' },
    { en: '20+ Surah memorization · Learn Salat', bn: '২০+ সূরা মুখস্থ · নামাজ শেখা' }] },
  { name: 'Quran Revolution 02', level: { en: 'Advanced', bn: 'অ্যাডভান্স' }, points: [
    { en: '3 Juz recitation with Tajweed', bn: '৩ পারা তিলাওয়াত ও তাজবীদ' },
    { en: 'Dua, Hadith & 99 Names memorization', bn: 'দোয়া-হাদিস ও ৯৯ নাম মুখস্থ' },
    { en: 'Surah Baqarah portions, Yaseen, Mulk, Kahf', bn: 'সূরা বাকারাহ অংশ, ইয়াসীন, মুলক, কাহফ' }] },
];

const plans: { name: string; price: number; days: number; lessons: number; hot?: boolean }[] = [
  { name: 'Silver', price: 50, days: 1, lessons: 4 },
  { name: 'Gold', price: 75, days: 2, lessons: 8, hot: true },
  { name: 'Diamond', price: 100, days: 3, lessons: 12 },
];

const timeline: { role: Bi; org: string; period: Bi }[] = [
  { role: { en: 'Founder & CEO', bn: 'প্রতিষ্ঠাতা ও CEO' }, org: 'Alamin Institute', period: { en: '2020 – Present · Online Quran-Sunnah & IT education', bn: '২০২০ – বর্তমান · অনলাইন কুরআন-সুন্নাহ ও আইটি শিক্ষা' } },
  { role: { en: 'Director & Senior Teacher', bn: 'পরিচালক ও সিনিয়র শিক্ষক' }, org: 'Iqra Madrasah, Dhaka', period: { en: '2020 – 2023', bn: '২০২০ – ২০২৩' } },
  { role: { en: 'Admin & Head Teacher', bn: 'অ্যাডমিন ও হেড টিচার' }, org: 'Alquran Academy', period: { en: '2018 – 2020', bn: '২০১৮ – ২০২০' } },
  { role: { en: 'Assistant Teacher', bn: 'সহকারী শিক্ষক' }, org: 'Talimul Quran Institute, Dhaka', period: { en: '2016 – 2018', bn: '২০১৬ – ২০১৮' } },
];

export const TeachingSection = ({ lang, settings, heading }: { lang: Lang; settings: SiteSettings; heading: React.ReactNode }) => {
  const bn = lang === 'bn';
  const t = (b: Bi) => (bn ? b.bn : b.en);
  const options = [
    ...plans.map(p => `${p.name} — ${bn ? `মাসে ${bnDigits(p.lessons)} ক্লাস` : `${p.lessons} lessons/month`} ($${p.price})`),
    ...courses.map(c => c.name),
    bn ? 'ট্রায়াল / আলোচনা' : 'Trial / just talk',
  ];
  const [f, setF] = useState({ name: '', contact: '', plan: options[1], note: '' });
  const [err, setErr] = useState(false);
  const pick = (plan: string) => { setF(s => ({ ...s, plan })); document.getElementById('teaching-form')?.scrollIntoView({ behavior: 'smooth', block: 'center' }); };
  const msg = () => `${bn ? 'অ্যাপয়েন্টমেন্ট অনুরোধ' : 'Teaching appointment request'}\n${bn ? 'প্ল্যান/কোর্স' : 'Plan/Course'}: ${f.plan}\n${bn ? 'নাম' : 'Name'}: ${f.name}\n${bn ? 'যোগাযোগ' : 'Contact'}: ${f.contact}${f.note ? `\n${bn ? 'দেশ ও সময়' : 'Country & preferred time'}: ${f.note}` : ''}`;
  const ok = () => { const v = f.name.trim() && f.contact.trim(); setErr(!v); return !!v; };
  const sendWa = () => { if (ok()) window.open(`https://wa.me/${settings.whatsapp}?text=${encodeURIComponent(msg())}`, '_blank'); };
  const sendMail = (e: React.FormEvent) => { e.preventDefault(); if (ok()) window.location.href = `mailto:${settings.email}?subject=${encodeURIComponent(`Teaching request from ${f.name}`)}&body=${encodeURIComponent(msg())}`; };
  const inp = `w-full rounded-lg border ${err ? 'border-red-500' : 'border-slate-200 dark:border-white/10'} bg-slate-100 dark:bg-[#0d0436] px-4 py-3 text-sm text-slate-900 dark:text-white focus:border-fuchsia-500 focus:outline-none transition-colors`;
  const card = 'rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#12042b]/80 p-6 backdrop-blur';
  const cta = 'inline-flex items-center justify-center gap-2 rounded-lg px-5 py-2.5 text-xs font-bold uppercase tracking-widest transition-all hover:scale-105 active:scale-95';
  const reqLabel = TEACHING_OPEN ? (bn ? 'অ্যাপয়েন্টমেন্ট নিন' : 'Book appointment') : (bn ? 'অনুরোধ করুন' : 'Request a slot');

  return (
    <section id="teaching" className="px-6 py-24 border-t border-fuchsia-200 dark:border-fuchsia-900/30">
      <div className="mx-auto max-w-[1520px]">
        {heading}

        {!TEACHING_OPEN && (
          <div className="mb-8 flex items-start gap-3 rounded-2xl border border-amber-400/40 bg-amber-400/10 p-4 text-sm text-amber-700 dark:text-amber-300">
            <PauseCircle size={20} className="mt-0.5 shrink-0" />
            <span>{bn ? 'বর্তমানে নতুন ছাত্র ভর্তি সাময়িক বন্ধ। অনুরোধ পাঠালে ক্লাস শুরুর আগে জানানো হবে।' : 'New student enrolment is paused for now. Send a request and you will be told before classes reopen.'}</span>
          </div>
        )}

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {stats.map((s, i) => (
            <motion.div key={i} initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ delay: i * 0.08 }} className={card}>
              <div className="flex items-center gap-2 text-fuchsia-500">{s.icon}</div>
              {s.value && <div className="mt-2 font-display text-4xl font-bold text-transparent bg-clip-text bg-gradient-to-r from-fuchsia-500 to-amber-400">{bn ? bnDigits(s.value) : s.value}</div>}
              <div className={`${s.value ? 'mt-1' : 'mt-3 text-lg'} font-bold text-slate-900 dark:text-white`}>{t(s.label)}</div>
              {s.hint && <div className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">{t(s.hint)}</div>}
            </motion.div>
          ))}
        </div>

        <h3 className="mt-14 mb-5 font-display text-xl font-bold text-slate-900 dark:text-white">{bn ? 'যা পড়াই' : 'What I teach'}</h3>
        <div className="grid gap-4 md:grid-cols-3">
          {subjects.map(s => (
            <div key={s.title.en} className={card}>
              <div className="flex items-center gap-3"><Icon3D icon={s.icon} from="#f0abfc" to="#9333ea" /><h4 className="font-bold text-slate-900 dark:text-white">{t(s.title)}</h4></div>
              <p className="mt-3 text-sm text-slate-600 dark:text-slate-300">{t(s.text)}</p>
              <div className="mt-3 flex flex-wrap gap-2">{s.tags.map(g => <span key={g.en} className="rounded-full border border-slate-200 dark:border-white/10 px-2.5 py-1 text-[11px] text-slate-500 dark:text-slate-400">{t(g)}</span>)}</div>
            </div>
          ))}
        </div>

        <h3 className="mt-14 mb-1 font-display text-xl font-bold text-slate-900 dark:text-white">{bn ? 'কোর্স' : 'Courses'}</h3>
        <p className="mb-5 text-xs text-slate-500">{bn ? '৩ মাস · ৩৬ লাইভ ক্লাস · সার্টিফিকেটসহ · গ্রুপ ৬–১০ জন' : '3 months · 36 live classes · certificate included · group of 6–10'}</p>
        <div className="grid gap-4 md:grid-cols-2">
          {courses.map(c => (
            <div key={c.name} className={`${card} ${c.hot ? 'border-fuchsia-500/60 shadow-lg shadow-fuchsia-900/20' : ''}`}>
              <span className="rounded-full bg-gradient-to-r from-fuchsia-500 to-amber-400 px-2.5 py-0.5 text-[10px] font-bold text-slate-900">{t(c.level)}</span>
              <h4 className="mt-2 font-display text-xl font-bold text-slate-900 dark:text-white">{c.name}</h4>
              <ul className="mt-3 list-disc space-y-1 pl-5 text-sm text-slate-600 dark:text-slate-300">{c.points.map(p => <li key={p.en}>{t(p)}</li>)}</ul>
              <button type="button" onClick={() => pick(c.name)} className={`${cta} mt-4 ${c.hot ? 'bg-gradient-to-r from-fuchsia-500 to-purple-600 text-white' : 'border border-slate-300 dark:border-white/15 text-slate-800 dark:text-white'}`}>{bn ? 'কোর্সে আগ্রহী' : 'I’m interested'}</button>
            </div>
          ))}
        </div>

        <h3 className="mt-14 mb-1 font-display text-xl font-bold text-slate-900 dark:text-white">{bn ? '১-টু-১ লাইভ প্ল্যান' : '1-to-1 live plans'}</h3>
        <p className="mb-5 text-xs text-slate-500">{bn ? 'প্রতি ক্লাস ৪০/৫৫ মিনিট · Zoom / Meet / Teams' : '40/55 min per lesson · Zoom / Meet / Teams'}</p>
        <div className="grid gap-4 md:grid-cols-3">
          {plans.map(p => (
            <div key={p.name} className={`${card} ${p.hot ? 'border-fuchsia-500/60 shadow-lg shadow-fuchsia-900/20' : ''}`}>
              {p.hot && <span className="rounded-full bg-gradient-to-r from-fuchsia-500 to-amber-400 px-2.5 py-0.5 text-[10px] font-bold text-slate-900">{bn ? 'জনপ্রিয়' : 'Popular'}</span>}
              <h4 className="mt-1 font-display text-xl font-bold text-slate-900 dark:text-white">{p.name}</h4>
              <p className="text-sm text-slate-600 dark:text-slate-300">{bn ? `সপ্তাহে ${bnDigits(p.days)} দিন · মাসে ${bnDigits(p.lessons)} ক্লাস` : `${p.days} day${p.days > 1 ? 's' : ''}/week · ${p.lessons} lessons/month`}</p>
              <div className="my-3 font-display text-3xl font-bold text-slate-900 dark:text-white">${bn ? bnDigits(p.price) : p.price}<span className="ml-1 text-sm font-normal text-slate-500">{bn ? '/মাস' : '/month'}</span></div>
              <button type="button" onClick={() => pick(options[plans.indexOf(p)])} className={`${cta} ${p.hot ? 'bg-gradient-to-r from-fuchsia-500 to-purple-600 text-white' : 'border border-slate-300 dark:border-white/15 text-slate-800 dark:text-white'}`}>{reqLabel}</button>
            </div>
          ))}
        </div>
        <p className="mt-3 text-xs text-slate-500">🇧🇩 {bn ? 'বাংলাদেশে বসবাসকারী ছাত্রদের জন্য ৩০% বিশেষ ছাড় · পেমেন্ট ও ক্লাস TeacherOn-এর মাধ্যমে' : '30% special discount for students living in Bangladesh · Payment & classes via TeacherOn'}</p>

        <div className="mt-12 grid gap-6 lg:grid-cols-2">
          <form id="teaching-form" onSubmit={sendMail} className={card} noValidate>
            <h4 className="mb-4 flex items-center gap-2 font-bold text-slate-900 dark:text-white"><CalendarCheck size={18} className="text-fuchsia-500" />{bn ? 'অ্যাপয়েন্টমেন্ট / ওয়েটলিস্ট অনুরোধ' : 'Appointment / waitlist request'}</h4>
            <div className="space-y-3">
              <input className={inp} value={f.name} onChange={e => setF({ ...f, name: e.target.value })} placeholder={bn ? 'আপনার নাম' : 'Your name'} />
              <input className={inp} value={f.contact} onChange={e => setF({ ...f, contact: e.target.value })} placeholder={bn ? 'ইমেইল / হোয়াটসঅ্যাপ' : 'Email / WhatsApp'} />
              <select className={inp} value={f.plan} onChange={e => setF({ ...f, plan: e.target.value })}>{options.map(o => <option key={o}>{o}</option>)}</select>
              <input className={inp} value={f.note} onChange={e => setF({ ...f, note: e.target.value })} placeholder={bn ? 'দেশ ও পছন্দের সময়' : 'Country & preferred time'} />
              {err && <p className="text-xs text-red-500">{bn ? 'নাম ও যোগাযোগ আবশ্যক' : 'Name and contact are required'}</p>}
              <div className="flex flex-wrap gap-3 pt-1">
                <button type="submit" className={`${cta} bg-gradient-to-r from-fuchsia-500 to-purple-600 text-white`}><Send size={14} />{bn ? 'ইমেইলে পাঠান' : 'Send by email'}</button>
                <button type="button" onClick={sendWa} className={`${cta} bg-gradient-to-r from-green-500 to-emerald-600 text-white`}><MessageCircle size={14} />WhatsApp</button>
                <a href={TEACHERON_URL} target="_blank" rel="noopener noreferrer" className={`${cta} border border-slate-300 dark:border-white/15 text-slate-800 dark:text-white`}><ExternalLink size={14} />{bn ? 'TeacherOn-এ বুক করুন' : 'Book on TeacherOn'}</a>
              </div>
            </div>
          </form>

          <div className={card}>
            <h4 className="mb-5 flex items-center gap-2 font-bold text-slate-900 dark:text-white"><GraduationCap size={18} className="text-fuchsia-500" />{bn ? 'শিক্ষকতার অভিজ্ঞতা' : 'Teaching experience'}</h4>
            <div className="relative space-y-5 border-l-2 border-slate-200 dark:border-white/10 pl-5">
              {timeline.map(x => (
                <div key={x.org} className="relative">
                  <span className="absolute -left-[27px] top-1.5 h-3 w-3 rounded-full bg-fuchsia-500 ring-4 ring-fuchsia-500/20" />
                  <div className="text-sm font-bold text-slate-900 dark:text-white">{t(x.role)} — {x.org}</div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">{t(x.period)}</div>
                </div>
              ))}
            </div>
            <a href={TEACHERON_URL} target="_blank" rel="noopener noreferrer" className="mt-6 inline-flex items-center gap-1.5 text-xs font-bold text-fuchsia-500 hover:underline"><ExternalLink size={13} />{bn ? 'TeacherOn প্রোফাইল দেখুন' : 'View my TeacherOn profile'}</a>
          </div>
        </div>
      </div>
    </section>
  );
};

/** Compact hero badge. */
export const TeachingBadge = ({ lang }: { lang: Lang }) => (
  <a href="#teaching" className="inline-flex flex-wrap items-center justify-center gap-x-2 rounded-full border border-amber-400/40 bg-amber-400/10 px-4 py-1.5 text-xs font-bold text-amber-700 dark:text-amber-300 transition-colors hover:bg-amber-400/20">
    🕌 {lang === 'bn' ? 'হাফেজে কুরআন · ইসলামিক স্টাডিজে মাস্টার্স · ২০১৯ থেকে অনলাইনে শিক্ষকতা · ১১০০+ ক্লাস' : 'Hafez of the Quran · Master’s in Islamic Studies · Online teaching since 2019 · 1100+ lessons'}
  </a>
);
