import React, { useState } from 'react';
import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react';
import { btnGhost, input, label } from './editors';

export { input, label, btnGhost, btnPrimary, btn } from './editors';

export const Card = ({ title, hint, action, children, className = '' }: { title?: React.ReactNode; hint?: React.ReactNode; action?: React.ReactNode; children: React.ReactNode; className?: string }) => (
  <section className={`rounded-2xl border border-white/10 bg-[#0d0436]/70 p-5 sm:p-6 ${className}`}>
    {(title || action) && (
      <header className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          {title && <h3 className="font-display text-base font-bold text-white">{title}</h3>}
          {hint && <p className="mt-1 text-xs leading-relaxed text-slate-400">{hint}</p>}
        </div>
        {action}
      </header>
    )}
    {children}
  </section>
);

export const PageHead = ({ title, sub, action }: { title: string; sub?: string; action?: React.ReactNode }) => (
  <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
    <div>
      <h2 className="font-display text-2xl font-bold text-white">{title}</h2>
      {sub && <p className="mt-1 max-w-2xl text-sm text-slate-400">{sub}</p>}
    </div>
    {action}
  </div>
);

export const Field = ({ label: l, children, hint, className = '' }: { label: string; children: React.ReactNode; hint?: string; className?: string }) => (
  <div className={className}>
    <label className={label}>{l}</label>
    {children}
    {hint && <p className="mt-1 text-[0.75rem] text-slate-500">{hint}</p>}
  </div>
);

export const Toggle = ({ checked, onChange, children }: { checked: boolean; onChange: (v: boolean) => void; children?: React.ReactNode }) => (
  <label className="inline-flex cursor-pointer items-center gap-3 text-sm text-slate-200">
    <button type="button" role="switch" aria-checked={checked} onClick={() => onChange(!checked)}
      className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${checked ? 'bg-gradient-to-r from-purple-600 to-fuchsia-600' : 'bg-slate-700'}`}>
      <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white transition-all ${checked ? 'left-[22px]' : 'left-0.5'}`} />
    </button>
    {children}
  </label>
);

export const Pill = ({ tone = 'slate', children }: { tone?: 'slate' | 'green' | 'red' | 'amber' | 'fuchsia'; children: React.ReactNode }) => {
  const t = { slate: 'bg-white/10 text-slate-300', green: 'bg-emerald-500/15 text-emerald-300', red: 'bg-red-500/15 text-red-300', amber: 'bg-amber-500/15 text-amber-300', fuchsia: 'bg-fuchsia-500/15 text-fuchsia-300' }[tone];
  return <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[0.72rem] font-bold uppercase tracking-wider ${t}`}>{children}</span>;
};

export const Stat = ({ icon, label: l, value, sub }: { icon: React.ReactNode; label: string; value: React.ReactNode; sub?: string }) => (
  <div className="rounded-2xl border border-white/10 bg-gradient-to-br from-[#1a0a45]/80 to-[#0d0436]/80 p-4">
    <div className="flex items-center justify-between text-slate-400">{icon}<span className="text-[0.72rem] font-bold uppercase tracking-widest">{l}</span></div>
    <div className="mt-3 font-display text-3xl font-bold text-white">{value}</div>
    {sub && <div className="mt-0.5 text-xs text-slate-500">{sub}</div>}
  </div>
);

export const Empty = ({ children }: { children: React.ReactNode }) => (
  <div className="rounded-xl border border-dashed border-white/15 p-8 text-center text-sm text-slate-400">{children}</div>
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
        <El {...(rows ? { rows } : {})} className={input} placeholder="English" value={v.en} onChange={(e: React.ChangeEvent<any>) => onChange({ ...v, en: e.target.value })} />
        <El {...(rows ? { rows } : {})} className={input} placeholder="বাংলা" value={v.bn} onChange={(e: React.ChangeEvent<any>) => onChange({ ...v, bn: e.target.value })} />
        <El {...(rows ? { rows } : {})} dir="rtl" lang="ar" className={input} placeholder="العربية (اختياري — يُترجم تلقائيًا إن تُرك فارغًا)" value={v.ar || ''} onChange={(e: React.ChangeEvent<any>) => onChange({ ...v, ar: e.target.value })} />
      </div>
    </div>
  );
};

type BiList = { en: string[]; bn: string[]; ar?: string[] };
/** One item per line, per language. */
export const BiLines = ({ label: l, value, onChange }: { label: string; value: BiList; onChange: (v: BiList) => void }) => {
  const lines = (s: string) => s.split('\n');
  return (
    <div>
      <label className={label}>{l} <span className="normal-case tracking-normal text-slate-500">— one per line</span></label>
      <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
        <textarea rows={3} className={input} placeholder="English" value={value.en.join('\n')} onChange={e => onChange({ ...value, en: lines(e.target.value) })} />
        <textarea rows={3} className={input} placeholder="বাংলা" value={value.bn.join('\n')} onChange={e => onChange({ ...value, bn: lines(e.target.value) })} />
        <textarea rows={3} dir="rtl" lang="ar" className={input} placeholder="العربية (اختياري)" value={(value.ar || []).join('\n')} onChange={e => onChange({ ...value, ar: lines(e.target.value) })} />
      </div>
    </div>
  );
};

/** Reorderable list with add / remove. */
export function ListEditor<T>({ items, onChange, render, blank, addLabel = 'Add item', title }: {
  items: T[]; onChange: (v: T[]) => void; render: (item: T, set: (v: T) => void, i: number) => React.ReactNode; blank: () => T; addLabel?: string; title?: (item: T, i: number) => string;
}) {
  const [open, setOpen] = useState<number | null>(null);
  const move = (i: number, d: number) => { const j = i + d; if (j < 0 || j >= items.length) return; const c = [...items]; [c[i], c[j]] = [c[j], c[i]]; onChange(c); setOpen(j); };
  return (
    <div className="space-y-3">
      {items.map((it, i) => (
        <div key={i} className="rounded-xl border border-white/10 bg-[#090226]/70">
          <div className="flex items-center gap-2 px-3 py-2">
            <button type="button" onClick={() => setOpen(open === i ? null : i)} className="min-w-0 flex-1 truncate text-left text-sm font-semibold text-slate-100">
              <span className="mr-2 text-xs text-slate-500">{i + 1}.</span>{title?.(it, i) || `Item ${i + 1}`}
            </button>
            <button type="button" aria-label="Move up" onClick={() => move(i, -1)} className="rounded p-1.5 text-slate-400 hover:bg-white/10 hover:text-white"><ArrowUp size={14} /></button>
            <button type="button" aria-label="Move down" onClick={() => move(i, 1)} className="rounded p-1.5 text-slate-400 hover:bg-white/10 hover:text-white"><ArrowDown size={14} /></button>
            <button type="button" aria-label="Delete" onClick={() => { if (confirm('Delete this item?')) { onChange(items.filter((_, k) => k !== i)); setOpen(null); } }} className="rounded p-1.5 text-red-400 hover:bg-red-500/10"><Trash2 size={14} /></button>
          </div>
          {open === i && <div className="space-y-4 border-t border-white/10 p-4">{render(it, v => onChange(items.map((x, k) => (k === i ? v : x))), i)}</div>}
        </div>
      ))}
      <button type="button" className={btnGhost} onClick={() => { onChange([...items, blank()]); setOpen(items.length); }}><Plus size={14} />{addLabel}</button>
    </div>
  );
}
