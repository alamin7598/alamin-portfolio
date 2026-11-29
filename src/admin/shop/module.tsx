/**
 * Dashboard pages and Settings sections of this area. src/admin/Dashboard.tsx spreads SHOP_PAGES over PAGE_COMPONENTS
 * (pages listed here replace their "on its way" card: orders), and src/admin/settings/registry.tsx
 * appends SHOP_SETTINGS to the tabs it names. Labels are English through t(): add their Bangla and Arabic to
 * src/admin/i18n/bn-shop.ts and ar-shop.ts.
 */
import React from 'react';
import type { ModulePages, ModuleSettings } from '../shell/modulePages';
import { OrdersPage } from './OrdersPage';
import { DeliverySection, DownloadsSection, OrdersSection, ShopPageSection } from './settings';

export const SHOP_PAGES: ModulePages = {
  orders: { render: c => <OrdersPage flash={c.flash} /> },
};

export const SHOP_SETTINGS: ModuleSettings = {
  store: [
    { id: 'shop', label: 'Shop page', hint: 'Heading, intro, currency, order numbers and terms.', component: ShopPageSection, feature: 'store.orders' },
    { id: 'orders', label: 'Orders & payment', hint: 'Unpaid orders, low stock and how buyers pay.', component: OrdersSection, feature: 'store.orders' },
    { id: 'delivery', label: 'Delivery', hint: 'Areas and charges, free delivery and cash on delivery.', component: DeliverySection, feature: 'store.delivery' },
    { id: 'downloads', label: 'Secure downloads', hint: 'How many times and how long download links work.', component: DownloadsSection, feature: 'store.downloads' },
  ],
};
