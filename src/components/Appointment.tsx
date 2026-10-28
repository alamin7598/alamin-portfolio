import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { CalendarDays, CalendarPlus, CheckCircle2, Check, ChevronDown, ChevronLeft, ChevronRight, Clock, Copy, Globe2, Loader2, MessageCircle, Send, Video, XCircle } from 'lucide-react';
import type { Lang, SiteSettings } from '../data/siteData';
import { useSite } from '../data/siteContext';
import type { AppointmentType, Provider, PublicBooking } from '../../shared/appointments';

const providerLabel = (p: Provider, bn: boolean) =>
  p === 'google_meet' ? 'Google Meet' : p === 'zoom' ? 'Zoom' : p === 'static' ? (bn ? 'অনলাইন মিটিং' : 'Online meeting') : (bn ? 'ভিডিও কল' : 'Video call');

const bnDigits = (s: string | number) => String(s).replace(/\d/g, d => '০১২৩৪৫৬৭৮৯'[Number(d)]);
const num = (n: string | number, bn: boolean) => (bn ? bnDigits(n) : String(n));
const locale = (bn: boolean) => (bn ? 'bn-BD' : 'en-GB');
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
const Confirmation = ({ lang, booking, token, fallback, onAnother }: { lang: Lang; booking: PublicBooking; token: string; fallback: boolean; onAnother: () => void }) => {
  const bn = lang === 'bn';
  const tz = attendeeTz();
  const [copied, setCopied] = useState(false);
  const manage = `${window.location.origin}/#booking/${token}`;
  const copy = async () => { try { await navigator.clipboard.writeText(booking.meeting.joinUrl); setCopied(true); setTimeout(() => setCopied(false), 1800); } catch { /* ignore */ } };
  return (
    <motion.div initial={{ opacity: 0, scale: 0.97 }} animate={{ opacity: 1, scale: 1 }} className="mx-auto max-w-2xl text-center">
      <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-500"><CheckCircle2 size={34} /></span>
      <h3 className="mt-4 font-display text-2xl font-bold text-slate-900 dark:text-white">{bn ? 'অ্যাপয়েন্টমেন্ট নিশ্চিত হয়েছে!' : 'Your appointment is confirmed!'}</h3>
      <p className="mt-1 text-sm text-slate-500 dark:text-slate-300">{bn ? 'এই লিংকটি সংরক্ষণ করুন — সময় হলে এখান থেকেই জয়েন করবেন।' : 'Save this page — join the call from here when it is time.'}</p>

      <div className="mt-6 rounded-2xl border border-fuchsia-300/40 dark:border-fuchsia-500/20 bg-white dark:bg-[#12042b]/80 p-5 text-left shadow-lg shadow-fuchsia-900/10">
        <div className="font-display text-lg font-bold text-slate-900 dark:text-white">{booking.typeTitle[lang]}</div>
        <div className="mt-3 grid gap-2 text-sm text-slate-600 dark:text-slate-300">
          <div className="flex items-center gap-2"><CalendarDays size={16} className="text-fuchsia-500" />{fmtDate(booking.start, tz, bn)}</div>
          <div className="flex items-center gap-2"><Clock size={16} className="text-fuchsia-500" />{fmtTime(booking.start, tz, bn)} – {fmtTime(booking.end, tz, bn)} <span className="text-xs text-slate-400">({tz})</span></div>
          <div className="flex items-center gap-2"><Video size={16} className="text-fuchsia-500" />{providerLabel(booking.meeting.provider, bn)}</div>
        </div>
        <a href={booking.meeting.joinUrl} target="_blank" rel="noreferrer"
          className="mt-5 flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-purple-600 to-fuchsia-600 px-5 py-3.5 text-sm font-bold text-white shadow-lg shadow-fuchsia-900/30 transition hover:brightness-110">
          <Video size={18} />{bn ? 'মিটিংয়ে জয়েন করুন' : 'Join the meeting'}
        </a>
        <div className="mt-2 break-all rounded-lg bg-slate-100 dark:bg-white/5 px-3 py-2 text-xs text-slate-500 dark:text-slate-300">{booking.meeting.joinUrl}</div>
        <div className="mt-3 flex flex-wrap gap-2">
          <button onClick={copy} className="inline-flex items-center gap-2 rounded-lg border border-slate-200 dark:border-white/10 px-3 py-2 text-xs font-bold text-slate-600 dark:text-slate-300 hover:border-fuchsia-400"><Copy size={14} />{copied ? (bn ? 'কপি হয়েছে' : 'Copied') : (bn ? 'লিংক কপি' : 'Copy link')}</button>
          <a href={`/api/appointments?action=ics&token=${token}`} className="inline-flex items-center gap-2 rounded-lg border border-slate-200 dark:border-white/10 px-3 py-2 text-xs font-bold text-slate-600 dark:text-slate-300 hover:border-fuchsia-400"><CalendarPlus size={14} />{bn ? 'ক্যালেন্ডারে যোগ' : 'Add to calendar'}</a>
          <a href={manage} className="inline-flex items-center gap-2 rounded-lg border border-slate-200 dark:border-white/10 px-3 py-2 text-xs font-bold text-slate-600 dark:text-slate-300 hover:border-fuchsia-400">{bn ? 'পরিবর্তন / বাতিল' : 'Manage / cancel'}</a>
        </div>
        {fallback && <p className="mt-3 text-[12.5px] text-amber-600 dark:text-amber-400">{bn ? 'নোট: নির্বাচিত মিটিং সার্ভিসে সমস্যা হওয়ায় বিকল্প ভিডিও লিংক দেওয়া হয়েছে।' : 'Note: the preferred meeting service was unavailable, so a backup video link was created.'}</p>}
      </div>
      <button onClick={onAnother} className="mt-5 text-xs font-bold text-fuchsia-600 dark:text-fuchsia-400 hover:underline">{bn ? 'আরেকটি বুক করুন' : 'Book another'}</button>
    </motion.div>
  );
};

const Wrap = ({ bare, children }: { bare?: boolean; children: React.ReactNode }) => bare
  ? <div id="appointment" className="scroll-mt-28">{children}</div>
  : <section id="appointment" className="px-6 py-24 border-t border-fuchsia-200 dark:border-fuchsia-900/30"><div className="mx-auto max-w-[1520px]">{children}</div></section>;


/* ---------- service dropdown (grouped: free / paid) ---------- */
const priceTag = (t: AppointmentType, bn: boolean) => (t.priceText?.[bn ? 'bn' : 'en'] ? t.priceText[bn ? 'bn' : 'en'] : t.price ? `৳${num(t.price, bn)}` : (bn ? 'ফ্রি' : 'Free'));

const ServicePicker = ({ lang, types, value, onPick }: { lang: Lang; types: AppointmentType[]; value?: AppointmentType; onPick: (t: AppointmentType) => void }) => {
  const bn = lang === 'bn';
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const down = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', down); document.addEventListener('keydown', key);
    return () => { document.removeEventListener('mousedown', down); document.removeEventListener('keydown', key); };
  }, [open]);
  const custom = new Map<string, AppointmentType[]>();
  types.filter(t => t.group?.[lang]).forEach(t => custom.set(t.group![lang], [...(custom.get(t.group![lang]) || []), t]));
  const plain = types.filter(t => !t.group?.[lang]);
  const groups = [
    { key: 'free', title: bn ? 'ফ্রি পরামর্শ' : 'Free consultations', items: plain.filter(t => !t.price && !t.priceText) },
    { key: 'paid', title: bn ? 'পেইড কনসালটেশন' : 'Paid consultations', items: plain.filter(t => t.price || t.priceText) },
    ...[...custom.entries()].map(([title, items]) => ({ key: title, title, items })),
  ].filter(g => g.items.length);
  if (!value) return null;
  return (
    <div ref={ref} className="relative">
      <button type="button" aria-haspopup="listbox" aria-expanded={open} onClick={() => setOpen(o => !o)}
        className={`flex w-full items-center gap-3 rounded-2xl border px-4 py-3.5 text-left transition-all ${open ? 'border-fuchsia-500 ring-2 ring-fuchsia-500/20' : 'border-slate-200 dark:border-white/10 hover:border-fuchsia-400'} bg-white dark:bg-[#0b0220]`}>
        <span className="h-3 w-3 shrink-0 rounded-full" style={{ background: value.color }} />
        <span className="min-w-0 flex-1 text-sm font-bold text-slate-900 dark:text-white">{value.title[lang]}</span>
        <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-[12.5px] font-bold ${value.price || value.priceText ? 'bg-amber-400/20 text-amber-600 dark:text-amber-300' : 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300'}`}>{priceTag(value, bn)}</span>
        <ChevronDown size={16} className={`shrink-0 text-slate-400 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>

      {open && (
        <div role="listbox" className="absolute left-0 right-0 z-30 mt-2 max-h-[22rem] overflow-y-auto rounded-2xl border border-fuchsia-300/40 dark:border-fuchsia-500/30 bg-white dark:bg-[#12042b] p-2 shadow-2xl shadow-fuchsia-900/30">
          {groups.map(g => (
            <div key={g.key} className="mb-1 last:mb-0">
              <div className="px-3 pb-1 pt-2 text-[13px] font-bold uppercase tracking-widest text-slate-400">{g.title}</div>
              {g.items.map(t => {
                const on = t.id === value.id;
                return (
                  <button key={t.id} type="button" role="option" aria-selected={on} onClick={() => { onPick(t); setOpen(false); }}
                    className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition-colors ${on ? 'bg-fuchsia-500/15' : 'hover:bg-slate-100 dark:hover:bg-white/5'}`}>
                    <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: t.color }} />
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-semibold text-slate-900 dark:text-white">{t.title[lang]}{t.badge?.[lang] && <span className="ml-2 rounded-full bg-gradient-to-r from-fuchsia-500 to-amber-400 px-2 py-0.5 align-middle text-[12.5px] font-bold uppercase tracking-wider text-white">{t.badge[lang]}</span>}</span>
                      <span className="block text-[12.5px] text-slate-500 dark:text-slate-300">{num(t.duration, bn)} {bn ? 'মিনিট' : 'min'} · {providerLabel(t.provider, bn)}</span>
                    </span>
                    <span className="shrink-0 text-xs font-bold text-slate-600 dark:text-slate-300">{priceTag(t, bn)}</span>
                    {on && <Check size={15} className="shrink-0 text-fuchsia-500" />}
                  </button>
                );
              })}
            </div>
          ))}
        </div>
      )}

      <div className="mt-3 rounded-2xl border border-fuchsia-300/30 dark:border-fuchsia-500/20 bg-fuchsia-500/5 p-4">
        <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">{value.desc[lang]}</p>
        <div className="mt-3 flex flex-wrap gap-2 text-[12.5px] font-semibold text-slate-600 dark:text-slate-300">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/70 dark:bg-white/10 px-3 py-1"><Clock size={12} className="text-fuchsia-500" />{num(value.duration, bn)} {bn ? 'মিনিট' : 'min'}</span>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/70 dark:bg-white/10 px-3 py-1"><Video size={12} className="text-fuchsia-500" />{providerLabel(value.provider, bn)}</span>
          <span className={`inline-flex items-center rounded-full px-3 py-1 ${value.price || value.priceText ? 'bg-amber-400/20 text-amber-700 dark:text-amber-300' : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'}`}>{value.price || value.priceText ? `${bn ? 'ফি' : 'Fee'} ${priceTag(value, bn)}` : (bn ? 'সম্পূর্ণ ফ্রি' : 'Completely free')}</span>
        </div>
      </div>
    </div>
  );
};

/* ---------- booking wizard ---------- */
export const AppointmentSection = ({ lang, settings, heading, bare }: { lang: Lang; settings: SiteSettings; heading?: React.ReactNode; bare?: boolean }) => {
  const bn = lang === 'bn';
  const { appointments: cfg, configured } = useSite();
  const types = useMemo(() => cfg.types.filter(t => t.active), [cfg.types]);
  const [typeId, setTypeId] = useState('');
  const type: AppointmentType | undefined = types.find(t => t.id === typeId) || types[0];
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
  const tz = attendeeTz();

  const month = `${cursor.y}-${String(cursor.m).padStart(2, '0')}`;
  useEffect(() => {
    if (!type || !configured || !cfg.enabled) return;
    let alive = true;
    setLoadingDays(true);
    api<{ days: Record<string, number> }>(`/api/appointments?action=availability&type=${encodeURIComponent(type.id)}&month=${month}`)
      .then(r => { if (alive) setDays(r.days); })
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

  const reset = () => { setDone(null); setSlot(''); setDate(''); setForm({ name: '', email: '', phone: '', notes: '' }); setErr(''); setCursor({ y: ty, m: tm }); };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!type || !slot) return;
    setBusy(true); setErr('');
    try {
      const r = await api<{ booking: PublicBooking; token: string; fallback: boolean }>('/api/appointments?action=book', { typeId: type.id, start: slot, timezone: tz, ...form });
      setDone(r);
    } catch (e2) {
      const ex = e2 as Error & { code?: string };
      setErr(ex.message);
      if (ex.code === 'slot_taken' || ex.code === 'slot_unavailable') { setSlot(''); setDays({}); setCursor(c => ({ ...c })); const d = date; setDate(''); setTimeout(() => setDate(d), 0); }
    } finally { setBusy(false); }
  };

  const fallbackCard = (
    <div className="mx-auto max-w-xl rounded-2xl border border-fuchsia-300/40 dark:border-fuchsia-500/20 bg-white dark:bg-[#12042b]/80 p-8 text-center">
      <CalendarDays className="mx-auto text-fuchsia-500" size={32} />
      <p className="mt-3 text-sm text-slate-600 dark:text-slate-300">{!cfg.enabled ? (bn ? 'এই মুহূর্তে অনলাইন বুকিং বন্ধ আছে।' : 'Online booking is closed right now.') : (bn ? 'অনলাইন বুকিং শিগগিরই চালু হচ্ছে। এর মধ্যে সরাসরি যোগাযোগ করুন।' : 'Online booking is opening soon. Please reach out directly in the meantime.')}</p>
      <div className="mt-5 flex flex-wrap justify-center gap-3">
        <a href={`https://wa.me/${settings.whatsapp}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 rounded-xl bg-[#25D366] px-5 py-3 text-sm font-bold text-white"><MessageCircle size={16} />WhatsApp</a>
        <a href={`mailto:${settings.email}`} className="inline-flex items-center gap-2 rounded-xl border border-slate-200 dark:border-white/10 px-5 py-3 text-sm font-bold text-slate-700 dark:text-white hover:border-fuchsia-400"><Send size={16} />Email</a>
      </div>
    </div>
  );

  // calendar grid
  const first = new Date(Date.UTC(cursor.y, cursor.m - 1, 1)).getUTCDay();
  const dim = new Date(Date.UTC(cursor.y, cursor.m, 0)).getUTCDate();
  const cells: (number | null)[] = [...Array(first).fill(null), ...Array.from({ length: dim }, (_, i) => i + 1)];
  const monthName = new Intl.DateTimeFormat(locale(bn), { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(Date.UTC(cursor.y, cursor.m - 1, 1)));
  const wd = Array.from({ length: 7 }, (_, i) => new Intl.DateTimeFormat(locale(bn), { weekday: 'short', timeZone: 'UTC' }).format(new Date(Date.UTC(2023, 0, 1 + i))));
  const maxDate = (() => { const d = new Date(`${today}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + cfg.maxDaysAhead); return d.toISOString().slice(0, 10); })();
  const canPrev = cursor.y * 12 + cursor.m > ty * 12 + tm;
  const canNext = ymd(cursor.y, cursor.m, 1) <= maxDate && ymd(cursor.m === 12 ? cursor.y + 1 : cursor.y, cursor.m === 12 ? 1 : cursor.m + 1, 1) <= maxDate;
  const step = (n: number) => { setDate(''); setSlots([]); setCursor(c => { const t = c.y * 12 + (c.m - 1) + n; return { y: Math.floor(t / 12), m: (t % 12) + 1 }; }); };

  return (
    <Wrap bare={bare}>
        {heading}
        {!configured || !cfg.enabled || unavailable || !types.length ? fallbackCard : done ? (
          <Confirmation lang={lang} booking={done.booking} token={done.token} fallback={done.fallback} onAnother={reset} />
        ) : (
          <div className="rounded-3xl border border-fuchsia-300/40 dark:border-fuchsia-500/20 bg-white/70 dark:bg-[#12042b]/70 p-5 shadow-xl shadow-fuchsia-900/10 backdrop-blur sm:p-8">
            <p className="mb-6 max-w-2xl text-sm text-slate-600 dark:text-slate-300">{cfg.intro[lang]}</p>
            <div className="grid gap-8 lg:grid-cols-12">
              {/* step 1: type */}
              <div className="lg:col-span-4">
                <div className={label}>{bn ? '১. ধরন বেছে নিন' : '1 · Choose a session'}</div>
                <ServicePicker lang={lang} types={types} value={type} onPick={t => { setTypeId(t.id); setDate(''); setSlot(''); }} />
              </div>

              {/* step 2: date & time */}
              <div className="lg:col-span-4">
                <div className={label}>{bn ? '২. তারিখ ও সময়' : '2 · Pick date & time'}</div>
                <div className="rounded-2xl border border-slate-200 dark:border-white/10 p-4">
                  <div className="mb-3 flex items-center justify-between">
                    <button type="button" disabled={!canPrev} onClick={() => step(-1)} aria-label="Previous month" className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-white/10 disabled:opacity-30"><ChevronLeft size={18} /></button>
                    <span className="text-sm font-bold text-slate-900 dark:text-white">{monthName}</span>
                    <button type="button" disabled={!canNext} onClick={() => step(1)} aria-label="Next month" className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-white/10 disabled:opacity-30"><ChevronRight size={18} /></button>
                  </div>
                  <div className="grid grid-cols-7 gap-1 text-center text-[13px] font-bold uppercase text-slate-400">{wd.map(w => <span key={w}>{w}</span>)}</div>
                  <div className={`mt-1 grid grid-cols-7 gap-1 ${loadingDays ? 'opacity-50' : ''}`}>
                    {cells.map((d, i) => {
                      if (!d) return <span key={i} />;
                      const ds = ymd(cursor.y, cursor.m, d);
                      const free = !!days[ds];
                      const sel = date === ds;
                      return (
                        <button key={i} type="button" disabled={!free} onClick={() => setDate(ds)}
                          className={`aspect-square rounded-lg text-sm font-semibold transition-all ${sel ? 'bg-gradient-to-br from-purple-600 to-fuchsia-600 text-white shadow-lg' : free ? 'bg-fuchsia-500/10 text-fuchsia-700 dark:text-fuchsia-200 hover:bg-fuchsia-500/25' : 'text-slate-300 dark:text-slate-600'} ${ds === today && !sel ? 'ring-1 ring-fuchsia-400/60' : ''}`}>
                          {num(d, bn)}
                        </button>
                      );
                    })}
                  </div>
                  {!loadingDays && !Object.keys(days).length && <p className="mt-3 text-center text-xs text-slate-500">{bn ? 'এই মাসে ফাঁকা সময় নেই — পরের মাস দেখুন।' : 'No free times this month — try the next month.'}</p>}
                </div>

                {date && (
                  <div className="mt-4">
                    <div className="mb-2 flex items-center justify-between text-xs text-slate-500">
                      <span className="font-semibold text-slate-700 dark:text-slate-200">{bn ? 'ফাঁকা সময়' : 'Available times'}</span>
                      <span className="inline-flex items-center gap-1"><Globe2 size={12} />{tz}</span>
                    </div>
                    {loadingSlots ? <div className="flex justify-center py-4"><Loader2 className="animate-spin text-fuchsia-500" /></div> : slots.length ? (
                      <div className="grid grid-cols-3 gap-2">
                        {slots.map(s => (
                          <button key={s} type="button" onClick={() => setSlot(s)} aria-pressed={slot === s}
                            className={`rounded-lg border px-2 py-2 text-xs font-bold transition-all ${slot === s ? 'border-transparent bg-gradient-to-r from-purple-600 to-fuchsia-600 text-white shadow-lg' : 'border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-200 hover:border-fuchsia-400'}`}>
                            {fmtTime(s, tz, bn)}
                          </button>
                        ))}
                      </div>
                    ) : <p className="text-xs text-slate-500">{bn ? 'এই দিনে কোনো সময় খালি নেই।' : 'No times left on this day.'}</p>}
                  </div>
                )}
              </div>

              {/* step 3: details */}
              <form onSubmit={submit} className="lg:col-span-4">
                <div className={label}>{bn ? '৩. আপনার তথ্য' : '3 · Your details'}</div>
                <div className="space-y-3">
                  <div><input required className={inputCls} placeholder={bn ? 'আপনার নাম' : 'Your name'} value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} maxLength={80} /></div>
                  <div><input required type="email" className={inputCls} placeholder={bn ? 'ইমেইল (লিংক এখানে যাবে)' : 'Email (the link is sent here)'} value={form.email} onChange={e => setForm({ ...form, email: e.target.value })} maxLength={120} /></div>
                  <div><input type="tel" required={cfg.requirePhone} className={inputCls} placeholder={bn ? `ফোন / হোয়াটসঅ্যাপ${cfg.requirePhone ? '' : ' (ঐচ্ছিক)'}` : `Phone / WhatsApp${cfg.requirePhone ? '' : ' (optional)'}`} value={form.phone} onChange={e => setForm({ ...form, phone: e.target.value })} maxLength={30} /></div>
                  <div><textarea rows={3} className={inputCls} placeholder={bn ? 'কী নিয়ে কথা বলতে চান? (ঐচ্ছিক)' : 'What would you like to discuss? (optional)'} value={form.notes} onChange={e => setForm({ ...form, notes: e.target.value })} maxLength={1000} /></div>
                </div>

                {slot && type && (
                  <div className="mt-4 rounded-xl bg-fuchsia-500/10 p-3 text-xs text-slate-700 dark:text-slate-200">
                    <div className="font-bold">{type.title[lang]}</div>
                    <div className="mt-0.5">{fmtDate(slot, tz, bn)} · {fmtTime(slot, tz, bn)}</div>
                  </div>
                )}
                {err && <div role="alert" className="mt-3 flex items-start gap-2 rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-600 dark:text-red-300"><XCircle size={14} className="mt-0.5 shrink-0" />{err}</div>}
                <button type="submit" disabled={!slot || busy}
                  className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-purple-600 to-fuchsia-600 px-6 py-3.5 text-sm font-bold text-white shadow-lg shadow-fuchsia-900/30 transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50">
                  {busy ? <Loader2 size={18} className="animate-spin" /> : <CalendarPlus size={18} />}
                  {bn ? 'অ্যাপয়েন্টমেন্ট নিশ্চিত করুন' : 'Confirm appointment'}
                </button>
                <p className="mt-2 text-center text-[12.5px] text-slate-400">{bn ? 'নিশ্চিত হওয়ার সাথে সাথে মিটিং লিংক পাবেন।' : 'You get the meeting link the moment you confirm.'}{type?.price || type?.priceText ? (bn ? ` ফি: ${priceTag(type, true)}।` : ` Fee: ${priceTag(type, false)}.`) : ''}</p>
              </form>
            </div>
          </div>
        )}
    </Wrap>
  );
};

/* ---------- manage page: #booking/<token> ---------- */
export const BookingPage = ({ token, lang, exit }: { token: string; lang: Lang; exit: () => void }) => {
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
        <button onClick={exit} className="mb-8 inline-flex items-center gap-2 text-xs font-bold text-fuchsia-300 hover:underline"><ChevronLeft size={14} />{bn ? 'হোমে ফিরুন' : 'Back to site'}</button>
        {state === 'loading' && <div className="flex justify-center py-20"><Loader2 className="animate-spin text-fuchsia-400" size={30} /></div>}
        {state === 'missing' && <div className="rounded-2xl border border-white/10 bg-white/5 p-8 text-center"><XCircle className="mx-auto text-red-400" size={32} /><p className="mt-3 text-sm">{bn ? 'এই অ্যাপয়েন্টমেন্ট পাওয়া যায়নি।' : 'We could not find this appointment.'}</p></div>}
        {state === 'ok' && b && (
          <div className="rounded-3xl border border-fuchsia-500/20 bg-[#12042b]/80 p-6 shadow-2xl shadow-fuchsia-900/30 sm:p-8">
            <span className={`inline-flex rounded-full px-3 py-1 text-[13px] font-bold uppercase tracking-widest ${b.status === 'confirmed' ? 'bg-emerald-500/15 text-emerald-300' : 'bg-red-500/15 text-red-300'}`}>
              {b.status === 'confirmed' ? (bn ? 'নিশ্চিত' : 'Confirmed') : (bn ? 'বাতিল' : 'Cancelled')}
            </span>
            <h1 className="mt-3 font-display text-2xl font-bold text-white">{b.typeTitle[lang]}</h1>
            <p className="text-sm text-slate-400">{bn ? 'নাম:' : 'For'} {b.name}</p>
            <div className="mt-5 grid gap-2 text-sm text-slate-300">
              <div className="flex items-center gap-2"><CalendarDays size={16} className="text-fuchsia-400" />{fmtDate(b.start, tz, bn)}</div>
              <div className="flex items-center gap-2"><Clock size={16} className="text-fuchsia-400" />{fmtTime(b.start, tz, bn)} – {fmtTime(b.end, tz, bn)} <span className="text-xs text-slate-500">({tz})</span></div>
              <div className="flex items-center gap-2"><Video size={16} className="text-fuchsia-400" />{providerLabel(b.meeting.provider, bn)}</div>
            </div>
            {b.status === 'confirmed' && !over && (
              <>
                <a href={b.meeting.joinUrl} target="_blank" rel="noreferrer" className="mt-6 flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-purple-600 to-fuchsia-600 px-5 py-3.5 text-sm font-bold text-white shadow-lg shadow-fuchsia-900/30 hover:brightness-110"><Video size={18} />{bn ? 'মিটিংয়ে জয়েন করুন' : 'Join the meeting'}</a>
                <div className="mt-3 flex flex-wrap gap-2">
                  <a href={`/api/appointments?action=ics&token=${token}`} className="inline-flex items-center gap-2 rounded-lg border border-white/10 px-3 py-2 text-xs font-bold text-slate-300 hover:border-fuchsia-400"><CalendarPlus size={14} />{bn ? 'ক্যালেন্ডারে যোগ' : 'Add to calendar'}</a>
                  {!confirm ? <button onClick={() => setConfirm(true)} className="inline-flex items-center gap-2 rounded-lg border border-red-500/30 px-3 py-2 text-xs font-bold text-red-300 hover:bg-red-500/10">{bn ? 'অ্যাপয়েন্টমেন্ট বাতিল' : 'Cancel appointment'}</button> : (
                    <span className="inline-flex items-center gap-2 text-xs">
                      <span className="text-slate-400">{bn ? 'নিশ্চিত?' : 'Sure?'}</span>
                      <button disabled={busy} onClick={cancel} className="rounded-lg bg-red-500 px-3 py-2 font-bold text-white disabled:opacity-60">{busy ? '…' : (bn ? 'হ্যাঁ, বাতিল করুন' : 'Yes, cancel')}</button>
                      <button onClick={() => setConfirm(false)} className="rounded-lg border border-white/10 px-3 py-2 font-bold text-slate-300">{bn ? 'না' : 'No'}</button>
                    </span>
                  )}
                </div>
              </>
            )}
            {over && b.status === 'confirmed' && <p className="mt-5 text-xs text-slate-500">{bn ? 'এই সেশনের সময় শেষ হয়েছে।' : 'This session has ended.'}</p>}
          </div>
        )}
      </div>
    </div>
  );
};
