/**
 * Dashboard pages and Settings sections of this area. src/admin/Dashboard.tsx spreads OUTREACH_PAGES over PAGE_COMPONENTS
 * (pages listed here replace their "on its way" card: newsletter, chats), and src/admin/settings/registry.tsx
 * appends OUTREACH_SETTINGS to the tabs it names. Labels are English through t(): add their Bangla and Arabic to
 * src/admin/i18n/bn-outreach.ts and ar-outreach.ts.
 */
import type { ModulePages, ModuleSettings } from '../shell/modulePages';

export const OUTREACH_PAGES: ModulePages = {};

export const OUTREACH_SETTINGS: ModuleSettings = {};
