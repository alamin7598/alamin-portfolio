import React from 'react';
import { MessageCircle } from 'lucide-react';
import { currencyOf, money, type BillingConfig } from '../../../shared/billing';
import { currenciesOf, type PerCurrency } from '../../../shared/money';
import { roleName, type AssignmentStatus, type MemberStatus, type PayType, type Role, type SourceKind } from '../../../shared/team';
import { dateLocale, useT, type T } from '../i18n';

/** Dashboard → Team pages (members, assignments, pay & payouts): shared bits. */
export type Flash = (k: 'ok' | 'err', t: string) => void;

export const STATUS_TONE: Record<MemberStatus, 'green' | 'amber' | 'slate'> = { active: 'green', paused: 'amber', left: 'slate' };
export const memberStatusLabel = (t: T, s: MemberStatus) => (s === 'active' ? t('Active') : s === 'paused' ? t('Paused') : t('Left'));

export const TASK_TONE: Record<AssignmentStatus, 'fuchsia' | 'amber' | 'green' | 'slate'> = { assigned: 'fuchsia', in_progress: 'amber', done: 'green', cancelled: 'slate' };
export const taskStatusLabel = (t: T, s: AssignmentStatus) =>
  s === 'assigned' ? t('Assigned') : s === 'in_progress' ? t('In progress') : s === 'done' ? t('Done') : t('Cancelled');

export const sourceLabel = (t: T, k: SourceKind) =>
  k === 'job' ? t('Job') : k === 'amc' ? t('AMC visit') : k === 'program' ? t('Program') : k === 'class' ? t('Class') : k === 'event' ? t('Event') : t('Other');

export const payTypeLabel = (t: T, p: PayType) =>
  p === 'salary' ? t('Monthly salary') : p === 'task' ? t('Per task') : p === 'hourly' ? t('Per hour') : t('Commission (% of an invoice)');

export const roleLabel = (roles: Role[], role: string, t: T) => (role ? roleName(roles, role, t.lang) : '');

export const fmtMoney = (minor: number, code: string, cfg?: BillingConfig | null) => money(minor, currencyOf(code, cfg?.currencies));
/** Amounts per currency on one line ("৳1,000.00 · $20.00"), never added together. */
export const perCur = (m: PerCurrency | undefined, cfg?: BillingConfig | null, main = 'BDT', empty = '—') =>
  currenciesOf(m || {}, main).map(c => fmtMoney(m![c], c, cfg)).join(' · ') || empty;

export const fmtDay = (ymd?: string) => (ymd ? new Intl.DateTimeFormat(dateLocale(), { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${ymd.slice(0, 10)}T00:00:00Z`)) : '—');
export const fmtMonth = (ym: string) => new Intl.DateTimeFormat(dateLocale(), { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${ym}-01T00:00:00Z`));
export const shiftMonth = (ym: string, d: number) => { const [y, m] = ym.split('-').map(Number); return new Date(Date.UTC(y, m - 1 + d, 1)).toISOString().slice(0, 7); };
export const localToday = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

/** Round photo or initials. */
export const Avatar = ({ name, photo, size = 40 }: { name: string; photo?: string; size?: number }) => {
  const ini = name.trim().split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]).join('').toUpperCase() || '?';
  return (
    <span style={{ width: size, height: size }} className="flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-gradient-to-br from-purple-600 to-fuchsia-600 text-sm font-bold text-white">
      {photo ? <img src={photo} alt="" className="h-full w-full object-cover" /> : ini}
    </span>
  );
};

/** Green WhatsApp chat button (click-to-chat; needs nothing set up). */
export const WaButton = ({ href, label, compact }: { href: string; label: string; compact?: boolean }) => {
  const t = useT();
  if (!href) return null;
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" aria-label={label}
      className={`inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full bg-emerald-500/12 px-3 text-xs font-bold text-emerald-700 ring-1 ring-inset ring-emerald-500/30 hover:bg-emerald-500/20 dark:text-emerald-300 ${compact ? '!w-9 justify-center !px-0' : ''}`}>
      <MessageCircle size={15} />{!compact && t('WhatsApp')}
    </a>
  );
};

/** Tabs with counts (status filters). */
export const Tabs = <K extends string>({ items, value, onChange, label }: { items: { id: K; label: string; count?: number; alert?: boolean }[]; value: K; onChange: (k: K) => void; label: string }) => (
  <div role="tablist" aria-label={label} className="flex flex-wrap gap-1">
    {items.map(x => (
      <button key={x.id} type="button" role="tab" aria-selected={value === x.id} onClick={() => onChange(x.id)}
        className={`rounded-full px-3 py-1.5 text-xs font-bold transition ${value === x.id ? 'bg-fuchsia-500/15 text-fuchsia-700 ring-1 ring-inset ring-fuchsia-500/30 dark:text-fuchsia-200' : 'text-a-muted hover:bg-a-hover hover:text-a-ink'}`}>
        {x.label}{x.count !== undefined && <span className={`ms-1.5 tabular-nums ${x.alert ? 'text-rose-600' : 'opacity-70'}`}>{x.count}</span>}
      </button>
    ))}
  </div>
);

/** Side panel for an editor (full screen on phones). */
export const Drawer = ({ title, onClose, children, footer }: { title: string; onClose: () => void; children: React.ReactNode; footer?: React.ReactNode }) => {
  const t = useT();
  const ref = React.useRef<HTMLDivElement>(null);
  React.useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', k);
    const o = document.body.style.overflow; document.body.style.overflow = 'hidden';
    ref.current?.querySelector<HTMLElement>('input, select, textarea')?.focus({ preventScroll: true });
    return () => { window.removeEventListener('keydown', k); document.body.style.overflow = o; };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="fixed inset-0 z-[300] flex justify-end bg-black/40 backdrop-blur-[2px]" onMouseDown={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div ref={ref} role="dialog" aria-modal="true" aria-label={title} className="flex h-full w-full max-w-2xl flex-col bg-a-page shadow-2xl sm:rounded-s-2xl">
        <header className="flex items-center justify-between gap-3 border-b border-a-line px-5 py-4">
          <h2 className="truncate font-display text-lg font-bold text-a-ink">{title}</h2>
          <button type="button" onClick={onClose} aria-label={t('Close')} className="flex h-10 w-10 items-center justify-center rounded-lg text-a-muted hover:bg-a-hover hover:text-a-ink">✕</button>
        </header>
        <div className="flex-1 space-y-5 overflow-y-auto p-5">{children}</div>
        {footer && <footer className="flex flex-wrap items-center gap-2 border-t border-a-line px-5 py-3">{footer}</footer>}
      </div>
    </div>
  );
};
