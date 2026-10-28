import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BarChart3, PlayCircle, Bot, CalendarCheck, CalendarClock, CircleHelp, Download, FolderGit2, Layers, ListChecks, LogOut, Menu, MessageSquareQuote,
  GraduationCap, Plug, Route, Save, Settings2, ShieldCheck, Sparkles, Type, Upload, X, CheckCircle2, AlertTriangle, Loader2, ExternalLink
} from 'lucide-react';
import { adminApi } from './api';
import { btnGhost, btnPrimary } from './ui';
import { defaultSiteData } from '../data/siteData';
import { defaultContent, mergeContent } from '../data/content';
import { defaultAppointmentSettings } from '../../shared/appointments';
import type { SiteDocT } from './pages';
import {
  OverviewPage, AppointmentsPage, AvailabilityPage, TypesPage, ProjectsPage, ReviewsPage, ServicesPage, FaqPage,
  PlatformsPage, AutomationsPage, MediaPage, JourneyPage, TeachingPage, HeroContactPage, IntegrationsPage, SecurityPage, BackupPage,
} from './pages';

type PageId = 'overview' | 'appointments' | 'availability' | 'types' | 'projects' | 'reviews' | 'media' | 'services' | 'teaching' | 'faq' | 'platforms' | 'automations' | 'journey' | 'hero' | 'integrations' | 'security' | 'backup';

const NAV: { group: string; items: { id: PageId; label: string; icon: React.ReactNode }[] }[] = [
  { group: 'Dashboard', items: [{ id: 'overview', label: 'Overview', icon: <BarChart3 size={16} /> }] },
  { group: 'Appointments', items: [
    { id: 'appointments', label: 'Bookings', icon: <CalendarCheck size={16} /> },
    { id: 'availability', label: 'Availability', icon: <CalendarClock size={16} /> },
    { id: 'types', label: 'Session types', icon: <ListChecks size={16} /> },
    { id: 'integrations', label: 'Meet / Zoom / Email', icon: <Plug size={16} /> },
  ] },
  { group: 'Website content', items: [
    { id: 'hero', label: 'Hero & contact', icon: <Type size={16} /> },
    { id: 'projects', label: 'Projects', icon: <FolderGit2 size={16} /> },
    { id: 'reviews', label: 'Reviews', icon: <MessageSquareQuote size={16} /> },
    { id: 'media', label: 'Videos', icon: <PlayCircle size={16} /> },
    { id: 'services', label: 'Services', icon: <Layers size={16} /> },
    { id: 'teaching', label: 'Teaching', icon: <GraduationCap size={16} /> },
    { id: 'journey', label: 'Current focus', icon: <Route size={16} /> },
    { id: 'platforms', label: 'Platforms', icon: <Sparkles size={16} /> },
    { id: 'automations', label: 'Automations', icon: <Bot size={16} /> },
    { id: 'faq', label: 'FAQ', icon: <CircleHelp size={16} /> },
  ] },
  { group: 'Account', items: [
    { id: 'security', label: 'Security', icon: <ShieldCheck size={16} /> },
    { id: 'backup', label: 'Backup', icon: <Settings2 size={16} /> },
  ] },
];

const initialDoc = (saved: any): SiteDocT => {
  const a = saved?.appointments || defaultAppointmentSettings;
  return {
    version: 1,
    settings: { ...defaultSiteData.settings, ...(saved?.settings || {}) },
    projects: Array.isArray(saved?.projects) ? saved.projects : defaultSiteData.projects,
    testimonials: Array.isArray(saved?.testimonials) ? saved.testimonials : defaultSiteData.testimonials,
    content: mergeContent(saved?.content),
    appointments: { ...defaultAppointmentSettings, ...a },
  };
};

export const Dashboard = ({ exit, onLogout }: { exit: () => void; onLogout: () => void }) => {
  const [page, setPage] = useState<PageId>(() => (localStorage.getItem('admin-page') as PageId) || 'overview');
  const [doc, setDoc] = useState<SiteDocT | null>(null);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [menu, setMenu] = useState(false);
  const [loadErr, setLoadErr] = useState('');

  const flash = useCallback((kind: 'ok' | 'err', text: string) => { setToast({ kind, text }); setTimeout(() => setToast(null), 3500); }, []);

  useEffect(() => {
    adminApi<{ site: any }>('site')
      .then(r => setDoc(initialDoc(r.site)))
      .catch(e => { if (e.status === 401) onLogout(); else setLoadErr(e.message); });
  }, [onLogout]);

  useEffect(() => { try { localStorage.setItem('admin-page', page); } catch { /* ignore */ } }, [page]);

  const update = useCallback((patch: Partial<SiteDocT>) => { setDoc(d => (d ? { ...d, ...patch } : d)); setDirty(true); }, []);

  const save = useCallback(async () => {
    if (!doc || saving) return;
    setSaving(true);
    try {
      const r = await adminApi<{ site: any }>('site_save', { site: doc });
      setDoc(initialDoc(r.site)); setDirty(false); flash('ok', 'Saved — the live website is updated.');
    } catch (e: any) {
      if (e.status === 401) { onLogout(); return; }
      flash('err', e.message || 'Could not save.');
    } finally { setSaving(false); }
  }, [doc, saving, flash, onLogout]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') { e.preventDefault(); save(); } };
    const onUnload = (e: BeforeUnloadEvent) => { if (dirty) { e.preventDefault(); e.returnValue = ''; } };
    window.addEventListener('keydown', onKey); window.addEventListener('beforeunload', onUnload);
    return () => { window.removeEventListener('keydown', onKey); window.removeEventListener('beforeunload', onUnload); };
  }, [save, dirty]);

  const title = useMemo(() => NAV.flatMap(g => g.items).find(i => i.id === page)?.label || '', [page]);

  const go = (id: PageId) => { setPage(id); setMenu(false); window.scrollTo(0, 0); };

  const sidebar = (
    <nav className="flex h-full flex-col">
      <div className="flex items-center gap-3 px-5 py-5">
        <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-purple-600 to-fuchsia-600 font-display font-bold text-white">A</span>
        <div><div className="font-display text-sm font-bold text-white">Al Amin</div><div className="text-[10px] uppercase tracking-widest text-slate-500">Owner dashboard</div></div>
      </div>
      <div className="flex-1 space-y-5 overflow-y-auto px-3 pb-4">
        {NAV.map(g => (
          <div key={g.group}>
            <div className="px-2 pb-1.5 text-[10px] font-bold uppercase tracking-widest text-slate-500">{g.group}</div>
            {g.items.map(i => (
              <button key={i.id} onClick={() => go(i.id)} aria-current={page === i.id ? 'page' : undefined}
                className={`flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${page === i.id ? 'bg-fuchsia-500/15 text-fuchsia-200' : 'text-slate-400 hover:bg-white/5 hover:text-white'}`}>
                {i.icon}{i.label}
              </button>
            ))}
          </div>
        ))}
      </div>
      <div className="space-y-1 border-t border-white/10 p-3">
        <button onClick={exit} className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm text-slate-400 hover:bg-white/5 hover:text-white"><ExternalLink size={16} />View website</button>
        <button onClick={onLogout} className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm text-slate-400 hover:bg-red-500/10 hover:text-red-300"><LogOut size={16} />Sign out</button>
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
      case 'services': return <ServicesPage {...p} />;
      case 'teaching': return <TeachingPage {...p} />;
      case 'faq': return <FaqPage {...p} />;
      case 'platforms': return <PlatformsPage {...p} />;
      case 'automations': return <AutomationsPage {...p} />;
      case 'journey': return <JourneyPage {...p} />;
      case 'hero': return <HeroContactPage {...p} />;
      case 'integrations': return <IntegrationsPage flash={flash} />;
      case 'security': return <SecurityPage flash={flash} onLogout={onLogout} />;
      case 'backup': return <BackupPage {...p} />;
    }
  };

  const noSave = page === 'appointments' || page === 'integrations' || page === 'security';

  return (
    <div className="min-h-screen bg-[#07011a] text-slate-200">
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-64 border-r border-white/10 bg-[#0a0226] lg:block">{sidebar}</aside>
      {menu && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="absolute inset-0 bg-black/60" onClick={() => setMenu(false)} />
          <aside className="absolute inset-y-0 left-0 w-72 max-w-[85vw] border-r border-white/10 bg-[#0a0226]">{sidebar}</aside>
        </div>
      )}
      <div className="lg:pl-64">
        <header className="sticky top-0 z-30 flex items-center gap-3 border-b border-white/10 bg-[#07011a]/90 px-4 py-3 backdrop-blur sm:px-8">
          <button className="rounded-lg p-2 text-slate-300 hover:bg-white/10 lg:hidden" aria-label="Menu" onClick={() => setMenu(true)}>{menu ? <X size={20} /> : <Menu size={20} />}</button>
          <h1 className="font-display text-base font-bold text-white">{title}</h1>
          <div className="ml-auto flex items-center gap-3">
            {!noSave && (dirty
              ? <span className="hidden items-center gap-1.5 text-xs font-semibold text-amber-300 sm:inline-flex"><AlertTriangle size={13} />Unsaved changes</span>
              : <span className="hidden items-center gap-1.5 text-xs text-slate-500 sm:inline-flex"><CheckCircle2 size={13} />All saved</span>)}
            {!noSave && <button onClick={save} disabled={!dirty || saving} className={`${btnPrimary} disabled:opacity-40`}>{saving ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}Save & publish</button>}
          </div>
        </header>
        <main className="mx-auto max-w-6xl px-4 py-8 sm:px-8">{body()}</main>
      </div>
      {toast && (
        <div role="status" className={`fixed bottom-5 left-1/2 z-[400] -translate-x-1/2 rounded-xl px-5 py-3 text-sm font-semibold shadow-2xl ${toast.kind === 'ok' ? 'bg-emerald-600 text-white' : 'bg-red-600 text-white'}`}>{toast.text}</div>
      )}
    </div>
  );
};
