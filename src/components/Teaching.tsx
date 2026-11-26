import React from 'react';
import { pickL, tl } from '../i18n';
import { motion } from 'motion/react';
import { BookOpen, CalendarCheck, CreditCard, ExternalLink, GraduationCap, Globe2, Mail, MessageCircle, Mic2, PauseCircle, PlayCircle, Star, Users } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type { Lang, SiteSettings } from '../data/siteData';
import { useSite } from '../data/siteContext';
import { Icon3D } from './Showcase';
import { startBooking } from './Appointment';

type Bi = { en: string; bn: string; ar?: string };

const bnDigits = (n: number | string) => String(n).replace(/\d/g, d => '০১২৩৪৫৬৭৮৯'[Number(d)]);

const stats: { icon: React.ReactNode; value: string; label: Bi; hint?: Bi }[] = [
  { icon: <Star size={20} />, value: '8', label: { en: 'Years teaching', bn: 'বছর শিক্ষকতা' }, hint: { en: 'Professional experience', bn: 'পেশাদার অভিজ্ঞতা' } },
  { icon: <Users size={20} />, value: '1100+', label: { en: 'Online lessons', bn: 'অনলাইন ক্লাস' }, hint: { en: 'Since 2019', bn: '২০১৯ সাল থেকে' } },
  { icon: <Globe2 size={20} />, value: '9', label: { en: 'Countries', bn: 'দেশের ছাত্র' }, hint: { en: 'UK, Finland, Japan, UAE, Saudi Arabia, Germany, Switzerland, Canada, Bangladesh', bn: 'যুক্তরাজ্য, ফিনল্যান্ড, জাপান, সংযুক্ত আরব আমিরাত, সৌদি আরব, জার্মানি, সুইজারল্যান্ড, কানাডা, বাংলাদেশ' } },
  { icon: <GraduationCap size={20} />, value: '', label: { en: 'Hafez · Master’s (Kamil)', bn: 'হাফেজ · মাস্টার্স (কামিল)' }, hint: { en: 'Islamic Arabic University, Dhaka', bn: 'ইসলামিক আরবি বিশ্ববিদ্যালয়, ঢাকা' } },
];

const subjects: { icon: LucideIcon; title: Bi; text: Bi; tags: Bi[] }[] = [
  { icon: BookOpen, title: { en: 'Quran Recitation', bn: 'কুরআন তিলাওয়াত' }, text: { en: 'Noorani Qaida, correct pronunciation, Juz 1–30', bn: 'নূরানী কায়েদা, সহীহ উচ্চারণ, ১–৩০ পারা' }, tags: [{ en: 'Kids', bn: 'শিশু' }, { en: 'Adults', bn: 'প্রাপ্তবয়স্ক' }, { en: 'Beginner–Expert', bn: 'নতুন থেকে এক্সপার্ট' }] },
  { icon: Mic2, title: { en: 'Tajweed & Hifz', bn: 'তাজবীদ ও হিফজ' }, text: { en: 'Tajweed rules and Quran memorization', bn: 'নিয়মসহ তিলাওয়াত ও কুরআন মুখস্থ' }, tags: [{ en: 'Nazera', bn: 'নাজেরা' }, { en: 'Hifz', bn: 'হিফজ' }, { en: 'Tajweed', bn: 'তাজবীদ' }] },
  { icon: GraduationCap, title: { en: 'Islamic Studies', bn: 'দ্বীনিয়াত' }, text: { en: 'Salat step-by-step, Dua & Hadith, 99 Names, etiquette', bn: 'নামাজ শেখা, দোয়া-হাদিস, ৯৯ নাম, আদব ও ইতিহাস' }, tags: [{ en: 'Bangla', bn: 'বাংলা' }, { en: 'All ages', bn: 'সব বয়স' }] },
];

/** The default plan names in Bangla (Arabic comes from the dictionary); other names show as written. */
const PLAN_BN: Record<string, string> = { Silver: 'সিলভার', Gold: 'গোল্ড', Diamond: 'ডায়মন্ড' };
const planName = (name: string) => (PLAN_BN[name] ? tl(name, PLAN_BN[name]) : name);

const timeline: { role: Bi; org: string; period: Bi }[] = [
  { role: { en: 'Founder & CEO', bn: 'প্রতিষ্ঠাতা ও প্রধান নির্বাহী' }, org: 'Alamin Institute', period: { en: '2020 – Present · Online Quran-Sunnah & IT education', bn: '২০২০ – বর্তমান · অনলাইন কুরআন-সুন্নাহ ও আইটি শিক্ষা' } },
  { role: { en: 'Director & Senior Teacher', bn: 'পরিচালক ও সিনিয়র শিক্ষক' }, org: 'Iqra Madrasah, Dhaka', period: { en: '2020 – 2023', bn: '২০২০ – ২০২৩' } },
  { role: { en: 'Admin & Head Teacher', bn: 'অ্যাডমিন ও হেড টিচার' }, org: 'Alquran Academy', period: { en: '2018 – 2020', bn: '২০১৮ – ২০২০' } },
  { role: { en: 'Assistant Teacher', bn: 'সহকারী শিক্ষক' }, org: 'Talimul Quran Institute, Dhaka', period: { en: '2016 – 2018', bn: '২০১৬ – ২০১৮' } },
];

export const TeachingSection = ({ lang, settings, heading }: { lang: Lang; settings: SiteSettings; heading: React.ReactNode }) => {
  const bn = lang === 'bn';
  const teaching = useSite().content.teaching;
  const ts = teaching.settings;
  const TEACHING_OPEN = ts.open;
  const TEACHERON_URL = ts.profileUrl;
  const cur = ts.currency;
  const courses = teaching.courses.filter(c => c.visible);
  const plans = teaching.plans.filter(p => p.visible);
  const planLabel = (p: { name: string; lessons: number; price: number }) => `${planName(p.name)} — ${tl(`${p.lessons} lessons/month`, `মাসে ${bnDigits(p.lessons)} ক্লাস`, `${p.lessons} دروس شهريًا`)} (${cur}${p.price})`;
  const t = (b: Bi) => pickL(b, lang);
  // Every plan / course starts the same way: a free trial class booked in the Contact section.
  const trial = useSite().appointments.types.find(x => x.trial && x.active);
  const waText = (topic: string) => `https://wa.me/${settings.whatsapp}?text=${encodeURIComponent(tl(`Assalamu alaikum. I'd like to ask about ${topic}.`, `আসসালামু আলাইকুম। আমি ${topic} বিষয়ে জানতে চাই।`, `السلام عليكم. أود الاستفسار عن ${topic}.`))}`;
  const start = (topic: string) => {
    if (TEACHING_OPEN && trial) startBooking(trial.id, topic);
    else window.open(waText(topic), '_blank', 'noopener');
  };
  const reqLabel = TEACHING_OPEN && trial ? (tl('Book a free trial', 'ফ্রি ট্রায়াল ক্লাস নিন')) : (tl('Join the waitlist', 'ওয়েটলিস্টে যোগ দিন'));
  const steps: { icon: React.ReactNode; title: Bi; text: Bi }[] = [
    { icon: <PlayCircle size={18} />, title: { en: 'Free trial class', bn: 'ফ্রি ট্রায়াল ক্লাস' }, text: { en: '30 minutes, 1-to-1. A level check and a short lesson.', bn: '৩০ মিনিট, ১-টু-১। লেভেল যাচাই ও ছোট একটি ক্লাস।' } },
    { icon: <Star size={18} />, title: { en: 'Choose a plan', bn: 'প্ল্যান বেছে নিন' }, text: { en: 'We pick the plan and course that fit the student.', bn: 'ছাত্রের জন্য উপযুক্ত প্ল্যান ও কোর্স ঠিক করা হয়।' } },
    { icon: <CreditCard size={18} />, title: { en: 'Pay & set the timetable', bn: 'পেমেন্ট ও রুটিন' }, text: { en: 'Monthly fee by bKash / Nagad / bank, fixed weekly times.', bn: 'বিকাশ / নগদ / ব্যাংকে মাসিক ফি, নির্দিষ্ট সাপ্তাহিক সময়।' } },
    { icon: <GraduationCap size={18} />, title: { en: 'Classes begin', bn: 'ক্লাস শুরু' }, text: { en: 'Live on Zoom / Meet with regular progress updates.', bn: 'জুম / মিটে লাইভ ক্লাস, নিয়মিত অগ্রগতির খবর।' } },
  ];
  const card = 'rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#12042b]/80 p-6 backdrop-blur';
  const cta = 'inline-flex items-center justify-center gap-2 rounded-lg px-5 py-2.5 text-xs font-bold uppercase tracking-widest transition-all hover:scale-105 active:scale-95';

  return (
    <section id="teaching" className="section-pad border-t border-fuchsia-200 dark:border-fuchsia-900/30">
      <div className="container-site">
        {heading}

        {!TEACHING_OPEN && (
          <div className="mb-8 flex items-start gap-3 rounded-2xl border border-amber-400/40 bg-amber-400/10 p-4 text-sm text-amber-700 dark:text-amber-300">
            <PauseCircle size={20} className="mt-0.5 shrink-0" />
            <span>{tl('New student enrolment is paused for now. Join the waitlist on WhatsApp and you will be told as soon as a place opens.', 'বর্তমানে নতুন ছাত্র ভর্তি সাময়িক বন্ধ। হোয়াটসঅ্যাপে ওয়েটলিস্টে যোগ দিলে আসন খালি হলে জানানো হবে।')}</span>
          </div>
        )}

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {stats.map((s, i) => (
            <motion.div key={i} initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ delay: i * 0.08 }} className={card}>
              <div className="flex items-center gap-2 text-fuchsia-500">{s.icon}</div>
              {s.value && <div className="mt-2 font-display text-4xl font-bold text-transparent bg-clip-text bg-gradient-to-r from-fuchsia-500 to-amber-400">{bn ? bnDigits(s.value) : s.value}</div>}
              <div className={`${s.value ? 'mt-1' : 'mt-3 text-lg'} font-bold text-slate-900 dark:text-white`}>{t(s.label)}</div>
              {s.hint && <div className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-300">{t(s.hint)}</div>}
            </motion.div>
          ))}
        </div>

        <h3 className="mt-14 mb-5 font-display text-xl font-bold text-slate-900 dark:text-white">{tl('What I teach', 'যা পড়াই')}</h3>
        <div className="grid gap-4 md:grid-cols-3">
          {subjects.map(s => (
            <div key={s.title.en} className={card}>
              <div className="flex items-center gap-3"><Icon3D icon={s.icon} from="#f0abfc" to="#9333ea" /><h4 className="font-bold text-slate-900 dark:text-white">{t(s.title)}</h4></div>
              <p className="mt-3 text-sm text-slate-600 dark:text-slate-300">{t(s.text)}</p>
              <div className="mt-3 flex flex-wrap gap-2">{s.tags.map(g => <span key={g.en} className="rounded-full border border-slate-200 dark:border-white/10 px-2.5 py-1 text-[12.5px] text-slate-500 dark:text-slate-300">{t(g)}</span>)}</div>
            </div>
          ))}
        </div>

        <div className="mt-14 rounded-3xl border border-fuchsia-300/40 bg-fuchsia-500/5 p-5 sm:p-7 dark:border-fuchsia-500/20">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h3 className="font-display text-xl font-bold text-slate-900 dark:text-white">{tl('How to join the 1-to-1 classes', 'কীভাবে ভর্তি হবেন')}</h3>
              <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">{tl('Every plan and course starts the same way — with one free trial class.', 'সব প্ল্যান ও কোর্সের শুরু একটাই — একটি ফ্রি ট্রায়াল ক্লাস।')}</p>
            </div>
            <button type="button" onClick={() => start(tl('a free trial', 'ফ্রি ট্রায়াল'))} className={`${cta} bg-gradient-to-r from-fuchsia-500 to-purple-600 text-white`}><CalendarCheck size={14} />{reqLabel}</button>
          </div>
          <ol className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {steps.map((st, i) => (
              <li key={i} className="relative rounded-2xl border border-slate-200 bg-white/80 p-4 dark:border-white/10 dark:bg-[#12042b]/70">
                <div className="flex items-center gap-2">
                  <span className="flex h-8 w-8 items-center justify-center rounded-full bg-gradient-to-br from-fuchsia-500 to-purple-600 text-sm font-bold text-white">{bn ? bnDigits(i + 1) : i + 1}</span>
                  <span className="text-fuchsia-500">{st.icon}</span>
                </div>
                <div className="mt-3 font-bold text-slate-900 dark:text-white">{t(st.title)}</div>
                <p className="mt-1 text-[13px] leading-relaxed text-slate-600 dark:text-slate-300">{t(st.text)}</p>
              </li>
            ))}
          </ol>
        </div>

        {courses.length > 0 && <>
        <h3 className="mt-14 mb-1 font-display text-xl font-bold text-slate-900 dark:text-white">{tl('Courses', 'কোর্স')}</h3>
        {t(ts.courseNote) && <p className="mb-5 text-xs text-slate-500">{t(ts.courseNote)}</p>}
        <div className="grid gap-4 md:grid-cols-2">
          {courses.map(c => (
            <div key={c.name} className={`${card} ${c.popular ? 'border-fuchsia-500/60 shadow-lg shadow-fuchsia-900/20' : ''}`}>
              {t(c.level) && <span className="rounded-full bg-gradient-to-r from-fuchsia-500 to-amber-400 px-2.5 py-0.5 text-[13px] font-bold text-slate-900">{t(c.level)}</span>}
              <h4 className="mt-2 font-display text-xl font-bold text-slate-900 dark:text-white">{c.name}</h4>
              <ul className="mt-3 list-disc space-y-1 pl-5 text-sm text-slate-600 dark:text-slate-300">{(lang === 'ar' ? (c.points.ar?.length ? c.points.ar : c.points.en.map(x => tl(x, x))) : bn ? c.points.bn : c.points.en).map((x, i) => <li key={i}>{x}</li>)}</ul>
              <button type="button" onClick={() => start(c.name)} className={`${cta} mt-4 ${c.popular ? 'bg-gradient-to-r from-fuchsia-500 to-purple-600 text-white' : 'border border-slate-300 dark:border-white/15 text-slate-800 dark:text-white'}`}>{reqLabel}</button>
            </div>
          ))}
        </div>

        </>}

        {plans.length > 0 && <>
        <h3 className="mt-14 mb-1 font-display text-xl font-bold text-slate-900 dark:text-white">{tl('1-to-1 live plans', '১-টু-১ লাইভ প্ল্যান')}</h3>
        {t(ts.planSubNote) && <p className="mb-5 text-xs text-slate-500">{t(ts.planSubNote)}</p>}
        <div className="grid gap-4 md:grid-cols-3">
          {plans.map(p => (
            <div key={p.name} className={`${card} ${p.popular ? 'border-fuchsia-500/60 shadow-lg shadow-fuchsia-900/20' : ''}`}>
              {p.popular && <span className="rounded-full bg-gradient-to-r from-fuchsia-500 to-amber-400 px-2.5 py-0.5 text-[13px] font-bold text-slate-900">{tl('Popular', 'জনপ্রিয়')}</span>}
              <h4 className="mt-1 font-display text-xl font-bold text-slate-900 dark:text-white">{planName(p.name)}</h4>
              <p className="text-sm text-slate-600 dark:text-slate-300">{tl(`${p.days} day${p.days > 1 ? 's' : ''}/week · ${p.lessons} lessons/month`, `সপ্তাহে ${bnDigits(p.days)} দিন · মাসে ${bnDigits(p.lessons)} ক্লাস`, `${p.days} ${p.days > 1 ? 'أيام' : 'يوم'} أسبوعيًا · ${p.lessons} دروس شهريًا`)}</p>
              <div className="my-3 font-display text-3xl font-bold text-slate-900 dark:text-white">{cur}{bn ? bnDigits(p.price) : p.price}<span className="ml-1 text-sm font-normal text-slate-500">{tl('/month', '/মাস')}</span></div>
              <button type="button" onClick={() => start(planLabel(p))} className={`${cta} ${p.popular ? 'bg-gradient-to-r from-fuchsia-500 to-purple-600 text-white' : 'border border-slate-300 dark:border-white/15 text-slate-800 dark:text-white'}`}>{reqLabel}</button>
            </div>
          ))}
        </div>
        {t(ts.planNote) && <p className="mt-3 text-xs text-slate-500">{t(ts.planNote)}</p>}

        </>}

        <div className="mt-12 grid gap-6 lg:grid-cols-2">
          <div className={card}>
            <h4 className="mb-2 flex items-center gap-2 font-bold text-slate-900 dark:text-white"><MessageCircle size={18} className="text-fuchsia-500" />{tl('Questions before you start?', 'ভর্তির আগে প্রশ্ন আছে?')}</h4>
            <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">{tl('Fees, timings or which course suits — ask anything directly. I usually reply the same day.', 'ফি, সময় বা কোন কোর্স উপযুক্ত — যেকোনো প্রশ্ন সরাসরি জিজ্ঞেস করুন। সাধারণত একই দিনে উত্তর দিই।')}</p>
            <div className="mt-5 flex flex-wrap gap-3">
              <a href={waText(tl('online Quran classes', 'অনলাইন কুরআন ক্লাস'))} target="_blank" rel="noopener noreferrer" className={`${cta} bg-gradient-to-r from-green-500 to-emerald-600 text-white`}><MessageCircle size={14} />WhatsApp</a>
              <a href={`mailto:${settings.email}?subject=${encodeURIComponent('Online Quran classes')}`} className={`${cta} border border-slate-300 dark:border-white/15 text-slate-800 dark:text-white`}><Mail size={14} />{tl('Email', 'ইমেইল')}</a>
            </div>
            {TEACHERON_URL && (
              <p className="mt-6 border-t border-slate-200 pt-4 text-[13px] text-slate-500 dark:border-white/10 dark:text-slate-400">
                {tl('Prefer an international platform?', 'আন্তর্জাতিক প্ল্যাটফর্মে পড়তে চান?')}{' '}
                <a href={TEACHERON_URL} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-bold text-fuchsia-600 hover:underline dark:text-fuchsia-300">{tl('Enrol through TeacherOn', 'TeacherOn-এ ভর্তি হন')}<ExternalLink size={12} /></a>
              </p>
            )}
          </div>

          <div className={card}>
            <h4 className="mb-5 flex items-center gap-2 font-bold text-slate-900 dark:text-white"><GraduationCap size={18} className="text-fuchsia-500" />{tl('Teaching experience', 'শিক্ষকতার অভিজ্ঞতা')}</h4>
            <div className="relative space-y-5 border-l-2 border-slate-200 dark:border-white/10 pl-5">
              {timeline.map(x => (
                <div key={x.org} className="relative">
                  <span className="absolute -left-[27px] top-1.5 h-3 w-3 rounded-full bg-fuchsia-500 ring-4 ring-fuchsia-500/20" />
                  <div className="text-sm font-bold text-slate-900 dark:text-white">{t(x.role)} — {x.org}</div>
                  <div className="text-xs text-slate-500 dark:text-slate-300">{t(x.period)}</div>
                </div>
              ))}
            </div>
            <a href={TEACHERON_URL} target="_blank" rel="noopener noreferrer" className="mt-6 inline-flex items-center gap-1.5 text-xs font-bold text-fuchsia-500 hover:underline"><ExternalLink size={13} />{tl('View my TeacherOn profile', 'TeacherOn প্রোফাইল দেখুন')}</a>
          </div>
        </div>
      </div>
    </section>
  );
};

/** Compact hero badge. */
export const TeachingBadge = ({ lang }: { lang: Lang }) => (
  <a href="#teaching" className="inline-flex flex-wrap items-center justify-center gap-x-2 rounded-full border border-amber-400/40 bg-amber-400/10 px-4 py-1.5 text-xs font-bold text-amber-700 dark:text-amber-300 transition-colors hover:bg-amber-400/20">
    🕌 {tl('Hafez of the Quran · Master’s in Islamic Studies · Online teaching since 2019 · 1100+ lessons', 'হাফেজে কুরআন · ইসলামিক স্টাডিজে মাস্টার্স · ২০১৯ থেকে অনলাইনে শিক্ষকতা · ১১০০+ ক্লাস')}
  </a>
);
