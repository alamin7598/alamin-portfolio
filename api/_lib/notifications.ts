import { getDoc, listDocs, putDoc } from './store.js';
import { effective, loadSiteDoc } from './booking.js';
import { NOTE_KIND_EVENT, notifyOn } from '../../shared/controls.js';
import { listLeads } from './leads.js';
import { listIndex } from './billing.js';
import { teamNoteItems } from './team.js';
import { amcBellEvents } from './amc.js';
import type { Booking } from '../../shared/appointments.js';
import type { PendingReview } from '../../shared/reviews.js';
import { listEnquiries } from './tutoring/enquiries.js';
import { knowledgeBellItems } from './knowledge/items.js';
import { featureOn } from '../../shared/features.js';

/**
 * The dashboard bell (like the owner's other project): what happened lately that needs a look — new bookings,
 * booking payments to check, new leads, reviews waiting for approval, overdue invoices, payments received and
 * quotations a client accepted. Built from the records themselves; the only thing stored is what was already seen
 * (one small document, so "Mark all read" holds on every device).
 */
export type NoteKind = 'booking' | 'booking_payment' | 'lead' | 'review' | 'overdue' | 'payment' | 'quote_accepted' | 'assignment_overdue' | 'amc_renewal' | 'enquiry' | 'invitation' | 'question' | 'order' | 'order_payment' | 'course_enrolment' | 'course_payment' | 'fee_claim' | 'donation' | 'volunteer';
export type NoteItem = {
  key: string;
  kind: NoteKind;
  /** Person or client the event is about. */
  name: string;
  /** Document or receipt number, when there is one. */
  ref: string;
  /** Dashboard page that opens it (src/admin/Dashboard.tsx PageId). */
  page: string;
  /** Billing document to open on that page. */
  docId?: string;
  amount?: number;
  currency?: string;
  /** ISO time it happened (a date-only event uses the start of its day, UTC). */
  at: string;
};
export type Feed = { items: (NoteItem & { unread: boolean })[]; unread: number; seenAt: string };

/**
 * Events other modules add to the bell from their own files (e.g. the store's new orders, api/_lib/shop/index.ts).
 * Each gets the start of the window (ISO) and the time now; a source that fails is left out.
 */
export const BELL_SOURCES: ((since: string, now: number) => Promise<NoteItem[]>)[] = [];
/** Phase 2 and 3 areas add their own events here from their api/_lib/<area> files (read-only; one that fails is left out). */
export const NOTE_SOURCES: ((since: string, now: number) => Promise<NoteItem[]>)[] = [];
/** Community and other areas register sources that take a context object (registerNoteSource). */
export type NoteSource = (ctx: { now: number; since: string; today: string }) => Promise<NoteItem[]>;
const REGISTERED_SOURCES: NoteSource[] = [];
export const registerNoteSource = (fn: NoteSource) => { REGISTERED_SOURCES.push(fn); };

const SEEN = 'private/notifications-seen.json';
type SeenDoc = { seenAt: string; keys: string[] };
const DAYS = 30;
const PER_KIND = 12;
const MAX = 30;
const MAX_KEYS = 300;

/* ---------- bookings: read once, shared with search (a short cache keeps the minute poll cheap) ---------- */
let bookingCache: { at: number; list: Booking[] } | null = null;
const BOOKING_TTL = 45_000;
/** Every booking, without the side effects of listBookings (no meeting clean-up), read 8 at a time. */
export const readBookings = async (fresh = false): Promise<Booking[]> => {
  if (!fresh && bookingCache && Date.now() - bookingCache.at < BOOKING_TTL) return bookingCache.list;
  const names = (await listDocs('bookings/')).filter(n => n.endsWith('.json'));
  const out: Booking[] = [];
  for (let i = 0; i < names.length; i += 8) {
    const docs = await Promise.all(names.slice(i, i + 8).map(n => getDoc<Booking>(n).catch(() => null)));
    for (const d of docs) if (d?.data?.id) out.push(effective(d.data));
  }
  bookingCache = { at: Date.now(), list: out };
  return out;
};

/** Pending reviews without their photos. */
const readPendingReviews = async () => {
  const paths = await listDocs('reviews/pending/');
  const docs = await Promise.all(paths.map(p => getDoc<PendingReview>(p).catch(() => null)));
  return docs.filter(Boolean).map(d => ({ id: d!.data.id, name: d!.data.name, createdAt: d!.data.createdAt }));
};

const newest = (list: NoteItem[]) => list.sort((a, b) => b.at.localeCompare(a.at)).slice(0, PER_KIND);
const dayIso = (ymd: string) => `${ymd}T00:00:00.000Z`;
const valid = (iso: string) => !!iso && Number.isFinite(Date.parse(iso));

/** All recent events (not yet split into read / unread), newest first. */
export const collectEvents = async (now = Date.now(), fresh = false): Promise<NoteItem[]> => {
  const since = new Date(now - DAYS * 86_400_000).toISOString();
  const today = new Date(now).toISOString().slice(0, 10);
  const recent = (iso: string) => valid(iso) && iso >= since && iso <= new Date(now + 60_000).toISOString();
  const [bookings, leads, reviews, docs, amc, enquiries] = await Promise.all([
    readBookings(fresh).catch(() => [] as Booking[]),
    listLeads().catch(() => []),
    readPendingReviews().catch(() => []),
    listIndex().catch(() => []),
    amcBellEvents(today).catch(() => []),
    listEnquiries().catch(() => []),
  ]);
  const parts: NoteItem[][] = [];
  parts.push(newest(bookings.filter(b => recent(b.createdAt)).map(b => ({ key: `b:${b.id}`, kind: 'booking' as const, name: b.name, ref: '', page: 'appointments', at: b.createdAt }))));
  parts.push(newest(bookings.filter(b => b.status === 'pending_payment' && b.payment?.txId && !b.payment.verifiedAt && recent(b.payment.submittedAt))
    .map(b => ({ key: `bp:${b.id}:${b.payment!.txId}`, kind: 'booking_payment' as const, name: b.name, ref: b.payment!.amount || '', page: 'appointments', at: b.payment!.submittedAt }))));
  parts.push(newest(leads.filter(l => recent(l.createdAt)).map(l => ({ key: `l:${l.id}`, kind: 'lead' as const, name: l.name, ref: '', page: 'leads', at: l.createdAt }))));
  parts.push(newest(reviews.filter(r => recent(r.createdAt)).map(r => ({ key: `r:${r.id}`, kind: 'review' as const, name: r.name, ref: '', page: 'reviews', at: r.createdAt }))));
  // Overdue: from the day after the due date (an invoice stays in the list while it is unpaid, up to the window).
  parts.push(newest(docs.filter(d => d.kind === 'invoice' && (d.status === 'issued' || d.status === 'partially_paid') && d.dueDate && d.dueDate < today)
    .map(d => {
      const from = new Date(Date.parse(dayIso(d.dueDate!)) + 86_400_000).toISOString();
      return { key: `o:${d.id}:${d.dueDate}`, kind: 'overdue' as const, name: d.clientName, ref: d.number || '', page: 'invoices', docId: d.id, amount: d.total - d.paid, currency: d.currency, at: from < since ? since : from };
    })));
  parts.push(newest(docs.filter(d => d.kind === 'invoice' && d.status !== 'void').flatMap(d => (d.receiptList || [])
    .filter(p => p.amount > 0 && recent(dayIso(p.date)))
    .map(p => ({ key: `p:${d.id}:${p.number}`, kind: 'payment' as const, name: d.clientName, ref: p.number, page: 'invoices', docId: d.id, amount: p.amount, currency: d.currency, at: dayIso(p.date) })))));
  parts.push(newest(docs.filter(d => d.kind === 'quotation' && d.status === 'accepted' && recent(d.updatedAt))
    .map(d => ({ key: `q:${d.id}`, kind: 'quote_accepted' as const, name: d.clientName, ref: d.number || '', page: 'quotations', docId: d.id, at: d.updatedAt }))));
  // Team: tasks past their due date (api/_lib/team.ts)
  parts.push(newest(await teamNoteItems(today, since).catch(() => [])));
  // Services → AMC plans: a contract entered its renewal reminder window (api/_lib/amc.ts)
  parts.push(newest(amc.map(a => ({ key: `a:${a.id}:${a.endDate}`, kind: 'amc_renewal' as const, name: a.clientName, ref: `${a.number} · ${a.endDate}`, page: 'amc', at: dayIso(a.from) < since ? since : dayIso(a.from) }))));
  // Tutoring: a new enquiry (a trial class booked, a program registration, or one added by hand); `ref` says where from
  parts.push(newest(enquiries.filter(e => e.status === 'new' && recent(e.createdAt)).map(e => ({ key: `e:${e.id}`, kind: 'enquiry' as const, name: e.name, ref: e.sourceTitle || e.source, page: 'enquiries', at: e.createdAt }))));
  // Knowledge: a new invitation to speak, a new question from the website (api/_lib/knowledge/items.ts)
  const site = (await loadSiteDoc().catch(() => null))?.data.settings;
  parts.push(newest(await knowledgeBellItems(since, { events: featureOn(site, 'knowledge.events'), qa: featureOn(site, 'knowledge.qa') }).catch(() => [])));
  for (const src of BELL_SOURCES) parts.push(newest((await src(since, now).catch(() => [])).filter(i => recent(i.at))));
  for (const src of NOTE_SOURCES) parts.push(newest(await src(since, now).catch(() => [])));
  for (const src of REGISTERED_SOURCES) parts.push(newest((await src({ now, since, today }).catch(() => [] as NoteItem[])).filter(i => recent(i.at))));
  return parts.flat().sort((a, b) => b.at.localeCompare(a.at) || a.key.localeCompare(b.key)).slice(0, MAX);
};

const loadSeen = async (): Promise<SeenDoc> => {
  const d = (await getDoc<SeenDoc>(SEEN))?.data;
  return { seenAt: typeof d?.seenAt === 'string' ? d.seenAt : '', keys: Array.isArray(d?.keys) ? d!.keys.filter(k => typeof k === 'string') : [] };
};

/**
 * Pure: which items are unread. An item marked read (its key was in the list when "Mark all read" was pressed) stays
 * read; anything else is unread when it happened after that moment, or when it only has a date (a payment recorded
 * today after the bell was cleared still counts as new).
 */
export const splitUnread = (items: NoteItem[], seen: SeenDoc) => {
  const keys = new Set(seen.keys);
  const seenAt = seen.seenAt;
  const isNew = (i: NoteItem) => !keys.has(i.key) && (!seenAt || i.at > seenAt || i.at.endsWith('T00:00:00.000Z') && i.at.slice(0, 10) >= seenAt.slice(0, 10));
  return items.map(i => ({ ...i, unread: isNew(i) }));
};

/**
 * Settings → Notifications: events whose dashboard bell is switched off leave the feed. A kind without an event
 * (added by another area later) always shows.
 */
export const bellFilter = <T extends { kind: string }>(items: T[], settings: unknown): T[] =>
  items.filter(i => { const e = NOTE_KIND_EVENT[i.kind]; return !e || notifyOn(settings as { notify?: unknown }, e, 'bell'); });

export const notificationFeed = async (opts: { now?: number; fresh?: boolean } = {}): Promise<Feed> => {
  const [all, seen, site] = await Promise.all([collectEvents(opts.now, opts.fresh), loadSeen(), loadSiteDoc().catch(() => null)]);
  const items = bellFilter(all, site?.data.settings);
  const marked = splitUnread(items, seen);
  return { items: marked, unread: marked.filter(i => i.unread).length, seenAt: seen.seenAt };
};

/** "Mark all read": remember the moment and every event shown now. */
export const markAllRead = async (now = Date.now()) => {
  const [items, seen] = await Promise.all([collectEvents(now), loadSeen()]);
  const keys = [...new Set([...items.map(i => i.key), ...seen.keys])].slice(0, MAX_KEYS);
  await putDoc(SEEN, { seenAt: new Date(now).toISOString(), keys } satisfies SeenDoc);
};
