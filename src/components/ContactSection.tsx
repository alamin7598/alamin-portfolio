import React, { useState } from 'react';
import { motion } from 'motion/react';
import { Check, Copy, ExternalLink, Mail, MapPin, MessageCircle, Phone, Send } from 'lucide-react';
import type { Lang, SiteSettings } from '../data/siteData';

const CopyBtn = ({ value, lang }: { value: string; lang: Lang }) => {
  const [ok, setOk] = useState(false);
  const copy = async () => {
    try { await navigator.clipboard.writeText(value); setOk(true); setTimeout(() => setOk(false), 1600); } catch { /* clipboard blocked */ }
  };
  return (
    <button type="button" onClick={copy} aria-label={lang === 'bn' ? 'কপি করুন' : 'Copy'} title={lang === 'bn' ? 'কপি করুন' : 'Copy'}
      className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 dark:border-white/10 text-slate-500 transition-colors hover:border-fuchsia-400 hover:text-fuchsia-500">
      {ok ? <Check size={14} className="text-green-500" /> : <Copy size={14} />}
    </button>
  );
};

export const ContactSection = ({ lang, settings, social, heading, booking }: { lang: Lang; settings: SiteSettings; social: React.ReactNode; heading: React.ReactNode; booking?: React.ReactNode }) => {
  const bn = lang === 'bn';
  const phoneHref = `tel:${settings.phone.replace(/[^\d+]/g, '')}`;
  const mapHref = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(settings.address)}`;

  const cards = [
    { key: 'wa', icon: <MessageCircle size={20} />, color: 'from-green-500 to-emerald-600', label: bn ? 'হোয়াটসঅ্যাপ' : 'WhatsApp', value: settings.phone, href: `https://wa.me/${settings.whatsapp}`, copy: settings.phone, action: bn ? 'চ্যাট করুন' : 'Chat now' },
    { key: 'tel', icon: <Phone size={20} />, color: 'from-sky-500 to-indigo-600', label: bn ? 'সরাসরি কল' : 'Direct call', value: settings.phone, href: phoneHref, copy: settings.phone, action: bn ? 'কল করুন' : 'Call' },
    { key: 'mail', icon: <Mail size={20} />, color: 'from-fuchsia-500 to-purple-600', label: bn ? 'ইমেইল' : 'Email', value: settings.email, href: `mailto:${settings.email}`, copy: settings.email, action: bn ? 'ইমেইল করুন' : 'Send email' },
    { key: 'map', icon: <MapPin size={20} />, color: 'from-amber-400 to-orange-600', label: bn ? 'ঠিকানা' : 'Location', value: settings.address, href: mapHref, copy: settings.address, action: bn ? 'ম্যাপে দেখুন' : 'Open in Maps' },
  ];

  return (
    <motion.section initial={{ opacity: 0, y: 50 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, margin: '-50px' }} transition={{ duration: 0.6 }} id="contact" className="px-6 py-24 border-t border-fuchsia-200 dark:border-fuchsia-900/30">
      <div className="mx-auto max-w-[1520px]">
        {heading}
        {booking}
        <div className="mt-14 grid gap-8">
          {/* left */}
          <div>
            <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-green-500/30 bg-green-500/10 px-3 py-1.5 text-xs font-bold text-green-600 dark:text-green-400">
              <span className="relative flex h-2 w-2"><span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-green-400 opacity-75" /><span className="relative inline-flex h-2 w-2 rounded-full bg-green-500" /></span>
              {bn ? 'নতুন প্রজেক্টের জন্য উন্মুক্ত' : 'Open to new projects'}
            </div>
            <p className="mb-6 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
              {bn ? 'ইসলামিক নির্দেশনা, আইটি পরামর্শ, ওয়েবসাইট ডেভেলপমেন্ট বা প্রশাসনিক সহায়তা — যেকোনো প্রয়োজনে নির্দ্বিধায় যোগাযোগ করুন।' : "Whether you're looking for Islamic instruction, IT consultation, web development or administrative support, feel free to reach out."}
            </p>
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              {cards.map(c => (
                <div key={c.key} className="flex items-center gap-4 rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#12042b]/80 p-4 backdrop-blur transition-colors hover:border-fuchsia-400/60">
                  <span className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br ${c.color} text-white shadow-lg`}>{c.icon}</span>
                  <a href={c.href} target={c.href.startsWith('http') ? '_blank' : undefined} rel="noreferrer" className="min-w-0 flex-1">
                    <span className="block text-[10px] font-bold uppercase tracking-widest text-slate-500">{c.label}</span>
                    <span className="block break-words text-sm font-bold text-slate-900 dark:text-white">{c.value}</span>
                    <span className="mt-0.5 inline-flex items-center gap-1 text-[11px] font-semibold text-fuchsia-600 dark:text-fuchsia-300">{c.action}<ExternalLink size={11} /></span>
                  </a>
                  <CopyBtn value={c.copy} lang={lang} />
                </div>
              ))}
            </div>
            <div className="mt-6 flex items-center gap-4">
              <span className="text-[10px] font-bold uppercase tracking-widest text-slate-500">{bn ? 'সোশ্যাল ও ওয়েব' : 'Social & Web'}</span>
              {social}
            </div>
          </div>

        </div>
      </div>
    </motion.section>
  );
};
