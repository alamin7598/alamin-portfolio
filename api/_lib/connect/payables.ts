/**
 * The things this site can take an online payment for without another area: invoices (the client's /i/<key> page),
 * program registrations (the registrant's status link) and paid bookings (#booking/<token>). For each:
 *   - what the buyer's secret link may pay right now (amount and currency from the server's data only), and
 *   - the handler that records a verified payment exactly like the owner's manual check does (receipt, confirmation).
 * The manual path (payment methods, Bangla QR, "I have paid") stays as it is: online payment is offered next to it.
 * Shop orders, donations and courses register their own handlers (onGatewayPaid) in their areas.
 */
import { timingSafeEqual } from 'node:crypto';
import { HttpError } from '../http.js';
import { addPayment, emailReceipt, loadConfig, loadDoc } from '../billing.js';
import { liveOrigin } from '../reminders.js';
import { loadBookingById, loadBookingByToken, loadSettings, mutateBooking, verifyPayment } from '../booking.js';
import { bookingPaidTaka } from '../reports.js';
import { listRegs, regByToken, setRegOnlinePayment, verifyRegPayment } from '../tutoring/programs.js';
import { onGatewayPaid, type GatewayPurpose, type PaidEvent } from './registry.js';
import { featureOn } from '../../../shared/features.js';
import { categoryOn } from '../../../shared/siteLook.js';
import { bookingCategory } from '../../../shared/appointments.js';
import { computeTotals, currencyOf } from '../../../shared/billing.js';
import { regEffective, l3 } from '../../../shared/tutoring.js';

/** What a secret link can pay: everything needed for startCheckout, worked out on the server. */
export type Payable = { purpose: GatewayPurpose; refId: string; amount: number; currency: string; title: string; customer: { name?: string; email?: string; phone?: string }; returnPath: string };

/** The request's address, for the links in receipts the handlers send (set by the public route). */
let requestOrigin = '';
export const setPayOrigin = (o: string) => { requestOrigin = o; };
const siteOrigin = () => liveOrigin() || requestOrigin;

const sameSecret = (a: string, b: string) => { const x = Buffer.from(a), y = Buffer.from(b); return x.length === y.length && timingSafeEqual(x, y); };
const methodLabel = (provider: string) => `Online · ${provider === 'stripe' ? 'Stripe' : 'SSLCommerz'}`;

/** The purposes this file serves, and whether their part of the site is on. */
export const OWN_PURPOSES = ['invoice', 'program', 'booking'] as const;
export const purposePartOn = (settings: unknown, purpose: string) =>
  purpose === 'invoice' ? true : purpose === 'program' ? featureOn(settings as any, 'tutoring.programs') : purpose === 'booking' ? true : false;

/** Finds what `key` (the buyer's secret link) can pay now, or null when there is nothing to pay online. */
export const payableFor = async (purpose: string, key: string, settings: unknown): Promise<Payable | null> => {
  const k = String(key || '').slice(0, 200);
  if (!k || !purposePartOn(settings, purpose)) return null;
  if (purpose === 'invoice') {
    const [id, secret] = k.split('.');
    if (!id || !secret) return null;
    const d = await loadDoc(id).catch(() => null);
    if (!d || !d.token || !sameSecret(secret, d.token) || d.kind !== 'invoice' || d.status === 'draft' || d.status === 'void') return null;
    const cfg = await loadConfig();
    const cur = currencyOf(d.currency, cfg.currencies);
    const balance = computeTotals(d, cfg.currencies).balance;
    if (balance <= 0) return null;
    return { purpose, refId: d.id, amount: balance / 10 ** cur.decimals, currency: d.currency, title: `Invoice ${d.number || ''}`.trim(), customer: { name: d.client.company || d.client.name, email: d.client.email, phone: d.client.phone }, returnPath: `/i/${k}` };
  }
  if (purpose === 'program') {
    const { reg, program } = await regByToken(k).catch(() => ({ reg: null, program: null }));
    if (!reg || !program || reg.status !== 'pending_payment' || !reg.payment || reg.payment.txId || reg.payment.amount <= 0) return null;
    const cur = currencyOf(reg.payment.currency);
    const lang = reg.lang === 'en' ? '' : `lang=${reg.lang}&`;
    return { purpose, refId: `${program.id}.${reg.id}`, amount: reg.payment.amount / 10 ** cur.decimals, currency: reg.payment.currency, title: `${l3(program.title)} — ${reg.name}`, customer: { name: reg.guardian || reg.name, email: reg.email, phone: reg.phone }, returnPath: `/programs/${program.slug}?${lang}r=${encodeURIComponent(reg.token)}` };
  }
  if (purpose === 'booking') {
    const b = await loadBookingByToken(k).catch(() => null);
    if (!b || b.status !== 'pending_payment' || !b.payment || b.payment.txId) return null;
    const s = await loadSettings();
    if (!s.payment.enabled || !categoryOn(settings as any, bookingCategory(b, s.types))) return null;
    const taka = bookingPaidTaka(b);
    if (!(taka > 0)) return null;
    return { purpose, refId: b.id, amount: taka, currency: 'BDT', title: `${b.typeTitle.en} — ${b.name}`, customer: { name: b.name, email: b.email, phone: b.phone }, returnPath: `/#booking/${b.token}` };
  }
  return null;
};

/* ------------------------------------------------------------------ handlers (run once per verified payment) */

/** Invoice: the payment goes in through billing (receipt number, balance, status), and the receipt is emailed. */
export const payInvoice = async (e: PaidEvent) => {
  const d = await loadDoc(e.refId);
  if (d.payments.some(p => p.reference === e.txnId)) return; // already recorded (the same transaction again)
  const cfg = await loadConfig();
  if (d.currency !== e.currency) throw new Error(`Paid in ${e.currency}, the invoice is in ${d.currency}.`);
  const amount = Math.round(e.amount * 10 ** currencyOf(d.currency, cfg.currencies).decimals);
  const { doc, paymentId } = await addPayment(d.id, { amount, method: methodLabel(e.provider), reference: e.txnId, paidAt: e.at, note: 'Paid online' });
  const origin = siteOrigin();
  if (origin) await emailReceipt(doc, paymentId, origin).catch(() => false);
};

/** Program registration: marked paid like the owner's "Verify payment" (confirmed, receipt through billing, join link sent). */
export const payProgram = async (e: PaidEvent) => {
  const [pid, rid] = e.refId.split('.');
  const raw = (await listRegs(pid)).find(x => x.id === rid);
  if (!raw) throw new Error('Registration not found.');
  const r = regEffective(raw);
  if (r.payment?.verifiedAt) {
    if (r.payment.txId === e.txnId) return; // done before
    throw new Error('This registration was already paid another way: refund the online payment.');
  }
  if (r.status !== 'pending_payment') throw new Error(`The registration is ${r.status.replace('_', ' ')}: refund the online payment or confirm it by hand.`);
  if (r.payment && r.payment.txId !== e.txnId) await setRegOnlinePayment(pid, rid, methodLabel(e.provider), e.txnId);
  await verifyRegPayment(pid, rid, siteOrigin());
};

/** Paid booking: the payment is written on the booking and verified (meeting link and calendar invite go out). */
export const payBooking = async (e: PaidEvent) => {
  const b = await loadBookingById(e.refId);
  if (b.status === 'confirmed' && b.payment?.txId === e.txnId) return;
  if (b.status !== 'pending_payment' || !b.payment) throw new HttpError(409, `The booking is ${b.status.replace('_', ' ')}: refund the online payment or rebook it by hand.`, 'not_pending');
  const marked = await mutateBooking(b.id, cur => {
    if (cur.status !== 'pending_payment' || !cur.payment) throw new HttpError(409, 'This booking is not waiting for a payment.', 'not_pending');
    return { ...cur, payment: { ...cur.payment, method: methodLabel(e.provider), txId: e.txnId.slice(0, 40), submittedAt: new Date().toISOString() } };
  });
  await verifyPayment(marked, siteOrigin());
};

onGatewayPaid('invoice', payInvoice);
onGatewayPaid('program', payProgram);
onGatewayPaid('booking', payBooking);
