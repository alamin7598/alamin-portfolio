/**
 * Dashboard pages and Settings sections of this area. src/admin/Dashboard.tsx spreads PORTAL_PAGES over PAGE_COMPONENTS
 * (pages listed here replace their "on its way" card: courses), and src/admin/settings/registry.tsx
 * appends PORTAL_SETTINGS to the tabs it names. Labels are English through t(): add their Bangla and Arabic to
 * src/admin/i18n/bn-portal.ts and ar-portal.ts.
 */
import type { ModulePages, ModuleSettings } from '../shell/modulePages';

export const PORTAL_PAGES: ModulePages = {};

export const PORTAL_SETTINGS: ModuleSettings = {};
