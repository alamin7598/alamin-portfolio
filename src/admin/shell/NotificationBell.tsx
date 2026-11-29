import React, { useCallback, useEffect, useState } from 'react';
import { Bell, HandHeart, Handshake, ShoppingBag, UserPlus, Mic, MessageCircleQuestion, CalendarCheck, ClipboardList, CheckCheck, CircleDollarSign, FileCheck2, Gift, Loader2, MessageSquareQuote, RotateCcw, TriangleAlert, Wallet, type LucideIcon } from 'lucide-react';
import { adminApi } from '../api';
import { useT, type T } from '../i18n';
import { currencyOf, money } from '../../../shared/billing';
import { HoverMenu } from './HoverMenu';

/** One event from the server (api/_lib/notifications.ts). */
export type NoteKind = 'booking' | 'booking_payment' | 'lead' | 'review' | 'overdue' | 'payment' | 'quote_accepted' | 'assignment_overdue' | 'amc_renewal' | 'enquiry' | 'invitation' | 'question' | 'order' | 'order_payment' | 'course_enrolment' | 'course_payment' | 'fee_claim' | 'donation' | 'volunteer';
export type Note = { key: string; kind: NoteKind; name: string; ref: string; page: string; docId?: string; amount?: number; currency?: string; at: string; unread: boolean };
type Feed = { items: Note[]; unread: number };

const ICON: Record<NoteKind, [LucideIcon, string]> = {
  booking: [CalendarCheck, 'bg-purple-500/12 text-purple-600'],
  booking_payment: [Wallet, 'bg-amber-500/12 text-amber-600'],
  lead: [Gift, 'bg-sky-500/12 text-sky-600'],
  review: [MessageSquareQuote, 'bg-fuchsia-500/12 text-fuchsia-600'],
  overdue: [TriangleAlert, 'bg-rose-500/12 text-rose-600'],
  payment: [CircleDollarSign, 'bg-emerald-500/12 text-emerald-600'],
  quote_accepted: [FileCheck2, 'bg-emerald-500/12 text-emerald-600'],
  assignment_overdue: [ClipboardList, 'bg-rose-500/12 text-rose-600'],
  amc_renewal: [RotateCcw, 'bg-amber-500/12 text-amber-600'],
  enquiry: [UserPlus, 'bg-sky-500/12 text-sky-600'],
  invitation: [Mic, 'bg-indigo-500/12 text-indigo-600'],
  question: [MessageCircleQuestion, 'bg-teal-500/12 text-teal-600'],
  order: [ShoppingBag, 'bg-emerald-500/12 text-emerald-600'],
  order_payment: [Wallet, 'bg-amber-500/12 text-amber-600'],
  course_enrolment: [UserPlus, 'bg-purple-500/12 text-purple-600'],
  course_payment: [Wallet, 'bg-amber-500/12 text-amber-600'],
  fee_claim: [Wallet, 'bg-amber-500/12 text-amber-600'],
  donation: [HandHeart, 'bg-emerald-500/12 text-emerald-600'],
  volunteer: [Handshake, 'bg-orange-500/12 text-orange-600'],
};

const amountOf = (n: Note) => (n.amount !== undefined && n.currency ? money(n.amount, currencyOf(n.currency)) : '');
export const noteText = (n: Note, t: T) => {
  const v = { name: n.name || '—', ref: n.ref, amount: amountOf(n) };
  switch (n.kind) {
    case 'booking': return t('New booking from {name}', v);
    case 'booking_payment': return t('{name} sent a booking payment to check', v);
    case 'lead': return t('{name} downloaded the free guide', v);
    case 'review': return t('New review from {name} is waiting for approval', v);
    case 'overdue': return t('Invoice {ref} for {name} is overdue ({amount})', v);
    case 'payment': return t('Payment {ref} received from {name} ({amount})', v);
    case 'quote_accepted': return t('Quotation {ref} was accepted by {name}', v);
    case 'assignment_overdue': return t('Task "{ref}" for {name} is past its due date', v);
    case 'amc_renewal': return t('Maintenance plan {ref} for {name} is ending soon', v);
    case 'enquiry': return t('New enquiry from {name} ({ref})', v);
    case 'invitation': return t('{name} invited you to speak: {ref}', v);
    case 'question': return t('New question: {ref}', v);
    case 'order': return t('New order {ref} from {name} ({amount})', v);
    case 'order_payment': return t('{name} sent a payment for order {ref} to check', v);
    case 'course_enrolment': return t('{name} enrolled in the course {ref}', v);
    case 'course_payment': return t('{name} sent a course payment to check ({amount})', v);
    case 'fee_claim': return t('{name} says a fee is paid ({amount}): check it', v);
    case 'donation': return t('{name} sent a donation to check ({amount}, {ref})', v);
    case 'volunteer': return t('New volunteer: {name}', v);
  }
};

const LOCALE = { en: 'en-GB', bn: 'bn-BD-u-nu-latn', ar: 'ar-u-nu-latn' } as const;
/** "5 minutes ago"; a date-only event (a payment, an overdue invoice) shows its day. */
export const whenText = (iso: string, t: T) => {
  const loc = LOCALE[t.lang];
  if (iso.endsWith('T00:00:00.000Z')) return new Date(iso).toLocaleDateString(loc, { day: 'numeric', month: 'short', timeZone: 'UTC' });
  const sec = Math.round((Date.parse(iso) - Date.now()) / 1000);
  const rtf = new Intl.RelativeTimeFormat(loc, { numeric: 'auto' });
  const a = Math.abs(sec);
  if (a < 60) return rtf.format(0, 'second');
  if (a < 3600) return rtf.format(Math.round(sec / 60), 'minute');
  if (a < 86_400) return rtf.format(Math.round(sec / 3600), 'hour');
  if (a < 7 * 86_400) return rtf.format(Math.round(sec / 86_400), 'day');
  return new Date(iso).toLocaleDateString(loc, { day: 'numeric', month: 'short' });
};

/**
 * Top-bar bell: what happened in the last 30 days that needs a look. Checks every minute while the tab is visible
 * (and when it is opened or the tab comes back); "Mark all read" is stored on the server, so it holds on every device.
 */
export const NotificationBell = ({ show, onOpen, buttonClassName }: { show: (page: string) => boolean; onOpen: (n: Note) => void; buttonClassName: string }) => {
  const t = useT();
  const [feed, setFeed] = useState<Feed | null>(null);
  const [busy, setBusy] = useState(false);
  const load = useCallback(async () => {
    try { setFeed(await adminApi<Feed>('notifications')); } catch { /* offline: keep the last list */ }
  }, []);
  useEffect(() => {
    load();
    const id = window.setInterval(() => { if (document.visibilityState === 'visible') load(); }, 60_000);
    const vis = () => { if (document.visibilityState === 'visible') load(); };
    document.addEventListener('visibilitychange', vis);
    return () => { window.clearInterval(id); document.removeEventListener('visibilitychange', vis); };
  }, [load]);

  // Events of switched-off modules stay hidden (Settings → Profile & business → Modules).
  const items = (feed?.items || []).filter(n => show(n.page));
  const unread = items.filter(n => n.unread).length;
  const label = unread ? t('Notifications ({n} new)', { n: unread }) : t('Notifications');
  const markAll = async () => {
    setBusy(true);
    try { setFeed(await adminApi<Feed>('notifications_read', {})); } catch { /* try again later */ } finally { setBusy(false); }
  };

  return (
    <HoverMenu id="admin-bell" label={label} hover={false} onOpen={load} buttonClassName={`relative ${buttonClassName}`}
      panelClassName="w-[min(24rem,calc(100vw-1.5rem))] overflow-hidden rounded-2xl border border-a-line bg-a-surface-2 text-a-ink shadow-xl shadow-[#1b0b3a]/15"
      button={<>
        <Bell size={18} aria-hidden />
        {unread > 0 && <span className="absolute -end-0.5 -top-0.5 grid h-4 min-w-4 place-items-center rounded-full bg-rose-600 px-1 text-[0.6rem] font-extrabold leading-4 text-white tabular-nums ring-2 ring-[var(--a-page)]" data-testid="admin-bell-count">{unread > 9 ? '9+' : unread}</span>}
      </>}>
      {close => (
        <>
          <div className="flex items-center justify-between gap-2 border-b border-a-line px-4 py-3">
            <p className="font-display font-bold">{t('Notifications')}</p>
            {unread > 0 && (
              <button type="button" onClick={markAll} disabled={busy} className="inline-flex items-center gap-1 rounded-lg px-1.5 py-1 text-xs font-bold text-fuchsia-600 hover:bg-a-hover disabled:opacity-50">
                {busy ? <Loader2 size={13} className="animate-spin" /> : <CheckCheck size={14} aria-hidden />}{t('Mark all read')}
              </button>
            )}
          </div>
          {!feed ? <p className="px-4 py-8 text-center text-sm text-a-muted">{t('Loading…')}</p>
            : !items.length ? (
              <div className="px-4 py-9 text-center">
                <span className="mx-auto mb-2 grid h-11 w-11 place-items-center rounded-full bg-a-hover text-a-faint"><Bell size={20} /></span>
                <p className="text-sm font-semibold text-a-ink-2">{t('You are all caught up')}</p>
                <p className="mt-0.5 text-xs text-a-muted">{t('New bookings, leads, reviews and payments show up here.')}</p>
              </div>
            ) : (
              <ul className="max-h-[min(60vh,28rem)] divide-y divide-[var(--a-line)] overflow-y-auto">
                {items.map(n => {
                  const [Icon, tone] = ICON[n.kind];
                  return (
                    <li key={n.key}>
                      <button type="button" onClick={() => { close(); onOpen(n); }} data-unread={n.unread || undefined}
                        className={`flex w-full gap-3 px-4 py-3 text-start outline-none transition-colors hover:bg-a-hover focus-visible:bg-a-hover ${n.unread ? 'bg-fuchsia-500/[0.06]' : ''}`}>
                        <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl ${tone}`}><Icon size={17} aria-hidden /></span>
                        <span className="min-w-0 flex-1">
                          <span className="block text-sm leading-snug text-a-ink" dir="auto">{noteText(n, t)}</span>
                          <span className="text-xs text-a-muted">{whenText(n.at, t)}</span>
                        </span>
                        {n.unread && <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-fuchsia-600" aria-label={t('new')} />}
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
        </>
      )}
    </HoverMenu>
  );
};
