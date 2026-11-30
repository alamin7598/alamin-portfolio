/**
 * The website assistant's chat window (public website). Opened from a round button in the floating buttons
 * (above the WhatsApp button, never on top of it), keyboard friendly (Escape closes and gives focus back,
 * Enter sends, Shift+Enter makes a new line), announced to screen readers, right-to-left in Arabic.
 * The conversation survives moving between pages in the same tab (sessionStorage), and a WhatsApp button hands
 * the visitor over to a person.
 */
import React, { useEffect, useId, useRef, useState } from 'react';
import { Bot, Loader2, MessageCircle, SendHorizontal, Sparkles, X } from 'lucide-react';
import type { OutLang, Tri3 } from '../../../../shared/outreach';

type Msg = { role: 'user' | 'assistant'; text: string };
const KEY = 'aa-assistant-v1';
const U = {
  en: { open: 'Ask the website assistant', close: 'Close the assistant', title: 'Website assistant', sub: 'Answers from this website', placeholder: 'Type your question…', send: 'Send', wa: 'Talk to a person on WhatsApp', note: 'AI answers can be wrong — ask us directly to be sure.', thinking: 'Writing an answer…', fail: 'Sorry, something went wrong. Please try again.', you: 'You', bot: 'Assistant', waText: 'Assalamu alaikum, I was talking with the website assistant and have a question:' },
  bn: { open: 'ওয়েবসাইট সহকারীকে জিজ্ঞাসা করুন', close: 'সহকারী বন্ধ করুন', title: 'ওয়েবসাইট সহকারী', sub: 'এই ওয়েবসাইটের তথ্য থেকে উত্তর', placeholder: 'আপনার প্রশ্ন লিখুন…', send: 'পাঠান', wa: 'WhatsApp-এ মানুষের সাথে কথা বলুন', note: 'এআই-এর উত্তরে ভুল থাকতে পারে — নিশ্চিত হতে সরাসরি জিজ্ঞাসা করুন।', thinking: 'উত্তর লেখা হচ্ছে…', fail: 'দুঃখিত, কিছু ভুল হয়েছে। আবার চেষ্টা করুন।', you: 'আপনি', bot: 'সহকারী', waText: 'আসসালামু আলাইকুম, ওয়েবসাইট সহকারীর সাথে কথা বলছিলাম, একটি প্রশ্ন আছে:' },
  ar: { open: 'اسأل مساعد الموقع', close: 'إغلاق المساعد', title: 'مساعد الموقع', sub: 'إجابات من معلومات هذا الموقع', placeholder: 'اكتب سؤالك…', send: 'إرسال', wa: 'تحدّث مع شخص على واتساب', note: 'قد تخطئ إجابات الذكاء الاصطناعي — تواصل معنا مباشرة للتأكد.', thinking: 'جارٍ كتابة الإجابة…', fail: 'عذرًا، حدث خطأ. حاول مرة أخرى.', you: 'أنت', bot: 'المساعد', waText: 'السلام عليكم، كنت أتحدث مع مساعد الموقع ولدي سؤال:' },
} satisfies Record<OutLang, Record<string, string>>;

/** Server answers by code, in the visitor's language (the server's own text is English). */
const ERR: Record<string, Record<OutLang, string>> = {
  too_long: { en: 'Please keep your message under 600 characters.', bn: 'অনুগ্রহ করে বার্তা ৬০০ অক্ষরের মধ্যে রাখুন।', ar: 'يُرجى ألا تتجاوز رسالتك 600 حرف.' },
  chat_visitor_limit: { en: 'You have reached today’s limit of questions. Please use the contact page or WhatsApp for more.', bn: 'আজকের প্রশ্নের সীমা পূর্ণ হয়েছে। আরও জানতে যোগাযোগ পাতা বা WhatsApp ব্যবহার করুন।', ar: 'بلغت حد الأسئلة لهذا اليوم. يُرجى استخدام صفحة التواصل أو واتساب للمزيد.' },
  chat_daily_limit: { en: 'The assistant is resting for today. Please use the contact page or WhatsApp.', bn: 'সহকারী আজকের মতো বিশ্রামে। যোগাযোগ পাতা বা WhatsApp ব্যবহার করুন।', ar: 'المساعد في استراحة اليوم. يُرجى استخدام صفحة التواصل أو واتساب.' },
  chat_too_long: { en: 'This conversation is long. Please contact us directly for more help.', bn: 'কথোপকথনটি দীর্ঘ হয়েছে। আরও সাহায্যের জন্য সরাসরি যোগাযোগ করুন।', ar: 'طالت هذه المحادثة. يُرجى التواصل معنا مباشرة لمزيد من المساعدة.' },
  rate_limited: { en: 'Please slow down a little and try again in a minute.', bn: 'একটু ধীরে — এক মিনিট পর আবার চেষ্টা করুন।', ar: 'تمهّل قليلًا وحاول مرة أخرى بعد دقيقة.' },
};

const load = (): { id: string; msgs: Msg[] } => {
  try { const v = JSON.parse(sessionStorage.getItem(KEY) || 'null'); if (v && Array.isArray(v.msgs)) return { id: String(v.id || ''), msgs: v.msgs.slice(-40) }; } catch { /* private mode */ }
  return { id: '', msgs: [] };
};
const store = (v: { id: string; msgs: Msg[] }) => { try { sessionStorage.setItem(KEY, JSON.stringify({ id: v.id, msgs: v.msgs.slice(-40) })); } catch { /* ignore */ } };

/** URLs in a reply become links (the text itself is never parsed as HTML). */
const Linked = ({ text }: { text: string }) => {
  const parts = text.split(/(https?:\/\/[^\s<>()]+[^\s<>().,!?;:'"])/g);
  return <>{parts.map((p, k) => (/^https?:\/\//.test(p) ? <a key={k} href={p} className="break-all font-semibold underline decoration-fuchsia-400 underline-offset-2" target={p.startsWith(location.origin) ? undefined : '_blank'} rel="noopener noreferrer">{p}</a> : <React.Fragment key={k}>{p}</React.Fragment>))}</>;
};

export const AssistantWidget = ({ lang, whatsapp, greeting }: { lang: OutLang; whatsapp: string; greeting: Tri3 }) => {
  const u = U[lang];
  const [open, setOpen] = useState(false);
  const [{ id, msgs }, setConv] = useState(load);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const btn = useRef<HTMLButtonElement>(null);
  const field = useRef<HTMLTextAreaElement>(null);
  const list = useRef<HTMLOListElement>(null);
  const panelId = useId();
  const hello = (greeting[lang] || greeting.en || '').trim();
  const wa = whatsapp.replace(/\D/g, '');

  useEffect(() => { if (open) setTimeout(() => field.current?.focus(), 30); }, [open]);
  useEffect(() => { list.current?.scrollTo({ top: list.current.scrollHeight, behavior: 'smooth' }); }, [msgs, busy, open]);
  const close = () => { setOpen(false); setTimeout(() => btn.current?.focus(), 0); };

  const send = async () => {
    const q = text.trim().slice(0, 600);
    if (!q || busy) return;
    const before = { id, msgs: [...msgs, { role: 'user' as const, text: q }] };
    setConv(before); store(before); setText(''); setErr(''); setBusy(true);
    try {
      const r = await fetch('/api/blog?action=assistant_chat', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: id || undefined, message: q, lang, page: location.pathname + location.search }),
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok || !j.reply) { setErr(ERR[j.code]?.[lang] || u.fail); return; }
      const next = { id: String(j.id || id), msgs: [...before.msgs, { role: 'assistant' as const, text: String(j.reply) }] };
      setConv(next); store(next);
    } catch { setErr(u.fail); } finally { setBusy(false); setTimeout(() => field.current?.focus(), 0); }
  };
  const lastQ = [...msgs].reverse().find(m => m.role === 'user')?.text || '';

  return (
    <div className="flex flex-col items-end rtl:items-start pointer-events-auto">
      {open && (
        <div id={panelId} role="dialog" aria-modal="false" aria-label={u.title} dir={lang === 'ar' ? 'rtl' : 'ltr'} lang={lang}
          onKeyDown={e => { if (e.key === 'Escape') { e.stopPropagation(); close(); } }}
          className="mb-3 flex h-[min(30rem,calc(100dvh-9rem))] w-[min(22rem,calc(100vw-1.5rem))] flex-col overflow-hidden rounded-2xl border border-fuchsia-200 bg-white shadow-2xl shadow-fuchsia-900/20 dark:border-fuchsia-900/50 dark:bg-[#0d0436]">
          <div className="flex items-center gap-2.5 bg-gradient-to-r from-purple-600 to-fuchsia-600 px-4 py-3 text-white">
            <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-white/20"><Sparkles size={16} aria-hidden /></span>
            <div className="min-w-0 flex-1 leading-tight"><div className="truncate text-sm font-bold">{u.title}</div><div className="truncate text-[11px] opacity-85">{u.sub}</div></div>
            <button onClick={close} aria-label={u.close} className="grid h-9 w-9 place-items-center rounded-lg hover:bg-white/20 focus-visible:outline focus-visible:outline-2 focus-visible:outline-white"><X size={17} /></button>
          </div>
          <ol ref={list} aria-live="polite" aria-relevant="additions" className="flex-1 space-y-3 overflow-y-auto bg-slate-50 p-3.5 dark:bg-[#12042b]/60">
            {hello && <li className="flex gap-2"><span className="sr-only">{u.bot}:</span><Bot size={18} aria-hidden className="mt-1 shrink-0 text-fuchsia-500" /><p className="max-w-[85%] whitespace-pre-wrap rounded-2xl rounded-ss-sm bg-white px-3 py-2 text-[13.5px] leading-relaxed text-slate-700 shadow-sm dark:bg-white/[0.06] dark:text-slate-200">{hello}</p></li>}
            {msgs.map((m, k) => (
              <li key={k} className={`flex gap-2 ${m.role === 'user' ? 'justify-end' : ''}`}>
                <span className="sr-only">{m.role === 'user' ? u.you : u.bot}:</span>
                {m.role === 'assistant' && <Bot size={18} aria-hidden className="mt-1 shrink-0 text-fuchsia-500" />}
                <p dir="auto" className={`max-w-[85%] whitespace-pre-wrap break-words rounded-2xl px-3 py-2 text-[13.5px] leading-relaxed shadow-sm ${m.role === 'user' ? 'rounded-se-sm bg-gradient-to-r from-purple-600 to-fuchsia-600 text-white' : 'rounded-ss-sm bg-white text-slate-700 dark:bg-white/[0.06] dark:text-slate-200'}`}>
                  {m.role === 'assistant' ? <Linked text={m.text} /> : m.text}
                </p>
              </li>
            ))}
            {busy && <li className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400"><Loader2 size={14} className="animate-spin" aria-hidden />{u.thinking}</li>}
            {err && <li role="alert" className="rounded-xl bg-rose-500/10 px-3 py-2 text-xs text-rose-700 dark:text-rose-300">{err}</li>}
          </ol>
          <div className="border-t border-slate-200 bg-white p-2.5 dark:border-white/10 dark:bg-[#0d0436]">
            <form className="flex items-end gap-2" onSubmit={e => { e.preventDefault(); void send(); }}>
              <label htmlFor={`${panelId}-q`} className="sr-only">{u.placeholder}</label>
              <textarea id={`${panelId}-q`} ref={field} rows={1} maxLength={600} value={text} placeholder={u.placeholder} dir="auto"
                onChange={e => setText(e.target.value)} onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); void send(); } }}
                className="max-h-28 min-h-10 min-w-0 flex-1 resize-none rounded-xl border border-slate-300 bg-white px-3 py-2 text-[16px] text-slate-900 placeholder-slate-400 focus:border-fuchsia-500 focus:outline-none focus:ring-2 focus:ring-fuchsia-500/30 sm:text-sm dark:border-white/15 dark:bg-white/5 dark:text-white" />
              <button type="submit" disabled={busy || !text.trim()} aria-label={u.send} className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-gradient-to-r from-purple-600 to-fuchsia-600 text-white disabled:opacity-50 rtl:-scale-x-100"><SendHorizontal size={17} /></button>
            </form>
            <div className="mt-2 flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
              {wa && <a href={`https://wa.me/${wa}?text=${encodeURIComponent(lastQ ? `${u.waText} ${lastQ}` : u.waText)}`} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-600 hover:underline dark:text-emerald-400"><MessageCircle size={14} aria-hidden />{u.wa}</a>}
              <p className="text-[10.5px] text-slate-500 dark:text-slate-400">{u.note}</p>
            </div>
          </div>
        </div>
      )}
      <button ref={btn} onClick={() => (open ? close() : setOpen(true))} aria-label={open ? u.close : u.open} aria-expanded={open} aria-controls={open ? panelId : undefined}
        className="flex h-[44px] w-[44px] shrink-0 items-center justify-center rounded-full bg-gradient-to-r from-purple-600 to-fuchsia-600 text-white shadow-lg shadow-fuchsia-900/30 transition-transform hover:scale-110 active:scale-95 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fuchsia-500 2xl:h-[48px] 2xl:w-[48px]">
        {open ? <X size={20} /> : <Sparkles size={20} />}
      </button>
    </div>
  );
};
