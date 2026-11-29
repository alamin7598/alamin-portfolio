/**
 * Dashboard pages and Settings sections of this area. src/admin/Dashboard.tsx spreads EXPORT_PAGES over PAGE_COMPONENTS
 * (pages listed here replace their "on its way" card: none), and src/admin/settings/registry.tsx
 * appends EXPORT_SETTINGS to the tabs it names. Labels are English through t(): add their Bangla and Arabic to
 * src/admin/i18n/bn-export.ts and ar-export.ts.
 */
import type { ModulePages, ModuleSettings } from '../shell/modulePages';

export const EXPORT_PAGES: ModulePages = {};

export const EXPORT_SETTINGS: ModuleSettings = {};
