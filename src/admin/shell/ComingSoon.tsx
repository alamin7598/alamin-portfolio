import React from 'react';
import { ArrowRight, Construction, Settings2 } from 'lucide-react';
import { useT } from '../i18n';
import { btnGhost } from '../ui';
import { FEATURE_MODULES, featureOfPage } from '../../../shared/features';

/**
 * `title` and the `related` labels are English menu labels (translated here).
 * A page of the new menu whose screen is not wired in yet (src/admin/Dashboard.tsx → PAGE_COMPONENTS).
 * It says which module part the page belongs to (from shared/features.ts, already in three languages) and offers
 * the nearest page that exists today, so the menu never leads to a blank screen.
 */
export const ComingSoon = ({ page, title, icon, related, onSettings }: {
  page: string; title: string; icon?: React.ReactNode;
  related?: { label: string; go: () => void }[];
  onSettings?: () => void;
}) => {
  const t = useT();
  const key = featureOfPage(page);
  const [mod, partId] = (key || '').split('.');
  const m = FEATURE_MODULES.find(x => x.id === mod);
  const part = m?.parts.find(x => x.id === partId);
  const lang = t.lang;
  return (
    <section data-testid={`coming-soon-${page}`} className="relative mx-auto mt-4 max-w-2xl overflow-hidden rounded-[1.5rem] border border-a-line bg-a-surface p-6 text-center shadow-[var(--a-shadow)] sm:p-10">
      <div className="pointer-events-none absolute -top-24 start-1/2 h-48 w-48 -translate-x-1/2 rounded-full bg-fuchsia-500/15 blur-3xl rtl:translate-x-1/2" aria-hidden />
      <div className="relative">
        <span className="mx-auto mb-4 grid h-14 w-14 place-items-center rounded-2xl bg-gradient-to-br from-purple-600 to-fuchsia-600 text-white shadow-lg shadow-fuchsia-600/30 [&_svg]:h-6 [&_svg]:w-6" aria-hidden>
          {icon || <Construction />}
        </span>
        {m && <div className="mb-1 text-[0.7rem] font-bold uppercase tracking-[0.14em] text-fuchsia-600">{m.name[lang]}</div>}
        <h2 className="font-display text-2xl font-extrabold tracking-tight text-a-ink">{t(title)}</h2>
        {part && <p className="mx-auto mt-2 max-w-md text-[0.95rem] text-a-muted">{part.what[lang]}</p>}
        <p className="mx-auto mt-4 inline-flex items-center gap-2 rounded-full bg-amber-500/10 px-3 py-1 text-xs font-bold text-amber-700 ring-1 ring-inset ring-amber-500/25">
          <Construction size={13} aria-hidden />{t('This page is on its way')}
        </p>
        <p className="mx-auto mt-3 max-w-md text-sm text-a-faint">{t('It is part of this update of the dashboard and will appear here soon. Nothing you saved is affected.')}</p>
        {(related?.length || onSettings) && (
          <div className="mt-6 flex flex-wrap justify-center gap-2">
            {related?.map(r => <button key={r.label} type="button" className={btnGhost} onClick={r.go}>{t(r.label)}<ArrowRight size={14} className="rtl:-scale-x-100" aria-hidden /></button>)}
            {onSettings && <button type="button" className={btnGhost} onClick={onSettings}><Settings2 size={14} aria-hidden />{t('Settings')}</button>}
          </div>
        )}
      </div>
    </section>
  );
};
