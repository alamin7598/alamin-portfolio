import React from 'react';
import { useT } from '../i18n';
import { BackgroundCard, ColoursCard, LogoPhotoSection, ThemeCard } from './SiteLookSettings';
import { CallMenuCard, FloatingBookCard, FooterCard, HeaderButtonsCard, HeaderMenuCard, PhoneBarCard } from './HeaderFooterSettings';
import { AboutPageSection, BookingChooserCard, CvLinkCard, HeroButtonsCard, SectionsCard } from './HomePortfolioSettings';
import type { SectionProps } from './shared';

export * from './SiteLookSettings';
export * from './HeaderFooterSettings';
export * from './HomePortfolioSettings';
export type { SectionProps } from './shared';

/**
 * The website's Settings sections, by tab (for src/admin/settingsHub.tsx). Each entry: section id, its label (English;
 * translate with t(label) — the Bangla and Arabic are in bn-website.ts / ar-website.ts), whether it is a group of
 * several cards (gets its own heading), and the component (props: { doc, update, flash }).
 */
export type WebsiteSection = { id: string; label: string; group?: boolean; Component: React.ComponentType<SectionProps> };
export const WEBSITE_SETTINGS_SECTIONS: Record<'site-look' | 'header-footer' | 'home-portfolio', WebsiteSection[]> = {
  'site-look': [
    { id: 'colours', label: 'Colours & background', group: true, Component: (p: SectionProps) => <><ColoursCard {...p} /><div className="mt-5"><BackgroundCard {...p} /></div></> },
    { id: 'theme', label: 'Theme', Component: ThemeCard },
    { id: 'logo', label: 'Logo & photo', group: true, Component: LogoPhotoSection },
  ],
  'header-footer': [
    { id: 'header-menu', label: 'Header menu', Component: HeaderMenuCard },
    { id: 'header-buttons', label: 'Header buttons', Component: HeaderButtonsCard },
    { id: 'call-menu', label: 'Call menu', Component: CallMenuCard },
    { id: 'floating-book', label: 'Floating Book button', Component: FloatingBookCard },
    { id: 'phone-bar', label: 'Phone bottom bar', Component: PhoneBarCard },
    { id: 'footer', label: 'Footer', Component: FooterCard },
  ],
  'home-portfolio': [
    { id: 'hero-buttons', label: 'Home page top', Component: HeroButtonsCard },
    { id: 'sections', label: 'Sections & order', Component: SectionsCard },
    { id: 'booking-chooser', label: 'Booking chooser', Component: BookingChooserCard },
    { id: 'about', label: 'About page', group: true, Component: AboutPageSection },
    { id: 'cv', label: 'CV / resume', Component: CvLinkCard },
  ],
};

/** The section labels through t(), so the i18n check sees them (and the settings hub can show them translated). */
export const useWebsiteSectionLabels = () => {
  const t = useT();
  return {
    'Colours & background': t('Colours & background'), Theme: t('Theme'), 'Logo & photo': t('Logo & photo'),
    'Header menu': t('Header menu'), 'Header buttons': t('Header buttons'), 'Call menu': t('Call menu'), 'Floating Book button': t('Floating Book button'),
    'Phone bottom bar': t('Phone bottom bar'), Footer: t('Footer'), 'Home page top': t('Home page top'), 'Sections & order': t('Sections & order'),
    'Booking chooser': t('Booking chooser'), 'About page': t('About page'), 'CV / resume': t('CV / resume'),
  } as Record<string, string>;
};

/** One tab's sections, ready for the hub: [{ id, label (translated), group, body }]. */
export const useWebsiteSections = (tab: keyof typeof WEBSITE_SETTINGS_SECTIONS, p: SectionProps) => {
  const labels = useWebsiteSectionLabels();
  return WEBSITE_SETTINGS_SECTIONS[tab].map(s => ({ id: s.id, label: labels[s.label] || s.label, group: s.group, body: <s.Component {...p} /> }));
};
