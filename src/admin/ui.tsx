import React, { createContext, useContext, useEffect, useId, useState } from 'react';
import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react';
import { btnGhost, input, label } from './editors';
import { useT } from './i18n';

export { input, label, btnGhost, btnPrimary, btn } from './editors';

const SHADOW = 'shadow-[var(--a-shadow)]';

export const Card = ({ title, hint, action, children, className = '' }: { title?: React.ReactNode; hint?: React.ReactNode; action?: React.ReactNode; children: React.ReactNode; className?: string }) => (
  <section className={`rounded-2xl border border-a-line bg-a-surface p-5 sm:p-6 ${SHADOW} ${className}`}>
    {(title || action) && (
      <header className="mb-5 flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          {title && <h3 className="font-display text-lg font-bold tracking-tight text-a-ink">{title}</h3>}
          {hint && <p className="mt-1 max-w-3xl text-sm leading-relaxed text-a-muted">{hint}</p>}
        </div>
        {action}
      </header>
    )}
    {children}
  </section>
);

/**
 * True inside a Settings tab (src/admin/settingsHub.tsx): the tab already has its own header, so a page shown there
 * keeps only its buttons, not its big title.
 */
export const EmbedCtx = createContext(false);

export const PageHead = ({ title, sub, action, eyebrow }: { title: string; sub?: string; action?: React.ReactNode; eyebrow?: string }) => (
  useContext(EmbedCtx) ? (action ? <div className="mb-4 flex flex-wrap justify-end gap-2">{action}</div> : null) :
  <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
    <div className="min-w-0">
      {eyebrow && <div className="mb-1 text-[0.7rem] font-bold uppercase tracking-[0.14em] text-fuchsia-600">{eyebrow}</div>}
      {/* On phones the top bar already shows the page name: the big title is only for wider screens */}
      <h2 className="hidden font-display text-2xl font-extrabold tracking-tight text-a-ink sm:text-3xl lg:block">{title}</h2>
      {sub && <p className="mt-1.5 max-w-2xl text-[0.95rem] text-a-muted">{sub}</p>}
    </div>
    {action && <div className="flex flex-wrap gap-2">{action}</div>}
  </div>
);

/**
 * A labelled form field. A single native input/select/textarea is linked to its label (screen readers announce it,
 * tapping the label focuses it); anything richer becomes a labelled group. The hint is announced as its description.
 */
export const Field = ({ label: l, children, hint, className = '' }: { label: string; children: React.ReactNode; hint?: string; className?: string }) => {
  const id = useId();
  const native = React.isValidElement(children) && typeof children.type === 'string' && ['input', 'select', 'textarea'].includes(children.type);
  const own = native ? ((children as React.ReactElement<any>).props.id as string | undefined) : undefined;
  const inputId = own || `${id}-in`;
  return (
    <div className={className} {...(native ? {} : { role: 'group', 'aria-labelledby': `${id}-l` })}>
      <label id={`${id}-l`} className={label} {...(native ? { htmlFor: inputId } : {})}>{l}</label>
      {native ? React.cloneElement(children as React.ReactElement<any>, { id: inputId, ...(hint ? { 'aria-describedby': `${id}-h` } : {}) }) : children}
      {hint && <p id={`${id}-h`} className="mt-1.5 text-[0.8rem] leading-snug text-a-faint">{hint}</p>}
    </div>
  );
};

export const Toggle = ({ checked, onChange, children }: { checked: boolean; onChange: (v: boolean) => void; children?: React.ReactNode }) => (
  <label className="inline-flex cursor-pointer items-center gap-3 text-[0.95rem] text-a-ink-2">
    <button type="button" role="switch" aria-checked={checked} onClick={() => onChange(!checked)}
      className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${checked ? 'bg-gradient-to-r from-purple-600 to-fuchsia-600' : 'bg-a-track'}`}>
      <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${checked ? 'left-[22px]' : 'left-0.5'}`} />
    </button>
    {children}
  </label>
);

/** Status pill: tinted background with a hairline ring (never a solid fill). */
export const Pill = ({ tone = 'slate', children }: { tone?: 'slate' | 'green' | 'red' | 'amber' | 'fuchsia'; children: React.ReactNode }) => {
  const t = {
    slate: 'bg-a-hover text-a-muted ring-a-line',
    green: 'bg-emerald-500/10 text-emerald-600 ring-emerald-500/25',
    red: 'bg-rose-500/10 text-rose-600 ring-rose-500/25',
    amber: 'bg-amber-500/10 text-amber-700 ring-amber-500/25',
    fuchsia: 'bg-fuchsia-500/10 text-fuchsia-600 ring-fuchsia-500/25',
  }[tone];
  return <span className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-bold ring-1 ring-inset ${t}`}>{children}</span>;
};

const ACCENT = {
  purple: 'bg-purple-500/10 text-purple-600', fuchsia: 'bg-fuchsia-500/10 text-fuchsia-600', green: 'bg-emerald-500/10 text-emerald-600',
  amber: 'bg-amber-500/10 text-amber-600', sky: 'bg-sky-500/10 text-sky-600', rose: 'bg-rose-500/10 text-rose-600',
};

/** KPI tile: label with a tinted icon chip, a big number, a hint; the whole tile can be a button. */
export const Stat = ({ icon, label: l, value, sub, accent = 'purple', onClick, alert }: { icon: React.ReactNode; label: string; value: React.ReactNode; sub?: React.ReactNode; accent?: keyof typeof ACCENT; onClick?: () => void; alert?: boolean }) => {
  const Tag = onClick ? 'button' : 'div';
  return (
    <Tag onClick={onClick} className={`relative block w-full overflow-hidden rounded-2xl border bg-a-surface px-4 py-3.5 text-left sm:px-5 sm:py-4 ${SHADOW} ${alert ? 'border-rose-400/40' : 'border-a-line'} ${onClick ? 'transition hover:-translate-y-0.5 hover:border-fuchsia-400/50' : ''}`}>
      {alert && <span className="absolute inset-y-0 left-0 w-1 bg-rose-500" />}
      <div className="flex items-start justify-between gap-2">
        <span className="text-sm font-semibold text-a-muted">{l}</span>
        <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${ACCENT[accent]}`}>{icon}</span>
      </div>
      <div className="-mt-1 font-display text-[clamp(1.3rem,4.6vw,1.75rem)] font-extrabold tracking-tight text-a-ink tabular-nums">{value}</div>
      {sub && <div className="mt-0.5 truncate text-xs text-a-faint sm:text-sm">{sub}</div>}
    </Tag>
  );
};

export const Empty = ({ children }: { children: React.ReactNode }) => (
  <div className="rounded-2xl border border-dashed border-a-input-line p-8 text-center text-[0.95rem] text-a-muted">{children}</div>
);

/* ---------- bilingual inputs ---------- */
export type Bi = { en: string; bn: string; ar?: string };
export const BiField = ({ label: l, value, onChange, rows }: { label: string; value: Bi; onChange: (v: Bi) => void; rows?: number }) => {
  const El = rows ? 'textarea' : 'input';
  const v = value || { en: '', bn: '' };
  return (
    <div>
      <label className={label}>{l}</label>
      <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
        <El {...(rows ? { rows } : {})} aria-label={`${l} — English`} className={input} placeholder="English" value={v.en} onChange={(e: React.ChangeEvent<any>) => onChange({ ...v, en: e.target.value })} />
        <El {...(rows ? { rows } : {})} aria-label={`${l} — বাংলা`} className={input} placeholder="বাংলা" value={v.bn} onChange={(e: React.ChangeEvent<any>) => onChange({ ...v, bn: e.target.value })} />
        <El {...(rows ? { rows } : {})} aria-label={`${l} — العربية`} dir="rtl" lang="ar" className={input} placeholder="العربية (إن تُركت فارغة يظهر النص الإنجليزي)" value={v.ar || ''} onChange={(e: React.ChangeEvent<any>) => onChange({ ...v, ar: e.target.value })} />
      </div>
    </div>
  );
};

type BiList = { en: string[]; bn: string[]; ar?: string[] };
/** One item per line, per language. */
export const BiLines = ({ label: l, value, onChange }: { label: string; value: BiList; onChange: (v: BiList) => void }) => {
  const t = useT();
  const lines = (s: string) => s.split('\n');
  return (
    <div>
      <label className={label}>{l} <span className="normal-case tracking-normal text-a-faint">— {t('one per line')}</span></label>
      <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
        <textarea rows={3} aria-label={`${l} — English`} className={input} placeholder="English" value={value.en.join('\n')} onChange={e => onChange({ ...value, en: lines(e.target.value) })} />
        <textarea rows={3} aria-label={`${l} — বাংলা`} className={input} placeholder="বাংলা" value={value.bn.join('\n')} onChange={e => onChange({ ...value, bn: lines(e.target.value) })} />
        <textarea rows={3} aria-label={`${l} — العربية`} dir="rtl" lang="ar" className={input} placeholder="العربية (اختياري)" value={(value.ar || []).join('\n')} onChange={e => onChange({ ...value, ar: lines(e.target.value) })} />
      </div>
    </div>
  );
};

/** Reorderable list with add / remove. */
export function ListEditor<T>({ items, onChange, render, blank, addLabel, title }: {
  items: T[]; onChange: (v: T[]) => void; render: (item: T, set: (v: T) => void, i: number) => React.ReactNode; blank: () => T; addLabel?: string; title?: (item: T, i: number) => string;
}) {
  const t = useT();
  const [open, setOpen] = useState<number | null>(null);
  const move = (i: number, d: number) => { const j = i + d; if (j < 0 || j >= items.length) return; const c = [...items]; [c[i], c[j]] = [c[j], c[i]]; onChange(c); setOpen(j); };
  return (
    <div className="space-y-3">
      {items.map((it, i) => (
        <div key={i} className="rounded-xl border border-a-line bg-a-surface">
          <div className="flex items-center gap-2 px-3 py-2">
            <button type="button" onClick={() => setOpen(open === i ? null : i)} className="min-w-0 flex-1 truncate text-left text-sm font-semibold text-a-ink-2">
              <span className="mr-2 text-xs text-a-faint">{i + 1}.</span>{title?.(it, i) || t('Item {n}', { n: i + 1 })}
            </button>
            <button type="button" aria-label={t('Move up')} onClick={() => move(i, -1)} className="flex h-10 w-10 items-center justify-center rounded-lg text-a-muted hover:bg-a-hover hover:text-a-ink"><ArrowUp size={14} /></button>
            <button type="button" aria-label={t('Move down')} onClick={() => move(i, 1)} className="flex h-10 w-10 items-center justify-center rounded-lg text-a-muted hover:bg-a-hover hover:text-a-ink"><ArrowDown size={14} /></button>
            <button type="button" aria-label={t('Delete')} onClick={() => { if (confirm(t('Delete this item?'))) { onChange(items.filter((_, k) => k !== i)); setOpen(null); } }} className="flex h-10 w-10 items-center justify-center rounded-lg text-red-400 hover:bg-red-500/10"><Trash2 size={14} /></button>
          </div>
          {open === i && <div className="space-y-4 border-t border-a-line p-4">{render(it, v => onChange(items.map((x, k) => (k === i ? v : x))), i)}</div>}
        </div>
      ))}
      <button type="button" className={btnGhost} onClick={() => { onChange([...items, blank()]); setOpen(items.length); }}><Plus size={14} />{addLabel ?? t('Add item')}</button>
    </div>
  );
}

/**
 * For a drawer or modal while it is open: Escape closes it, the page behind does not scroll, and focus moves
 * into it (to the first field or button) and back to where it was when it closes.
 */
export const useDialog = (open: boolean, onClose: () => void, ref?: React.RefObject<HTMLElement | null>) => {
  useEffect(() => {
    if (!open) return;
    const before = document.activeElement as HTMLElement | null;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); onClose(); } };
    window.addEventListener('keydown', onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const el = ref?.current?.querySelector<HTMLElement>('input, select, textarea, button, [href], [tabindex]:not([tabindex="-1"])');
    el?.focus({ preventScroll: true });
    return () => { window.removeEventListener('keydown', onKey); document.body.style.overflow = overflow; before?.focus?.({ preventScroll: true }); };
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
};
