/**
 * Promo codes: pure rules shared by the API, the dashboard and the public site.
 *
 * A code takes a percent or a fixed amount (set per currency) off. It can apply to everything, to some catalog
 * categories, to some catalog items, or to bookings (all session types or some). Codes have a date window, a use
 * limit and an on/off switch. Amounts are minor units (poisha, cents) like the rest of billing.
 * The server always works the price out itself; what a browser sends is never trusted.
 */

export type PromoScope = 'all' | 'categories' | 'items' | 'bookings';
export const PROMO_SCOPES: PromoScope[] = ['all', 'categories', 'items', 'bookings'];
export type PromoKind = 'percent' | 'fixed';

export type Promo = {
  id: string;
  /** Upper case, letters, digits and dashes: SUMMER10, EID-2026. */
  code: string;
  kind: PromoKind;
  /** Percent off (1–100) when kind is 'percent'. */
  percent?: number;
  /** Amount off per currency in minor units when kind is 'fixed' (a currency without an amount cannot use it). */
  amounts?: Record<string, number>;
  /** First and last day it works (YYYY-MM-DD, the owner's calendar), both optional. */
  validFrom?: string;
  validTo?: string;
  /** How many times it can be used (empty = no limit). */
  maxUses?: number;
  /** Times used: bookings made with it and invoices issued with it. */
  used: number;
  scope: PromoScope;
  /** scope 'categories': catalog category ids. */
  categoryIds?: string[];
  /** scope 'items': catalog item ids. */
  itemIds?: string[];
  /** scope 'bookings': session type ids (empty = every paid session). Scope 'all' also covers bookings. */
  typeIds?: string[];
  /** Shown to visitors next to the price (e.g. "Eid offer"); the code is shown when it is empty. */
  label?: { en: string; bn?: string; ar?: string };
  /** Only for you. */
  note?: string;
  active: boolean;
  createdAt: string;
  updatedAt: string;
  /** Money taken off so far, per currency (minor units). */
  given?: Record<string, number>;
  bookings?: number;
  invoices?: number;
};

export const CODE_RE = /^[A-Z0-9][A-Z0-9-]{2,31}$/;
/** "  eid-10 " → "EID-10"; null when it cannot be a code. */
export const normaliseCode = (v: unknown): string | null => {
  if (typeof v !== 'string') return null;
  const c = v.trim().toUpperCase();
  return CODE_RE.test(c) ? c : null;
};
/** The link parameter a landing page or an ad uses: https://site/?promo=EID-10 */
export const PROMO_PARAM = 'promo';

/** What a code is being used for. Amounts are minor units of `currency`. */
export type PromoContext =
  | { kind: 'booking'; typeId: string; amount: number; currency: string }
  | { kind: 'invoice'; currency: string; lines: { catalogId?: string; categoryId?: string; amount: number }[] }
  /** A landing page asking only whether the code works (no price yet). */
  | { kind: 'landing'; currency?: string };

export type PromoProblem = 'inactive' | 'notStarted' | 'expired' | 'usedUp' | 'scope' | 'currency' | 'nothing';

/** Why a code cannot be used now (null = it can). `today` is YYYY-MM-DD in the owner's timezone. */
export const promoProblem = (p: Promo, ctx: PromoContext, today: string): PromoProblem | null => {
  if (!p.active) return 'inactive';
  if (p.validFrom && today < p.validFrom) return 'notStarted';
  if (p.validTo && today > p.validTo) return 'expired';
  if (p.maxUses && p.used >= p.maxUses) return 'usedUp';
  if (ctx.kind === 'landing') return null;
  if (ctx.kind === 'booking' && p.scope !== 'all' && p.scope !== 'bookings') return 'scope';
  if (ctx.kind === 'booking' && p.scope === 'bookings' && p.typeIds?.length && !p.typeIds.includes(ctx.typeId)) return 'scope';
  if (ctx.kind === 'invoice' && p.scope === 'bookings') return 'scope';
  if (p.kind === 'fixed' && !(p.amounts?.[ctx.currency]! > 0)) return 'currency';
  if (eligibleAmount(p, ctx) <= 0) return ctx.kind === 'invoice' && p.scope !== 'all' ? 'scope' : 'nothing';
  return null;
};

/** The part of the price the code applies to (minor units). */
export const eligibleAmount = (p: Pick<Promo, 'scope' | 'categoryIds' | 'itemIds'>, ctx: PromoContext): number => {
  if (ctx.kind === 'landing') return 0;
  if (ctx.kind === 'booking') return Math.max(0, ctx.amount);
  const match = (l: { catalogId?: string; categoryId?: string }) =>
    p.scope === 'all' || (p.scope === 'categories' && !!l.categoryId && !!p.categoryIds?.includes(l.categoryId)) || (p.scope === 'items' && !!l.catalogId && !!p.itemIds?.includes(l.catalogId));
  return Math.max(0, ctx.lines.filter(match).reduce((s, l) => s + l.amount, 0));
};

/** Money off (minor units): a percent of what it applies to, or the fixed amount, never more than that. */
export const promoDiscount = (p: Pick<Promo, 'kind' | 'percent' | 'amounts'>, eligible: number, currency: string): number => {
  if (eligible <= 0) return 0;
  const off = p.kind === 'percent' ? Math.round((eligible * Math.min(100, Math.max(0, Number(p.percent) || 0))) / 100) : Math.round(p.amounts?.[currency] || 0);
  return Math.max(0, Math.min(eligible, off));
};

/** Booking prices are whole taka: the discount is rounded to whole units (never more than the price). */
export const roundToWhole = (minor: number, eligible: number, decimals = 2) => {
  const unit = 10 ** decimals;
  return Math.min(eligible, Math.round(minor / unit) * unit);
};

/** "10%" or "BDT 500 · USD 5" (the words around it come from the page's language). */
export const promoValueText = (p: Pick<Promo, 'kind' | 'percent' | 'amounts'>, fmt: (minor: number, code: string) => string) =>
  p.kind === 'percent' ? `${Number(p.percent) || 0}%` : Object.entries(p.amounts || {}).filter(([, v]) => v > 0).map(([c, v]) => fmt(v, c)).join(' · ');

/** Status for the dashboard list: live, or why not. */
export const promoState = (p: Promo, today: string): 'live' | Exclude<PromoProblem, 'scope' | 'currency' | 'nothing'> => {
  const pr = promoProblem(p, { kind: 'landing' }, today);
  return pr === null || pr === 'scope' || pr === 'currency' || pr === 'nothing' ? 'live' : pr;
};

/** YYYY-MM-DD in a timezone (the owner's calendar day). */
export const dayIn = (tz: string, at = Date.now()) => {
  try {
    return new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(at));
  } catch { return new Date(at).toISOString().slice(0, 10); }
};
