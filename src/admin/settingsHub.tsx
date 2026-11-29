import React, { useEffect, useRef, useState } from 'react';
import { Building2, CalendarClock, CreditCard, FileText, Globe, Loader2, Megaphone, Plug, ShieldCheck, BellRing, UserRound, Palette, ArrowRight } from 'lucide-react';
import type { BillingConfig } from '../../shared/billing';
import { BrandingPage } from './brandingAdmin';
import { SeoPage } from './seoAdmin';
import { AvailabilityPage, BackupPage, ContactCard, IntegrationsPage, ModulesCard, PaymentMethodsCard, SecurityPage, SocialLinksCard, TypesPage, type SiteDocT } from './pages';
import { BillingSettings, type BillingSection } from './billing/Settings';
import { billingApi } from './billing/shared';
import { EmbedCtx } from './ui';
import { useT } from './i18n';
import { SkySettingsCard } from './sky';
import { AuditLogPage } from './money/AuditLog';
import { SETTINGS_GO, takePendingSettings, type SettingsGo } from './settingsNav';
import { AiKeysCard, CallbacksCard, IntegrationsOverview, SocialPostingCard, TrackingCard, WhatsAppSection, useHubStatus, type HubSection } from './integrationsAdmin';
import { PopupCard, ReviewDisplayCard, TickerCard } from './promotionsAdmin';
import { LanguagesCard, WhatsNewCard } from './websiteSettings';

/**
 * Settings: one place, in tabs, for everything you set once, grouped the way the owner's other project groups them.
 * Each tab has a header (icon, title, one line on what it holds) and chips that jump to its sections.
 *
 * Profile vs Website: "Profile & business" is WHO you are and HOW people reach you (contact details, WhatsApp,
 * social links, which parts of the business are switched on); "Website" is HOW THE SITE LOOKS (photo and logo in the
 * header, search and share previews, languages). Promotions are the things you change often (announcement bar,
 * pop-up, how reviews show). Pages that used to be separate menu items keep working: they open their tab here.
 */
export type SettingsTab = 'profile' | 'documents' | 'payments' | 'bookings' | 'reminders' | 'website' | 'promotions' | 'integrations' | 'security';

type TabInfo = { id: SettingsTab; label: string; desc: string; icon: React.ReactNode; site: boolean };
export const SETTINGS_TABS: TabInfo[] = [
  { id: 'profile', label: 'Profile & business', desc: 'Who you are and how people reach you: contact details, WhatsApp, social links, and which parts of the business are switched on.', icon: <Building2 size={15} />, site: true },
  { id: 'documents', label: 'Invoices & documents', desc: 'Your details on quotations and invoices, currencies, numbering and the price list.', icon: <FileText size={15} />, site: false },
  { id: 'payments', label: 'Payments', desc: 'How clients and students pay you, for bookings and on invoices.', icon: <CreditCard size={15} />, site: true },
  { id: 'bookings', label: 'Bookings', desc: 'When people can book you, and the kinds of sessions they can book.', icon: <CalendarClock size={15} />, site: true },
  { id: 'reminders', label: 'Reminders', desc: 'Automatic payment and renewal reminders by email, and your daily summary.', icon: <BellRing size={15} />, site: false },
  { id: 'website', label: 'Website', desc: 'How the site looks: your photo and logo in the header, search and share previews, languages and the version.', icon: <Globe size={15} />, site: true },
  { id: 'promotions', label: 'Promotions', desc: 'Announcement bar, offer pop-up and how reviews show: the things you change often.', icon: <Megaphone size={15} />, site: true },
  { id: 'integrations', label: 'Integrations', desc: 'Email, WhatsApp, meetings, AI, tracking and social accounts. Keys stay on the server and are never shown.', icon: <Plug size={15} />, site: true },
  { id: 'security', label: 'Security & backup', desc: 'Your password, signed-in devices and backups of all your data.', icon: <ShieldCheck size={15} />, site: true },
];
export const isSettingsTab = (v: unknown): v is SettingsTab => SETTINGS_TABS.some(x => x.id === v);
/** Old tab ids (saved in browsers, bookmarks) → the tab that holds them now. */
const TAB_ALIAS: Record<string, SettingsTab> = { branding: 'website' };
/** A saved or linked tab id, mapped to a tab that exists (unknown → Profile & business). */
export const normalizeSettingsTab = (v: unknown): SettingsTab => (isSettingsTab(v) ? v : TAB_ALIAS[String(v)] || 'profile');

/** Old menu entries → the Settings tab that now holds them (bookmarks, saved last page, links inside pages). */
export const OLD_PAGE_TAB: Record<string, SettingsTab> = {
  branding: 'website', seo: 'website', availability: 'bookings', types: 'bookings', 'billing-settings': 'documents',
  integrations: 'integrations', security: 'security', backup: 'security',
  // moved in the Settings regrouping (Promotions, Integrations hub)
  promotions: 'promotions', whatsapp: 'integrations', tracking: 'integrations', profile: 'profile', languages: 'website',
};
/** The section an old menu entry scrolls to inside its tab. */
export const OLD_PAGE_SECTION: Record<string, string> = {
  branding: 'branding', seo: 'seo', availability: 'availability', types: 'types', backup: 'backup', security: 'password',
  whatsapp: 'whatsapp', tracking: 'tracking', languages: 'languages',
};

type P = { doc: SiteDocT; update: (patch: Partial<SiteDocT>) => void; flash: (k: 'ok' | 'err', t: string) => void };

/** A part of the billing settings, loaded on its own (it saves with its own button). */
const BillingPart = ({ section, doc, flash }: { section: BillingSection; doc: SiteDocT; flash: P['flash'] }) => {
  const [cfg, setCfg] = useState<BillingConfig | null>(null);
  const [err, setErr] = useState('');
  useEffect(() => { billingApi<{ config: BillingConfig }>('config').then(r => setCfg(r.config)).catch(e => setErr(e.message)); }, []);
  if (err) return <p className="text-sm text-red-400">{err}</p>;
  if (!cfg) return <div className="flex justify-center py-10"><Loader2 className="animate-spin text-fuchsia-400" /></div>;
  const s = doc.settings;
  return <BillingSettings section={section} cfg={cfg} onSaved={setCfg} flash={flash} site={{ email: s.email || '', phone: s.phone || '', address: s.address || '', website: s.website || '' }} />;
};

/** Profile vs Website, said once at the top of Profile & business (the owner asked how the other project splits them). */
const ProfileVsWebsite = ({ onWebsite }: { onWebsite: () => void }) => {
  const t = useT();
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <div className="rounded-2xl border border-fuchsia-400/40 bg-fuchsia-500/[0.04] p-4">
        <p className="flex items-center gap-2 font-bold text-a-ink"><UserRound size={16} className="text-fuchsia-600" aria-hidden />{t('Profile & business (this tab)')}</p>
        <p className="mt-1 text-sm text-a-muted">{t('Who you are and how people reach you. Change your number or email once here: the website, invoices, emails and the WhatsApp button all follow.')}</p>
      </div>
      <button type="button" onClick={onWebsite} className="rounded-2xl border border-a-line p-4 text-start transition hover:border-fuchsia-400/50">
        <p className="flex items-center gap-2 font-bold text-a-ink"><Palette size={16} className="text-fuchsia-600" aria-hidden />{t('Website')}<ArrowRight size={14} className="ms-auto text-a-faint rtl:rotate-180" aria-hidden /></p>
        <p className="mt-1 text-sm text-a-muted">{t('How the site looks: your photo and logo in the header, the phone bar, search and share previews, languages.')}</p>
      </button>
    </div>
  );
};

/** `group`: the body is a page of several cards, so the section gets its own heading (a single card has its own title). */
type Section = { id: string; label: string; hint?: string; group?: boolean; body: React.ReactNode };

export const SettingsPage = ({ tab, onTab, onLogout, go, extra, ...p }: P & {
  tab: SettingsTab; onTab: (t: SettingsTab) => void; onLogout: () => void;
  /** Opens another dashboard page (Reviews, What's new …). */
  go?: (page: string) => void;
  /** Extra sections from other areas, e.g. { profile: <SkySettingsCard /> } (shown at the end of that tab). */
  extra?: Partial<Record<SettingsTab, { id: string; label: string; body: React.ReactNode }[]>>;
}) => {
  const t = useT();
  const cur = SETTINGS_TABS.find(x => x.id === tab) || SETTINGS_TABS[0];
  const hub = useHubStatus(tab === 'integrations');
  const [scrollTo, setScrollTo] = useState<string | null>(null);
  const jump = (id: string) => document.getElementById(`set-${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });

  // goSettings(tab, section) from another page: switch tab, then scroll once the section is on screen.
  const onTabRef = useRef(onTab); onTabRef.current = onTab;
  useEffect(() => {
    const handle = (g: SettingsGo | null) => { if (!g) return; const tb = normalizeSettingsTab(g.tab); onTabRef.current(tb); if (g.section) setScrollTo(g.section); };
    handle(takePendingSettings());
    const on = (e: Event) => { takePendingSettings(); handle((e as CustomEvent<SettingsGo>).detail); };
    window.addEventListener(SETTINGS_GO, on);
    return () => window.removeEventListener(SETTINGS_GO, on);
  }, []);
  useEffect(() => {
    if (!scrollTo) return;
    const id = window.setTimeout(() => { jump(scrollTo); setScrollTo(null); }, 120);
    return () => window.clearTimeout(id);
  }, [scrollTo, tab, hub.status]);

  const openHub = (s: HubSection) => jump(s);
  const status = hub.status;
  const wait = <div className="flex justify-center py-8"><Loader2 className="animate-spin text-fuchsia-400" /></div>;

  const sections = (): Section[] => {
    switch (tab) {
      case 'profile': return [
        { id: 'contact', label: t('Contact details'), body: <ContactCard doc={p.doc} update={p.update} /> },
        { id: 'social', label: t('Social links'), body: <SocialLinksCard doc={p.doc} update={p.update} /> },
        { id: 'modules', label: t('Modules'), body: <ModulesCard doc={p.doc} update={p.update} /> },
        { id: 'sky', label: t('Dashboard clock, prayer times and weather'), body: <SkySettingsCard doc={p.doc} update={p.update} /> },
      ];
      case 'documents': return [{ id: 'documents', group: true, label: t('Invoices & documents'), body: <BillingPart section="documents" doc={p.doc} flash={p.flash} /> }];
      case 'payments': return [
        { id: 'methods', label: t('Payment methods'), body: <PaymentMethodsCard doc={p.doc} update={p.update} /> },
        { id: 'qr', group: true, label: t('Bangla QR'), body: <BillingPart section="payments" doc={p.doc} flash={p.flash} /> },
      ];
      case 'bookings': return [
        { id: 'availability', group: true, label: t('Availability'), body: <AvailabilityPage {...p} /> },
        { id: 'types', group: true, label: t('Session types'), body: <TypesPage {...p} /> },
      ];
      case 'reminders': return [{ id: 'reminders', group: true, label: t('Reminders'), body: <>
        <BillingPart section="reminders" doc={p.doc} flash={p.flash} />
        <p className="mt-4 text-sm text-a-muted">{t('Booking reminders by WhatsApp are set in Integrations → WhatsApp.')} <button type="button" className="font-semibold text-fuchsia-600 hover:underline" onClick={() => { onTab('integrations'); setScrollTo('whatsapp'); }}>{t('Open')}</button></p>
      </> }];
      case 'website': return [
        { id: 'branding', group: true, label: t('Header, photo & logo'), hint: t('Your photo, the mark in the header and footer, and the phone bottom bar. Changes show in the preview straight away.'), body: <BrandingPage {...p} /> },
        { id: 'seo', group: true, label: t('Search & sharing (SEO)'), hint: t('What Google, Bing, AI assistants and shared links show about your site. Leave a field empty to keep the built-in text.'), body: <SeoPage {...p} /> },
        { id: 'languages', label: t('Languages'), body: <LanguagesCard doc={p.doc} update={p.update} /> },
        { id: 'whatsnew', label: t("What's new"), body: <WhatsNewCard doc={p.doc} update={p.update} onOpen={go ? () => go('whats-new') : undefined} /> },
      ];
      case 'promotions': return [
        { id: 'ticker', label: t('Announcement bar'), body: <TickerCard doc={p.doc} update={p.update} /> },
        { id: 'popup', label: t('Offer pop-up'), body: <PopupCard doc={p.doc} update={p.update} /> },
        { id: 'reviews', label: t('Reviews display'), body: <ReviewDisplayCard doc={p.doc} update={p.update} onOpenReviews={go ? () => go('reviews') : undefined} /> },
      ];
      case 'integrations': return [
        { id: 'email', label: t('Email'), body: <IntegrationsPage flash={p.flash} only="email" /> },
        { id: 'whatsapp', group: true, label: 'WhatsApp', body: status ? <WhatsAppSection status={status} doc={p.doc} flash={p.flash} onSaved={hub.reload} /> : wait },
        { id: 'meet', group: true, label: t('Google Meet & Zoom'), body: <IntegrationsPage flash={p.flash} only="meet" /> },
        { id: 'ai', label: t('AI keys'), body: status ? <AiKeysCard status={status} /> : wait },
        { id: 'tracking', label: t('Tracking & ads'), body: <TrackingCard doc={p.doc} update={p.update} /> },
        { id: 'social', label: t('Social posting'), body: status ? <SocialPostingCard status={status} flash={p.flash} onSaved={hub.reload} /> : wait },
        { id: 'callbacks', label: t('Callbacks & webhooks'), body: status ? <CallbacksCard status={status} flash={p.flash} /> : wait },
      ];
      case 'security': return [
        { id: 'password', group: true, label: t('Password & sessions'), body: <SecurityPage flash={p.flash} onLogout={onLogout} /> },
        { id: 'audit', group: true, label: t('Audit log'), body: <AuditLogPage flash={p.flash} /> },
        { id: 'backup', group: true, label: t('Backup'), body: <BackupPage {...p} /> },
      ];
    }
  };
  const list: Section[] = [...sections(), ...(extra?.[tab] || [])];

  return (
    <div>
      <div className="-mx-1 mb-6 overflow-x-auto pb-1">
        <div role="tablist" aria-label={t('Settings')} className="flex w-max gap-1.5 px-1 lg:w-auto lg:flex-wrap">
          {SETTINGS_TABS.map(x => (
            <button key={x.id} role="tab" id={`settings-tab-${x.id}`} aria-controls="settings-panel" aria-selected={tab === x.id} onClick={() => onTab(x.id)}
              className={`inline-flex items-center gap-2 whitespace-nowrap rounded-xl border px-3.5 py-2 text-sm font-semibold transition-colors ${tab === x.id ? 'border-fuchsia-500 bg-fuchsia-500/15 text-a-ink' : 'border-a-line bg-a-surface text-a-muted hover:bg-a-hover hover:text-a-ink'}`}>
              {x.icon}{t(x.label)}
            </button>
          ))}
        </div>
      </div>
      <div role="tabpanel" id="settings-panel" aria-labelledby={`settings-tab-${cur.id}`} key={tab} className="space-y-5">
        <header className="flex items-start gap-3">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-purple-600 to-fuchsia-600 text-white shadow-md shadow-fuchsia-900/20 [&>svg]:h-5 [&>svg]:w-5">{cur.icon}</span>
          <div className="min-w-0">
            <h2 className="font-display text-xl font-extrabold tracking-tight text-a-ink">{t(cur.label)}</h2>
            <p className="text-sm text-a-muted">{t(cur.desc)}</p>
          </div>
        </header>
        {tab === 'profile' && <ProfileVsWebsite onWebsite={() => onTab('website')} />}
        {tab === 'integrations' && (status ? <IntegrationsOverview status={status} doc={p.doc} onOpen={openHub} /> : hub.err ? <p className="text-sm text-rose-600">{hub.err}</p> : wait)}
        {list.length > 1 && (
          <nav aria-label={t('Sections in this tab')} className="flex flex-wrap gap-2">
            {list.map(s => <button key={s.id} type="button" onClick={() => jump(s.id)} className="rounded-full border border-a-line bg-a-surface px-3 py-1 text-sm font-semibold text-a-ink-2 transition hover:border-fuchsia-400/60 hover:text-a-ink">{s.label}</button>)}
          </nav>
        )}
        <EmbedCtx.Provider value={true}>
          {list.map(s => (
            <section key={s.id} id={`set-${s.id}`} aria-label={s.label} className="scroll-mt-24">
              {s.group && list.length > 1 && <h3 className="mb-1 mt-3 font-display text-base font-bold text-a-ink">{s.label}</h3>}
              {s.hint && <p className="mb-3 max-w-3xl text-sm text-a-muted">{s.hint}</p>}
              {s.body}
            </section>
          ))}
        </EmbedCtx.Provider>
      </div>
    </div>
  );
};
