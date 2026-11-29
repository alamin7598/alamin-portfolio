/**
 * Dashboard actions of the connect area (api/admin.ts sends every pay_… and gcal_… action here, already admin-only
 * with the CSRF check on writes). Nothing secret is ever returned: provider set-up is reported as booleans.
 */
import { HttpError, origin, type Req } from '../http.js';
import { audit } from '../audit.js';
import { isTestCopy } from '../integrations.js';
import { apply, listPays, loadPay, mutatePay } from './payments.js';
import { recheckPay } from './route.js';
import { setPayOrigin } from './payables.js';
import { providersReady, sslczEnv, stripeEnv } from './providers.js';
import { gcalStatus, runGcalSync, saveGcal, testGcal, maybeSyncGcal } from './gcal.js';
import { payMoney, PAY_ID } from '../../../shared/connect.js';

const idOf = (v: unknown) => { const id = String(v || ''); if (!PAY_ID.test(id)) throw new HttpError(404, 'Payment not found', 'not_found'); return id; };
const line = (r: { title: string; minor: number; currency: string; provider: string; txnId?: string }) => `${r.title} · ${payMoney(r.minor, r.currency)} · ${r.provider}${r.txnId ? ` · ${r.txnId}` : ''}`;

export const connectAdminRun = async (req: Req, action: string, method: string, body: any, query: Record<string, unknown>): Promise<unknown> => {
  const get = method === 'GET' || method === 'HEAD';
  const site = origin(req);
  setPayOrigin(site);
  switch (action) {
    case 'pay_status': if (get) {
      const ss = sslczEnv(), st = stripeEnv();
      return {
        ready: providersReady(), sslczSandbox: ss.sandbox, stripeTest: st.test, stripeWebhook: !!st.webhookSecret, testCopy: isTestCopy(),
        urls: { ipn: `${site}/pay/ipn`, webhook: `${site}/pay/stripe-webhook`, cron: `${site}/api/blog?action=gcal_sync` },
      };
    } break;
    case 'pay_list': if (get) return { items: await listPays() }; break;
    case 'pay_get': if (get) { const rec = await loadPay(idOf(query.id)); if (!rec) throw new HttpError(404, 'Payment not found', 'not_found'); return { payment: rec }; } break;
    case 'pay_check': if (!get) {
      const rec = await loadPay(idOf(body?.id));
      if (!rec) throw new HttpError(404, 'Payment not found', 'not_found');
      const out = await recheckPay({ ...rec, status: rec.status }, '').catch(e => { throw new HttpError(502, String(e?.message || 'The provider did not answer.').slice(0, 200), 'provider_error'); });
      return { payment: out };
    } break;
    case 'pay_retry': if (!get) {
      const id = idOf(body?.id);
      const rec = await apply(id, { retry: true });
      await audit(req, 'payment.online_retry', { entity: 'payment', id, summary: `${line(rec)} → ${rec.applied}` });
      return { payment: rec };
    } break;
    case 'pay_approve': if (!get) {
      // A payment the provider held as risky: the owner checked it and lets it through (then it is applied once).
      const id = idOf(body?.id);
      const { rec, changed } = await mutatePay(id, r => (r.status !== 'review' ? null : { ...r, status: 'paid', log: [...r.log, { at: new Date().toISOString(), what: 'approved by the owner' }] }));
      if (!changed && rec.status !== 'paid') throw new HttpError(409, 'This payment is not waiting for a check.', 'not_review');
      const out = await apply(id);
      await audit(req, 'payment.online_approve', { entity: 'payment', id, summary: line(out) });
      return { payment: out };
    } break;
    case 'pay_reject': if (!get) {
      const id = idOf(body?.id);
      const { rec, changed } = await mutatePay(id, r => (r.status !== 'review' ? null : { ...r, status: 'failed', note: 'Refused by the owner after the check', log: [...r.log, { at: new Date().toISOString(), what: 'refused by the owner (refund it with the provider)' }] }));
      if (!changed) throw new HttpError(409, 'This payment is not waiting for a check.', 'not_review');
      await audit(req, 'payment.online_reject', { entity: 'payment', id, summary: line(rec) });
      return { payment: rec };
    } break;

    case 'gcal_status': if (get) { maybeSyncGcal(); return { status: await gcalStatus() }; } break;
    case 'gcal_settings_save': if (!get) {
      const settings = await saveGcal(body?.settings);
      await audit(req, 'gcal.settings_save', { entity: 'settings', summary: `Google Calendar ${settings.on ? 'on' : 'off'} · ${settings.calendarId} · ${settings.sources.join(', ')}${settings.blockBusy ? ' · busy times block slots' : ''}` });
      return { status: await gcalStatus() };
    } break;
    case 'gcal_test': if (!get) {
      try { return { ok: true, ...(await testGcal(typeof body?.calendarId === 'string' ? body.calendarId : undefined)) }; }
      catch (e: any) { throw new HttpError(400, String(e?.message || 'Google did not answer.').slice(0, 200), 'gcal_test'); }
    } break;
    case 'gcal_sync': if (!get) { const result = await runGcalSync(); return { result, status: await gcalStatus() }; } break;
    case 'gcal_remove': if (!get) {
      const result = await runGcalSync({ removeAll: true });
      await audit(req, 'gcal.remove', { entity: 'settings', summary: `Removed ${result.deleted} synced events` });
      return { result, status: await gcalStatus() };
    } break;
  }
  throw new HttpError(404, 'Not found', 'not_found');
};
