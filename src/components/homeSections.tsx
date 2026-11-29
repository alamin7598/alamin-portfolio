import type React from 'react';
import type { Lang } from '../i18n';
import type { SiteSettings } from '../data/siteData';

/**
 * Home page sections drawn by other parts of the site (Programs, My team, Community work …). The list of sections,
 * their default order and on/off state and the module part each needs is in shared/siteLook.ts (HOME_SECTIONS); the
 * owner orders them in Settings → Home & portfolio → Sections & order.
 *
 * To add a section: give it a key in HOME_SECTIONS (the upcoming ones — 'programs', 'team', 'community' — are already
 * there) and register how it is drawn here, e.g. in your component's file:
 *
 *   HOME_SECTION_RENDERERS.programs = ({ lang, heading }) => <ProgramsSection lang={lang} heading={heading('Learn with me', 'Programs')} />;
 *
 * and import that file from src/App.tsx. A section whose module part is off (featureOn) is never drawn.
 */
export type HomeSectionCtx = {
  lang: Lang;
  settings: SiteSettings;
  /** The site's section heading (small eyebrow line + title). */
  heading: (subtitle: string, title: string) => React.ReactNode;
};
export type HomeSectionRenderer = (ctx: HomeSectionCtx) => React.ReactNode;

export const HOME_SECTION_RENDERERS: Record<string, HomeSectionRenderer> = {};
