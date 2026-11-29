import React from 'react';
import {
  BarChart3, BookOpen, Bot, Briefcase, CalendarCheck, CalendarCheck2, CalendarClock, CalendarDays, CircleHelp, ClipboardCheck, ClipboardList,
  Contact, CreditCard, Files, FileText, FolderGit2, GraduationCap, HandCoins, Hammer, Inbox, Layers, LayoutDashboard, LayoutTemplate, Magnet,
  Megaphone, MessageSquareQuote, Newspaper, Package, PlayCircle, Presentation, Receipt, ReceiptText, RotateCcw, Route, Settings2, ShieldCheck,
  ShoppingBag, Sparkles, Star, Tag, UserRound, UsersRound, Wallet, Banknote, Library, Mic, CalendarRange, MessagesSquare, HeartHandshake,
  HandHeart, Handshake, FileBarChart, MonitorPlay, Mail, MessageCircle, KeyRound, ListChecks, type LucideIcon,
} from 'lucide-react';
import { featureOn, identityOf, pageOn, type FeatureSettings } from '../../../shared/features';

/**
 * The dashboard menu, grouped by business (docs/ROADMAP.md, option B):
 *   Dashboard · — My businesses — Tutoring · Services & clients · Portfolio · Knowledge · Community · — Shared — Store · Money ·
 *   Marketing · Team
 *   and Settings pinned at the bottom.
 * Every item is a PageId; src/admin/Dashboard.tsx → PAGE_COMPONENTS says what each one shows. An item is hidden while
 * its module part is off (pageOn in shared/features.ts) and a group is hidden when none of its items is left.
 *
 * Labels are English and translated with t() (Bangla in i18n/bn-menu.ts, Arabic in i18n/ar-menu.ts). The local `t`
 * below only marks them so `npm run check:i18n` sees every menu label.
 */
const t = (s: string) => s;

export type PageId =
  | 'overview' | 'calendar'
  | 'enquiries' | 'programs' | 'class-bookings' | 'class-schedule' | 'students' | 'attendance' | 'teaching' | 'fees' | 'student-reviews'
  | 'leads' | 'service-bookings' | 'clients' | 'quotations' | 'jobs' | 'invoices' | 'receipts' | 'renewals' | 'amc' | 'client-reviews'
  | 'hero' | 'projects' | 'services' | 'journey' | 'platforms' | 'automations' | 'faq'
  | 'books' | 'lectures' | 'events' | 'questions'
  | 'campaigns' | 'donations' | 'volunteers' | 'impact'
  | 'catalog' | 'orders' | 'courses'
  | 'payments' | 'reports'
  | 'blog' | 'media' | 'pages' | 'landing' | 'promos' | 'newsletter' | 'chats'
  | 'team' | 'assignments' | 'payouts' | 'users' | 'my-work'
  | 'settings' | 'account' | 'search' | 'whats-new';

export type NavItem = { id: PageId; label: string; icon: React.ReactNode };
export type NavGroupId = 'dashboard' | 'tutoring' | 'services' | 'portfolio' | 'knowledge' | 'community' | 'store' | 'money' | 'marketing' | 'team' | 'settings';
export type NavGroup = {
  id: NavGroupId;
  label: string;
  Icon: LucideIcon;
  /** Businesses of their own vs shared tools: a small caption ("My businesses", "Shared") starts each section. */
  section?: 'mine' | 'shared';
  /** Settings tabs the ⚙ button opens, first one that exists wins (the business's own tab, then the closest older one). */
  settings?: string[];
  /** Folds with a ▾ chevron (Dashboard and Settings do not). */
  collapsible: boolean;
  items: NavItem[];
};

const i = (id: PageId, label: string, Icon: LucideIcon): NavItem => ({ id, label, icon: <Icon size={16} aria-hidden /> });

export const NAV_GROUPS: NavGroup[] = [
  { id: 'dashboard', label: t('Dashboard'), Icon: LayoutDashboard, collapsible: false, items: [
    i('overview', t('Overview'), LayoutDashboard),
    i('calendar', t('Calendar'), CalendarDays),
  ] },
  { id: 'tutoring', label: t('Tutoring'), Icon: GraduationCap, section: 'mine', settings: ['tutoring', 'bookings'], collapsible: true, items: [
    i('enquiries', t('Enquiries'), Inbox),
    i('programs', t('Programs & Seminars'), Presentation),
    i('class-bookings', t('Class Bookings'), CalendarCheck),
    i('class-schedule', t('Class Schedule'), CalendarClock),
    i('students', t('Students'), GraduationCap),
    i('attendance', t('Attendance'), ClipboardCheck),
    i('teaching', t('Plans & Courses'), BookOpen),
    i('fees', t('Fees & Packages'), Banknote),
    i('student-reviews', t('Student Reviews'), Star),
  ] },
  { id: 'services', label: t('Services & Clients'), Icon: Briefcase, section: 'mine', settings: ['services', 'documents'], collapsible: true, items: [
    i('leads', t('Leads'), Magnet),
    i('service-bookings', t('Service Bookings'), CalendarCheck2),
    i('clients', t('Clients'), Contact),
    i('quotations', t('Quotations'), FileText),
    i('jobs', t('Active Jobs'), Hammer),
    i('invoices', t('Invoices'), Receipt),
    i('receipts', t('Receipts'), ReceiptText),
    i('renewals', t('Renewals'), RotateCcw),
    i('amc', t('AMC Plans'), ShieldCheck),
    i('client-reviews', t('Client Reviews'), MessageSquareQuote),
  ] },
  { id: 'portfolio', label: t('Portfolio'), Icon: LayoutTemplate, section: 'mine', collapsible: true, items: [
    i('hero', t('Hero & Profile'), UserRound),
    i('projects', t('Projects'), FolderGit2),
    i('services', t('Services'), Layers),
    i('journey', t('Journey & Skills'), Route),
    i('platforms', t('Platforms'), Sparkles),
    i('automations', t('Automations'), Bot),
    i('faq', t('FAQ'), CircleHelp),
  ] },
  { id: 'knowledge', label: t('Knowledge'), Icon: Library, section: 'mine', settings: ['knowledge'], collapsible: true, items: [
    i('books', t('Books'), BookOpen),
    i('lectures', t('Lectures & Talks'), Mic),
    i('events', t('Events & Speaking'), CalendarRange),
    i('questions', t('Q&A'), MessagesSquare),
  ] },
  { id: 'community', label: t('Community'), Icon: HeartHandshake, section: 'mine', settings: ['community'], collapsible: true, items: [
    i('campaigns', t('Campaigns'), HeartHandshake),
    i('donations', t('Donations'), HandHeart),
    i('volunteers', t('Volunteers'), Handshake),
    i('impact', t('Impact Reports'), FileBarChart),
  ] },
  { id: 'store', label: t('Store'), Icon: ShoppingBag, section: 'shared', settings: ['store', 'documents'], collapsible: true, items: [
    i('catalog', t('Catalog & Categories'), Package),
    i('orders', t('Orders'), ShoppingBag),
    i('courses', t('Online Courses'), MonitorPlay),
  ] },
  { id: 'money', label: t('Money'), Icon: Wallet, section: 'shared', collapsible: true, items: [
    i('payments', t('Payments'), CreditCard),
    i('reports', t('Reports'), BarChart3),
  ] },
  { id: 'marketing', label: t('Marketing'), Icon: Megaphone, section: 'shared', settings: ['marketing', 'promotions'], collapsible: true, items: [
    i('blog', t('Blog'), Newspaper),
    i('media', t('Media Showcase'), PlayCircle),
    i('pages', t('Pages'), Files),
    i('landing', t('Landing Pages'), Megaphone),
    i('promos', t('Promo Codes'), Tag),
    i('newsletter', t('Newsletter'), Mail),
    i('chats', t('Assistant Chats'), MessageCircle),
  ] },
  { id: 'team', label: t('Team'), Icon: UsersRound, section: 'shared', settings: ['team', 'profile'], collapsible: true, items: [
    i('team', t('Team Members'), UsersRound),
    i('assignments', t('Assignments'), ClipboardList),
    i('payouts', t('Pay & Payouts'), HandCoins),
    i('users', t('Users & Roles'), KeyRound),
    // A staff login linked to a team member: their own tasks (shown only to such logins, shared/users.ts pageAllowed)
    i('my-work', t('My work'), ListChecks),
  ] },
  { id: 'settings', label: t('Settings'), Icon: Settings2, collapsible: false, items: [i('settings', t('Settings'), Settings2)] },
];

export const SECTION_LABEL = { mine: t('My businesses'), shared: t('Shared') };

/** Pages reached from the top bar rather than the menu (account menu, search box, version link). */
export const EXTRA_PAGES: { id: PageId; label: string }[] = [{ id: 'whats-new', label: t("What's new") }, { id: 'account', label: t('Account') }, { id: 'search', label: t('Search') }];

export const ALL_ITEMS = NAV_GROUPS.flatMap(g => g.items.map(x => ({ ...x, group: g.id })));
const KNOWN = new Set<string>([...ALL_ITEMS.map(x => x.id), ...EXTRA_PAGES.map(x => x.id)]);
export const isPageId = (v: unknown): v is PageId => typeof v === 'string' && KNOWN.has(v);
export const groupOf = (page: string): NavGroup | undefined => NAV_GROUPS.find(g => g.items.some(x => x.id === page));

/**
 * Page ids from before the menu by business (saved last page, the bell, the search, links inside older pages):
 * Bookings and Reviews were one page each, now one per business. They open the first one that is switched on.
 */
export const OLD_PAGE_ALIAS: Record<string, PageId[]> = {
  appointments: ['class-bookings', 'service-bookings'],
  reviews: ['client-reviews', 'student-reviews'],
  billing: ['quotations'],
};
export const resolvePage = (id: string, s: FeatureSettings): string => {
  const alias = OLD_PAGE_ALIAS[id];
  if (!alias) return id;
  return alias.find(p => pageOn(s, p)) || alias[0];
};

/** Is this menu item shown? */
export const itemOn = (s: FeatureSettings, id: string) => (id === 'my-work' ? featureOn(s, 'team.logins') : pageOn(s, id));

/** The menu with switched-off items and empty groups left out. */
export const visibleGroups = (s: FeatureSettings): NavGroup[] =>
  NAV_GROUPS.map(g => ({ ...g, items: g.items.filter(x => itemOn(s, x.id)) })).filter(g => g.items.length);

/**
 * The Settings tab a group's ⚙ opens: its business's own tab when Settings has it (`hasTab`: isSettingsTab from
 * src/admin/settingsHub.tsx), else the closest one; null for groups without settings of their own.
 */
export const groupSettingsTab = (g: Pick<NavGroup, 'settings'>, hasTab: (id: string) => boolean): string | null => {
  for (const id of g.settings || []) if (hasTab(id)) return id;
  return null;
};

/** Words that follow who the site is for (Settings → Profile: a person or an organisation). */
export const identityWords = (s: { identity?: unknown } | null | undefined) => (identityOf(s) === 'organization'
  ? { profile: t('Company Profile'), dashboard: t('Company dashboard'), role: t('Admin') }
  : { profile: t('My Profile'), dashboard: t('Owner dashboard'), role: t('Owner') });

/* ------------------------------------------------------------------ open / closed groups */

export const NAV_CLOSED_KEY = 'admin-nav-closed';
export const readClosed = (): Set<string> => {
  try { const v = JSON.parse(localStorage.getItem(NAV_CLOSED_KEY) || '[]'); return new Set(Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []); }
  catch { return new Set(); }
};
export const saveClosed = (s: Set<string>) => { try { localStorage.setItem(NAV_CLOSED_KEY, JSON.stringify([...s])); } catch { /* private mode */ } };
