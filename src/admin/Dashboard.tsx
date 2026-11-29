import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BarChart3, PlayCircle, Bot, CalendarCheck, CalendarClock, CircleHelp, Download, FolderGit2, Layers, ListChecks, LogOut, Menu, MessageSquareQuote,
  GraduationCap, Plug, Route, Save, ChevronDown, RefreshCw, Settings2, ShieldCheck, Newspaper, Users, Sparkles, Type, Languages, Sun, Moon, Upload, X, CheckCircle2, AlertTriangle, Loader2, ExternalLink,
  Palette, Gift, Receipt, BookOpen, FileText, FilePlus2, UserPlus, Wallet, RotateCcw, Plus, LayoutDashboard, Contact, PenSquare, SearchCheck,
} from 'lucide-react';
import { adminApi } from './api';
import { BlogAdminPage } from './blogAdmin';
import { StudentsPage } from './studentsAdmin';
import { LeadsPage } from './leadsAdmin';
import { BillingPage, openBilling, type BillingTab } from './billing/BillingPage';
import { moduleOfPage, moduleOn } from '../../shared/modules';
import { CURRENT_VERSION } from '../../shared/changelog';
import { SEEN_KEY, WhatsNewPage } from './whatsNew';
import { OLD_PAGE_TAB, SETTINGS_TABS, SettingsPage, isSettingsTab, type SettingsTab } from './settingsHub';
import { billingApi, isOverdue, type Summary } from './billing/shared';
import { btnGhost, btnPrimary, useDialog } from './ui';
import { AdminLangProvider, translate } from './i18n';
import { defaultSiteData } from '../data/siteData';
import { defaultContent, mergeContent } from '../data/content';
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

type PageId = 'clients' | 'quotations' | 'invoices' | 'receipts' | 'renewals' | 'billing-settings' | 'leads' | 'students' | 'blog' | 'overview' | 'appointments' | 'availability' | 'types' | 'projects' | 'reviews' | 'media' | 'services' | 'teaching' | 'faq' | 'platforms' | 'automations' | 'journey' | 'hero' | 'branding' | 'integrations' | 'security' | 'backup' | 'seo' | 'settings' | 'whats-new';
const BILLING: Partial<Record<PageId, BillingTab>> = { clients: 'clients', quotations: 'quotations', invoices: 'invoices', receipts: 'receipts', renewals: 'renewals', 'billing-settings': 'settings' };

type NavItem = { id: PageId; label: string; icon: React.ReactNode };
/**
 * The menu puts what needs you first and set-once configuration last (like Linear or Stripe):
 * inbox (things people sent) → money → website content → one Settings page with tabs (src/admin/settingsHub.tsx).
 * Pages that moved into Settings keep their ids: opening one lands on its tab (OLD_PAGE_TAB).
 */
const NAV: { group: string; items: NavItem[] }[] = [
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
  ] },
  { group: 'Website', items: [
    { id: 'hero', label: 'Hero', icon: <Type size={16} /> },
    { id: 'projects', label: 'Projects', icon: <FolderGit2 size={16} /> },
    { id: 'services', label: 'Services', icon: <Layers size={16} /> },
    { id: 'teaching', label: 'Teaching', icon: <BookOpen size={16} /> },
    { id: 'blog', label: 'Blog', icon: <Newspaper size={16} /> },
    { id: 'media', label: 'Videos & Photos', icon: <PlayCircle size={16} /> },
    { id: 'faq', label: 'FAQ', icon: <CircleHelp size={16} /> },
    { id: 'journey', label: 'Current focus', icon: <Route size={16} /> },
    { id: 'platforms', label: 'Platforms', icon: <Sparkles size={16} /> },
    { id: 'automations', label: 'Automations', icon: <Bot size={16} /> },
  ] },
  { group: 'Settings', items: [
    { id: 'settings', label: 'Settings', icon: <Settings2 size={16} /> },
  ] },
];


type Prefs = { lang: 'en' | 'bn'; font: number; theme: 'light' | 'dark' };
const loadPrefs = (): Prefs => {
  try { const p = JSON.parse(localStorage.getItem('admin-prefs') || '{}'); return { lang: p.lang === 'bn' ? 'bn' : 'en', font: [0, 1, 2].includes(p.font) ? p.font : 1, theme: p.theme === 'dark' ? 'dark' : 'light' }; }
  catch { return { lang: 'en', font: 1, theme: 'light' }; }
};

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
    return NAV.some(g => g.items.some(i => i.id === p)) || p === 'whats-new' ? (p as PageId) : 'overview';
  });
  const [settingsTab, setSettingsTab] = useState<SettingsTab>(() => {
    try {
      const p = localStorage.getItem('admin-page') || '';
      const saved = localStorage.getItem('admin-settings-tab');
      return OLD_PAGE_TAB[p] || (isSettingsTab(saved) ? saved : 'profile');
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
  const [prefs, setPrefs] = useState<Prefs>(loadPrefs);
  const [seen, setSeen] = useState(() => { try { return localStorage.getItem(SEEN_KEY) || ''; } catch { return ''; } });
  // Through a ref, so messages from async handlers (save, tab focus) use the language chosen now.
  const langRef = useRef(prefs.lang); langRef.current = prefs.lang;
  const t = (k: string, vars?: Record<string, string | number>) => translate(langRef.current, k, vars);

  // Refs mirror state for the async save / focus handlers.
  const docRef = useRef<SiteDocT | null>(null); docRef.current = doc;
  const dirtyRef = useRef(false);
  const savingRef = useRef(false);
  const editSeq = useRef(0);
  const setDirty = (v: boolean) => { dirtyRef.current = v; setDirtyState(v); };

  useEffect(() => { try { localStorage.setItem('admin-prefs', JSON.stringify(prefs)); } catch { /* ignore */ } }, [prefs]);
  useEffect(() => {
    const root = document.documentElement;
    const prev = root.style.fontSize;
    root.style.fontSize = ['15px', '16px', '17px'][prefs.font] || '16px';
    root.lang = prefs.lang;
    return () => { root.style.fontSize = prev; };
  }, [prefs]);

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

  const group = useMemo(() => NAV.find(g => g.items.some(i => i.id === page)), [page]);
  const title = page === 'whats-new' ? "What's new" : group?.items.find(i => i.id === page)?.label || '';
  const drawerRef = useRef<HTMLDivElement>(null);
  useDialog(menu, () => setMenu(false), drawerRef);
  useEffect(() => { if (!newMenu) return; const k = (e: KeyboardEvent) => { if (e.key === 'Escape') setNewMenu(false); }; window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k); }, [newMenu]);
  const go = (id: PageId, settingsTabFor?: SettingsTab) => {
    // A page that moved into Settings opens its tab there.
    const tab = settingsTabFor || OLD_PAGE_TAB[id];
    const next: PageId = tab ? 'settings' : id;
    if ((next !== page || (tab && tab !== settingsTab)) && !confirmLeave()) return;
    if (tab) setSettingsTab(tab);
    setPage(next); setMenu(false); setNewMenu(false); window.scrollTo(0, 0);
  };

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
        <button key={x.label} onClick={x.on} className="flex w-full items-center gap-3 rounded-xl px-2.5 py-2 text-left text-[0.92rem] font-semibold text-a-ink hover:bg-a-hover">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-fuchsia-500/10 text-fuchsia-600">{x.icon}</span>{t(x.label)}
        </button>
      ))}
    </div>
  );

  const navBtn = (i: NavItem) => {
    const on = page === i.id;
    const b = badges[i.id];
    return (
      <button key={i.id} onClick={() => go(i.id)} aria-current={on ? 'page' : undefined}
        className={`flex w-full items-center gap-3 rounded-xl px-2 py-1.5 text-[0.92rem] font-medium transition ${on ? 'bg-white text-[#1b0b3a] shadow-[0_8px_24px_-12px_rgb(0_0_0/0.6)]' : 'text-white/75 hover:bg-white/[0.07] hover:text-white'}`}>
        <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${on ? 'bg-gradient-to-br from-purple-600 to-fuchsia-600 text-white' : 'bg-white/[0.06]'}`}>{i.icon}</span>
        <span className="truncate">{t(i.label)}</span>
        {b && b.n > 0 && <span className={`ml-auto flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-[0.7rem] font-extrabold tabular-nums text-white ${b.alert ? 'bg-rose-600' : 'bg-fuchsia-600'}`}>{b.n > 99 ? '99+' : b.n}</span>}
      </button>
    );
  };

  const sidebar = (
    <nav className="admin-sidebar flex h-full flex-col text-white">
      <div className="flex h-[4.5rem] shrink-0 items-center gap-3 px-4">
        <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-purple-500 to-fuchsia-600 font-display text-base font-bold text-white shadow-lg shadow-fuchsia-900/40">AA</span>
        <div className="min-w-0"><div className="truncate font-display text-[1.02rem] font-bold">Al Amin</div><div className="text-[0.66rem] font-bold uppercase tracking-[0.14em] text-white/45">{t('Owner dashboard')}</div>
          {/* The version links to What's new; a dot until the newest update has been opened */}
          <button onClick={() => { go('whats-new'); try { localStorage.setItem(SEEN_KEY, CURRENT_VERSION); } catch { /* ignore */ } setSeen(CURRENT_VERSION); }} className="mt-0.5 inline-flex items-center gap-1.5 text-[0.7rem] font-semibold text-white/60 hover:text-white" title={t("What's new")}>
            v{CURRENT_VERSION} · {t("What's new")}{seen !== CURRENT_VERSION && <span className="rounded-full bg-amber-400 px-1.5 text-[0.6rem] font-extrabold uppercase text-[#1b0b3a]">{t('new')}</span>}
          </button></div>
      </div>
      <div className="flex-1 space-y-4 overflow-y-auto px-3 pb-6 pt-2">
        {NAV.map(g => ({ ...g, items: g.items.filter(i => pageOn(i.id)) })).filter(g => g.items.length).map(g => (
          <div key={g.group || 'top'} className={g.group === 'Settings' ? 'border-t border-white/10 pt-4' : ''}>
            {g.group && <div className="mb-1 px-2.5 text-[0.66rem] font-bold uppercase tracking-[0.14em] text-white/40">{t(g.group)}</div>}
            <div className="space-y-0.5">{g.items.map(navBtn)}</div>
          </div>
        ))}
      </div>
      <div className="space-y-2 border-t border-white/10 p-3">
        <div className="grid grid-cols-2 rounded-full bg-white/[0.06] p-1 text-sm font-semibold">
          {(['en', 'bn'] as const).map(l => <button key={l} onClick={() => setPrefs(p => ({ ...p, lang: l }))} className={`rounded-full py-1.5 ${prefs.lang === l ? 'bg-white text-[#1b0b3a]' : 'text-white/70'}`} lang={l}>{l === 'en' ? 'English' : 'বাংলা'}</button>)}
        </div>
        <div className="flex items-center gap-2.5 rounded-2xl border border-white/10 bg-white/[0.06] p-2">
          <span className="flex h-9 w-9 items-center justify-center rounded-full bg-gradient-to-br from-fuchsia-500 to-amber-400 text-sm font-bold">A</span>
          <div className="min-w-0 flex-1"><div className="truncate text-sm font-semibold">Al Amin</div><div className="text-xs text-white/50">{t('Owner')}</div></div>
          <button onClick={leave(exit)} title={t('View website')} aria-label={t('View website')} className="rounded-lg p-2 text-white/60 hover:bg-white/10 hover:text-white"><ExternalLink size={16} /></button>
          <button onClick={leave(onLogout)} title={t('Sign out')} aria-label={t('Sign out')} className="rounded-lg p-2 text-white/60 hover:bg-rose-500/20 hover:text-rose-200"><LogOut size={16} /></button>
        </div>
      </div>
    </nav>
  );

  const body = () => {
    if (loadErr) return <p className="text-sm text-red-300">{loadErr}</p>;
    if (!doc) return <div className="flex justify-center py-24"><Loader2 className="animate-spin text-fuchsia-400" /></div>;
    const p = { doc, update, flash };
    const bt = BILLING[page];
    if (bt) return <BillingPage key={bt} tab={bt} onTab={bt2 => (bt2 === 'settings' ? go('settings', 'payments') : go((Object.keys(BILLING) as PageId[]).find(k => BILLING[k] === bt2) || 'quotations'))} flash={flash} site={{ email: doc.settings.email, phone: doc.settings.phone, address: doc.settings.address, website: doc.settings.website }} />;
    switch (page) {
      case 'overview': return <OverviewPage {...p} go={go as (id: string) => void} />;
      case 'appointments': return <AppointmentsPage flash={flash} />;
      case 'availability': return <AvailabilityPage {...p} />;
      case 'types': return <TypesPage {...p} />;
      case 'projects': return <ProjectsPage {...p} />;
      case 'reviews': return <ReviewsPage {...p} />;
      case 'media': return <MediaPage {...p} />;
      case 'blog': return <BlogAdminPage flash={flash} />;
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
      case 'settings': return <SettingsPage {...p} tab={settingsTab} onTab={tb => { if (tb !== settingsTab && confirmLeave()) { setSettingsTab(tb); window.scrollTo(0, 0); } }} onLogout={onLogout} />;
    }
    return null;
  };

  const noSave = !!BILLING[page] || page === 'whats-new' || page === 'students' || page === 'blog' || page === 'appointments' || page === 'integrations' || page === 'security' || page === 'overview'
    || (page === 'settings' && !SETTINGS_TABS.find(x => x.id === settingsTab)?.site);
  const iconBtn = 'flex h-10 w-10 items-center justify-center rounded-full border border-a-line bg-a-surface text-a-muted transition hover:text-fuchsia-600';

  // Dates read the page language while rendering, so set it before the children render (not in an effect)
  if (typeof document !== 'undefined') document.documentElement.lang = prefs.lang;
  return (
    <AdminLangProvider value={prefs.lang}>
    <div lang={prefs.lang} className={`admin-ui min-h-screen bg-a-page text-a-ink ${prefs.theme === 'light' ? 'a-light' : ''} ${prefs.lang === 'bn' ? 'admin-bn' : ''}`}>
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-[17rem] lg:block">{sidebar}</aside>
      {menu && (
        <div ref={drawerRef} role="dialog" aria-modal="true" aria-label={t('Menu')} className="fixed inset-0 z-50 lg:hidden">
          <div className="absolute inset-0 bg-[#0b0220]/60 backdrop-blur-sm" onClick={() => setMenu(false)} />
          <aside className="absolute inset-y-0 left-0 w-[min(18.5rem,88vw)] shadow-2xl">{sidebar}</aside>
        </div>
      )}
      <div className="lg:pl-[17rem]">
        <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-a-line bg-a-topbar px-3 backdrop-blur-xl sm:px-6">
          <button className="rounded-lg p-2 text-a-ink-2 hover:bg-a-hover lg:hidden" aria-label={t('Menu')} onClick={() => setMenu(true)}><Menu size={20} /></button>
          <div className="min-w-0">
            {group?.group && <div className="text-[0.7rem] font-bold uppercase tracking-[0.12em] text-a-faint">{t(group.group)}</div>}
            <h1 className="truncate font-display text-[1.02rem] font-bold text-a-ink">{t(title)}</h1>
          </div>
          <div className="ml-auto flex items-center gap-2">
            {/* Save status: icon only on phones (the text from md up), always announced to screen readers */}
            {!noSave && (saving
              ? <span role="status" title={t('Saving…')} className="inline-flex items-center gap-1.5 text-xs text-a-muted"><Loader2 size={15} className="animate-spin" /><span className="sr-only md:not-sr-only">{t('Saving…')}</span></span>
              : dirty
                ? <span role="status" title={t('Unsaved changes')} className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-600"><AlertTriangle size={15} /><span className="sr-only md:not-sr-only">{t('Unsaved changes')}</span></span>
                : <span role="status" title={t('All changes saved')} className="inline-flex items-center gap-1.5 text-xs text-emerald-600"><CheckCircle2 size={15} /><span className="sr-only md:not-sr-only">{t('All changes saved')}</span></span>)}
            {!noSave && <button onClick={save} disabled={!dirty || saving || conflict} className={`${btnPrimary} !h-9 !px-3.5 disabled:opacity-40`}>{saving ? <Loader2 size={13} className="animate-spin" /> : <Save size={13} />}<span className="hidden sm:inline">{t('Save now')}</span></button>}
            <div className="relative hidden sm:block">
              <button onClick={() => setNewMenu(v => !v)} className={`${btnPrimary} !h-9`} aria-expanded={newMenu}><Plus size={15} />{t('New')}</button>
              {newMenu && <>
                <div className="fixed inset-0 z-40" onClick={() => setNewMenu(false)} />
                <div className="absolute right-0 top-11 z-50 w-64 rounded-2xl border border-a-line bg-a-surface-2 p-1.5 shadow-xl">{newList}</div>
              </>}
            </div>
            <button type="button" onClick={() => setPrefs(p => ({ ...p, font: (p.font + 1) % 3 }))} title={t('Text size')} aria-label={t('Text size')} className={iconBtn}><Type size={15} /></button>
            <button type="button" onClick={() => setPrefs(p => ({ ...p, theme: p.theme === 'light' ? 'dark' : 'light' }))} title={t('Light / dark')} aria-label={t('Light / dark')} className={iconBtn}>{prefs.theme === 'light' ? <Moon size={15} /> : <Sun size={15} />}</button>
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
        <main className={`admin-main mx-auto px-4 pb-28 pt-6 sm:px-6 lg:px-8 lg:pb-12 ${page === 'overview' ? 'max-w-7xl' : 'max-w-6xl'}`}>{body()}</main>
      </div>

      {/* Phones: an app-like bar with the everyday pages and a big "+" in the middle */}
      <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-a-line bg-a-topbar backdrop-blur-xl lg:hidden" style={{ paddingBottom: 'env(safe-area-inset-bottom)' }} aria-label={t('Quick')}>
        <div className="mx-auto grid h-16 max-w-md grid-cols-5 items-center">
          {([['overview', 'Home', <LayoutDashboard size={20} />], ['quotations', 'Quotations', <FileText size={20} />]] as [PageId, string, React.ReactNode][]).filter(([id]) => pageOn(id)).map(([id, l, icon]) => (
            <button key={id} onClick={() => go(id)} aria-current={page === id ? 'page' : undefined} className={`flex flex-col items-center gap-0.5 text-[0.7rem] font-semibold ${page === id ? 'text-fuchsia-600' : 'text-a-muted'}`}>{icon}<span className="max-w-full truncate px-1">{t(l)}</span></button>
          ))}
          <div className="flex justify-center"><button onClick={() => setNewMenu(true)} aria-label={t('New')} className="-mt-7 flex h-14 w-14 items-center justify-center rounded-full bg-gradient-to-br from-purple-600 to-fuchsia-600 text-white shadow-lg shadow-fuchsia-600/40 ring-4 ring-[var(--a-page)]"><Plus size={26} /></button></div>
          {([['invoices', 'Invoices', <Receipt size={20} />]] as [PageId, string, React.ReactNode][]).filter(([id]) => pageOn(id)).map(([id, l, icon]) => (
            <button key={id} onClick={() => go(id)} aria-current={page === id ? 'page' : undefined} className={`relative flex flex-col items-center gap-0.5 text-[0.7rem] font-semibold ${page === id ? 'text-fuchsia-600' : 'text-a-muted'}`}>{icon}<span>{t(l)}</span>{(badges.invoices?.n || 0) > 0 && <span className="absolute right-3 top-0 h-2 w-2 rounded-full bg-rose-500" />}</button>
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
