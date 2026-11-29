import React, { useState } from 'react';
import { Bot, CheckCircle2, ExternalLink, FileText, RotateCcw, ShieldCheck, Wrench } from 'lucide-react';
import { BiField, Card, Field, Toggle, btnGhost, input } from '../ui';
import { useT, dateLocale } from '../i18n';
import { agentsOf, maintenanceText, type MaintenanceSettings } from '../../../shared/controls';
import { builtInLegalText, cleanLegal, textToBlocks, type LegalKind, type LegalLang } from '../../../shared/legal';
import { ConfirmDialog } from './ModulesStore';
import type { SectionProps } from './registry';

/**
 * Settings → Maintenance mode, Legal pages and Search & languages → AI agents. All three are part of the site
 * settings (autosaved) and are cleaned on the server (shared/controls.ts, shared/legal.ts).
 */

const blankMaint = (): MaintenanceSettings => ({ on: false, message: { en: '', bn: '', ar: '' } });

/** The maintenance switch with its confirmation, shared by the tab and the Control Center's quick switch. */
export const useMaintenanceSwitch = ({ doc, update }: Pick<SectionProps, 'doc' | 'update'>) => {
  const t = useT();
  const [asking, setAsking] = useState(false);
  const m: MaintenanceSettings = { ...blankMaint(), ...(doc.settings.maintenance || {}) };
  const apply = (on: boolean) => update({ settings: { ...doc.settings, maintenance: { ...m, on, ...(on ? { since: new Date().toISOString() } : { since: undefined }) } } });
  const set = (on: boolean) => { if (on) setAsking(true); else apply(false); };
  const dialog = asking ? (
    <ConfirmDialog danger title={t('Turn on maintenance mode?')} okLabel={t('Turn on')} onOk={() => apply(true)} onClose={() => setAsking(false)}>
      <p>{t('Visitors will see a “Back soon” page instead of the website, and search engines are told to come back later (status 503).')}</p>
      <p className="mt-2 text-a-muted">{t('You still see the whole site while you are signed in. The dashboard, invoice links, robots.txt and the sitemap keep working.')}</p>
    </ConfirmDialog>
  ) : null;
  return { on: m.on, set, dialog, m };
};

export const MaintenanceCard = ({ doc, update }: SectionProps) => {
  const t = useT();
  const sw = useMaintenanceSwitch({ doc, update });
  const m = sw.m;
  const setMsg = (message: MaintenanceSettings['message']) => update({ settings: { ...doc.settings, maintenance: { ...m, message } } });
  const since = m.on && m.since ? new Intl.DateTimeFormat(dateLocale(), { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(m.since)) : '';
  const [pl, setPl] = useState<LegalLang>(t.lang);
  return (
    <div className="space-y-5">
      <section className={`rounded-2xl border p-5 shadow-[var(--a-shadow)] sm:p-6 ${m.on ? 'border-amber-400/60 bg-amber-500/[0.07]' : 'border-a-line bg-a-surface'}`}>
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <span className={`grid h-11 w-11 shrink-0 place-items-center rounded-xl ${m.on ? 'bg-amber-500 text-white' : 'bg-a-hover text-a-muted'}`}><Wrench size={20} /></span>
            <div>
              <p className="font-display text-lg font-bold text-a-ink">{m.on ? t('Maintenance mode is on') : t('The website is live')}</p>
              <p className="text-sm text-a-muted">{m.on ? (since ? t('Visitors see the “Back soon” page since {when}.', { when: since }) : t('Visitors see the “Back soon” page.')) : t('Visitors see the website as usual.')}</p>
            </div>
          </div>
          <Toggle checked={m.on} onChange={sw.set}>{t('Maintenance mode')}</Toggle>
        </div>
      </section>

      <Card title={t('Message for visitors')} hint={t('Leave a language empty to show the built-in message. Visitors see their own language first, the others below it.')}>
        <BiField label={t('Message')} rows={3} value={m.message} onChange={v => setMsg({ en: v.en, bn: v.bn, ar: v.ar || '' })} />
        <div className="mt-5">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm font-semibold text-a-ink-2">{t('Preview')}</p>
            <div role="tablist" aria-label={t('Preview language')} className="flex gap-1">
              {(['en', 'bn', 'ar'] as LegalLang[]).map(x => <button key={x} type="button" role="tab" aria-selected={pl === x} onClick={() => setPl(x)} className={`rounded-full px-3 py-1 text-xs font-bold ${pl === x ? 'bg-fuchsia-500/15 text-fuchsia-700 [.admin-ui:not(.a-light)_&]:text-fuchsia-300' : 'text-a-muted hover:bg-a-hover'}`}>{x === 'en' ? 'English' : x === 'bn' ? 'বাংলা' : 'العربية'}</button>)}
            </div>
          </div>
          <div dir={pl === 'ar' ? 'rtl' : 'ltr'} lang={pl} className="rounded-2xl bg-[#030014] px-6 py-10 text-center text-slate-200">
            <div aria-hidden className="mx-auto mb-4 grid h-14 w-14 place-items-center rounded-2xl bg-gradient-to-br from-purple-600 to-fuchsia-600 text-2xl">🛠️</div>
            <p className="font-display text-2xl font-bold text-white">{pl === 'en' ? 'Back soon' : pl === 'bn' ? 'শিগগির ফিরছি' : 'سنعود قريبًا'}</p>
            <p className="mx-auto mt-2 max-w-md">{maintenanceText(m, pl)}</p>
          </div>
        </div>
      </Card>

      <Card title={t('What stays reachable')}>
        <ul className="grid gap-2 text-sm text-a-ink-2 sm:grid-cols-2">
          {[t('You, while signed in to the dashboard (you see the real site)'), t('The dashboard and its sign-in page'), t('Invoice and quotation links sent to clients'), t('robots.txt, the sitemap and the RSS feed'), t('Search engines get status 503 with “Retry-After”, so rankings are kept')].map(x => (
            <li key={x} className="flex items-start gap-2"><CheckCircle2 size={16} className="mt-0.5 shrink-0 text-emerald-600" aria-hidden />{x}</li>
          ))}
        </ul>
      </Card>
      {sw.dialog}
    </div>
  );
};

/* ------------------------------------------------------------------ legal pages */

const LANGS: { id: LegalLang; label: string }[] = [{ id: 'en', label: 'English' }, { id: 'bn', label: 'বাংলা' }, { id: 'ar', label: 'العربية' }];

const LegalEditor = ({ doc, update, kind }: SectionProps & { kind: LegalKind }) => {
  const t = useT();
  const legal = cleanLegal(doc.settings.legal);
  const [lang, setLang] = useState<LegalLang>('en');
  const [reset, setReset] = useState(false);
  const text = legal[kind][lang];
  const set = (v: string) => update({ settings: { ...doc.settings, legal: { ...legal, [kind]: { ...legal[kind], [lang]: v } } } });
  const own = !!text.trim();
  const blocks = own ? textToBlocks(text) : [];
  const title = kind === 'privacy' ? t('Privacy policy') : t('Terms & conditions');
  return (
    <Card title={title} hint={kind === 'privacy' ? t('What you collect, why and for how long. The built-in text follows the tracking tags you switch on.') : t('The rules for using the site and booking with you.')}
      action={<a className={btnGhost} href={`/${kind}${lang === 'en' ? '' : `?lang=${lang}`}`} target="_blank" rel="noreferrer"><ExternalLink size={14} />{t('View page')}</a>}>
      <div role="tablist" aria-label={t('Language')} className="mb-3 flex flex-wrap gap-1.5">
        {LANGS.map(x => {
          const has = !!legal[kind][x.id].trim();
          return (
            <button key={x.id} type="button" role="tab" aria-selected={lang === x.id} onClick={() => setLang(x.id)}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-sm font-semibold ${lang === x.id ? 'border-fuchsia-500 bg-fuchsia-500/15 text-a-ink' : 'border-a-line text-a-muted hover:bg-a-hover'}`}>
              {x.label}<span className={`h-2 w-2 rounded-full ${has ? 'bg-fuchsia-500' : 'bg-a-line'}`} aria-hidden /><span className="sr-only">{has ? t('Your own text') : t('Built-in text')}</span>
            </button>
          );
        })}
      </div>
      <div className={`mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl px-3 py-2 text-sm ${own ? 'bg-fuchsia-500/10 text-a-ink' : 'bg-a-hover text-a-muted'}`}>
        <span className="flex items-center gap-2">{own ? <FileText size={15} aria-hidden /> : <ShieldCheck size={15} aria-hidden />}{own ? t('Your own text is shown in this language ({n} sections).', { n: blocks.length }) : t('The built-in text is shown in this language.')}</span>
        {own
          ? <button type="button" className="inline-flex items-center gap-1 font-semibold text-fuchsia-600 hover:underline" onClick={() => setReset(true)}><RotateCcw size={13} />{t('Use the built-in text')}</button>
          : <button type="button" className="font-semibold text-fuchsia-600 hover:underline" onClick={() => set(builtInLegalText(kind, lang, doc.settings))}>{t('Start from the built-in text')}</button>}
      </div>
      <Field label={t('Text')} hint={t('Start a line with “## ” for a heading; leave an empty line between paragraphs.')}>
        <textarea className={`${input} min-h-[18rem] font-[inherit] leading-relaxed`} dir={lang === 'ar' ? 'rtl' : 'ltr'} lang={lang} value={text} placeholder={t('Empty: the built-in text is shown.')} onChange={e => set(e.target.value)} />
      </Field>
      {reset && (
        <ConfirmDialog danger title={t('Use the built-in text?')} okLabel={t('Use the built-in text')} onOk={() => set('')} onClose={() => setReset(false)}>
          <p>{t('Your own text in this language is removed and the built-in text is shown again.')}</p>
        </ConfirmDialog>
      )}
    </Card>
  );
};

export const LegalPagesCard = ({ doc, update, flash }: SectionProps) => {
  const t = useT();
  const legal = cleanLegal(doc.settings.legal);
  return (
    <div className="space-y-5">
      <Card title={t('Last updated')} hint={t('The date shown on pages that use your own text. The built-in text keeps its own date.')}>
        <Field label={t('Date')} className="max-w-xs"><input type="date" className={input} value={legal.updated || ''} onChange={e => update({ settings: { ...doc.settings, legal: { ...legal, updated: e.target.value || undefined } } })} /></Field>
      </Card>
      <LegalEditor doc={doc} update={update} flash={flash} kind="privacy" />
      <LegalEditor doc={doc} update={update} flash={flash} kind="terms" />
    </div>
  );
};

/* ------------------------------------------------------------------ AI agents */

export const AgentsCard = ({ doc, update }: SectionProps) => {
  const t = useT();
  const a = agentsOf(doc.settings);
  const set = (patch: Partial<typeof a>) => update({ settings: { ...doc.settings, agents: { ...a, ...patch } } });
  const row = (checked: boolean, on: (v: boolean) => void, title: string, desc: string, link: string) => (
    <li className="flex flex-wrap items-start justify-between gap-3 py-3.5">
      <div className="min-w-0 flex-1">
        <p className="font-semibold text-a-ink">{title}</p>
        <p className="text-sm text-a-muted">{desc}</p>
        <a href={link} target="_blank" rel="noreferrer" dir="ltr" className="mt-0.5 inline-flex items-center gap-1 font-mono text-xs text-fuchsia-600 hover:underline">{link}<ExternalLink size={11} aria-hidden /></a>
      </div>
      <Toggle checked={checked} onChange={on}><span className="sr-only">{title}</span></Toggle>
    </li>
  );
  return (
    <Card title={<span className="inline-flex items-center gap-2"><Bot size={18} className="text-fuchsia-600" aria-hidden />{t('AI agents')}</span>} hint={t('How AI assistants and agents may read your public pages. Private data (bookings, leads, students, keys) is never shared with them.')}>
      <ul className="divide-y divide-a-line">
        {row(a.llms, v => set({ llms: v }), t('llms.txt for AI assistants'), t('A short guide to your pages for ChatGPT, Claude and other assistants. Off: the address answers “not found”.'), '/llms.txt')}
        {row(a.mcp, v => set({ mcp: v }), t('MCP server for AI agents'), t('Read-only tools agents can call: profile, services, courses, articles and free times. Off: the server and its card answer “not found”.'), '/.well-known/mcp/server-card.json')}
        {row(a.aiTrain, v => set({ aiTrain: v }), t('Allow AI model training'), t('The Content-Signal line in robots.txt tells AI companies whether they may train models on your pages. Search and AI answers stay allowed either way.'), '/robots.txt')}
      </ul>
    </Card>
  );
};

