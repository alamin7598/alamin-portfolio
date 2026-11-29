import { HttpError, type Req } from './http.js';
import { audit } from './audit.js';
import { insertLead, listLeads, patchLead, type Lead } from './leads.js';
import { listClients, listIndex, saveClient, type Client } from './billing.js';
import { loadBookingById, mutateBooking } from './booking.js';
import { deleteJob, invoiceJob, jobFromQuotation, listJobs, loadJob, moveJob, saveJob } from './jobs.js';
import { amcRenewals, cancelAmc, deleteAmc, invoiceAmc, listAmc, loadAmc, renewAmc, saveAmc, saveAmcLog } from './amc.js';
import { clean, loadServicesSettings } from './svcStore.js';
import { featureOn } from '../../shared/features.js';
import { amcDefaults, isLeadSource, isLeadStatus, jobStages, leadSourceOf, leadStatusOf, todayYmd, type LeadSource } from '../../shared/services.js';
import type { Booking } from '../../shared/appointments.js';

/**
 * Services & clients actions of the dashboard (api/admin.ts sends every `svc_*` action here): leads → clients,
 * service bookings → clients, active jobs and AMC plans. Each part answers only while it is switched on in the
 * Modules Store; every change is written to the audit log once it has succeeded.
 */
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/** A booking with the client made from it (Services → Service bookings → Make client). */
export type BookingWithClient = Booking & { clientId?: string };

const need = (settings: any, part: string) => {
  if (!featureOn(settings, part)) throw new HttpError(404, 'This part is switched off in Settings → Modules.', 'part_off');
};

/** A lead as the dashboard shows it: its source and status worked out for older rows. */
const leadRow = (l: Lead) => ({ ...l, source: leadSourceOf(l), status: leadStatusOf(l) });

/** A client from a person's details: an existing client with the same email is used instead of a copy. */
const clientFor = async (p: { name: string; email?: string; phone?: string; company?: string; address?: string; notes?: string }): Promise<{ client: Client; existing: boolean }> => {
  const email = (p.email || '').trim().toLowerCase();
  const same = email ? (await listClients()).find(c => (c.email || '').toLowerCase() === email) : undefined;
  if (same) return { client: same, existing: true };
  return { client: await saveClient({ name: p.name, email, phone: p.phone, company: p.company, address: p.address, notes: p.notes }), existing: false };
};

export const servicesAction = async (req: Req, action: string, method: string, body: any) => {
  const get = method === 'GET' || method === 'HEAD';
  const q = (k: string) => String((req.query as any)[k] || '');
  const { settings } = await loadServicesSettings();
  const log = (name: string, detail: Parameters<typeof audit>[2]) => audit(req, name, detail);

  /* ---- leads → clients ---- */
  if (action === 'svc_leads' && get) { need(settings, 'services.leads'); return { leads: (await listLeads()).map(leadRow) }; }
  if (action === 'svc_lead_save' && !get) {
    need(settings, 'services.leads');
    const b = body?.lead || {};
    const status = isLeadStatus(b.status) ? b.status : undefined;
    const source: LeadSource | undefined = isLeadSource(b.source) ? b.source : undefined;
    if (typeof b.id === 'string' && b.id) {
      let before: Lead | undefined;
      const lead = await patchLead(b.id, l => {
        before = { ...l };
        return {
          ...l, status: status || leadStatusOf(l), source: source || leadSourceOf(l), notes: b.notes !== undefined ? clean(b.notes, 2000, true) || undefined : l.notes,
          // Name and contact details stay as the person gave them, except on leads added by hand
          ...(l.source === 'contact' || l.source === 'booking' ? { name: clean(b.name, 80) || l.name, email: clean(b.email, 120).toLowerCase() || l.email, whatsapp: clean(b.whatsapp, 24) || l.whatsapp } : {}),
          updatedAt: new Date().toISOString(),
        };
      });
      await log('lead.update', { entity: 'lead', id: lead.id, summary: `${lead.name} · ${lead.status}`, before: before && { status: leadStatusOf(before), notes: before.notes, source: leadSourceOf(before) }, after: { status: lead.status, notes: lead.notes, source: lead.source } });
      return { lead: leadRow(lead) };
    }
    const name = clean(b.name, 80), email = clean(b.email, 120).toLowerCase(), whatsapp = clean(b.whatsapp, 24);
    if (name.length < 2) throw new HttpError(400, 'Please enter the name.', 'bad_name');
    if (email && !EMAIL.test(email)) throw new HttpError(400, 'Please enter a valid email address.', 'bad_email');
    if (!email && whatsapp.replace(/\D/g, '').length < 8) throw new HttpError(400, 'Enter an email or a phone number.', 'no_contact');
    const lead = await insertLead({ name, email, whatsapp, guide: clean(b.guide, 200) || '', lang: ['bn', 'ar'].includes(b.lang) ? b.lang : 'en', status: status || 'new', source: source || 'contact', notes: clean(b.notes, 2000, true) || undefined, updatedAt: new Date().toISOString() });
    await log('lead.create', { entity: 'lead', id: lead.id, summary: `${lead.name} · ${lead.source}`, after: { name, email, whatsapp, source: lead.source } });
    return { lead: leadRow(lead) };
  }
  if (action === 'svc_lead_client' && !get) {
    need(settings, 'services.leads');
    const id = String(body?.id || '');
    const lead = (await listLeads()).find(l => l.id === id);
    if (!lead) throw new HttpError(404, 'Lead not found', 'not_found');
    const known = lead.clientId ? (await listClients()).find(c => c.id === lead.clientId) : undefined;
    const f = body?.client || {};
    const { client, existing } = known ? { client: known, existing: true } : await clientFor({
      name: clean(f.name, 120) || lead.name, email: clean(f.email, 120) || lead.email, phone: clean(f.phone, 40) || lead.whatsapp,
      company: clean(f.company, 120), address: clean(f.address, 240), notes: clean(f.notes, 600, true) || `Lead from ${leadSourceOf(lead)} · ${lead.createdAt.slice(0, 10)}${lead.guide ? ` · ${lead.guide.slice(0, 200)}` : ''}`,
    });
    const saved = await patchLead(lead.id, l => ({ ...l, clientId: client.id, status: 'client', updatedAt: new Date().toISOString() }));
    await log('lead.make_client', { entity: 'lead', id: lead.id, summary: `${lead.name} → ${client.company || client.name}${existing ? ' (existing client)' : ''}`, clientId: client.id });
    return { lead: leadRow(saved), client, existing };
  }

  /* ---- service bookings → clients ---- */
  if (action === 'svc_booking_client' && !get) {
    need(settings, 'services.service-bookings');
    const b = (await loadBookingById(body?.id)) as BookingWithClient;
    const known = b.clientId ? (await listClients()).find(c => c.id === b.clientId) : undefined;
    const { client, existing } = known ? { client: known, existing: true } : await clientFor({
      name: b.name, email: b.email, phone: b.phone, notes: `Booked "${b.typeTitle?.en || b.typeId}" on ${b.start.slice(0, 10)}`,
    });
    await mutateBooking(b.id, cur => ({ ...cur, clientId: client.id } as BookingWithClient));
    await log('booking.make_client', { entity: 'booking', id: b.id, summary: `${b.name} → ${client.company || client.name}${existing ? ' (existing client)' : ''}`, clientId: client.id });
    return { client, existing };
  }

  /* ---- active jobs ---- */
  if (action.startsWith('svc_job')) {
    // A quotation asks whether it already has a job (its "Create job" button): an answer, not an error, when jobs are off
    if (action === 'svc_job_for_quote' && get) {
      if (!featureOn(settings, 'services.jobs')) return { on: false, job: null };
      return { on: true, job: (await listJobs()).find(j => j.quotationId === q('quotationId')) || null };
    }
    need(settings, 'services.jobs');
    if (action === 'svc_jobs' && get) {
      const [jobs, idx] = await Promise.all([listJobs(), listIndex().catch(() => [])]);
      // The invoice's number and status as they are now (a draft gets its number when it is issued)
      const inv = Object.fromEntries(idx.filter(d => jobs.some(j => j.invoiceId === d.id)).map(d => [d.id, { number: d.number, status: d.status }]));
      const { services } = await loadServicesSettings();
      return { jobs, stages: jobStages(services), invoices: inv, today: todayYmd() };
    }
    if (action === 'svc_job' && get) return { job: await loadJob(q('id')) };
    if (action === 'svc_job_save' && !get) {
      const { job, before } = await saveJob(body?.job);
      await log(before ? 'job.update' : 'job.create', { entity: 'job', id: job.id, summary: `${job.number} · ${job.clientName} · ${job.title}`, before: before && { stage: before.stage, title: before.title, dueDate: before.dueDate, assignee: before.assigneeName, lines: before.lines.length }, after: { stage: job.stage, title: job.title, dueDate: job.dueDate, assignee: job.assigneeName, lines: job.lines.length } });
      return { job };
    }
    if (action === 'svc_job_move' && !get) {
      const before = await loadJob(body?.id);
      const job = await moveJob(body?.id, body?.stage);
      await log('job.move', { entity: 'job', id: job.id, summary: `${job.number} · ${before.stage} → ${job.stage}` });
      return { job };
    }
    if (action === 'svc_job_delete' && !get) {
      const job = await deleteJob(body?.id);
      await log('job.delete', { entity: 'job', id: job.id, summary: `${job.number} · ${job.clientName} · ${job.title}` });
      return { ok: true };
    }
    if (action === 'svc_job_from_quote' && !get) {
      const r = await jobFromQuotation(body?.quotationId);
      if (r.created) await log('job.from_quotation', { entity: 'job', id: r.job.id, summary: `${r.job.quotationNumber || ''} → ${r.job.number} · ${r.job.clientName}` });
      return r;
    }
    if (action === 'svc_job_invoice' && !get) {
      need(settings, 'services.invoices');
      const r = await invoiceJob(body?.id);
      if (r.created) await log('job.invoice', { entity: 'job', id: r.job.id, summary: `${r.job.number} → draft invoice ${r.invoice.id}`, invoiceId: r.invoice.id });
      return { job: r.job, invoice: { id: r.invoice.id, number: r.invoice.number, status: r.invoice.status }, created: r.created };
    }
  }

  /* ---- AMC plans ---- */
  if (action === 'svc_amc_renewals' && get) {
    // Money → Renewals lists ending contracts next to domains and hosting (nothing when AMC plans are off)
    if (!featureOn(settings, 'services.amc')) return { renewals: [] };
    return { renewals: await amcRenewals(60) };
  }
  if (action.startsWith('svc_amc')) {
    need(settings, 'services.amc');
    if (action === 'svc_amc' && get) {
      const [contracts, idx] = await Promise.all([listAmc(), listIndex().catch(() => [])]);
      const ids = new Set(contracts.flatMap(c => c.invoices.map(i => i.id)));
      const inv = Object.fromEntries(idx.filter(d => ids.has(d.id)).map(d => [d.id, { number: d.number, status: d.status, total: d.total, paid: d.paid }]));
      const { services } = await loadServicesSettings();
      return { contracts, defaults: amcDefaults(services), invoices: inv, today: todayYmd() };
    }
    if (action === 'svc_amc_get' && get) return { contract: await loadAmc(q('id')) };
    const done = async (name: string, c: { id: string; number: string; clientName: string; title: string }, extra: Record<string, unknown> = {}) =>
      log(`amc.${name}`, { entity: 'amc', id: c.id, summary: `${c.number} · ${c.clientName} · ${c.title}`, ...extra });
    if (action === 'svc_amc_save' && !get) {
      const { contract, before } = await saveAmc(body?.contract);
      await done(before ? 'update' : 'create', contract, { before: before && { fee: before.fee, cycle: before.cycle, startDate: before.startDate, endDate: before.endDate, items: before.items.length, autoInvoice: before.autoInvoice }, after: { fee: contract.fee, cycle: contract.cycle, startDate: contract.startDate, endDate: contract.endDate, items: contract.items.length, autoInvoice: contract.autoInvoice } });
      return { contract };
    }
    if (action === 'svc_amc_delete' && !get) { const c = await deleteAmc(body?.id); await done('delete', c); return { ok: true }; }
    if (action === 'svc_amc_log' && !get) {
      const c = await saveAmcLog(body?.id, body?.log);
      await done(body?.log?.remove ? 'log_remove' : 'log', c, { date: body?.log?.date, minutes: body?.log?.minutes });
      return { contract: c };
    }
    if (action === 'svc_amc_cancel' && !get) { const c = await cancelAmc(body?.id, body?.cancel !== false); await done(c.cancelled ? 'cancel' : 'reopen', c); return { contract: c }; }
    if (action === 'svc_amc_renew' && !get) {
      const r = await renewAmc(body?.id);
      await done('renew', r.contract, { next: r.next.number });
      return r;
    }
    if (action === 'svc_amc_invoice' && !get) {
      need(settings, 'services.invoices');
      const r = await invoiceAmc(body?.id, body?.kind, body?.period);
      if (r.created) await done('invoice', r.contract, { kind: String(body?.kind || ''), invoiceId: r.invoice.id });
      return { contract: r.contract, invoice: { id: r.invoice.id, number: r.invoice.number, status: r.invoice.status }, created: r.created };
    }
  }
  throw new HttpError(404, 'Not found', 'not_found');
};
