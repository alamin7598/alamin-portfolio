/**
 * Online payment gateway and Google Calendar sync.
 * Plugged in through api/_lib/modulesApi.ts: dashboard actions (pay_, gcal_…) via api/admin.ts, public actions via api/blog.ts.
 *   payments.ts  records, startCheckout, settle/apply (once per transaction)      providers.ts  SSLCommerz and Stripe (fetch)
 *   payables.ts  invoices, program registrations, paid bookings + their handlers route.ts      /pay/…, IPN, webhook, cron
 *   gcal*.ts     Google Calendar sync and busy times                              admin.ts      dashboard actions
 */
import type { AdminModule, PublicModule } from '../modulesApi.js';
import { connectAdminRun } from './admin.js';
import { CONNECT_ACTIONS, connectRoute } from './route.js';
import './payables.js'; // registers the invoice, program and booking payment handlers

export const connectAdmin: AdminModule = {
  prefixes: ['pay_', 'gcal_'],
  maxBody: 20_000,
  run: connectAdminRun,
};

/** No pages for the sitemap or llms.txt: payment pages are private (noindex) and the sync has no public page. */
export const connectPublic: PublicModule = {
  actions: CONNECT_ACTIONS,
  route: connectRoute,
};
