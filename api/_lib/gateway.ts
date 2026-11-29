/**
 * Online payments (phase 3, owned by the connect area: api/_lib/connect). Other areas only use this contract:
 *
 *   if (gatewayOn(settings, 'order')) { const go = await startCheckout({ purpose: 'order', refId, amount, currency, title, customer, returnUrl });
 *                                       if (go) → send the buyer to go.url }
 *   onGatewayPaid('order', async e => { … mark order e.refId paid (idempotent: the same e.txnId can arrive twice) … });
 *
 * Online payment is an addition: every flow keeps its manual payment path (the methods and Bangla QR from
 * Settings → Payments, "I have paid" with owner verification) and shows "Pay online" next to it.
 * While no provider is configured (env vars unset) or the owner has not switched it on in Settings → Payments,
 * gatewayOn is false and startCheckout returns null.
 *
 * Providers: SSLCommerz for taka (cards, bKash, Nagad, Rocket) and Stripe Checkout for other currencies, with the
 * owner's override; see api/_lib/connect/providers.ts. The handler runs once per paid checkout, only after the
 * provider confirmed the payment server to server (api/_lib/connect/payments.ts settle/apply).
 */
import { gatewayOnImpl, startCheckoutImpl } from './connect/payments.js';
import type { GatewayPurpose } from './connect/registry.js';

export { onGatewayPaid, gatewayHandler } from './connect/registry.js';
export type { GatewayPurpose, PaidEvent } from './connect/registry.js';

export type CheckoutInput = {
  purpose: GatewayPurpose;
  /** The id of the thing being paid (order id, invoice id, …), handed back in PaidEvent.refId. */
  refId: string;
  /** In the currency's main unit (taka, dollars), e.g. 1500.5. */
  amount: number;
  currency: string;
  title: string;
  customer: { name?: string; email?: string; phone?: string };
  /** Where the buyer lands after paying or cancelling (absolute URL on this site). */
  returnUrl: string;
  /** Optional: the language of the payment result page (default English). */
  lang?: 'en' | 'bn' | 'ar';
};

/** Is an online payment provider set up (and switched on in Settings → Payments, for this purpose when given)? */
export const gatewayOn = (settings?: unknown, purpose?: GatewayPurpose): boolean => gatewayOnImpl(settings, purpose);
/** Starts a hosted checkout; null when no provider is set up or online payment is off for this purpose. */
export const startCheckout = async (input: CheckoutInput): Promise<{ url: string } | null> => {
  const go = await startCheckoutImpl(input);
  return go ? { url: go.url } : null;
};
