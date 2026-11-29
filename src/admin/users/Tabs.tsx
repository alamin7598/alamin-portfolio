import React from 'react';

/** Filter tabs with counts (the dashboard's light / dark themes, not the website's). */
export const Tabs = <K extends string>({ items, value, onChange, label }: { items: { id: K; label: string; count?: number; alert?: boolean }[]; value: K; onChange: (k: K) => void; label: string }) => (
  <div role="tablist" aria-label={label} className="flex flex-wrap gap-1">
    {items.map(x => (
      <button key={x.id} type="button" role="tab" aria-selected={value === x.id} onClick={() => onChange(x.id)}
        className={`rounded-full px-3 py-1.5 text-xs font-bold transition ${value === x.id ? 'bg-fuchsia-500/15 text-fuchsia-700 ring-1 ring-inset ring-fuchsia-500/30 [.admin-ui:not(.a-light)_&]:text-fuchsia-200' : 'text-a-muted hover:bg-a-hover hover:text-a-ink'}`}>
        {x.label}{x.count !== undefined && <span className={`ms-1.5 tabular-nums ${x.alert ? 'text-rose-600' : 'opacity-70'}`}>{x.count}</span>}
      </button>
    ))}
  </div>
);
