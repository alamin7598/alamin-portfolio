import React, { useState } from 'react';
import { motion } from 'motion/react';
import { Check, Copy, ExternalLink, Mail, MapPin, MessageCircle, Phone, Send } from 'lucide-react';
import type { Lang, SiteSettings } from '../data/siteData';
import { services } from './Services';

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

export const ContactSection = ({ lang, settings, social, heading }: { lang: Lang; settings: SiteSettings; social: React.ReactNode; heading: React.ReactNode }) => {
  const bn = lang === 'bn';
  const [f, setF] = useState({ name: '', email: '', service: '', message: '' });
  const [err, setErr] = useState<Record<string, string>>({});
  const [sent, setSent] = useState(false);
  const phoneHref = `tel:${settings.phone.replace(/[^\d+]/g, '')}`;
  const mapHref = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(settings.address)}`;

  const cards = [
    { key: 'wa', icon: <MessageCircle size={20} />, color: 'from-green-500 to-emerald-600', label: bn ? 'হোয়াটসঅ্যাপ' : 'WhatsApp', value: settings.phone, href: `https://wa.me/${settings.whatsapp}`, copy: settings.phone, action: bn ? 'চ্যাট করুন' : 'Chat now' },
    { key: 'tel', icon: <Phone size={20} />, color: 'from-sky-500 to-indigo-600', label: bn ? 'সরাসরি কল' : 'Direct call', value: settings.phone, href: phoneHref, copy: settings.phone, action: bn ? 'কল করুন' : 'Call' },
    { key: 'mail', icon: <Mail size={20} />, color: 'from-fuchsia-500 to-purple-600', label: bn ? 'ইমেইল' : 'Email', value: settings.email, href: `mailto:${settings.email}`, copy: settings.email, action: bn ? 'ইমেইল করুন' : 'Send email' },
    { key: 'map', icon: <MapPin size={20} />, color: 'from-amber-400 to-orange-600', label: bn ? 'ঠিকানা' : 'Location', value: settings.address, href: mapHref, copy: settings.address, action: bn ? 'ম্যাপে দেখুন' : 'Open in Maps' },
  ];

  const validate = () => {
    const e: Record<string, string> = {};
    if (!f.name.trim()) e.name = bn ? 'নাম আবশ্যক' : 'Name is required';
    if (!f.email.trim()) e.email = bn ? 'ইমেইল আবশ্যক' : 'Email is required';
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.email)) e.email = bn ? 'ইমেইল সঠিক নয়' : 'Invalid email format';
    if (!f.message.trim()) e.message = bn ? 'বার্তা আবশ্যক' : 'Message is required';
    setErr(e);
    return Object.keys(e).length === 0;
  };
  const body = () => `${f.message}\n\n— ${f.name}\n${f.email}${f.service ? `\n${bn ? 'সার্ভিস' : 'Service'}: ${f.service}` : ''}`;
  const sendMail = (e: React.FormEvent) => {
    e.preventDefault();
    if (!validate()) return;
    window.location.href = `mailto:${settings.email}?subject=${encodeURIComponent(`Portfolio enquiry from ${f.name}`)}&body=${encodeURIComponent(body())}`;
    setSent(true);
  };
  const sendWa = () => {
    if (!validate()) return;
    window.open(`https://wa.me/${settings.whatsapp}?text=${encodeURIComponent(body())}`, '_blank');
    setSent(true);
  };
  const inp = (bad: boolean) => `w-full rounded-lg border ${bad ? 'border-red-500' : 'border-slate-200 dark:border-white/10'} bg-slate-100 dark:bg-[#0d0436] px-4 py-3 text-sm text-slate-900 dark:text-white focus:border-fuchsia-500 focus:outline-none transition-colors`;
  const lbl = 'mb-1.5 block text-[10px] font-bold uppercase tracking-widest text-slate-500';

  return (
    <motion.section initial={{ opacity: 0, y: 50 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, margin: '-50px' }} transition={{ duration: 0.6 }} id="contact" className="px-6 py-24 border-t border-fuchsia-200 dark:border-fuchsia-900/30">
      <div className="mx-auto max-w-[1360px]">
        {heading}
        <div className="grid gap-8 lg:grid-cols-5">
          {/* left */}
          <div className="lg:col-span-2">
            <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-green-500/30 bg-green-500/10 px-3 py-1.5 text-xs font-bold text-green-600 dark:text-green-400">
              <span className="relative flex h-2 w-2"><span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-green-400 opacity-75" /><span className="relative inline-flex h-2 w-2 rounded-full bg-green-500" /></span>
              {bn ? 'নতুন প্রজেক্টের জন্য উন্মুক্ত' : 'Open to new projects'}
            </div>
            <p className="mb-6 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
              {bn ? 'ইসলামিক নির্দেশনা, আইটি পরামর্শ, ওয়েবসাইট ডেভেলপমেন্ট বা প্রশাসনিক সহায়তা — যেকোনো প্রয়োজনে নির্দ্বিধায় যোগাযোগ করুন।' : "Whether you're looking for Islamic instruction, IT consultation, web development or administrative support, feel free to reach out."}
            </p>
            <div className="space-y-3">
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

          {/* form */}
          <div className="lg:col-span-3 rounded-3xl border border-fuchsia-300/40 dark:border-fuchsia-500/20 bg-white dark:bg-[#12042b]/80 p-6 shadow-xl shadow-fuchsia-900/10 backdrop-blur sm:p-8">
            <h3 className="font-display text-2xl font-bold text-slate-900 dark:text-white">{bn ? 'বার্তা পাঠান' : 'Send a message'}</h3>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{bn ? 'ফর্ম পূরণ করে ইমেইল বা হোয়াটসঅ্যাপে পাঠান।' : 'Fill in the form and send it by email or WhatsApp.'}</p>
            {sent && (
              <div role="status" className="mt-4 flex items-center gap-2 rounded-xl border border-green-500/30 bg-green-500/10 px-4 py-3 text-sm font-semibold text-green-600 dark:text-green-400">
                <Check size={16} />{bn ? 'আপনার বার্তা তৈরি — অ্যাপটি খোলা হয়েছে, সেখান থেকে পাঠিয়ে দিন।' : 'Your message is ready — send it from the app that just opened.'}
              </div>
            )}
            <form className="mt-6 grid gap-4 sm:grid-cols-2" onSubmit={sendMail} noValidate>
              <label><span className={lbl}>{bn ? 'আপনার নাম' : 'Your name'}</span><input className={inp(!!err.name)} value={f.name} onChange={e => setF({ ...f, name: e.target.value })} />{err.name && <span className="mt-1 block text-xs text-red-500">{err.name}</span>}</label>
              <label><span className={lbl}>{bn ? 'ইমেইল' : 'Email'}</span><input type="email" className={inp(!!err.email)} value={f.email} onChange={e => setF({ ...f, email: e.target.value })} placeholder="you@example.com" />{err.email && <span className="mt-1 block text-xs text-red-500">{err.email}</span>}</label>
              <label className="sm:col-span-2"><span className={lbl}>{bn ? 'সার্ভিস (ঐচ্ছিক)' : 'Service (optional)'}</span>
                <select className={inp(false)} value={f.service} onChange={e => setF({ ...f, service: e.target.value })}>
                  <option value="">{bn ? 'বেছে নিন…' : 'Choose…'}</option>
                  {services.map(s => <option key={s.id} value={s.title[lang]}>{s.title[lang]}</option>)}
                </select>
              </label>
              <label className="sm:col-span-2"><span className={lbl}>{bn ? 'বার্তা' : 'Message'}</span><textarea rows={5} className={`${inp(!!err.message)} resize-none`} value={f.message} onChange={e => setF({ ...f, message: e.target.value })} placeholder={bn ? 'আমি কীভাবে সাহায্য করতে পারি?' : 'How can I help you?'} />{err.message && <span className="mt-1 block text-xs text-red-500">{err.message}</span>}</label>
              <div className="flex flex-wrap gap-3 sm:col-span-2">
                <button type="submit" className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-purple-600 to-fuchsia-600 px-6 py-3.5 text-xs font-bold uppercase tracking-widest text-white shadow-lg shadow-fuchsia-900/30 hover:opacity-90"><Send size={15} />{bn ? 'ইমেইলে পাঠান' : 'Send by email'}</button>
                <button type="button" onClick={sendWa} className="inline-flex items-center gap-2 rounded-xl bg-[#25D366] px-6 py-3.5 text-xs font-bold uppercase tracking-widest text-white shadow-lg shadow-green-900/30 hover:bg-[#1ebd5a]"><MessageCircle size={15} />{bn ? 'হোয়াটসঅ্যাপে পাঠান' : 'Send on WhatsApp'}</button>
              </div>
            </form>
          </div>
        </div>
      </div>
    </motion.section>
  );
};
