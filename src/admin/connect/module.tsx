/**
 * Dashboard pages and Settings sections of this area. src/admin/Dashboard.tsx spreads CONNECT_PAGES over PAGE_COMPONENTS
 * (pages listed here replace their "on its way" card: none), and src/admin/settings/registry.tsx
 * appends CONNECT_SETTINGS to the tabs it names. Labels are English through t(): add their Bangla and Arabic to
 * src/admin/i18n/bn-connect.ts and ar-connect.ts.
 */
import type { ModulePages, ModuleSettings } from '../shell/modulePages';

export const CONNECT_PAGES: ModulePages = {};

export const CONNECT_SETTINGS: ModuleSettings = {};
