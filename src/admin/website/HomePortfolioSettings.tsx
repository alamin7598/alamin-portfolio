import React, { useState } from 'react';
import { ArrowDown, ArrowUp, Briefcase, FileText, GraduationCap, GripVertical, LayoutList, Lock, MousePointerClick, RotateCcw, Shuffle } from 'lucide-react';
import { Card, Pill, Toggle, btnGhost, input } from '../ui';
import { useT } from '../i18n';
import { JourneyPage } from '../pages';
import { ButtonEditor, ChoiceCard, TriField, moveIn, useActionDefaults, useLook, type SectionProps } from './shared';
import {
  DEFAULT_SITE_LOOK, chooserCategories, defaultSections, homeSectionMeta, pickTri, sectionFeatureOn, typesOfCategory,
  type HomeSection,
} from '../../../shared/siteLook';
import { featureOn, identityOf } from '../../../shared/features';
import type { BookingCategory } from '../../../shared/appointments';

/** Settings → Home & portfolio: the hero's two buttons, the home sections and their order, the booking chooser, About, CV. */

/** Home page top: the two big buttons under the hero (default “Book a Class” and “Hire Me for a Project”). */
export const HeroButtonsCard = (props: SectionProps) => {
  const t = useT();
  const { look, set } = useLook(props);
  const person = identityOf(props.doc.settings) === 'person';
  const def = useActionDefaults(person);
  const [a, b] = look.heroButtons;
  const setBtn = (i: number, v: typeof a) => set(x => ({ ...x, heroButtons: x.heroButtons.map((y, k) => (k === i ? v : y)) }));
  const text = (x: typeof a) => pickTri(x.label, t.lang) || def(x.action);
  return (
    <Card title={<span className="flex items-center gap-2"><MousePointerClick size={18} className="text-fuchsia-600" aria-hidden />{t('Home page top: buttons')}</span>}
      hint={t('Two big buttons under your name at the top of the home page. “Book tutoring” and “Book a service” open the booking list with only that kind of session.')}>
      <div className="mb-5 flex flex-wrap items-center justify-center gap-3 rounded-2xl border border-a-line bg-a-page p-5" data-testid="hero-buttons-preview">
        {a.show && <span className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-purple-600 to-fuchsia-600 px-5 py-2.5 text-sm font-bold text-white shadow"><GraduationCap size={16} aria-hidden />{text(a)}</span>}
        {b.show && <span className="inline-flex items-center gap-2 rounded-full border-2 border-fuchsia-400/70 px-5 py-2 text-sm font-bold text-fuchsia-700"><Briefcase size={16} aria-hidden />{text(b)}</span>}
        {!a.show && !b.show && <span className="text-sm text-a-faint">{t('No buttons: the top of the page shows only your name and titles.')}</span>}
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <section className="rounded-2xl border border-a-line p-4"><h4 className="mb-3 font-bold text-a-ink">{t('First button (filled)')}</h4><ButtonEditor testId="hero-btn-1" b={a} person={person} onChange={v => setBtn(0, v)} /></section>
        <section className="rounded-2xl border border-a-line p-4"><h4 className="mb-3 font-bold text-a-ink">{t('Second button (outline)')}</h4><ButtonEditor testId="hero-btn-2" b={b} person={person} onChange={v => setBtn(1, v)} /></section>
      </div>
      <button type="button" className={`${btnGhost} mt-4`} onClick={() => set(x => ({ ...x, heroButtons: DEFAULT_SITE_LOOK.heroButtons }))}><RotateCcw size={14} />{t('Restore the default buttons')}</button>
    </Card>
  );
};

/** Names of the home sections, in the dashboard's language. */
const useSectionNames = () => {
  const t = useT();
  const n: Record<string, [string, string]> = {
    hero: [t('Top of the page (hero)'), t('Your photo, name, titles and the two buttons. Always first.')],
    finder: [t('“What are you looking for?”'), t('Quick choices that lead visitors to the right service.')],
    glance: [t('At a glance'), t('Short story, numbers and facts.')],
    services: [t('Services'), t('Your service cards.')],
    teaching: [t('Tutoring'), t('Quran classes teaser with the free trial button.')],
    programs: [t('Programs & seminars'), t('Open batches and seminars with enrolment.')],
    knowledge: [t('Latest lectures & books'), t('The newest lectures and your books (Knowledge).')],
    projects: [t('Projects'), t('The latest three projects.')],
    about: [t('About me'), t('Your profile card with contact details.')],
    journey: [t('Journey & skills'), t('Current focus and timeline.')],
    platforms: [t('Platforms'), t('Platforms and workflows you use.')],
    automations: [t('Automations'), t('The AI automation showcase.')],
    media: [t('Videos & photos'), t('Your videos and photo gallery.')],
    reviews: [t('Reviews'), t('Reviews from students and clients.')],
    team: [t('My team'), t('Chosen team members.')],
    community: [t('Community work'), t('Ongoing campaigns and their impact.')],
    blog: [t('Blog'), t('The latest articles.')],
    faq: [t('FAQ'), t('Frequently asked questions.')],
    leadMagnet: [t('Free guide'), t('The free PDF offer (shows once it has a file).')],
    contact: [t('Contact & booking'), t('Contact details and the booking form.')],
  };
  return (k: string) => n[k] || [k, ''];
};

/** Sections & order: every home section with on/off, drag or arrows to reorder; modules that are off are marked. */
export const SectionsCard = (props: SectionProps) => {
  const t = useT();
  const { look, set } = useLook(props);
  const names = useSectionNames();
  const [drag, setDrag] = useState<number | null>(null);
  const list = look.sections;
  const setList = (sections: HomeSection[]) => set(x => ({ ...x, sections }));
  // Index 0 is the hero (locked); the rest move freely.
  const move = (i: number, d: -1 | 1) => { if (i + d < 1) return; setList(moveIn(list, i, d)); };
  const dropAt = (to: number) => {
    if (drag === null || drag === to || to < 1) return;
    const c = [...list]; const [it] = c.splice(drag, 1); c.splice(to, 0, it); setList(c); setDrag(to);
  };
  return (
    <Card title={<span className="flex items-center gap-2"><LayoutList size={18} className="text-fuchsia-600" aria-hidden />{t('Home page sections & order')}</span>}
      hint={t('Switch sections on or off and put them in the order you like: drag a row, or use the arrows. Sections of a switched-off module never show, even when they are on here.')}
      action={<button type="button" className={btnGhost} onClick={() => confirm(t('Put every section back in its original order and state?')) && setList(defaultSections())}><RotateCcw size={14} />{t('Restore the default order')}</button>}>
      <ol className="space-y-2" data-testid="home-sections">
        {list.map((s, i) => {
          const meta = homeSectionMeta(s.key);
          const [name, hint] = names(s.key);
          const locked = !!meta?.locked;
          const moduleOff = !sectionFeatureOn(s.key, props.doc.settings);
          return (
            <li key={s.key} data-key={s.key}
              draggable={!locked} onDragStart={() => setDrag(i)} onDragEnd={() => setDrag(null)}
              onDragOver={e => { if (drag !== null && !locked) { e.preventDefault(); dropAt(i); } }}
              className={`flex items-center gap-3 rounded-2xl border bg-a-surface px-3 py-2.5 transition ${drag === i ? 'border-fuchsia-500 shadow-lg' : 'border-a-line'} ${s.on && !moduleOff ? '' : 'opacity-60'}`}>
              <span className={`shrink-0 ${locked ? 'text-a-faint' : 'cursor-grab text-a-muted active:cursor-grabbing'}`} aria-hidden>{locked ? <Lock size={16} /> : <GripVertical size={18} />}</span>
              <span className="w-6 shrink-0 text-center text-xs font-bold text-a-faint">{i + 1}</span>
              <span className="min-w-0 flex-1">
                <span className="flex flex-wrap items-center gap-2 font-semibold text-a-ink">{name}
                  {meta?.upcoming && <Pill tone="amber">{t('Coming soon')}</Pill>}
                  {moduleOff && <Pill tone="slate">{t('Module off')}</Pill>}
                </span>
                {hint && <span className="block truncate text-xs text-a-muted">{hint}</span>}
              </span>
              {!locked && (
                <span className="flex shrink-0 items-center">
                  <button type="button" className="flex h-9 w-9 items-center justify-center rounded-lg text-a-muted hover:bg-a-hover hover:text-a-ink disabled:opacity-30" aria-label={t('Move {name} up', { name })} disabled={i <= 1} onClick={() => move(i, -1)}><ArrowUp size={15} /></button>
                  <button type="button" className="flex h-9 w-9 items-center justify-center rounded-lg text-a-muted hover:bg-a-hover hover:text-a-ink disabled:opacity-30" aria-label={t('Move {name} down', { name })} disabled={i === list.length - 1} onClick={() => move(i, 1)}><ArrowDown size={15} /></button>
                  <span className="ms-1"><Toggle checked={s.on} onChange={on => setList(list.map((x, k) => (k === i ? { ...x, on } : x)))}><span className="sr-only">{name}</span></Toggle></span>
                </span>
              )}
            </li>
          );
        })}
      </ol>
    </Card>
  );
};

/** Booking chooser: which card comes first, the cards' texts, and what visitors see right now. */
export const BookingChooserCard = (props: SectionProps) => {
  const t = useT();
  const { look, set } = useLook(props);
  const types = props.doc.appointments?.types || [];
  const cats = chooserCategories(types, props.doc.settings, look.bookingFirst);
  const NAME: Record<BookingCategory, string> = { tutoring: t('Tutoring'), service: t('Service') };
  const DESC: Record<BookingCategory, string> = { tutoring: t('Quran classes, a free trial class and programs.'), service: t('Web, AI and IT consultations.') };
  const status = cats.length > 1 ? t('Both kinds can be booked: visitors pick one in the chooser first.')
    : cats.length === 1 ? t('Only {name} sessions can be booked right now: the chooser is skipped and their list opens straight away.', { name: NAME[cats[0]] })
    : t('No session can be booked right now: Book takes visitors to your contact details.');
  const setCard = (c: BookingCategory, patch: Partial<typeof look.chooser.tutoring>) => set(x => ({ ...x, chooser: { ...x.chooser, [c]: { ...x.chooser[c], ...patch } } }));
  return (
    <Card title={<span className="flex items-center gap-2"><Shuffle size={18} className="text-fuchsia-600" aria-hidden />{t('Booking chooser')}</span>}
      hint={t('Every “Book” button (header, hero, floating button, phone bar) first asks: Tutoring or Service? Then the booking list shows only that kind of session (set each session’s kind in Bookings → Session types).')}>
      <p className="mb-4 rounded-xl bg-fuchsia-500/[0.06] px-4 py-3 text-sm font-semibold text-a-ink-2" role="status" data-testid="chooser-status">{status}</p>
      <div className="grid gap-3 sm:grid-cols-2" role="radiogroup" aria-label={t('First card')}>
        {(['tutoring', 'service'] as BookingCategory[]).map(c => {
          const count = typesOfCategory(types, c).length;
          const on = featureOn(props.doc.settings, c === 'tutoring' ? 'tutoring.class-bookings' : 'services.service-bookings');
          return (
            <ChoiceCard key={c} name="chooser-first" on={look.bookingFirst === c} onPick={() => set(x => ({ ...x, bookingFirst: c }))} testId={`chooser-first-${c}`}>
              <span className="flex items-center gap-3 p-1.5">
                <span className="text-3xl" aria-hidden>{c === 'tutoring' ? '🎓' : '💼'}</span>
                <span><span className="block font-bold text-a-ink">{pickTri(look.chooser[c].title, t.lang) || NAME[c]}</span>
                  <span className="block text-xs text-a-muted">{!on ? t('Switched off in Modules') : t('{n} active session types', { n: count })}</span></span>
              </span>
              {look.bookingFirst === c && <span className="mt-1 block px-1.5 text-xs font-bold text-fuchsia-600">{t('Shown first and highlighted')}</span>}
            </ChoiceCard>
          );
        })}
      </div>
      <div className="mt-5 grid gap-4 lg:grid-cols-2">
        {(['tutoring', 'service'] as BookingCategory[]).map(c => (
          <section key={c} className="space-y-3 rounded-2xl border border-a-line p-4">
            <h4 className="font-bold text-a-ink">{c === 'tutoring' ? '🎓' : '💼'} {NAME[c]}</h4>
            <TriField label={t('Card title')} value={look.chooser[c].title} onChange={title => setCard(c, { title })} placeholder={{ en: NAME[c] }} />
            <TriField label={t('Card text')} max={140} value={look.chooser[c].desc} onChange={desc => setCard(c, { desc })} placeholder={{ en: DESC[c] }} hint={t('Empty = the built-in text.')} />
          </section>
        ))}
      </div>
    </Card>
  );
};

/** About page: the editable part of /about (current focus, timeline and skills). */
export const AboutPageSection = (props: SectionProps) => {
  const t = useT();
  return (
    <div className="space-y-3">
      <p className="text-sm text-a-muted">{t('Your profile card on the About page uses your contact details from Profile. Below: the current focus, timeline and skills shown there.')}</p>
      <JourneyPage {...props} />
    </div>
  );
};

/** CV / resume: the link behind every “Download resume” button. */
export const CvLinkCard = (props: SectionProps) => {
  const t = useT();
  const { look, set } = useLook(props);
  const v = look.cvUrl;
  const on = featureOn(props.doc.settings, 'portfolio.cv');
  const [draft, setDraft] = useState(v);
  const ok = !draft || /^(https:\/\/|\/(?!\/))[^\s<>"'\\]*$/.test(draft);
  return (
    <Card title={<span className="flex items-center gap-2"><FileText size={18} className="text-fuchsia-600" aria-hidden />{t('CV / resume link')}</span>}
      hint={t('Where “Download resume” goes: a PDF link (Google Drive, Dropbox, your own file). Empty = the resume file of the site, or a printable page.')}>
      {!on && <p className="mb-3 text-sm font-semibold text-amber-700">{t('The CV part is switched off in Modules.')}</p>}
      <div className="flex flex-wrap gap-2">
        <input className={`${input} min-w-0 flex-1`} dir="ltr" aria-label={t('CV / resume link')} placeholder="https://…/resume.pdf" maxLength={400} value={draft}
          onChange={e => { const x = e.target.value.trim(); setDraft(x); if (!x || /^(https:\/\/|\/(?!\/))[^\s<>"'\\]*$/.test(x)) set(l => ({ ...l, cvUrl: x })); }} />
        {v && <a className={btnGhost} href={v} target="_blank" rel="noopener noreferrer">{t('Open')}</a>}
      </div>
      {!ok && <p className="mt-2 text-xs font-semibold text-rose-600">{t('Use an address that starts with https:// or /.')}</p>}
    </Card>
  );
};
