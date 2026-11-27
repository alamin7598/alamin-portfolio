import { clientIp, handle, HttpError, json, origin, readBody, type Req, type Res } from './_lib/http.js';
import { isConfigured } from './_lib/store.js';
import { requireAdmin } from './_lib/auth.js';
import {
  acceptQuotation, addPayment, mutateDoc, convertQuotation, emailDocument, emailReceipt, deleteClient, deleteDraft, duplicateDoc, issueDoc, listClients, listIndex, loadConfig, loadDoc,
  publicView, removePayment, saveClient, saveConfig, saveDoc, setQuotationStatus, verifyDocument, voidDoc,
} from './_lib/billing.js';
import { isLiveHost, liveOrigin, maybeRunDaily, reminderStatus, runReminders } from './_lib/reminders.js';
import { safeEqual } from './_lib/auth.js';

const hostOf = (req: Req) => String(req.headers['x-forwarded-host'] || req.headers.host || '');

// small in-memory throttle (per warm instance) for the public endpoints
const hits = new Map<string, number[]>();
const throttle = (ip: string, max = 60, windowMs = 10 * 60_000) => {
  const now = Date.now();
  const arr = (hits.get(ip) || []).filter(t => now - t < windowMs);
  if (arr.length >= max) throw new HttpError(429, 'Too many requests. Please try again later.', 'rate_limited');
  arr.push(now); hits.set(ip, arr);
};

/**
 * Quotations, invoices and receipts.
 * Public: view (the client's secret link) and verify (number + amount). Everything else needs the owner's login.
 */
export default handle(async (req: Req, res: Res) => {
  if (!isConfigured()) throw new HttpError(503, 'Storage is not connected.', 'not_configured');
  const action = String(req.query.action || '');
  const get = req.method === 'GET' || req.method === 'HEAD';

  if (action === 'view' && get) { throttle(clientIp(req)); return json(res, 200, await publicView(req.query.k)); }
  if (action === 'verify' && get) {
    throttle(clientIp(req), 30);
    const found = await verifyDocument(req.query.number, req.query.amount);
    return json(res, 200, { found: !!found, doc: found });
  }

  if (action === 'accept' && req.method === 'POST') {
    // The client's "I accept" on the quotation link (the secret in the body is the permission)
    throttle(clientIp(req), 10);
    if (req.headers['x-requested-with'] !== 'portfolio-doc') throw new HttpError(403, 'Forbidden', 'csrf');
    return json(res, 200, await acceptQuotation(await readBody(req, 20_000), origin(req)));
  }

  if (action === 'run_reminders') {
    // For a cron job (Hostinger hPanel → Cron Jobs, or any scheduler): Authorization: Bearer <CRON_SECRET>.
    const secret = String(process.env.CRON_SECRET || '');
    const given = String(req.headers.authorization || '').replace(/^Bearer\s+/i, '').trim();
    if (!secret || secret.length < 16 || !safeEqual(given, secret)) throw new HttpError(401, 'Unauthorized', 'unauthorized');
    if (!isLiveHost(hostOf(req))) throw new HttpError(409, 'Reminders run only on the live address (SITE_URL).', 'not_live');
    const r = await runReminders({ origin: liveOrigin() });
    return json(res, 200, { day: r.day, sent: r.sent.filter(x => x.ok).length, failed: r.sent.filter(x => !x.ok).length, digest: r.digest });
  }

  await requireAdmin(req);
  const body = get ? {} : await readBody(req);
  switch (action) {
    case 'config': if (get) return json(res, 200, { config: await loadConfig() }); break;
    case 'config_save': if (!get) return json(res, 200, { config: await saveConfig(body?.config) }); break;
    case 'clients': if (get) return json(res, 200, { clients: await listClients() }); break;
    case 'client_save': if (!get) return json(res, 200, { client: await saveClient(body?.client) }); break;
    case 'client_delete': if (!get) { await deleteClient(String(body?.id || '')); return json(res, 200, { ok: true }); } break;
    case 'list': if (get) { maybeRunDaily(hostOf(req)); return json(res, 200, { docs: await listIndex() }); } break;
    case 'reminders_status': if (get) return json(res, 200, { status: await reminderStatus(), live: isLiveHost(hostOf(req)), cron: String(process.env.CRON_SECRET || '').length >= 16 }); break;
    case 'reminders_run': if (!get) {
      const dryRun = body?.dryRun !== false;
      // Real sends only from the live address, so a preview or a test copy never emails a client
      if (!dryRun && !isLiveHost(hostOf(req))) throw new HttpError(409, 'Reminders run only on the live address (SITE_URL).', 'not_live');
      return json(res, 200, { result: await runReminders({ origin: dryRun ? origin(req) : liveOrigin(), dryRun }) });
    } break;
    case 'reminders_pause': if (!get) return json(res, 200, { doc: await mutateDoc(body?.id, d => { d.remindersOff = body?.off === true || undefined; return d; }) }); break;
    case 'get': if (get) return json(res, 200, { doc: await loadDoc(req.query.id) }); break;
    case 'save': if (!get) return json(res, 200, { doc: await saveDoc(body?.doc) }); break;
    case 'issue': if (!get) return json(res, 200, { doc: await issueDoc(body?.id) }); break;
    case 'quote_status': if (!get) return json(res, 200, { doc: await setQuotationStatus(body?.id, body?.status) }); break;
    case 'convert': if (!get) return json(res, 200, { doc: await convertQuotation(body?.id) }); break;
    case 'duplicate': if (!get) return json(res, 200, { doc: await duplicateDoc(body?.id) }); break;
    case 'pay': if (!get) {
      const { doc, paymentId } = await addPayment(body?.id, body?.payment);
      // The receipt goes to the client's email right away (when email is set up and they have an address)
      const emailed = body?.notify !== false ? await emailReceipt(doc, paymentId, origin(req)).catch(() => false) : false;
      return json(res, 200, { doc, paymentId, emailed });
    } break;
    case 'email_receipt': if (!get) {
      const doc = await loadDoc(body?.id);
      return json(res, 200, { emailed: await emailReceipt(doc, String(body?.paymentId || ''), origin(req)) });
    } break;
    case 'email_doc': if (!get) return json(res, 200, { result: await emailDocument(await loadDoc(body?.id), origin(req)) }); break;
    case 'unpay': if (!get) return json(res, 200, { doc: await removePayment(body?.id, body?.paymentId) }); break;
    case 'void': if (!get) return json(res, 200, { doc: await voidDoc(body?.id, body?.reason) }); break;
    case 'delete': if (!get) { await deleteDraft(body?.id); return json(res, 200, { ok: true }); } break;
  }
  throw new HttpError(404, 'Not found', 'not_found');
});
