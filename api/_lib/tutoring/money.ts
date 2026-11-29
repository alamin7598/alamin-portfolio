import { HttpError } from '../http.js';
import { addPayment, emailReceipt, issueDoc, listClients, loadConfig, mutateDoc, receiptLink, saveClient, saveDoc, type Client } from '../billing.js';
import { countInvoicePromos } from '../promo.js';
import type { BillingDoc } from '../../../shared/billing.js';

/**
 * Tutoring money goes through the billing engine (api/_lib/billing.ts), so every payment has a numbered receipt, shows
 * in Money → Payments / Reports and can be checked with "Is this genuine?":
 *  - a monthly fee: one invoice per student per month, issued when the first payment for that month is recorded
 *    (nothing is issued for months nobody paid yet — the dues list is worked out from the students instead);
 *  - a paid program: one invoice per registration, issued when the owner verifies the payment.
 * Their lines carry the category TUTORING_CATEGORY, which Reports reads to show tutoring income on its own.
 * Billing's automatic invoice reminders are switched off on these invoices: Tutoring sends its own fee reminders.
 */
import { TUTORING_CATEGORY } from '../reports.js';
export { TUTORING_CATEGORY };

type Party = { name: string; email?: string; phone?: string; address?: string };

/** The billing client for a person: the given id, else one with the same email (or phone), else a new one. */
export const clientFor = async (p: Party, currency: string, knownId?: string): Promise<Client> => {
  const list = await listClients();
  const byId = knownId ? list.find(c => c.id === knownId) : undefined;
  if (byId) return byId;
  const digits = (p.phone || '').replace(/\D/g, '');
  const hit = list.find(c => (p.email && c.email === p.email.toLowerCase()) || (!p.email && digits.length >= 6 && (c.phone || '').replace(/\D/g, '') === digits));
  if (hit) return hit;
  return saveClient({ name: p.name, email: p.email || '', phone: p.phone || '', address: p.address || '', currency, notes: 'Tutoring' });
};

export const needCurrency = async (code: string) => {
  const cfg = await loadConfig();
  if (!cfg.currencies.some(c => c.code === code)) throw new HttpError(400, `Add the currency ${code} in Settings → Payments first.`, 'no_currency');
  return cfg;
};

export type ReceiptOut = { invoiceId: string; paymentId: string; receipt: string; link: string; doc: BillingDoc };

/**
 * A new invoice (issued at once, its own reminders off) with a first payment on it. Lines are minor units of `currency`.
 */
export const invoiceWithPayment = async (o: {
  client: Client; currency: string; title: string; ref: string; period?: string;
  lines: { title: string; price: number; promo?: string; detail?: string }[];
  payment: { amount: number; method: string; reference?: string; paidAt?: string; note?: string };
  origin: string; email?: boolean;
  /** The promo codes on it were already counted when the discount was granted (takePromo): do not count them again. */
  promosCounted?: boolean;
}): Promise<ReceiptOut> => {
  const issued = await issueInvoice(o);
  return paymentOn(issued.id, o.payment, o.origin, o.email);
};

/** A new invoice, issued at once with its own reminders off, without a payment yet (paid online later). */
export const issueInvoice = async (o: {
  client: Client; currency: string; title: string; ref: string; period?: string;
  lines: { title: string; price: number; promo?: string; detail?: string }[]; promosCounted?: boolean;
}): Promise<BillingDoc> => {
  await needCurrency(o.currency);
  const draft = await saveDoc({
    kind: 'invoice', clientId: o.client.id, currency: o.currency, print: 'en',
    project: { title: o.title, ref: o.ref, period: o.period },
    lines: o.lines.map((l, i) => ({ id: `t${i + 1}`, title: l.title, detail: l.detail, qty: 1, price: l.price, category: l.promo ? undefined : TUTORING_CATEGORY, ...(l.promo ? { promo: l.promo } : {}) })),
    discount: { type: 'amount', value: 0 }, tax: { rate: 0, label: '' }, showBdt: false,
  });
  const issued = await issueDoc(draft.id);
  await mutateDoc(issued.id, d => { d.remindersOff = true; return d; });
  if (!o.promosCounted && issued.lines.some(l => l.promo)) await countInvoicePromos(issued).catch(() => undefined);
  return issued;
};

/** Another payment on an invoice made earlier (the rest of a month's fee). */
export const paymentOn = async (invoiceId: string, p: { amount: number; method: string; reference?: string; paidAt?: string; note?: string }, origin: string, email = false): Promise<ReceiptOut> => {
  const { doc, paymentId } = await addPayment(invoiceId, { amount: p.amount, method: p.method, reference: p.reference, paidAt: p.paidAt, note: p.note });
  if (email) await emailReceipt(doc, paymentId, origin).catch(() => false);
  return { invoiceId: doc.id, paymentId, receipt: doc.payments.find(x => x.id === paymentId)?.number || '', link: receiptLink(origin, doc, paymentId), doc };
};
