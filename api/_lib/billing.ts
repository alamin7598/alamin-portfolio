import { randomBytes, timingSafeEqual } from 'node:crypto';
import { ConflictError, createDoc, deleteDoc, getDoc, getDocForUpdate, listDocs, putDoc } from './store.js';
import { HttpError } from './http.js';
import { loadSiteDoc } from './booking.js';
import { loadIntegrations } from './integrations.js';
import { sendMail } from './mail.js';
import {
  DEFAULT_BILLING, DEFAULT_CURRENCIES, computeTotals, currencyOf, money, formatDocNumber, mergeBilling, paymentStatus,
  type BillingConfig, type BillingDoc, type CatalogItem, type Currency, type Line, type NumberScope, type Party, type Payment,
} from '../../shared/billing.js';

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
  if (!c.phone || !c.email || !c.address || !c.website) {
    // Until billing settings are saved, documents use the contact details from the site's settings.
    const s = (await loadSiteDoc().catch(() => null))?.data.settings || {};
    cfg.company = { ...c, phone: c.phone || s.phone || '', email: c.email || s.email || '', address: c.address || s.address || '', website: c.website || s.website || '' };
  }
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
  const cur = currencies.find(c => c.code === clean(x?.currency, 3).toUpperCase())?.code || 'BDT';
  return {
    id: clean(x?.id, 30).replace(/[^\w-]/g, '') || newId(),
    category: clean(x?.category, 40) || 'Other',
    title, titleAlt: clean(x?.titleAlt, 200) || undefined, detail: clean(x?.detail, 400) || undefined,
    price: int(x?.price, 0, 1e13, 0), currency: cur, unit: clean(x?.unit, 20) || undefined,
    yearly: x?.yearly ? true : undefined, active: x?.active !== false,
  };
};

export const saveConfig = async (input: any): Promise<BillingConfig> => {
  const d = DEFAULT_BILLING;
  // Parts the request leaves out keep their current values (only what is sent changes).
  const cur = mergeBilling((await getDoc<Partial<BillingConfig>>(CONFIG))?.data);
  const i = input && typeof input === 'object' ? input : {};
  const body = { ...cur, ...i, company: { ...cur.company, ...(i.company || {}) }, fx: { ...cur.fx, ...(i.fx || {}), rates: { ...cur.fx.rates, ...(i.fx?.rates || {}) } },
    prefixes: { ...cur.prefixes, ...(i.prefixes || {}) }, terms: { ...cur.terms, ...(i.terms || {}) }, tax: { ...cur.tax, ...(i.tax || {}) } };
  const currencies = (Array.isArray(body?.currencies) ? body.currencies : d.currencies).map(cleanCurrency).filter(Boolean).slice(0, 20) as Currency[];
  if (!currencies.some(c => c.code === 'BDT')) currencies.unshift(d.currencies[0]);
  const rates: Record<string, number> = {};
  for (const c of currencies) if (c.code !== 'BDT') rates[c.code] = num(body?.fx?.rates?.[c.code], 0, 1e6, 0);
  const cfg: BillingConfig = {
    company: {
      name: clean(body?.company?.name, 80) || d.company.name, nameAlt: clean(body?.company?.nameAlt, 80),
      tagline: clean(body?.company?.tagline, 120), taglineAlt: clean(body?.company?.taglineAlt, 120),
      phone: clean(body?.company?.phone, 60), email: clean(body?.company?.email, 120), website: clean(body?.company?.website, 120), address: clean(body?.company?.address, 200),
      logo: url(body?.company?.logo), initials: clean(body?.company?.initials, 3) || 'AA', signature: url(body?.company?.signature),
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
    catalog: (Array.isArray(body?.catalog) ? body.catalog : d.catalog).slice(0, 300).map((x: any) => cleanCatalogItem(x, currencies)).filter(Boolean) as CatalogItem[],
    terms: { quotation: clean(body?.terms?.quotation, 1200, true), invoice: clean(body?.terms?.invoice, 1200, true) },
    footer: clean(body?.footer, 160),
    tax: { rate: num(body?.tax?.rate, 0, 50, 0), label: clean(body?.tax?.label, 20) || 'VAT' },
    dueDays: int(body?.dueDays, 0, 365, 7),
    validDays: int(body?.validDays, 0, 365, 15),
  };
  await putDoc(CONFIG, cfg);
  return cfg;
};

/* ------------------------------------------------------------------ clients */

export type Client = Party & { id: string; currency?: string; alt?: 'bn' | 'ar' | ''; notes?: string; createdAt: string };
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
    saved = { ...p, id, currency: clean(body?.currency, 3).toUpperCase() || undefined, alt: ['bn', 'ar', ''].includes(body?.alt) ? body.alt : 'bn', notes: clean(body?.notes, 600, true), createdAt: old?.createdAt || new Date().toISOString() };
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
};
type Index = { docs: Summary[] };

const summarize = (d: BillingDoc, cfg: BillingConfig): Summary => {
  const t = computeTotals(d, cfg.currencies);
  return {
    id: d.id, kind: d.kind, number: d.number, status: d.status, clientId: d.clientId, clientName: d.client.company || d.client.name,
    currency: d.currency, total: t.total, paid: t.paid, issueDate: d.issueDate, dueDate: d.dueDate,
    title: d.project?.title || d.lines[0]?.title || '', updatedAt: d.updatedAt, receipts: d.payments.length,
    renewals: d.status === 'void' ? [] : d.lines.filter(l => l.renewsOn).map(l => ({ title: l.title, date: l.renewsOn! })),
  };
};

export const listIndex = async (): Promise<Summary[]> => {
  const cur = await getDoc<Index>(INDEX);
  if (cur) return cur.data.docs;
  // First run or a lost index: rebuild from the documents themselves.
  const cfg = await loadConfig();
  const paths = await listDocs('billing/docs/');
  const docs = (await Promise.all(paths.map(p => getDoc<BillingDoc>(p)))).filter(Boolean).map(x => summarize(x!.data, cfg));
  docs.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  if (docs.length) await update<Index>(INDEX, { docs: [] }, () => ({ docs }));
  return docs;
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
const mutateDoc = async (id: unknown, fn: (d: BillingDoc) => BillingDoc | Promise<BillingDoc>, cfg?: BillingConfig): Promise<BillingDoc> => {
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

const cleanLine = (l: any, currencies: string[]): Line => {
  const pc = clean(l?.priceCurrency, 3).toUpperCase();
  const price = int(l?.price, 0, 1e13, 0);
  const listPrice = int(l?.listPrice, 0, 1e13, 0);
  return {
    id: clean(l?.id, 24) || newId(),
    title: clean(l?.title, 200) || 'Item',
    titleAlt: clean(l?.titleAlt, 200) || undefined,
    detail: clean(l?.detail, 400) || undefined,
    category: clean(l?.category, 30) || undefined,
    qty: num(l?.qty, 0, 1e6, 1),
    price,
    listPrice: listPrice > price ? listPrice : undefined,
    priceCurrency: currencies.includes(pc) ? pc : undefined,
    cardPurchase: !!l?.cardPurchase && !!pc,
    renewsOn: ymd(l?.renewsOn) || undefined,
    unit: clean(l?.unit, 20) || undefined,
  };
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
  const locked = !!existing && existing.payments.length > 0; // money already received: the amounts stay as issued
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
    clientId: client?.id || existing!.clientId,
    client: existing && existing.status !== 'draft' && !client ? existing.client : cleanParty(client || existing!.client),
    currency: locked ? existing!.currency : currency,
    alt: ['bn', 'ar', ''].includes(body?.alt) ? body.alt : (client?.alt ?? 'bn'),
    issueDate: ymd(body?.issueDate) || existing?.issueDate || null,
    dueDate: ymd(body?.dueDate) || existing?.dueDate || null,
    project: { title: clean(body?.project?.title, 160) || undefined, ref: clean(body?.project?.ref, 60) || undefined, period: clean(body?.project?.period, 80) || undefined },
    lines: locked ? existing!.lines : lines,
    discount: locked ? existing!.discount : { type: body?.discount?.type === 'percent' ? 'percent' : 'amount', value: body?.discount?.type === 'percent' ? num(body?.discount?.value, 0, 100, 0) : int(body?.discount?.value, 0, 1e13, 0) },
    tax: locked ? existing!.tax : { rate: num(body?.tax?.rate, 0, 50, cfg.tax.rate), label: clean(body?.tax?.label, 20) || cfg.tax.label },
    fx: locked ? existing!.fx : { rates, cardFeePct: num(body?.fx?.cardFeePct, 0, 50, cfg.fx.cardFeePct), note: clean(body?.fx?.note, 160) || cfg.fx.note },
    showBdt: body?.showBdt !== false,
    notes: clean(body?.notes, 1500, true) || undefined,
    terms: clean(body?.terms, 1500, true) || undefined,
    scope: clean(body?.scope, 3000, true) || undefined,
    timeline: clean(body?.timeline, 1500, true) || undefined,
    payments: existing?.payments || [],
    token: existing?.token || randomBytes(18).toString('base64url'),
    quotationId: existing?.quotationId,
    convertedInvoiceId: existing?.convertedInvoiceId,
    createdAt: existing?.createdAt || now,
    updatedAt: now,
    issuedAt: existing?.issuedAt,
  };
  if (!draft.lines.length) throw new HttpError(400, 'Add at least one line.', 'no_lines');
  const t = computeTotals(draft, cfg.currencies);
  if (t.missingRates.length) throw new HttpError(400, `Add the exchange rate for ${t.missingRates.join(', ')} (BDT per 1 unit).`, 'missing_rate');
  return draft;
};

/** Invoice: give the number and dates. Quotation: give the number and mark it sent. */
export const issueDoc = async (id: unknown): Promise<BillingDoc> => {
  const cfg = await loadConfig();
  const kind = (await loadDoc(id)).kind;
  const number = numberOnce(kind, cfg);
  return mutateDoc(id, async d => {
    if (d.status !== 'draft') throw new HttpError(409, 'Already issued.', 'issued');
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
  const q = await mutateDoc(id, d => {
    if (d.kind !== 'quotation' || d.status === 'draft' || d.status === 'converted') throw new HttpError(409, 'Send the quotation first.', 'bad_state');
    d.status = 'converted';
    d.convertedInvoiceId = invId;
    return d;
  }, cfg);
  const now = new Date().toISOString();
  const inv: BillingDoc = {
    ...q, id: invId, kind: 'invoice', number: null, status: 'draft', issueDate: null, dueDate: null, payments: [],
    token: randomBytes(18).toString('base64url'), quotationId: q.id, convertedInvoiceId: undefined,
    project: { ...q.project, ref: q.project?.ref || q.number || undefined }, terms: cfg.terms.invoice || q.terms,
    createdAt: now, updatedAt: now, issuedAt: undefined,
  };
  return createNewDoc(inv, cfg);
};

export const duplicateDoc = async (id: unknown): Promise<BillingDoc> => {
  const src = await loadDoc(id);
  const now = new Date().toISOString();
  return createNewDoc({
    ...src, id: newId(), number: null, status: 'draft', issueDate: null, dueDate: null, payments: [], token: randomBytes(18).toString('base64url'),
    quotationId: undefined, convertedInvoiceId: undefined, voidReason: undefined, createdAt: now, updatedAt: now, issuedAt: undefined,
    lines: src.lines.map(l => ({ ...l, id: newId() })),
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
    d.payments = d.payments.filter(p => p.id !== paymentId);
    if (d.status !== 'void') { const t = computeTotals(d, cfg.currencies); d.status = paymentStatus(t.total, t.paid); }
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
  const d = await loadDoc(id);
  if (d.status !== 'draft') throw new HttpError(409, 'Only drafts can be deleted. Void an issued invoice instead.', 'bad_state');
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
  const cfg = await loadConfig();
  const { token: _t, ...doc } = d.data;
  return { doc: { ...doc, token: '' }, cfg: { ...cfg, fx: { ...cfg.fx } } };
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
    if (s.kind === 'invoice' && (s.receipts ?? (s.paid !== 0 ? 1 : 0)) > 0) {
      const d = await getDoc<BillingDoc>(docPath(s.id));
      const p = d?.data.payments.find(x => x.number === n);
      if (p && Math.round(Math.abs(a) * scale) === Math.abs(p.amount)) return { kind: 'receipt' as const, number: n, date: p.paidAt.slice(0, 10), amount: p.amount / scale, currency: s.currency, status: p.amount < 0 ? 'refund' : 'payment' };
    }
  }
  return null;
};

/* ------------------------------------------------------------------ receipt email */

const escHtml = (v: string) => v.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));

/** Link that opens this receipt on the client's page (with its own PDF download). */
export const receiptLink = (origin: string, d: BillingDoc, paymentId: string) => `${origin}/i/${d.id}.${d.token}?r=${encodeURIComponent(paymentId)}`;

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
  const cur = currencyOf(d.currency, cfg.currencies);
  const t = computeTotals(d, cfg.currencies);
  const idx = d.payments.findIndex(x => x.id === p.id);
  const paidToDate = d.payments.slice(0, idx + 1).reduce((s2, x) => s2 + x.amount, 0);
  const due = Math.max(0, t.total - paidToDate);
  const bn = d.alt === 'bn';
  const refund = p.amount < 0;
  const status = refund ? 'Refund' : due <= 0 ? 'Paid in full' : 'Partly paid';
  const statusBn = refund ? 'ফেরত' : due <= 0 ? 'সম্পূর্ণ পরিশোধিত' : 'আংশিক পরিশোধিত';
  const link = receiptLink(origin, d, p.id);
  const row = (l: string, v: string, strong = false) => `<tr><td style="padding:6px 0;color:#6b6185">${l}</td><td style="padding:6px 0;text-align:right;${strong ? 'font-weight:700;color:#1b0b3a' : 'color:#1b0b3a'}">${v}</td></tr>`;
  const html = `
<div style="font-family:Arial,Helvetica,sans-serif;max-width:560px;margin:auto;border:1px solid #e7e0f5;border-radius:14px;overflow:hidden">
  <div style="background:linear-gradient(118deg,#7c3aed,#c026d3 45%,#3b0764);color:#fff;padding:22px 24px">
    <div style="font-size:12px;letter-spacing:2px;text-transform:uppercase;opacity:.85">${escHtml(cfg.company.name)}</div>
    <div style="font-size:22px;font-weight:700;margin-top:4px">${refund ? 'Refund receipt' : 'Payment received'} · ${escHtml(p.number)}</div>
    ${bn ? `<div style="font-size:15px;color:#fde68a;margin-top:2px">${refund ? 'ফেরতের রসিদ' : 'পেমেন্ট পেয়েছি'} — ধন্যবাদ</div>` : ''}
  </div>
  <div style="padding:22px 24px">
    <p style="margin:0 0 14px;color:#1b0b3a">Assalamu alaikum ${escHtml(d.client.name)},<br>${refund ? 'We have returned' : 'Thank you — we have received'} <b>${escHtml(money(Math.abs(p.amount), cur))}</b> for invoice <b>${escHtml(d.number || '')}</b>.</p>
    <table style="width:100%;border-collapse:collapse;font-size:14px">
      ${row('Receipt', escHtml(p.number))}
      ${row('Date', escHtml(p.paidAt.slice(0, 10)))}
      ${row('Method', escHtml(p.method) + (p.reference ? ` · ${escHtml(p.reference)}` : ''))}
      ${row('Invoice total', escHtml(money(t.total, cur)))}
      ${row('Paid to date', escHtml(money(paidToDate, cur)))}
      ${row('Balance due', escHtml(money(due, cur)), true)}
    </table>
    <p style="margin:16px 0 0;display:inline-block;padding:6px 12px;border-radius:99px;font-weight:700;font-size:13px;background:${due <= 0 && !refund ? '#dcfce7;color:#15803d' : '#fef3c7;color:#b45309'}">${status}${bn ? ` · ${statusBn}` : ''}</p>
    <p style="margin:22px 0 8px"><a href="${escHtml(link)}" style="display:inline-block;background:linear-gradient(90deg,#7c3aed,#c026d3);color:#fff;text-decoration:none;font-weight:700;padding:12px 22px;border-radius:99px">View receipt &amp; download PDF</a></p>
    ${due > 0 && !refund ? `<p style="color:#6b6185;font-size:13px">The remaining ${escHtml(money(due, cur))} can be paid with the Bangla QR on the invoice.</p>` : ''}
  </div>
  <div style="background:#12042b;color:#e9d5ff;font-size:12px;padding:12px 24px">${escHtml(cfg.company.name)}${cfg.company.website ? ` · ${escHtml(cfg.company.website)}` : ''}${cfg.company.phone ? ` · ${escHtml(cfg.company.phone)}` : ''}</div>
</div>`;
  const subject = `${refund ? 'Refund' : 'Receipt'} ${p.number} · ${d.number} · ${status}`;
  return sendMail(integrations, to, subject, html);
};

/* ------------------------------------------------------------------ quotation / invoice email */

/** Link that opens the document on the client's page. */
export const docLink = (origin: string, d: BillingDoc) => `${origin}/i/${d.id}.${d.token}`;

/**
 * Emails a sent quotation or an issued invoice to the client: the total, what is due (invoice) or how
 * long the price holds (quotation), and a button to the client's page with its PDF download.
 */
export const emailDocument = async (d: BillingDoc, origin: string): Promise<'sent' | 'no_email' | 'not_set_up' | 'draft' | 'failed'> => {
  if (d.status === 'draft') return 'draft';
  const to = d.client.email;
  if (!to) return 'no_email';
  const integrations = await loadIntegrations();
  if (!integrations.resend?.apiKey || !integrations.resend.from) return 'not_set_up';
  const cfg = await loadConfig();
  const cur = currencyOf(d.currency, cfg.currencies);
  const t = computeTotals(d, cfg.currencies);
  const bn = d.alt === 'bn';
  const q = d.kind === 'quotation';
  const word = q ? 'Quotation' : 'Invoice';
  const wordBn = q ? 'কোটেশন' : 'ইনভয়েস';
  const due = Math.max(0, t.balance);
  const link = docLink(origin, d);
  const row = (l: string, v: string, strong = false) => `<tr><td style="padding:6px 0;color:#6b6185">${l}</td><td style="padding:6px 0;text-align:right;${strong ? 'font-weight:700;' : ''}color:#1b0b3a">${v}</td></tr>`;
  const items = d.lines.slice(0, 12).map(l => `<li style="margin:2px 0">${escHtml(l.title)}</li>`).join('') + (d.lines.length > 12 ? `<li>… ${d.lines.length - 12} more</li>` : '');
  const html = `
<div style="font-family:Arial,Helvetica,sans-serif;max-width:560px;margin:auto;border:1px solid #e7e0f5;border-radius:14px;overflow:hidden">
  <div style="background:linear-gradient(118deg,#7c3aed,#c026d3 45%,#3b0764);color:#fff;padding:22px 24px">
    <div style="font-size:12px;letter-spacing:2px;text-transform:uppercase;opacity:.85">${escHtml(cfg.company.name)}</div>
    <div style="font-size:22px;font-weight:700;margin-top:4px">${word} · ${escHtml(d.number || '')}</div>
    ${bn ? `<div style="font-size:15px;color:#fde68a;margin-top:2px">${wordBn}</div>` : ''}
  </div>
  <div style="padding:22px 24px">
    <p style="margin:0 0 14px;color:#1b0b3a">Assalamu alaikum ${escHtml(d.client.name)},<br>${q ? 'Here is our quotation' : 'Here is your invoice'}${d.project?.title ? ` for <b>${escHtml(d.project.title)}</b>` : ''}.</p>
    ${items ? `<ul style="margin:0 0 14px;padding-left:18px;color:#1b0b3a;font-size:14px">${items}</ul>` : ''}
    <table style="width:100%;border-collapse:collapse;font-size:14px">
      ${row(q ? 'Quotation no' : 'Invoice no', escHtml(d.number || ''))}
      ${row('Date', escHtml(d.issueDate || ''))}
      ${d.dueDate ? row(q ? 'Valid until' : 'Due date', escHtml(d.dueDate)) : ''}
      ${row('Total', escHtml(money(t.total, cur)), q)}
      ${!q && t.paid ? row('Paid', escHtml(money(t.paid, cur))) : ''}
      ${!q ? row('Balance due', escHtml(money(due, cur)), true) : ''}
    </table>
    <p style="margin:22px 0 8px"><a href="${escHtml(link)}" style="display:inline-block;background:linear-gradient(90deg,#7c3aed,#c026d3);color:#fff;text-decoration:none;font-weight:700;padding:12px 22px;border-radius:99px">View ${word.toLowerCase()} &amp; download PDF</a></p>
    <p style="color:#6b6185;font-size:13px">${q ? 'Reply to this email or message us on WhatsApp to confirm, and we will start.' : 'You can pay with the Bangla QR on the invoice. Please write the invoice number as the reference.'}</p>
    ${bn ? `<p style="color:#6b6185;font-size:13px">${q ? 'নিশ্চিত করতে এই ইমেইলের উত্তর দিন বা হোয়াটসঅ্যাপে জানান।' : 'ইনভয়েসের বাংলা কিউআর স্ক্যান করে পরিশোধ করুন, রেফারেন্সে ইনভয়েস নম্বর লিখুন।'}</p>` : ''}
  </div>
  <div style="background:#12042b;color:#e9d5ff;font-size:12px;padding:12px 24px">${escHtml(cfg.company.name)}${cfg.company.website ? ` · ${escHtml(cfg.company.website)}` : ''}${cfg.company.phone ? ` · ${escHtml(cfg.company.phone)}` : ''}</div>
</div>`;
  const subject = `${word} ${d.number} · ${money(t.total, cur)}${d.project?.title ? ` · ${d.project.title}` : ''}`;
  return (await sendMail(integrations, to, subject, html)) ? 'sent' : 'failed';
};
