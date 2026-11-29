import React from 'react';
import { TeamNotifyCard, TeamPayCard, TeamRolesCard } from '../team/TeamSettings';
import { WEBSITE_SETTINGS_SECTIONS } from '../website';
import { AmcDefaultsSection, JobStagesSection, ServiceHoursSection } from '../services';
import { AttendanceSection, CertificatesSection, ClassTimesSection, EnrolmentSection, FeeRulesSection, ProgramDefaultsSection, TeacherProfileSection } from '../tutoring';
import {
  Bell, BellRing, Bot, Briefcase, Building2, CreditCard, FileText, GraduationCap, History, House, Languages, LayoutTemplate,
  Megaphone, PanelsTopLeft, Palette, Plug, Puzzle, Scale, ScrollText, Settings2, ShieldCheck, ShoppingBag, UserRound, UsersRound, Wrench,
  Library, HeartHandshake, KeyRound, FileDown,
} from 'lucide-react';
import type { SiteDocT } from '../pages';
import { KNOWLEDGE_SETTINGS } from '../knowledge/module';
import { COMMUNITY_SETTINGS } from '../community/module';
import { SHOP_SETTINGS } from '../shop/module';
import { USERS_SETTINGS } from '../users/module';
import { PORTAL_SETTINGS } from '../portal/module';
import { CONNECT_SETTINGS } from '../connect/module';
import { OUTREACH_SETTINGS } from '../outreach/module';
import { EXPORT_SETTINGS } from '../export/module';

/**
 * Settings: the tabs, the groups the Control Center shows them in, and the registry other areas add their sections to.
 *
 * Tab ids are fixed (other areas link to them with goSettings(tab, section) from src/admin/settingsNav.ts). Old ids
 * saved in browsers and bookmarks keep working through TAB_ALIAS.
 */
export type SettingsTab =
  | 'home' | 'profile' | 'modules'
  | 'site-look' | 'header-footer' | 'home-portfolio' | 'search-languages' | 'legal' | 'version'
  | 'tutoring' | 'services' | 'knowledge' | 'community' | 'team' | 'store' | 'marketing'
  | 'documents' | 'payments' | 'reminders'
  | 'integrations' | 'assistant' | 'notifications'
  | 'users' | 'design-export' | 'audit' | 'security' | 'maintenance';

export type SettingsGroup = 'workspace' | 'website' | 'mywork' | 'money' | 'connections' | 'admin';
export const SETTINGS_GROUPS: { id: SettingsGroup; label: string }[] = [
  { id: 'workspace', label: 'Workspace' }, { id: 'website', label: 'Website' }, { id: 'mywork', label: 'My work' },
  { id: 'money', label: 'Money' }, { id: 'connections', label: 'Connections' }, { id: 'admin', label: 'Admin' },
];

export type TabInfo = {
  id: SettingsTab; label: string; desc: string; icon: React.ReactNode;
  /** The tab edits the site document (the dashboard's save bar shows). */
  site: boolean;
  group?: SettingsGroup;
  /** Module (shared/features.ts) the tab belongs to: greyed with "Turn on in Modules" while it is off. */
  feature?: string;
};

export const SETTINGS_TABS: TabInfo[] = [
  { id: 'home', label: 'Control Center', desc: 'Everything you set once, in one place: setup progress, quick switches and what needs a look.', icon: <Settings2 size={15} />, site: true },
  { id: 'profile', group: 'workspace', label: 'My profile', desc: 'Who you are and how people reach you: identity, name, contact details, call menu, social links and time zone.', icon: <UserRound size={15} />, site: true },
  { id: 'modules', group: 'workspace', label: 'Modules Store', desc: 'Choose the parts of the site and dashboard you use. Switched-off parts are hidden; nothing is deleted.', icon: <Puzzle size={15} />, site: true },
  { id: 'site-look', group: 'website', label: 'Site look', desc: 'Colours, gradient and theme of the website.', icon: <Palette size={15} />, site: true },
  { id: 'header-footer', group: 'website', label: 'Header & footer', desc: 'Your photo and logo, the menu links, the phone bar and the footer.', icon: <PanelsTopLeft size={15} />, site: true },
  { id: 'home-portfolio', group: 'website', label: 'Home & portfolio', desc: 'The sections of the home page, their order and the hero buttons.', icon: <House size={15} />, site: true },
  { id: 'search-languages', group: 'website', label: 'Search & languages', desc: 'What Google, AI assistants and shared links show, the website languages and AI agents.', icon: <Languages size={15} />, site: true },
  { id: 'legal', group: 'website', label: 'Legal pages', desc: 'Your privacy policy and terms in English, Bangla and Arabic.', icon: <Scale size={15} />, site: true },
  { id: 'version', group: 'website', label: 'Version', desc: 'What’s new on the website and the version badge.', icon: <History size={15} />, site: true },
  { id: 'tutoring', group: 'mywork', feature: 'tutoring', label: 'Tutoring', desc: 'Classes and programs: enrolment, booking hours and session types.', icon: <GraduationCap size={15} />, site: true },
  { id: 'services', group: 'mywork', feature: 'services', label: 'Services', desc: 'Service bookings, leads and client work.', icon: <Briefcase size={15} />, site: true },
  { id: 'knowledge', group: 'mywork', feature: 'knowledge', label: 'Knowledge', desc: 'Books, lectures and talks, events and invitations, and questions and answers.', icon: <Library size={15} />, site: true },
  { id: 'community', group: 'mywork', feature: 'community', label: 'Community', desc: 'Campaigns, donations and the zakat fund, volunteers and impact reports.', icon: <HeartHandshake size={15} />, site: true },
  { id: 'team', group: 'mywork', feature: 'team', label: 'Team', desc: 'Team members, assignments and pay.', icon: <UsersRound size={15} />, site: true },
  { id: 'store', group: 'mywork', feature: 'store', label: 'Store', desc: 'Shop pages, orders and delivery.', icon: <ShoppingBag size={15} />, site: true },
  { id: 'marketing', group: 'mywork', feature: 'marketing', label: 'Marketing', desc: 'Announcement bar, offer pop-up, how reviews show, and your pages.', icon: <Megaphone size={15} />, site: true },
  { id: 'documents', group: 'money', label: 'Documents', desc: 'Your details on quotations and invoices, currencies, numbering and the price list.', icon: <FileText size={15} />, site: false },
  { id: 'payments', group: 'money', label: 'Payments', desc: 'How clients and students pay you, for bookings and on invoices.', icon: <CreditCard size={15} />, site: true },
  { id: 'reminders', group: 'money', label: 'Reminders', desc: 'Automatic payment and renewal reminders by email, and your daily summary.', icon: <BellRing size={15} />, site: false },
  { id: 'integrations', group: 'connections', label: 'Integrations', desc: 'Email, meetings, AI, tracking and social accounts. Keys stay on the server and are never shown.', icon: <Plug size={15} />, site: true },
  { id: 'assistant', group: 'connections', label: 'Assistant & WhatsApp', desc: 'Automatic WhatsApp messages and alerts, and the website assistant.', icon: <Bot size={15} />, site: true },
  { id: 'notifications', group: 'connections', label: 'Notifications', desc: 'Which events alert you, and how: the dashboard bell, email or WhatsApp.', icon: <Bell size={15} />, site: true },
  { id: 'users', group: 'admin', feature: 'team.logins', label: 'Users & roles', desc: 'Staff logins and what each role may see and change.', icon: <KeyRound size={15} />, site: false },
  { id: 'design-export', group: 'admin', label: 'Design export', desc: 'A master prompt and a settings template for a new site, made from the modules you chose.', icon: <FileDown size={15} />, site: false },
  { id: 'audit', group: 'admin', label: 'Audit log', desc: 'Sign-ins, settings saves and deletes, with who and when.', icon: <ScrollText size={15} />, site: false },
  { id: 'security', group: 'admin', label: 'Security & backup', desc: 'Your password, signed-in devices and backups of all your data.', icon: <ShieldCheck size={15} />, site: true },
  { id: 'maintenance', group: 'admin', label: 'Maintenance mode', desc: 'Show visitors a polite “Back soon” page while you work on the site.', icon: <Wrench size={15} />, site: true },
];

/** Cards shown in the Control Center that open nothing yet (later phases). */
export const LATER_CARDS: { group: SettingsGroup; label: string; desc: string; icon: React.ReactNode; phase: 2 | 3 }[] = [];

export const isSettingsTab = (v: unknown): v is SettingsTab => SETTINGS_TABS.some(x => x.id === v);

/** Old tab ids (saved in browsers, bookmarks, links in other pages) → the tab that holds them now. */
export const TAB_ALIAS: Record<string, SettingsTab> = {
  branding: 'header-footer', website: 'header-footer', bookings: 'tutoring', promotions: 'marketing',
  seo: 'search-languages', languages: 'search-languages', whatsapp: 'assistant', backup: 'security', control: 'home',
};
/** A saved or linked tab id, mapped to a tab that exists (unknown → the Control Center). */
export const normalizeSettingsTab = (v: unknown): SettingsTab => (isSettingsTab(v) ? v : TAB_ALIAS[String(v)] || 'home');

/** Old menu entries → the Settings tab that now holds them (bookmarks, saved last page, links inside pages). */
export const OLD_PAGE_TAB: Record<string, SettingsTab> = {
  branding: 'header-footer', seo: 'search-languages', availability: 'tutoring', types: 'tutoring', 'billing-settings': 'documents',
  integrations: 'integrations', security: 'security', backup: 'security',
  promotions: 'marketing', whatsapp: 'assistant', tracking: 'integrations', profile: 'profile', languages: 'search-languages',
};
/** The section an old menu entry scrolls to inside its tab. */
export const OLD_PAGE_SECTION: Record<string, string> = {
  branding: 'branding', seo: 'seo', availability: 'availability', types: 'types', backup: 'backup', security: 'password',
  whatsapp: 'whatsapp', tracking: 'tracking', languages: 'languages',
};

/** The sections each tab has itself (labels in English, shown through t()). Bodies are drawn in sectionBody. */
export type SectionInfo = { id: string; label: string; hint?: string; group?: boolean };
export const BUILTIN: Record<SettingsTab, SectionInfo[]> = {
  home: [],
  profile: [
    { id: 'identity', label: 'Identity type' }, { id: 'names', label: 'Name & title' }, { id: 'contact', label: 'Contact details' },
    { id: 'callmenu', label: 'Call menu' }, { id: 'social', label: 'Social links' }, { id: 'timezone', label: 'Time zone' },
    { id: 'sky', label: 'Dashboard clock, prayer times and weather' },
  ],
  modules: [{ id: 'store', label: 'Modules', group: true }],
  'site-look': [],
  'header-footer': [],
  'home-portfolio': [],
  'search-languages': [
    { id: 'seo', group: true, label: 'Search & sharing (SEO)', hint: 'What Google, Bing, AI assistants and shared links show about your site. Leave a field empty to keep the built-in text.' },
    { id: 'languages', label: 'Languages' }, { id: 'agents', label: 'AI agents' },
  ],
  legal: [{ id: 'legal', label: 'Legal pages', group: true }],
  version: [{ id: 'whatsnew', label: "What's new" }],
  tutoring: [],
  services: [],
  knowledge: [], community: [], users: [], 'design-export': [],
  team: [], store: [],
  marketing: [{ id: 'ticker', label: 'Announcement bar' }, { id: 'popup', label: 'Offer pop-up' }, { id: 'reviews', label: 'Reviews display' }],
  documents: [{ id: 'documents', group: true, label: 'Invoices & documents' }],
  payments: [{ id: 'methods', label: 'Payment methods' }, { id: 'qr', group: true, label: 'Bangla QR' }],
  reminders: [{ id: 'reminders', group: true, label: 'Reminders' }],
  integrations: [
    { id: 'email', label: 'Email' }, { id: 'meet', group: true, label: 'Google Meet & Zoom' }, { id: 'ai', label: 'AI keys' },
    { id: 'tracking', label: 'Tracking & ads' }, { id: 'social', label: 'Social posting' }, { id: 'callbacks', label: 'Callbacks & webhooks' },
  ],
  assistant: [{ id: 'whatsapp', group: true, label: 'WhatsApp' }, { id: 'website-assistant', label: 'Website assistant' }],
  notifications: [{ id: 'notify', label: 'Notifications', group: true }],
  audit: [{ id: 'audit', group: true, label: 'Audit log' }],
  security: [{ id: 'password', group: true, label: 'Password & sessions' }, { id: 'backup', group: true, label: 'Backup' }],
  maintenance: [{ id: 'maintenance', label: 'Maintenance mode', group: true }],
};

/* ------------------------------------------------------------------ the section registry */

/** What every settings section component receives. */
export type SectionProps = { doc: SiteDocT; update: (patch: Partial<SiteDocT>) => void; flash: (k: 'ok' | 'err', t: string) => void };

export type RegisteredSection = {
  /** Unique inside the tab; goSettings(tab, id) scrolls to it. */
  id: string;
  /** English label, shown through t(): add its Bangla and Arabic to your bn-/ar- dictionary files. */
  label: string;
  /** One line under the label (English, through t()). */
  hint?: string;
  /** The body is several cards (the section gets its own heading). */
  group?: boolean;
  component: React.ComponentType<SectionProps>;
  /** Shown only while this module or part is on (shared/features.ts featureOn). */
  feature?: string;
};

/**
 * Sections other areas provide, by tab. Add yours here (import your component at the top of this file):
 *
 *   'site-look': [{ id: 'colours', label: 'Colours & theme', component: SiteLookColours }],
 *
 * They are shown after the tab's own sections. While a tab listed in COMING has no section yet, it shows a
 * "Coming with this update" card that names what is coming.
 */
/** Website look, header & footer and home sections (src/admin/website). */
const fromWebsite = (tab: keyof typeof WEBSITE_SETTINGS_SECTIONS): RegisteredSection[] =>
  WEBSITE_SETTINGS_SECTIONS[tab].map(x => ({ id: x.id, label: x.label, group: x.group, component: x.Component }));

export const SETTINGS_SECTIONS: Record<SettingsTab, RegisteredSection[]> = {
  home: [], profile: [], modules: [],
  'site-look': fromWebsite('site-look'), // SITE LOOK: colours, gradient, theme
  'header-footer': fromWebsite('header-footer'), // HEADER & FOOTER: menu links, buttons, phone bar, footer links
  'home-portfolio': fromWebsite('home-portfolio'), // HOME & PORTFOLIO: home sections and order, hero buttons
  'search-languages': [], legal: [],
  version: [], // VERSION: timeline by day, live stamp, footer badge
  tutoring: [
    { id: 'enrolment', label: 'Enrolment', component: EnrolmentSection },
    { id: 'teacher', label: 'Teacher profile', component: TeacherProfileSection },
    { id: 'class-times', label: 'Class times & class types', group: true, component: ClassTimesSection },
    { id: 'fees', label: 'Fee rules', component: FeeRulesSection, feature: 'tutoring.fees' },
    { id: 'attendance', label: 'Attendance', component: AttendanceSection, feature: 'tutoring.attendance' },
    { id: 'programs', label: 'Programs', component: ProgramDefaultsSection, feature: 'tutoring.programs' },
    { id: 'certificates', label: 'Certificates', component: CertificatesSection, feature: 'tutoring.certificates' },
  ],
  services: [
    { id: 'hours', label: 'Service hours & session types', group: true, component: ServiceHoursSection },
    { id: 'jobs', label: 'Job stages', component: JobStagesSection, feature: 'services.jobs' },
    { id: 'amc', label: 'AMC plans', component: AmcDefaultsSection, feature: 'services.amc' },
  ],
  team: [
    { id: 'roles', label: 'Team roles', component: TeamRolesCard },
    { id: 'pay', label: 'Team pay', component: TeamPayCard, feature: 'team.pay' },
    { id: 'notify', label: 'Notify on new assignment', component: TeamNotifyCard, feature: 'team.assignments' },
  ],
  knowledge: [], community: [], users: [], 'design-export': [],
  store: [], // STORE: shop pages, delivery, downloads (src/admin/shop/module.tsx)
  marketing: [], // MARKETING: pages manager, blog and media categories
  documents: [], payments: [], reminders: [], integrations: [], assistant: [], notifications: [], audit: [], security: [], maintenance: [],
};

/** What each empty slot is waiting for (English, shown through t()). */
export const COMING: Partial<Record<SettingsTab, string[]>> = {
  store: ['Shop pages and cart', 'Delivery charges and areas', 'Secure downloads'],
  knowledge: ['Books', 'Lectures & talks', 'Events and invitations', 'Questions and answers'],
  community: ['Campaigns', 'Donations and the zakat fund', 'Volunteers', 'Impact reports'],
  users: ['Staff logins', 'Roles and permissions'],
  'design-export': ['Master prompt', 'Settings template'],
};

/* Phase 2 and 3 areas add their sections from src/admin/<area>/module.tsx (after each tab's own sections). */
for (const extra of [KNOWLEDGE_SETTINGS, COMMUNITY_SETTINGS, SHOP_SETTINGS, USERS_SETTINGS, PORTAL_SETTINGS, CONNECT_SETTINGS, OUTREACH_SETTINGS, EXPORT_SETTINGS]) {
  for (const [tab, list] of Object.entries(extra) as [SettingsTab, RegisteredSection[]][]) SETTINGS_SECTIONS[tab].push(...list);
}
