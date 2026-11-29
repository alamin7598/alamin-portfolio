/**
 * Dashboard pages and Settings sections of this area. src/admin/Dashboard.tsx spreads KNOWLEDGE_PAGES over PAGE_COMPONENTS
 * (pages listed here replace their "on its way" card: books, lectures, events, questions), and src/admin/settings/registry.tsx
 * appends KNOWLEDGE_SETTINGS to the tabs it names. Labels are English through t(): add their Bangla and Arabic to
 * src/admin/i18n/bn-knowledge.ts and ar-knowledge.ts.
 */
import type { ModulePages, ModuleSettings } from '../shell/modulePages';

export const KNOWLEDGE_PAGES: ModulePages = {};

export const KNOWLEDGE_SETTINGS: ModuleSettings = {};
