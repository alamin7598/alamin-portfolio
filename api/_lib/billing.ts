import { randomBytes, timingSafeEqual } from 'node:crypto';
import { ConflictError, createDoc, deleteDoc, getDoc, getDocForUpdate, listDocs, putDoc } from './store.js';
import { HttpError } from './http.js';
import { loadSiteDoc, normalizeSettings } from './booking.js';
import { mergeContent } from '../../src/data/content.js';
import { loadIntegrations } from './integrations.js';
import { sendMail } from './mail.js';
import { queueWhatsApp } from './whatsapp.js';
import { ownerAlertOn } from './notify.js';
import {
  DEFAULT_BILLING, DEFAULT_CURRENCIES, DEFAULT_REMINDERS, normKind, activePackage, catalogCategories, itemCategory, type CatalogCategory, altOfPrint, amountsLocked, defaultTerms as defaultTermsFor, isPrintLang, primaryLang, printOf, secondLang, type PrintLang, computeTotals, currencyOf, lineIncluded, money, formatDocNumber, mergeBilling, paymentStatus,
  type BillingConfig, type BillingDoc, type CatalogItem, type Pkg, type Stage, type Currency, type Line, type NumberScope, type Party, type PromoCalc, type Payment, type ReminderSettings,
} from '../../shared/billing.js';
import { repricePromoLines } from '../../shared/promo.js';
import { featureOn } from '../../shared/features.js';
import { linkedCatalog } from '../../shared/services.js';

/**
 * Billing storage. Every document is its own record (billing/docs/<id>.json); a small index keeps the
 * list fast, clients live in one list, and numbers come from a counter updated with compare-and-set,
 * so two tabs can never give out the same number. Numbers are only given when a document is issued.
 */
const CONFIG = 'billing/config.json';
const CLIENTS = 'billing/clients.json';
const INDEX = 'billing/index.json';
const COUNTERS = 'billing/counters.json';
const docPath = (id: string) => `billing/docs/${id}.json`;
const validId = (id: unknown): id is string => typeof id === 'string' && /^[a-f0-9]{16,32}$/.test(id);
const newId = () => randomBytes(10).toString('hex');
const today = () => new Date().toISOString().slice(0, 10);
const addDays = (ymd: string, n: number) => new Date(Date.parse(`${ymd}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

/* ------------------------------------------------------------------ helpers */

const clean = (v: unknown, max: number, lines = false) => {
  let t = String(v ?? '').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '');
  t = lines ? t.replace(/\r\n?/g, '\n') : t.replace(/\s+/g, ' ');
  return t.trim().slice(0, max);
};
const num = (v: unknown, min: number, max: number, d = 0) => { const n = Number(v); return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : d; };
const int = (v: unknown, min: number, max: number, d = 0) => Math.round(num(v, min, max, d));
const ymd = (v: unknown) => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null);
const url = (v: unknown) => { const s = clean(v, 500); return /^(https:\/\/|\/api\/gallery\?id=[a-f0-9]+$)/.test(s) ? s : ''; };

/** Compare-and-set update with retries (same pattern as the rest of the store). */
const update = async <T>(path: string, fallback: T, fn: (cur: T) => T): Promise<T> => {
  for (let attempt = 0; attempt < 8; attempt++) {
    const cur = await getDocForUpdate<T>(path);
    const next = fn(cur ? cur.data : fallback);
    try {
      if (cur) await putDoc(path, next, { ifMatch: cur.etag });
      else await createDoc(path, next);
      return next;
    } catch (e) {
      if (e instanceof ConflictError) { await new Promise(r => setTimeout(r, 40 + Math.random() * 120)); continue; }
      throw e;
    }
  }
  throw new HttpError(409, 'Busy, please try again.', 'busy');
};

/* ------------------------------------------------------------------ settings */

export const loadConfig = async (): Promise<BillingConfig> => {
  const cfg = mergeBilling((await getDoc<Partial<BillingConfig>>(CONFIG))?.data);
  const c = cfg.company;
  // One source (Settings → Profile & business, Branding, Payments): documents take the site's contact details,
  // its logo when billing has none of its own, and the payment accounts marked for invoices.
  const site = (await loadSiteDoc().catch(() => null))?.data;
  const s = site?.settings || {};
  cfg.company = { ...c, phone: s.phone || c.phone || '', email: s.email || c.email || '', address: s.address || c.address || '', website: s.website || c.website || '' };
  const brand = site?.content?.branding;
  // Kept apart from company.logo, so saving billing settings never turns the Branding logo into an override.
  cfg.brandLogo = brand?.mark === 'logo' && typeof brand.logo === 'string' && brand.logo ? brand.logo : undefined;
  cfg.accounts = (site?.appointments?.payment?.methods || [])
    .filter((m: any) => typeof m?.account === 'string' && m.account.trim() && m.onInvoices !== false)
    .slice(0, 8).map((m: any) => ({ label: String(m.label || '').slice(0, 60), account: String(m.account).slice(0, 120) }));
  // Services → catalog: tutoring plans and session types, offered in the picker and edited where they come from (never stored)
  const st = site?.settings;
  cfg.linked = linkedCatalog(mergeContent(site?.content).teaching, normalizeSettings(site?.appointments).types, {
    tutoring: featureOn(st, 'tutoring.plans'), serviceSessions: featureOn(st, 'services.service-bookings'), tutoringSessions: featureOn(st, 'tutoring.class-bookings'),
  });
  return cfg;
};

const cleanCurrency = (c: any): Currency | null => {
  const code = clean(c?.code, 3).toUpperCase();
  if (!/^[A-Z]{3}$/.test(code)) return null;
  const known = DEFAULT_CURRENCIES.find(x => x.code === code); // missing parts of BDT / USD / QAR fall back to the built-in ones
  const pair = (v: any, d: [string, string]): [string, string] => [clean(v?.[0], 40) || d[0], clean(v?.[1], 40) || d[1]];
  return {
    code, symbol: clean(c?.symbol, 6) || known?.symbol || code, decimals: int(c?.decimals, 0, 3, known?.decimals ?? 2),
    name: { en: clean(c?.name?.en, 60) || known?.name.en || code, bn: clean(c?.name?.bn, 60) || known?.name.bn || code, ar: clean(c?.name?.ar, 60) || known?.name.ar },
    words: { en: pair(c?.words?.en, known?.words.en || [code, 'cents']), bn: pair(c?.words?.bn, known?.words.bn || [code, 'সেন্ট']) },
  };
};

const cleanCatalogItem = (x: any, currencies: Currency[]): CatalogItem | null => {
  const title = clean(x?.title, 200);
  if (!title) return null;
  const codes = currencies.map(c => c.code);
  const cur = codes.find(c => c === clean(x?.currency, 3).toUpperCase()) || 'BDT';
  const price = int(x?.price, 0, 1e13, 0);
  // Own prices in other currencies; the main price is always one of them
  const prices: Record<string, number> = {};
  if (x?.prices && typeof x.prices === 'object') for (const c of codes) { const v = x.prices[c]; if (v !== undefined && v !== null && v !== '' && Number.isFinite(Number(v))) prices[c] = int(v, 0, 1e13, 0); }
  prices[cur] = price;
  return {
    id: clean(x?.id, 30).replace(/[^\w-]/g, '') || newId(),
    category: clean(x?.category, 40) || 'Other',
    categoryId: clean(x?.categoryId, 40).replace(/[^\w-]/g, '') || undefined,
    kind: normKind(x?.kind),
    title, titleAlt: clean(x?.titleAlt, 200) || undefined, titleAr: clean(x?.titleAr, 200) || undefined,
    detail: clean(x?.detail, 400) || undefined, detailAlt: clean(x?.detailAlt, 400) || undefined, detailAr: clean(x?.detailAr, 400) || undefined,
    price, currency: cur, prices: Object.keys(prices).length > 1 ? prices : undefined, unit: clean(x?.unit, 20) || undefined,
    yearly: x?.yearly ? true : undefined, cardPurchase: x?.cardPurchase ? true : undefined, active: x?.active !== false,
  };
};

const cleanCategory = (x: any, i: number): CatalogCategory | null => {
  const en = clean(x?.name?.en, 60);
  if (!en) return null;
  return {
    id: clean(x?.id, 40).toLowerCase().replace(/[^a-z0-9-]/g, '') || newId(),
    kind: normKind(x?.kind) || 'service',
    name: { en, bn: clean(x?.name?.bn, 60) || undefined, ar: clean(x?.name?.ar, 60) || undefined },
    order: i,
    active: x?.active !== false,
  };
};

/**
 * Categories and items together: every item points at a category that exists (an unknown group name gets a
 * category of its own), and its `category` name follows the category's English name.
 */
const cleanCatalog = (rawItems: unknown, rawCats: unknown, currencies: Currency[], cur: BillingConfig) => {
  const items = (Array.isArray(rawItems) ? rawItems : cur.catalog).slice(0, 300).map((x: any) => cleanCatalogItem(x, currencies)).filter(Boolean) as CatalogItem[];
  const sent = Array.isArray(rawCats) ? rawCats : cur.categories;
  const seen = new Set<string>();
  const cats = (Array.isArray(sent) ? sent : []).slice(0, 60).map(cleanCategory).filter((c): c is CatalogCategory => !!c && !seen.has(c.id) && !!seen.add(c.id));
  const all = catalogCategories({ catalog: items, categories: cats }).slice(0, 80).map((c, i) => ({ ...c, order: i }));
  for (const it of items) {
    const c = itemCategory(it, all);
    if (c) { it.categoryId = c.id; it.category = c.name.en; }
  }
  return { catalog: items, categories: all };
};

const cleanReminders = (r: any): ReminderSettings => {
  const d = DEFAULT_REMINDERS;
  const days = (Array.isArray(r?.renewalDays) ? r.renewalDays : d.renewalDays).map((x: unknown) => int(x, 1, 120, 0)).filter((x: number) => x > 0);
  return {
    enabled: r?.enabled !== false,
    beforeDue: int(r?.beforeDue, 0, 30, d.beforeDue),
    onDue: r?.onDue !== false,
    overdueEvery: int(r?.overdueEvery, 0, 60, d.overdueEvery),
    overdueMax: int(r?.overdueMax, 0, 10, d.overdueMax),
    renewalDays: [...new Set(days as number[])].sort((a, b) => a - b).slice(0, 4), // ascending, as reminders.ts reads them
    renewalToClient: r?.renewalToClient !== false,
    ownerDigest: r?.ownerDigest !== false,
    ownerLang: r?.ownerLang === 'en' ? 'en' : 'bn',
  };
};

export const saveConfig = async (input: any): Promise<BillingConfig> => {
  // Parts the request leaves out keep their current values (only what is sent changes).
  let saved: BillingConfig | null = null;
  // Compare-and-set: two tabs saving at once cannot silently undo each other's changes.
  await update<Partial<BillingConfig>>(CONFIG, {}, stored => (saved = buildConfig(mergeBilling(stored), input)));
  return saved!;
};

const buildConfig = (cur: BillingConfig, input: any): BillingConfig => {
  const d = DEFAULT_BILLING;
  const i = input && typeof input === 'object' ? input : {};
  const body = { ...cur, ...i, company: { ...cur.company, ...(i.company || {}) }, fx: { ...cur.fx, ...(i.fx || {}), rates: { ...cur.fx.rates, ...(i.fx?.rates || {}) } },
    prefixes: { ...cur.prefixes, ...(i.prefixes || {}) }, terms: { ...cur.terms, ...(i.terms || {}) }, tax: { ...cur.tax, ...(i.tax || {}) },
    termsBn: { ...cur.termsBn, ...(i.termsBn || {}) }, termsAr: { ...cur.termsAr, ...(i.termsAr || {}) }, reminders: { ...cur.reminders, ...(i.reminders || {}) } };
  const currencies = (Array.isArray(body?.currencies) ? body.currencies : d.currencies).map(cleanCurrency).filter(Boolean).slice(0, 20) as Currency[];
  // Amounts are stored in minor units of each currency, so a currency's decimals never change once it exists.
  for (const c of currencies) { const was = cur.currencies.find(x => x.code === c.code); if (was) c.decimals = was.decimals; }
  if (!currencies.some(c => c.code === 'BDT')) currencies.unshift(d.currencies[0]);
  const rates: Record<string, number> = {};
  for (const c of currencies) if (c.code !== 'BDT') rates[c.code] = num(body?.fx?.rates?.[c.code], 0, 1e6, 0);
  const cfg: BillingConfig = {
    company: {
      name: clean(body?.company?.name, 80) || d.company.name, nameAlt: clean(body?.company?.nameAlt, 80),
      tagline: clean(body?.company?.tagline, 120), taglineAlt: clean(body?.company?.taglineAlt, 120),
      // Contact details come from Settings → Profile & business (loadConfig); the stored ones are only a fallback
      // for an empty profile field, so a billing save keeps them as they were instead of copying the profile's in.
      phone: clean(cur.company.phone, 60), email: clean(cur.company.email, 120), website: clean(cur.company.website, 120), address: clean(cur.company.address, 200),
      logo: url(body?.company?.logo), initials: clean(body?.company?.initials, 3) || 'AA', signature: url(body?.company?.signature),
      addressAlt: clean(body?.company?.addressAlt, 200) || undefined,
      nameAr: clean(body?.company?.nameAr, 80) || undefined, taglineAr: clean(body?.company?.taglineAr, 120) || undefined, addressAr: clean(body?.company?.addressAr, 200) || undefined,
    },
    currencies,
    defaultCurrency: currencies.some(c => c.code === body?.defaultCurrency) ? body.defaultCurrency : 'BDT',
    fx: { rates, cardFeePct: num(body?.fx?.cardFeePct, 0, 50, 0), note: clean(body?.fx?.note, 160) },
    prefixes: {
      quotation: clean(body?.prefixes?.quotation, 8).toUpperCase().replace(/[^A-Z0-9]/g, '') || d.prefixes.quotation,
      invoice: clean(body?.prefixes?.invoice, 8).toUpperCase().replace(/[^A-Z0-9]/g, '') || d.prefixes.invoice,
      receipt: clean(body?.prefixes?.receipt, 8).toUpperCase().replace(/[^A-Z0-9]/g, '') || d.prefixes.receipt,
    },
    methods: (Array.isArray(body?.methods) ? body.methods : d.methods).slice(0, 12).map((m: any) => ({ id: clean(m?.id, 30) || newId(), label: clean(m?.label, 40), labelAlt: clean(m?.labelAlt, 40), active: m?.active !== false })).filter((m: any) => m.label),
    qrs: (Array.isArray(body?.qrs) ? body.qrs : []).slice(0, 1).map((q: any) => ({ id: clean(q?.id, 30) || newId(), label: clean(q?.label, 40) || 'Bangla QR', image: url(q?.image), caption: clean(q?.caption, 60) })).filter((q: any) => q.image),
    bankDetails: clean(body?.bankDetails, 400, true),
    ...cleanCatalog(body?.catalog, i.categories, currencies, cur),
    terms: { quotation: clean(body?.terms?.quotation, 1200, true), invoice: clean(body?.terms?.invoice, 1200, true) },
    termsBn: { quotation: clean(body?.termsBn?.quotation, 1200, true), invoice: clean(body?.termsBn?.invoice, 1200, true) },
    termsAr: { quotation: clean(body?.termsAr?.quotation, 1200, true), invoice: clean(body?.termsAr?.invoice, 1200, true) },
    footer: clean(body?.footer, 160),
    footerBn: clean(body?.footerBn, 160) || undefined,
    footerAr: clean(body?.footerAr, 160) || undefined,
    tax: { rate: num(body?.tax?.rate, 0, 50, 0), label: clean(body?.tax?.label, 20) || 'VAT' },
    dueDays: int(body?.dueDays, 0, 365, 7),
    validDays: int(body?.validDays, 0, 365, 15),
    reminders: cleanReminders(body?.reminders),
    defaultPrint: isPrintLang(body?.defaultPrint) ? body.defaultPrint : 'en',
  };
  return cfg;
};

/* ------------------------------------------------------------------ clients */

/** `print`: this client's document language; missing = the default from Billing settings. (`alt` is from before and is not used for new documents.) */
export type Client = Party & { id: string; currency?: string; alt?: 'bn' | 'ar' | ''; print?: PrintLang; notes?: string; createdAt: string };
type ClientList = { clients: Client[] };

export const listClients = async () => (await getDoc<ClientList>(CLIENTS))?.data.clients || [];

const cleanParty = (p: any): Party => ({
  name: clean(p?.name, 120), company: clean(p?.company, 120), phone: clean(p?.phone, 40), email: clean(p?.email, 120).toLowerCase(),
  address: clean(p?.address, 240), country: clean(p?.country, 60),
});

export const saveClient = async (body: any): Promise<Client> => {
  const p = cleanParty(body);
  if (p.name.length < 2) throw new HttpError(400, 'Client name is required.', 'bad_name');
  const id = validId(body?.id) ? body.id : newId();
  let saved: Client | null = null;
  await update<ClientList>(CLIENTS, { clients: [] }, cur => {
    const old = cur.clients.find(c => c.id === id);
    saved = { ...p, id, currency: clean(body?.currency, 3).toUpperCase() || undefined, alt: ['bn', 'ar', ''].includes(body?.alt) ? body.alt : old?.alt, print: isPrintLang(body?.print) ? body.print : undefined, notes: clean(body?.notes, 600, true), createdAt: old?.createdAt || new Date().toISOString() };
    return { clients: old ? cur.clients.map(c => (c.id === id ? saved! : c)) : [saved, ...cur.clients].slice(0, 5000) };
  });
  return saved!;
};

export const deleteClient = async (id: string) => {
  if ((await listIndex()).some(d => d.clientId === id)) throw new HttpError(409, 'This client has documents. Delete or move them first.', 'in_use');
  await update<ClientList>(CLIENTS, { clients: [] }, cur => ({ clients: cur.clients.filter(c => c.id !== id) }));
};

/* ------------------------------------------------------------------ index */

export type Summary = {
  id: string; kind: BillingDoc['kind']; number: string | null; status: string; clientId: string; clientName: string;
  currency: string; total: number; paid: number; issueDate: string | null; dueDate: string | null; title: string; updatedAt: string;
  renewals: { title: string; date: string }[];
  /** How many receipts (payments and refunds) the document has — a fully refunded invoice still has them. */
  receipts?: number;
  /** The receipts themselves, so "Is this genuine?" needs no document reads (older index entries lack it). */
  receiptList?: { number: string; amount: number; date: string }[];
};
type Index = { docs: Summary[] };

const summarize = (d: BillingDoc, cfg: BillingConfig): Summary => {
  const t = computeTotals(d, cfg.currencies);
  return {
    id: d.id, kind: d.kind, number: d.number, status: d.status, clientId: d.clientId, clientName: d.client.company || d.client.name,
    currency: d.currency, total: t.total, paid: t.paid, issueDate: d.issueDate, dueDate: d.dueDate,
    title: d.project?.title || d.lines[0]?.title || '', updatedAt: d.updatedAt, receipts: d.payments.length,
    receiptList: d.payments.map(p => ({ number: p.number, amount: p.amount, date: p.paidAt.slice(0, 10) })),
    renewals: d.status === 'void' ? [] : d.lines.filter(l => l.renewsOn && lineIncluded(d, l)).map(l => ({ title: l.title, date: l.renewsOn! })),
  };
};

/** An entry written before receipt numbers were kept in the index. */
const legacyEntry = (s: Summary) => s.kind === 'invoice' && (s.receipts ?? (s.paid !== 0 ? 1 : 0)) > 0 && !s.receiptList;

export const listIndex = async (): Promise<Summary[]> => {
  const cur = await getDoc<Index>(INDEX);
  if (cur && !cur.data.docs.some(legacyEntry)) return cur.data.docs;
  // First run, a lost index or entries from before receiptList: rebuild from the documents themselves (once).
  const cfg = await loadConfig();
  const paths = await listDocs('billing/docs/');
  const built = (await Promise.all(paths.map(p => getDoc<BillingDoc>(p)))).filter(Boolean).map(x => summarize(x!.data, cfg));
  if (!built.length && !cur) return [];
  // Merge with what was written meanwhile: the newer entry for each id wins, and a document saved during the rebuild is kept.
  const next = await update<Index>(INDEX, { docs: [] }, now => {
    const byId = new Map(built.map(s => [s.id, s]));
    for (const s of now.docs) { const b = byId.get(s.id); if (!b ? !legacyEntry(s) : s.updatedAt > b.updatedAt && !legacyEntry(s)) byId.set(s.id, s); }
    return { docs: [...byId.values()].sort((x, y) => y.updatedAt.localeCompare(x.updatedAt)) };
  });
  return next.docs;
};

const indexPut = async (d: BillingDoc, cfg: BillingConfig) => {
  const s = summarize(d, cfg);
  await update<Index>(INDEX, { docs: [] }, cur => ({ docs: [s, ...cur.docs.filter(x => x.id !== d.id)] }));
};
const indexDrop = async (id: string) => { await update<Index>(INDEX, { docs: [] }, cur => ({ docs: cur.docs.filter(x => x.id !== id) })); };

/* ------------------------------------------------------------------ numbers */

const nextNumber = async (scope: NumberScope, cfg: BillingConfig) => {
  const year = new Date().getUTCFullYear();
  const key = `${scope}-${year}`;
  const c = await update<Record<string, number>>(COUNTERS, {}, cur => ({ ...cur, [key]: (cur[key] || 0) + 1 }));
  return formatDocNumber(cfg.prefixes[scope], year, c[key]);
};

/* ------------------------------------------------------------------ documents */

export const loadDoc = async (id: unknown): Promise<BillingDoc> => {
  if (!validId(id)) throw new HttpError(400, 'Unknown document', 'bad_id');
  const d = await getDoc<BillingDoc>(docPath(id));
  if (!d) throw new HttpError(404, 'Document not found', 'not_found');
  return d.data;
};

/** A brand-new document (its id is new, so nothing can be overwritten). */
const createNewDoc = async (d: BillingDoc, cfg?: BillingConfig) => {
  d.updatedAt = new Date().toISOString();
  await createDoc(docPath(d.id), d);
  await indexPut(d, cfg || (await loadConfig()));
  return d;
};

/**
 * Change an existing document with compare-and-set: `fn` gets a fresh copy on every attempt and checks
 * its rules again, so two requests at once (two payments, a payment and an edit) never overwrite each other.
 */
export const mutateDoc = async (id: unknown, fn: (d: BillingDoc) => BillingDoc | Promise<BillingDoc>, cfg?: BillingConfig): Promise<BillingDoc> => {
  if (!validId(id)) throw new HttpError(400, 'Unknown document', 'bad_id');
  for (let attempt = 0; attempt < 8; attempt++) {
    const cur = await getDocForUpdate<BillingDoc>(docPath(id));
    if (!cur) throw new HttpError(404, 'Document not found', 'not_found');
    const next = await fn(structuredClone(cur.data));
    next.updatedAt = new Date().toISOString();
    try {
      await putDoc(docPath(id), next, { ifMatch: cur.etag });
    } catch (e) {
      if (e instanceof ConflictError) { await new Promise(r => setTimeout(r, 40 + Math.random() * 120)); continue; }
      throw e;
    }
    await indexPut(next, cfg || (await loadConfig()));
    return next;
  }
  throw new HttpError(409, 'Busy, please try again.', 'busy');
};

/** Takes a number from the counter at most once, even when the write around it is retried. */
const numberOnce = (scope: NumberScope, cfg: BillingConfig) => { let n: Promise<string> | null = null; return () => (n ??= nextNumber(scope, cfg)); };

/** Promo codes: letters, digits and dashes (shared/promo.ts CODE_RE). */
const PROMO_RE = /^[A-Z0-9][A-Z0-9-]{2,31}$/;

const cleanLine = (l: any, currencies: string[]): Line => {
  const pc = clean(l?.priceCurrency, 3).toUpperCase();
  // A promo code's line takes money off (negative price); every other line is 0 or more.
  const promo = PROMO_RE.test(String(l?.promo || '')) ? String(l.promo) : undefined;
  const price = promo ? int(l?.price, -1e13, 0, 0) : int(l?.price, 0, 1e13, 0);
  const listPrice = int(l?.listPrice, 0, 1e13, 0);
  return {
    id: clean(l?.id, 24) || newId(),
    title: clean(l?.title, 200) || 'Item',
    titleAlt: clean(l?.titleAlt, 200) || undefined,
    detail: clean(l?.detail, 400) || undefined,
    detailAlt: clean(l?.detailAlt, 400) || undefined,
    category: clean(l?.category, 30) || undefined,
    qty: num(l?.qty, 0, 1e6, 1),
    price,
    listPrice: listPrice > price ? listPrice : undefined,
    priceCurrency: currencies.includes(pc) ? pc : undefined,
    cardPurchase: !!l?.cardPurchase && !!pc,
    renewsOn: ymd(l?.renewsOn) || undefined,
    unit: clean(l?.unit, 20) || undefined,
    optional: promo ? undefined : l?.optional ? true : undefined,
    upfront: promo ? undefined : l?.upfront ? true : undefined,
    catalogId: clean(l?.catalogId, 30).replace(/[^\w-]/g, '') || undefined,
    promo,
    promoCalc: promo ? cleanPromoCalc(l?.promoCalc) : undefined,
  };
};

/** How a promo line's discount is worked out (shared/promo.ts repricePromoLines); anything else is dropped. */
const cleanPromoCalc = (v: any): PromoCalc | undefined => {
  if (!v || typeof v !== 'object' || (v.kind !== 'percent' && v.kind !== 'fixed') || !Array.isArray(v.lineIds)) return undefined;
  const lineIds = v.lineIds.filter((x: unknown) => typeof x === 'string' && /^[\w-]{1,24}$/.test(x)).slice(0, 100);
  return v.kind === 'percent'
    ? { kind: 'percent', percent: num(v.percent, 0, 100, 0), lineIds }
    : { kind: 'fixed', amount: int(v.amount, 0, 1e13, 0), lineIds };
};

const cleanPackages = (v: any, lineIds: Set<string>): Pkg[] | undefined => {
  if (!Array.isArray(v)) return undefined;
  const list = v.slice(0, 4).map((p: any): Pkg => ({
    id: clean(p?.id, 24).replace(/[^\w-]/g, '') || newId(),
    name: clean(p?.name, 40) || 'Package',
    nameAlt: clean(p?.nameAlt, 60) || undefined,
    note: clean(p?.note, 200) || undefined,
    lineIds: (Array.isArray(p?.lineIds) ? p.lineIds : []).map((x: unknown) => String(x)).filter((x: string) => lineIds.has(x)).slice(0, 100),
    recommended: p?.recommended ? true : undefined,
  }));
  return list.length ? list : undefined;
};

const cleanSchedule = (v: any): Stage[] | undefined => {
  if (!Array.isArray(v)) return undefined;
  const list = v.slice(0, 8).map((x: any): Stage => ({
    id: clean(x?.id, 24).replace(/[^\w-]/g, '') || newId(),
    label: clean(x?.label, 80) || 'Payment',
    labelAlt: clean(x?.labelAlt, 80) || undefined,
    percent: num(x?.percent, 0, 100, 0),
    when: clean(x?.when, 40) || undefined,
  })).filter((x: Stage) => x.percent > 0);
  return list.length ? list : undefined;
};

/** Create or update a document from the editor. Payments, numbers and status are never taken from the body. */
export const saveDoc = async (body: any): Promise<BillingDoc> => {
  const cfg = await loadConfig();
  const clients = await listClients();
  if (validId(body?.id) && (await getDoc<BillingDoc>(docPath(body.id)))) return mutateDoc(body.id, existing => buildDoc(body, existing, cfg, clients), cfg);
  return createNewDoc(buildDoc(body, null, cfg, clients), cfg);
};

const buildDoc = (body: any, existing: BillingDoc | null, cfg: BillingConfig, clients: Client[]): BillingDoc => {
  const codes = cfg.currencies.map(c => c.code);
  if (existing && (existing.status === 'void' || existing.status === 'converted')) throw new HttpError(409, 'This document is closed and cannot be changed.', 'closed');
  // Issued invoices and answered quotations keep their amounts (shared/billing.ts amountsLocked); notes, terms and the due date stay editable.
  const locked = !!existing && amountsLocked(existing);
  const issued = !!existing && existing.status !== 'draft';
  const client = clients.find(c => c.id === body?.clientId);
  if (!client && !existing) throw new HttpError(400, 'Choose a client first.', 'no_client');
  const kind: BillingDoc['kind'] = existing?.kind || (body?.kind === 'quotation' ? 'quotation' : 'invoice');
  const currency = codes.includes(body?.currency) ? body.currency : existing?.currency || cfg.defaultCurrency;
  const lines = (Array.isArray(body?.lines) ? body.lines : []).slice(0, 100).map((l: any) => cleanLine(l, codes));
  const rates: Record<string, number> = {};
  for (const c of codes) if (c !== 'BDT') { const r = num(body?.fx?.rates?.[c], 0, 1e6, cfg.fx.rates[c] || 0); if (r) rates[c] = r; }
  const now = new Date().toISOString();
  const draft: BillingDoc = {
    id: existing?.id || newId(),
    kind,
    number: existing?.number || null,
    status: existing?.status || 'draft',
    // Once issued, the document stays addressed to the client it was sent to.
    clientId: issued ? existing!.clientId : client?.id || existing!.clientId,
    client: issued ? existing!.client : cleanParty(client || existing!.client),
    currency: locked ? existing!.currency : currency,
    ...(() => {
      // New documents: English unless the editor, the client or Billing settings say otherwise.
      // A document saved before print languages existed keeps printing as it did until a language is picked.
      const print: PrintLang | undefined = isPrintLang(body?.print) ? body.print : existing ? existing.print : (client?.print || cfg.defaultPrint || 'en');
      return print
        ? { print, alt: altOfPrint(print) }
        : { print: undefined, alt: (['bn', 'ar', ''].includes(body?.alt) ? body.alt : existing!.alt) as BillingDoc['alt'] };
    })(),
    issueDate: issued ? existing!.issueDate : ymd(body?.issueDate) || existing?.issueDate || null,
    dueDate: ymd(body?.dueDate) || existing?.dueDate || null,
    project: { title: clean(body?.project?.title, 160) || undefined, ref: clean(body?.project?.ref, 60) || undefined, period: clean(body?.project?.period, 80) || undefined },
    lines: locked ? existing!.lines : lines,
    discount: locked ? existing!.discount : { type: body?.discount?.type === 'percent' ? 'percent' : 'amount', value: body?.discount?.type === 'percent' ? num(body?.discount?.value, 0, 100, 0) : int(body?.discount?.value, 0, 1e13, 0) },
    tax: locked ? existing!.tax : { rate: num(body?.tax?.rate, 0, 50, cfg.tax.rate), label: clean(body?.tax?.label, 20) || cfg.tax.label },
    fx: locked ? existing!.fx : { rates, cardFeePct: num(body?.fx?.cardFeePct, 0, 50, cfg.fx.cardFeePct), note: clean(body?.fx?.note, 160) || cfg.fx.note },
    showBdt: body?.showBdt !== false,
    notes: clean(body?.notes, 1500, true) || undefined,
    terms: clean(body?.terms, 1500, true) || undefined,
    termsAlt: clean(body?.termsAlt, 1500, true) || undefined,
    scope: clean(body?.scope, 3000, true) || undefined,
    timeline: clean(body?.timeline, 1500, true) || undefined,
    ...(() => {
      const ls: Line[] = locked ? existing!.lines : lines;
      const ids = new Set(ls.map(l => l.id));
      const optional = new Set(ls.filter(l => l.optional).map(l => l.id));
      // Packages are for quotations; once money is in, the chosen lines stay as they were
      const packages = kind === 'quotation' ? cleanPackages(body?.packages, ids) : undefined;
      const chosen = clean(body?.chosenPackage, 24);
      return {
        packages: locked ? existing!.packages : packages,
        chosenPackage: locked ? existing!.chosenPackage : packages?.some(p => p.id === chosen) ? chosen : undefined,
        addons: locked ? existing!.addons : (Array.isArray(body?.addons) ? body.addons.map((x: unknown) => String(x)).filter((x: string) => optional.has(x)) : undefined),
        schedule: cleanSchedule(body?.schedule),
      };
    })(),
    acceptance: existing?.acceptance,
    payments: existing?.payments || [],
    token: existing?.token || randomBytes(18).toString('base64url'),
    quotationId: existing?.quotationId,
    convertedInvoiceId: existing?.convertedInvoiceId,
    createdAt: existing?.createdAt || now,
    updatedAt: now,
    issuedAt: existing?.issuedAt,
    reminders: existing?.reminders,
    remindersOff: existing?.remindersOff,
  };
  if (!draft.lines.length) throw new HttpError(400, 'Add at least one line.', 'no_lines');
  const t = computeTotals(draft, cfg.currencies);
  if (t.missingRates.length) throw new HttpError(400, `Add the exchange rate for ${t.missingRates.join(', ')} (BDT per 1 unit).`, 'missing_rate');
  if (t.subtotal < 0) throw new HttpError(400, 'The promo discount is more than the items. Remove it or add the items first.', 'negative_total');
  return draft;
};

/** Invoice: give the number and dates. Quotation: give the number and mark it sent. */
export const issueDoc = async (id: unknown): Promise<BillingDoc> => {
  const cfg = await loadConfig();
  const kind = (await loadDoc(id)).kind;
  const number = numberOnce(kind, cfg);
  return mutateDoc(id, async d => {
    if (d.status !== 'draft') throw new HttpError(409, 'Already issued.', 'issued');
    if (d.deleting) throw new HttpError(409, 'This draft is being deleted.', 'deleting');
    if (computeTotals(d, cfg.currencies).missingRates.length) throw new HttpError(400, 'An exchange rate is missing.', 'missing_rate');
    const issueDate = d.issueDate || today();
    d.number = await number();
    d.issueDate = issueDate;
    d.dueDate = d.dueDate || addDays(issueDate, d.kind === 'invoice' ? cfg.dueDays : cfg.validDays);
    d.status = d.kind === 'invoice' ? 'issued' : 'sent';
    d.issuedAt = new Date().toISOString();
    return d;
  }, cfg);
};

export const setQuotationStatus = async (id: unknown, status: unknown) => {
  if (status !== 'accepted' && status !== 'rejected' && status !== 'sent') throw new HttpError(400, 'Unknown status', 'bad_status');
  return mutateDoc(id, d => {
    if (d.kind !== 'quotation' || d.status === 'draft' || d.status === 'converted') throw new HttpError(409, 'Not possible for this document.', 'bad_state');
    d.status = status;
    return d;
  });
};

/** Quotation → new draft invoice with the same client, lines and rates. */
export const convertQuotation = async (id: unknown): Promise<BillingDoc> => {
  const cfg = await loadConfig();
  const invId = newId();
  // Mark the quotation first (compare-and-set), so converting twice at once cannot make two invoices.
  // Its status before (sent, accepted or rejected) is kept from the attempt that won, to restore it if the invoice fails.
  let before: BillingDoc['status'] = 'sent';
  const q = await mutateDoc(id, d => {
    if (d.kind !== 'quotation' || d.status === 'draft' || d.status === 'converted') throw new HttpError(409, 'Send the quotation first.', 'bad_state');
    before = d.status;
    d.status = 'converted';
    d.convertedInvoiceId = invId;
    return d;
  }, cfg);
  const now = new Date().toISOString();
  // The invoice gets what the client takes: the chosen package and the add-ons they picked
  const pkg = activePackage(q);
  const inv: BillingDoc = {
    ...q, id: invId, kind: 'invoice', number: null, status: 'draft', issueDate: null, dueDate: null, payments: [],
    lines: q.lines.filter(l => lineIncluded(q, l)).map(l => ({ ...l, optional: undefined })),
    packages: undefined, chosenPackage: undefined, addons: undefined, acceptance: undefined,
    project: { ...q.project, ref: q.project?.ref || q.number || undefined, title: q.project?.title ? `${q.project.title}${pkg ? ` · ${pkg.name}` : ''}` : pkg?.name },
    token: randomBytes(18).toString('base64url'), quotationId: q.id, convertedInvoiceId: undefined,
    terms: (q.print ? defaultTermsFor(cfg, 'invoice', primaryLang(q.print)) : cfg.terms.invoice) || q.terms,
    termsAlt: (q.print && secondLang(q.print) ? defaultTermsFor(cfg, 'invoice', secondLang(q.print)!) : '') || q.termsAlt,
    createdAt: now, updatedAt: now, issuedAt: undefined, reminders: undefined, remindersOff: undefined,
  };
  try {
    return await createNewDoc(inv, cfg);
  } catch (e) {
    // createNewDoc saves the invoice, then lists it. If the invoice was saved and only the list failed, the
    // conversion stands (reopening the quotation would let a second invoice be made): list it again and carry on.
    const saved = await getDoc<BillingDoc>(docPath(invId)).catch(() => null);
    if (saved) {
      await indexPut(saved.data, cfg).catch(err => console.error('billing index update failed:', err?.message));
      return saved.data;
    }
    // The invoice was not saved: put the quotation back as it was, so it does not point at an invoice that does not exist.
    await mutateDoc(q.id, d => {
      if (d.status === 'converted' && d.convertedInvoiceId === invId) { d.status = before; d.convertedInvoiceId = undefined; }
      return d;
    }, cfg).catch(() => {});
    throw e;
  }
};

/**
 * A draft copy. Its lines get new ids, so everything that points at lines follows them: a promo line's
 * promoCalc.lineIds (else repricing on "accept" finds no lines and the discount drops to 0), the packages' lines
 * and the chosen add-ons. (Converting a quotation to an invoice keeps the line ids, so nothing changes there.)
 */
export const duplicateDoc = async (id: unknown): Promise<BillingDoc> => {
  const src = await loadDoc(id);
  const now = new Date().toISOString();
  const newIds = new Map(src.lines.map(l => [l.id, newId()] as const));
  const remap = (ids: string[]) => ids.map(x => newIds.get(x)).filter((x): x is string => !!x);
  return createNewDoc({
    ...src, id: newId(), number: null, status: 'draft', issueDate: null, dueDate: null, payments: [], token: randomBytes(18).toString('base64url'),
    quotationId: undefined, convertedInvoiceId: undefined, voidReason: undefined, createdAt: now, updatedAt: now, issuedAt: undefined,
    reminders: undefined, remindersOff: undefined, deleting: undefined,
    acceptance: undefined, // a copy has not been accepted by anyone
    lines: src.lines.map(l => ({ ...l, id: newIds.get(l.id)!, ...(l.promoCalc ? { promoCalc: { ...l.promoCalc, lineIds: remap(l.promoCalc.lineIds) } } : {}) })),
    packages: src.packages?.map(p => ({ ...p, lineIds: remap(p.lineIds) })),
    addons: src.addons ? remap(src.addons) : undefined,
  });
};

export const addPayment = async (id: unknown, body: any): Promise<{ doc: BillingDoc; paymentId: string }> => {
  const cfg = await loadConfig();
  const amount = int(body?.amount, -1e13, 1e13, 0);
  if (!amount) throw new HttpError(400, 'Enter the amount received.', 'bad_amount');
  const paidAt = typeof body?.paidAt === 'string' && Date.parse(body.paidAt) ? new Date(body.paidAt).toISOString() : new Date().toISOString();
  const number = numberOnce('receipt', cfg);
  const pid = newId();
  const doc = await mutateDoc(id, async d => {
    // Checked again on every attempt, against the latest payments
    if (d.kind !== 'invoice' || d.status === 'draft' || d.status === 'void') throw new HttpError(409, 'Issue the invoice before recording payments.', 'bad_state');
    const t = computeTotals(d, cfg.currencies);
    if (amount > 0 && amount > t.balance) throw new HttpError(400, 'This is more than the balance due.', 'too_much');
    if (amount < 0 && -amount > t.paid) throw new HttpError(400, 'A refund cannot be more than what was paid.', 'too_much');
    const p: Payment = {
      id: pid, number: await number(), amount, method: clean(body?.method, 40) || 'Bank transfer',
      reference: clean(body?.reference, 80) || undefined, paidAt, note: clean(body?.note, 300) || undefined,
    };
    // Stable sort: payments on the same moment keep the order they were recorded in
    d.payments = [...d.payments, p].sort((a, b) => a.paidAt.localeCompare(b.paidAt));
    d.status = paymentStatus(t.total, t.paid + amount);
    return d;
  }, cfg);
  return { doc, paymentId: pid };
};

export const removePayment = async (id: unknown, paymentId: unknown): Promise<BillingDoc> => {
  const cfg = await loadConfig();
  return mutateDoc(id, d => {
    if (d.status === 'void') throw new HttpError(409, 'This invoice is void; its payments stay as recorded.', 'closed');
    if (!d.payments.some(p => p.id === paymentId)) throw new HttpError(404, 'Payment not found', 'not_found');
    d.payments = d.payments.filter(p => p.id !== paymentId);
    const t = computeTotals(d, cfg.currencies);
    // Removing a payment must not leave a refund without the money it gave back.
    if (t.paid < 0) throw new HttpError(409, 'Remove the refund first: it gives back money from this payment.', 'refund_left');
    d.status = paymentStatus(t.total, t.paid);
    return d;
  }, cfg);
};

export const voidDoc = async (id: unknown, reason: unknown) => {
  const r = clean(reason, 200);
  if (r.length < 3) throw new HttpError(400, 'Write the reason.', 'no_reason');
  return mutateDoc(id, d => {
    if (d.kind !== 'invoice' || d.status === 'draft') throw new HttpError(409, 'Only issued invoices can be voided (delete drafts instead).', 'bad_state');
    if (d.payments.reduce((s, p) => s + p.amount, 0) !== 0) throw new HttpError(409, 'Refund the payments first, then void.', 'has_payments');
    d.status = 'void';
    d.voidReason = r;
    return d;
  });
};

export const deleteDraft = async (id: unknown) => {
  // Marked first with compare-and-set, so an "Issue" at the same moment cannot give this draft a number and then lose it.
  const d = await mutateDoc(id, cur => {
    if (cur.status !== 'draft') throw new HttpError(409, 'Only drafts can be deleted. Void an issued invoice instead.', 'bad_state');
    cur.deleting = true;
    return cur;
  });
  await deleteDoc(docPath(d.id));
  await indexDrop(d.id);
};

/* ------------------------------------------------------------------ public */

const sameSecret = (a: string, b: string) => { const x = Buffer.from(a), y = Buffer.from(b); return x.length === y.length && timingSafeEqual(x, y); };

/** The client's link: /i/<id>.<secret>. Drafts are never shown. */
export const publicView = async (key: unknown) => {
  const [id, secret] = String(key || '').split('.');
  if (!validId(id) || !secret) throw new HttpError(404, 'Not found', 'not_found');
  const d = await getDoc<BillingDoc>(docPath(id));
  if (!d || d.data.status === 'draft' || !sameSecret(secret, d.data.token)) throw new HttpError(404, 'Not found', 'not_found');
  const { token: _t, ...doc } = d.data;
  return { doc: { ...doc, token: '' }, cfg: publicConfig(await loadConfig()) };
};

/** Only what the client's page shows: never the price catalog (inactive items too), reminder settings or other internals. */
const publicConfig = (cfg: BillingConfig) => {
  const { company, currencies, defaultCurrency, fx, prefixes, methods, qrs, bankDetails, terms, termsBn, termsAr, footer, footerBn, footerAr, tax, accounts, brandLogo } = cfg;
  // Category names only (they print on the lines), never the items or their prices
  const categories = catalogCategories(cfg).map(c => ({ id: c.id, kind: c.kind, name: c.name, order: c.order, active: c.active }));
  return { company, currencies, defaultCurrency, fx: { ...fx }, prefixes, methods, qrs, bankDetails, terms, termsBn, termsAr, footer, footerBn, footerAr, tax, accounts, brandLogo, categories } as BillingConfig;
};

/**
 * The client accepts a sent quotation on its link: name, package and add-ons. Compare-and-set, so a
 * second tap (or two people at once) cannot accept twice. The owner gets an email when email is set up.
 */
export const acceptQuotation = async (body: any, origin: string) => {
  const [id, secret] = String(body?.k || '').split('.');
  if (!validId(id) || !secret) throw new HttpError(404, 'Not found', 'not_found');
  const name = clean(body?.name, 80);
  if (name.length < 2) throw new HttpError(400, 'Write your name to accept. · গ্রহণ করতে আপনার নাম লিখুন।', 'no_name');
  const cfg = await loadConfig();
  const doc = await mutateDoc(id, d => {
    if (!sameSecret(secret, d.token) || d.kind !== 'quotation' || d.status === 'draft') throw new HttpError(404, 'Not found', 'not_found');
    if (d.status === 'accepted' || d.status === 'converted') throw new HttpError(409, 'This quotation is already accepted.', 'already');
    if (d.status === 'rejected') throw new HttpError(409, 'This quotation was closed. Please contact us for a new one.', 'closed');
    if (d.dueDate && d.dueDate < today()) throw new HttpError(409, 'This quotation has expired. Please contact us for an updated one.', 'expired');
    const pk = (d.packages || []).filter(p => p.lineIds.length);
    const packageId = clean(body?.packageId, 24);
    if (pk.length && !pk.some(p => p.id === packageId)) throw new HttpError(400, 'Choose a package. · একটি প্যাকেজ বাছুন।', 'no_package');
    const optional = new Set(d.lines.filter(l => l.optional).map(l => l.id));
    const addons = (Array.isArray(body?.addons) ? body.addons : []).map((x: unknown) => String(x)).filter((x: string) => optional.has(x)).slice(0, 50);
    d.status = 'accepted';
    d.chosenPackage = pk.length ? packageId : undefined;
    d.addons = addons.length ? addons : undefined;
    // A promo discount follows what the client picked (it was worked out on the package shown first)
    d.lines = repricePromoLines(d, cfg.currencies);
    d.acceptance = { name, at: new Date().toISOString(), packageId: d.chosenPackage, addons: d.addons, note: clean(body?.note, 500, true) || undefined };
    return d;
  }, cfg);
  notifyAccepted(doc, cfg, origin).catch(() => false);
  const { token: _t, ...pub } = doc;
  return { doc: { ...pub, token: '' }, cfg: publicConfig(cfg) };
};

const notifyAccepted = async (d: BillingDoc, cfg: BillingConfig, origin: string) => {
  const to = cfg.company.email;
  const integrations = await loadIntegrations();
  if (!to || !integrations.resend?.apiKey) return false;
  if (!(await ownerAlertOn('quote', 'email'))) return false; // Settings → Notifications
  const t = computeTotals(d, cfg.currencies);
  const cur = currencyOf(d.currency, cfg.currencies);
  const pkg = activePackage(d);
  const addons = d.lines.filter(l => d.addons?.includes(l.id)).map(l => l.title);
  const html = `<div style="font-family:Arial,sans-serif;max-width:560px;margin:auto;color:#1b0b3a">
  <h2 style="margin:0 0 8px">Quotation ${escHtml(d.number || '')} accepted ✓</h2>
  <p><b>${escHtml(d.acceptance?.name || '')}</b> (${escHtml(d.client.company || d.client.name)}) accepted it on ${escHtml((d.acceptance?.at || '').slice(0, 16).replace('T', ' '))} UTC.</p>
  <p>Total: <b>${escHtml(money(t.total, cur))}</b>${pkg ? ` · package <b>${escHtml(pkg.name)}</b>` : ''}${addons.length ? `<br>Add-ons: ${addons.map(escHtml).join(', ')}` : ''}</p>
  ${d.acceptance?.note ? `<p>Note: ${escHtml(d.acceptance.note)}</p>` : ''}
  <p><a href="${escHtml(origin)}/#admin">Open the dashboard</a> → Billing → the quotation → “Accepted → make invoice”.</p></div>`;
  return sendMail(integrations, to, `Accepted: ${d.number} · ${d.client.company || d.client.name} · ${money(t.total, cur)}`, html);
};

/** "Is this document genuine?": number AND exact amount must match. No client data is returned. */
export const verifyDocument = async (number: unknown, amount: unknown) => {
  const n = clean(number, 30).toUpperCase();
  const a = Number(amount);
  if (!/^[A-Z0-9]+-\d{4}-\d{4,}$/.test(n) || !Number.isFinite(a)) return null;
  const cfg = await loadConfig();
  const idx = await listIndex();
  for (const s of idx) {
    if (s.status === 'draft') continue;
    const cur = cfg.currencies.find(c => c.code === s.currency);
    const scale = 10 ** (cur?.decimals ?? 2);
    if (s.number === n && Math.round(a * scale) === s.total) return { kind: s.kind, number: n, date: s.issueDate, amount: s.total / scale, currency: s.currency, status: s.status };
    // Receipts live inside invoices; every invoice with payments is checked, whatever the numbering prefixes are now.
    if (s.kind === 'invoice' && s.receiptList) {
      const p = s.receiptList.find(x => x.number === n);
      if (p && Math.round(Math.abs(a) * scale) === Math.abs(p.amount)) return { kind: 'receipt' as const, number: n, date: p.date, amount: p.amount / scale, currency: s.currency, status: p.amount < 0 ? 'refund' : 'payment' };
      continue;
    }
    // An index entry written before receiptList existed: read the document (once it is saved again, it has the list).
    if (s.kind === 'invoice' && (s.receipts ?? (s.paid !== 0 ? 1 : 0)) > 0) {
      const d = await getDoc<BillingDoc>(docPath(s.id));
      const p = d?.data.payments.find(x => x.number === n);
      if (p && Math.round(Math.abs(a) * scale) === Math.abs(p.amount)) return { kind: 'receipt' as const, number: n, date: p.paidAt.slice(0, 10), amount: p.amount / scale, currency: s.currency, status: p.amount < 0 ? 'refund' : 'payment' };
    }
  }
  return null;
};

/* ------------------------------------------------------------------ emails (in the document's language) */

export const escHtml = (v: string) => v.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));

/** Link that opens this receipt on the client's page (with its own PDF download). */
export const receiptLink = (origin: string, d: BillingDoc, paymentId: string) => `${origin}/i/${d.id}.${d.token}?r=${encodeURIComponent(paymentId)}`;
/** Link that opens the document on the client's page. */
export const docLink = (origin: string, d: BillingDoc) => `${origin}/i/${d.id}.${d.token}`;

type Lang = 'en' | 'bn' | 'ar';
const ML: Record<string, Record<Lang, string>> = {
  hello: { en: 'Assalamu alaikum', bn: 'আসসালামু আলাইকুম', ar: 'السلام عليكم' },
  invoice: { en: 'Invoice', bn: 'ইনভয়েস', ar: 'فاتورة' },
  quotation: { en: 'Quotation', bn: 'কোটেশন', ar: 'عرض سعر' },
  receipt: { en: 'Receipt', bn: 'রসিদ', ar: 'إيصال' },
  refund: { en: 'Refund receipt', bn: 'ফেরতের রসিদ', ar: 'إيصال استرداد' },
  received: { en: 'Payment received', bn: 'পেমেন্ট পেয়েছি', ar: 'تم استلام الدفعة' },
  hereInvoice: { en: 'Here is your invoice', bn: 'আপনার ইনভয়েস পাঠালাম', ar: 'مرفق فاتورتكم' },
  hereQuote: { en: 'Here is our quotation', bn: 'আমাদের কোটেশন পাঠালাম', ar: 'مرفق عرض السعر' },
  forP: { en: 'for', bn: '—', ar: 'لـ' },
  no: { en: 'Number', bn: 'নম্বর', ar: 'الرقم' },
  date: { en: 'Date', bn: 'তারিখ', ar: 'التاريخ' },
  valid: { en: 'Valid until', bn: 'মেয়াদ', ar: 'صالح حتى' },
  due: { en: 'Due date', bn: 'শেষ তারিখ', ar: 'تاريخ الاستحقاق' },
  total: { en: 'Total', bn: 'সর্বমোট', ar: 'الإجمالي' },
  paid: { en: 'Paid', bn: 'পরিশোধিত', ar: 'المدفوع' },
  paidToDate: { en: 'Paid to date', bn: 'এ পর্যন্ত পরিশোধ', ar: 'المدفوع حتى الآن' },
  balance: { en: 'Balance due', bn: 'বাকি', ar: 'المتبقي' },
  method: { en: 'Method', bn: 'মাধ্যম', ar: 'الطريقة' },
  viewDoc: { en: 'View & download PDF', bn: 'দেখুন ও PDF ডাউনলোড করুন', ar: 'عرض وتنزيل PDF' },
  viewQuote: { en: 'View, choose & accept online', bn: 'দেখুন, বেছে নিন ও অনলাইনে গ্রহণ করুন', ar: 'اعرض واختر ووافق عبر الإنترنت' },
  payHint: { en: 'You can pay with the Bangla QR on the invoice. Please write the invoice number as the reference.', bn: 'ইনভয়েসের বাংলা QR স্ক্যান করে পরিশোধ করুন, রেফারেন্সে ইনভয়েস নম্বর লিখুন।', ar: 'يمكنكم الدفع عبر رمز QR في الفاتورة مع كتابة رقم الفاتورة في المرجع.' },
  quoteHint: { en: 'Accept it on the link, or reply to this email, and we will start.', bn: 'লিংকে গিয়ে গ্রহণ করুন অথবা এই ইমেইলের উত্তর দিন, আমরা কাজ শুরু করব।', ar: 'وافقوا عبر الرابط أو ردّوا على هذه الرسالة وسنبدأ العمل.' },
  thanksGot: { en: 'Thank you — we have received', bn: 'ধন্যবাদ — আমরা পেয়েছি', ar: 'شكراً لكم — استلمنا' },
  returned: { en: 'We have returned', bn: 'আমরা ফেরত দিয়েছি', ar: 'أعدنا' },
  forInv: { en: 'for invoice', bn: 'ইনভয়েস', ar: 'للفاتورة' },
  full: { en: 'Paid in full', bn: 'সম্পূর্ণ পরিশোধিত', ar: 'مدفوعة بالكامل' },
  part: { en: 'Partly paid', bn: 'আংশিক পরিশোধিত', ar: 'مدفوعة جزئياً' },
  rest: { en: 'The remaining amount can be paid with the Bangla QR on the invoice.', bn: 'বাকি টাকা ইনভয়েসের বাংলা QR দিয়ে পরিশোধ করা যাবে।', ar: 'يمكن دفع المبلغ المتبقي عبر رمز QR في الفاتورة.' },
};
/** Emails and messages go in the document's main language (English for bilingual documents). */
const langOf = (d: BillingDoc): Lang => primaryLang(printOf(d));
export const bnNum = (s: string) => s.replace(/\d/g, x => '০১২৩৪৫৬৭৮৯'[Number(x)]);

/** The shared email frame: brand header, a table of facts, one button. */
export const mailFrame = (cfg: BillingConfig, lang: Lang, title: string, intro: string, rows: [string, string, boolean?][], button: [string, string], foot: string, badge?: [string, boolean]) => {
  const dir = lang === 'ar' ? 'rtl' : 'ltr';
  const font = lang === 'bn' ? "'Hind Siliguri',Arial,sans-serif" : lang === 'ar' ? "'Noto Kufi Arabic',Tahoma,Arial,sans-serif" : 'Arial,Helvetica,sans-serif';
  const name = lang === 'bn' ? cfg.company.nameAlt || cfg.company.name : lang === 'ar' ? cfg.company.nameAr || cfg.company.name : cfg.company.name;
  const row = ([l, v, strong]: [string, string, boolean?]) => `<tr><td style="padding:6px 0;color:#6b6185">${l}</td><td style="padding:6px 0;text-align:${dir === 'rtl' ? 'left' : 'right'};${strong ? 'font-weight:700;' : ''}color:#1b0b3a">${v}</td></tr>`;
  return `
<div dir="${dir}" style="font-family:${font};max-width:560px;margin:auto;border:1px solid #e7e0f5;border-radius:14px;overflow:hidden;text-align:${dir === 'rtl' ? 'right' : 'left'}">
  <div style="background:linear-gradient(118deg,#7c3aed,#c026d3 45%,#3b0764);color:#fff;padding:22px 24px">
    <div style="font-size:12px;opacity:.85">${escHtml(name)}</div>
    <div style="font-size:22px;font-weight:700;margin-top:4px">${title}</div>
  </div>
  <div style="padding:22px 24px">
    <p style="margin:0 0 14px;color:#1b0b3a">${intro}</p>
    <table style="width:100%;border-collapse:collapse;font-size:14px">${rows.map(row).join('')}</table>
    ${badge ? `<p style="margin:16px 0 0;display:inline-block;padding:6px 12px;border-radius:99px;font-weight:700;font-size:13px;background:${badge[1] ? '#dcfce7;color:#15803d' : '#fef3c7;color:#b45309'}">${badge[0]}</p>` : ''}
    <p style="margin:22px 0 8px"><a href="${escHtml(button[1])}" style="display:inline-block;background:linear-gradient(90deg,#7c3aed,#c026d3);color:#fff;text-decoration:none;font-weight:700;padding:12px 22px;border-radius:99px">${button[0]}</a></p>
    ${foot ? `<p style="color:#6b6185;font-size:13px">${foot}</p>` : ''}
  </div>
  <div style="background:#12042b;color:#e9d5ff;font-size:12px;padding:12px 24px">${escHtml(name)}${cfg.company.website ? ` · ${escHtml(cfg.company.website)}` : ''}${cfg.company.phone ? ` · ${escHtml(cfg.company.phone)}` : ''}</div>
</div>`;
};

/**
 * Emails the receipt for one payment to the client (when the email service is set up and the client
 * has an email address). Says plainly whether the invoice is now paid in full or what is still due.
 */
export const emailReceipt = async (d: BillingDoc, paymentId: string, origin: string): Promise<boolean> => {
  const to = d.client.email;
  const p = d.payments.find(x => x.id === paymentId);
  if (!to || !p) return false;
  const integrations = await loadIntegrations();
  if (!integrations.resend?.apiKey) return false;
  const cfg = await loadConfig();
  const lang = langOf(d);
  const tx = (k: keyof typeof ML) => ML[k][lang];
  const cur = currencyOf(d.currency, cfg.currencies);
  const m = (x: number) => escHtml(money(x, cur, { bn: lang === 'bn' }));
  const n = (x: string) => escHtml(lang === 'bn' ? bnNum(x) : x);
  const t = computeTotals(d, cfg.currencies);
  const idx = d.payments.findIndex(x => x.id === p.id);
  const paidToDate = d.payments.slice(0, idx + 1).reduce((s2, x) => s2 + x.amount, 0);
  const due = Math.max(0, t.total - paidToDate);
  const refund = p.amount < 0;
  const status = refund ? tx('refund') : due <= 0 ? tx('full') : tx('part');
  const html = mailFrame(cfg, lang, `${refund ? tx('refund') : tx('received')} · ${n(p.number)}`,
    `${tx('hello')} ${escHtml(d.client.name)},<br>${refund ? tx('returned') : tx('thanksGot')} <b>${m(Math.abs(p.amount))}</b> ${tx('forInv')} <b>${n(d.number || '')}</b>.`,
    [[tx('receipt'), n(p.number)], [tx('date'), n(p.paidAt.slice(0, 10))], [tx('method'), escHtml(p.method) + (p.reference ? ` · ${n(p.reference)}` : '')],
      [tx('total'), m(t.total)], [tx('paidToDate'), m(paidToDate)], [tx('balance'), m(due), true]],
    [tx('viewDoc'), receiptLink(origin, d, p.id)], due > 0 && !refund ? tx('rest') : '', [status, due <= 0 && !refund]);
  return sendMail(integrations, to, `${tx('receipt')} ${p.number} · ${d.number} · ${status}`, html);
};

/**
 * Emails a sent quotation or an issued invoice to the client: the total, what is due (invoice) or how
 * long the price holds (quotation), and a button to the client's page with its PDF download.
 */
export const emailDocument = async (d: BillingDoc, origin: string): Promise<'sent' | 'no_email' | 'not_set_up' | 'draft' | 'failed'> => {
  if (d.status === 'draft') return 'draft';
  // WhatsApp notice to the client with the link (Settings → Integrations → WhatsApp; off unless switched on)
  if (d.kind === 'invoice' && d.client.phone) {
    const c = await loadConfig();
    queueWhatsApp('invoice_sent', { to: d.client.phone, values: [d.client.name, d.number || '', money(computeTotals(d, c.currencies).total, currencyOf(d.currency, c.currencies)), docLink(origin, d)] });
  }
  const to = d.client.email;
  if (!to) return 'no_email';
  const integrations = await loadIntegrations();
  if (!integrations.resend?.apiKey || !integrations.resend.from) return 'not_set_up';
  const cfg = await loadConfig();
  const lang = langOf(d);
  const tx = (k: keyof typeof ML) => ML[k][lang];
  const cur = currencyOf(d.currency, cfg.currencies);
  const m = (x: number) => escHtml(money(x, cur, { bn: lang === 'bn' }));
  const n = (x: string) => escHtml(lang === 'bn' ? bnNum(x) : x);
  const t = computeTotals(d, cfg.currencies);
  const q = d.kind === 'quotation';
  const word = q ? tx('quotation') : tx('invoice');
  const items = d.lines.filter(l => !l.optional).slice(0, 12).map(l => `<li style="margin:2px 0">${escHtml((lang !== 'en' && l.titleAlt) || l.title)}</li>`).join('');
  const html = mailFrame(cfg, lang, `${word} · ${n(d.number || '')}`,
    `${tx('hello')} ${escHtml(d.client.name)},<br>${q ? tx('hereQuote') : tx('hereInvoice')}${d.project?.title ? ` ${tx('forP')} <b>${escHtml(d.project.title)}</b>` : ''}.${items ? `<ul style="margin:12px 0 0;padding-${lang === 'ar' ? 'right' : 'left'}:18px;font-size:14px">${items}</ul>` : ''}`,
    [[tx('no'), n(d.number || '')], [tx('date'), n(d.issueDate || '')], ...(d.dueDate ? [[q ? tx('valid') : tx('due'), n(d.dueDate)] as [string, string]] : []),
      [tx('total'), m(t.total), q], ...(!q && t.paid ? [[tx('paid'), m(t.paid)] as [string, string]] : []), ...(!q ? [[tx('balance'), m(Math.max(0, t.balance)), true] as [string, string, boolean]] : [])],
    [q ? tx('viewQuote') : tx('viewDoc'), docLink(origin, d)], q ? tx('quoteHint') : tx('payHint'));
  const subject = `${word} ${d.number} · ${money(t.total, cur)}${d.project?.title ? ` · ${d.project.title}` : ''}`;
  return (await sendMail(integrations, to, subject, html)) ? 'sent' : 'failed';
};
