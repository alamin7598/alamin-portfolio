/**
 * Dashboard pages and Settings sections of this area. src/admin/Dashboard.tsx spreads COMMUNITY_PAGES over PAGE_COMPONENTS
 * (pages listed here replace their "on its way" card: campaigns, donations, volunteers, impact), and src/admin/settings/registry.tsx
 * appends COMMUNITY_SETTINGS to the tabs it names. Labels are English through t(): add their Bangla and Arabic to
 * src/admin/i18n/bn-community.ts and ar-community.ts.
 */
import type { ModulePages, ModuleSettings } from '../shell/modulePages';

export const COMMUNITY_PAGES: ModulePages = {};

export const COMMUNITY_SETTINGS: ModuleSettings = {};
