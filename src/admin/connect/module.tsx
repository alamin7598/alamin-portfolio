/**
 * Dashboard pages and Settings sections of this area. src/admin/Dashboard.tsx spreads CONNECT_PAGES over PAGE_COMPONENTS
 * (pages listed here replace their "on its way" card: none), and src/admin/settings/registry.tsx
 * appends CONNECT_SETTINGS to the tabs it names. Labels are English through t(): add their Bangla and Arabic to
 * src/admin/i18n/bn-connect.ts and ar-connect.ts.
 */
import type { ModulePages, ModuleSettings } from '../shell/modulePages';
import { OnlinePaySection, PayLayersSection, PayLogSection } from './PaymentsSettings';
import { GcalSection } from './GcalSection';

export const CONNECT_PAGES: ModulePages = {};

/**
 * Settings → Payments gets the three ways to pay side by side (manual methods and Bangla QR stay the tab's own
 * sections), the online gateway and its log; Settings → Integrations gets Google Calendar.
 */
export const CONNECT_SETTINGS: ModuleSettings = {
  payments: [
    { id: 'pay-layers', label: 'How clients pay you', component: PayLayersSection },
    { id: 'online', label: 'Online gateway', hint: 'SSLCommerz for taka, Stripe for international cards — next to your manual methods and Bangla QR.', component: OnlinePaySection },
    { id: 'online-log', label: 'Online payments', component: PayLogSection },
  ],
  integrations: [
    { id: 'gcal', label: 'Google Calendar', hint: 'Bookings, program sessions and events in your Google Calendar.', component: GcalSection },
  ],
};
