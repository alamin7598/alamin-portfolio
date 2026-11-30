import { useEffect, useMemo, useState } from 'react';
import { defaultSiteData, type ProjectCategory, type SiteData } from './siteData';
import { mergeContent } from './content';
import { defaultAppointmentSettings, type AppointmentSettings } from '../../shared/appointments';
import type { SiteCtx } from './siteContext';
import type { PublicMember } from '../../shared/team';
import { fetchPublicSiteFromFirestore } from '../lib/firebaseSync';

type Remote = { configured: boolean; maintenance?: { message: { en: string; bn: string; ar: string } }; site: (Partial<SiteData> & { categories?: ProjectCategory[]; content?: unknown; appointments?: Partial<AppointmentSettings>; team?: PublicMember[] }) | null };

export const fetchSite = async (): Promise<Remote> => {
  // The owner's browser remembers the last revision it saved, so it asks for that exact version (fresh, not a cached copy).
  let v = '';
  try { v = localStorage.getItem('admin-site-rev') || ''; } catch { /* private mode */ }
  try {
    const r = await fetch(v ? `/api/site?v=${encodeURIComponent(v)}` : '/api/site', { headers: { Accept: 'application/json' } });
    if (r.ok) {
      const payload: Remote = await r.json();
      if (payload.site) return payload;
      const cloudSite = await fetchPublicSiteFromFirestore().catch(() => null);
      if (cloudSite) {
        return { ...payload, configured: true, site: cloudSite as Remote['site'] };
      }
      return payload;
    }
  } catch { /* offline or static host: try Firestore fallback */ }
  const cloudSite = await fetchPublicSiteFromFirestore().catch(() => null);
  if (cloudSite) return { configured: true, site: cloudSite as Remote['site'] };
  throw new Error('site');
};

/** Public site data: built-in defaults, overridden by whatever the owner saved from the dashboard. */
export const useSiteData = () => {
  const [remote, setRemote] = useState<Remote | null>(null);

  useEffect(() => {
    let alive = true;
    fetchSite().then(r => { if (alive) setRemote(r); }).catch(() => { /* offline or no backend: defaults */ });
    return () => { alive = false; };
  }, []);

  const data = useMemo<SiteData>(() => {
    const s = remote?.site;
    if (!s) return defaultSiteData;
    return {
      ...defaultSiteData,
      settings: { ...defaultSiteData.settings, ...(s.settings || {}) },
      projects: Array.isArray(s.projects) ? s.projects : defaultSiteData.projects,
      testimonials: Array.isArray(s.testimonials) ? s.testimonials : defaultSiteData.testimonials,
      categories: Array.isArray(s.categories) && s.categories.length ? s.categories : defaultSiteData.categories,
    };
  }, [remote]);

  const ctx = useMemo<SiteCtx>(() => ({
    content: mergeContent(remote?.site?.content as never),
    appointments: { ...defaultAppointmentSettings, ...(remote?.site?.appointments || {}) } as AppointmentSettings,
    configured: !!remote?.configured,
    team: Array.isArray(remote?.site?.team) ? remote!.site!.team : [],
  }), [remote]);

  return { data, ctx, maintenance: remote?.maintenance };
};
