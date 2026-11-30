import React from 'react';
import { ArrowDown, ArrowUp, Check, Plus, Trash2 } from 'lucide-react';
import { btnGhost, input, label } from '../ui';
import { useT } from '../i18n';
import type { SiteDocT } from '../pages';
import {
  LINK_PAGES, LINK_SECTIONS, MENU_MAX, LABEL_MAX, isSafeHref, linkHref, siteLookOf,
  type ActionButton, type ButtonAction, type LinkKind, type MenuLink, type SiteLook, type Tri,
} from '../../../shared/siteLook';

/** Props of every Settings section (src/admin/settingsHub.tsx). */
export type SectionProps = {
  doc: SiteDocT;
  update: (patch: Partial<SiteDocT> | ((d: SiteDocT) => Partial<SiteDocT>)) => void;
  flash: (k: 'ok' | 'err', t: string) => void;
};

/** The website setting (`settings.site`) with defaults, and a setter that always starts from the latest copy. */
export const useLook = ({ doc, update }: Pick<SectionProps, 'doc' | 'update'>) => {
  const look = siteLookOf(doc.settings);
  const set = (fn: (l: SiteLook) => SiteLook) => update(d => ({ settings: { ...d.settings, site: fn(siteLookOf(d.settings)) } }));
  return { look, set };
};

/** Three short inputs (English, Bangla, Arabic); an empty one shows the built-in text in its place. */
export const TriField = ({ label: l, value, onChange, placeholder, max = LABEL_MAX, hint }: { label: string; value: Tri; onChange: (v: Tri) => void; placeholder?: Partial<Tri>; max?: number; hint?: string }) => (
  <div role="group" aria-label={l}>
    <span className={label}>{l}</span>
    <div className="grid gap-2 sm:grid-cols-3">
      <input className={input} aria-label={`${l} — English`} maxLength={max} placeholder={placeholder?.en || 'English'} value={value.en} onChange={e => onChange({ ...value, en: e.target.value })} />
      <input className={input} aria-label={`${l} — বাংলা`} lang="bn" maxLength={max} placeholder={placeholder?.bn || 'বাংলা'} value={value.bn} onChange={e => onChange({ ...value, bn: e.target.value })} />
      <input className={input} aria-label={`${l} — العربية`} lang="ar" dir="rtl" maxLength={max} placeholder={placeholder?.ar || 'العربية'} value={value.ar} onChange={e => onChange({ ...value, ar: e.target.value })} />
    </div>
    {hint && <p className="mt-1.5 text-[0.8rem] text-a-faint">{hint}</p>}
  </div>
);

/** A choice drawn as a card with a check mark (palettes, theme, background, chooser's first card). */
export const ChoiceCard = ({ on, onPick, children, testId, name }: { on: boolean; onPick: () => void; children: React.ReactNode; testId?: string; name: string }) => (
  <label data-testid={testId} className={`relative block cursor-pointer rounded-2xl border-2 p-2.5 transition ${on ? 'border-fuchsia-500 bg-fuchsia-500/[0.05] shadow-sm' : 'border-a-line hover:border-fuchsia-400/50'}`}>
    <input type="radio" name={name} checked={on} onChange={onPick} className="sr-only" />
    {on && <span className="absolute end-2.5 top-2.5 z-10 flex h-5 w-5 items-center justify-center rounded-full bg-fuchsia-600 text-white"><Check size={12} aria-hidden /></span>}
    {children}
  </label>
);

/** Small round icon buttons (move up / down / delete) used in the lists. */
export const RowTools = ({ i, count, onMove, onDelete }: { i: number; count: number; onMove: (i: number, d: -1 | 1) => void; onDelete: () => void }) => {
  const t = useT();
  const b = 'flex h-9 w-9 items-center justify-center rounded-lg text-a-muted transition hover:bg-a-hover hover:text-a-ink disabled:opacity-30';
  return (
    <span className="flex shrink-0 items-center gap-0.5">
      <button type="button" className={b} aria-label={t('Move up')} disabled={i === 0} onClick={() => onMove(i, -1)}><ArrowUp size={15} /></button>
      <button type="button" className={b} aria-label={t('Move down')} disabled={i === count - 1} onClick={() => onMove(i, 1)}><ArrowDown size={15} /></button>
      <button type="button" className={`${b} text-rose-500 hover:bg-rose-500/10 hover:text-rose-600`} aria-label={t('Delete')} onClick={onDelete}><Trash2 size={15} /></button>
    </span>
  );
};
export const moveIn = <T,>(list: T[], i: number, d: -1 | 1): T[] => { const j = i + d; if (j < 0 || j >= list.length) return list; const c = [...list]; [c[i], c[j]] = [c[j], c[i]]; return c; };

/** Names of the site's pages and sections, in the dashboard's language. */
export const usePlaceNames = () => {
  const t = useT();
  const pages: Record<string, string> = {
    home: t('Home'), about: t('About'), teaching: t('Teaching (tutoring)'), services: t('Services'), projects: t('Projects (portfolio)'),
    media: t('Videos & photos'), blog: t('Blog'), books: t('Books'), lectures: t('Lectures & talks'), events: t('Events & speaking'), questions: t('Questions & answers'),
    contact: t('Contact'), privacy: t('Privacy policy'), terms: t('Terms & conditions'),
  };
  const sections: Record<string, string> = {
    contact: t('Contact'), appointment: t('Booking form'), testimonials: t('Reviews'), faq: t('FAQ'), blog: t('Blog'), projects: t('Projects'),
    services: t('Services'), teaching: t('Teaching'), profile: t('Profile'), resume: t('Experience & education'), journey: t('Journey'),
    skills: t('Skills'), media: t('Videos & photos'), platforms: t('Platforms'), automations: t('Automations'),
  };
  return { pages, sections };
};

const blankLink = (n: number): MenuLink => ({ id: `l${Date.now().toString(36)}${n}`, kind: 'page', value: 'home', label: { en: '', bn: '', ar: '' } });

/** Up to five links: each a page of the site, a section, or an address of your own; with its order and names. */
export const LinksEditor = ({ links, onChange, settings, testId }: { links: MenuLink[]; onChange: (l: MenuLink[]) => void; settings: SiteDocT['settings']; testId?: string }) => {
  const t = useT();
  const names = usePlaceNames();
  const set = (i: number, patch: Partial<MenuLink>) => onChange(links.map((l, k) => (k === i ? { ...l, ...patch } : l)));
  const kinds: [LinkKind, string][] = [['page', t('A page')], ['section', t('A section')], ['url', t('An address')]];
  return (
    <div className="space-y-3" data-testid={testId}>
      {links.map((l, i) => {
        const off = !linkHref(l, settings) && (l.kind !== 'url' || isSafeHref(l.value));
        const badUrl = l.kind === 'url' && !!l.value && !isSafeHref(l.value);
        const builtIn = l.kind === 'page' ? names.pages[l.value] : l.kind === 'section' ? names.sections[l.value] : '';
        return (
          <div key={l.id} className="rounded-2xl border border-a-line bg-a-surface p-3.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-fuchsia-500/10 text-xs font-bold text-fuchsia-600">{i + 1}</span>
              <select className={`${input} !min-h-10 !w-auto`} aria-label={t('Link to')} value={l.kind}
                onChange={e => { const kind = e.target.value as LinkKind; set(i, { kind, value: kind === 'page' ? 'home' : kind === 'section' ? 'contact' : 'https://' }); }}>
                {kinds.map(([k, n]) => <option key={k} value={k}>{n}</option>)}
              </select>
              {l.kind === 'page' && (
                <select className={`${input} !min-h-10 min-w-0 flex-1`} aria-label={t('Page')} value={l.value} onChange={e => set(i, { value: e.target.value })}>
                  {LINK_PAGES.map(p => <option key={p} value={p}>{names.pages[p]}</option>)}
                </select>
              )}
              {l.kind === 'section' && (
                <select className={`${input} !min-h-10 min-w-0 flex-1`} aria-label={t('Section')} value={l.value} onChange={e => set(i, { value: e.target.value })}>
                  {LINK_SECTIONS.map(p => <option key={p} value={p}>{names.sections[p]}</option>)}
                </select>
              )}
              {l.kind === 'url' && (
                <input className={`${input} !min-h-10 min-w-0 flex-1`} dir="ltr" aria-label={t('Address')} placeholder="https://… / /page / tel:… / mailto:…" maxLength={300} value={l.value} onChange={e => set(i, { value: e.target.value.trim() })} />
              )}
              <RowTools i={i} count={links.length} onMove={(k, d) => onChange(moveIn(links, k, d))} onDelete={() => onChange(links.filter((_, k) => k !== i))} />
            </div>
            {off && <p className="mt-2 text-xs font-semibold text-amber-700">{t('Hidden on the website: its module is switched off.')}</p>}
            {badUrl && <p className="mt-2 text-xs font-semibold text-rose-600">{t('Use an address that starts with https://, /, #, tel: or mailto:.')}</p>}
            <div className="mt-3">
              <TriField label={l.kind === 'url' ? t('Name (English is required)') : t('Name')} value={l.label} onChange={label => set(i, { label })}
                placeholder={builtIn ? { en: builtIn, bn: builtIn, ar: builtIn } : undefined}
                hint={l.kind === 'url' ? undefined : t('Empty = the built-in name of the page or section.')} />
            </div>
            {l.kind === 'url' && (
              <label className="mt-2 inline-flex items-center gap-2 text-sm text-a-ink-2"><input type="checkbox" className="h-4 w-4 accent-fuchsia-600" checked={!!l.newTab} onChange={e => set(i, { newTab: e.target.checked })} />{t('Open in a new tab')}</label>
            )}
          </div>
        );
      })}
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" className={btnGhost} disabled={links.length >= MENU_MAX} onClick={() => onChange([...links, blankLink(links.length)])}><Plus size={14} />{t('Add a link')}</button>
        <span className="text-xs text-a-faint">{t('{n} of {max} links', { n: links.length, max: MENU_MAX })}</span>
      </div>
    </div>
  );
};

/** What a button can do, in the dashboard's language. */
export const useActionNames = () => {
  const t = useT();
  const names: Record<ButtonAction, string> = {
    chooser: t('Open the Tutoring / Service chooser'), tutoring: t('Book tutoring (classes)'), service: t('Book a service'),
    contact: t('Go to contact'), whatsapp: t('Open WhatsApp'), call: t('Open the call menu'), link: t('Open a link'),
  };
  return names;
};
/** The built-in text of a button (shown as the placeholder while its own text is empty). */
export const useActionDefaults = (person: boolean) => {
  const t = useT();
  return (a: ButtonAction, place: 'header' | 'hero' = 'hero') => ({
    chooser: place === 'header' ? t('Book a Call') : t('Book a session'), tutoring: t('Book a Class'), service: person ? t('Hire Me for a Project') : t('Hire Us for a Project'),
    contact: person ? t('Contact me') : t('Contact us'), whatsapp: 'WhatsApp', call: person ? t('Call me') : t('Call us'), link: t('Learn more'),
  })[a];
};

/** One configurable button: show / hide, what it does, its text, and an address for "Open a link". */
export const ButtonEditor = ({ b, onChange, place = 'hero', person, testId, actions }: { b: ActionButton; onChange: (b: ActionButton) => void; place?: 'header' | 'hero'; person: boolean; testId?: string; actions?: ButtonAction[] }) => {
  const t = useT();
  const names = useActionNames();
  const def = useActionDefaults(person)(b.action, place);
  const list = actions || (Object.keys(names) as ButtonAction[]);
  return (
    <div className="space-y-3" data-testid={testId}>
      <label className="inline-flex items-center gap-2 text-sm font-semibold text-a-ink"><input type="checkbox" className="h-4 w-4 accent-fuchsia-600" checked={b.show} onChange={e => onChange({ ...b, show: e.target.checked })} />{t('Show this button')}</label>
      <div className={`space-y-3 ${b.show ? '' : 'opacity-50'}`}>
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <span className={label}>{t('What it does')}</span>
            <select className={input} aria-label={t('What it does')} value={b.action} onChange={e => onChange({ ...b, action: e.target.value as ButtonAction })}>
              {list.map(a => <option key={a} value={a}>{names[a]}</option>)}
            </select>
          </div>
          {b.action === 'link' && (
            <div>
              <span className={label}>{t('Address')}</span>
              <input className={input} dir="ltr" aria-label={t('Address')} placeholder="https://…" maxLength={300} value={b.href} onChange={e => onChange({ ...b, href: e.target.value.trim() })} />
              {b.href && !isSafeHref(b.href) && <p className="mt-1 text-xs font-semibold text-rose-600">{t('Use an address that starts with https://, /, #, tel: or mailto:.')}</p>}
            </div>
          )}
        </div>
        <TriField label={t('Button text')} value={b.label} onChange={label => onChange({ ...b, label })} placeholder={{ en: def, bn: def, ar: def }} hint={t('Empty = “{text}” (in each language).', { text: def })} />
      </div>
    </div>
  );
};
