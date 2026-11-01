/**
 * The site is a short home page plus a few detail pages. Each page has a real address
 * (so search engines index it) and the sections that belong to it.
 */
export type PageKey = 'home' | 'about' | 'teaching' | 'services' | 'projects' | 'media';

export const PAGE_PATH: Record<PageKey, string> = {
  home: '/', about: '/about', teaching: '/teaching', services: '/services', projects: '/projects', media: '/media',
};

/** Which page a section id lives on. Sections not listed (contact, appointment) are on every page. */
export const SECTION_PAGE: Record<string, PageKey> = {
  home: 'home', testimonials: 'home', faq: 'home', blog: 'home',
  profile: 'about', resume: 'about', journey: 'about', trainings: 'about', skills: 'about', toolkit: 'about', stack: 'about',
  teaching: 'teaching',
  services: 'services', platforms: 'services', automations: 'services',
  projects: 'projects',
  media: 'media',
};

export const pageFromPath = (pathname = window.location.pathname): PageKey | null => {
  const p = pathname.replace(/\/+$/, '') || '/';
  const hit = (Object.keys(PAGE_PATH) as PageKey[]).find(k => PAGE_PATH[k] === p);
  return hit ?? null;
};

/** Where a `#section` link should go when that section is not on the current page. */
export const hrefForSection = (id: string): string | null => {
  const page = id.startsWith('project-') ? 'projects' : SECTION_PAGE[id];
  if (!page) return null;
  return page === 'home' ? `/#${id}` : `${PAGE_PATH[page]}#${id}`;
};
