import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, Check, ClipboardCopy, Download, FileJson, FileText, Loader2, Lock, RotateCcw, Upload, Wand2 } from 'lucide-react';
import { Card, Field, Toggle, btnGhost, btnPrimary, input } from '../ui';
import { useT } from '../i18n';
import { adminApi } from '../api';
import type { SectionProps } from '../settings/registry';
import { ConfirmDialog } from '../settings/ModulesStore';
import {
  CURRENT_PHASE, FEATURE_MODULES, PRESETS, cleanFeaturesOff, featureOn, partKey, type FeatureModule, type FeaturePart,
} from '../../../shared/features';
import {
  BRIEF_DOMAIN_MAX, BRIEF_NAME_MAX, BRIEF_NOTES_MAX, TEMPLATE_GROUPS, TEMPLATE_MAX_BYTES, applyTemplate, briefFeatures, briefFromSite, chosenModules, diffTemplate, parseTemplate,
  type BriefPreset, type ClientBrief, type CleanTemplate, type SiteTemplate, type TemplateGroup,
} from '../../../shared/export';

/**
 * Settings → Design export (tab 'design-export'):
 *  - "New client site": the brief (name, identity, kind, languages, domain, hosting, notes) and the modules for the
 *    client (this site's choice to start with); the server makes the master prompt (Markdown) and the settings template
 *    (JSON) from the saved site, without private data (api/_lib/export). Copy, download .md, download .json.
 *  - "Start from a template": a template file is checked by the server, its changes are previewed, and the chosen
 *    groups are applied to this site through the normal autosave (site_save with the loaded revision: compare-and-set).
 */
const DRAFT_KEY = 'admin-export-brief';
const PART_BY_ID = new Map<string, { m: FeatureModule; p: FeaturePart }>(FEATURE_MODULES.flatMap(m => m.parts.map(p => [partKey(m.id, p.id), { m, p }] as const)));
const later = (x: { phase?: number }) => !!x.phase && x.phase > CURRENT_PHASE;

const download = (name: string, text: string, mime: string) => {
  const url = URL.createObjectURL(new Blob([text], { type: mime }));
  const a = document.createElement('a');
  a.href = url; a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
};
const readDraft = (): Partial<ClientBrief> | null => { try { return JSON.parse(localStorage.getItem(DRAFT_KEY) || 'null'); } catch { return null; } };
const saveDraft = (b: ClientBrief) => { try { localStorage.setItem(DRAFT_KEY, JSON.stringify(b)); } catch { /* private mode */ } };
const clearDraft = () => { try { localStorage.removeItem(DRAFT_KEY); } catch { /* private mode */ } };

type Built = { prompt: string; template: SiteTemplate; files: { md: string; json: string } };

/* ------------------------------------------------------------------ new client site */

export const ClientExportSection = ({ doc, flash }: SectionProps) => {
  const t = useT();
  const l = t.lang;
  const fromSite = () => briefFromSite(doc.settings);
  const [brief, setBrief] = useState<ClientBrief>(() => {
    const d = readDraft();
    const base = fromSite();
    return d && typeof d === 'object' ? { ...base, ...d, langs: { ...base.langs, ...(d.langs || {}) }, off: cleanFeaturesOff(d.off ?? base.off) } : base;
  });
  const [built, setBuilt] = useState<Built | null>(null);
  const [busy, setBusy] = useState(false);
  const [view, setView] = useState<'md' | 'json'>('md');
  const [copied, setCopied] = useState(false);
  const outRef = useRef<HTMLDivElement>(null);
  const set = (patch: Partial<ClientBrief>) => setBrief(b => { const n = { ...b, ...patch }; saveDraft(n); return n; });

  const s = useMemo(() => briefFeatures(brief), [brief.off]);
  const on = (id: string) => featureOn(s, id);
  const mods = useMemo(() => chosenModules(s), [s]);
  const nParts = mods.reduce((n, x) => n + x.parts.length, 0);
  const name = (id: string) => { const m = FEATURE_MODULES.find(x => x.id === id); if (m) return m.name[l]; const hit = PART_BY_ID.get(id); return hit ? `${hit.m.name[l]} › ${hit.p.name[l]}` : id; };
  /** The preset whose module list this choice is (else "custom"). */
  const presetFor = (off: string[]): BriefPreset => PRESETS.find(p => { const a = cleanFeaturesOff(p.off); return a.length === off.length && a.every(x => off.includes(x)); })?.id || 'custom';

  /** Switch a module or part for the client, like the Modules Store: a part brings its module and the parts it needs back on. */
  const toggle = (id: string, want: boolean) => {
    const next = new Set(brief.off);
    if (want) {
      next.delete(id);
      const hit = PART_BY_ID.get(id);
      if (hit) { next.delete(hit.m.id); (hit.p.needs || []).forEach(n => { next.delete(n); next.delete(n.split('.')[0]); }); }
    } else next.add(id);
    const off = cleanFeaturesOff([...next]);
    set({ off, preset: presetFor(off) });
  };
  const usePreset = (id: BriefPreset) => {
    const p = PRESETS.find(x => x.id === id);
    if (!p) { set({ preset: 'custom' }); return; }
    set({ preset: p.id, identity: p.identity, off: cleanFeaturesOff(p.off) });
  };
  const reset = () => { clearDraft(); setBrief(fromSite()); setBuilt(null); };

  const build = async () => {
    setBusy(true);
    try {
      const r = await adminApi<Built>('exp_build', { brief });
      setBuilt(r); setView('md');
      setTimeout(() => outRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50);
    } catch (e: any) { flash('err', e.message || t('Could not make the export.')); }
    finally { setBusy(false); }
  };
  const copy = async () => {
    if (!built) return;
    try { await navigator.clipboard.writeText(built.prompt); setCopied(true); setTimeout(() => setCopied(false), 1800); flash('ok', t('Prompt copied.')); }
    catch { flash('err', t('Copying is blocked here: download the .md file instead.')); }
  };
  const json = built ? JSON.stringify(built.template, null, 2) : '';

  return (
    <div className="space-y-6">
      <Card title={t('The new client')} hint={t('Who the new site is for. Only what you type here and this site\'s look and modules go into the export, never your contacts, keys or clients.')}>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t('Site, person or organisation name')}>
            <input className={input} value={brief.name} maxLength={BRIEF_NAME_MAX} onChange={e => set({ name: e.target.value })} placeholder={t('e.g. Masjid an-Noor')} />
          </Field>
          <Field label={t('Kind of site')}>
            <select className={input} value={brief.preset} onChange={e => usePreset(e.target.value as BriefPreset)} data-testid="exp-preset">
              {PRESETS.map(p => <option key={p.id} value={p.id}>{p.icon} {p.name[l]}</option>)}
              <option value="custom">{t('Custom choice of modules')}</option>
            </select>
          </Field>
          <Field label={t('Who the site is for')}>
            <select className={input} value={brief.identity} onChange={e => set({ identity: e.target.value === 'organization' ? 'organization' : 'person' })}>
              <option value="person">{t('Person')}</option>
              <option value="organization">{t('Organisation')}</option>
            </select>
          </Field>
          <Field label={t('Hosting')}>
            <select className={input} value={brief.host} onChange={e => set({ host: e.target.value === 'vercel' ? 'vercel' : 'hostinger' })}>
              <option value="hostinger">{t('Hostinger (MySQL)')}</option>
              <option value="vercel">{t('Vercel (Supabase Postgres)')}</option>
            </select>
          </Field>
          <Field label={t('Domain')} hint={t('Optional. Only the name, e.g. example.com.')}>
            <input className={input} dir="ltr" value={brief.domain} maxLength={BRIEF_DOMAIN_MAX + 20} onChange={e => set({ domain: e.target.value })} placeholder="example.com" />
          </Field>
          <div role="group" aria-label={t('Languages')}>
            <span className="mb-1.5 block text-sm font-semibold text-a-ink-2">{t('Languages')}</span>
            <div className="flex min-h-11 flex-wrap items-center gap-x-5 gap-y-2">
              <span className="inline-flex items-center gap-2 text-sm text-a-ink-2"><input type="checkbox" checked disabled className="h-4 w-4 accent-fuchsia-600" />English <Lock size={12} className="text-a-faint" aria-label={t('Always on')} /></span>
              <label className="inline-flex items-center gap-2 text-sm text-a-ink-2"><input type="checkbox" className="h-4 w-4 accent-fuchsia-600" checked={brief.langs.bn} onChange={e => set({ langs: { ...brief.langs, bn: e.target.checked } })} />বাংলা</label>
              <label className="inline-flex items-center gap-2 text-sm text-a-ink-2"><input type="checkbox" className="h-4 w-4 accent-fuchsia-600" checked={brief.langs.ar} onChange={e => set({ langs: { ...brief.langs, ar: e.target.checked } })} />العربية</label>
            </div>
          </div>
          <Field label={t('Notes for the builder')} className="sm:col-span-2" hint={t('Anything special about this client: their audience, wishes, pages they need.')}>
            <textarea className={`${input} min-h-24`} value={brief.notes} maxLength={BRIEF_NOTES_MAX} onChange={e => set({ notes: e.target.value })} />
          </Field>
        </div>
      </Card>

      <Card
        title={t('Modules for this client')}
        hint={t('They start as this site\'s choice. Required parts (🔒) stay on while their module is on; a part that needs another goes off with it.')}
        action={<button type="button" className={btnGhost} onClick={reset}><RotateCcw size={14} />{t('Use this site\'s choice')}</button>}
      >
        <p className="mb-4 rounded-xl border border-fuchsia-400/30 bg-fuchsia-500/[0.06] px-4 py-2.5 text-sm font-semibold text-a-ink" aria-live="polite">{t('Chosen: {m} modules · {p} parts', { m: mods.length, p: nParts })}</p>
        <ul className="grid gap-3 xl:grid-cols-2">
          {FEATURE_MODULES.filter(m => !later(m)).map(m => {
            const mOn = on(m.id);
            const live = m.parts.filter(p => !later(p));
            const nOn = live.filter(p => on(partKey(m.id, p.id))).length;
            return (
              <li key={m.id} data-exp-module={m.id} className={`rounded-xl border p-3.5 ${mOn ? 'border-fuchsia-400/40' : 'border-dashed border-a-line'}`}>
                <label className="flex items-start gap-3">
                  <input type="checkbox" className="mt-1 h-4 w-4 shrink-0 accent-fuchsia-600" checked={mOn} onChange={e => toggle(m.id, e.target.checked)} />
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold text-a-ink">{m.name[l]}</span>
                    <span className="block text-xs text-a-muted">{m.what[l]}</span>
                  </span>
                </label>
                <details className="mt-2">
                  <summary className="cursor-pointer rounded-lg px-1 py-0.5 text-sm font-semibold text-fuchsia-600">{t('Parts: {on} of {all} on', { on: nOn, all: live.length })}</summary>
                  <ul className="mt-2 divide-y divide-a-line rounded-lg border border-a-line">
                    {live.map(p => {
                      const key = partKey(m.id, p.id);
                      const blockedBy = (p.needs || []).filter(n => !on(n));
                      return (
                        <li key={p.id} className="px-3 py-2">
                          <label className="flex items-start gap-2.5">
                            <input type="checkbox" className="mt-0.5 h-4 w-4 shrink-0 accent-fuchsia-600" checked={p.required ? mOn : on(key)} disabled={p.required || !mOn} onChange={e => toggle(key, e.target.checked)} />
                            <span className="min-w-0 flex-1 text-sm">
                              <span className="flex flex-wrap items-center gap-1.5 font-semibold text-a-ink">{p.required && <Lock size={12} className="text-a-muted" aria-label={t('Required')} />}{p.name[l]}</span>
                              {(p.needs || []).length > 0 && (
                                <span className={`block text-xs ${blockedBy.length ? 'font-semibold text-amber-700 [.admin-ui:not(.a-light)_&]:text-amber-300' : 'text-a-faint'}`}>
                                  {blockedBy.length ? t('Off while “{name}” is off', { name: blockedBy.map(name).join(', ') }) : t('Needs: {name}', { name: (p.needs || []).map(name).join(', ') })}
                                </span>
                              )}
                            </span>
                          </label>
                        </li>
                      );
                    })}
                  </ul>
                </details>
              </li>
            );
          })}
        </ul>
      </Card>

      <Card title={t('Make the export')} hint={t('The master prompt tells an AI coding agent (like Claude Code) how to build the new site by your standard; the template carries this site\'s look and layout.')}>
        <div className="flex flex-wrap items-center justify-between gap-4">
          <Toggle checked={brief.sample} onChange={sample => set({ sample })}>{t('Include sample public content (services texts, FAQ)')}</Toggle>
          <button type="button" className={btnPrimary} onClick={build} disabled={busy || !mods.length} data-testid="exp-build">
            {busy ? <Loader2 size={15} className="animate-spin" /> : <Wand2 size={15} />}{built ? t('Make again') : t('Make the master prompt')}
          </button>
        </div>
        {!mods.length && <p className="mt-3 text-sm font-semibold text-amber-700 [.admin-ui:not(.a-light)_&]:text-amber-300">{t('Choose at least one module.')}</p>}

        {built && (
          <div ref={outRef} className="mt-6 space-y-3" data-testid="exp-output">
            <div className="flex flex-wrap gap-2">
              <button type="button" className={btnPrimary} onClick={copy}>{copied ? <Check size={15} /> : <ClipboardCopy size={15} />}{t('Copy prompt')}</button>
              <button type="button" className={btnGhost} onClick={() => download(built.files.md, built.prompt, 'text/markdown;charset=utf-8')}><FileText size={15} />{t('Download .md')}</button>
              <button type="button" className={btnGhost} onClick={() => download(built.files.json, json + '\n', 'application/json')}><FileJson size={15} />{t('Download .json')}</button>
            </div>
            <div role="tablist" aria-label={t('Export')} className="inline-flex rounded-full border border-a-line p-0.5">
              {(['md', 'json'] as const).map(v => (
                <button key={v} type="button" role="tab" aria-selected={view === v} onClick={() => setView(v)}
                  className={`rounded-full px-3.5 py-1.5 text-sm font-semibold ${view === v ? 'bg-fuchsia-600 text-white' : 'text-a-muted hover:text-a-ink'}`}>
                  {v === 'md' ? t('Master prompt') : t('Settings template')}
                </button>
              ))}
            </div>
            <pre dir="ltr" tabIndex={0} aria-label={view === 'md' ? t('Master prompt') : t('Settings template')}
              className="max-h-[28rem] overflow-auto whitespace-pre-wrap break-words rounded-xl border border-a-line bg-a-input p-4 text-start font-mono text-xs leading-relaxed text-a-ink-2">
              {view === 'md' ? built.prompt : json}
            </pre>
            {built.template.placeholders.length > 0 && (
              <p className="text-xs text-a-muted">{t('Placeholders to fill in on the new site: {list}', { list: built.template.placeholders.map(x => x.token).join(' ') })}</p>
            )}
          </div>
        )}
      </Card>
    </div>
  );
};

/* ------------------------------------------------------------------ start from a template */

type Checked = { template: CleanTemplate; ignored: string[]; groups: TemplateGroup[] };

export const TemplateImportSection = ({ doc, update, flash }: SectionProps) => {
  const t = useT();
  const l = t.lang;
  const [checked, setChecked] = useState<Checked | null>(null);
  const [file, setFile] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [groups, setGroups] = useState<TemplateGroup[]>([]);
  const [ask, setAsk] = useState(false);
  /** The revision the template was applied on: "saved" once the site has a newer one. */
  const [appliedAt, setAppliedAt] = useState<number | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const GROUP_LABEL: Record<TemplateGroup, string> = { look: t('Look'), layout: t('Layout'), features: t('Modules'), identity: t('Identity'), languages: t('Languages') };
  const KEY_LABEL: Record<string, string> = {
    Colours: t('Colours'), Theme: t('Theme'), Background: t('Background'), 'Header links': t('Header links'), 'Header buttons': t('Header buttons'),
    'Footer links': t('Footer links'), 'Hero buttons': t('Hero buttons'), 'Home sections': t('Home sections'), 'Booking chooser first': t('Booking chooser first'),
    'Phone bottom bar': t('Phone bottom bar'), 'Logo style': t('Logo style'), 'Turn on': t('Turn on'), 'Turn off': t('Turn off'), Identity: t('Identity'), Languages: t('Languages'),
  };
  const featureName = (id: string) => { const m = FEATURE_MODULES.find(x => x.id === id); if (m) return m.name[l]; const hit = PART_BY_ID.get(id); return hit ? `${hit.m.name[l]} › ${hit.p.name[l]}` : id; };
  const value = (g: TemplateGroup, v: string) => {
    if (!v) return '—';
    if (g === 'features') return v.split(', ').map(featureName).join(', ');
    if (g === 'identity') return v === 'organization' ? t('Organisation') : t('Person');
    return v;
  };

  useEffect(() => { if (appliedAt !== null && (doc.rev || 0) > appliedAt) { flash('ok', t('Template applied and saved.')); setAppliedAt(null); } }, [doc.rev, appliedAt]);

  const pick = async (f: File | undefined) => {
    setErr(''); setChecked(null);
    if (!f) return;
    setFile(f.name);
    if (f.size > TEMPLATE_MAX_BYTES) { setErr(t('The template is too large (200 KB at most).')); return; }
    let raw: unknown;
    try { raw = JSON.parse(await f.text()); } catch { setErr(t('This file is not a site template.')); return; }
    // The same checks run here first (a clear message without a failed request), then on the server
    try { parseTemplate(raw); } catch (e: any) { setErr(t(e.message || 'This file is not a site template.')); return; }
    setBusy(true);
    try {
      const r = await adminApi<Checked>('exp_template_check', { template: raw });
      setChecked(r); setGroups(r.groups);
    } catch (e: any) { setErr(e.message || t('This file is not a site template.')); }
    finally { setBusy(false); if (inputRef.current) inputRef.current.value = ''; }
  };

  const changes = useMemo(() => (checked ? diffTemplate(doc, checked.template, checked.groups) : []), [checked, doc]);
  const apply = () => {
    if (!checked) return;
    setAppliedAt(doc.rev || 0);
    update(applyTemplate(doc, checked.template, groups) as Partial<typeof doc>);
    flash('ok', t('Template applied. Saving…'));
    setChecked(null); setFile('');
  };

  return (
    <Card title={t('Start from a template')} hint={t('Meant for a new site: upload a template exported from another site to take over its look, layout, modules and identity. Contact details, keys and content are never changed.')}>
      <div className="flex flex-wrap items-center gap-3">
        <input ref={inputRef} type="file" accept="application/json,.json" className="sr-only" id="exp-template-file" onChange={e => pick(e.target.files?.[0])} data-testid="exp-template-file" />
        <label htmlFor="exp-template-file" className={`${btnGhost} cursor-pointer`} tabIndex={0} onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); inputRef.current?.click(); } }}>
          {busy ? <Loader2 size={15} className="animate-spin" /> : <Upload size={15} />}{t('Choose a template file')}
        </label>
        {file && <span className="min-w-0 truncate text-sm text-a-muted" dir="ltr">{file}</span>}
      </div>
      {err && <p role="alert" className="mt-3 flex items-start gap-2 text-sm font-semibold text-red-600"><AlertTriangle size={15} className="mt-0.5 shrink-0" />{err}</p>}

      {checked && (
        <div className="mt-5 space-y-4" data-testid="exp-preview">
          <p className="text-sm text-a-muted">{t('Choose what to take over. The list shows what changes on this site.')}</p>
          <ul className="space-y-3">
            {TEMPLATE_GROUPS.filter(g => checked.groups.includes(g)).map(g => {
              const list = changes.filter(c => c.group === g);
              return (
                <li key={g} className="rounded-xl border border-a-line p-3.5">
                  <label className="flex items-center gap-2.5 font-semibold text-a-ink">
                    <input type="checkbox" className="h-4 w-4 accent-fuchsia-600" checked={groups.includes(g)} onChange={e => setGroups(x => (e.target.checked ? [...x, g] : x.filter(y => y !== g)))} />
                    {GROUP_LABEL[g]}
                  </label>
                  {list.length ? (
                    <ul className="mt-2 space-y-1.5 ps-6 text-sm">
                      {list.map(c => (
                        <li key={c.key} className="min-w-0">
                          <span className="font-semibold text-a-ink-2">{KEY_LABEL[c.key] || c.key}: </span>
                          {c.from && <span className="break-words text-a-muted line-through decoration-a-faint">{value(g, c.from)}</span>}
                          {c.from && c.to && <span className="text-a-faint"> → </span>}
                          {c.to && <span className="break-words text-a-ink">{value(g, c.to)}</span>}
                        </li>
                      ))}
                    </ul>
                  ) : <p className="mt-1 ps-6 text-sm text-a-faint">{t('Nothing changes.')}</p>}
                </li>
              );
            })}
          </ul>
          {checked.ignored.length > 0 && (
            <p className="text-sm text-a-muted">{t('Left out (not part of a template): {list}', { list: checked.ignored.join(', ') })}</p>
          )}
          <div className="flex flex-wrap gap-2">
            <button type="button" className={btnPrimary} disabled={!groups.length} onClick={() => setAsk(true)} data-testid="exp-apply"><Download size={15} />{t('Apply template')}</button>
            <button type="button" className={btnGhost} onClick={() => { setChecked(null); setFile(''); }}>{t('Cancel')}</button>
          </div>
        </div>
      )}

      {ask && checked && (
        <ConfirmDialog title={t('Apply this template to the site?')} okLabel={t('Apply template')} onOk={apply} onClose={() => setAsk(false)} danger>
          <p>{t('These parts of the site change: {list}.', { list: groups.map(g => GROUP_LABEL[g]).join(', ') })}</p>
          <p className="mt-3 text-a-muted">{t('It saves like any other change. If the site was changed in another tab meanwhile, nothing is overwritten: reload and apply again.')}</p>
        </ConfirmDialog>
      )}
    </Card>
  );
};
