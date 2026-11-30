/**
 * Dashboard pages and Settings sections of Knowledge. src/admin/Dashboard.tsx spreads KNOWLEDGE_PAGES over PAGE_COMPONENTS
 * (books, lectures, events, questions), and src/admin/settings/registry.tsx appends KNOWLEDGE_SETTINGS to the Knowledge tab.
 * Labels are English through t(): their Bangla and Arabic are in src/admin/i18n/bn-knowledge.ts and ar-knowledge.ts.
 */
import React from 'react';
import type { ModulePages, ModuleSettings } from '../shell/modulePages';
import { BooksPage } from './BooksPage';
import { LecturesPage } from './LecturesPage';
import { EventsPage } from './EventsPage';
import { QuestionsPage } from './QuestionsPage';
import { KnowledgeInviteSection, KnowledgePagesSection, KnowledgeQaSection } from './settings';

export const KNOWLEDGE_PAGES: ModulePages = {
  books: { render: c => <BooksPage doc={c.doc} flash={c.flash} go={c.go} /> },
  lectures: { render: c => <LecturesPage doc={c.doc} flash={c.flash} go={c.go} /> },
  events: { render: c => <EventsPage doc={c.doc} flash={c.flash} go={c.go} /> },
  questions: { render: c => <QuestionsPage doc={c.doc} flash={c.flash} go={c.go} /> },
};

export const KNOWLEDGE_SETTINGS: ModuleSettings = {
  knowledge: [
    { id: 'pages', label: 'Page introductions', component: KnowledgePagesSection },
    { id: 'qa', label: 'Questions & answers', component: KnowledgeQaSection, feature: 'knowledge.qa' },
    { id: 'invitations', label: 'Invitations', component: KnowledgeInviteSection, feature: 'knowledge.events' },
  ],
};
