import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  PlayCircle, Bot, CalendarCheck, Check, CircleHelp, Download, FolderGit2, Globe, Layers, LogOut, Menu, MessageSquareQuote, Monitor,
  GraduationCap, PanelLeftClose, PanelLeftOpen, Route, Save, RefreshCw, Search, Settings2, Newspaper, Sparkles, Type, Languages, Sun, Moon, X, CheckCircle2, AlertTriangle, Loader2,
  Gift, Receipt, BookOpen, FileText, FilePlus2, UserPlus, UserRound, Wallet, RotateCcw, Plus, LayoutDashboard, Contact, PenSquare, History, Megaphone, BarChart3, Package, Tag,
} from 'lucide-react';
import { adminApi } from './api';
import { BlogAdminPage } from './blogAdmin';
import { LandingAdminPage } from './landingAdmin';
import { PaymentsPage } from './money/Payments';
import { ReportsPage } from './money/Reports';
import { CatalogPage } from './money/Catalog';
import { PromosPage } from './money/Promos';
import { StudentsPage } from './studentsAdmin';
import { LeadsPage } from './leadsAdmin';
import { BillingPage, openBilling, type BillingTab } from './billing/BillingPage';
import { moduleOfPage, moduleOn } from '../../shared/modules';
import { CURRENT_VERSION } from '../../shared/changelog';
import { SEEN_KEY, WhatsNewPage } from './whatsNew';
import { OLD_PAGE_TAB, SETTINGS_TABS, SettingsPage, normalizeSettingsTab, type SettingsTab } from './settingsHub';
import { billingApi, isOverdue, type Summary } from './billing/shared';
import { btnGhost, btnPrimary, useDialog } from './ui';
import { ADMIN_LANGS, AdminLangProvider, translate } from './i18n';
import { defaultSiteData } from '../data/siteData';
import { mergeContent } from '../data/content';
import { defaultAppointmentSettings } from '../../shared/appointments';
import type { SiteDocT } from './pages';
import { BrandingPage } from './brandingAdmin';
import { SeoPage } from './seoAdmin';
import { ProjectsPage } from './projectsAdmin';
import { ALL_SEED_IDS } from '../../shared/projectSeeds';
import { confirmLeave, hasUnsaved, setIntent } from './leaveGuard';
import {
  OverviewPage, AppointmentsPage, AvailabilityPage, TypesPage, ReviewsPage, ServicesPage, FaqPage,
  PlatformsPage, AutomationsPage, MediaPage, JourneyPage, TeachingPage, HeroContactPage, IntegrationsPage, SecurityPage, BackupPage,
} from './pages';
import { HoverMenu, menuItemCls, menuPanelCls } from './shell/HoverMenu';
import { NotificationBell, type Note } from './shell/NotificationBell';
import { SearchBox, SearchPage, type PageEntry, type SearchHit } from './shell/Search';
import { AccountPage, initials, type AccountInfo } from './shell/AccountPage';
import { TEXT_SIZES, THEMES, loadPrefs, savePrefs, useSystemDark, type Prefs } from './shell/prefs';
import { useInstallPrompt } from './shell/install';

/**
 * Every dashboard page. To add one: add its id here, a NAV entry below (group, label, icon) and a `case` in body().
 * A page of a module (shared/modules.ts) is hidden automatically when that module is switched off.
 */
export type PageId = 'clients' | 'quotations' | 'invoices' | 'receipts' | 'renewals' | 'billing-settings' | 'leads' | 'students' | 'blog' | 'landing' | 'payments' | 'reports' | 'catalog' | 'promos' | 'overview' | 'appointments' | 'availability' | 'types' | 'projects' | 'reviews' | 'media' | 'services' | 'teaching' | 'faq' | 'platforms' | 'automations' | 'journey' | 'hero' | 'branding' | 'integrations' | 'security' | 'backup' | 'seo' | 'settings' | 'whats-new' | 'account' | 'search';
const BILLING: Partial<Record<PageId, BillingTab>> = { clients: 'clients', quotations: 'quotations', invoices: 'invoices', receipts: 'receipts', renewals: 'renewals', 'billing-settings': 'settings' };

/** A menu entry: `label` is the English text (translated with t() in bn-*.ts / ar-*.ts), `icon` a 16 px lucide icon. */
export type NavItem = { id: PageId; label: string; icon: React.ReactNode };
/**
 * The menu puts what needs you first and set-once configuration last (like Linear or Stripe):
 * inbox (things people sent) → money → website content; Settings (one page with tabs, src/admin/settingsHub.tsx)
 * is pinned at the bottom of the sidebar with the version and the fold button, like the owner's other project.
 * Pages that moved into Settings keep their ids: opening one lands on its tab (OLD_PAGE_TAB).
 */
export const NAV: { group: string; items: NavItem[] }[] = [
  { group: '', items: [{ id: 'overview', label: 'Dashboard', icon: <LayoutDashboard size={16} /> }] },
  { group: 'Inbox', items: [
    { id: 'appointments', label: 'Bookings', icon: <CalendarCheck size={16} /> },
    { id: 'reviews', label: 'Reviews', icon: <MessageSquareQuote size={16} /> },
    { id: 'students', label: 'Students', icon: <GraduationCap size={16} /> },
    { id: 'leads', label: 'Free guide & leads', icon: <Gift size={16} /> },
  ] },
  { group: 'Money', items: [
    { id: 'clients', label: 'Clients', icon: <Contact size={16} /> },
    { id: 'quotations', label: 'Quotations', icon: <FileText size={16} /> },
    { id: 'invoices', label: 'Invoices', icon: <Receipt size={16} /> },
    { id: 'receipts', label: 'Receipts', icon: <Wallet size={16} /> },
    { id: 'renewals', label: 'Renewals', icon: <RotateCcw size={16} /> },
    { id: 'payments', label: 'Payments', icon: <Wallet size={16} /> },
    { id: 'reports', label: 'Reports', icon: <BarChart3 size={16} /> },
    { id: 'catalog', label: 'Catalog', icon: <Package size={16} /> },
    { id: 'promos', label: 'Promo codes', icon: <Tag size={16} /> },
  ] },
  { group: 'Website', items: [
    { id: 'hero', label: 'Hero', icon: <Type size={16} /> },
    { id: 'projects', label: 'Projects', icon: <FolderGit2 size={16} /> },
    { id: 'services', label: 'Services', icon: <Layers size={16} /> },
    { id: 'teaching', label: 'Teaching', icon: <BookOpen size={16} /> },
    { id: 'blog', label: 'Blog', icon: <Newspaper size={16} /> },
    { id: 'landing', label: 'Landing pages', icon: <Megaphone size={16} /> },
    { id: 'media', label: 'Media showcase', icon: <PlayCircle size={16} /> },
    { id: 'faq', label: 'FAQ', icon: <CircleHelp size={16} /> },
    { id: 'journey', label: 'Current focus', icon: <Route size={16} /> },
    { id: 'platforms', label: 'Platforms', icon: <Sparkles size={16} /> },
    { id: 'automations', label: 'Automations', icon: <Bot size={16} /> },
  ] },
  { group: 'Settings', items: [
    { id: 'settings', label: 'Settings', icon: <Settings2 size={16} /> },
  ] },
];
/** Pages reached from the top bar rather than the menu (account menu, search box, version link). */
const EXTRA_PAGES: { id: PageId; label: string }[] = [{ id: 'whats-new', label: "What's new" }, { id: 'account', label: 'Account' }, { id: 'search', label: 'Search' }];

const initialDoc = (saved: any): SiteDocT => {
  const a = saved?.appointments || defaultAppointmentSettings;
  return {
    version: 1,
    settings: { ...defaultSiteData.settings, ...(saved?.settings || {}) },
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

export const Dashboard = ({ exit, onLogout }: { exit: () => void; onLogout: () => void }) => {
  const [page, setPage] = useState<PageId>(() => {
    const p = localStorage.getItem('admin-page');
    if (p === 'billing') return 'quotations';
    if (p && OLD_PAGE_TAB[p]) return 'settings';
    return NAV.some(g => g.items.some(i => i.id === p)) || EXTRA_PAGES.some(x => x.id === p) ? (p as PageId) : 'overview';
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
  const update = useCallback((patch: Partial<SiteDocT> | ((d: SiteDocT) => Partial<SiteDocT>)) => {
    setDoc(d => (d ? { ...d, ...(typeof patch === 'function' ? patch(d) : patch) } : d));
    editSeq.current++;
    setDirty(true);
    setPaused(false);
  }, []);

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

  // Changes save on their own a moment after you stop editing.
  useEffect(() => {
    if (!dirty || saving || paused || conflict) return;
    const timer = setTimeout(save, 1200);
    return () => clearTimeout(timer);
  }, [doc, dirty, saving, paused, conflict, save]);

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

  const go = (id: PageId, settingsTabFor?: SettingsTab) => {
    // A page that moved into Settings opens its tab there.
    const tab = settingsTabFor || OLD_PAGE_TAB[id];
    const next: PageId = tab ? 'settings' : id;
    if ((next !== page || (tab && tab !== settingsTab)) && !confirmLeave()) return;
    if (tab) setSettingsTab(tab);
    setPage(next); setMenu(false); setNewMenu(false); window.scrollTo(0, 0);
  };
  const allItems = useMemo(() => NAV.flatMap(g => g.items.map(i => ({ ...i, group: g.group }))), []);
  const current = allItems.find(i => i.id === page);
  const title = current?.label || EXTRA_PAGES.find(x => x.id === page)?.label || '';
  const drawerRef = useRef<HTMLDivElement>(null);
  useDialog(menu, () => setMenu(false), drawerRef);
  useEffect(() => { if (!newMenu) return; const k = (e: KeyboardEvent) => { if (e.key === 'Escape') setNewMenu(false); }; window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k); }, [newMenu]);

  // Menu badges: things waiting for you (billing, payments to check, reviews to approve, renewals soon)
  const [inbox, setInbox] = useState({ payments: 0, reviews: 0 });
  useEffect(() => {
    billingApi<{ docs: Summary[] }>('list').then(r => setDocs(r.docs)).catch(() => undefined);
    Promise.all([
      adminApi<{ bookings: { status: string; payment?: { txId?: string } }[] }>('bookings').then(r => r.bookings.filter(b => b.status === 'pending_payment' && b.payment?.txId).length).catch(() => 0),
      adminApi<{ reviews: unknown[] }>('reviews_pending').then(r => r.reviews.length).catch(() => 0),
    ]).then(([payments, reviews]) => setInbox({ payments, reviews }));
  }, [page]);
  const soon = new Date(Date.now() + 14 * 86_400_000).toISOString().slice(0, 10), todayYmd = new Date().toISOString().slice(0, 10);
  const badges: Partial<Record<PageId, { n: number; alert?: boolean }>> = {
    appointments: { n: inbox.payments, alert: inbox.payments > 0 },
    reviews: { n: inbox.reviews, alert: inbox.reviews > 0 },
    quotations: { n: docs.filter(d => d.kind === 'quotation' && d.status === 'accepted').length },
    invoices: { n: docs.filter(d => d.kind === 'invoice' && (d.status === 'issued' || d.status === 'partially_paid')).length, alert: docs.some(d => isOverdue(d)) },
    renewals: { n: docs.filter(d => d.kind === 'invoice' && d.status !== 'void' && d.status !== 'draft').flatMap(d => d.renewals || []).filter(r => r.date >= todayYmd && r.date <= soon).length },
  };

  /** Pages of modules switched off in Settings → Profile & business → Modules are hidden (shared/modules.ts). */
  const pageOn = (id: string) => { const m = moduleOfPage(id); return !m || !doc || moduleOn(doc.settings, m); };
  useEffect(() => { if (doc && !pageOn(page)) setPage('overview'); }, [doc, page]); // eslint-disable-line react-hooks/exhaustive-deps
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
    const p = target.page as PageId;
    if (target.docId && BILLING[p]) { openBilling(`open:${target.docId}`); setBillingNonce(n => n + 1); }
    go(p);
  };
  const openSearch = (q: string) => { setSearchQ(q); go('search'); };
  const markVersionSeen = () => { try { localStorage.setItem(SEEN_KEY, CURRENT_VERSION); } catch { /* ignore */ } setSeen(CURRENT_VERSION); };

  /** What the search box can jump to: every menu page, each Settings tab and the top-bar pages (in the current language). */
  const pageEntries: PageEntry[] = useMemo(() => [
    ...allItems.filter(i => pageOn(i.id)).map(i => ({ key: i.id, label: t(i.label), en: i.label, group: i.group ? t(i.group) : '', icon: i.icon, open: () => go(i.id) })),
    ...SETTINGS_TABS.map(x => ({ key: `settings:${x.id}`, label: t(x.label), en: x.label, group: t('Settings'), icon: x.icon, open: () => go('settings', x.id) })),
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
  useEffect(() => { if (!prefs.collapsed) setTip(null); }, [prefs.collapsed]);

  const navBtn = (i: NavItem, mini: boolean) => {
    const on = page === i.id;
    const b = badges[i.id];
    const label = t(i.label);
    return (
      <button key={i.id} onClick={() => go(i.id)} aria-current={on ? 'page' : undefined} aria-label={mini ? label : undefined} {...tipProps(mini, label)}
        className={`group relative flex w-full items-center gap-3 rounded-xl py-1.5 text-[0.92rem] font-medium transition ${mini ? 'justify-center px-0' : 'px-2'} ${on ? 'bg-white text-[#1b0b3a] shadow-[0_8px_24px_-12px_rgb(0_0_0/0.6)]' : 'text-white/75 hover:bg-white/[0.07] hover:text-white'}`}>
        <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg transition-colors ${on ? 'bg-gradient-to-br from-purple-600 to-fuchsia-600 text-white' : 'bg-white/[0.06] group-hover:bg-white/10'}`}>{i.icon}</span>
        {!mini && <span className="truncate">{label}</span>}
        {b && b.n > 0 && (mini
          ? <span className={`absolute end-1 top-0.5 h-2 w-2 rounded-full ${b.alert ? 'bg-rose-500' : 'bg-fuchsia-500'}`} aria-hidden />
          : <span className={`ms-auto flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-[0.7rem] font-extrabold tabular-nums text-white ${b.alert ? 'bg-rose-600' : 'bg-fuchsia-600'}`}>{b.n > 99 ? '99+' : b.n}</span>)}
      </button>
    );
  };

  const groups = NAV.map(g => ({ ...g, items: g.items.filter(i => pageOn(i.id)) })).filter(g => g.items.length);
  const sidebar = (mini: boolean, drawer = false) => (
    <nav aria-label={t('Menu')} className="admin-sidebar flex h-full flex-col text-white">
      <div className={`flex h-16 shrink-0 items-center gap-3 ${mini ? 'justify-center px-2' : 'px-4'}`}>
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-purple-500 to-fuchsia-600 font-display text-base font-bold text-white shadow-lg shadow-fuchsia-900/40" aria-hidden>AA</span>
        {!mini && <div className="min-w-0"><div className="truncate font-display text-[1.02rem] font-bold">Al Amin</div><div className="text-[0.66rem] font-bold uppercase tracking-[0.14em] text-white/45">{t('Owner dashboard')}</div></div>}
        {drawer && <button type="button" onClick={() => setMenu(false)} aria-label={t('Close menu')} className="ms-auto rounded-lg p-2 text-white/70 hover:bg-white/10 hover:text-white"><X size={18} /></button>}
      </div>
      <div className={`admin-scroll flex-1 space-y-3 overflow-y-auto pb-4 pt-1 ${mini ? 'px-2' : 'px-3'}`} onScroll={() => setTip(null)}>
        {groups.filter(g => g.group !== 'Settings').map(g => (
          <div key={g.group || 'top'}>
            {g.group && (mini ? <hr className="mx-2 mb-1.5 border-white/10" aria-hidden /> : <div className="mb-1 px-2.5 text-[0.66rem] font-bold uppercase tracking-[0.14em] text-white/40">{t(g.group)}</div>)}
            <div className="space-y-0.5">{g.items.map(i => navBtn(i, mini))}</div>
          </div>
        ))}
      </div>
      {/* Bottom, always in view: Settings, the version (opens What's new) and folding the menu to icons. */}
      <div className={`space-y-1 border-t border-white/10 ${mini ? 'p-2' : 'p-3'}`}>
        {groups.filter(g => g.group === 'Settings').flatMap(g => g.items).map(i => navBtn(i, mini))}
        <div className={`flex items-center pt-1 ${mini ? 'flex-col gap-1' : 'justify-between ps-1'}`}>
          <button type="button" onClick={() => { markVersionSeen(); go('whats-new'); }} {...tipProps(mini, t("What's new"))} title={mini ? undefined : t("What's new")} data-testid="app-version"
            className={`relative inline-flex items-center gap-1.5 rounded-lg px-1.5 py-1 text-[0.7rem] font-semibold tabular-nums tracking-wide transition-colors hover:bg-white/[0.07] hover:text-white ${page === 'whats-new' ? 'text-white' : 'text-white/60'}`}>
            {mini ? `v${CURRENT_VERSION.split('.').slice(0, 2).join('.')}` : <>{t('Version')} {CURRENT_VERSION}<span className="text-white/40">·</span>{t("What's new")}</>}
            {seen !== CURRENT_VERSION && doc?.settings.whatsNew?.badge !== false && (
              <span className="relative flex h-2 w-2" data-testid="app-version-new">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-amber-300 opacity-60 motion-reduce:hidden" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-amber-300" />
                <span className="sr-only">{t('new')}</span>
              </span>
            )}
          </button>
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

  const body = () => {
    if (loadErr) return <p className="text-sm text-red-300">{loadErr}</p>;
    if (page === 'account') return <AccountPage info={account} onName={n => setAccount(a => (a ? { ...a, displayName: n } : a))} prefs={prefs} setPrefs={setPrefs} flash={flash} onLogout={leave(onLogout)} />;
    if (page === 'search') return <SearchPage initial={searchQ} pages={pageEntries} show={pageOn} onHit={openTarget} />;
    if (!doc) return <div className="flex justify-center py-24"><Loader2 className="animate-spin text-fuchsia-400" /></div>;
    const p = { doc, update, flash };
    const bt = BILLING[page];
    if (bt) return <BillingPage key={`${bt}-${billingNonce}`} tab={bt} onTab={bt2 => (bt2 === 'settings' ? go('settings', 'payments') : go((Object.keys(BILLING) as PageId[]).find(k => BILLING[k] === bt2) || 'quotations'))} flash={flash} site={{ email: doc.settings.email, phone: doc.settings.phone, address: doc.settings.address, website: doc.settings.website }} />;
    switch (page) {
      // The sky (clock, prayer times, weather) sits inside the Overview hero (src/admin/pages.tsx).
      case 'overview': return <OverviewPage {...p} go={go as (id: string) => void} />;
      case 'appointments': return <AppointmentsPage flash={flash} />;
      case 'availability': return <AvailabilityPage {...p} />;
      case 'types': return <TypesPage {...p} />;
      case 'projects': return <ProjectsPage {...p} />;
      case 'reviews': return <ReviewsPage {...p} />;
      case 'media': return <MediaPage {...p} />;
      case 'blog': return <BlogAdminPage flash={flash} />;
      case 'landing': return <LandingAdminPage doc={doc} flash={flash} />;
      case 'payments': return <PaymentsPage flash={flash} />;
      case 'reports': return <ReportsPage flash={flash} />;
      case 'catalog': return <CatalogPage flash={flash} />;
      case 'promos': return <PromosPage flash={flash} />;
      case 'leads': return <LeadsPage {...p} />;
      case 'students': return <StudentsPage flash={flash} plans={[...doc.content.teaching.plans.map(x => x.name), ...doc.content.teaching.courses.map(x => x.name)]} />;
      case 'services': return <ServicesPage {...p} />;
      case 'teaching': return <TeachingPage {...p} />;
      case 'faq': return <FaqPage {...p} />;
      case 'platforms': return <PlatformsPage {...p} />;
      case 'automations': return <AutomationsPage {...p} />;
      case 'journey': return <JourneyPage {...p} />;
      case 'branding': return <BrandingPage {...p} />;
      case 'hero': return <HeroContactPage {...p} />;
      case 'seo': return <SeoPage {...p} />;
      case 'integrations': return <IntegrationsPage flash={flash} />;
      case 'security': return <SecurityPage flash={flash} onLogout={onLogout} />;
      case 'backup': return <BackupPage {...p} />;
      case 'whats-new': return <WhatsNewPage />;
      case 'settings': return <SettingsPage {...p} tab={settingsTab} onTab={tb => { if (tb !== settingsTab && confirmLeave()) { setSettingsTab(tb); window.scrollTo(0, 0); } }} onLogout={onLogout} go={id => go(id as PageId)} />;
    }
    return null;
  };

  const noSave = !!BILLING[page] || page === 'whats-new' || page === 'account' || page === 'search' || page === 'students' || page === 'blog' || page === 'landing' || page === 'payments' || page === 'reports' || page === 'catalog' || page === 'promos' || page === 'appointments' || page === 'integrations' || page === 'security' || page === 'overview'
    || (page === 'settings' && !SETTINGS_TABS.find(x => x.id === settingsTab)?.site);
  const tool = 'relative grid h-8 w-8 place-items-center rounded-full text-a-ink-2 outline-none transition-colors hover:bg-a-surface focus-visible:ring-2 focus-visible:ring-fuchsia-500/40';
  const roundBtn = 'relative grid h-10 w-10 shrink-0 place-items-center rounded-full text-a-ink-2 outline-none transition-colors hover:bg-a-hover hover:text-fuchsia-600 focus-visible:ring-2 focus-visible:ring-fuchsia-500/40';
  const name = account?.displayName || 'Al Amin';
  const sizeNow = TEXT_SIZES.find(s => s.id === prefs.size)!;

  // Dates read the page language while rendering, so set it before the children render (not in an effect)
  if (typeof document !== 'undefined') document.documentElement.lang = prefs.lang;
  return (
    <AdminLangProvider value={prefs.lang}>
    <div lang={prefs.lang} dir={dir} className={`admin-ui min-h-screen bg-a-page text-a-ink ${dark ? '' : 'a-light'} ${prefs.lang === 'bn' ? 'admin-bn' : ''} ${prefs.lang === 'ar' ? 'admin-ar' : ''}`}>
      <aside className={`fixed inset-y-0 start-0 z-40 hidden transition-[width] duration-200 lg:block ${prefs.collapsed ? 'w-[4.75rem]' : 'w-[17rem]'}`} data-collapsed={prefs.collapsed}>{sidebar(prefs.collapsed)}</aside>
      {tip && prefs.collapsed && (
        <div role="tooltip" className="pointer-events-none fixed start-[5.25rem] z-[60] hidden -translate-y-1/2 whitespace-nowrap rounded-lg bg-[#1b0b3a] px-2.5 py-1.5 text-xs font-semibold text-white shadow-lg ring-1 ring-white/10 lg:block" style={{ top: tip.top }}>{tip.text}</div>
      )}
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
            {current?.group && <div className="hidden truncate text-[0.7rem] font-bold uppercase tracking-[0.12em] text-a-faint sm:block">{t(current.group)}</div>}
            <h1 className="truncate font-display text-[1.02rem] font-bold text-a-ink">{t(title)}</h1>
          </div>
          <SearchBox pages={pageEntries} show={pageOn} onHit={openTarget} onSeeAll={openSearch} inputRef={searchRef} />
          <div className="ms-auto flex shrink-0 items-center gap-1 sm:gap-1.5">
            {/* Save status: icon only on phones (the text from xl up), always announced to screen readers */}
            {!noSave && (saving
              ? <span role="status" title={t('Saving…')} className="inline-flex items-center gap-1.5 text-xs text-a-muted"><Loader2 size={15} className="animate-spin" /><span className="sr-only xl:not-sr-only">{t('Saving…')}</span></span>
              : dirty
                ? <span role="status" title={t('Unsaved changes')} className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-600"><AlertTriangle size={15} /><span className="sr-only xl:not-sr-only">{t('Unsaved changes')}</span></span>
                : <span role="status" title={t('All changes saved')} className="inline-flex items-center gap-1.5 text-xs text-emerald-600"><CheckCircle2 size={15} /><span className="sr-only xl:not-sr-only">{t('All changes saved')}</span></span>)}
            {!noSave && <button onClick={save} disabled={!dirty || saving || conflict} className={`${btnPrimary} !h-9 !px-3.5 disabled:opacity-40`} aria-label={t('Save now')}>{saving ? <Loader2 size={13} className="animate-spin" /> : <Save size={13} />}<span className="hidden 2xl:inline">{t('Save now')}</span></button>}
            <div className="relative hidden sm:block">
              <button onClick={() => setNewMenu(v => !v)} className={`${btnPrimary} !h-9 !rounded-full`} aria-expanded={newMenu}><Plus size={15} />{t('New')}</button>
              {newMenu && <>
                <div className="fixed inset-0 z-40" onClick={() => setNewMenu(false)} />
                <div className="absolute end-0 top-11 z-50 w-64 rounded-2xl border border-a-line bg-a-surface-2 p-1.5 shadow-xl">
                  <div className="px-2.5 pb-1 pt-1.5 text-xs font-bold uppercase tracking-wide text-a-faint">{t('Create new')}</div>
                  {newList}
                </div>
              </>}
            </div>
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
                    <div className="min-w-0"><p className="truncate font-semibold text-a-ink" dir="auto">{name}</p><p className="truncate text-xs text-a-muted">{t('Owner')}</p></div>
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
          {([['overview', 'Home', <LayoutDashboard size={20} />], ['quotations', 'Quotations', <FileText size={20} />]] as [PageId, string, React.ReactNode][]).filter(([id]) => pageOn(id)).map(([id, l, icon]) => (
            <button key={id} onClick={() => go(id)} aria-current={page === id ? 'page' : undefined} className={`flex flex-col items-center gap-0.5 text-[0.7rem] font-semibold ${page === id ? 'text-fuchsia-600' : 'text-a-muted'}`}>{icon}<span className="max-w-full truncate px-1">{t(l)}</span></button>
          ))}
          <div className="flex justify-center"><button onClick={() => setNewMenu(true)} aria-label={t('New')} className="-mt-7 flex h-14 w-14 items-center justify-center rounded-full bg-gradient-to-br from-purple-600 to-fuchsia-600 text-white shadow-lg shadow-fuchsia-600/40 ring-4 ring-[var(--a-page)]"><Plus size={26} /></button></div>
          {([['invoices', 'Invoices', <Receipt size={20} />]] as [PageId, string, React.ReactNode][]).filter(([id]) => pageOn(id)).map(([id, l, icon]) => (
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
      {toast && (
        <div role="status" className={`fixed bottom-24 left-1/2 z-[400] -translate-x-1/2 rounded-xl px-5 py-3 text-sm font-semibold shadow-2xl lg:bottom-6 ${toast.kind === 'ok' ? 'bg-emerald-600 text-white' : 'bg-red-600 text-white'}`}>{toast.text}</div>
      )}
    </div>
    </AdminLangProvider>
  );
};
