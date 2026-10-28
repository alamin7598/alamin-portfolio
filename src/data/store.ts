import { useEffect, useMemo, useState } from 'react';
import { defaultSiteData, type SiteData } from './siteData';
import { mergeContent } from './content';
import { defaultAppointmentSettings, type AppointmentSettings } from '../../shared/appointments';
import type { SiteCtx } from './siteContext';

type Remote = { configured: boolean; site: (Partial<SiteData> & { content?: unknown; appointments?: Partial<AppointmentSettings> }) | null };

export const fetchSite = async (): Promise<Remote> => {
  const r = await fetch('/api/site', { headers: { Accept: 'application/json' } });
  if (!r.ok) throw new Error('site');
  return r.json();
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
    };
  }, [remote]);

  const ctx = useMemo<SiteCtx>(() => ({
    content: mergeContent(remote?.site?.content as never),
    appointments: { ...defaultAppointmentSettings, ...(remote?.site?.appointments || {}) } as AppointmentSettings,
    configured: !!remote?.configured,
  }), [remote]);

  return { data, ctx };
};
