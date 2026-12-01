import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Check, ChevronDown, Download, Globe, LogOut, Menu, Monitor, PanelLeftClose, PanelLeftOpen, Save, RefreshCw, Search, Settings, Type, Languages, Sun, Moon, X,
  CheckCircle2, AlertTriangle, Loader2, GraduationCap, FileText, FilePlus2, UserPlus, UserRound, Wallet, Plus, LayoutDashboard, PenSquare, History, Receipt, CalendarDays, Building2,
} from 'lucide-react';
import { adminApi } from './api';
import { BlogAdminPage } from './blogAdmin';
import { LandingAdminPage } from './landingAdmin';
import { PaymentsPage } from './money/Payments';
import { ReportsPage } from './money/Reports';
import { CatalogPage } from './money/Catalog';
import { PromosPage } from './money/Promos';
import { LeadsPage } from './leadsAdmin';
import { BillingPage, openBilling, type BillingTab } from './billing/BillingPage';
import { featureOn, pageOn as featurePageOn } from '../../shared/features';
import type { Me } from '../../shared/users';
import { MeContext, OWNER_ME, meCan, meCanPage, meCanTab, meSavesSite } from './users/access';
import { bookingCategory, type Booking } from '../../shared/appointments';
import { CURRENT_VERSION } from '../../shared/changelog';
import { SEEN_KEY, WhatsNewPage } from './whatsNew';
import { PagesManagerPage } from './pagesManager';
import { ADMIN_GO_EVENT, AmcPage, ClientReviewsPage, JobsPage, ServiceBookingsPage } from './services';
import { AttendancePage, ClassBookingsPage, ClassSchedulePage, EnquiriesPage, FeesPage, ProgramsPage, StudentReviewsPage, StudentsPage as TutoringStudentsPage } from './tutoring';
import { TeamPage } from './team/TeamPage';
import { AssignmentsPage } from './team/AssignmentsPage';
import { PayoutsPage } from './team/PayoutsPage';
import { whatsNewOf } from '../../shared/promotions';
import { OLD_PAGE_TAB, SETTINGS_TABS, SettingsPage, isSettingsTab, normalizeSettingsTab, type SettingsTab } from './settingsHub';
import { billingApi, isOverdue, type Summary } from './billing/shared';
import { btnGhost, btnPrimary, useDialog } from './ui';
import { ADMIN_LANGS, AdminLangProvider, translate } from './i18n';
import { defaultSiteData, mergeSiteSettings } from '../data/siteData';
import { mergeContent } from '../data/content';
import { defaultAppointmentSettings } from '../../shared/appointments';
import type { SiteDocT } from './pages';
import { ProjectsPage } from './projectsAdmin';
import { ALL_SEED_IDS } from '../../shared/projectSeeds';
import { confirmLeave, hasUnsaved, setIntent } from './leaveGuard';
import {
  OverviewPage, AppointmentsPage, ReviewsPage, ServicesPage, FaqPage, PlatformsPage, AutomationsPage, MediaPage, JourneyPage, TeachingPage, HeroContactPage,
} from './pages';
import { CalendarPage } from './calendar';
import { PipelineCards } from './overviewPipeline';
import { HoverMenu, menuItemCls, menuPanelCls } from './shell/HoverMenu';
import { NotificationBell, type Note } from './shell/NotificationBell';
import { SearchBox, SearchPage, type PageEntry } from './shell/Search';
import { AccountPage, initials, type AccountInfo } from './shell/AccountPage';
import { ComingSoon } from './shell/ComingSoon';
import { TEXT_SIZES, THEMES, loadPrefs, savePrefs, useSystemDark, type Prefs } from './shell/prefs';
import { useInstallPrompt } from './shell/install';
import {
  ALL_ITEMS, EXTRA_PAGES, NAV_GROUPS, SECTION_LABEL, groupOf, groupSettingsTab as groupTab, identityWords, isPageId, readClosed, resolvePage, saveClosed, visibleGroups,
  type NavGroup, type NavGroupId, type NavItem, type PageId,
} from './shell/nav';

import { KNOWLEDGE_PAGES } from './knowledge/module';
import { COMMUNITY_PAGES } from './community/module';
import { SHOP_PAGES } from './shop/module';
import { USERS_PAGES } from './users/module';
import { PORTAL_PAGES } from './portal/module';
import { CONNECT_PAGES } from './connect/module';
import { OUTREACH_PAGES } from './outreach/module';
import { EXPORT_PAGES } from './export/module';
export type { PageId, NavItem } from './shell/nav';
/** The menu (groups by business, labels, icons) lives in src/admin/shell/nav.tsx. */
export { NAV_GROUPS as NAV } from './shell/nav';

const BILLING: Partial<Record<string, BillingTab>> = { clients: 'clients', quotations: 'quotations', invoices: 'invoices', receipts: 'receipts', renewals: 'renewals', 'billing-settings': 'settings' };

/* ================================================================== what each page shows */

/** Everything a page can use. */
export type PageCtx = {
  doc: SiteDocT;
  update: (patch: Partial<SiteDocT> | ((d: SiteDocT) => Partial<SiteDocT>)) => void;
  flash: (kind: 'ok' | 'err', text: string) => void;
  /** Opens a page (old ids and pages that moved into Settings are mapped), or a Settings tab. */
  go: (id: string, settingsTab?: SettingsTab) => void;
  /** Opens a page and, for billing pages, the document `docId`. */
  openTarget: (target: { page: string; docId?: string }) => void;
  /** Opens Settings at a menu group's own tab (the ⚙ next to the group). */
  openGroupSettings: (group: NavGroupId) => void;
  billingNonce: number;
  settingsTab: SettingsTab;
  onSettingsTab: (tab: SettingsTab) => void;
  onLogout: () => void;
  /** Settings tabs the signed-in user may open (Users & roles; always true for the owner). */
  allowTab: (tab: string) => boolean;
  autoSave: boolean;
  onAutoSave: (v: boolean) => void;
};
type PageDef = {
  render: (c: PageCtx) => React.ReactNode;
  /** Edits the site document: the top bar shows the save status and the Save button. */
  saves?: boolean;
};

/** The Settings tab behind a menu group's ⚙ (null: the group has none). */
const groupSettingsTab = (g: Pick<NavGroup, 'settings'>) => groupTab(g, isSettingsTab) as SettingsTab | null;
const itemOf = (id: PageId) => ALL_ITEMS.find(x => x.id === id);
const billing = (tab: BillingTab): PageDef => ({
  render: c => <BillingPage key={`${tab}-${c.billingNonce}`} tab={tab} flash={c.flash}
    onTab={t2 => (t2 === 'settings' ? c.go('settings', 'payments') : c.go(Object.keys(BILLING).find(k => BILLING[k] === t2) || 'quotations'))}
    site={{ email: c.doc.settings.email, phone: c.doc.settings.phone, address: c.doc.settings.address, website: c.doc.settings.website }} />,
});
/** A page whose screen is not wired in yet: a tidy "on its way" card with links to the nearest pages that exist. */
const soon = (page: PageId, related: PageId[] = []): PageDef => ({
  render: c => {
    const g = groupOf(page);
    return <ComingSoon key={page} page={page} title={itemOf(page)?.label || page} icon={itemOf(page)?.icon}
      related={related.filter(r => featurePageOn(c.doc.settings, r)).map(r => ({ label: itemOf(r)?.label || r, go: () => c.go(r) }))}
      onSettings={g && groupSettingsTab(g) ? () => c.openGroupSettings(g.id) : undefined} />;
  },
});

/**
 * PAGE_COMPONENTS: the one place that says what each menu page shows. Pages still being built elsewhere use soon();
 * to plug one in, replace its soon(…) with `{ render: c => <ThePage flash={c.flash} /> }` (add `saves: true` when the
 * page edits the site document through c.update).
 */
export const PAGE_COMPONENTS: Record<Exclude<PageId, 'account' | 'search'>, PageDef> = {
  /* Dashboard */
  // The sky (clock, prayer times, weather) sits inside the Overview hero (src/admin/pages.tsx); the pipeline cards under it.
  overview: { render: c => <OverviewPage doc={c.doc} update={c.update} flash={c.flash} go={id => c.go(id)} below={<PipelineCards settings={c.doc.settings} go={id => c.go(id)} openSettings={g => c.openGroupSettings(g)} />} /> },
  calendar: { render: c => <CalendarPage tz={c.doc.appointments.timezone} settings={c.doc.settings} onOpen={(page, docId) => c.openTarget({ page, docId })} /> },
  /* Tutoring */
  enquiries: { render: c => <EnquiriesPage doc={c.doc} update={c.update} flash={c.flash} go={c.go} /> },
  programs: { render: c => <ProgramsPage doc={c.doc} update={c.update} flash={c.flash} go={c.go} /> },
  'class-bookings': { render: c => <ClassBookingsPage flash={c.flash} /> },
  'class-schedule': { render: c => <ClassSchedulePage flash={c.flash} go={c.go} /> },
  students: { render: c => <TutoringStudentsPage doc={c.doc} flash={c.flash} go={c.go} plans={[...c.doc.content.teaching.plans.map(x => x.name), ...c.doc.content.teaching.courses.map(x => x.name)]} /> },
  attendance: { render: c => <AttendancePage flash={c.flash} go={c.go} /> },
  teaching: { render: c => <TeachingPage doc={c.doc} update={c.update} flash={c.flash} />, saves: true },
  fees: { render: c => <FeesPage doc={c.doc} update={c.update} flash={c.flash} go={c.go} /> },
  'student-reviews': { render: c => <StudentReviewsPage doc={c.doc} update={c.update} flash={c.flash} />, saves: true },
  /* Services & clients */
  leads: { render: c => <LeadsPage doc={c.doc} update={c.update} flash={c.flash} go={id => c.go(id)} />, saves: true },
  'service-bookings': { render: c => <ServiceBookingsPage flash={c.flash} go={id => c.go(id)} /> },
  clients: billing('clients'),
  quotations: billing('quotations'),
  jobs: { render: c => <JobsPage flash={c.flash} go={id => c.go(id)} /> },
  invoices: billing('invoices'),
  receipts: billing('receipts'),
  renewals: billing('renewals'),
  amc: { render: c => <AmcPage flash={c.flash} go={id => c.go(id)} /> },
  'client-reviews': { render: c => <ClientReviewsPage doc={c.doc} update={c.update} flash={c.flash} />, saves: true },
  /* Portfolio */
  hero: { render: c => <HeroContactPage doc={c.doc} update={c.update} flash={c.flash} />, saves: true },
  projects: { render: c => <ProjectsPage doc={c.doc} update={c.update} flash={c.flash} />, saves: true },
  services: { render: c => <ServicesPage doc={c.doc} update={c.update} flash={c.flash} />, saves: true },
  journey: { render: c => <JourneyPage doc={c.doc} update={c.update} flash={c.flash} />, saves: true },
  platforms: { render: c => <PlatformsPage doc={c.doc} update={c.update} flash={c.flash} />, saves: true },
  automations: { render: c => <AutomationsPage doc={c.doc} update={c.update} flash={c.flash} />, saves: true },
  faq: { render: c => <FaqPage doc={c.doc} update={c.update} flash={c.flash} />, saves: true },
  /* Store (orders: phase 2, hidden until store.orders exists) */
  catalog: { render: c => <CatalogPage flash={c.flash} go={(id, tab) => c.go(id, tab as SettingsTab | undefined)} /> },
  orders: soon('orders', ['catalog']),
  courses: soon('courses', ['catalog', 'teaching']),
  /* Knowledge */
  books: soon('books'), lectures: soon('lectures'), events: soon('events'), questions: soon('questions'),
  /* Community */
  campaigns: soon('campaigns'), donations: soon('donations'), volunteers: soon('volunteers'), impact: soon('impact'),
  /* Money */
  payments: { render: c => <PaymentsPage flash={c.flash} /> },
  reports: { render: c => <ReportsPage flash={c.flash} /> },
  /* Marketing */
  blog: { render: c => <BlogAdminPage flash={c.flash} /> },
  media: { render: c => <MediaPage doc={c.doc} update={c.update} flash={c.flash} />, saves: true },
  pages: { render: c => <PagesManagerPage doc={c.doc} update={c.update} flash={c.flash} /> },
  landing: { render: c => <LandingAdminPage doc={c.doc} flash={c.flash} /> },
  promos: { render: c => <PromosPage flash={c.flash} /> },
  newsletter: soon('newsletter', ['blog']),
  chats: soon('chats', ['leads']),
  /* Team */
  team: { render: c => <TeamPage flash={c.flash} settings={c.doc.settings} go={c.go as (id: string) => void} /> },
  assignments: { render: c => <AssignmentsPage flash={c.flash} settings={c.doc.settings} /> },
  payouts: { render: c => <PayoutsPage flash={c.flash} /> },
  users: soon('users', ['team']),
  'my-work': soon('my-work'),
  /* Pinned and top-bar pages */
  settings: { render: c => <SettingsPage doc={c.doc} update={c.update} flash={c.flash} tab={c.settingsTab} onTab={c.onSettingsTab} onLogout={c.onLogout} go={id => c.go(id)} allowTab={c.allowTab} autoSave={c.autoSave} onAutoSave={c.onAutoSave} /> },
  'whats-new': { render: c => <WhatsNewPage doc={c.doc} /> },
  // Phase 2 and 3 areas (src/admin/<area>/module.tsx): their pages replace the soon(…) cards above.
  ...KNOWLEDGE_PAGES, ...COMMUNITY_PAGES, ...SHOP_PAGES, ...USERS_PAGES, ...PORTAL_PAGES, ...CONNECT_PAGES, ...OUTREACH_PAGES, ...EXPORT_PAGES,
};

const initialDoc = (saved: any): SiteDocT => {
  const a = saved?.appointments || defaultAppointmentSettings;
  return {
    version: 1,
    settings: mergeSiteSettings(saved?.settings),
    projects: Array.isArray(saved?.projects) ? saved.projects : defaultSiteData.projects,
    testimonials: Array.isArray(saved?.testimonials) ? saved.testimonials : defaultSiteData.testimonials,
    categories: Array.isArray(saved?.categories) && saved.categories.length ? saved.categories : defaultSiteData.categories,
    content: mergeContent(saved?.content),
    appointments: { ...defaultAppointmentSettings, ...a },
    rev: Number(saved?.rev) || 0,
    // The built-in projects already include every bundled update.
    seeds: Array.isArray(saved?.projects) ? (Array.isArray(saved?.seeds) ? saved.seeds : []) : ALL_SEED_IDS,
  };
};

const REV_KEY = 'admin-site-rev';
const readRev = () => { try { return Number(localStorage.getItem(REV_KEY)) || 0; } catch { return 0; } };
const rememberRev = (r: number) => { try { localStorage.setItem(REV_KEY, String(r)); } catch { /* ignore */ } };

/**
 * `me`: who is signed in (src/admin/AdminApp.tsx, from the admin status). The owner sees everything as before; a staff
 * login (Users & roles) sees only the pages, Settings tabs and buttons of its role, and cannot change the site document
 * unless the role may save it (the server checks every request on its own).
 */
export const Dashboard = ({ exit, onLogout, me = OWNER_ME }: { exit: () => void; onLogout: () => void; me?: Me }) => {
  const [page, setPage] = useState<PageId>(() => {
    let p = '';
    try { p = localStorage.getItem('admin-page') || ''; } catch { /* private mode */ }
    if (p && OLD_PAGE_TAB[p]) return 'settings';
    // Saved before the menu by business (Bookings, Reviews): the first business page; the site's switches are checked once it loads.
    const r = resolvePage(p, null);
    return isPageId(r) ? r : 'overview';
  });
  const [settingsTab, setSettingsTab] = useState<SettingsTab>(() => {
    try {
      const p = localStorage.getItem('admin-page') || '';
      const saved = localStorage.getItem('admin-settings-tab');
      return OLD_PAGE_TAB[p] || normalizeSettingsTab(saved);
    } catch { return 'profile'; }
  });
  useEffect(() => { try { localStorage.setItem('admin-settings-tab', settingsTab); } catch { /* ignore */ } }, [settingsTab]);
  const [docs, setDocs] = useState<Summary[]>([]);
  const [newMenu, setNewMenu] = useState(false);
  /** Folded sidebar: the group whose flyout is open, and where. */
  const [fly, setFly] = useState<{ group: NavGroupId; top: number } | null>(null);
  const [doc, setDoc] = useState<SiteDocT | null>(null);
  const [dirty, setDirtyState] = useState(false);
  const [saving, setSaving] = useState(false);
  const [paused, setPaused] = useState(false);
  const [conflict, setConflict] = useState(false);
  const [toast, setToast] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [menu, setMenu] = useState(false);
  const [loadErr, setLoadErr] = useState('');
  const [prefs, setPrefsState] = useState<Prefs>(loadPrefs);
  const setPrefs = useCallback((patch: Partial<Prefs>) => { setPrefsState(p => ({ ...p, ...patch })); savePrefs(patch); }, []);
  const systemDark = useSystemDark();
  const dark = prefs.theme === 'dark' || (prefs.theme === 'system' && systemDark);
  const dir = ADMIN_LANGS.find(l => l.id === prefs.lang)?.dir || 'ltr';
  const [seen, setSeen] = useState(() => { try { return localStorage.getItem(SEEN_KEY) || ''; } catch { return ''; } });
  const [account, setAccount] = useState<AccountInfo | null>(null);
  const [searchQ, setSearchQ] = useState('');
  /** Bumped when the bell or the search opens a billing document, so the billing page reads the request again. */
  const [billingNonce, setBillingNonce] = useState(0);
  const { canInstall, install } = useInstallPrompt();
  const searchRef = useRef<HTMLInputElement>(null);
  // Through a ref, so messages from async handlers (save, tab focus) use the language chosen now.
  const langRef = useRef(prefs.lang); langRef.current = prefs.lang;
  const t = Object.assign((k: string, vars?: Record<string, string | number>) => translate(langRef.current, k, vars), { lang: prefs.lang });

  // Refs mirror state for the async save / focus handlers.
  const docRef = useRef<SiteDocT | null>(null); docRef.current = doc;
  const dirtyRef = useRef(false);
  const savingRef = useRef(false);
  const editSeq = useRef(0);
  const setDirty = (v: boolean) => { dirtyRef.current = v; setDirtyState(v); };

  // Text size: the dashboard is sized in rem, so the root font size scales all of it.
  useEffect(() => {
    const root = document.documentElement;
    const prev = root.style.fontSize;
    root.style.fontSize = TEXT_SIZES.find(s => s.id === prefs.size)?.px || '16px';
    return () => { root.style.fontSize = prev; };
  }, [prefs.size]);
  // Arabic reads right to left: the whole page (scroll bar, dialogs) follows, and the website's setting comes back on leaving.
  useEffect(() => {
    const root = document.documentElement;
    const prev = root.getAttribute('dir');
    root.setAttribute('dir', dir);
    return () => { if (prev) root.setAttribute('dir', prev); else root.removeAttribute('dir'); };
  }, [dir]);
  useEffect(() => { adminApi<{ account: AccountInfo }>('account').then(r => setAccount(r.account)).catch(() => undefined); }, []);

  const flash = useCallback((kind: 'ok' | 'err', text: string) => { setToast({ kind, text }); setTimeout(() => setToast(null), 4000); }, []);

  /** Latest saved site. Right after a save the store can briefly return the previous copy, so wait for at least the revision we last saved. */
  const fetchLatest = useCallback(async (minRev = 0) => {
    for (let i = 0; ; i++) {
      const r = await adminApi<{ site: any }>('site');
      const d = initialDoc(r.site);
      if (d.rev >= minRev || i >= 4) return d;
      await new Promise(res => setTimeout(res, 1200));
    }
  }, []);

  // The parent passes a new onLogout on every render; read it through a ref so the site loads only once.
  // (Reloading it again while the owner types would throw away unsaved edits.)
  const onLogoutRef = useRef(onLogout); onLogoutRef.current = onLogout;
  useEffect(() => {
    fetchLatest(readRev())
      .then(d => { setDoc(d); rememberRev(d.rev); })
      .catch(e => { if (e.status === 401) onLogoutRef.current(); else setLoadErr(e.message); });
  }, [fetchLatest]);

  useEffect(() => { try { localStorage.setItem('admin-page', page); } catch { /* ignore */ } }, [page]);

  /** A patch, or a function that builds it from the latest doc (for changes that land after an await, e.g. an upload). */
  const savesSite = meSavesSite(me);
  const update = useCallback((patch: Partial<SiteDocT> | ((d: SiteDocT) => Partial<SiteDocT>)) => {
    // Users & roles: only the owner and roles that may save the website change the site document
    if (!savesSite) { flash('err', translate(langRef.current, 'You can look at this, but only the owner or a Manager can change the website.')); return; }
    setDoc(d => (d ? { ...d, ...(typeof patch === 'function' ? patch(d) : patch) } : d));
    editSeq.current++;
    setDirty(true);
    setPaused(false);
  }, [savesSite, flash]);

  const save = useCallback(async () => {
    const d = docRef.current;
    if (!d || savingRef.current || !dirtyRef.current) return;
    savingRef.current = true; setSaving(true);
    const seq = editSeq.current;
    try {
      const { rev, ...site } = d;
      const r = await adminApi<{ site: any }>('site_save', { site, baseRev: rev });
      const saved = initialDoc(r.site);
      rememberRev(saved.rev);
      if (editSeq.current === seq) { setDoc(saved); setDirty(false); }
      else setDoc(cur => (cur ? { ...cur, rev: saved.rev, seeds: saved.seeds } : cur)); // edited while saving: keep the edits, save again next
    } catch (e: any) {
      if (e.status === 401) { onLogoutRef.current(); return; }
      setPaused(true);
      if (e.code === 'stale') setConflict(true);
      else flash('err', e.message || t('Could not save.'));
    } finally { savingRef.current = false; setSaving(false); }
  }, [flash]);

  // Changes save on their own when Auto-save is on; when off, the user saves manually with the Save button or Ctrl+S.
  useEffect(() => {
    if (!prefs.autoSave || !dirty || saving || paused || conflict) return;
    const timer = setTimeout(save, 1200);
    return () => clearTimeout(timer);
  }, [doc, dirty, saving, paused, conflict, save, prefs.autoSave]);

  /** Coming back to this tab: pick up anything saved elsewhere, or flag the clash if this tab has unsaved edits. */
  useEffect(() => {
    const check = async () => {
      if (document.visibilityState !== 'visible' || !docRef.current || savingRef.current) return;
      try {
        const r = await adminApi<{ site: any }>('site');
        const latest = initialDoc(r.site);
        if (latest.rev <= (docRef.current?.rev || 0)) return;
        if (dirtyRef.current) { setConflict(true); return; }
        setDoc(latest); rememberRev(latest.rev);
        flash('ok', t('Loaded the latest version saved from another tab or device.'));
      } catch { /* offline: try again next time */ }
    };
    window.addEventListener('focus', check); document.addEventListener('visibilitychange', check);
    return () => { window.removeEventListener('focus', check); document.removeEventListener('visibilitychange', check); };
  }, [flash]);

  const reloadLatest = async () => {
    if (dirtyRef.current && !confirm(t('Discard the changes made in this tab and load the latest saved version?'))) return;
    try { const d = await fetchLatest(); setDoc(d); rememberRev(d.rev); setDirty(false); setConflict(false); setPaused(false); flash('ok', t('Loaded the latest version.')); }
    catch (e: any) { flash('err', e.message); }
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') { e.preventDefault(); save(); } };
    const onUnload = (e: BeforeUnloadEvent) => { if (dirtyRef.current || hasUnsaved()) { e.preventDefault(); e.returnValue = ''; } };
    window.addEventListener('keydown', onKey); window.addEventListener('beforeunload', onUnload);
    return () => { window.removeEventListener('keydown', onKey); window.removeEventListener('beforeunload', onUnload); };
  }, [save]);

  /** Leaving the dashboard (view site / sign out): save first so nothing is lost. */
  const leave = (fn: () => void) => async () => {
    if (dirtyRef.current) await save();
    if (dirtyRef.current && !confirm(t('Some changes could not be saved yet. Leave anyway?'))) return;
    fn();
  };

  const settings = doc?.settings || null;
  /** Is this page switched on (Settings → Modules, shared/features.ts)? Old ids (appointments, reviews) count as their business pages. */
  const pageOn = (id: string) => {
    const p = resolvePage(id, settings);
    // Users & roles: the role's pages only ("My work" only while Staff logins is on, and never for the owner)
    if (!meCanPage(me, p) || (p === 'my-work' && doc && !featureOn(settings, 'team.logins'))) return false;
    return !doc || featurePageOn(settings, p);
  };
  /** The menu: switched-on pages the signed-in user may open. */
  const menuGroups = () => visibleGroups(settings).map(g => ({ ...g, items: g.items.filter(x => meCanPage(me, x.id)) })).filter(g => g.items.length);
  /** Where a user lands when the page they had is not theirs (a staff login without the Overview). */
  const firstPage = (): PageId => (pageOn('overview') ? 'overview' : (menuGroups().flatMap(g => g.items)[0]?.id as PageId) || 'account');

  const go = (id: string, settingsTabFor?: SettingsTab) => {
    const target = resolvePage(id, settings);
    // A page that moved into Settings opens its tab there.
    const tab = settingsTabFor || OLD_PAGE_TAB[target];
    const next: PageId = tab ? 'settings' : isPageId(target) ? target : 'overview';
    if ((next !== page || (tab && tab !== settingsTab)) && !confirmLeave()) return;
    if (tab) setSettingsTab(tab);
    setPage(next); setMenu(false); setNewMenu(false); setFly(null); window.scrollTo(0, 0);
  };
  // Buttons inside pages that jump elsewhere (Services: "Create job", AMC rows in Renewals) fire ADMIN_GO_EVENT
  const goRef = useRef(go); goRef.current = go;
  useEffect(() => {
    const on = (e: Event) => {
      const d = (e as CustomEvent<{ page?: string; docId?: string }>).detail || {};
      if (d.docId) openBilling(`open:${d.docId}`);
      if (d.page) goRef.current(d.page);
    };
    window.addEventListener(ADMIN_GO_EVENT, on);
    return () => window.removeEventListener(ADMIN_GO_EVENT, on);
  }, []);
  const openGroupSettings = (g: NavGroupId) => { const grp = NAV_GROUPS.find(x => x.id === g); go('settings', (grp && groupSettingsTab(grp)) || 'profile'); };
  const words = identityWords(settings);
  const current = ALL_ITEMS.find(i => i.id === page);
  const currentGroup = groupOf(page);
  const title = current?.label || EXTRA_PAGES.find(x => x.id === page)?.label || '';
  const drawerRef = useRef<HTMLDivElement>(null);
  useDialog(menu, () => setMenu(false), drawerRef);
  useEffect(() => { if (!newMenu) return; const k = (e: KeyboardEvent) => { if (e.key === 'Escape') setNewMenu(false); }; window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k); }, [newMenu]);

  // Menu badges: things waiting for you (billing, payments to check, reviews to approve, renewals soon)
  const [toVerify, setToVerify] = useState<Booking[]>([]);
  const [pendingReviews, setPendingReviews] = useState<{ role?: string }[]>([]);
  useEffect(() => {
    // Only what the signed-in user's role may read (the owner reads all of it, as before)
    if (meCan(me, 'billing')) billingApi<{ docs: Summary[] }>('list').then(r => setDocs(r.docs)).catch(() => undefined);
    if (meCan(me, 'tutoring') || meCan(me, 'services')) {
      adminApi<{ bookings: Booking[] }>('bookings').then(r => setToVerify(r.bookings.filter(b => b.status === 'pending_payment' && b.payment?.txId))).catch(() => undefined);
      adminApi<{ reviews: { role?: string }[] }>('reviews_pending').then(r => setPendingReviews(r.reviews)).catch(() => undefined);
    }
  }, [page]); // eslint-disable-line react-hooks/exhaustive-deps
  const types = doc?.appointments.types || [];
  const payTutoring = toVerify.filter(b => bookingCategory(b, types) === 'tutoring').length, payService = toVerify.length - payTutoring;
  const studentReviews = pendingReviews.filter(r => r.role === 'student' || r.role === 'parent').length, clientReviews = pendingReviews.length - studentReviews;
  const soonYmd = new Date(Date.now() + 14 * 86_400_000).toISOString().slice(0, 10), todayYmd = new Date().toISOString().slice(0, 10);
  const badges: Partial<Record<PageId, { n: number; alert?: boolean }>> = {
    'class-bookings': { n: payTutoring, alert: payTutoring > 0 },
    'service-bookings': { n: payService, alert: payService > 0 },
    // A review from a student or parent waits under Tutoring; the others under Services (one Reviews page shows both for now).
    'student-reviews': { n: studentReviews, alert: studentReviews > 0 },
    'client-reviews': { n: clientReviews, alert: clientReviews > 0 },
    quotations: { n: docs.filter(d => d.kind === 'quotation' && d.status === 'accepted').length },
    invoices: { n: docs.filter(d => d.kind === 'invoice' && (d.status === 'issued' || d.status === 'partially_paid')).length, alert: docs.some(d => isOverdue(d)) },
    renewals: { n: docs.filter(d => d.kind === 'invoice' && d.status !== 'void' && d.status !== 'draft').flatMap(d => d.renewals || []).filter(r => r.date >= todayYmd && r.date <= soonYmd).length },
  };

  // A page whose module part was switched off (or a saved page that is off) falls back to the Overview.
  useEffect(() => { if (doc && !pageOn(page)) setPage(firstPage()); }, [doc, page]); // eslint-disable-line react-hooks/exhaustive-deps
  const newItems: { label: string; icon: React.ReactNode; on: () => void; page: PageId }[] = ([
    { label: 'New quotation', icon: <FileText size={17} />, on: () => { openBilling('new-quotation'); go('quotations'); }, page: 'quotations' },
    { label: 'New invoice', icon: <FilePlus2 size={17} />, on: () => { openBilling('new-invoice'); go('invoices'); }, page: 'invoices' },
    { label: 'New client', icon: <UserPlus size={17} />, on: () => { openBilling('new-client'); go('clients'); }, page: 'clients' },
    { label: 'Record a payment', icon: <Wallet size={17} />, on: () => { openBilling('record-payment'); go('invoices'); }, page: 'invoices' },
    { label: 'New blog post', icon: <PenSquare size={17} />, on: () => { setIntent('new-post'); go('blog'); }, page: 'blog' },
    { label: 'New student', icon: <GraduationCap size={17} />, on: () => { setIntent('new-student'); go('students'); }, page: 'students' },
  ] as { label: string; icon: React.ReactNode; on: () => void; page: PageId }[]).filter(x => pageOn(x.page));
  const newList = (
    <div className="space-y-0.5">
      {newItems.map(x => (
        <button key={x.label} onClick={x.on} className="flex w-full items-center gap-3 rounded-xl px-2.5 py-2 text-start text-[0.92rem] font-semibold text-a-ink hover:bg-a-hover">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-fuchsia-500/10 text-fuchsia-600">{x.icon}</span>{t(x.label)}
        </button>
      ))}
    </div>
  );

  /** Opens what the bell or the search box points at: the page, and the billing document when there is one. */
  const openTarget = (target: { page: string; docId?: string }) => {
    const p = resolvePage(target.page, settings);
    if (target.docId && BILLING[p]) { openBilling(`open:${target.docId}`); setBillingNonce(n => n + 1); }
    go(p);
  };
  const openSearch = (q: string) => { setSearchQ(q); go('search'); };
  const markVersionSeen = () => { try { localStorage.setItem(SEEN_KEY, CURRENT_VERSION); } catch { /* ignore */ } setSeen(CURRENT_VERSION); };

  /** What the search box can jump to: every menu page, each Settings tab and the top-bar pages (in the current language). */
  const pageEntries: PageEntry[] = useMemo(() => [
    ...menuGroups().flatMap(g => g.items.map(i => ({ key: i.id, label: t(i.label), en: i.label, group: g.id === 'settings' ? '' : t(g.label), icon: i.icon, open: () => go(i.id) }))),
    ...SETTINGS_TABS.filter(x => meCanTab(me, x.id)).map(x => ({ key: `settings:${x.id}`, label: t(x.label), en: x.label, group: t('Settings'), icon: x.icon, open: () => go('settings', x.id) })),
    ...(meCanTab(me, 'profile') ? [{ key: 'profile', label: t(words.profile), en: words.profile, group: t('Settings'), icon: <Building2 size={15} />, open: () => go('settings', 'profile') }] : []),
    { key: 'whats-new', label: t("What's new"), en: "What's new", group: '', icon: <History size={15} />, open: () => { markVersionSeen(); go('whats-new'); } },
    { key: 'account', label: t('Account'), en: 'Account', group: '', icon: <UserRound size={15} />, open: () => go('account') },
  ], [prefs.lang, doc?.settings, page, settingsTab]); // eslint-disable-line react-hooks/exhaustive-deps

  // "/" (when not typing) or Ctrl/Cmd+K jumps to the search box; on phones (no box in the bar) it opens the Search page.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      const typing = !!el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName));
      const k = (e.metaKey || e.ctrlKey) && !e.altKey && e.key.toLowerCase() === 'k';
      if (!k && (e.key !== '/' || e.metaKey || e.ctrlKey || e.altKey || typing)) return;
      e.preventDefault();
      const box = searchRef.current;
      if (box && box.offsetParent !== null) { box.focus(); box.select(); } else openSearch('');
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  /* ---------- sidebar ---------- */
  const [tip, setTip] = useState<{ text: string; top: number } | null>(null);
  const tipProps = (mini: boolean, text: string) => (mini ? {
    onPointerEnter: (e: React.PointerEvent<HTMLElement>) => { const r = e.currentTarget.getBoundingClientRect(); setTip({ text, top: r.top + r.height / 2 }); },
    onPointerLeave: () => setTip(null), onFocus: (e: React.FocusEvent<HTMLElement>) => { const r = e.currentTarget.getBoundingClientRect(); setTip({ text, top: r.top + r.height / 2 }); }, onBlur: () => setTip(null),
  } : {});
  useEffect(() => { if (!prefs.collapsed) { setTip(null); setFly(null); } }, [prefs.collapsed]);

  // Groups folded with their ▾ (remembered in this browser); the group of the page you are on always opens.
  const [closed, setClosed] = useState<Set<string>>(readClosed);
  const toggleGroup = (id: string) => setClosed(c => { const n = new Set(c); if (n.has(id)) n.delete(id); else n.add(id); saveClosed(n); return n; });
  useEffect(() => {
    const g = currentGroup?.id;
    if (g && closed.has(g)) setClosed(c => { const n = new Set(c); n.delete(g); saveClosed(n); return n; });
  }, [page]); // eslint-disable-line react-hooks/exhaustive-deps

  // Folded sidebar: hovering (or clicking) a group's icon shows its items in a flyout beside it.
  const flyTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const flyRef = useRef<HTMLDivElement>(null);
  const keepFly = () => { if (flyTimer.current) { clearTimeout(flyTimer.current); flyTimer.current = null; } };
  const dropFly = () => { keepFly(); flyTimer.current = setTimeout(() => setFly(null), 180); };
  const openFly = (g: NavGroupId, el: HTMLElement) => { keepFly(); setTip(null); setFly({ group: g, top: el.getBoundingClientRect().top }); };
  useEffect(() => {
    if (!fly) return;
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') setFly(null); };
    const down = (e: PointerEvent) => { const el = e.target as HTMLElement; if (!flyRef.current?.contains(el) && !el.closest?.('[data-fly-trigger]')) setFly(null); };
    window.addEventListener('keydown', k); window.addEventListener('pointerdown', down);
    return () => { window.removeEventListener('keydown', k); window.removeEventListener('pointerdown', down); };
  }, [fly]);

  const navBtn = (i: NavItem, mini: boolean, onDark = true) => {
    const on = page === i.id;
    const b = badges[i.id];
    const label = t(i.label);
    return (
      <button key={i.id} type="button" onClick={() => go(i.id)} aria-current={on ? 'page' : undefined} aria-label={mini ? label : undefined} {...tipProps(mini, label)} data-nav={i.id}
        className={`group relative flex w-full items-center gap-3 rounded-xl py-1.5 text-[0.92rem] font-medium transition ${mini ? 'justify-center px-0' : 'px-2'} ${on ? 'bg-white text-[#1b0b3a] shadow-[0_8px_24px_-12px_rgb(0_0_0/0.6)]' : onDark ? 'text-white/75 hover:bg-white/[0.07] hover:text-white' : 'text-white/80 hover:bg-white/10 hover:text-white'}`}>
        <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg transition-colors ${on ? 'bg-gradient-to-br from-purple-600 to-fuchsia-600 text-white' : 'bg-white/[0.06] group-hover:bg-white/10'}`}>{i.icon}</span>
        {!mini && <span className="truncate">{label}</span>}
        {b && b.n > 0 && (mini
          ? <span className={`absolute end-1 top-0.5 h-2 w-2 rounded-full ${b.alert ? 'bg-rose-500' : 'bg-fuchsia-500'}`} aria-hidden />
          : <span className={`ms-auto flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-[0.7rem] font-extrabold tabular-nums text-white ${b.alert ? 'bg-rose-600' : 'bg-fuchsia-600'}`}>{b.n > 99 ? '99+' : b.n}</span>)}
      </button>
    );
  };
  /** Waiting things inside a group (shown on its header while it is folded, and on its icon in the folded sidebar). */
  const groupBadge = (g: NavGroup) => {
    const list = g.items.map(i => badges[i.id]).filter((x): x is { n: number; alert?: boolean } => !!x && x.n > 0);
    return list.length ? { n: list.reduce((a, x) => a + x.n, 0), alert: list.some(x => x.alert) } : null;
  };

  const groups = menuGroups();
  const bodyGroups = groups.filter(g => g.id !== 'settings');
  const firstOfSection = new Set(['mine', 'shared'].map(sec => bodyGroups.find(g => g.section === sec)?.id).filter(Boolean) as string[]);

  const groupHeader = (g: NavGroup, drawer: boolean) => {
    const open = !closed.has(g.id);
    const tab = groupSettingsTab(g);
    const label = t(g.label);
    const gb = !open ? groupBadge(g) : null;
    return (
      <div className="group/h flex items-center gap-1 pe-0.5">
        <button type="button" onClick={() => toggleGroup(g.id)} aria-expanded={open} aria-controls={`nav-${g.id}${drawer ? '-d' : ''}`} data-group={g.id}
          className="flex min-w-0 flex-1 items-center gap-2 rounded-lg px-2 py-1.5 text-start text-[0.7rem] font-bold uppercase tracking-[0.12em] text-white/50 transition-colors hover:bg-white/[0.05] hover:text-white/85">
          <g.Icon size={14} className="shrink-0 text-fuchsia-300/80" aria-hidden />
          <span className="truncate">{label}</span>
          {gb && <span className={`ms-1 flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-[0.62rem] font-extrabold normal-case tracking-normal text-white ${gb.alert ? 'bg-rose-600' : 'bg-fuchsia-600'}`}>{gb.n > 99 ? '99+' : gb.n}</span>}
          <ChevronDown size={14} className={`ms-auto shrink-0 transition-transform duration-200 ${open ? '' : '-rotate-90 rtl:rotate-90'}`} aria-hidden />
        </button>
        {tab && (
          <button type="button" onClick={() => go('settings', tab)} aria-label={t('{name} settings', { name: label })} title={t('{name} settings', { name: label })} data-group-settings={g.id}
            className="grid h-7 w-7 shrink-0 place-items-center rounded-lg text-white/35 transition-colors hover:bg-white/10 hover:text-white focus-visible:text-white">
            <Settings size={14} aria-hidden />
          </button>
        )}
      </div>
    );
  };

  const sidebar = (mini: boolean, drawer = false) => (
    <nav aria-label={t('Menu')} className="admin-sidebar flex h-full flex-col text-white">
      <div className={`flex h-16 shrink-0 items-center gap-3 ${mini ? 'justify-center px-2' : 'px-4'}`}>
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-purple-500 to-fuchsia-600 font-display text-base font-bold text-white shadow-lg shadow-fuchsia-900/40" aria-hidden>{initials(name)}</span>
        {!mini && <div className="min-w-0"><div className="truncate font-display text-[1.02rem] font-bold" dir="auto">{name}</div><div className="truncate text-[0.66rem] font-bold uppercase tracking-[0.14em] text-white/45" data-testid="dashboard-role">{me.kind === 'staff' ? t(me.roleLabel) : t(words.dashboard)}</div></div>}
        {drawer && <button type="button" onClick={() => setMenu(false)} aria-label={t('Close menu')} className="ms-auto rounded-lg p-2 text-white/70 hover:bg-white/10 hover:text-white"><X size={18} /></button>}
      </div>
      <div className={`admin-scroll flex-1 overflow-y-auto pb-4 pt-1 ${mini ? 'space-y-1 px-2' : 'space-y-1.5 px-3'}`} onScroll={() => { setTip(null); setFly(null); }}>
        {bodyGroups.map(g => {
          const caption = g.section && firstOfSection.has(g.id) ? SECTION_LABEL[g.section] : '';
          if (mini) {
            // Folded: Dashboard's own pages stay as icons; each business is one icon that opens a flyout.
            if (!g.collapsible) return <div key={g.id} className="space-y-0.5">{g.items.map(i => navBtn(i, true))}</div>;
            const here = currentGroup?.id === g.id;
            const gb = groupBadge(g);
            const label = t(g.label);
            return (
              <React.Fragment key={g.id}>
                {caption && <hr className="mx-2 my-1.5 border-white/10" aria-hidden />}
                <button type="button" data-fly-trigger data-group-icon={g.id} aria-haspopup="menu" aria-expanded={fly?.group === g.id} aria-label={label}
                  onPointerEnter={e => { if (e.pointerType !== 'touch') openFly(g.id, e.currentTarget); }} onPointerLeave={dropFly}
                  onClick={e => (fly?.group === g.id ? setFly(null) : openFly(g.id, e.currentTarget))}
                  className={`relative grid h-10 w-full place-items-center rounded-xl transition ${here ? 'bg-white/[0.12] text-white' : 'text-white/70 hover:bg-white/[0.07] hover:text-white'}`}>
                  <span className={`grid h-7 w-7 place-items-center rounded-lg ${here ? 'bg-gradient-to-br from-purple-600 to-fuchsia-600' : 'bg-white/[0.06]'}`}><g.Icon size={16} aria-hidden /></span>
                  {gb && <span className={`absolute end-1 top-0.5 h-2 w-2 rounded-full ${gb.alert ? 'bg-rose-500' : 'bg-fuchsia-500'}`} aria-hidden />}
                </button>
              </React.Fragment>
            );
          }
          const open = !g.collapsible || !closed.has(g.id);
          return (
            <div key={g.id} className={caption ? 'pt-1' : ''}>
              {caption && <div className="mb-1 mt-2 flex items-center gap-2 px-2 text-[0.6rem] font-extrabold uppercase tracking-[0.2em] text-white/30"><span>{t(caption)}</span><span className="h-px flex-1 bg-white/10" aria-hidden /></div>}
              {g.collapsible ? groupHeader(g, drawer) : <div className="mb-1 px-2.5 text-[0.66rem] font-bold uppercase tracking-[0.14em] text-white/40">{t(g.label)}</div>}
              {open && <div id={`nav-${g.id}${drawer ? '-d' : ''}`} className={`space-y-0.5 ${g.collapsible ? 'mt-0.5' : ''}`}>{g.items.map(i => navBtn(i, false))}</div>}
            </div>
          );
        })}
      </div>
      {/* Bottom, always in view: Settings, the version (opens What's new) and folding the menu to icons. */}
      <div className={`space-y-1 border-t border-white/10 ${mini ? 'p-2' : 'p-3'}`}>
        {groups.filter(g => g.id === 'settings').flatMap(g => g.items).map(i => navBtn(i, mini))}
        <div className={`flex items-center pt-1 ${mini ? 'flex-col gap-1' : 'justify-between ps-1'}`}>
          {(!doc || whatsNewOf(doc.settings).dashboard) && <button type="button" onClick={() => { markVersionSeen(); go('whats-new'); }} {...tipProps(mini, t("What's new"))} title={mini ? undefined : t("What's new")} data-testid="app-version"
            className={`relative inline-flex items-center gap-1.5 rounded-lg px-1.5 py-1 text-[0.7rem] font-semibold tabular-nums tracking-wide transition-colors hover:bg-white/[0.07] hover:text-white ${page === 'whats-new' ? 'text-white' : 'text-white/60'}`}>
            {mini ? `v${CURRENT_VERSION.split('.').slice(0, 2).join('.')}` : <>{t('Version')} {CURRENT_VERSION}<span className="text-white/40">·</span>{t("What's new")}</>}
            {seen !== CURRENT_VERSION && (!doc || whatsNewOf(doc.settings).badge) && (
              <span className="relative flex h-2 w-2" data-testid="app-version-new">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-amber-300 opacity-60 motion-reduce:hidden" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-amber-300" />
                <span className="sr-only">{t('new')}</span>
              </span>
            )}
          </button>}
          {!drawer && (
            <button type="button" onClick={() => setPrefs({ collapsed: !prefs.collapsed })} aria-expanded={!mini} data-testid="sidebar-toggle"
              aria-label={mini ? t('Expand menu') : t('Collapse menu')} title={mini ? t('Expand menu') : t('Collapse menu')}
              className="grid h-9 w-9 place-items-center rounded-lg text-white/60 transition-colors hover:bg-white/10 hover:text-white">
              {mini ? <PanelLeftOpen size={17} className="rtl:-scale-x-100" /> : <PanelLeftClose size={17} className="rtl:-scale-x-100" />}
            </button>
          )}
        </div>
      </div>
    </nav>
  );
  const flyGroup = fly && prefs.collapsed ? groups.find(g => g.id === fly.group) : undefined;
  const flyout = flyGroup && (
    <div ref={flyRef} role="menu" aria-label={t(flyGroup.label)} data-testid="nav-flyout" onPointerEnter={keepFly} onPointerLeave={dropFly}
      className="admin-sidebar fixed start-[5.25rem] z-[60] hidden w-64 overflow-y-auto rounded-2xl p-2 text-white shadow-2xl ring-1 ring-white/10 lg:block"
      style={{ top: Math.max(8, Math.min(fly!.top - 8, window.innerHeight - 64 - flyGroup.items.length * 40)), maxHeight: 'calc(100vh - 1rem)' }}>
      <div className="flex items-center gap-2 px-2 pb-1.5 pt-1">
        <flyGroup.Icon size={14} className="text-fuchsia-300/80" aria-hidden />
        <span className="flex-1 truncate text-[0.7rem] font-bold uppercase tracking-[0.12em] text-white/60">{t(flyGroup.label)}</span>
        {groupSettingsTab(flyGroup) && (
          <button type="button" onClick={() => go('settings', groupSettingsTab(flyGroup)!)} aria-label={t('{name} settings', { name: t(flyGroup.label) })} title={t('{name} settings', { name: t(flyGroup.label) })}
            className="grid h-7 w-7 place-items-center rounded-lg text-white/45 hover:bg-white/10 hover:text-white"><Settings size={14} aria-hidden /></button>
        )}
      </div>
      <div className="space-y-0.5">{flyGroup.items.map(i => <div key={i.id} role="none">{navBtn(i, false, false)}</div>)}</div>
    </div>
  );

  const ctx: PageCtx | null = doc ? {
    doc, update, flash, go, openTarget, openGroupSettings, billingNonce, settingsTab, onLogout, allowTab: tb => meCanTab(me, tb),
    autoSave: prefs.autoSave,
    onAutoSave: v => setPrefs({ autoSave: v }),
    onSettingsTab: tb => { if (tb !== settingsTab && confirmLeave()) { setSettingsTab(tb); window.scrollTo(0, 0); } },
  } : null;
  const body = () => {
    if (loadErr) return <p className="text-sm text-red-300">{loadErr}</p>;
    if (page === 'account') return <AccountPage info={account} onName={n => setAccount(a => (a ? { ...a, displayName: n } : a))} prefs={prefs} setPrefs={setPrefs} flash={flash} onLogout={leave(onLogout)} />;
    if (page === 'search') return <SearchPage initial={searchQ} pages={pageEntries} show={pageOn} onHit={openTarget} />;
    // A page the user may not open (a saved last page, a staff login) is never mounted: the effect above moves on
    if (!ctx || !pageOn(page)) return <div className="flex justify-center py-24"><Loader2 className="animate-spin text-fuchsia-400" /></div>;
    return PAGE_COMPONENTS[page].render(ctx);
  };

  const def = page === 'account' || page === 'search' ? undefined : PAGE_COMPONENTS[page];
  const noSave = !savesSite || (page === 'settings' ? !SETTINGS_TABS.find(x => x.id === settingsTab)?.site : !def?.saves);
  const tool = 'relative grid h-8 w-8 place-items-center rounded-full text-a-ink-2 outline-none transition-colors hover:bg-a-surface focus-visible:ring-2 focus-visible:ring-fuchsia-500/40';
  const roundBtn = 'relative grid h-10 w-10 shrink-0 place-items-center rounded-full text-a-ink-2 outline-none transition-colors hover:bg-a-hover hover:text-fuchsia-600 focus-visible:ring-2 focus-visible:ring-fuchsia-500/40';
  const name = account?.displayName || (me.kind === 'staff' ? me.name : 'Al Amin');
  const sizeNow = TEXT_SIZES.find(s => s.id === prefs.size)!;

  // Dates read the page language while rendering, so set it before the children render (not in an effect)
  if (typeof document !== 'undefined') document.documentElement.lang = prefs.lang;
  return (
    <AdminLangProvider value={prefs.lang}>
    <MeContext.Provider value={me}>
    <div lang={prefs.lang} dir={dir} className={`admin-ui min-h-screen bg-a-page text-a-ink ${dark ? '' : 'a-light'} ${prefs.lang === 'bn' ? 'admin-bn' : ''} ${prefs.lang === 'ar' ? 'admin-ar' : ''}`}>
      <aside className={`fixed inset-y-0 start-0 z-40 hidden transition-[width] duration-200 lg:block ${prefs.collapsed ? 'w-[4.75rem]' : 'w-[17rem]'}`} data-collapsed={prefs.collapsed}>{sidebar(prefs.collapsed)}</aside>
      {tip && prefs.collapsed && (
        <div role="tooltip" className="pointer-events-none fixed start-[5.25rem] z-[60] hidden -translate-y-1/2 whitespace-nowrap rounded-lg bg-[#1b0b3a] px-2.5 py-1.5 text-xs font-semibold text-white shadow-lg ring-1 ring-white/10 lg:block" style={{ top: tip.top }}>{tip.text}</div>
      )}
      {flyout}
      {menu && (
        <div ref={drawerRef} role="dialog" aria-modal="true" aria-label={t('Menu')} className="fixed inset-0 z-50 lg:hidden">
          <div className="absolute inset-0 bg-[#0b0220]/60 backdrop-blur-sm" onClick={() => setMenu(false)} />
          <aside className="admin-drawer absolute inset-y-0 start-0 w-[min(18.5rem,88vw)] shadow-2xl">{sidebar(false, true)}</aside>
        </div>
      )}
      <div className={`transition-[padding] duration-200 ${prefs.collapsed ? 'lg:ps-[4.75rem]' : 'lg:ps-[17rem]'}`}>
        <header className="sticky top-0 z-30 flex h-16 items-center gap-1 border-b sm:gap-2 border-a-line bg-a-topbar px-3 backdrop-blur-xl sm:px-6">
          <button className="rounded-lg p-2 text-a-ink-2 hover:bg-a-hover lg:hidden" aria-label={t('Menu')} onClick={() => setMenu(true)}><Menu size={20} /></button>
          <div className="min-w-0 shrink">
            {currentGroup && currentGroup.id !== 'settings' && <div className="hidden truncate text-[0.7rem] font-bold uppercase tracking-[0.12em] text-a-faint sm:block">{t(currentGroup.label)}</div>}
            <h1 className="truncate font-display text-[1.02rem] font-bold text-a-ink">{t(title)}</h1>
          </div>
          <SearchBox pages={pageEntries} show={pageOn} onHit={openTarget} onSeeAll={openSearch} inputRef={searchRef} />
          <div className="ms-auto flex shrink-0 items-center gap-1 sm:gap-1.5">
            {/* Auto-save toggle + save status */}
            {!noSave && (
              <button type="button" role="switch" aria-checked={prefs.autoSave} data-testid="autosave-toggle"
                onClick={() => setPrefs({ autoSave: !prefs.autoSave })}
                title={prefs.autoSave ? t('Auto-save') : t('Manual save mode: click Save changes when ready.')}
                className={`hidden items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold transition sm:inline-flex ${prefs.autoSave ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 [.admin-ui:not(.a-light)_&]:text-emerald-300' : 'border-amber-500/40 bg-amber-500/10 text-amber-700 [.admin-ui:not(.a-light)_&]:text-amber-300'}`}>
                <span className={`h-2 w-2 rounded-full ${prefs.autoSave ? 'bg-emerald-500' : 'bg-amber-500'}`} aria-hidden />
                <span>{t('Auto-save')}</span>
              </button>
            )}
            {!noSave && (saving
              ? <span role="status" title={t('Saving…')} className="inline-flex items-center gap-1.5 text-xs text-a-muted"><Loader2 size={15} className="animate-spin" /><span className="sr-only xl:not-sr-only">{t('Saving…')}</span></span>
              : dirty
                ? <span role="status" title={t('Unsaved changes')} className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-600"><AlertTriangle size={15} /><span className="sr-only xl:not-sr-only">{t('Unsaved changes')}</span></span>
                : <span role="status" title={t('All changes saved')} className="inline-flex items-center gap-1.5 text-xs text-emerald-600"><CheckCircle2 size={15} /><span className="sr-only xl:not-sr-only">{t('All changes saved')}</span></span>)}
            {!noSave && <button onClick={save} disabled={!dirty || saving || conflict} className={`${btnPrimary} !h-9 !px-3.5 disabled:opacity-40`} aria-label={t('Save now')}>{saving ? <Loader2 size={13} className="animate-spin" /> : <Save size={13} />}<span className="hidden 2xl:inline">{t('Save now')}</span></button>}
            {newItems.length > 0 && <div className="relative hidden sm:block">
              <button onClick={() => setNewMenu(v => !v)} className={`${btnPrimary} !h-9 !rounded-full`} aria-expanded={newMenu}><Plus size={15} />{t('New')}</button>
              {newMenu && <>
                <div className="fixed inset-0 z-40" onClick={() => setNewMenu(false)} />
                <div className="absolute end-0 top-11 z-50 w-64 rounded-2xl border border-a-line bg-a-surface-2 p-1.5 shadow-xl">
                  <div className="px-2.5 pb-1 pt-1.5 text-xs font-bold uppercase tracking-wide text-a-faint">{t('Create new')}</div>
                  {newList}
                </div>
              </>}
            </div>}
            <NotificationBell show={pageOn} onOpen={(n: Note) => openTarget(n)} buttonClassName={roundBtn} />
            <button type="button" className={`${roundBtn} md:hidden`} onClick={() => openSearch('')} aria-label={t('Search')} title={t('Search')}><Search size={18} /></button>
            {canInstall && <button type="button" className={`${roundBtn} hidden sm:grid`} onClick={install} aria-label={t('Install app')} title={t('Install app')} data-testid="install-app"><Download size={18} /></button>}
            {/* Round tools in one pill (like the owner's other project): language · text size · theme · website | account */}
            <div className="flex items-center gap-0.5 rounded-full border border-a-line bg-a-hover/70 p-1">
              <HoverMenu id="admin-tool-language" label={t('Language')} buttonClassName={tool} panelClassName={menuPanelCls}
                button={<Languages size={17} className="text-amber-500" aria-hidden />}>
                {close => ADMIN_LANGS.map(l => (
                  <button key={l.id} type="button" role="menuitemradio" aria-checked={prefs.lang === l.id} lang={l.id} dir={l.dir} className={menuItemCls} data-testid={`admin-lang-${l.id}`}
                    onClick={() => { setPrefs({ lang: l.id }); close(); }}>
                    {l.label}{prefs.lang === l.id && <Check size={16} aria-hidden />}
                  </button>
                ))}
              </HoverMenu>
              <div className="hidden sm:block">
                <HoverMenu id="admin-tool-text" label={t('Text size')} buttonClassName={tool} panelClassName={menuPanelCls}
                  button={<>
                    <Type size={17} className="text-fuchsia-500" aria-hidden />
                    {prefs.size !== 'm' && <span className="absolute -end-0.5 -top-0.5 grid h-3.5 min-w-3.5 place-items-center rounded-full bg-fuchsia-600 px-0.5 text-[0.55rem] font-black leading-none text-white" data-testid="admin-text-badge">{prefs.size === 'l' ? '+' : '++'}</span>}
                  </>}>
                  {close => TEXT_SIZES.map(s => (
                    <button key={s.id} type="button" role="menuitemradio" aria-checked={prefs.size === s.id} className={menuItemCls} data-testid={`admin-text-${s.id}`}
                      onClick={() => { setPrefs({ size: s.id }); close(); }}>
                      <span className={s.cls}>{t(s.label)}</span>{prefs.size === s.id && <Check size={16} aria-hidden />}
                    </button>
                  ))}
                </HoverMenu>
              </div>
              <div className="hidden sm:block">
              <HoverMenu id="admin-tool-theme" label={t('Theme')} buttonClassName={tool} panelClassName={menuPanelCls}
                button={prefs.theme === 'system' ? <Monitor size={17} className="text-sky-500" aria-hidden /> : dark ? <Sun size={17} className="text-amber-400" aria-hidden /> : <Moon size={17} className="text-purple-600" aria-hidden />}>
                {close => THEMES.map(c => {
                  const Icon = c.id === 'light' ? Sun : c.id === 'dark' ? Moon : Monitor;
                  return (
                    <button key={c.id} type="button" role="menuitemradio" aria-checked={prefs.theme === c.id} className={menuItemCls} data-testid={`admin-theme-${c.id}`}
                      onClick={() => { setPrefs({ theme: c.id }); close(); }}>
                      <span className="flex items-center gap-2"><Icon size={16} aria-hidden />{t(c.label)}</span>{prefs.theme === c.id && <Check size={16} aria-hidden />}
                    </button>
                  );
                })}
              </HoverMenu>
              </div>
              <a href="/" target="_blank" rel="noopener" className={`${tool} hidden sm:grid`} aria-label={t('View website')} title={t('View website')} data-testid="view-website">
                <Globe size={17} className="text-sky-500" aria-hidden />
              </a>
              <span className="mx-1 h-5 w-px bg-a-line" aria-hidden />
              <HoverMenu id="admin-profile" label={t('Account: {name}', { name })} hover={false} buttonClassName="grid h-8 w-8 place-items-center rounded-full bg-gradient-to-br from-purple-600 via-fuchsia-600 to-amber-400 text-[0.72rem] font-extrabold text-white outline-none focus-visible:ring-2 focus-visible:ring-fuchsia-500/50"
                panelClassName={`${menuPanelCls} w-60`} button={<span aria-hidden>{initials(name)}</span>}>
                {close => <>
                  <div className="flex items-center gap-3 px-3 py-2">
                    <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-gradient-to-br from-purple-600 via-fuchsia-600 to-amber-400 text-xs font-extrabold text-white" aria-hidden>{initials(name)}</span>
                    <div className="min-w-0"><p className="truncate font-semibold text-a-ink" dir="auto">{name}</p><p className="truncate text-xs text-a-muted" data-testid="menu-role">{me.kind === 'staff' ? t(me.roleLabel) : t(words.role)}</p></div>
                  </div>
                  {/* Phones: the theme lives here (the top bar has no room for it) */}
                  <div role="group" aria-label={t('Theme')} className="mx-1.5 mb-1 grid grid-cols-3 gap-1 rounded-xl bg-a-hover p-1 sm:hidden">
                    {THEMES.map(c => {
                      const Icon = c.id === 'light' ? Sun : c.id === 'dark' ? Moon : Monitor;
                      return <button key={c.id} type="button" role="menuitemradio" aria-checked={prefs.theme === c.id} aria-label={t(c.label)} title={t(c.label)} data-testid={`admin-theme-m-${c.id}`} onClick={() => setPrefs({ theme: c.id })}
                        className={`grid h-9 place-items-center rounded-lg ${prefs.theme === c.id ? 'bg-a-surface-2 text-fuchsia-600 shadow-sm' : 'text-a-muted'}`}><Icon size={16} /></button>;
                    })}
                  </div>
                  <div className="my-1 h-px bg-a-line" />
                  <button type="button" role="menuitem" className={`${menuItemCls} !justify-start font-medium`} onClick={() => { close(); go('account'); }} data-testid="menu-account"><UserRound size={16} aria-hidden />{t('Account')}</button>
                  <button type="button" role="menuitem" className={`${menuItemCls} !justify-start font-medium`} onClick={() => { close(); go('settings', 'profile'); }} data-testid="menu-profile"><Building2 size={16} aria-hidden />{t(words.profile)}</button>
                  <button type="button" role="menuitem" className={`${menuItemCls} !justify-start font-medium`} onClick={() => { close(); markVersionSeen(); go('whats-new'); }}><History size={16} aria-hidden />{t("What's new")}</button>
                  {canInstall && <button type="button" role="menuitem" className={`${menuItemCls} !justify-start font-medium sm:hidden`} onClick={() => { close(); install(); }}><Download size={16} aria-hidden />{t('Install app')}</button>}
                  <a role="menuitem" href="/" target="_blank" rel="noopener" className={`${menuItemCls} !justify-start font-medium sm:hidden`} onClick={close}><Globe size={16} aria-hidden />{t('View website')}</a>
                  <div className="my-1 h-px bg-a-line" />
                  <button type="button" role="menuitem" className={`${menuItemCls} !justify-start font-medium !text-rose-600`} onClick={() => { close(); leave(onLogout)(); }} data-testid="menu-signout"><LogOut size={16} className="rtl:-scale-x-100" aria-hidden />{t('Sign out')}</button>
                </>}
              </HoverMenu>
            </div>
          </div>
        </header>
        {conflict && (
          <div role="alert" className="flex flex-wrap items-center gap-3 border-b border-amber-500/30 bg-amber-500/10 px-4 py-2.5 text-sm text-amber-800 sm:px-6 [.admin-ui:not(.a-light)_&]:text-amber-200">
            <AlertTriangle size={16} className="shrink-0" />
            <span className="min-w-0 flex-1">{t('The site was changed in another tab or device. To avoid overwriting that work, saving here is paused.')}</span>
            <button className={btnGhost} onClick={reloadLatest}><RefreshCw size={13} />{t('Load latest')}</button>
          </div>
        )}
        {paused && !conflict && dirty && (
          <div role="alert" className="flex flex-wrap items-center gap-3 border-b border-red-500/30 bg-red-500/10 px-4 py-2.5 text-sm text-rose-700 sm:px-6 [.admin-ui:not(.a-light)_&]:text-rose-200">
            <AlertTriangle size={16} className="shrink-0" />
            <span className="min-w-0 flex-1">{t('The last save did not go through. Your changes are still here.')}</span>
            <button className={btnGhost} onClick={() => { setPaused(false); }}>{t('Try again')}</button>
          </div>
        )}
        <main id="main" className={`admin-main mx-auto px-4 pb-28 pt-6 sm:px-6 lg:px-8 lg:pb-12 ${page === 'overview' ? 'max-w-7xl' : 'max-w-6xl'}`}>{body()}</main>
      </div>

      {/* Phones: an app-like bar with the everyday pages and a big "+" in the middle */}
      <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-a-line bg-a-topbar backdrop-blur-xl lg:hidden" style={{ paddingBottom: 'env(safe-area-inset-bottom)' }} aria-label={t('Quick')}>
        <div className="mx-auto grid h-16 max-w-md grid-cols-5 items-center">
          {([['overview', 'Home', <LayoutDashboard size={20} />], ['calendar', 'Calendar', <CalendarDays size={20} />]] as [PageId, string, React.ReactNode][]).filter(([id]) => pageOn(id)).map(([id, l, icon]) => (
            <button key={id} onClick={() => go(id)} aria-current={page === id ? 'page' : undefined} className={`flex flex-col items-center gap-0.5 text-[0.7rem] font-semibold ${page === id ? 'text-fuchsia-600' : 'text-a-muted'}`}>{icon}<span className="max-w-full truncate px-1">{t(l)}</span></button>
          ))}
          <div className="flex justify-center">{newItems.length > 0 && <button onClick={() => setNewMenu(true)} aria-label={t('New')} className="-mt-7 flex h-14 w-14 items-center justify-center rounded-full bg-gradient-to-br from-purple-600 to-fuchsia-600 text-white shadow-lg shadow-fuchsia-600/40 ring-4 ring-[var(--a-page)]"><Plus size={26} /></button>}</div>
          {([['invoices', 'Invoices', <Receipt size={20} />], ['students', 'Students', <GraduationCap size={20} />]] as [PageId, string, React.ReactNode][]).filter(([id]) => pageOn(id)).slice(0, 1).map(([id, l, icon]) => (
            <button key={id} onClick={() => go(id)} aria-current={page === id ? 'page' : undefined} className={`relative flex flex-col items-center gap-0.5 text-[0.7rem] font-semibold ${page === id ? 'text-fuchsia-600' : 'text-a-muted'}`}>{icon}<span>{t(l)}</span>{(badges.invoices?.n || 0) > 0 && <span className="absolute end-3 top-0 h-2 w-2 rounded-full bg-rose-500" />}</button>
          ))}
          <button onClick={() => setMenu(true)} className="flex flex-col items-center gap-0.5 text-[0.7rem] font-semibold text-a-muted"><Menu size={20} /><span>{t('Menu')}</span></button>
        </div>
      </nav>
      {/* Phones: the "+" opens a bottom sheet */}
      {newMenu && (
        <div className="fixed inset-0 z-50 sm:hidden">
          <div className="absolute inset-0 bg-[#0b0220]/50 backdrop-blur-sm" onClick={() => setNewMenu(false)} />
          <div className="absolute inset-x-0 bottom-0 rounded-t-[1.75rem] border-t border-a-line bg-a-surface-2 p-4 pb-8 shadow-2xl" style={{ paddingBottom: 'max(2rem, env(safe-area-inset-bottom))' }}>
            <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-a-track" />
            {newList}
          </div>
        </div>
      )}
      {!noSave && !prefs.autoSave && dirty && !conflict && (
        <div role="region" aria-label={t('Save changes')} data-testid="manual-save-bar"
          className="fixed bottom-20 left-1/2 z-[350] flex w-[min(92vw,34rem)] -translate-x-1/2 items-center justify-between gap-3 rounded-2xl border border-amber-400/50 bg-a-surface-2 px-4 py-3 shadow-2xl lg:bottom-6">
          <div className="flex min-w-0 items-center gap-2 text-sm font-semibold text-a-ink">
            <AlertTriangle size={16} className="shrink-0 text-amber-500" aria-hidden />
            <span className="truncate">{t('Manual save mode: click Save changes when ready.')}</span>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <button type="button" onClick={reloadLatest} disabled={saving} className={`${btnGhost} !h-9 !px-3`}>{t('Discard')}</button>
            <button type="button" onClick={save} disabled={saving} className={`${btnPrimary} !h-9 !px-4`}>
              {saving ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}{t('Save changes')}
            </button>
          </div>
        </div>
      )}
      {toast && (
        <div role="status" className={`fixed bottom-24 left-1/2 z-[400] -translate-x-1/2 rounded-xl px-5 py-3 text-sm font-semibold shadow-2xl lg:bottom-6 ${toast.kind === 'ok' ? 'bg-emerald-600 text-white' : 'bg-red-600 text-white'}`}>{toast.text}</div>
      )}
    </div>
    </MeContext.Provider>
    </AdminLangProvider>
  );
};
