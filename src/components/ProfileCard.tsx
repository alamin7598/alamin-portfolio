import React from 'react';
import { addressIn } from '../../shared/seo';
import { tl } from '../i18n';
import { motion } from 'motion/react';
import { BadgeCheck, Calendar, Download, Globe, Heart, Mail, MapPin, MessageCircle, Phone, Sparkles } from 'lucide-react';
import type { Lang, SiteSettings } from '../data/siteData';

type Props = {
  lang: Lang;
  settings: SiteSettings;
  photo: string;
  name: string;
  social: React.ReactNode;
  onResume: (e: React.MouseEvent) => void;
};

/** Horizontal profile card: ring photo on the left, name + verified badge + role + socials on the right. */
export const ProfileCard = ({ lang, settings, photo, name, social, onResume }: Props) => {
  const bn = lang === 'bn';
  const chips = lang === 'ar' ? ['حافظ القرآن الكريم', 'معلّم القرآن', 'مدير عمليات تقنية المعلومات', 'مهندس ويب بالذكاء الاصطناعي'] : bn ? ['হাফেজে কুরআন', 'কুরআন শিক্ষক', 'আইটি অপারেশনস ম্যানেজার', 'এআই ওয়েব ইঞ্জিনিয়ার'] : ['Hafez of the Quran', 'Quran Instructor', 'IT Operations Manager', 'AI Web Engineer'];
  const phoneHref = `tel:${settings.phone.replace(/[^\d+]/g, '')}`;
  const info = [
    { icon: <Mail size={15} />, label: tl('Email', 'ইমেইল'), value: settings.email, href: `mailto:${settings.email}` },
    { icon: <Phone size={15} />, label: tl('Phone / WhatsApp', 'ফোন / হোয়াটসঅ্যাপ'), value: settings.phone, href: phoneHref },
    { icon: <MapPin size={15} />, label: tl('Location', 'ঠিকানা'), value: addressIn(settings, lang) },
    { icon: <Calendar size={15} />, label: tl('Date of birth', 'জন্ম তারিখ'), value: tl('07/05/1998 (Chandpur)', '০৭/০৫/১৯৯৮ (চাঁদপুর)') },
    { icon: <Heart size={15} />, label: tl('Marital status', 'বৈবাহিক অবস্থা'), value: tl('Married', 'বিবাহিত') },
    { icon: <Globe size={15} />, label: tl('Website', 'ওয়েবসাইট'), value: settings.website.replace(/^https?:\/\//, ''), href: settings.website },
  ];

  return (
    <motion.div
      initial={{ opacity: 0, y: 30 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ duration: 0.6 }}
      className="relative overflow-hidden rounded-3xl border border-slate-200 dark:border-fuchsia-500/20 bg-white dark:bg-[#12042b]/80 p-6 shadow-xl shadow-fuchsia-900/10 backdrop-blur sm:p-8 lg:p-10"
    >
      <div className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-fuchsia-600/20 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-24 -left-16 h-64 w-64 rounded-full bg-amber-400/10 blur-3xl" />

      <div className="relative flex flex-col items-center gap-8 md:flex-row md:items-center md:gap-12">
        {/* photo */}
        <div className="relative h-44 w-44 shrink-0 sm:h-56 sm:w-56">
          <div className="absolute -inset-3 rounded-full bg-fuchsia-500/25 blur-2xl" />
          <div className="absolute -inset-[6px] rounded-full motion-safe:animate-[spin_10s_linear_infinite]" style={{ background: 'conic-gradient(from 0deg, #d946ef, #6366f1, #22d3ee, #fbbf24, #d946ef)' }} />
          <div className="absolute inset-0 overflow-hidden rounded-full bg-white ring-4 ring-white dark:ring-[#12042b]">
            <img src={photo} alt={name} loading="lazy" className="h-full w-full object-cover" style={{ objectPosition: '50% 18%' }} />
          </div>
          <span className="absolute bottom-3 right-3 flex h-6 w-6 items-center justify-center rounded-full bg-[#12042b] ring-2 ring-[#12042b]" title={tl('Available', 'উন্মুক্ত')}>
            <span className="relative flex h-3.5 w-3.5">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-green-400 opacity-75" />
              <span className="relative inline-flex h-3.5 w-3.5 rounded-full bg-green-500" />
            </span>
          </span>
        </div>

        {/* identity */}
        <div className="min-w-0 flex-1 text-center md:text-left">
          <div className="inline-flex items-center gap-1.5 rounded-full border border-green-500/30 bg-green-500/10 px-3 py-1 text-[13px] font-bold uppercase tracking-widest text-green-600 dark:text-green-400">
            <Sparkles size={12} />{tl('Open to opportunities', 'নতুন সুযোগের জন্য উন্মুক্ত')}
          </div>
          <h3 className="mt-3 flex flex-wrap items-center justify-center gap-3 font-display text-4xl font-bold leading-tight tracking-tight text-slate-900 dark:text-white md:justify-start md:text-5xl">
            <span>{name}</span>
            <BadgeCheck size={32} className="shrink-0 text-sky-500" aria-label="verified" />
          </h3>
          <p className="mt-2 text-base font-semibold text-transparent bg-clip-text bg-gradient-to-r from-fuchsia-400 via-purple-400 to-amber-300 md:text-lg">
            {tl('Hafez, Educator & AI Technologist', 'হাফেজ, শিক্ষক ও এআই টেকনোলজিস্ট')}
          </p>
          <p className="mt-1 text-xs font-semibold uppercase tracking-widest text-slate-500 dark:text-slate-400 md:text-sm">
            {tl('Web · AI Automation · IT Operations', 'ওয়েব · এআই অটোমেশন · আইটি অপারেশনস')}
          </p>
          <div className="mt-4 flex flex-wrap justify-center gap-2 md:justify-start">
            {chips.map(c => <span key={c} className="rounded-full border border-slate-200 dark:border-white/15 bg-slate-100 dark:bg-white/5 px-3 py-1 text-xs font-semibold text-slate-700 dark:text-slate-200">{c}</span>)}
          </div>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3 md:justify-start">
            <a href={`https://wa.me/${settings.whatsapp}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-purple-600 to-fuchsia-600 px-5 py-3 text-xs font-bold uppercase tracking-widest text-white shadow-lg shadow-fuchsia-900/30 transition-opacity hover:opacity-90">
              <MessageCircle size={15} />{tl('Hire me', 'যোগাযোগ করুন')}
            </a>
            {/* A button, not a link: the PDF is optional (without it the page prints as the résumé), so crawlers never see a dead link. */}
            <button type="button" onClick={onResume} className="inline-flex items-center gap-2 rounded-xl border border-slate-300 dark:border-white/20 px-5 py-3 text-xs font-bold uppercase tracking-widest text-slate-700 dark:text-slate-200 transition-colors hover:border-fuchsia-500 hover:text-fuchsia-500">
              <Download size={15} />{tl('Resume', 'রিজিউমি')}
            </button>
            <div className="ml-1">{social}</div>
          </div>
        </div>
      </div>

      {/* facts */}
      <div className="relative mt-8 grid gap-3 border-t border-slate-200 dark:border-white/10 pt-8 sm:grid-cols-2 lg:grid-cols-3">
        {info.map(i => {
          const body = (
            <div className="flex items-start gap-3 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/[0.04] p-3.5 transition-colors hover:border-fuchsia-400/60">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-fuchsia-500/10 text-fuchsia-500">{i.icon}</span>
              <span className="min-w-0">
                <span className="block text-[13px] font-bold uppercase tracking-widest text-slate-500">{i.label}</span>
                <span className="block break-words text-sm font-semibold text-slate-800 dark:text-slate-100" style={/^[+\d]/.test(i.value) ? { direction: 'ltr', textAlign: lang === 'ar' ? 'right' : 'left' } : undefined}>{i.value}</span>
              </span>
            </div>
          );
          return i.href ? <a key={i.label} href={i.href} target={i.href.startsWith('http') ? '_blank' : undefined} rel="noreferrer">{body}</a> : <div key={i.label}>{body}</div>;
        })}
      </div>
    </motion.div>
  );
};
