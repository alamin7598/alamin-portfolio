/**
 * Services & clients (run with `npm test`): leads → clients, quotation → job → invoice, AMC plans (status, renewal
 * reminders, renewal and monthly invoices), the catalog's three kinds and the 'product' migration, and the filters
 * (client reviews, lead sources, booking categories, linked catalog rows, parts switched off).
 * Runs against the file store in a temporary folder.
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { deleteDoc, getDoc, putDoc } from '../api/_lib/store.js';
import { issueDoc, listClients, loadConfig, loadDoc, saveClient, saveConfig, saveDoc, setQuotationStatus } from '../api/_lib/billing.js';
import { addLead, listLeads } from '../api/_lib/leads.js';
import { servicesAction } from '../api/_lib/services.js';
import { invoiceJob, jobFromQuotation, listJobs, loadJob, moveJob, saveJob } from '../api/_lib/jobs.js';
import { amcDaily, amcRenewals, invoiceAmc, listAmc, loadAmc, renewAmc, saveAmc, saveAmcLog } from '../api/_lib/amc.js';
import { BACKUP_PREFIXES } from '../api/_lib/backup.js';
import { CATALOG_KINDS, catalogCategories, computeTotals, itemKind, mergeBilling, normKind, type CatalogItem } from '../shared/billing.js';
import { bookingCategory, defaultAppointmentSettings } from '../shared/appointments.js';
import {
  addMonthsYmd, amcStatus, cleanServicesSettings, contractMonths, isClientReview, jobStages, leadSourceOf, leadStatusOf, linkedCatalog, nextMonthToInvoice, nextTerm, termEnd, termMonths,
} from '../shared/services.js';

const SITE = 'config/site.json';
let savedSite: unknown = null;
const req = { query: {}, headers: { 'user-agent': 'node test' }, socket: { remoteAddress: '127.0.0.1' } } as any;
const call = (action: string, body?: unknown, query: Record<string, string> = {}): Promise<any> => servicesAction({ ...req, query }, action, body === undefined ? 'GET' : 'POST', body ?? {});
const rejects = async (p: Promise<unknown>, code: string) => {
  await assert.rejects(p, (e: any) => { assert.equal(e?.code, code, `expected ${code}, got ${e?.code}: ${e?.message}`); return true; });
};
const setFeaturesOff = (off: string[]) => putDoc(SITE, { version: 1, settings: { features: { off } }, projects: [], testimonials: [], categories: [] });

before(async () => { savedSite = (await getDoc(SITE))?.data ?? null; await setFeaturesOff([]); });
after(async () => { if (savedSite) await putDoc(SITE, savedSite); else await deleteDoc(SITE); });

/* ------------------------------------------------------------------ leads → clients */

test('leads: source and status are worked out for older rows; Make client links the lead and reuses a client by email', async () => {
  assert.equal(leadSourceOf({ guide: 'Landing page: Website offer (https://x/lp/web)' }), 'landing');
  assert.equal(leadSourceOf({ guide: 'Free guide' }), 'guide');
  assert.equal(leadSourceOf({ guide: 'Landing page: x', source: 'contact' }), 'contact');
  assert.equal(leadStatusOf({}), 'new');
  assert.equal(leadStatusOf({ clientId: 'abc' }), 'client');

  await addLead({ name: 'Rahima Khatun', email: 'rahima.lead@example.com', whatsapp: '+8801711000001', lang: 'en' }, 'Landing page: Website care', 'https://example.com');
  const lead = (await listLeads()).find(l => l.email === 'rahima.lead@example.com')!;
  assert.equal(lead.source, 'landing');
  assert.equal(lead.status, 'new');

  const upd = await call('svc_lead_save', { lead: { id: lead.id, status: 'contacted', notes: 'Wants a 5-page site in Bangla' } });
  assert.equal(upd.lead.status, 'contacted');
  assert.equal(upd.lead.notes, 'Wants a 5-page site in Bangla');

  const made = await call('svc_lead_client', { id: lead.id, client: { company: 'Rahima Tailors' } });
  assert.equal(made.existing, false);
  assert.equal(made.client.name, 'Rahima Khatun');
  assert.equal(made.client.email, 'rahima.lead@example.com');
  assert.equal(made.client.phone, '+8801711000001');
  assert.equal(made.client.company, 'Rahima Tailors');
  assert.equal(made.lead.clientId, made.client.id);
  assert.equal(made.lead.status, 'client');
  // A second click opens the same client; a new lead with the same email links to it instead of a copy
  assert.equal((await call('svc_lead_client', { id: lead.id })).client.id, made.client.id);
  const manual = await call('svc_lead_save', { lead: { name: 'Rahima again', email: 'RAHIMA.lead@example.com', source: 'contact' } });
  assert.equal(manual.lead.source, 'contact');
  const again = await call('svc_lead_client', { id: manual.lead.id });
  assert.equal(again.existing, true);
  assert.equal(again.client.id, made.client.id);
  assert.equal((await listClients()).filter(c => c.email === 'rahima.lead@example.com').length, 1);
  await rejects(call('svc_lead_save', { lead: { name: 'X' } }), 'bad_name');
  await rejects(call('svc_lead_save', { lead: { name: 'No contact' } }), 'no_contact');
});

/* ------------------------------------------------------------------ quotation → job → invoice */

test('jobs: an accepted quotation becomes a job once; Make invoice converts the quotation once', async () => {
  const client = await saveClient({ name: 'Karim Uddin', company: 'Karim Traders', email: 'karim.jobs@example.com' });
  const q = await saveDoc({
    kind: 'quotation', clientId: client.id, currency: 'BDT', project: { title: 'Company website' },
    lines: [{ id: 'a', title: 'Website build', qty: 1, price: 30000_00 }, { id: 'b', title: 'Logo', qty: 1, price: 5000_00, optional: true }],
  });
  await rejects(jobFromQuotation(q.id), 'not_accepted');
  await issueDoc(q.id);
  await setQuotationStatus(q.id, 'accepted');

  const { job, created } = await jobFromQuotation(q.id);
  assert.equal(created, true);
  assert.match(job.number, /^JOB-\d{4}-\d{4}$/);
  assert.equal(job.title, 'Company website');
  assert.equal(job.clientId, client.id);
  assert.deepEqual(job.lines.map(l => l.title), ['Website build'], 'an add-on the client did not take is not part of the job');
  assert.equal(job.checklist.length, 1);
  assert.equal(job.stage, 'not-started');
  const twice = await jobFromQuotation(q.id);
  assert.equal(twice.created, false);
  assert.equal(twice.job.id, job.id);
  assert.equal((await listJobs()).filter(j => j.quotationId === q.id).length, 1);

  const done = await moveJob(job.id, 'done');
  assert.ok(done.doneAt, 'reaching the last stage marks it done');
  assert.equal((await moveJob(job.id, 'in-progress')).doneAt, undefined);
  await rejects(moveJob(job.id, 'nope'), 'bad_stage');

  const inv = await invoiceJob(job.id);
  assert.equal(inv.created, true);
  assert.equal(inv.invoice.kind, 'invoice');
  assert.equal(inv.invoice.status, 'draft');
  assert.equal(inv.invoice.quotationId, q.id);
  assert.equal(computeTotals(inv.invoice).total, 30000_00);
  assert.equal((await loadDoc(q.id)).status, 'converted');
  assert.equal((await loadJob(job.id)).invoiceId, inv.invoice.id);
  const again = await invoiceJob(job.id);
  assert.equal(again.created, false);
  assert.equal(again.invoice.id, inv.invoice.id);
});

test('jobs: a job without a quotation is invoiced from its own lines; checks and limits', async () => {
  const client = await saveClient({ name: 'Nusrat Jahan', email: 'nusrat.jobs@example.com' });
  await rejects(saveJob({ title: 'No client' }), 'no_client');
  await rejects(saveJob({ clientId: client.id, title: 'x' }), 'no_title');
  const { job } = await saveJob({
    clientId: client.id, title: 'Business email setup', stage: 'waiting', dueDate: '2026-12-10', assigneeName: 'Helper',
    checklist: [{ text: 'MX records', done: true }, { text: '' }], links: [{ label: 'Doc', url: 'https://example.com/doc' }, { label: 'bad', url: 'javascript:alert(1)' }],
    lines: [{ title: 'Mailbox setup', qty: 5, price: 500_00 }],
  });
  assert.equal(job.stage, 'waiting');
  assert.equal(job.checklist.length, 1, 'empty steps are dropped');
  assert.deepEqual(job.links.map(l => l.url), ['https://example.com/doc'], 'only https links are kept');
  assert.equal(job.assigneeName, 'Helper');
  const empty = await saveJob({ clientId: client.id, title: 'Nothing to bill' });
  await rejects(invoiceJob(empty.job.id), 'no_lines');
  const r = await invoiceJob(job.id);
  assert.equal(computeTotals(r.invoice).total, 2500_00);
  assert.equal(r.invoice.project?.ref, job.number);
  // Once invoiced, the job's lines stay as they were invoiced
  const edited = await saveJob({ ...r.job, lines: [{ title: 'Changed', qty: 1, price: 1 }] });
  assert.deepEqual(edited.job.lines.map(l => l.title), ['Mailbox setup']);
  // Custom stages: an unknown stage falls back to the first one
  assert.equal(jobStages({ jobStages: [{ id: 'one', name: { en: 'Only one' } }] })[0].id, 'not-started', 'fewer than two stages: the defaults');
});

/* ------------------------------------------------------------------ AMC plans */

test('amc: status, renewal and monthly invoices, renewal; once per period', async () => {
  const client = await saveClient({ name: 'Green School', email: 'office.amc@example.com', print: 'bn' });
  const first = (await loadConfig()).catalog[0];
  await rejects(saveAmc({ clientId: client.id, title: 'x' }), 'no_title');
  await rejects(saveAmc({ clientId: client.id, title: 'Care', startDate: '2026-05-01', endDate: '2026-04-01' }), 'bad_dates');
  const { contract: c } = await saveAmc({
    clientId: client.id, title: 'Monthly website care', startDate: '2026-01-01', endDate: '2026-12-31', fee: 2000_00, currency: 'BDT', cycle: 'monthly',
    items: [{ catalogId: first.id }, { catalogId: 'not-in-catalog' }, { title: 'Monthly backup check' }], autoInvoice: true,
  });
  assert.match(c.number, /^AMC-\d{4}-\d{4}$/);
  assert.deepEqual(c.items.map(i => i.title), [first.title, 'Monthly backup check'], 'catalog items keep their name; unknown ids without a name are dropped');
  assert.equal(termMonths(c), 12);
  assert.equal(contractMonths(c).length, 12);
  assert.equal(amcStatus(c, '2026-06-01', 30), 'active');
  assert.equal(amcStatus(c, '2026-12-10', 30), 'expiring');
  assert.equal(amcStatus(c, '2027-01-02', 30), 'expired');
  assert.equal(amcStatus({ ...c, cancelled: true }, '2026-06-01'), 'cancelled');

  const withLog = await saveAmcLog(c.id, { date: '2026-03-04', work: 'Updated plugins, renewed SSL', minutes: 90, links: [{ url: 'https://example.com/shot.png' }] });
  assert.equal(withLog.logs.length, 1);
  assert.equal((await listAmc()).find(x => x.id === c.id)!.minutes['2026-03'], 90);
  await rejects(saveAmcLog(c.id, { work: '' }), 'no_work');

  const m1 = await invoiceAmc(c.id, 'monthly');
  assert.equal(m1.created, true);
  assert.equal(m1.contract.invoices[0].period, '2026-01', 'the first month not invoiced yet');
  assert.equal(computeTotals(m1.invoice).total, 2000_00);
  assert.equal(nextMonthToInvoice(m1.contract), '2026-02');
  const same = await invoiceAmc(c.id, 'monthly', '2026-01');
  assert.equal(same.created, false);
  assert.equal(same.invoice.id, m1.invoice.id);

  const ren = await invoiceAmc(c.id, 'renewal');
  assert.equal(ren.contract.invoices.find(i => i.kind === 'renewal')!.period, '2027-01-01/2027-12-31');
  assert.equal(computeTotals(ren.invoice).total, 12 * 2000_00, 'a monthly plan bills the whole next term');
  assert.equal((await invoiceAmc(c.id, 'renewal')).created, false);

  const r = await renewAmc(c.id);
  assert.equal(r.next.startDate, '2027-01-01');
  assert.equal(r.next.endDate, '2027-12-31');
  assert.equal(r.next.renewedFromId, c.id);
  assert.equal(r.next.logs.length, 0);
  assert.equal(r.next.invoices.length, 1, 'the renewal invoice belongs to the new term');
  assert.equal(r.contract.renewedToId, r.next.id);
  assert.equal(amcStatus(r.contract, '2026-12-20'), 'renewed');
  assert.equal((await renewAmc(c.id)).next.id, r.next.id, 'renewing twice gives the same next contract');

  const yearly = await saveAmc({ clientId: client.id, title: 'Office IP telephone support', startDate: '2026-01-01', endDate: '2026-12-31', fee: 18000_00, cycle: 'yearly' });
  await rejects(invoiceAmc(yearly.contract.id, 'monthly'), 'not_monthly');
  assert.equal(computeTotals((await invoiceAmc(yearly.contract.id, 'term')).invoice).total, 18000_00);
  assert.deepEqual(nextTerm({ startDate: '2026-01-31', endDate: '2026-04-30' }), { start: '2026-05-01', end: termEnd('2026-05-01', 3) });
  assert.equal(addMonthsYmd('2026-01-31', 1), '2026-02-28');
});

test('amc: renewal reminders go once per window; monthly drafts are made once; renewals list', async () => {
  const client = await saveClient({ name: 'Hasan Clinic', email: 'hasan.amc@example.com' });
  const { contract } = await saveAmc({ clientId: client.id, title: 'Clinic IT support', startDate: '2026-01-01', endDate: '2026-12-31', fee: 3000_00, cycle: 'monthly', autoInvoice: true });
  const cfg = await loadConfig();
  const sends: string[] = [];
  const send = async (to: string) => { sends.push(to); return true; };
  const base = { origin: 'https://example.com', cfg, emailReady: true, send };

  const dry = await amcDaily({ ...base, day: '2026-12-24', dryRun: true, now: Date.parse('2026-12-24T08:00:00Z') });
  assert.ok(dry.sent.some(x => x.docId === contract.id && x.kind === 'renewal'), '7 days before the end');
  assert.equal(sends.length, 0, 'a dry run sends nothing');

  const run1 = await amcDaily({ ...base, day: '2026-12-24', dryRun: false, now: Date.parse('2026-12-24T08:00:00Z') });
  assert.equal(run1.sent.filter(x => x.docId === contract.id).length, 1);
  assert.equal(sends.filter(x => x === 'hasan.amc@example.com').length, 1);
  assert.ok(run1.drafts >= 1, 'the monthly draft for December');
  const run2 = await amcDaily({ ...base, day: '2026-12-24', dryRun: false, now: Date.parse('2026-12-24T09:00:00Z') });
  assert.equal(run2.sent.filter(x => x.docId === contract.id).length, 0, 'the same window never goes twice');
  const after2 = await loadAmc(contract.id);
  assert.equal(after2.invoices.filter(i => i.kind === 'monthly' && i.period === '2026-12').length, 1, 'one draft per month');
  assert.equal(after2.reminders?.filter(r => r.ok && !r.pending).length, 1);

  // No email set up: nothing goes to the client
  const quiet = await amcDaily({ ...base, emailReady: false, day: '2026-12-30', dryRun: true, now: Date.parse('2026-12-30T08:00:00Z') });
  assert.equal(quiet.sent.length, 0);

  const list = await amcRenewals(60, '2026-12-01');
  assert.ok(list.some(x => x.id === contract.id && x.status === 'expiring'));
});

/* ------------------------------------------------------------------ catalog kinds */

test('catalog: three kinds; saved "product" is read as a physical product; card purchases are digital', async () => {
  assert.deepEqual(CATALOG_KINDS, ['service', 'physical', 'digital']);
  assert.equal(normKind('product'), 'physical');
  assert.equal(normKind('digital'), 'digital');
  assert.equal(normKind('weird'), undefined);
  const merged = mergeBilling({ catalog: [{ id: 'p', category: 'Hardware', categoryId: 'hw', kind: 'product' as any, title: 'IP phone', price: 4500_00, currency: 'BDT', active: true }], categories: [{ id: 'hw', kind: 'product' as any, name: { en: 'Hardware' }, order: 0, active: true }] });
  assert.equal(merged.catalog[0].kind, 'physical');
  assert.equal(merged.categories![0].kind, 'physical');
  assert.equal(catalogCategories({ catalog: [], categories: [{ id: 'x', kind: 'product' as any, name: { en: 'X' }, order: 0, active: true }] })[0].kind, 'physical');
  assert.equal(itemKind({ cardPurchase: true }), 'digital');
  assert.equal(itemKind({ kind: 'product' as any }), 'physical');
  assert.equal(itemKind({}), 'service');

  const cfg = await saveConfig({
    categories: [{ id: 'hw', kind: 'product', name: { en: 'Hardware' } }, { id: 'files', kind: 'digital', name: { en: 'E-books' } }],
    catalog: [
      { id: 'phone', categoryId: 'hw', kind: 'product', title: 'IP desk phone', price: 4500_00, currency: 'BDT' },
      { id: 'ebook', categoryId: 'files', kind: 'digital', title: 'Website checklist (PDF)', price: 300_00, currency: 'BDT' },
    ] as CatalogItem[],
  });
  assert.deepEqual(cfg.categories!.map(c => c.kind), ['physical', 'digital']);
  assert.deepEqual(cfg.catalog.map(i => i.kind), ['physical', 'digital']);
});

test('catalog: tutoring plans and session types are linked rows, never stored, offered in the picker', async () => {
  const types = defaultAppointmentSettings.types;
  const teaching = { settings: { currency: '$' }, plans: [{ id: 'gold', visible: true, name: 'Gold', price: 75, days: 2, lessons: 8 }, { id: 'old', visible: false, name: 'Old', price: 1, days: 1, lessons: 1 }], courses: [{ id: 'tajweed', name: 'Tajweed', level: { en: 'Beginner' } }] };
  const all = linkedCatalog(teaching, types, { tutoring: true, serviceSessions: true, tutoringSessions: true });
  assert.deepEqual(all.categories.map(c => c.source), ['tutoring', 'sessions']);
  const gold = all.items.find(i => i.id === 'tut-gold')!;
  assert.equal(gold.price, 7500);
  assert.equal(gold.currency, 'USD');
  assert.equal(gold.unit, 'month');
  assert.ok(!all.items.some(i => i.id === 'tut-old'), 'hidden plans are left out');
  assert.ok(all.items.some(i => i.id === 'tutc-tajweed'));
  const onlyService = linkedCatalog(teaching, types, { tutoring: false, serviceSessions: true, tutoringSessions: false });
  assert.deepEqual(onlyService.categories.map(c => c.source), ['sessions']);
  assert.ok(onlyService.items.every(i => i.id.startsWith('ses-')));
  assert.ok(!onlyService.items.some(i => i.id === 'ses-trial-class'), 'tutoring sessions follow their own part');
  // loadConfig adds them; a save never stores them
  const cfg = await loadConfig();
  assert.ok(cfg.linked && cfg.linked.items.length > 0);
  await saveConfig({ ...cfg, tax: cfg.tax });
  const stored = (await getDoc<any>('billing/config.json'))!.data;
  assert.equal(stored.linked, undefined);
});

/* ------------------------------------------------------------------ filters and switches */

test('filters: client reviews, booking categories, settings cleaning; parts switched off answer 404', async () => {
  assert.equal(isClientReview({ role: { en: 'Client' } }), true);
  assert.equal(isClientReview({ role: { en: 'Student' } }), false);
  assert.equal(isClientReview({ role: { en: 'Parent / Guardian' } }), false);
  assert.equal(isClientReview({ role: { en: 'Head teacher' }, service: 'web' }), true);
  assert.equal(isClientReview({ role: { en: 'Quran Student' }, service: 'quran' }), false);
  assert.equal(isClientReview({ role: { en: 'Someone' }, service: 'quran' }), false);
  assert.equal(isClientReview({ audience: 'student', role: { en: 'Client' } }), false, 'the audience field wins');
  assert.equal(isClientReview({ role: 'client' }), true);

  const types = defaultAppointmentSettings.types;
  assert.equal(bookingCategory({ typeId: 'web-consultation', typeTitle: { en: 'Web', bn: '' } }, types), 'service');
  assert.equal(bookingCategory({ typeId: 'trial-class', typeTitle: { en: 'Trial', bn: '' } }, types), 'tutoring');

  const s = cleanServicesSettings({ jobStages: [{ id: 'A b', name: { en: ' Brief ' } }, { id: 'a-b', name: { en: 'Build' } }, { name: { en: '' } }], amc: { months: 999, reminderDays: [30, 7, 7, -1, 'x'], cycle: 'yearly', fee: 100 } });
  assert.deepEqual(s.jobStages!.map(x => x.id), ['ab', 'a-b']);
  assert.equal(s.jobStages![0].name.en, 'Brief');
  assert.equal(s.amc!.months, 12);
  assert.deepEqual(s.amc!.reminderDays, [7, 30]);
  assert.equal(s.amc!.cycle, 'yearly');

  assert.ok(BACKUP_PREFIXES.includes('jobs/' as any) && BACKUP_PREFIXES.includes('amc/' as any), 'jobs and AMC plans are in the full backup');

  await setFeaturesOff(['services.jobs', 'services.amc']);
  try {
    await rejects(call('svc_jobs'), 'part_off');
    await rejects(call('svc_amc'), 'part_off');
    assert.deepEqual(await call('svc_amc_renewals'), { renewals: [] });
    assert.deepEqual(await call('svc_job_for_quote', undefined, { quotationId: 'x' }), { on: false, job: null });
    const cfg = await loadConfig();
    assert.ok(cfg.linked, 'the catalog still works');
  } finally { await setFeaturesOff([]); }
  const jobs = await call('svc_jobs');
  assert.ok(Array.isArray(jobs.jobs));
  assert.equal(jobs.stages.length, 4);
});
