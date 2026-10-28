import React, { useState } from 'react';
import { motion } from 'motion/react';
import {
  ArrowRight, ArrowUpRight, Bot, Cloud, Cpu, FileText, Globe, MessageCircle, MousePointer2, Network, RefreshCw,
  Rocket, School, Sparkles, type LucideIcon
} from 'lucide-react';
import type { Lang } from '../data/siteData';

type Bi = { en: string; bn: string };

/* ---------- 5 platform cards (Hostinger-style) ---------- */
const cards: { icon: LucideIcon; title: Bi; desc: Bi; href: string }[] = [
  { icon: Sparkles, href: '#projects', title: { en: 'AI Studio apps', bn: 'এআই স্টুডিও অ্যাপ' },
    desc: { en: 'Turn an idea into a working app with Google AI Studio, then refine it with custom React code.', bn: 'গুগল এআই স্টুডিওতে আইডিয়াকে কার্যকর অ্যাপে রূপ দিই, তারপর কাস্টম React কোডে পরিমার্জন করি।' } },
  { icon: Rocket, href: '#projects', title: { en: 'Web app deployment', bn: 'ওয়েব অ্যাপ ডিপ্লয়মেন্ট' },
    desc: { en: 'Deploy React and Next.js apps on Vercel with GitHub auto-deploys and custom domains.', bn: 'Vercel-এ GitHub অটো-ডিপ্লয় ও কাস্টম ডোমেইনসহ React ও Next.js অ্যাপ লাইভ করি।' } },
  { icon: Cloud, href: '#contact', title: { en: 'Domains & hosting setup', bn: 'ডোমেইন ও হোস্টিং সেটআপ' },
    desc: { en: 'DNS records, SSL and subdomains configured so your site goes live properly.', bn: 'ডিএনএস রেকর্ড, এসএসএল ও সাবডোমেইন ঠিকমতো সাজিয়ে সাইট নিরাপদে লাইভ করি।' } },
  { icon: School, href: '#services', title: { en: 'Office & LMS systems', bn: 'অফিস ও এলএমএস সিস্টেম' },
    desc: { en: 'eSkooly, Google Workspace and Office 365 set up for schools and organisations.', bn: 'স্কুল ও প্রতিষ্ঠানের জন্য eSkooly, গুগল ওয়ার্কস্পেস ও অফিস ৩৬৫ সেটআপ।' } },
  { icon: Bot, href: '#automations', title: { en: 'AI automation', bn: 'এআই অটোমেশন' },
    desc: { en: 'Custom GPTs, AI agents and n8n workflows that take over repetitive work.', bn: 'কাস্টম জিপিটি, এআই এজেন্ট ও n8n ওয়ার্কফ্লো, যা পুনরাবৃত্তিমূলক কাজ নিজে করে।' } },
];

export const PlatformCards = ({ lang, heading }: { lang: Lang; heading: React.ReactNode }) => (
  <section id="platforms" className="px-6 py-24 border-t border-fuchsia-200 dark:border-fuchsia-900/30">
    <div className="mx-auto max-w-[1520px]">
      {heading}
      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
        {cards.map((c, i) => {
          const Icon = c.icon;
          return (
            <motion.a key={c.title.en} href={c.href} initial={{ opacity: 0, y: 28 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ delay: i * 0.07, duration: 0.5 }}
              className="group relative flex min-h-[300px] flex-col overflow-hidden rounded-3xl border border-white/10 p-7 text-white shadow-xl shadow-fuchsia-950/30 transition-all hover:-translate-y-1.5 hover:border-fuchsia-400/50 hover:shadow-2xl hover:shadow-fuchsia-700/30 xl:min-h-[380px]"
              style={{ background: 'linear-gradient(160deg, #150833 0%, #2a1458 55%, #4a2f8f 130%)' }}>
              <div className="pointer-events-none absolute -bottom-24 left-1/2 h-56 w-56 -translate-x-1/2 rounded-full bg-fuchsia-500/25 blur-3xl transition-opacity duration-500 group-hover:opacity-100 opacity-60" />
              <div className="relative flex items-start justify-between">
                <Icon size={30} strokeWidth={1.5} className="text-violet-300 transition-transform duration-300 group-hover:scale-110" />
                <ArrowUpRight size={20} className="text-white/80 transition-transform duration-300 group-hover:-translate-y-1 group-hover:translate-x-1" />
              </div>
              <h4 className="relative mt-7 font-display text-[22px] font-semibold leading-tight">{c.title[lang]}</h4>
              <p className="relative mt-3 text-[15px] leading-relaxed text-slate-300">{c.desc[lang]}</p>
            </motion.a>
          );
        })}
      </div>
    </div>
  </section>
);

/* ---------- Automations block (animated workflow + list) ---------- */
const items: { title: Bi; desc: Bi }[] = [
  { title: { en: 'Custom GPT builder', bn: 'কাস্টম জিপিটি বিল্ডার' },
    desc: { en: 'Purpose-built GPTs trained on your content, tone and rules, for support, writing or internal help.', bn: 'আপনার কনটেন্ট, সুর ও নিয়মে তৈরি জিপিটি — সাপোর্ট, লেখালেখি বা অভ্যন্তরীণ সহায়তার জন্য।' } },
  { title: { en: 'AI agent integration', bn: 'এআই এজেন্ট ইন্টিগ্রেশন' },
    desc: { en: 'Connect AI agents to your tools so they can read, decide and act, with a human approval step where it matters.', bn: 'এআই এজেন্টকে আপনার টুলের সাথে যুক্ত করি, যাতে সে পড়ে, সিদ্ধান্ত নেয় ও কাজ করে — জরুরি ধাপে মানুষের অনুমোদনসহ।' } },
  { title: { en: 'n8n workflow automation', bn: 'n8n ওয়ার্কফ্লো অটোমেশন' },
    desc: { en: 'Self-hosted n8n flows that move data between apps, schedule jobs and trigger posts, emails and alerts.', bn: 'সেলফ-হোস্টেড n8n ফ্লো, যা অ্যাপগুলোর মধ্যে ডেটা সরায়, কাজ শিডিউল করে এবং পোস্ট, ইমেইল ও অ্যালার্ট চালু করে।' } },
];

const Node = ({ x, y, children, className = '' }: { x: number; y: number; children: React.ReactNode; className?: string }) => (
  <div className={`absolute flex -translate-x-1/2 -translate-y-1/2 scale-[0.68] items-center justify-center sm:scale-100 ${className}`} style={{ left: `${x}%`, top: `${y / 0.7}%` }}>{children}</div>
);

const WorkflowDiagram = () => (
  <div className="relative aspect-[10/7] w-full overflow-hidden rounded-3xl border border-violet-400/20" style={{ background: 'linear-gradient(150deg, #231150 0%, #140a33 60%, #0c0620 100%)' }}>
    <div className="absolute inset-0 opacity-60" style={{ backgroundImage: 'linear-gradient(rgba(167,139,250,.14) 1px, transparent 1px), linear-gradient(90deg, rgba(167,139,250,.14) 1px, transparent 1px)', backgroundSize: '40px 40px', WebkitMaskImage: 'radial-gradient(ellipse at 40% 40%, #000 30%, transparent 80%)', maskImage: 'radial-gradient(ellipse at 40% 40%, #000 30%, transparent 80%)' }} />
    <svg viewBox="0 0 100 70" preserveAspectRatio="none" className="absolute inset-0 h-full w-full" aria-hidden>
      <g fill="none" stroke="rgba(196,181,253,.55)" strokeWidth="0.5" vectorEffect="non-scaling-stroke">
        <path id="p1" d="M24 18 H31" /><path id="p2" d="M43 18 H62 V30" /><path id="p3" d="M52 40 V50 H38 V54" /><path id="p4" d="M52 50 H66 V54" />
        <rect x="9" y="4" width="84" height="40" rx="3" strokeOpacity=".35" />
      </g>
      {['M24 18 H31', 'M43 18 H62 V30', 'M52 40 V50 H38 V54', 'M52 50 H66 V54'].map((d, i) => (
        <circle key={i} r="1" fill="#e879f9"><animateMotion dur={`${2.6 + i * 0.4}s`} begin={`${i * 0.5}s`} repeatCount="indefinite" path={d} /></circle>
      ))}
    </svg>
    <Node x={15} y={18}><span className="flex h-12 w-12 items-center justify-center rounded-2xl border border-white/15 bg-white/10 text-slate-100 shadow-lg backdrop-blur"><Globe size={22} /></span></Node>
    <Node x={37} y={18}><span className="flex h-12 w-12 items-center justify-center rounded-2xl border border-white/15 bg-white/10 text-slate-100 shadow-lg backdrop-blur"><Network size={22} /></span></Node>
    <Node x={55} y={36}>
      <span className="flex items-center gap-2 rounded-2xl border border-white/15 bg-[#1a1536]/90 px-4 py-3 text-sm font-bold tracking-wide text-slate-200 shadow-xl backdrop-blur"><Cpu size={18} className="text-fuchsia-300" />AI Agent</span>
    </Node>
    <Node x={38} y={58}><span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100 text-rose-500 shadow-xl"><MessageCircle size={26} /></span></Node>
    <Node x={66} y={58}><span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100 text-violet-600 shadow-xl"><FileText size={26} /></span></Node>
    <Node x={9} y={6.5} className="!z-10">
      <span className="relative flex h-14 w-14 items-center justify-center rounded-2xl border border-violet-300/40 bg-violet-600 text-white shadow-xl shadow-violet-900/60">
        <RefreshCw size={26} className="motion-safe:animate-[spin_8s_linear_infinite]" />
        <MousePointer2 size={26} className="absolute -bottom-4 -right-3 fill-white text-slate-900 drop-shadow" />
      </span>
    </Node>
  </div>
);

export const AutomationsSection = ({ lang, heading }: { lang: Lang; heading?: React.ReactNode }) => {
  const bn = lang === 'bn';
  const [open, setOpen] = useState<number | null>(0);
  return (
    <section id="automations" className="px-6 py-24 border-t border-fuchsia-200 dark:border-fuchsia-900/30">
      <div className="mx-auto grid max-w-[1520px] items-center gap-12 lg:grid-cols-2">
        <motion.div initial={{ opacity: 0, x: -30 }} whileInView={{ opacity: 1, x: 0 }} viewport={{ once: true }} transition={{ duration: 0.6 }}><WorkflowDiagram /></motion.div>
        <motion.div initial={{ opacity: 0, x: 30 }} whileInView={{ opacity: 1, x: 0 }} viewport={{ once: true }} transition={{ duration: 0.6 }} className="lg:pl-8">
          {heading}
          <h3 className="font-display text-4xl font-semibold tracking-tight text-slate-900 dark:text-white md:text-5xl">{bn ? 'অটোমেশন' : 'Automations'}</h3>
          <p className="mt-4 max-w-xl text-base leading-relaxed text-slate-600 dark:text-slate-300">
            {bn ? 'আপনার টুলগুলো যুক্ত করুন, পুনরাবৃত্তিমূলক কাজ এআই-কে দিন — আপনি না থাকলেও সবকিছু চলতে থাকবে।' : "Connect your tools, hand repetitive tasks to AI, and keep things running, even when you're not."}
          </p>
          <ul className="mt-8 divide-y divide-slate-200 dark:divide-white/15 border-y border-slate-200 dark:border-white/15">
            {items.map((it, i) => {
              const isOpen = open === i;
              return (
                <li key={it.title.en}>
                  <button type="button" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : i)} className="group flex w-full items-center justify-between gap-4 py-5 text-left">
                    <span className="text-lg font-medium text-slate-900 dark:text-white">{it.title[lang]}</span>
                    <ArrowRight size={20} className={`shrink-0 text-slate-700 dark:text-white transition-transform duration-300 ${isOpen ? 'rotate-90 text-fuchsia-500' : 'group-hover:translate-x-1'}`} />
                  </button>
                  {isOpen && <p className="pb-5 pr-8 text-[15px] leading-relaxed text-slate-600 dark:text-slate-400">{it.desc[lang]}</p>}
                </li>
              );
            })}
          </ul>
          <a href="#contact" className="mt-8 inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-purple-600 to-fuchsia-600 px-6 py-3.5 text-xs font-bold uppercase tracking-widest text-white shadow-lg shadow-fuchsia-900/30 hover:opacity-90">
            {bn ? 'অটোমেশন নিয়ে কথা বলুন' : 'Discuss an automation'}<ArrowRight size={15} />
          </a>
        </motion.div>
      </div>
    </section>
  );
};
