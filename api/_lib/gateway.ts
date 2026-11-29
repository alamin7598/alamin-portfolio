/**
 * Online payments (phase 3, owned by the connect area: api/_lib/connect). Other areas only use this contract:
 *
 *   if (gatewayOn(settings)) { const go = await startCheckout({ purpose: 'order', refId, amount, currency, title, customer, returnUrl });
 *                              if (go) → send the buyer to go.url }
 *   onGatewayPaid('order', async e => { … mark order e.refId paid (idempotent: the same e.txnId can arrive twice) … });
 *
 * While no provider is configured (env vars unset) gatewayOn is false and startCheckout returns null, so every flow
 * keeps its manual payment path (bKash/bank details and "I have paid" with owner verification).
 */
export type GatewayPurpose = 'invoice' | 'order' | 'donation' | 'program' | 'course' | 'booking';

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
};

export type PaidEvent = { purpose: GatewayPurpose; refId: string; amount: number; currency: string; provider: string; txnId: string; at: string };

const handlers = new Map<GatewayPurpose, (e: PaidEvent) => Promise<void>>();
/** Called once per purpose at module load; the gateway calls it after a verified payment. */
export const onGatewayPaid = (purpose: GatewayPurpose, fn: (e: PaidEvent) => Promise<void>) => { handlers.set(purpose, fn); };
export const gatewayHandler = (purpose: GatewayPurpose) => handlers.get(purpose);

/** Is an online payment provider set up (and switched on in Settings → Payments)? */
export const gatewayOn = (_settings?: unknown): boolean => false;
/** Starts a hosted checkout; null when no provider is set up. */
export const startCheckout = async (_input: CheckoutInput): Promise<{ url: string } | null> => null;
