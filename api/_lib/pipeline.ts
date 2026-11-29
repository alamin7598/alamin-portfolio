/**
 * Dashboard → Overview pipeline cards (`overview_pipeline` admin action): how work flows through each business.
 *   Tutoring:  enquiries → students → fees due this month
 *   Services:  leads → clients → unpaid invoices
 *   Sales:     money received today (and this month); store orders arrive in phase 2
 * Everything is counted from stored data, read only. A number whose data does not exist yet is null (the card
 * shows "—"); the module that brings it fills it through PIPELINE_HOOKS from its own file.
 */
import { listClients, listIndex } from './billing.js';
import { listLeads } from './leads.js';
import { listStudents } from './students.js';
import { bookingPaidTaka, loadBookingsReadOnly } from './reports.js';
import { ownerToday } from './promo.js';
import { addTo, monthRange, type PerCurrency } from '../../shared/money.js';
import type { Booking, Student } from '../../shared/appointments.js';
import type { Summary } from './billing.js';

export type Counted = { count: number; amounts?: PerCurrency } | null;

export type Pipeline = {
  today: string;
  tutoring: { enquiries: number; students: number; feesDue: Counted };
  services: { leads: number; leadsThisMonth: number; clients: number; unpaid: Counted; overdue: number };
  sales: { today: { count: number; amounts: PerCurrency }; month: { count: number; amounts: PerCurrency }; orders: Counted };
};

/** Numbers other modules provide once they exist (fees: the Fees & packages page; orders: the store, phase 2). */
export const PIPELINE_HOOKS: { feesDue?: (today: string) => Promise<Counted>; orders?: (today: string) => Promise<Counted> } = {};

/** Not yet enrolled and not dropped: a trial booked or done, or added by hand as new. */
export const isEnquiry = (s: Pick<Student, 'status'>) => s.status === 'new' || s.status === 'trial_done';

/** Money received on `from`..`to`: invoice receipts (from the billing index) and verified booking payments. */
export const receivedBetween = (idx: Summary[], bookings: Booking[], from: string, to: string) => {
  const amounts: PerCurrency = {};
  let count = 0;
  for (const d of idx) {
    if (d.kind !== 'invoice' || d.status === 'draft') continue;
    for (const r of d.receiptList || []) if (r.date >= from && r.date <= to) { addTo(amounts, d.currency, r.amount); count++; }
  }
  for (const b of bookings) {
    const at = b.payment?.verifiedAt?.slice(0, 10);
    const taka = bookingPaidTaka(b);
    if (at && taka > 0 && at >= from && at <= to) { addTo(amounts, 'BDT', taka * 100); count++; }
  }
  return { count, amounts };
};

/** Invoices with money still owed: how many, the balance per currency, and how many are late. */
export const unpaidInvoices = (idx: Summary[], today: string) => {
  const open = idx.filter(d => d.kind === 'invoice' && (d.status === 'issued' || d.status === 'partially_paid') && d.total - d.paid > 0);
  const amounts: PerCurrency = {};
  for (const d of open) addTo(amounts, d.currency, d.total - d.paid);
  return { count: open.length, amounts, overdue: open.filter(d => !!d.dueDate && d.dueDate < today).length };
};

export const overviewPipeline = async (opts: { today?: string } = {}): Promise<Pipeline> => {
  const today = opts.today || (await ownerToday());
  const [students, leads, clients, idx, bookings] = await Promise.all([
    listStudents().catch(() => []), listLeads().catch(() => []), listClients().catch(() => []), listIndex().catch(() => []), loadBookingsReadOnly().catch(() => []),
  ]);
  const [m0, m1] = monthRange(today);
  const unpaid = unpaidInvoices(idx, today);
  const hook = async (fn?: (today: string) => Promise<Counted>) => (fn ? fn(today).catch(() => null) : null);
  return {
    today,
    tutoring: {
      enquiries: students.filter(isEnquiry).length,
      students: students.filter(s => s.status === 'enrolled').length,
      feesDue: await hook(PIPELINE_HOOKS.feesDue),
    },
    services: {
      leads: leads.length,
      leadsThisMonth: leads.filter(l => l.createdAt.slice(0, 10) >= m0 && l.createdAt.slice(0, 10) <= m1).length,
      clients: clients.length,
      unpaid: { count: unpaid.count, amounts: unpaid.amounts },
      overdue: unpaid.overdue,
    },
    sales: {
      today: receivedBetween(idx, bookings, today, today),
      month: receivedBetween(idx, bookings, m0, m1),
      orders: await hook(PIPELINE_HOOKS.orders),
    },
  };
};
