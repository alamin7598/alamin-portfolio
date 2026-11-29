/**
 * The newsletter and the website assistant on the PUBLIC website (src/App.tsx). Kept in this area's folder; nothing
 * here is part of the dashboard. The site asks the server once what to show (/api/blog?action=outreach_config):
 *   - NewsletterFooter: the signup form in the footer, only while the newsletter is on and email is set up;
 *   - AssistantSlot: the chat button in the floating buttons, only while the assistant is on and its key is set.
 *     Until the answer arrives (and when it is off) it shows `fallback` — the site's own simple helper.
 * The chat window itself is a separate file, loaded only when the assistant is on.
 */
import React, { lazy, Suspense, useEffect, useState } from 'react';
import type { OutLang, OutreachPublicConfig } from '../../../../shared/outreach';

const AssistantWidget = lazy(() => import('./AssistantWidget').then(m => ({ default: m.AssistantWidget })));

let pending: Promise<OutreachPublicConfig | null> | null = null;
const loadConfig = () => (pending ||= fetch('/api/blog?action=outreach_config', { credentials: 'same-origin' })
  .then(r => (r.ok ? r.json() as Promise<OutreachPublicConfig> : null)).catch(() => null));

export const useOutreachConfig = () => {
  const [cfg, setCfg] = useState<OutreachPublicConfig | null | undefined>(undefined);
  useEffect(() => { let live = true; void loadConfig().then(c => { if (live) setCfg(c); }); return () => { live = false; }; }, []);
  return cfg;
};

const lang3 = (l: string): OutLang => (l === 'bn' || l === 'ar' ? l : 'en');

export const AssistantSlot = ({ language, whatsapp, fallback }: { language: string; whatsapp: string; fallback?: React.ReactNode }) => {
  const cfg = useOutreachConfig();
  if (cfg === undefined) return null;
  if (!cfg?.assistant.on) return <>{fallback}</>;
  return <Suspense fallback={null}><AssistantWidget lang={lang3(language)} whatsapp={whatsapp} greeting={cfg.assistant.greeting} /></Suspense>;
};

const F = {
  en: { title: 'Newsletter', text: 'New articles and updates by email. Unsubscribe any time.', email: 'Your email', consent: 'I agree to get the newsletter.', send: 'Subscribe', sending: 'Sending…', ok: 'Almost done — check your inbox and tap the link to confirm.', fail: 'Could not subscribe. Please try again.', bad: 'Please enter a valid email and tick the box.' },
  bn: { title: 'নিউজলেটার', text: 'নতুন লেখা ও আপডেট ইমেইলে। যেকোনো সময় আনসাবস্ক্রাইব করা যায়।', email: 'আপনার ইমেইল', consent: 'নিউজলেটার পেতে আমি সম্মত।', send: 'সাবস্ক্রাইব', sending: 'পাঠানো হচ্ছে…', ok: 'প্রায় শেষ — ইনবক্স দেখে লিংকে চাপ দিয়ে নিশ্চিত করুন।', fail: 'সাবস্ক্রাইব করা যায়নি। আবার চেষ্টা করুন।', bad: 'সঠিক ইমেইল দিন এবং বক্সে টিক দিন।' },
  ar: { title: 'النشرة البريدية', text: 'مقالات وتحديثات جديدة بالبريد. ألغِ الاشتراك في أي وقت.', email: 'بريدك الإلكتروني', consent: 'أوافق على تلقي النشرة.', send: 'اشترك', sending: 'جارٍ الإرسال…', ok: 'بقيت خطوة — افتح بريدك واضغط الرابط للتأكيد.', fail: 'تعذّر الاشتراك. حاول مرة أخرى.', bad: 'أدخل بريدًا صحيحًا وضع علامة في المربع.' },
};

/** Server answers by code, in the visitor's language. */
const FERR: Record<string, Record<OutLang, string>> = {
  bad_email: { en: 'Please enter a valid email address.', bn: 'সঠিক ইমেইল ঠিকানা দিন।', ar: 'يُرجى إدخال بريد إلكتروني صحيح.' },
  rate_limited: { en: 'Too many signups from here. Please try again later.', bn: 'এখান থেকে অনেকবার চেষ্টা হয়েছে। পরে আবার চেষ্টা করুন।', ar: 'محاولات كثيرة من هنا. حاول لاحقًا.' },
  daily_limit: { en: 'Signups are paused for today. Please try again tomorrow.', bn: 'আজকের মতো সাবস্ক্রিপশন বন্ধ। আগামীকাল চেষ্টা করুন।', ar: 'الاشتراك متوقف اليوم. حاول غدًا.' },
};

/** The signup form in the website footer (source "footer"); the same server checks as /newsletter. */
export const NewsletterFooter = ({ language }: { language: string }) => {
  const cfg = useOutreachConfig();
  const l = lang3(language);
  const u = F[l];
  const [email, setEmail] = useState('');
  const [consent, setConsent] = useState(false);
  const [hp, setHp] = useState('');
  const [state, setState] = useState<{ kind: '' | 'ok' | 'err' | 'busy'; text: string }>({ kind: '', text: '' });
  if (!cfg?.newsletter) return null;
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim()) || !consent) { setState({ kind: 'err', text: u.bad }); return; }
    setState({ kind: 'busy', text: '' });
    try {
      const r = await fetch('/api/blog?action=newsletter_subscribe', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: email.trim(), consent, website: hp, lang: l, source: 'footer' }) });
      const j = await r.json().catch(() => ({}));
      if (r.ok) { setState({ kind: 'ok', text: u.ok }); setEmail(''); setConsent(false); } else setState({ kind: 'err', text: FERR[j.code]?.[l] || u.fail });
    } catch { setState({ kind: 'err', text: u.fail }); }
  };
  return (
    <section aria-labelledby="nl-foot-title" className="mt-10 rounded-2xl border border-slate-200 bg-white/70 p-5 dark:border-white/10 dark:bg-white/[0.03] sm:p-6">
      <div className="grid gap-4 lg:grid-cols-[1fr_minmax(0,28rem)] lg:items-center">
        <div>
          <h2 id="nl-foot-title" className="text-[12.5px] font-bold uppercase tracking-widest text-fuchsia-600 dark:text-fuchsia-400">{u.title}</h2>
          <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-300">{u.text} <a href={l === 'en' ? '/newsletter' : `/newsletter?lang=${l}`} className="font-semibold text-fuchsia-600 hover:underline dark:text-fuchsia-300">→</a></p>
        </div>
        <form onSubmit={submit} noValidate className="grid gap-2">
          <div className="flex flex-col gap-2 sm:flex-row">
            <label className="sr-only" htmlFor="nl-foot-email">{u.email}</label>
            <input id="nl-foot-email" type="email" inputMode="email" autoComplete="email" dir="ltr" maxLength={160} required value={email} onChange={e => setEmail(e.target.value)} placeholder={u.email}
              className="min-h-11 min-w-0 flex-1 rounded-xl border border-slate-300 bg-white px-3.5 text-sm text-slate-900 placeholder-slate-400 focus:border-fuchsia-500 focus:outline-none focus:ring-2 focus:ring-fuchsia-500/30 dark:border-white/15 dark:bg-white/5 dark:text-white" />
            <button type="submit" disabled={state.kind === 'busy'} className="min-h-11 rounded-xl bg-gradient-to-r from-purple-600 to-fuchsia-600 px-5 text-sm font-bold text-white shadow-lg shadow-fuchsia-900/20 hover:opacity-90 disabled:opacity-60">{state.kind === 'busy' ? u.sending : u.send}</button>
          </div>
          <input aria-hidden="true" tabIndex={-1} autoComplete="off" name="website" value={hp} onChange={e => setHp(e.target.value)} className="absolute h-px w-px overflow-hidden opacity-0 [clip-path:inset(50%)]" />
          <label className="flex items-start gap-2 text-xs text-slate-600 dark:text-slate-300"><input type="checkbox" checked={consent} onChange={e => setConsent(e.target.checked)} className="mt-0.5 h-4 w-4 shrink-0 accent-fuchsia-600" />{u.consent}</label>
          <p role="status" aria-live="polite" className={`text-xs ${state.kind === 'ok' ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`}>{state.kind === 'ok' || state.kind === 'err' ? state.text : ''}</p>
        </form>
      </div>
    </section>
  );
};
