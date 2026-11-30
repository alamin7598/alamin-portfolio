import { currencyOf, money as fmtMoney } from '../../../shared/billing';
import { dateLocale, type T } from '../i18n';
import type { OrderStatus, Tri } from '../../../shared/shop';

/** Shared bits of the store's dashboard pages. */
export type Flash = (k: 'ok' | 'err', t: string) => void;

export const money = (minor: number, code: string) => fmtMoney(minor, currencyOf(code));
export const tx3 = (b: Partial<Tri> | undefined, l: 'en' | 'bn' | 'ar') => (b ? (b[l] || '').trim() || b.en || b.bn || b.ar || '' : '');
export const fmtWhen = (iso: string) => {
  if (!iso) return '—';
  try { return new Intl.DateTimeFormat(dateLocale(), { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' }).format(new Date(iso)); } catch { return iso; }
};

export const statusLabel = (s: OrderStatus, t: T) => ({
  pending_payment: t('Waiting for payment'), paid: t('Paid'), processing: t('Processing'), shipped: t('Shipped'),
  delivered: t('Delivered'), cancelled: t('Cancelled'), refunded: t('Refunded'),
}[s]);
export const statusTone = (s: OrderStatus): 'slate' | 'green' | 'red' | 'amber' | 'fuchsia' =>
  s === 'pending_payment' ? 'amber' : s === 'cancelled' || s === 'refunded' ? 'red' : s === 'delivered' ? 'green' : 'fuchsia';
export const payModeLabel = (m: string, t: T) => (m === 'cod' ? t('Cash on delivery') : m === 'gateway' ? t('Online payment') : m === 'free' ? t('Free') : t('Manual payment'));

/** Text that is safe inside HTML (the packing slip is built from order data). */
export const escHtml = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
