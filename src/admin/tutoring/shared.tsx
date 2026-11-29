import React, { useEffect, useRef } from 'react';
import { Mail, MessageCircle, Phone, X } from 'lucide-react';
import { useDialog } from '../ui';
import { useT, dateLocale, type T } from '../i18n';
import { DEFAULT_CURRENCIES, currencyOf, money as fmtMoney } from '../../../shared/billing';
import { waDigits } from '../../../shared/whatsapp';
import type { SiteDocT } from '../pages';
import type { AttStatus, EnquiryStatus, L3, RegStatus, StudentState } from '../../../shared/tutoring';

/** Props every Tutoring page gets from the dashboard (the same as the other pages). */
export type Flash = (k: 'ok' | 'err', t: string) => void;
export type PageProps = { doc: SiteDocT; update: (patch: Partial<SiteDocT>) => void; flash: Flash; go?: (page: string) => void };

export const CURRENCIES = DEFAULT_CURRENCIES.map(c => c.code);
export const money = (minor: number, code: string) => fmtMoney(minor, currencyOf(code));
export const tx3 = (b: Partial<L3> | undefined, l: 'en' | 'bn' | 'ar') => (b ? (b[l] || '').trim() || b.en || b.bn || b.ar || '' : '');

export const fmtDay = (ymd: string) => (ymd ? new Intl.DateTimeFormat(dateLocale(), { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${ymd.slice(0, 10)}T00:00:00Z`)) : '—');
export const fmtWhen = (iso: string, tz?: string) => {
  if (!iso) return '—';
  try { return new Intl.DateTimeFormat(dateLocale(), { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', ...(tz ? { timeZone: tz } : {}) }).format(new Date(iso)); } catch { return iso; }
};
export const fmtTime = (iso: string, tz?: string) => { try { return new Intl.DateTimeFormat(dateLocale(), { hour: 'numeric', minute: '2-digit', ...(tz ? { timeZone: tz } : {}) }).format(new Date(iso)); } catch { return ''; } };
export const monthLabel = (ym: string) => new Intl.DateTimeFormat(dateLocale(), { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${ym}-01T00:00:00Z`));
export const dayNames = (t: T) => [t('Sunday'), t('Monday'), t('Tuesday'), t('Wednesday'), t('Thursday'), t('Friday'), t('Saturday')];
export const shortDay = (i: number) => new Intl.DateTimeFormat(dateLocale(), { weekday: 'short', timeZone: 'UTC' }).format(new Date(Date.UTC(2026, 0, 4 + i)));

/** WhatsApp click-to-chat (needs nothing set up). */
export const waLink = (phone: string, text = '') => { const n = waDigits(phone); return n ? `https://wa.me/${n}${text ? `?text=${encodeURIComponent(text)}` : ''}` : ''; };

/** Quick contact buttons: WhatsApp (with a ready message), call and email. */
export const ContactButtons = ({ phone, email, text }: { phone?: string; email?: string; text?: string }) => {
  const t = useT();
  const wa = phone ? waLink(phone, text) : '';
  const cls = 'grid h-9 w-9 place-items-center rounded-lg hover:bg-a-hover';
  return (
    <span className="flex shrink-0 items-center">
      {wa && <a className={`${cls} text-emerald-600`} href={wa} target="_blank" rel="noreferrer" aria-label="WhatsApp" title="WhatsApp"><MessageCircle size={16} /></a>}
      {phone && <a className={`${cls} text-sky-600`} href={`tel:${phone.replace(/[^\d+]/g, '')}`} aria-label={t('Call')} title={t('Call')}><Phone size={15} /></a>}
      {email && <a className={`${cls} text-a-ink-2`} href={`mailto:${email}`} aria-label={t('Email')} title={t('Email')}><Mail size={15} /></a>}
    </span>
  );
};

/** A centred dialog (a sheet on phones): Escape and the backdrop close it. */
export const Modal = ({ title, onClose, children, wide }: { title: React.ReactNode; onClose: () => void; children: React.ReactNode; wide?: boolean }) => {
  const t = useT();
  const ref = useRef<HTMLDivElement>(null);
  useDialog(true, onClose, ref);
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 backdrop-blur-sm sm:items-center sm:p-4" onMouseDown={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div ref={ref} role="dialog" aria-modal="true" className={`max-h-[92vh] w-full overflow-y-auto rounded-t-2xl border border-a-line bg-a-surface p-5 shadow-2xl sm:rounded-2xl sm:p-6 ${wide ? 'sm:max-w-3xl' : 'sm:max-w-lg'}`}>
        <div className="mb-4 flex items-start justify-between gap-3">
          <h3 className="font-display text-lg font-bold text-a-ink">{title}</h3>
          <button className="grid h-9 w-9 place-items-center rounded-lg text-a-muted hover:bg-a-hover" aria-label={t('Close')} onClick={onClose}><X size={16} /></button>
        </div>
        {children}
      </div>
    </div>
  );
};

/** Filter chips with counts. */
export function Chips<K extends string>({ value, onChange, items }: { value: K; onChange: (k: K) => void; items: { id: K; label: string; n?: number }[] }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {items.map(x => (
        <button key={x.id} onClick={() => onChange(x.id)} className={`rounded-full px-3.5 py-1.5 text-xs font-bold transition ${value === x.id ? 'bg-fuchsia-500/15 text-fuchsia-700 ring-1 ring-inset ring-fuchsia-500/30 dark:text-fuchsia-200' : 'bg-a-soft text-a-muted hover:text-a-ink'}`}>
          {x.label}{x.n !== undefined && <span className="ms-1 opacity-70">{x.n}</span>}
        </button>
      ))}
    </div>
  );
}

export const downloadText = (name: string, text: string, mime = 'text/csv;charset=utf-8') => {
  const url = URL.createObjectURL(new Blob([text], { type: mime }));
  const a = document.createElement('a');
  a.href = url; a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
};

/** Plans & courses from the Teaching page (names, monthly price). */
export const plansOf = (doc: SiteDocT) => [
  ...doc.content.teaching.plans.map(p => ({ name: p.name, price: p.price, kind: 'plan' as const })),
  ...doc.content.teaching.courses.map(c => ({ name: c.name, price: 0, kind: 'course' as const })),
].filter(p => p.name);

/* ---------- labels (stored values stay English) ---------- */
export const enquiryStatusLabel = (t: T, s: EnquiryStatus) =>
  s === 'new' ? t('New') : s === 'contacted' ? t('Contacted') : s === 'trial_done' ? t('Trial done') : s === 'enrolled' ? t('Enrolled') : t('Not interested');
export const enquiryTone = (s: EnquiryStatus) => (s === 'new' ? 'amber' : s === 'contacted' ? 'fuchsia' : s === 'trial_done' ? 'slate' : s === 'enrolled' ? 'green' : 'red') as 'amber' | 'fuchsia' | 'slate' | 'green' | 'red';
export const sourceLabel = (t: T, s: string) => (s === 'trial' ? t('Trial booking') : s === 'program' ? t('Program') : t('Contact'));
export const studentStateLabel = (t: T, s: StudentState | 'prospect') => (s === 'active' ? t('Active') : s === 'paused' ? t('Paused') : s === 'left' ? t('Left') : t('Not enrolled yet'));
export const regStatusLabel = (t: T, s: RegStatus) => (s === 'confirmed' ? t('Confirmed') : s === 'pending_payment' ? t('Awaiting payment') : s === 'waitlist' ? t('Waitlist') : t('Cancelled'));
export const regTone = (s: RegStatus) => (s === 'confirmed' ? 'green' : s === 'pending_payment' ? 'amber' : s === 'waitlist' ? 'fuchsia' : 'red') as 'green' | 'amber' | 'fuchsia' | 'red';
export const attLabel = (t: T, s: AttStatus) => (s === 'present' ? t('Present') : s === 'late' ? t('Late') : s === 'absent' ? t('Absent') : t('Excused'));
export const ATT_STYLE: Record<AttStatus, string> = {
  present: 'bg-emerald-500 text-white', late: 'bg-amber-500 text-white', absent: 'bg-rose-500 text-white', excused: 'bg-slate-400 text-white',
};

/** Runs `fn` once on mount (and when `deps` change), ignoring the result of a stale run. */
export const useLoad = (fn: () => Promise<void>, deps: unknown[]) => {
  useEffect(() => { void fn(); }, deps); // eslint-disable-line react-hooks/exhaustive-deps
};
