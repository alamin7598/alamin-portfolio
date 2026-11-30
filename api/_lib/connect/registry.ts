/**
 * Who handles a verified payment of each purpose (re-exported by api/_lib/gateway.ts as onGatewayPaid / gatewayHandler).
 * Kept on its own so the gateway and the payment records can both use it without importing each other.
 */
export type GatewayPurpose = 'invoice' | 'order' | 'donation' | 'program' | 'course' | 'booking';
export type PaidEvent = { purpose: GatewayPurpose; refId: string; amount: number; currency: string; provider: string; txnId: string; at: string };

const handlers = new Map<GatewayPurpose, (e: PaidEvent) => Promise<void>>();
/** Called once per purpose at module load; the gateway calls it after a verified payment. */
export const onGatewayPaid = (purpose: GatewayPurpose, fn: (e: PaidEvent) => Promise<void>) => { handlers.set(purpose, fn); };
export const gatewayHandler = (purpose: GatewayPurpose) => handlers.get(purpose);
