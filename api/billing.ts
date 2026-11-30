import { runWaReminders } from './_lib/whatsapp.js';
import { listBookings } from './_lib/booking.js';
import { clientIp, handle, hostHeader, HttpError, json, origin, readBody, type Req, type Res, makeThrottle } from './_lib/http.js';
import { isConfigured } from './_lib/store.js';
import { authorizeRequest } from './_lib/users/access.js';
import {
  acceptQuotation, addPayment, mutateDoc, convertQuotation, emailDocument, emailReceipt, deleteClient, deleteDraft, duplicateDoc, issueDoc, listClients, listIndex, loadConfig, loadDoc,
  publicView, removePayment, saveClient, saveConfig, saveDoc, setQuotationStatus, verifyDocument, voidDoc,
} from './_lib/billing.js';
import { runTutoringReminders } from './_lib/tutoring/reminders.js';
import { runGcalSync } from './_lib/connect/gcal.js';
import { isLiveHost, liveOrigin, maybeRunDaily, reminderStatus, runReminders } from './_lib/reminders.js';
import { safeEqual } from './_lib/auth.js';
import { audit } from './_lib/audit.js';
import { countInvoicePromos, publicPromoCheck } from './_lib/promo.js';
import { computeTotals, currencyOf, money, type BillingDoc } from '../shared/billing.js';

/** One line for the audit log: "INV-2026-0004 · Client name · ৳1,000.00". */
const docLine = (d: BillingDoc) => [d.number || `draft ${d.kind}`, d.client.company || d.client.name, money(computeTotals(d).total, currencyOf(d.currency))].join(' · ');
/** The parts of a document worth comparing in the audit log (not the lines themselves, only their count and the totals). */
const docSnap = (d: BillingDoc) => { const t = computeTotals(d); return { number: d.number, status: d.status, client: d.client.company || d.client.name, currency: d.currency, total: t.total, paid: t.paid, lines: d.lines.length, dueDate: d.dueDate, discount: d.discount, tax: d.tax.rate }; };

const hostOf = (req: Req) => hostHeader(req);

// in-memory rate limit per address and overall (see makeThrottle)
const throttle = makeThrottle({ max: 60, windowMs: 10 * 60_000, globalMax: 1500 });

/**
 * Quotations, invoices and receipts.
 * Public: view (the client's secret link) and verify (number + amount). Everything else needs the owner's login.
 */
export default handle(async (req: Req, res: Res) => {
  if (!isConfigured()) throw new HttpError(503, 'Storage is not connected.', 'not_configured');
  const action = String(req.query.action || '');
  const get = req.method === 'GET' || req.method === 'HEAD';

  if (action === 'view' && get) { throttle(clientIp(req)); return json(res, 200, await publicView(req.query.k)); }
  if (action === 'promo' && get) {
    // Landing pages and the booking form: does this code work, its label, what it takes off. Nothing else.
    throttle(clientIp(req), 30);
    return json(res, 200, await publicPromoCheck(req.query.code, req.query.type, req.query.lang));
  }
  if (action === 'verify' && get) {
    throttle(clientIp(req), 30);
    const found = await verifyDocument(req.query.number, req.query.amount);
    return json(res, 200, { found: !!found, doc: found });
  }

  if (action === 'accept' && req.method === 'POST') {
    // The client's "I accept" on the quotation link (the secret in the body is the permission)
    throttle(clientIp(req), 10);
    if (req.headers['x-requested-with'] !== 'portfolio-doc') throw new HttpError(403, 'Forbidden', 'csrf');
    const accepted = await acceptQuotation(await readBody(req, 20_000), origin(req));
    await audit(req, 'quotation.accept', { who: 'client', entity: 'quotation', id: accepted.doc.id, summary: `${docLine(accepted.doc as BillingDoc)} · ${accepted.doc.acceptance?.name || ''}` });
    return json(res, 200, accepted);
  }

  if (action === 'run_reminders') {
    // For a cron job (Hostinger hPanel → Cron Jobs, or any scheduler): Authorization: Bearer <CRON_SECRET>.
    const secret = String(process.env.CRON_SECRET || '');
    const given = String(req.headers.authorization || '').replace(/^Bearer\s+/i, '').trim();
    if (!secret || secret.length < 16 || !safeEqual(given, secret)) throw new HttpError(401, 'Unauthorized', 'unauthorized');
    if (!isLiveHost(hostOf(req))) throw new HttpError(409, 'Reminders run only on the live address (SITE_URL).', 'not_live');
    const r = await runReminders({ origin: liveOrigin() });
    await runWaReminders({ list: listBookings, origin: liveOrigin() }).catch(() => 0); // WhatsApp booking reminders (when set up)
    await runTutoringReminders({ origin: liveOrigin(), force: true }).catch(() => null); // Tutoring: programs, fees, certificates
    await runGcalSync().catch(() => null); // Google Calendar sync (when switched on)
    await audit(req, 'reminders.run', { who: 'system', entity: 'reminders', summary: `Cron: ${r.sent.filter(x => x.ok).length} sent, ${r.sent.filter(x => !x.ok).length} failed` });
    return json(res, 200, { day: r.day, sent: r.sent.filter(x => x.ok).length, failed: r.sent.filter(x => !x.ok).length, digest: r.digest });
  }

  // The owner, or a staff login whose role has Quotations, invoices & receipts (shared/users.ts; the catalog settings also Store)
  await authorizeRequest(req, 'billing', action);
  const body = get ? {} : await readBody(req);
  // Every change is written to the audit log (Settings → Security → Audit log) once it has succeeded.
  const log = (name: string, detail: Parameters<typeof audit>[2]) => audit(req, name, detail);
  const ok = async (out: unknown, name: string, detail: Parameters<typeof audit>[2]) => { await log(name, detail); return json(res, 200, out); };
  const docOk = (d: BillingDoc, name: string, before?: BillingDoc, extra: Record<string, unknown> = {}) =>
    ok({ doc: d }, `${d.kind}.${name}`, { entity: d.kind, id: d.id, summary: docLine(d), before: before ? docSnap(before) : undefined, after: docSnap(d), ...extra });
  switch (action) {
    case 'config': if (get) return json(res, 200, { config: await loadConfig() }); break;
    case 'config_save': if (!get) {
      const was = await loadConfig();
      const config = await saveConfig(body?.config);
      // Which parts changed; big lists are logged as counts
      const big = new Set(['catalog', 'categories', 'currencies', 'qrs', 'methods', 'termsBn', 'termsAr', 'terms']);
      const keys = (Object.keys(config) as (keyof typeof config)[]).filter(k => JSON.stringify(config[k]) !== JSON.stringify(was[k]));
      const snap = (c: typeof config) => Object.fromEntries(keys.map(k => [k, big.has(k) ? (Array.isArray(c[k]) ? `${(c[k] as unknown[]).length} entries` : 'changed') : c[k]]));
      const area = keys.length && keys.every(k => k === 'catalog' || k === 'categories') ? 'catalog.save' : 'billing.settings_save';
      return ok({ config }, area, { entity: area === 'catalog.save' ? 'catalog' : 'settings', summary: keys.length ? keys.join(', ') : 'no changes', before: snap(was), after: snap(config) });
    } break;
    case 'clients': if (get) return json(res, 200, { clients: await listClients() }); break;
    case 'client_save': if (!get) {
      const before = (await listClients()).find(c => c.id === body?.client?.id);
      const client = await saveClient(body?.client);
      return ok({ client }, before ? 'client.update' : 'client.create', { entity: 'client', id: client.id, summary: client.company || client.name, before, after: client });
    } break;
    case 'client_delete': if (!get) {
      const before = (await listClients()).find(c => c.id === body?.id);
      await deleteClient(String(body?.id || ''));
      return ok({ ok: true }, 'client.delete', { entity: 'client', id: String(body?.id || ''), summary: before?.company || before?.name || '', before });
    } break;
    case 'list': if (get) { maybeRunDaily(hostOf(req)); return json(res, 200, { docs: await listIndex() }); } break;
    case 'reminders_status': if (get) return json(res, 200, { status: await reminderStatus(), live: isLiveHost(hostOf(req)), cron: String(process.env.CRON_SECRET || '').length >= 16 }); break;
    case 'reminders_run': if (!get) {
      const dryRun = body?.dryRun !== false;
      // Real sends only from the live address, so a preview or a test copy never emails a client
      if (!dryRun && !isLiveHost(hostOf(req))) throw new HttpError(409, 'Reminders run only on the live address (SITE_URL).', 'not_live');
      const result = await runReminders({ origin: dryRun ? origin(req) : liveOrigin(), dryRun });
      if (dryRun) return json(res, 200, { result });
      return ok({ result }, 'reminders.run', { entity: 'reminders', summary: `${result.sent.filter(x => x.ok).length} sent, ${result.sent.filter(x => !x.ok).length} failed` });
    } break;
    case 'reminders_pause': if (!get) {
      const d = await mutateDoc(body?.id, x => { x.remindersOff = body?.off === true || undefined; return x; });
      return docOk(d, body?.off === true ? 'reminders_off' : 'reminders_on');
    } break;
    case 'get': if (get) return json(res, 200, { doc: await loadDoc(req.query.id) }); break;
    case 'save': if (!get) {
      const before = typeof body?.doc?.id === 'string' ? await loadDoc(body.doc.id).catch(() => undefined) : undefined;
      return docOk(await saveDoc(body?.doc), before ? 'update' : 'create', before);
    } break;
    case 'issue': if (!get) {
      const doc = await issueDoc(body?.id);
      // Promo lines count as a use of their code once the invoice is issued
      await countInvoicePromos(doc).catch(e => console.error('promo count failed:', e?.message));
      return docOk(doc, doc.kind === 'invoice' ? 'issue' : 'send');
    } break;
    case 'quote_status': if (!get) { const before = await loadDoc(body?.id); return docOk(await setQuotationStatus(body?.id, body?.status), `status_${String(body?.status)}`, before); } break;
    case 'convert': if (!get) { const doc = await convertQuotation(body?.id); return ok({ doc }, 'quotation.convert', { entity: 'quotation', id: String(body?.id || ''), summary: `→ draft invoice ${doc.id}`, invoiceId: doc.id }); } break;
    case 'duplicate': if (!get) { const doc = await duplicateDoc(body?.id); return docOk(doc, 'duplicate', undefined, { from: String(body?.id || '') }); } break;
    case 'pay': if (!get) {
      const { doc, paymentId } = await addPayment(body?.id, body?.payment);
      // The receipt goes to the client's email right away (when email is set up and they have an address)
      const emailed = body?.notify !== false ? await emailReceipt(doc, paymentId, origin(req)).catch(() => false) : false;
      const p = doc.payments.find(x => x.id === paymentId)!;
      return ok({ doc, paymentId, emailed }, p.amount < 0 ? 'payment.refund' : 'payment.add', {
        entity: 'invoice', id: doc.id, summary: `${p.number} · ${money(p.amount, currencyOf(doc.currency))} · ${p.method} · ${doc.number}`, after: { ...p, status: doc.status, emailed },
      });
    } break;
    case 'email_receipt': if (!get) {
      const doc = await loadDoc(body?.id);
      const emailed = await emailReceipt(doc, String(body?.paymentId || ''), origin(req));
      return ok({ emailed }, 'payment.email', { entity: 'invoice', id: doc.id, summary: `${doc.payments.find(x => x.id === body?.paymentId)?.number || ''} → ${doc.client.email || '—'} · ${emailed ? 'sent' : 'not sent'}` });
    } break;
    case 'email_doc': if (!get) {
      const doc = await loadDoc(body?.id);
      const result = await emailDocument(doc, origin(req));
      return ok({ result }, `${doc.kind}.email`, { entity: doc.kind, id: doc.id, summary: `${docLine(doc)} → ${doc.client.email || '—'} · ${result}` });
    } break;
    case 'unpay': if (!get) {
      const before = await loadDoc(body?.id);
      const doc = await removePayment(body?.id, body?.paymentId);
      const p = before.payments.find(x => x.id === body?.paymentId);
      return ok({ doc }, 'payment.remove', { entity: 'invoice', id: doc.id, summary: `${p?.number || ''} · ${p ? money(p.amount, currencyOf(doc.currency)) : ''} · ${doc.number}`, before: p });
    } break;
    case 'void': if (!get) { const before = await loadDoc(body?.id); return docOk(await voidDoc(body?.id, body?.reason), 'void', before, { reason: String(body?.reason || '').slice(0, 200) }); } break;
    case 'delete': if (!get) {
      const before = await loadDoc(body?.id);
      await deleteDraft(body?.id);
      return ok({ ok: true }, `${before.kind}.delete`, { entity: before.kind, id: before.id, summary: docLine(before), before: docSnap(before) });
    } break;
  }
  throw new HttpError(404, 'Not found', 'not_found');
});
