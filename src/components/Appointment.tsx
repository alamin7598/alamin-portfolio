import React, { useEffect, useMemo, useRef, useState } from 'react';
import { getLang, localeOf, pickL, tl } from '../i18n';
import { motion } from 'motion/react';
import { CalendarDays, CalendarPlus, CheckCircle2, Check, Star, ChevronDown, ChevronLeft, ChevronRight, Clock, Copy, Globe2, Loader2, MessageCircle, Send, Video, XCircle } from 'lucide-react';
import type { Lang, SiteSettings } from '../data/siteData';
import { useSite } from '../data/siteContext';
import { isPaidType, type AppointmentType, type Provider, type PublicBooking } from '../../shared/appointments';

const providerLabel = (p: Provider, bn: boolean) =>
  p === 'google_meet' ? 'Google Meet' : p === 'zoom' ? 'Zoom' : p === 'static' ? (tl('Online meeting', 'অনলাইন মিটিং')) : (tl('Video call', 'ভিডিও কল'));

const bnDigits = (s: string | number) => String(s).replace(/\d/g, d => '০১২৩৪৫৬৭৮৯'[Number(d)]);
const num = (n: string | number, bn: boolean) => (bn ? bnDigits(n) : String(n));
const locale = (_bn?: boolean) => localeOf(getLang());
const attendeeTz = () => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'; } catch { return 'UTC'; } };

const fmtTime = (iso: string, tz: string, bn: boolean) =>
  new Intl.DateTimeFormat(locale(bn), { hour: 'numeric', minute: '2-digit', hour12: true, timeZone: tz }).format(new Date(iso));
const fmtDate = (iso: string, tz: string, bn: boolean) =>
  new Intl.DateTimeFormat(locale(bn), { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: tz }).format(new Date(iso));

type ApiErr = { error?: string; code?: string };
const api = async <T,>(url: string, body?: unknown): Promise<T> => {
  const r = await fetch(url, body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : undefined);
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error((j as ApiErr).error || 'Request failed'), { code: (j as ApiErr).code, status: r.status });
  return j as T;
};

const ymd = (y: number, m: number, d: number) => `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
const todayIn = (tz: string) => {
  const p = new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  return p; // YYYY-MM-DD
};

const inputCls = 'w-full rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0b0220] px-4 py-3 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 outline-none transition focus:border-fuchsia-500 focus:ring-2 focus:ring-fuchsia-500/20';
const label = 'mb-1.5 block text-[13px] font-bold uppercase tracking-widest text-slate-500';

/* ---------- confirmation ---------- */
const Confirmation = ({ lang, booking, token, fallback, settings, onAnother, onChange }: { lang: Lang; booking: PublicBooking; token: string; fallback: boolean; settings: SiteSettings; onAnother: () => void; onChange: (b: PublicBooking) => void }) => {
  const pending = booking.status === 'pending_payment';
  const bn = lang === 'bn';
  const tz = attendeeTz();
  const [copied, setCopied] = useState(false);
  const manage = `${window.location.origin}/#booking/${token}`;
  const copy = async () => { try { await navigator.clipboard.writeText(booking.meeting.joinUrl); setCopied(true); setTimeout(() => setCopied(false), 1800); } catch { /* ignore */ } };
  return (
    <motion.div initial={{ opacity: 0, scale: 0.97 }} animate={{ opacity: 1, scale: 1 }} className="mx-auto max-w-2xl text-center">
      <span className={`mx-auto flex h-16 w-16 items-center justify-center rounded-full ${pending ? 'bg-amber-400/20 text-amber-500' : 'bg-emerald-500/15 text-emerald-500'}`}>{pending ? <Clock size={32} /> : <CheckCircle2 size={34} />}</span>
      <h3 className="mt-4 font-display text-2xl font-bold text-slate-900 dark:text-white">{pending ? (tl('Your time is reserved — payment pending', 'সময় সংরক্ষিত হয়েছে — পেমেন্ট বাকি')) : (tl('Your appointment is confirmed!', 'অ্যাপয়েন্টমেন্ট নিশ্চিত হয়েছে!'))}</h3>
      <p className="mt-1 text-sm text-slate-500 dark:text-slate-300">{pending ? (tl('Pay below and submit the transaction ID. A link to this page was also emailed to you.', 'নিচে পেমেন্ট করে ট্রানজেকশন আইডি দিন। এই পাতার লিংক ইমেইলেও পাঠানো হয়েছে।')) : (tl('Save this page — join the call from here when it is time.', 'এই লিংকটি সংরক্ষণ করুন — সময় হলে এখান থেকেই জয়েন করবেন।'))}</p>

      <div className="mt-6 rounded-2xl border border-fuchsia-300/40 dark:border-fuchsia-500/20 bg-white dark:bg-[#12042b]/80 p-5 text-left shadow-lg shadow-fuchsia-900/10">
        <div className="font-display text-lg font-bold text-slate-900 dark:text-white">{pickL(booking.typeTitle, lang)}</div>
        <div className="mt-3 grid gap-2 text-sm text-slate-600 dark:text-slate-300">
          <div className="flex items-center gap-2"><CalendarDays size={16} className="text-fuchsia-500" />{fmtDate(booking.start, tz, bn)}</div>
          <div className="flex items-center gap-2"><Clock size={16} className="text-fuchsia-500" />{fmtTime(booking.start, tz, bn)} – {fmtTime(booking.end, tz, bn)} <span className="text-xs text-slate-400">({tz})</span></div>
          <div className="flex items-center gap-2"><Video size={16} className="text-fuchsia-500" />{providerLabel(booking.meeting.provider, bn)}</div>
        </div>
        {pending ? <PaymentPanel lang={lang} booking={booking} token={token} settings={settings} onChange={onChange} /> : <>
        <a href={booking.meeting.joinUrl} target="_blank" rel="noreferrer"
          className="mt-5 flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-purple-600 to-fuchsia-600 px-5 py-3.5 text-sm font-bold text-white shadow-lg shadow-fuchsia-900/30 transition hover:brightness-110">
          <Video size={18} />{tl('Join the meeting', 'মিটিংয়ে জয়েন করুন')}
        </a>
        <div className="mt-2 break-all rounded-lg bg-slate-100 dark:bg-white/5 px-3 py-2 text-xs text-slate-500 dark:text-slate-300">{booking.meeting.joinUrl}</div>
        <div className="mt-3 flex flex-wrap gap-2">
          <button onClick={copy} className="inline-flex items-center gap-2 rounded-lg border border-slate-200 dark:border-white/10 px-3 py-2 text-xs font-bold text-slate-600 dark:text-slate-300 hover:border-fuchsia-400"><Copy size={14} />{copied ? (tl('Copied', 'কপি হয়েছে')) : (tl('Copy link', 'লিংক কপি'))}</button>
          <a href={`/api/appointments?action=ics&token=${token}`} className="inline-flex items-center gap-2 rounded-lg border border-slate-200 dark:border-white/10 px-3 py-2 text-xs font-bold text-slate-600 dark:text-slate-300 hover:border-fuchsia-400"><CalendarPlus size={14} />{tl('Add to calendar', 'ক্যালেন্ডারে যোগ')}</a>
          <a href={manage} className="inline-flex items-center gap-2 rounded-lg border border-slate-200 dark:border-white/10 px-3 py-2 text-xs font-bold text-slate-600 dark:text-slate-300 hover:border-fuchsia-400">{tl('Manage / cancel', 'পরিবর্তন / বাতিল')}</a>
        </div>
        </>}
        {fallback && <p className="mt-3 text-[12.5px] text-amber-600 dark:text-amber-400">{tl('Note: the preferred meeting service was unavailable, so a backup video link was created.', 'নোট: নির্বাচিত মিটিং সার্ভিসে সমস্যা হওয়ায় বিকল্প ভিডিও লিংক দেওয়া হয়েছে।')}</p>}
      </div>
      <button onClick={onAnother} className="mt-5 text-xs font-bold text-fuchsia-600 dark:text-fuchsia-400 hover:underline">{tl('Book another', 'আরেকটি বুক করুন')}</button>
    </motion.div>
  );
};

const Wrap = ({ bare, children }: { bare?: boolean; children: React.ReactNode }) => bare
  ? <div id="appointment" className="scroll-mt-28">{children}</div>
  : <section id="appointment" className="section-pad border-t border-fuchsia-200 dark:border-fuchsia-900/30"><div className="container-site">{children}</div></section>;


/* ---------- payment step (paid sessions) ---------- */
const priceTag = (t: AppointmentType, bn: boolean) => (t.priceText?.[tl('en', 'bn')] ? t.priceText[tl('en', 'bn')] : t.price ? `৳${num(t.price, bn)}` : (tl('Free', 'ফ্রি')));

export const PaymentPanel = ({ lang, booking, token, settings, onChange }: { lang: Lang; booking: PublicBooking; token: string; settings: SiteSettings; onChange: (b: PublicBooking) => void }) => {
  const bn = lang === 'bn';
  const pay = booking.payment!;
  const tz = attendeeTz();
  const [method, setMethod] = useState(pay.methods[0]?.id || '');
  const [txId, setTxId] = useState('');
  const [sender, setSender] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [copied, setCopied] = useState('');
  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true); setErr('');
    try { const r = await api<{ booking: PublicBooking }>('/api/appointments?action=pay', { token, method, txId, sender }); onChange(r.booking); }
    catch (e2) { setErr((e2 as Error).message); } finally { setBusy(false); }
  };
  if (pay.txId) return (
    <div className="mt-5 rounded-2xl border border-emerald-400/40 bg-emerald-500/10 p-4 text-left text-sm text-slate-700 dark:text-slate-200">
      <div className="flex items-center gap-2 font-bold text-emerald-700 dark:text-emerald-300"><CheckCircle2 size={18} />{tl('Payment details received', 'পেমেন্ট তথ্য পাওয়া গেছে')}</div>
      <p className="mt-1">{tl(`${pay.method} · transaction ${pay.txId}. As soon as it is verified, the meeting link is emailed to you and appears on this page.`, `${pay.method} · ট্রানজেকশন ${pay.txId}। যাচাই হলেই মিটিং লিংক ইমেইলে পাঠানো হবে এবং এই পাতায় দেখা যাবে।`, `${pay.method} · رقم العملية ${pay.txId}. فور التحقق من الدفع يُرسل رابط الاجتماع إلى بريدك ويظهر في هذه الصفحة.`)}</p>
    </div>
  );
  return (
    <div className="mt-5 rounded-2xl border border-amber-400/40 bg-amber-400/10 p-5 text-left">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div className="font-display text-lg font-bold text-slate-900 dark:text-white">{tl('Complete your payment', 'পেমেন্ট সম্পন্ন করুন')}</div>
        <div className="font-display text-xl font-bold text-amber-600 dark:text-amber-300">{pay.amount}</div>
      </div>
      <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">{pickL(pay.note, lang) || pay.note.en}</p>
      <p className="mt-1 text-[12.5px] font-semibold text-amber-700 dark:text-amber-300">{tl('Slot held until', 'সময় সংরক্ষিত থাকবে')} {fmtDate(pay.expiresAt, tz, bn)}, {fmtTime(pay.expiresAt, tz, bn)}</p>
      {pay.methods.length ? (
        <form onSubmit={submit} className="mt-4 space-y-3">
          <div className="grid gap-2 sm:grid-cols-2">
            {pay.methods.map(m => (
              <label key={m.id} className={`cursor-pointer rounded-xl border p-3 transition ${method === m.id ? 'border-fuchsia-500 bg-white dark:bg-white/5 ring-2 ring-fuchsia-500/20' : 'border-slate-200 dark:border-white/10 hover:border-fuchsia-400'}`}>
                <input type="radio" name="pay-method" className="sr-only" checked={method === m.id} onChange={() => setMethod(m.id)} />
                <div className="text-sm font-bold text-slate-900 dark:text-white">{m.label}</div>
                <div className="mt-1 flex items-center gap-2 font-mono text-sm text-fuchsia-700 dark:text-fuchsia-300">
                  {m.account}
                  <button type="button" onClick={() => navigator.clipboard?.writeText(m.account).then(() => { setCopied(m.id); setTimeout(() => setCopied(''), 1500); })} className="rounded p-1 text-slate-400 hover:text-fuchsia-500" aria-label="Copy">{copied === m.id ? <Check size={13} /> : <Copy size={13} />}</button>
                </div>
                {pickL(m.instructions, lang) && <div className="mt-1 text-[12.5px] text-slate-500 dark:text-slate-400">{pickL(m.instructions, lang)}</div>}
              </label>
            ))}
          </div>
          <div className="grid gap-2 sm:grid-cols-2">
            <input required className={inputCls} placeholder={tl('Transaction ID (TrxID)', 'ট্রানজেকশন আইডি (TrxID)')} value={txId} onChange={e => setTxId(e.target.value)} maxLength={40} />
            <input className={inputCls} placeholder={tl('Sent from number / account (optional)', 'যে নম্বর/অ্যাকাউন্ট থেকে পাঠিয়েছেন (ঐচ্ছিক)')} value={sender} onChange={e => setSender(e.target.value)} maxLength={40} />
          </div>
          {err && <div role="alert" className="flex items-start gap-2 rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-600 dark:text-red-300"><XCircle size={14} className="mt-0.5 shrink-0" />{err}</div>}
          <button type="submit" disabled={busy || !method} className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-purple-600 to-fuchsia-600 px-5 py-3 text-sm font-bold text-white shadow-lg shadow-fuchsia-900/30 hover:brightness-110 disabled:opacity-50">
            {busy ? <Loader2 size={16} className="animate-spin" /> : <Send size={16} />}{tl('Submit payment', 'পেমেন্ট জমা দিন')}
          </button>
        </form>
      ) : (
        <a href={`https://wa.me/${settings.whatsapp}?text=${encodeURIComponent(`Payment for ${booking.typeTitle.en} (${booking.id})`)}`} target="_blank" rel="noreferrer" className="mt-4 inline-flex items-center gap-2 rounded-xl bg-[#25D366] px-5 py-3 text-sm font-bold text-white"><MessageCircle size={16} />{tl('Arrange payment on WhatsApp', 'পেমেন্টের জন্য হোয়াটসঅ্যাপ করুন')}</a>
      )}
    </div>
  );
};

/** Open the booking flow from anywhere on the page with a service (and optionally a plan) already chosen. */
export const startBooking = (typeId: string, plan = '') => window.dispatchEvent(new CustomEvent('start-booking', { detail: { typeId, plan } }));

/* ---------- booking wizard: 1 service → 2 date & time → 3 details ---------- */
const Steps = ({ step, bn, go }: { step: number; bn: boolean; go: (n: number) => void }) => (
  <ol className="mb-6 flex flex-wrap items-center gap-2 text-[13px] font-bold">
    {[tl('Service', 'সেবা'), tl('Date & time', 'তারিখ ও সময়'), tl('Your details', 'আপনার তথ্য')].map((t, i) => {
      const n = i + 1, on = n === step, done = n < step;
      return (
        <li key={t} className="flex items-center gap-2">
          <button type="button" disabled={!done} onClick={() => go(n)} className={`inline-flex items-center gap-2 rounded-full px-3 py-1.5 transition ${on ? 'bg-gradient-to-r from-purple-600 to-fuchsia-600 text-white shadow' : done ? 'bg-fuchsia-500/10 text-fuchsia-700 hover:bg-fuchsia-500/20 dark:text-fuchsia-200' : 'bg-slate-100 text-slate-400 dark:bg-white/5'}`}>
            <span className={`flex h-5 w-5 items-center justify-center rounded-full text-[11px] ${on ? 'bg-white/25' : done ? 'bg-fuchsia-500 text-white' : 'bg-slate-200 dark:bg-white/10'}`}>{done ? <Check size={12} /> : num(n, bn)}</span>{t}
          </button>
          {n < 3 && <span className="h-px w-5 bg-slate-300 dark:bg-white/15" />}
        </li>
      );
    })}
  </ol>
);

const ServiceCard = ({ t, lang, onPick }: { t: AppointmentType; lang: Lang; onPick: () => void }) => {
  const bn = lang === 'bn';
  const paid = isPaidType(t);
  return (
    <button type="button" onClick={onPick} className="group relative flex h-full flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white p-4 pl-5 text-left transition-all hover:-translate-y-0.5 hover:border-fuchsia-400 hover:shadow-lg hover:shadow-fuchsia-900/10 dark:border-white/10 dark:bg-[#0b0220] dark:hover:border-fuchsia-500/50">
      <span className="absolute inset-y-0 left-0 w-1.5" style={{ background: t.color }} />
      <div className="flex items-start justify-between gap-2">
        <span className="text-sm font-bold leading-snug text-slate-900 dark:text-white">{t.title[lang]}</span>
        <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-[12px] font-bold ${paid ? 'bg-amber-400/20 text-amber-700 dark:text-amber-300' : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'}`}>{priceTag(t, bn)}</span>
      </div>
      {t.badge?.[lang] && <span className="mt-1.5 w-fit rounded-full bg-gradient-to-r from-fuchsia-500 to-amber-400 px-2 py-0.5 text-[11px] font-bold uppercase tracking-wider text-white">{t.badge[lang]}</span>}
      <p className="mt-2 line-clamp-2 text-[13px] leading-relaxed text-slate-600 dark:text-slate-300">{t.desc[lang]}</p>
      <div className="mt-auto flex items-center gap-3 pt-3 text-[12.5px] font-semibold text-slate-500 dark:text-slate-400">
        <span className="inline-flex items-center gap-1"><Clock size={12} />{num(t.duration, bn)} {tl('min', 'মিনিট')}</span>
        <span className="inline-flex items-center gap-1"><Video size={12} />{providerLabel(t.provider, bn)}</span>
        <ChevronRight size={16} className="ml-auto text-fuchsia-500 transition-transform group-hover:translate-x-0.5" />
      </div>
    </button>
  );
};

const SelectedService = ({ t, lang, plan, onChange }: { t: AppointmentType; lang: Lang; plan?: string; onChange: () => void }) => {
  const bn = lang === 'bn';
  return (
    <div className="mb-5 flex flex-wrap items-center gap-3 rounded-2xl border border-fuchsia-300/40 bg-fuchsia-500/5 p-3 pl-4 dark:border-fuchsia-500/20">
      <span className="h-3 w-3 rounded-full" style={{ background: t.color }} />
      <div className="min-w-0 flex-1">
        <div className="text-sm font-bold text-slate-900 dark:text-white">{t.title[lang]}</div>
        <div className="text-[12.5px] text-slate-500 dark:text-slate-400">{num(t.duration, bn)} {tl('min', 'মিনিট')} · {providerLabel(t.provider, bn)} · {priceTag(t, bn)}{plan && t.trial ? ` · ${tl('Interested in', 'আগ্রহ')}: ${plan}` : ''}</div>
      </div>
      <button type="button" onClick={onChange} className="rounded-full border border-slate-200 px-3 py-1 text-xs font-bold text-slate-600 hover:border-fuchsia-400 dark:border-white/10 dark:text-slate-300">{tl('Change', 'পরিবর্তন')}</button>
    </div>
  );
};

export const AppointmentSection = ({ lang, settings, heading, bare }: { lang: Lang; settings: SiteSettings; heading?: React.ReactNode; bare?: boolean }) => {
  const bn = lang === 'bn';
  const { appointments: cfg, configured } = useSite();
  const types = useMemo(() => cfg.types.filter(t => t.active), [cfg.types]);
  const [step, setStep] = useState(1);
  const [typeId, setTypeId] = useState('');
  const type: AppointmentType | undefined = types.find(t => t.id === typeId);
  const today = todayIn(cfg.timezone);
  const [ty, tm] = today.split('-').map(Number);
  const [cursor, setCursor] = useState({ y: ty, m: tm });
  const [days, setDays] = useState<Record<string, number>>({});
  const [loadingDays, setLoadingDays] = useState(false);
  const [date, setDate] = useState('');
  const [slots, setSlots] = useState<string[]>([]);
  const [loadingSlots, setLoadingSlots] = useState(false);
  const [slot, setSlot] = useState('');
  const [form, setForm] = useState({ name: '', email: '', phone: '', notes: '' });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [unavailable, setUnavailable] = useState(false);
  const [done, setDone] = useState<{ booking: PublicBooking; token: string; fallback: boolean } | null>(null);
  const [plan, setPlan] = useState('');
  const tz = attendeeTz();
  const topRef = useRef<HTMLDivElement>(null);
  const go = (n: number) => { setStep(n); requestAnimationFrame(() => topRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })); };

  useEffect(() => {
    const onStart = (e: Event) => {
      const { typeId: id, plan: p } = (e as CustomEvent<{ typeId: string; plan: string }>).detail;
      const t = types.find(x => x.id === id) || types.find(x => x.trial);
      setDone(null); setPlan(p || '');
      if (t) { setTypeId(t.id); setDate(''); setSlot(''); setDays({}); setCursor({ y: ty, m: tm }); go(2); } else go(1);
    };
    window.addEventListener('start-booking', onStart);
    return () => window.removeEventListener('start-booking', onStart);
  }, [types, ty, tm]);

  const month = `${cursor.y}-${String(cursor.m).padStart(2, '0')}`;
  useEffect(() => {
    if (!type || !configured || !cfg.enabled) return;
    let alive = true;
    setLoadingDays(true);
    api<{ days: Record<string, number> }>(`/api/appointments?action=availability&type=${encodeURIComponent(type.id)}&month=${month}`)
      .then(r => {
        if (!alive) return;
        setDays(r.days);
        // jump to the first free day so the guest sees times straight away
        const first = Object.keys(r.days).sort()[0];
        setDate(d => d || first || '');
      })
      .catch(e => { if (alive && (e.status === 503)) setUnavailable(true); })
      .finally(() => { if (alive) setLoadingDays(false); });
    return () => { alive = false; };
  }, [type?.id, month, configured, cfg.enabled]);

  useEffect(() => {
    if (!date || !type) return;
    let alive = true;
    setLoadingSlots(true); setSlot('');
    api<{ slots: string[] }>(`/api/appointments?action=availability&type=${encodeURIComponent(type.id)}&date=${date}`)
      .then(r => { if (alive) setSlots(r.slots); })
      .catch(() => { if (alive) setSlots([]); })
      .finally(() => { if (alive) setLoadingSlots(false); });
    return () => { alive = false; };
  }, [date, type?.id]);

  const pickType = (t: AppointmentType) => { if (!t.trial) setPlan(''); setTypeId(t.id); setDate(''); setSlot(''); setDays({}); setCursor({ y: ty, m: tm }); go(2); };
  const reset = () => { setDone(null); setSlot(''); setDate(''); setTypeId(''); setForm({ name: '', email: '', phone: '', notes: '' }); setErr(''); setCursor({ y: ty, m: tm }); go(1); };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!type || !slot) return;
    setBusy(true); setErr('');
    try {
      const r = await api<{ booking: PublicBooking; token: string; fallback: boolean }>('/api/appointments?action=book', { typeId: type.id, start: slot, timezone: tz, ...form, plan: type.trial ? plan : '' });
      setDone(r);
      requestAnimationFrame(() => topRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
    } catch (e2) {
      const ex = e2 as Error & { code?: string };
      setErr(ex.message);
      if (ex.code === 'slot_taken' || ex.code === 'slot_unavailable') { setSlot(''); const d = date; setDate(''); setTimeout(() => setDate(d), 0); go(2); }
    } finally { setBusy(false); }
  };

  const fallbackCard = (
    <div className="mx-auto max-w-xl rounded-2xl border border-fuchsia-300/40 dark:border-fuchsia-500/20 bg-white dark:bg-[#12042b]/80 p-8 text-center">
      <CalendarDays className="mx-auto text-fuchsia-500" size={32} />
      <p className="mt-3 text-sm text-slate-600 dark:text-slate-300">{!cfg.enabled ? (tl('Online booking is closed right now.', 'এই মুহূর্তে অনলাইন বুকিং বন্ধ আছে।')) : (tl('Online booking is opening soon. Please reach out directly in the meantime.', 'অনলাইন বুকিং শিগগিরই চালু হচ্ছে। এর মধ্যে সরাসরি যোগাযোগ করুন।'))}</p>
      <div className="mt-5 flex flex-wrap justify-center gap-3">
        <a href={`https://wa.me/${settings.whatsapp}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 rounded-xl bg-[#25D366] px-5 py-3 text-sm font-bold text-white"><MessageCircle size={16} />WhatsApp</a>
        <a href={`mailto:${settings.email}`} className="inline-flex items-center gap-2 rounded-xl border border-slate-200 dark:border-white/10 px-5 py-3 text-sm font-bold text-slate-700 dark:text-white hover:border-fuchsia-400"><Send size={16} />Email</a>
      </div>
    </div>
  );

  // service groups (free / paid / custom groups such as monthly plans)
  const custom = new Map<string, AppointmentType[]>();
  types.filter(t => t.group?.[lang]).forEach(t => custom.set(t.group![lang], [...(custom.get(t.group![lang]) || []), t]));
  const plain = types.filter(t => !t.group?.[lang]);
  const groups = [
    { key: 'free', title: tl('Free consultations', 'ফ্রি পরামর্শ'), items: plain.filter(t => !isPaidType(t)) },
    { key: 'paid', title: tl('Paid consultations', 'পেইড কনসালটেশন'), items: plain.filter(t => isPaidType(t)) },
    ...[...custom.entries()].map(([title, items]) => ({ key: title, title, items })),
  ].filter(g => g.items.length);

  // calendar grid
  const first = new Date(Date.UTC(cursor.y, cursor.m - 1, 1)).getUTCDay();
  const dim = new Date(Date.UTC(cursor.y, cursor.m, 0)).getUTCDate();
  const cells: (number | null)[] = [...Array(first).fill(null), ...Array.from({ length: dim }, (_, i) => i + 1)];
  const monthName = new Intl.DateTimeFormat(locale(bn), { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(Date.UTC(cursor.y, cursor.m - 1, 1)));
  const wd = Array.from({ length: 7 }, (_, i) => new Intl.DateTimeFormat(locale(bn), { weekday: 'short', timeZone: 'UTC' }).format(new Date(Date.UTC(2023, 0, 1 + i))));
  const maxDate = (() => { const d = new Date(`${today}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + cfg.maxDaysAhead); return d.toISOString().slice(0, 10); })();
  const canPrev = cursor.y * 12 + cursor.m > ty * 12 + tm;
  const canNext = ymd(cursor.m === 12 ? cursor.y + 1 : cursor.y, cursor.m === 12 ? 1 : cursor.m + 1, 1) <= maxDate;
  const stepMonth = (n: number) => { setDate(''); setSlots([]); setCursor(c => { const t = c.y * 12 + (c.m - 1) + n; return { y: Math.floor(t / 12), m: (t % 12) + 1 }; }); };
  const paid = type ? isPaidType(type) && cfg.payment?.enabled !== false : false;

  return (
    <Wrap bare={bare}>
      {heading}
      <div ref={topRef} className="scroll-mt-28" />
      {!configured || !cfg.enabled || unavailable || !types.length ? fallbackCard : done ? (
        <Confirmation lang={lang} booking={done.booking} token={done.token} fallback={done.fallback} settings={settings} onAnother={reset} onChange={b => setDone(d => d && { ...d, booking: b })} />
      ) : (
        <div className="rounded-3xl border border-fuchsia-300/40 dark:border-fuchsia-500/20 bg-white/70 dark:bg-[#12042b]/70 p-5 shadow-xl shadow-fuchsia-900/10 backdrop-blur sm:p-8">
          <Steps step={step} bn={bn} go={go} />

          {step === 1 && (
            <div className="space-y-6">
              <p className="max-w-2xl text-sm text-slate-600 dark:text-slate-300">{cfg.intro[lang]}</p>
              {groups.map(g => (
                <div key={g.key}>
                  <div className={label}>{g.title}</div>
                  <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{g.items.map(t => <ServiceCard key={t.id} t={t} lang={lang} onPick={() => pickType(t)} />)}</div>
                </div>
              ))}
            </div>
          )}

          {step === 2 && type && (
            <>
              <SelectedService t={type} lang={lang} plan={plan} onChange={() => go(1)} />
              <div className="grid gap-6 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
                <div className="rounded-2xl border border-slate-200 dark:border-white/10 p-4">
                  <div className="mb-3 flex items-center justify-between">
                    <button type="button" disabled={!canPrev} onClick={() => stepMonth(-1)} aria-label="Previous month" className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-white/10 disabled:opacity-30"><ChevronLeft size={18} /></button>
                    <span className="text-sm font-bold text-slate-900 dark:text-white">{monthName}</span>
                    <button type="button" disabled={!canNext} onClick={() => stepMonth(1)} aria-label="Next month" className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-white/10 disabled:opacity-30"><ChevronRight size={18} /></button>
                  </div>
                  <div className="grid grid-cols-7 gap-1 text-center text-[12px] font-bold uppercase text-slate-400">{wd.map(w => <span key={w}>{w}</span>)}</div>
                  <div className={`mt-1 grid grid-cols-7 gap-1 ${loadingDays ? 'opacity-50' : ''}`}>
                    {cells.map((d, i) => {
                      if (!d) return <span key={i} />;
                      const ds = ymd(cursor.y, cursor.m, d);
                      const free = !!days[ds];
                      const sel = date === ds;
                      return (
                        <button key={i} type="button" disabled={!free} onClick={() => setDate(ds)}
                          className={`h-11 sm:h-12 rounded-xl text-sm font-semibold transition-all ${sel ? 'bg-gradient-to-br from-purple-600 to-fuchsia-600 text-white shadow-lg' : free ? 'bg-fuchsia-500/10 text-fuchsia-700 dark:text-fuchsia-200 hover:bg-fuchsia-500/25' : 'text-slate-300 dark:text-slate-600'} ${ds === today && !sel ? 'ring-1 ring-fuchsia-400/60' : ''}`}>
                          {num(d, bn)}
                        </button>
                      );
                    })}
                  </div>
                  {!loadingDays && !Object.keys(days).length && <p className="mt-3 text-center text-xs text-slate-500">{tl('No free times this month — try the next month.', 'এই মাসে ফাঁকা সময় নেই — পরের মাস দেখুন।')}</p>}
                </div>

                <div>
                  <div className="mb-2 flex items-center justify-between text-xs text-slate-500">
                    <span className="font-bold text-slate-700 dark:text-slate-200">{date ? fmtDate(`${date}T12:00:00Z`, 'UTC', bn) : (tl('Pick a date', 'একটি তারিখ বেছে নিন'))}</span>
                    <span className="inline-flex items-center gap-1"><Globe2 size={12} />{tz}</span>
                  </div>
                  {!date ? <p className="rounded-2xl border border-dashed border-slate-200 p-6 text-center text-sm text-slate-500 dark:border-white/10">{tl('Choose a highlighted day on the calendar.', 'বাম পাশের ক্যালেন্ডার থেকে রঙিন তারিখে ক্লিক করুন।')}</p>
                    : loadingSlots ? <div className="flex justify-center py-8"><Loader2 className="animate-spin text-fuchsia-500" /></div>
                    : slots.length ? (
                      <div className="grid max-h-[22rem] grid-cols-2 gap-2 overflow-y-auto pr-1 sm:grid-cols-3">
                        {slots.map(s => (
                          <button key={s} type="button" onClick={() => { setSlot(s); go(3); }}
                            className="rounded-xl border border-slate-200 px-2 py-2.5 text-sm font-bold text-slate-700 transition-all hover:border-fuchsia-500 hover:bg-fuchsia-500/10 dark:border-white/10 dark:text-slate-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-fuchsia-500">
                            {fmtTime(s, tz, bn)}
                          </button>
                        ))}
                      </div>
                    ) : <p className="text-sm text-slate-500">{tl('No times left on this day.', 'এই দিনে কোনো সময় খালি নেই।')}</p>}
                </div>
              </div>
            </>
          )}

          {step === 3 && type && slot && (
            <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)]">
              <div className="h-fit rounded-2xl border border-fuchsia-300/40 bg-fuchsia-500/5 p-5 dark:border-fuchsia-500/20">
                <div className="flex items-center gap-2"><span className="h-3 w-3 rounded-full" style={{ background: type.color }} /><span className="font-display text-lg font-bold text-slate-900 dark:text-white">{type.title[lang]}</span></div>
                <div className="mt-3 grid gap-2 text-sm text-slate-600 dark:text-slate-300">
                  <div className="flex items-center gap-2"><CalendarDays size={15} className="text-fuchsia-500" />{fmtDate(slot, tz, bn)}</div>
                  <div className="flex items-center gap-2"><Clock size={15} className="text-fuchsia-500" />{fmtTime(slot, tz, bn)} · {num(type.duration, bn)} {tl('min', 'মিনিট')}</div>
                  <div className="flex items-center gap-2"><Video size={15} className="text-fuchsia-500" />{providerLabel(type.provider, bn)}</div>
                  <div className="flex items-center gap-2"><Globe2 size={15} className="text-fuchsia-500" />{tz}</div>
                  {type.trial && plan && <div className="flex items-center gap-2"><Star size={15} className="text-fuchsia-500" />{tl('Interested in', 'আগ্রহী প্ল্যান')}: <b>{plan}</b></div>}
                </div>
                <div className={`mt-4 rounded-xl px-3 py-2 text-[13px] ${paid ? 'bg-amber-400/15 text-amber-800 dark:text-amber-200' : 'bg-emerald-500/10 text-emerald-800 dark:text-emerald-200'}`}>
                  {paid
                    ? (tl(`Fee ${priceTag(type, false)}. Pay after booking — the meeting link is sent as soon as the payment is verified.`, `ফি ${priceTag(type, true)}। বুকিংয়ের পর পেমেন্ট করুন — যাচাই হলেই মিটিং লিংক পাঠানো হবে।`, `الرسوم ${priceTag(type, false)}. ادفع بعد الحجز — يُرسل رابط الاجتماع فور التحقق من الدفع.`))
                    : type.trial
                      ? (tl('Free trial — you get the meeting link right away. After the trial we agree the plan, payment and weekly timetable together.', 'ফ্রি ট্রায়াল — নিশ্চিত করলেই মিটিং লিংক পাবেন। ট্রায়ালের পর প্ল্যান, পেমেন্ট ও সাপ্তাহিক রুটিন ঠিক করা হবে।'))
                      : (tl('Free session — you get the meeting link the moment you confirm.', 'ফ্রি সেশন — নিশ্চিত করার সাথে সাথে মিটিং লিংক পাবেন।'))}
                </div>
                <button type="button" onClick={() => go(2)} className="mt-3 text-xs font-bold text-fuchsia-600 hover:underline dark:text-fuchsia-300">{tl('← Change time', '← সময় পরিবর্তন')}</button>
              </div>

              <form onSubmit={submit} className="space-y-3">
                <input required className={inputCls} placeholder={tl('Your name', 'আপনার নাম')} value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} maxLength={80} />
                <input required type="email" className={inputCls} placeholder={tl('Email (the link is sent here)', 'ইমেইল (লিংক এখানে যাবে)')} value={form.email} onChange={e => setForm({ ...form, email: e.target.value })} maxLength={120} />
                <input type="tel" required={cfg.requirePhone || paid} className={inputCls} placeholder={tl(`Phone / WhatsApp${cfg.requirePhone || paid ? '' : ' (optional)'}`, `ফোন / হোয়াটসঅ্যাপ${cfg.requirePhone || paid ? '' : ' (ঐচ্ছিক)'}`, `الهاتف / واتساب${cfg.requirePhone || paid ? '' : ' (اختياري)'}`)} value={form.phone} onChange={e => setForm({ ...form, phone: e.target.value })} maxLength={30} />
                <textarea rows={3} className={inputCls} placeholder={tl('What would you like to discuss? (optional)', 'কী নিয়ে কথা বলতে চান? (ঐচ্ছিক)')} value={form.notes} onChange={e => setForm({ ...form, notes: e.target.value })} maxLength={1000} />
                {err && <div role="alert" className="flex items-start gap-2 rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-600 dark:text-red-300"><XCircle size={14} className="mt-0.5 shrink-0" />{err}</div>}
                <button type="submit" disabled={busy}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-purple-600 to-fuchsia-600 px-6 py-3.5 text-sm font-bold text-white shadow-lg shadow-fuchsia-900/30 transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50">
                  {busy ? <Loader2 size={18} className="animate-spin" /> : <CalendarPlus size={18} />}
                  {paid ? (tl('Reserve & continue to payment', 'সময় সংরক্ষণ করে পেমেন্টে যান')) : (tl('Confirm appointment', 'অ্যাপয়েন্টমেন্ট নিশ্চিত করুন'))}
                </button>
              </form>
            </div>
          )}
        </div>
      )}
    </Wrap>
  );
};

/* ---------- manage page: #booking/<token> ---------- */
export const BookingPage = ({ token, lang, exit, settings }: { token: string; lang: Lang; exit: () => void; settings: SiteSettings }) => {
  const bn = lang === 'bn';
  const [b, setB] = useState<PublicBooking | null>(null);
  const [state, setState] = useState<'loading' | 'ok' | 'missing'>('loading');
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const tz = attendeeTz();

  useEffect(() => {
    api<{ booking: PublicBooking }>(`/api/appointments?action=booking&token=${encodeURIComponent(token)}`)
      .then(r => { setB(r.booking); setState('ok'); }).catch(() => setState('missing'));
  }, [token]);

  const cancel = async () => {
    setBusy(true);
    try { const r = await api<{ booking: PublicBooking }>('/api/appointments?action=cancel', { token }); setB(r.booking); setConfirm(false); }
    catch { /* keep state */ } finally { setBusy(false); }
  };
  const over = b ? new Date(b.end).getTime() < Date.now() : false;

  return (
    <div className="min-h-screen bg-[#07011a] px-6 py-16 text-slate-200">
      <div className="mx-auto max-w-xl">
        <button onClick={exit} className="mb-8 inline-flex items-center gap-2 text-xs font-bold text-fuchsia-300 hover:underline"><ChevronLeft size={14} />{tl('Back to site', 'হোমে ফিরুন')}</button>
        {state === 'loading' && <div className="flex justify-center py-20"><Loader2 className="animate-spin text-fuchsia-400" size={30} /></div>}
        {state === 'missing' && <div className="rounded-2xl border border-white/10 bg-white/5 p-8 text-center"><XCircle className="mx-auto text-red-400" size={32} /><p className="mt-3 text-sm">{tl('We could not find this appointment.', 'এই অ্যাপয়েন্টমেন্ট পাওয়া যায়নি।')}</p></div>}
        {state === 'ok' && b && (
          <div className="rounded-3xl border border-fuchsia-500/20 bg-[#12042b]/80 p-6 shadow-2xl shadow-fuchsia-900/30 sm:p-8">
            <span className={`inline-flex rounded-full px-3 py-1 text-[13px] font-bold uppercase tracking-widest ${b.status === 'confirmed' ? 'bg-emerald-500/15 text-emerald-300' : b.status === 'pending_payment' ? 'bg-amber-400/15 text-amber-300' : 'bg-red-500/15 text-red-300'}`}>
              {b.status === 'confirmed' ? (tl('Confirmed', 'নিশ্চিত')) : b.status === 'pending_payment' ? (tl('Awaiting payment', 'পেমেন্টের অপেক্ষায়')) : b.cancelledBy === 'expired' ? (tl('Expired', 'মেয়াদ শেষ')) : (tl('Cancelled', 'বাতিল'))}
            </span>
            <h1 className="mt-3 font-display text-2xl font-bold text-white">{pickL(b.typeTitle, lang)}</h1>
            <p className="text-sm text-slate-400">{tl('For', 'নাম:')} {b.name}</p>
            <div className="mt-5 grid gap-2 text-sm text-slate-300">
              <div className="flex items-center gap-2"><CalendarDays size={16} className="text-fuchsia-400" />{fmtDate(b.start, tz, bn)}</div>
              <div className="flex items-center gap-2"><Clock size={16} className="text-fuchsia-400" />{fmtTime(b.start, tz, bn)} – {fmtTime(b.end, tz, bn)} <span className="text-xs text-slate-500">({tz})</span></div>
              <div className="flex items-center gap-2"><Video size={16} className="text-fuchsia-400" />{providerLabel(b.meeting.provider, bn)}</div>
            </div>
            {b.status === 'confirmed' && !over && (
              <>
                <a href={b.meeting.joinUrl} target="_blank" rel="noreferrer" className="mt-6 flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-purple-600 to-fuchsia-600 px-5 py-3.5 text-sm font-bold text-white shadow-lg shadow-fuchsia-900/30 hover:brightness-110"><Video size={18} />{tl('Join the meeting', 'মিটিংয়ে জয়েন করুন')}</a>
                <div className="mt-3 flex flex-wrap gap-2">
                  <a href={`/api/appointments?action=ics&token=${token}`} className="inline-flex items-center gap-2 rounded-lg border border-white/10 px-3 py-2 text-xs font-bold text-slate-300 hover:border-fuchsia-400"><CalendarPlus size={14} />{tl('Add to calendar', 'ক্যালেন্ডারে যোগ')}</a>
                  {!confirm ? <button onClick={() => setConfirm(true)} className="inline-flex items-center gap-2 rounded-lg border border-red-500/30 px-3 py-2 text-xs font-bold text-red-300 hover:bg-red-500/10">{tl('Cancel appointment', 'অ্যাপয়েন্টমেন্ট বাতিল')}</button> : (
                    <span className="inline-flex items-center gap-2 text-xs">
                      <span className="text-slate-400">{tl('Sure?', 'নিশ্চিত?')}</span>
                      <button disabled={busy} onClick={cancel} className="rounded-lg bg-red-500 px-3 py-2 font-bold text-white disabled:opacity-60">{busy ? '…' : (tl('Yes, cancel', 'হ্যাঁ, বাতিল করুন'))}</button>
                      <button onClick={() => setConfirm(false)} className="rounded-lg border border-white/10 px-3 py-2 font-bold text-slate-300">{tl('No', 'না')}</button>
                    </span>
                  )}
                </div>
              </>
            )}
            {b.status === 'pending_payment' && <PaymentPanel lang={lang} booking={b} token={token} settings={settings} onChange={setB} />}
            {b.cancelledBy === 'expired' && <p className="mt-5 text-sm text-slate-400">{tl('The hold ended because no payment was received in time. You are welcome to book again.', 'নির্ধারিত সময়ে পেমেন্ট না হওয়ায় সময়টি ছেড়ে দেওয়া হয়েছে। চাইলে আবার বুক করুন।')}</p>}
            {over && b.status === 'confirmed' && <p className="mt-5 text-xs text-slate-500">{tl('This session has ended.', 'এই সেশনের সময় শেষ হয়েছে।')}</p>}
          </div>
        )}
      </div>
    </div>
  );
};
