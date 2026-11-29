import { randomBytes } from 'node:crypto';
import { ConflictError, createDoc, getDoc, getDocForUpdate, putDoc } from './store.js';
import { HttpError, type Req } from './http.js';
import { loadConfig } from './billing.js';
import { loadSettings } from './booking.js';
import { audit } from './audit.js';
import { catalogCategories, computeTotals, itemCategory, type BillingConfig, type BillingDoc, type Line } from '../../shared/billing.js';
import { PROMO_SCOPES, dayIn, eligibleAmount, normaliseCode, promoDiscount, promoMatches, promoProblem, roundToWhole, type Promo, type PromoContext, type PromoProblem } from '../../shared/promo.js';

/**
 * Promo codes: one list (billing/promos.json, so the full backup carries it), changed with compare-and-set.
 * Uses are counted when a booking is made with a code (taken atomically, so two guests cannot both take the last
 * use) and when an invoice with a promo line is issued. Prices are always worked out here, never in the browser.
 */
const PATH = 'billing/promos.json';
type List = { promos: Promo[] };

const clean = (v: unknown, max: number) => String(v ?? '').replace(/[\u0000-\u001F\u007F]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
const ymd = (v: unknown) => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : undefined);
const ids = (v: unknown, max = 200) => [...new Set((Array.isArray(v) ? v : []).map(x => clean(x, 40).replace(/[^\w-]/g, '')).filter(Boolean))].slice(0, max);

const update = async (fn: (cur: Promo[]) => Promo[]): Promise<Promo[]> => {
  for (let attempt = 0; attempt < 8; attempt++) {
    const cur = await getDocForUpdate<List>(PATH);
    const next = fn(cur?.data.promos || []);
    try {
      if (cur) await putDoc(PATH, { promos: next }, { ifMatch: cur.etag });
      else await createDoc(PATH, { promos: next });
      return next;
    } catch (e) {
      if (e instanceof ConflictError) { await new Promise(r => setTimeout(r, 30 + Math.random() * 100)); continue; }
      throw e;
    }
  }
  throw new HttpError(409, 'Busy, please try again.', 'busy');
};

export const listPromos = async (): Promise<Promo[]> => (await getDoc<List>(PATH))?.data.promos || [];
const findPromo = async (code: string) => (await listPromos()).find(p => p.code === code) || null;

/** Today in the owner's timezone (Settings → Bookings), the calendar the date window uses. */
export const ownerToday = async () => dayIn((await loadSettings().catch(() => null))?.timezone || 'Asia/Dhaka');

/* ------------------------------------------------------------------ dashboard */

export const savePromo = async (req: Req | null, body: any): Promise<Promo> => {
  const cfg = await loadConfig();
  const codes = cfg.currencies.map(c => c.code);
  const code = normaliseCode(body?.code);
  if (!code) throw new HttpError(400, 'Use 3–32 letters, digits or dashes for the code.', 'bad_code');
  const kind = body?.kind === 'fixed' ? 'fixed' : 'percent';
  const percent = Math.round(Number(body?.percent) * 100) / 100;
  if (kind === 'percent' && !(percent >= 1 && percent <= 100)) throw new HttpError(400, 'The percent must be between 1 and 100.', 'bad_value');
  const amounts: Record<string, number> = {};
  if (kind === 'fixed') for (const c of codes) { const v = Math.round(Number(body?.amounts?.[c])); if (Number.isFinite(v) && v > 0) amounts[c] = Math.min(v, 1e13); }
  if (kind === 'fixed' && !Object.keys(amounts).length) throw new HttpError(400, 'Enter the amount off in at least one currency.', 'bad_value');
  const validFrom = ymd(body?.validFrom), validTo = ymd(body?.validTo);
  if (validFrom && validTo && validFrom > validTo) throw new HttpError(400, 'The end date is before the start date.', 'bad_dates');
  const max = Math.round(Number(body?.maxUses));
  const scope = PROMO_SCOPES.includes(body?.scope) ? body.scope : 'all';
  const categoryIds = scope === 'categories' ? ids(body?.categoryIds) : undefined;
  const itemIds = scope === 'items' ? ids(body?.itemIds, 300) : undefined;
  if (scope === 'categories' && !categoryIds!.length) throw new HttpError(400, 'Choose at least one category.', 'bad_scope');
  if (scope === 'items' && !itemIds!.length) throw new HttpError(400, 'Choose at least one item.', 'bad_scope');
  const label = { en: clean(body?.label?.en, 60), bn: clean(body?.label?.bn, 60) || undefined, ar: clean(body?.label?.ar, 60) || undefined };
  const id = typeof body?.id === 'string' && /^[a-f0-9]{12,32}$/.test(body.id) ? body.id : '';
  let saved: Promo | null = null;
  let before: Promo | null = null;
  await update(list => {
    const old = id ? list.find(p => p.id === id) || null : null;
    if (id && !old) throw new HttpError(404, 'Promo code not found', 'not_found');
    if (list.some(p => p.code === code && p.id !== old?.id)) throw new HttpError(409, 'A promo code with this name already exists.', 'duplicate');
    const now = new Date().toISOString();
    before = old;
    saved = {
      id: old?.id || randomBytes(8).toString('hex'), code, kind,
      percent: kind === 'percent' ? percent : undefined, amounts: kind === 'fixed' ? amounts : undefined,
      validFrom, validTo, maxUses: Number.isFinite(max) && max > 0 ? Math.min(max, 1_000_000) : undefined,
      used: old?.used || 0, scope, categoryIds, itemIds, typeIds: scope === 'bookings' ? ids(body?.typeIds, 40) : undefined,
      label: label.en || label.bn || label.ar ? { ...label, en: label.en || code } : undefined,
      note: clean(body?.note, 300) || undefined, active: body?.active !== false,
      createdAt: old?.createdAt || now, updatedAt: now, given: old?.given, bookings: old?.bookings, invoices: old?.invoices,
    };
    return old ? list.map(p => (p.id === old.id ? saved! : p)) : [saved!, ...list].slice(0, 500);
  });
  const s = saved as unknown as Promo;
  await audit(req, before ? 'promo.update' : 'promo.create', { entity: 'promo', id: s.id, summary: s.code, before: before ?? undefined, after: s });
  return s;
};

export const deletePromo = async (req: Req | null, id: unknown) => {
  let gone: Promo | null = null;
  await update(list => { gone = list.find(p => p.id === id) || null; if (!gone) throw new HttpError(404, 'Promo code not found', 'not_found'); return list.filter(p => p.id !== id); });
  const g = gone as unknown as Promo;
  await audit(req, 'promo.delete', { entity: 'promo', id: g.id, summary: g.code, before: g });
};

/* ------------------------------------------------------------------ checking */

export type PromoCheck = { valid: boolean; problem?: PromoProblem | 'notFound'; promo?: Promo; discount: number; label: string };

const labelOf = (p: Promo, lang: 'en' | 'bn' | 'ar' = 'en') => (lang !== 'en' && p.label?.[lang]?.trim()) || p.label?.en?.trim() || p.code;

/**
 * Can this code be used here, and how much does it take off (minor units)? Nothing is counted.
 * Landing pages pass { kind: 'landing' }; bookings their session type and price; invoices their priced lines.
 */
export const validatePromo = async (code: unknown, ctx: PromoContext, opts: { lang?: 'en' | 'bn' | 'ar'; today?: string } = {}): Promise<PromoCheck> => {
  const c = normaliseCode(code);
  const p = c ? await findPromo(c) : null;
  if (!p) return { valid: false, problem: 'notFound', discount: 0, label: '' };
  const today = opts.today || (await ownerToday());
  const problem = promoProblem(p, ctx, today);
  if (problem) return { valid: false, problem, promo: p, discount: 0, label: labelOf(p, opts.lang) };
  const eligible = eligibleAmount(p, ctx);
  let discount = ctx.kind === 'landing' ? 0 : promoDiscount(p, eligible, ctx.currency);
  if (ctx.kind === 'booking') discount = roundToWhole(discount, eligible);
  return { valid: true, promo: p, discount, label: labelOf(p, opts.lang) };
};

/** Booking prices are whole taka in Settings → Bookings; the code's maths runs in poisha. */
const bookingContext = async (typeId: string) => {
  const s = await loadSettings();
  const type = s.types.find(t => t.id === typeId && t.active);
  return type ? { type, ctx: { kind: 'booking' as const, typeId: type.id, amount: Math.max(0, Math.round(type.price)) * 100, currency: 'BDT' } } : null;
};

/**
 * The public check for landing pages and the booking form: only whether it works, its label and what it takes
 * off. Never lists codes, use counts or notes.
 */
export const publicPromoCheck = async (code: unknown, typeId: unknown, lang: unknown) => {
  const l = lang === 'bn' || lang === 'ar' ? lang : 'en';
  const b = typeof typeId === 'string' && typeId ? await bookingContext(typeId) : null;
  if (typeof typeId === 'string' && typeId && (!b || !b.ctx.amount)) return { valid: false, label: '', discount: null };
  const r = await validatePromo(code, b ? b.ctx : { kind: 'landing' }, { lang: l });
  if (!r.valid || !r.promo) return { valid: false, label: '', discount: null };
  const p = r.promo;
  const base = p.kind === 'percent' ? { kind: 'percent' as const, percent: p.percent } : { kind: 'fixed' as const, amounts: p.amounts };
  return { valid: true, label: r.label, discount: b ? { ...base, currency: 'BDT', price: b.ctx.amount, off: r.discount, total: b.ctx.amount - r.discount } : base };
};

/**
 * Takes one use of a code for a booking (compare-and-set: checked again on the latest copy, so the last use cannot
 * be taken twice). Returns the money off in poisha. Throws a 400 the guest can read when the code cannot be used.
 */
export const takePromoForBooking = async (code: unknown, typeId: string, amount: number): Promise<{ code: string; off: number }> =>
  takePromo(code, { kind: 'booking', typeId, amount, currency: 'BDT' }, 'bookings', 'session');

/**
 * Takes one use of a code (compare-and-set on the latest copy, so the last use cannot be taken twice) and counts
 * what it gives under `field`. Returns the money off (minor units of the context's currency). Bookings round to
 * whole taka. Throws a 400 the guest can read when the code cannot be used. Give it back with releasePromo.
 */
export const takePromo = async (code: unknown, ctx: Exclude<PromoContext, { kind: 'landing' }>, field: 'bookings' | 'invoices', what = 'item'): Promise<{ code: string; off: number }> => {
  const c = normaliseCode(code);
  if (!c) throw new HttpError(400, 'This promo code is not valid.', 'bad_promo');
  const today = await ownerToday();
  let off = 0;
  await update(list => {
    const p = list.find(x => x.code === c);
    const problem = p ? promoProblem(p, ctx, today) : 'notFound';
    if (problem) throw new HttpError(400, problem === 'expired' ? 'This promo code has expired.' : problem === 'usedUp' ? 'This promo code has been used up.' : problem === 'scope' || problem === 'nothing' || problem === 'currency' ? `This promo code does not apply to this ${what}.` : 'This promo code is not valid.', 'bad_promo');
    off = promoDiscount(p!, eligibleAmount(p!, ctx), ctx.currency);
    if (ctx.kind === 'booking') off = roundToWhole(off, ctx.amount);
    return list.map(x => (x.code === c ? { ...x, used: x.used + 1, [field]: (x[field] || 0) + 1, given: { ...(x.given || {}), [ctx.currency]: (x.given?.[ctx.currency] || 0) + off } } : x));
  });
  return { code: c, off };
};

/** Gives a use back (the booking it was taken for could not be made). */
export const releasePromo = async (code: string, off: number, currency = 'BDT', field: 'bookings' | 'invoices' = 'bookings') => {
  await update(list => list.map(x => (x.code === code ? { ...x, used: Math.max(0, x.used - 1), [field]: Math.max(0, (x[field] || 0) - 1), given: { ...(x.given || {}), [currency]: Math.max(0, (x.given?.[currency] || 0) - off) } } : x)));
};

/**
 * An invoice with promo lines was issued: count each code once (never blocks the invoice). Callers whose code was
 * already taken when the discount was granted (a program registration, takePromo) do not call this for its receipt.
 */
export const countInvoicePromos = async (d: BillingDoc) => {
  if (d.kind !== 'invoice') return;
  const t = computeTotals(d);
  const lines = d.lines.map((l, i) => ({ l, amount: t.lines[i]?.amount || 0 })).filter(x => x.l.promo);
  for (const { l, amount } of lines) {
    await update(list => list.map(x => (x.code === l.promo ? { ...x, used: x.used + 1, invoices: (x.invoices || 0) + 1, given: { ...(x.given || {}), [d.currency]: (x.given?.[d.currency] || 0) + Math.abs(amount) } } : x)))
      .catch(e => console.error('promo count failed:', e?.message));
  }
};

/* ------------------------------------------------------------------ invoices */

/** The priced lines of a document as the code sees them: amount in the document's currency, item and category. */
const invoiceContext = (doc: Pick<BillingDoc, 'currency' | 'fx' | 'lines' | 'discount' | 'tax' | 'payments' | 'packages' | 'chosenPackage' | 'addons'>, cfg: BillingConfig, opts: { all?: boolean } = {}): PromoContext => {
  const cats = catalogCategories(cfg);
  const t = computeTotals({ ...doc, payments: [] }, cfg.currencies);
  return {
    kind: 'invoice', currency: doc.currency,
    // all: every item line, also other packages' lines and add-ons not chosen yet (which lines the code may apply to)
    lines: doc.lines.map((l, i) => ({ l, c: t.lines[i] })).filter(x => !x.l.promo && (opts.all || (x.c?.included && x.c.ok))).map(({ l, c }) => {
      const item = l.catalogId ? cfg.catalog.find(it => it.id === l.catalogId) : undefined;
      const cat = item ? itemCategory(item, cats) : l.category ? cats.find(k => k.name.en === l.category) : undefined;
      return { lineId: l.id, catalogId: l.catalogId, categoryId: cat?.id, amount: c?.amount || 0 };
    }),
  };
};

/**
 * Dashboard → invoice or quotation editor → "Promo code": the discount line for the document as it is now
 * (one line per code; a code already on it is replaced). The owner can remove the line like any other.
 */
export const promoLineFor = async (body: any): Promise<{ line: Line; discount: number; label: string }> => {
  const cfg = await loadConfig();
  const doc = body?.doc || {};
  const currency = cfg.currencies.some(c => c.code === doc.currency) ? doc.currency : cfg.defaultCurrency;
  const lines: Line[] = (Array.isArray(doc.lines) ? doc.lines : []).slice(0, 100).map((l: any) => ({
    id: clean(l?.id, 24), title: clean(l?.title, 200), qty: Number(l?.qty) || 0, price: Math.round(Number(l?.price) || 0),
    priceCurrency: typeof l?.priceCurrency === 'string' ? l.priceCurrency : undefined, cardPurchase: !!l?.cardPurchase,
    optional: !!l?.optional, catalogId: typeof l?.catalogId === 'string' ? l.catalogId : undefined, category: typeof l?.category === 'string' ? l.category : undefined,
    promo: typeof l?.promo === 'string' ? l.promo : undefined,
  }));
  const fx = doc.fx && typeof doc.fx === 'object' ? { rates: { ...cfg.fx.rates, ...(doc.fx.rates || {}) }, cardFeePct: Number(doc.fx.cardFeePct) || 0 } : cfg.fx;
  const code = normaliseCode(body?.code);
  const base = { currency, fx, lines: lines.filter(l => l.promo !== code), discount: { type: 'amount' as const, value: 0 }, tax: { rate: 0, label: '' }, payments: [], packages: doc.packages, chosenPackage: doc.chosenPackage, addons: doc.addons };
  const ctx = invoiceContext(base, cfg);
  const r = await validatePromo(code, ctx);
  if (!r.valid || !r.promo) {
    const why: Record<string, string> = {
      notFound: 'No promo code with this name.', inactive: 'This promo code is switched off.', notStarted: 'This promo code has not started yet.',
      expired: 'This promo code has expired.', usedUp: 'This promo code has been used up.', scope: 'This promo code does not apply to these items.',
      currency: 'This promo code has no amount in this currency.', nothing: 'Add the items first, then the promo code.',
    };
    throw new HttpError(400, why[r.problem || 'notFound'] || 'This promo code is not valid.', 'bad_promo');
  }
  const p = r.promo;
  const pct = p.kind === 'percent' ? ` (${p.percent}%)` : '';
  return {
    line: {
      id: randomBytes(4).toString('hex'), title: `Promo ${p.code}${pct}${p.label?.en && p.label.en !== p.code ? ` · ${p.label.en}` : ''}`.slice(0, 200),
      // Bangla and Arabic documents print the line in their own language
      titleAlt: doc.alt === 'bn' ? `প্রোমো কোড ${p.code}${pct}${p.label?.bn ? ` · ${p.label.bn}` : ''}`.slice(0, 200) : doc.alt === 'ar' ? `رمز الخصم ${p.code}${pct}${p.label?.ar ? ` · ${p.label.ar}` : ''}`.slice(0, 200) : undefined,
      qty: 1, price: -r.discount, priceCurrency: currency, promo: p.code,
      // How to work it out again when the client picks another package or other add-ons on a quotation
      promoCalc: {
        kind: p.kind, percent: p.kind === 'percent' ? p.percent : undefined, amount: p.kind === 'fixed' ? Math.round(p.amounts?.[currency] || 0) : undefined,
        lineIds: (() => { const all = invoiceContext(base, cfg, { all: true }); return all.kind === 'invoice' ? all.lines.filter(l => promoMatches(p, l) && l.lineId).map(l => l.lineId!) : []; })(),
      },
    },
    discount: r.discount, label: r.label,
  };
};

/** Dashboard → Promo codes: the codes, today's date, and what a code can apply to (categories, items, session types). */
export const promoListData = async () => {
  const [promos, cfg, settings, today] = await Promise.all([listPromos(), loadConfig(), loadSettings(), ownerToday()]);
  return {
    promos, today,
    currencies: cfg.currencies.map(c => c.code),
    categories: catalogCategories(cfg),
    items: cfg.catalog.map(it => ({ id: it.id, title: it.title, titleAlt: it.titleAlt, titleAr: it.titleAr, categoryId: itemCategory(it, catalogCategories(cfg))?.id, active: it.active })),
    types: settings.types.map(t => ({ id: t.id, title: t.title, price: t.price, active: t.active })),
  };
};
