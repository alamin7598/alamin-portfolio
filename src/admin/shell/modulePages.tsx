/**
 * The shape phase 2 and 3 areas use to add dashboard pages and Settings sections without editing shared files:
 * each area exports ModulePages and ModuleSettings from src/admin/<area>/module.tsx.
 */
import type React from 'react';
import type { PageCtx } from '../Dashboard';
import type { PageId } from './nav';
import type { RegisteredSection, SettingsTab } from '../settings/registry';

export type ModulePageDef = {
  render: (c: PageCtx) => React.ReactNode;
  /** Edits the site document: the top bar shows the save status and the Save button. */
  saves?: boolean;
};
export type ModulePages = Partial<Record<PageId, ModulePageDef>>;
export type ModuleSettings = Partial<Record<SettingsTab, RegisteredSection[]>>;
