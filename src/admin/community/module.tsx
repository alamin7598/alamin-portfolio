/**
 * Dashboard pages and Settings sections of this area. src/admin/Dashboard.tsx spreads COMMUNITY_PAGES over PAGE_COMPONENTS
 * (pages listed here replace their "on its way" card: campaigns, donations, volunteers, impact), and src/admin/settings/registry.tsx
 * appends COMMUNITY_SETTINGS to the tabs it names. Labels are English through t(): add their Bangla and Arabic to
 * src/admin/i18n/bn-community.ts and ar-community.ts.
 */
import React from 'react';
import type { ModulePages, ModuleSettings } from '../shell/modulePages';
import { CampaignsPage } from './CampaignsPage';
import { DonationsPage } from './DonationsPage';
import { VolunteersPage } from './VolunteersPage';
import { ImpactPage } from './ImpactPage';
import { CommunityFundsSection, CommunityGivingSection, CommunityIntroSection, CommunityReceiptsSection } from './settings';

export const COMMUNITY_PAGES: ModulePages = {
  campaigns: { render: c => <CampaignsPage doc={c.doc} flash={c.flash} go={id => c.go(id)} /> },
  donations: { render: c => <DonationsPage doc={c.doc} flash={c.flash} /> },
  volunteers: { render: c => <VolunteersPage doc={c.doc} flash={c.flash} /> },
  impact: { render: c => <ImpactPage doc={c.doc} flash={c.flash} /> },
};

export const COMMUNITY_SETTINGS: ModuleSettings = {
  community: [
    { id: 'giving', label: 'Giving', hint: 'Currency, suggested amounts and the donor list.', component: CommunityGivingSection },
    { id: 'funds', label: 'Funds wording', hint: 'General donation, sadaqah and zakat on the website and receipts.', component: CommunityFundsSection, feature: 'community.donations' },
    { id: 'receipts', label: 'Receipts', hint: 'Organisation details and the footer on donation receipts.', component: CommunityReceiptsSection, feature: 'community.donations' },
    { id: 'intro', label: 'Intro texts', hint: 'The lines under the headings of the public pages.', component: CommunityIntroSection },
  ],
};
