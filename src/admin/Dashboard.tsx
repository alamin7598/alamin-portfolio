import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BarChart3, PlayCircle, Bot, CalendarCheck, CalendarClock, CircleHelp, Download, FolderGit2, Layers, ListChecks, LogOut, Menu, MessageSquareQuote,
  GraduationCap, Plug, Route, Save, ChevronDown, RefreshCw, Settings2, ShieldCheck, Newspaper, Users, Sparkles, Type, Languages, Sun, Moon, Upload, X, CheckCircle2, AlertTriangle, Loader2, ExternalLink,
  Palette, Gift, Receipt,
} from 'lucide-react';
import { adminApi } from './api';
import { BlogAdminPage } from './blogAdmin';
import { StudentsPage } from './studentsAdmin';
import { LeadsPage } from './leadsAdmin';
import { BillingPage } from './billing/BillingPage';
import { btnGhost, btnPrimary } from './ui';
import { defaultSiteData } from '../data/siteData';
import { defaultContent, mergeContent } from '../data/content';
import { defaultAppointmentSettings } from '../../shared/appointments';
import type { SiteDocT } from './pages';
import { BrandingPage } from './brandingAdmin';
import { ProjectsPage } from './projectsAdmin';
import { ALL_SEED_IDS } from '../../shared/projectSeeds';
import {
  OverviewPage, AppointmentsPage, AvailabilityPage, TypesPage, ReviewsPage, ServicesPage, FaqPage,
  PlatformsPage, AutomationsPage, MediaPage, JourneyPage, TeachingPage, HeroContactPage, IntegrationsPage, SecurityPage, BackupPage,
} from './pages';

type PageId = 'billing' | 'leads' | 'students' | 'blog' | 'overview' | 'appointments' | 'availability' | 'types' | 'projects' | 'reviews' | 'media' | 'services' | 'teaching' | 'faq' | 'platforms' | 'automations' | 'journey' | 'hero' | 'branding' | 'integrations' | 'security' | 'backup';

const NAV: { group: string; items: { id: PageId; label: string; icon: React.ReactNode }[] }[] = [
  { group: '', items: [{ id: 'overview', label: 'Overview', icon: <BarChart3 size={16} /> }] },
  { group: 'Money', items: [
    { id: 'billing', label: 'Billing', icon: <Receipt size={16} /> },
  ] },
  { group: 'Bookings & students', items: [
    { id: 'appointments', label: 'Bookings', icon: <CalendarCheck size={16} /> },
    { id: 'students', label: 'Students', icon: <Users size={16} /> },
    { id: 'leads', label: 'Free guide & leads', icon: <Gift size={16} /> },
    { id: 'types', label: 'Session types', icon: <ListChecks size={16} /> },
    { id: 'availability', label: 'Availability', icon: <CalendarClock size={16} /> },
    { id: 'integrations', label: 'Meet / Zoom / Email', icon: <Plug size={16} /> },
  ] },
  { group: 'Homepage sections', items: [
    { id: 'branding', label: 'Branding & logo', icon: <Palette size={16} /> },
    { id: 'hero', label: 'Hero & contact', icon: <Type size={16} /> },
    { id: 'journey', label: 'Current focus', icon: <Route size={16} /> },
    { id: 'services', label: 'Services', icon: <Layers size={16} /> },
    { id: 'teaching', label: 'Teaching', icon: <GraduationCap size={16} /> },
    { id: 'platforms', label: 'Platforms', icon: <Sparkles size={16} /> },
    { id: 'automations', label: 'Automations', icon: <Bot size={16} /> },
    { id: 'faq', label: 'FAQ', icon: <CircleHelp size={16} /> },
  ] },
  { group: 'Portfolio', items: [
    { id: 'projects', label: 'Projects', icon: <FolderGit2 size={16} /> },
    { id: 'reviews', label: 'Reviews', icon: <MessageSquareQuote size={16} /> },
  ] },
  { group: 'Publishing', items: [
    { id: 'blog', label: 'Blog', icon: <Newspaper size={16} /> },
    { id: 'media', label: 'Videos & Photos', icon: <PlayCircle size={16} /> },
  ] },
  { group: 'Settings', items: [
    { id: 'security', label: 'Security', icon: <ShieldCheck size={16} /> },
    { id: 'backup', label: 'Backup', icon: <Settings2 size={16} /> },
  ] },
];

/** Bangla labels for the dashboard chrome (sidebar, header, buttons). Page bodies stay in English. */
const BN: Record<string, string> = {
  Dashboard: 'ড্যাশবোর্ড', Overview: 'ওভারভিউ', Appointments: 'অ্যাপয়েন্টমেন্ট', Bookings: 'বুকিং', Students: 'ছাত্র তালিকা', 'Free guide & leads': 'ফ্রি গাইড ও লিড', Billing: 'ইনভয়েস ও বিলিং', Money: 'টাকা-পয়সা', Availability: 'সময়সূচি', 'Session types': 'সেশনের ধরন',
  'Meet / Zoom / Email': 'মিট / জুম / ইমেইল', 'Website content': 'ওয়েবসাইট কনটেন্ট', 'Hero & contact': 'হিরো ও যোগাযোগ', 'Branding & logo': 'ব্র্যান্ডিং ও লোগো', Projects: 'প্রজেক্ট', Reviews: 'রিভিউ',
  'Videos & Photos': 'ভিডিও ও ছবি', Blog: 'ব্লগ', Services: 'সার্ভিস', Teaching: 'শিক্ষাদান', 'Current focus': 'বর্তমান ফোকাস', Platforms: 'প্ল্যাটফর্ম', Automations: 'অটোমেশন',
  FAQ: 'প্রশ্নোত্তর', Account: 'অ্যাকাউন্ট', 'Bookings & students': 'বুকিং ও ছাত্র', 'Homepage sections': 'হোমপেজের সেকশন', Portfolio: 'পোর্টফোলিও',
  Publishing: 'প্রকাশনা', Settings: 'সেটিংস', 'Saving…': 'সংরক্ষণ হচ্ছে…', 'Save now': 'এখনই সংরক্ষণ', 'All changes saved': 'সব পরিবর্তন সংরক্ষিত', Security: 'নিরাপত্তা', Backup: 'ব্যাকআপ', 'Owner dashboard': 'মালিকের ড্যাশবোর্ড', 'View website': 'ওয়েবসাইট দেখুন',
  'Sign out': 'সাইন আউট', 'Unsaved changes': 'সংরক্ষণ হয়নি', Home: 'হোম', Menu: 'মেনু',
};
type Prefs = { lang: 'en' | 'bn'; font: number; light: boolean };
const loadPrefs = (): Prefs => { try { return { lang: 'en', font: 1, light: false, ...JSON.parse(localStorage.getItem('admin-prefs') || '{}') }; } catch { return { lang: 'en', font: 1, light: false }; } };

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
const loadCollapsed = (): string[] => { try { return JSON.parse(localStorage.getItem('admin-nav-collapsed') || '[]'); } catch { return []; } };

export const Dashboard = ({ exit, onLogout }: { exit: () => void; onLogout: () => void }) => {
  const [page, setPage] = useState<PageId>(() => (localStorage.getItem('admin-page') as PageId) || 'overview');
  const [doc, setDoc] = useState<SiteDocT | null>(null);
  const [dirty, setDirtyState] = useState(false);
  const [saving, setSaving] = useState(false);
  const [paused, setPaused] = useState(false);
  const [conflict, setConflict] = useState(false);
  const [toast, setToast] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [menu, setMenu] = useState(false);
  const [loadErr, setLoadErr] = useState('');
  const [prefs, setPrefs] = useState<Prefs>(loadPrefs);
  const [collapsed, setCollapsed] = useState<string[]>(loadCollapsed);
  const tr = (k: string) => (prefs.lang === 'bn' ? BN[k] || k : k);

  // Refs mirror state for the async save / focus handlers.
  const docRef = useRef<SiteDocT | null>(null); docRef.current = doc;
  const dirtyRef = useRef(false);
  const savingRef = useRef(false);
  const editSeq = useRef(0);
  const setDirty = (v: boolean) => { dirtyRef.current = v; setDirtyState(v); };

  useEffect(() => { try { localStorage.setItem('admin-prefs', JSON.stringify(prefs)); } catch { /* ignore */ } }, [prefs]);
  useEffect(() => { try { localStorage.setItem('admin-nav-collapsed', JSON.stringify(collapsed)); } catch { /* ignore */ } }, [collapsed]);
  useEffect(() => {
    const root = document.documentElement;
    const prev = root.style.fontSize;
    root.style.fontSize = ['14px', '15px', '16.5px'][prefs.font] || '15px';
    root.classList.toggle('admin-light', prefs.light);
    root.lang = prefs.lang;
    return () => { root.style.fontSize = prev; root.classList.remove('admin-light'); };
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

  useEffect(() => {
    fetchLatest(readRev())
      .then(d => { setDoc(d); rememberRev(d.rev); })
      .catch(e => { if (e.status === 401) onLogout(); else setLoadErr(e.message); });
  }, [onLogout, fetchLatest]);

  useEffect(() => { try { localStorage.setItem('admin-page', page); } catch { /* ignore */ } }, [page]);

  const update = useCallback((patch: Partial<SiteDocT>) => {
    setDoc(d => (d ? { ...d, ...patch } : d));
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
      if (e.status === 401) { onLogout(); return; }
      setPaused(true);
      if (e.code === 'stale') setConflict(true);
      else flash('err', e.message || 'Could not save.');
    } finally { savingRef.current = false; setSaving(false); }
  }, [flash, onLogout]);

  // Changes save on their own a moment after you stop editing.
  useEffect(() => {
    if (!dirty || saving || paused || conflict) return;
    const t = setTimeout(save, 1200);
    return () => clearTimeout(t);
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
        flash('ok', 'Loaded the latest version saved from another tab or device.');
      } catch { /* offline: try again next time */ }
    };
    window.addEventListener('focus', check); document.addEventListener('visibilitychange', check);
    return () => { window.removeEventListener('focus', check); document.removeEventListener('visibilitychange', check); };
  }, [flash]);

  const reloadLatest = async () => {
    if (dirtyRef.current && !confirm('Discard the changes made in this tab and load the latest saved version?')) return;
    try { const d = await fetchLatest(); setDoc(d); rememberRev(d.rev); setDirty(false); setConflict(false); setPaused(false); flash('ok', 'Loaded the latest version.'); }
    catch (e: any) { flash('err', e.message); }
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') { e.preventDefault(); save(); } };
    const onUnload = (e: BeforeUnloadEvent) => { if (dirtyRef.current) { e.preventDefault(); e.returnValue = ''; } };
    window.addEventListener('keydown', onKey); window.addEventListener('beforeunload', onUnload);
    return () => { window.removeEventListener('keydown', onKey); window.removeEventListener('beforeunload', onUnload); };
  }, [save]);

  /** Leaving the dashboard (view site / sign out): save first so nothing is lost. */
  const leave = (fn: () => void) => async () => {
    if (dirtyRef.current) await save();
    if (dirtyRef.current && !confirm('Some changes could not be saved yet. Leave anyway?')) return;
    fn();
  };

  const title = useMemo(() => NAV.flatMap(g => g.items).find(i => i.id === page)?.label || '', [page]);

  const go = (id: PageId) => { setPage(id); setMenu(false); window.scrollTo(0, 0); };
  const toggleGroup = (g: string) => setCollapsed(c => (c.includes(g) ? c.filter(x => x !== g) : [...c, g]));

  const navBtn = (i: { id: PageId; label: string; icon: React.ReactNode }) => (
    <button key={i.id} onClick={() => go(i.id)} aria-current={page === i.id ? 'page' : undefined}
      className={`flex w-full items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-sm transition-colors ${page === i.id ? 'bg-fuchsia-500/15 font-semibold text-fuchsia-200' : 'text-slate-400 hover:bg-white/5 hover:text-white'}`}>
      <span className="shrink-0 opacity-90">{i.icon}</span><span className="truncate">{tr(i.label)}</span>
    </button>
  );

  const sidebar = (
    <nav className="flex h-full flex-col">
      <div className="flex items-center gap-3 px-4 py-4">
        <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-purple-600 to-fuchsia-600 font-display text-sm font-bold text-white">A</span>
        <div className="min-w-0"><div className="truncate font-display text-sm font-bold text-white">Al Amin</div><div className="text-[0.7rem] uppercase tracking-widest text-slate-500">{tr('Owner dashboard')}</div></div>
      </div>
      <div className="flex-1 space-y-1 overflow-y-auto px-2.5 pb-4">
        {NAV.map(g => {
          if (!g.group) return <div key="top" className="pb-2">{g.items.map(navBtn)}</div>;
          const hasCurrent = g.items.some(i => i.id === page);
          const open = hasCurrent || !collapsed.includes(g.group);
          return (
            <div key={g.group} className="border-t border-white/5 pt-2">
              <button type="button" onClick={() => toggleGroup(g.group)} aria-expanded={open}
                className="flex w-full items-center gap-2 rounded-md px-2.5 py-1 text-[0.7rem] font-bold uppercase tracking-widest text-slate-500 hover:text-slate-300">
                <span className="truncate">{tr(g.group)}</span>
                <ChevronDown size={13} className={`ml-auto shrink-0 transition-transform ${open ? '' : '-rotate-90'}`} />
              </button>
              {open && <div className="mt-0.5 space-y-0.5 pb-1">{g.items.map(navBtn)}</div>}
            </div>
          );
        })}
      </div>
      <div className="space-y-0.5 border-t border-white/10 p-2.5">
        <button onClick={leave(exit)} className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-sm text-slate-400 hover:bg-white/5 hover:text-white"><ExternalLink size={16} />{tr('View website')}</button>
        <button onClick={leave(onLogout)} className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-sm text-slate-400 hover:bg-red-500/10 hover:text-red-300"><LogOut size={16} />{tr('Sign out')}</button>
      </div>
    </nav>
  );

  const body = () => {
    if (loadErr) return <p className="text-sm text-red-300">{loadErr}</p>;
    if (!doc) return <div className="flex justify-center py-24"><Loader2 className="animate-spin text-fuchsia-400" /></div>;
    const p = { doc, update, flash };
    switch (page) {
      case 'overview': return <OverviewPage {...p} go={go as (id: string) => void} />;
      case 'appointments': return <AppointmentsPage flash={flash} />;
      case 'availability': return <AvailabilityPage {...p} />;
      case 'types': return <TypesPage {...p} />;
      case 'projects': return <ProjectsPage {...p} />;
      case 'reviews': return <ReviewsPage {...p} />;
      case 'media': return <MediaPage {...p} />;
      case 'blog': return <BlogAdminPage flash={flash} />;
      case 'billing': return <BillingPage flash={flash} site={{ email: doc.settings.email, phone: doc.settings.phone, address: doc.settings.address, website: doc.settings.website }} />;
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
      case 'integrations': return <IntegrationsPage flash={flash} />;
      case 'security': return <SecurityPage flash={flash} onLogout={onLogout} />;
      case 'backup': return <BackupPage {...p} />;
    }
  };

  const noSave = page === 'billing' || page === 'students' || page === 'blog' || page === 'appointments' || page === 'integrations' || page === 'security';

  return (
    <div className="admin-ui min-h-screen bg-[#07011a] text-slate-200">
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-60 border-r border-white/10 bg-[#0a0226] lg:block">{sidebar}</aside>
      {menu && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="absolute inset-0 bg-black/60" onClick={() => setMenu(false)} />
          <aside className="absolute inset-y-0 left-0 w-72 max-w-[85vw] border-r border-white/10 bg-[#0a0226]">{sidebar}</aside>
        </div>
      )}
      <div className="lg:pl-60">
        <header className="sticky top-0 z-30 flex items-center gap-3 border-b border-white/10 bg-[#07011a]/90 px-4 py-2.5 backdrop-blur sm:px-6">
          <button className="rounded-lg p-2 text-slate-300 hover:bg-white/10 lg:hidden" aria-label="Menu" onClick={() => setMenu(true)}>{menu ? <X size={20} /> : <Menu size={20} />}</button>
          <h1 className="truncate font-display text-sm font-bold text-white">{tr(title)}</h1>
          <div className="ml-auto flex items-center gap-2">
            {!noSave && (saving
              ? <span className="hidden items-center gap-1.5 text-xs text-slate-400 sm:inline-flex"><Loader2 size={13} className="animate-spin" />{tr('Saving…')}</span>
              : dirty
                ? <span className="hidden items-center gap-1.5 text-xs font-semibold text-amber-300 sm:inline-flex"><AlertTriangle size={13} />{tr('Unsaved changes')}</span>
                : <span className="hidden items-center gap-1.5 text-xs text-emerald-300/80 sm:inline-flex"><CheckCircle2 size={13} />{tr('All changes saved')}</span>)}
            {!noSave && <button onClick={save} disabled={!dirty || saving || conflict} className={`${btnPrimary} !px-3 !py-1.5 disabled:opacity-40`}>{saving ? <Loader2 size={13} className="animate-spin" /> : <Save size={13} />}{tr('Save now')}</button>}
            <span className="mx-1 hidden h-6 w-px bg-white/10 sm:block" />
            {([
              { k: 'lang', title: 'Toggle Language', icon: <Languages size={15} />, on: () => setPrefs(p => ({ ...p, lang: p.lang === 'en' ? 'bn' : 'en' })) },
              { k: 'font', title: 'Toggle Font Size', icon: <Type size={15} />, on: () => setPrefs(p => ({ ...p, font: (p.font + 1) % 3 })) },
              { k: 'theme', title: 'Toggle Light / Dark', icon: prefs.light ? <Moon size={15} /> : <Sun size={15} />, on: () => setPrefs(p => ({ ...p, light: !p.light })) },
            ]).map(b => (
              <button key={b.k} type="button" onClick={b.on} title={b.title} aria-label={b.title}
                className="flex h-8 w-8 items-center justify-center rounded-full border border-white/10 bg-slate-800/70 text-slate-300 transition-colors hover:text-fuchsia-400">{b.icon}</button>
            ))}
          </div>
        </header>
        {conflict && (
          <div role="alert" className="flex flex-wrap items-center gap-3 border-b border-amber-500/30 bg-amber-500/10 px-4 py-2.5 text-sm text-amber-200 sm:px-6">
            <AlertTriangle size={16} className="shrink-0" />
            <span className="min-w-0 flex-1">The site was changed in another tab or device. To avoid overwriting that work, saving here is paused.</span>
            <button className={btnGhost} onClick={reloadLatest}><RefreshCw size={13} />Load latest</button>
          </div>
        )}
        {paused && !conflict && dirty && (
          <div role="alert" className="flex flex-wrap items-center gap-3 border-b border-red-500/30 bg-red-500/10 px-4 py-2.5 text-sm text-red-200 sm:px-6">
            <AlertTriangle size={16} className="shrink-0" />
            <span className="min-w-0 flex-1">The last save did not go through. Your changes are still here.</span>
            <button className={btnGhost} onClick={() => { setPaused(false); }}>Try again</button>
          </div>
        )}
        <main className="mx-auto max-w-6xl px-4 pb-28 pt-6 sm:px-6 lg:py-8">{body()}</main>
      </div>
      {/* Phones: the everyday pages one tap away, like an app */}
      <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-white/10 bg-[#0a0226]/95 backdrop-blur lg:hidden" style={{ paddingBottom: 'env(safe-area-inset-bottom)' }} aria-label="Quick">
        <div className="mx-auto grid max-w-md grid-cols-5">
          {([['overview', 'Home', <BarChart3 size={19} />], ['billing', 'Billing', <Receipt size={19} />], ['students', 'Students', <Users size={19} />], ['blog', 'Blog', <Newspaper size={19} />]] as [PageId, string, React.ReactNode][]).map(([id, l, icon]) => (
            <button key={id} onClick={() => go(id)} aria-current={page === id ? 'page' : undefined} className={`flex flex-col items-center gap-0.5 py-2 text-[0.68rem] font-semibold ${page === id ? 'text-fuchsia-300' : 'text-slate-400'}`}>{icon}<span className="max-w-full truncate px-1">{tr(l === 'Billing' ? 'Billing' : l)}</span></button>
          ))}
          <button onClick={() => setMenu(true)} className="flex flex-col items-center gap-0.5 py-2 text-[0.68rem] font-semibold text-slate-400"><Menu size={19} /><span>{tr('Menu')}</span></button>
        </div>
      </nav>
      {toast && (
        <div role="status" className={`fixed bottom-24 left-1/2 z-[400] lg:bottom-5 -translate-x-1/2 rounded-xl px-5 py-3 text-sm font-semibold shadow-2xl ${toast.kind === 'ok' ? 'bg-emerald-600 text-white' : 'bg-red-600 text-white'}`}>{toast.text}</div>
      )}
    </div>
  );
};
