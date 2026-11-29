/**
 * Dashboard pages and Settings sections of this area. src/admin/Dashboard.tsx spreads SHOP_PAGES over PAGE_COMPONENTS
 * (pages listed here replace their "on its way" card: orders), and src/admin/settings/registry.tsx
 * appends SHOP_SETTINGS to the tabs it names. Labels are English through t(): add their Bangla and Arabic to
 * src/admin/i18n/bn-shop.ts and ar-shop.ts.
 */
import type { ModulePages, ModuleSettings } from '../shell/modulePages';

export const SHOP_PAGES: ModulePages = {};

export const SHOP_SETTINGS: ModuleSettings = {};
