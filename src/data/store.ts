import { useCallback, useEffect, useState } from 'react';
import { defaultSiteData, mergeTeaching, type SiteData } from './siteData';

const KEY = 'portfolio-site-data-v1';

export const loadSiteData = (): SiteData => {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return defaultSiteData;
    const parsed = JSON.parse(raw) as SiteData;
    if (parsed?.version !== 1 || !Array.isArray(parsed.projects)) return defaultSiteData;
    return { ...defaultSiteData, ...parsed, settings: { ...defaultSiteData.settings, ...parsed.settings }, testimonials: Array.isArray(parsed.testimonials) ? parsed.testimonials : defaultSiteData.testimonials, teaching: mergeTeaching(parsed.teaching) };
  } catch {
    return defaultSiteData;
  }
};

export const useSiteData = () => {
  const [data, setData] = useState<SiteData>(loadSiteData);

  const save = useCallback((next: SiteData): boolean => {
    setData(next);
    try {
      localStorage.setItem(KEY, JSON.stringify(next));
      return true;
    } catch {
      return false; // storage full or blocked
    }
  }, []);

  const reset = useCallback(() => {
    try { localStorage.removeItem(KEY); } catch { /* ignore */ }
    setData(defaultSiteData);
  }, []);

  useEffect(() => {
    const onStorage = (e: StorageEvent) => { if (e.key === KEY) setData(loadSiteData()); };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  return { data, save, reset };
};
