import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle, BookOpen, Briefcase, Check, ChevronDown, GraduationCap, HandHeart, LayoutTemplate, Lock, Megaphone, MessageCircle,
  ShoppingBag, Sparkles, UsersRound, X,
} from 'lucide-react';
import { Toggle, btnGhost, btnPrimary, useDialog } from '../ui';
import { useT } from '../i18n';
import {
  CURRENT_PHASE, FEATURES_VERSION, FEATURE_MODULES, PRESETS, cleanFeaturesOff, dependents, featureOn, featuresOff, identityOf, partKey,
  type FeatureModule, type FeaturePart, type Preset,
} from '../../../shared/features';
import type { SectionProps } from './registry';

/**
 * Settings → Modules Store (tab 'modules'): presets, then one card per module with its main switch and its parts
 * (🔒 required, ☑ optional, later phases "coming soon"). Saves `settings.features.off` and `settings.identity`
 * through the normal autosave. Switching something off that others need asks first and names what goes with it.
 */
const ICON: Record<string, React.ReactNode> = {
  GraduationCap: <GraduationCap size={20} />, Briefcase: <Briefcase size={20} />, BookOpen: <BookOpen size={20} />, HandHeart: <HandHeart size={20} />,
  ShoppingBag: <ShoppingBag size={20} />, UsersRound: <UsersRound size={20} />, LayoutTemplate: <LayoutTemplate size={20} />, Megaphone: <Megaphone size={20} />,
  MessageCircle: <MessageCircle size={20} />,
};
const PART_BY_ID = new Map<string, { m: FeatureModule; p: FeaturePart }>(FEATURE_MODULES.flatMap(m => m.parts.map(p => [partKey(m.id, p.id), { m, p }] as const)));
const later = (p: { phase?: number }) => !!p.phase && p.phase > CURRENT_PHASE;

/** A confirm box drawn in the dashboard style (the browser's own confirm cannot list what changes). */
export const ConfirmDialog = ({ title, children, okLabel, onOk, onClose, danger }: { title: string; children: React.ReactNode; okLabel: string; onOk: () => void; onClose: () => void; danger?: boolean }) => {
  const t = useT();
  const ref = useRef<HTMLDivElement>(null);
  useDialog(true, onClose, ref);
  return (
    <div className="fixed inset-0 z-[70] flex items-end justify-center p-3 sm:items-center" role="presentation">
      <div className="absolute inset-0 bg-[#0b0220]/60 backdrop-blur-sm" onClick={onClose} />
      <div ref={ref} role="dialog" aria-modal="true" aria-labelledby="confirm-title" className="relative w-full max-w-lg rounded-2xl border border-a-line bg-a-surface-2 p-5 shadow-2xl sm:p-6">
        <div className="flex items-start gap-3">
          <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ${danger ? 'bg-amber-500/15 text-amber-600' : 'bg-fuchsia-500/15 text-fuchsia-600'}`}>{danger ? <AlertTriangle size={19} /> : <Sparkles size={19} />}</span>
          <h3 id="confirm-title" className="min-w-0 flex-1 pt-1.5 font-display text-lg font-bold text-a-ink">{title}</h3>
          <button type="button" onClick={onClose} aria-label={t('Close')} className="rounded-lg p-1.5 text-a-muted hover:bg-a-hover"><X size={18} /></button>
        </div>
        <div className="mt-3 max-h-[55vh] overflow-y-auto text-sm text-a-ink-2">{children}</div>
        <div className="mt-5 flex flex-wrap justify-end gap-2">
          <button type="button" className={btnGhost} onClick={onClose}>{t('Cancel')}</button>
          <button type="button" className={btnPrimary} onClick={() => { onOk(); onClose(); }}>{okLabel}</button>
        </div>
      </div>
    </div>
  );
};

type Ask = { title: string; body: React.ReactNode; ok: string; run: () => void; danger?: boolean };

export const ModulesStore = ({ doc, update }: SectionProps) => {
  const t = useT();
  const l = t.lang;
  const s = doc.settings;
  const off = useMemo(() => featuresOff(s), [s]);
  const on = (id: string) => featureOn(s, id, off);
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const [ask, setAsk] = useState<Ask | null>(null);
  const name = (id: string) => { const m = FEATURE_MODULES.find(x => x.id === id); if (m) return m.name[l]; const hit = PART_BY_ID.get(id); return hit ? `${hit.m.name[l]} › ${hit.p.name[l]}` : id; };

  const save = (next: Set<string>, extra: Partial<typeof s> = {}) => update({ settings: { ...s, ...extra, features: { off: cleanFeaturesOff([...next]), v: FEATURES_VERSION } } });

  // Summary: modules on and their working parts (later phases not counted)
  const modulesOn = FEATURE_MODULES.filter(m => !later(m) && on(m.id)).length;
  const partsOn = FEATURE_MODULES.flatMap(m => m.parts.map(p => partKey(m.id, p.id))).filter(k => on(k)).length;

  /** Switch a module or part on or off; off first lists what goes with it. */
  const set = (id: string, want: boolean) => {
    const next = new Set(off);
    if (want) {
      next.delete(id);
      // A part also brings its module and every part it needs back on
      const hit = PART_BY_ID.get(id);
      if (hit) { next.delete(hit.m.id); (hit.p.needs || []).forEach(n => { next.delete(n); next.delete(n.split('.')[0]); }); }
      save(next);
      return;
    }
    next.add(id);
    const goes = dependents(id).filter(k => on(k) && !k.startsWith(`${id}.`));
    const isModule = FEATURE_MODULES.some(m => m.id === id);
    const parts = isModule ? FEATURE_MODULES.find(m => m.id === id)!.parts.filter(p => on(partKey(id as FeatureModule['id'], p.id))) : [];
    if (!goes.length && !isModule) { save(next); return; }
    setAsk({
      danger: true, title: t('Switch off “{name}”?', { name: name(id) }), ok: t('Switch off'), run: () => save(next),
      body: <>
        {parts.length > 0 && <><p className="font-semibold">{t('These parts go off with it:')}</p><ul className="mt-1.5 list-disc space-y-0.5 ps-5">{parts.map(p => <li key={p.id}>{p.name[l]}</li>)}</ul></>}
        {goes.length > 0 && <><p className="mt-3 font-semibold text-amber-700 [.admin-ui:not(.a-light)_&]:text-amber-300">{t('Other parts need it and go off too:')}</p><ul className="mt-1.5 list-disc space-y-0.5 ps-5">{goes.map(k => <li key={k}>{name(k)}</li>)}</ul></>}
        <p className="mt-3 text-a-muted">{t('Their dashboard pages, website sections and forms are hidden. Nothing is deleted: switch it on again to bring everything back.')}</p>
      </>,
    });
  };

  const applyPreset = (p: Preset) => {
    const target = new Set(cleanFeaturesOff(p.off));
    const goOff = FEATURE_MODULES.flatMap(m => [m.id as string, ...m.parts.map(x => partKey(m.id, x.id))])
      .filter(k => on(k) && !featureOn({ features: { off: [...target] } }, k) && !later(PART_BY_ID.get(k)?.p || FEATURE_MODULES.find(m => m.id === k) || {}))
      // a module going off: list the module, not each of its parts
      .filter(k => !(k.includes('.') && target.has(k.split('.')[0]) && on(k.split('.')[0])));
    const goOn = FEATURE_MODULES.flatMap(m => [m.id as string, ...m.parts.map(x => partKey(m.id, x.id))])
      .filter(k => !on(k) && featureOn({ features: { off: [...target] } }, k) && !(k.includes('.') && !on(k.split('.')[0])));
    const idNow = identityOf(s);
    setAsk({
      title: t('Use the “{name}” preset?', { name: p.name[l] }), ok: t('Apply preset'),
      run: () => save(target, { identity: p.identity }),
      body: <>
        <p className="text-a-muted">{p.what[l]}</p>
        {goOff.length > 0
          ? <><p className="mt-3 font-semibold text-amber-700 [.admin-ui:not(.a-light)_&]:text-amber-300">{t('These turn off:')}</p><ul className="mt-1.5 list-disc space-y-0.5 ps-5">{goOff.map(k => <li key={k}>{name(k)}</li>)}</ul></>
          : <p className="mt-3 font-semibold">{t('Nothing turns off.')}</p>}
        {goOn.length > 0 && <><p className="mt-3 font-semibold text-emerald-700 [.admin-ui:not(.a-light)_&]:text-emerald-300">{t('These turn on:')}</p><ul className="mt-1.5 list-disc space-y-0.5 ps-5">{goOn.map(k => <li key={k}>{name(k)}</li>)}</ul></>}
        <p className="mt-3">{p.identity === idNow ? t('Identity stays: {who}.', { who: p.identity === 'person' ? t('Person') : t('Organisation') }) : t('Identity changes to: {who}.', { who: p.identity === 'person' ? t('Person') : t('Organisation') })}</p>
        <p className="mt-3 text-a-muted">{t('Nothing is deleted; you can change single modules afterwards.')}</p>
      </>,
    });
  };

  return (
    <div className="space-y-6">
      <section aria-labelledby="presets-h" className="rounded-2xl border border-a-line bg-a-surface p-4 shadow-[var(--a-shadow)] sm:p-5">
        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
          <h3 id="presets-h" className="font-display text-lg font-bold text-a-ink">{t('Start from a preset')}</h3>
          <p className="text-sm text-a-muted">{t('A preset switches modules for a kind of site and sets who it is for.')}</p>
        </div>
        <ul className="-mx-1 flex snap-x gap-3 overflow-x-auto px-1 pb-1 lg:grid lg:grid-cols-5 lg:overflow-visible">
          {PRESETS.map(p => (
            <li key={p.id} className="w-[13.5rem] shrink-0 snap-start lg:w-auto">
              <button type="button" onClick={() => applyPreset(p)} data-preset={p.id} className="flex h-full w-full flex-col rounded-xl border border-a-line p-3.5 text-start transition hover:-translate-y-0.5 hover:border-fuchsia-400/60">
                <span className="text-2xl" aria-hidden>{p.icon}</span>
                <span className="mt-2 font-bold text-a-ink">{p.name[l]}</span>
                <span className="mt-0.5 flex-1 text-xs text-a-muted">{p.what[l]}</span>
                <span className="mt-2 text-xs font-semibold text-fuchsia-600">{p.identity === 'person' ? t('Person') : t('Organisation')} · {t('Apply')}</span>
              </button>
            </li>
          ))}
        </ul>
      </section>

      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-fuchsia-400/30 bg-fuchsia-500/[0.06] px-4 py-3">
        <p className="font-semibold text-a-ink" aria-live="polite">{t('On: {m} modules · {p} parts', { m: modulesOn, p: partsOn })}</p>
        <p className="text-xs text-a-muted"><Lock size={12} className="inline align-[-2px]" aria-hidden /> {t('Required while its module is on')} · ☑ {t('Optional')}</p>
      </div>

      <ul className="grid gap-4 xl:grid-cols-2">
        {FEATURE_MODULES.map(m => {
          const soon = later(m);
          const mOn = !soon && on(m.id);
          const live = m.parts.filter(p => !later(p));
          const nOn = live.filter(p => on(partKey(m.id, p.id))).length;
          const expanded = !!open[m.id];
          return (
            <li key={m.id} data-module={m.id} className={`rounded-2xl border bg-a-surface p-4 shadow-[var(--a-shadow)] transition sm:p-5 ${mOn ? 'border-fuchsia-400/40' : 'border-dashed border-a-line'}`}>
              <div className="flex items-start gap-3">
                <span className={`grid h-11 w-11 shrink-0 place-items-center rounded-xl ${mOn ? 'bg-gradient-to-br from-purple-600 to-fuchsia-600 text-white' : 'bg-a-hover text-a-muted'}`}>{ICON[m.icon]}</span>
                <div className="min-w-0 flex-1">
                  <p className="flex flex-wrap items-center gap-2 font-display font-bold text-a-ink">{m.name[l]}{soon && <span className="rounded-full bg-a-hover px-2 py-0.5 text-[0.7rem] font-bold text-a-muted">{t('Coming in phase {n}', { n: m.phase! })}</span>}</p>
                  <p className="mt-0.5 text-sm text-a-muted">{m.what[l]}</p>
                </div>
                {soon
                  ? <span className="pt-1 text-xs font-semibold text-a-faint">{t('Coming soon')}</span>
                  : <Toggle checked={mOn} onChange={v => set(m.id, v)}><span className="sr-only">{m.name[l]}</span></Toggle>}
              </div>
              <button type="button" onClick={() => setOpen(o => ({ ...o, [m.id]: !expanded }))} aria-expanded={expanded} aria-controls={`parts-${m.id}`}
                className="mt-3 inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-sm font-semibold text-fuchsia-600 hover:bg-a-hover">
                <ChevronDown size={15} className={`transition-transform ${expanded ? 'rotate-180' : ''}`} aria-hidden />
                {soon ? t('{n} parts planned', { n: m.parts.length }) : t('Parts: {on} of {all} on', { on: nOn, all: live.length })}
              </button>
              {expanded && (
                <ul id={`parts-${m.id}`} className="mt-2 divide-y divide-a-line rounded-xl border border-a-line">
                  {m.parts.map(p => {
                    const key = partKey(m.id, p.id);
                    const pSoon = soon || later(p);
                    const pOn = on(key);
                    const blockedBy = (p.needs || []).filter(n => !on(n));
                    const disabled = pSoon || p.required || !mOn;
                    return (
                      <li key={p.id} className={`flex items-start gap-3 px-3 py-2.5 ${pSoon ? 'opacity-60' : ''}`}>
                        <input type="checkbox" id={`part-${key}`} className="mt-1 h-4 w-4 shrink-0 accent-fuchsia-600" checked={pSoon ? false : p.required ? mOn : pOn || (!off.has(key) && mOn && blockedBy.length > 0)}
                          disabled={disabled} onChange={e => set(key, e.target.checked)} />
                        <label htmlFor={`part-${key}`} className="min-w-0 flex-1">
                          <span className="flex flex-wrap items-center gap-1.5 text-sm font-semibold text-a-ink">
                            {p.required ? <Lock size={13} className="text-a-muted" aria-label={t('Required')} /> : null}{p.name[l]}
                            {pSoon && <span className="rounded-full bg-a-hover px-1.5 py-px text-[0.68rem] font-bold text-a-muted">{t('Coming soon')}</span>}
                            {p.required && !pSoon && <span className="text-[0.7rem] font-semibold text-a-faint">{t('Always on')}</span>}
                          </span>
                          <span className="block text-xs text-a-muted">{p.what[l]}</span>
                          {!pSoon && (p.needs || []).length > 0 && (
                            <span className={`mt-0.5 block text-xs ${blockedBy.length ? 'font-semibold text-amber-700 [.admin-ui:not(.a-light)_&]:text-amber-300' : 'text-a-faint'}`}>
                              {blockedBy.length ? t('Off while “{name}” is off', { name: blockedBy.map(name).join(', ') }) : t('Needs: {name}', { name: (p.needs || []).map(name).join(', ') })}
                            </span>
                          )}
                        </label>
                        {pOn && !pSoon && <Check size={15} className="mt-1 shrink-0 text-emerald-600" aria-hidden />}
                      </li>
                    );
                  })}
                </ul>
              )}
            </li>
          );
        })}
      </ul>
      {ask && <ConfirmDialog title={ask.title} okLabel={ask.ok} onOk={ask.run} onClose={() => setAsk(null)} danger={ask.danger}>{ask.body}</ConfirmDialog>}
    </div>
  );
};
