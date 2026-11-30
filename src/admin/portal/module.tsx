/**
 * Dashboard pages and Settings sections of this area. src/admin/Dashboard.tsx spreads PORTAL_PAGES over PAGE_COMPONENTS
 * (pages listed here replace their "on its way" card: courses), and src/admin/settings/registry.tsx
 * appends PORTAL_SETTINGS to the tabs it names. Labels are English through t(): their Bangla and Arabic are in
 * src/admin/i18n/bn-portal.ts and ar-portal.ts.
 * The student portal has no page of its own: its link is made in Tutoring → Students (PortalAccess.tsx) and fee
 * payments sent from it show on Tutoring → Fees.
 */
import React from 'react';
import type { ModulePages, ModuleSettings } from '../shell/modulePages';
import { CoursesPage } from './CoursesPage';
import { CourseSettingsSection, PortalSettingsSection } from './settings';

export const PORTAL_PAGES: ModulePages = {
  courses: { render: c => <CoursesPage flash={c.flash} go={c.go} /> },
};

export const PORTAL_SETTINGS: ModuleSettings = {
  tutoring: [{ id: 'portal', label: 'Student portal', hint: 'Private links, what students see, sign-in by email code and paying fees.', component: PortalSettingsSection, feature: 'tutoring.portal' }],
  store: [{ id: 'courses', label: 'Online courses', hint: 'Certificates on completion, owner alerts and the payment note.', component: CourseSettingsSection, feature: 'store.courses' }],
};
