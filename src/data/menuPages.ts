import { useEffect, useState } from 'react';
import type { MenuLink } from '../../shared/pages';

/**
 * The website's header menu and footer links as the owner ordered them (Dashboard → Pages → Menus): built-in pages
 * whose module is on and published custom pages (/p/<slug>). Labels come in three languages; pick with
 * txt(link.label, lang) from shared/pages. Read once per page view from /api/blog?action=menu; null while loading
 * (fall back to the built-in menu then).
 */
export type SiteMenus = { header: MenuLink[]; footer: MenuLink[]; version: string; whatsNew: boolean };
let cached: Promise<SiteMenus | null> | null = null;
export const loadMenuPages = () => (cached ??= fetch('/api/blog?action=menu', { headers: { Accept: 'application/json' } })
  .then(r => (r.ok ? r.json() : null)).catch(() => null));

export const useMenuPages = (): SiteMenus | null => {
  const [m, setM] = useState<SiteMenus | null>(null);
  useEffect(() => { let live = true; loadMenuPages().then(x => { if (live) setM(x); }); return () => { live = false; }; }, []);
  return m;
};
