/**
 * Dashboard pages and Settings sections of this area. src/admin/Dashboard.tsx spreads USERS_PAGES over PAGE_COMPONENTS
 * (pages listed here replace their "on its way" card: users), and src/admin/settings/registry.tsx
 * appends USERS_SETTINGS to the tabs it names. Labels are English through t(): add their Bangla and Arabic to
 * src/admin/i18n/bn-users.ts and ar-users.ts.
 */
import type { ModulePages, ModuleSettings } from '../shell/modulePages';

export const USERS_PAGES: ModulePages = {};

export const USERS_SETTINGS: ModuleSettings = {};
