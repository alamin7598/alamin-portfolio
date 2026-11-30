/**
 * Dashboard pages and Settings sections of this area. src/admin/Dashboard.tsx spreads EXPORT_PAGES over PAGE_COMPONENTS
 * (pages listed here replace their "on its way" card: none), and src/admin/settings/registry.tsx
 * appends EXPORT_SETTINGS to the tabs it names. Labels are English through t(): add their Bangla and Arabic to
 * src/admin/i18n/bn-export.ts and ar-export.ts.
 *
 * Design export has no menu page: it lives in Settings → Design export (tab 'design-export').
 */
import type { ModulePages, ModuleSettings } from '../shell/modulePages';
import { ClientExportSection, TemplateImportSection } from './DesignExport';

export const EXPORT_PAGES: ModulePages = {};

export const EXPORT_SETTINGS: ModuleSettings = {
  'design-export': [
    { id: 'client', label: 'New client site', hint: 'Choose the modules and the look for a new site, then export the master prompt and the settings template.', group: true, component: ClientExportSection },
    { id: 'template', label: 'Start from a template', component: TemplateImportSection },
  ],
};
