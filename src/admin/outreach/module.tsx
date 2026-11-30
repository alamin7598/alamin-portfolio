/**
 * Dashboard pages and Settings sections of this area. src/admin/Dashboard.tsx spreads OUTREACH_PAGES over PAGE_COMPONENTS
 * (pages listed here replace their "on its way" card: newsletter, chats), and src/admin/settings/registry.tsx
 * appends OUTREACH_SETTINGS to the tabs it names. Labels are English through t(): add their Bangla and Arabic to
 * src/admin/i18n/bn-outreach.ts and ar-outreach.ts.
 */
import React from 'react';
import type { ModulePages, ModuleSettings } from '../shell/modulePages';
import { NewsletterPage } from './NewsletterPage';
import { ChatsPage } from './ChatsPage';
import { AssistantSettingsSection, NewsletterSettingsSection } from './settings';

export const OUTREACH_PAGES: ModulePages = {
  newsletter: { render: c => <NewsletterPage flash={c.flash} go={c.go} /> },
  chats: { render: c => <ChatsPage flash={c.flash} go={c.go} /> },
};

export const OUTREACH_SETTINGS: ModuleSettings = {
  marketing: [{ id: 'newsletter', label: 'Newsletter', hint: 'Sender, footer, welcome text, daily limit and automatic sending of new posts.', component: NewsletterSettingsSection, feature: 'marketing.newsletter' }],
  // Replaces the built-in "coming" card of this section (same id, so links to it keep working).
  assistant: [{ id: 'website-assistant', label: 'Website assistant', hint: 'The chat on your website: greeting, what it should know, limits and model.', component: AssistantSettingsSection, feature: 'communication.assistant' }],
};
