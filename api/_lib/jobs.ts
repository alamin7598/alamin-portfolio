import { deleteDoc, getDoc, listDocs } from './store.js';
import { HttpError } from './http.js';
import { convertQuotation, listClients, loadConfig, loadDoc, saveDoc } from './billing.js';
import { casMutate, casUpdate, clean, cleanUrl, int, loadServicesSettings, newId, nextNumber, validId } from './svcStore.js';
import { lineIncluded, type BillingDoc, type Line } from '../../shared/billing.js';
import { doneStageId, isYmd, jobStages, jobSummary, type Job, type JobStage, type JobSummary } from '../../shared/services.js';

/**
 * Active jobs (Services → Active jobs): every job is its own record (jobs/items/<id>.json), a small index keeps the
 * kanban and the list fast, and numbers (JOB-2026-0001) come from a counter updated with compare-and-set.
 * A job is made by hand or from an accepted quotation in one click; "Make invoice" turns it into a draft invoice.
 */
const INDEX = 'jobs/index.json';
const COUNTERS = 'jobs/counters.json';
const itemPath = (id: string) => `jobs/items/${id}.json`;
type Index = { jobs: JobSummary[] };

export const listJobs = async (): Promise<JobSummary[]> => {
  const cur = await getDoc<Index>(INDEX);
  if (cur) return cur.data.jobs;
  // First run or a lost index (e.g. a partial restore): build it from the records.
  const paths = await listDocs('jobs/items/');
  if (!paths.length) return [];
  const jobs = (await Promise.all(paths.map(p => getDoc<Job>(p).catch(() => null)))).filter(Boolean).map(d => jobSummary(d!.data));
  const next = await casUpdate<Index>(INDEX, { jobs: [] }, now => ({ jobs: [...new Map([...jobs, ...now.jobs].map(j => [j.id, j])).values()].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)) }));
  return next.jobs;
};
const indexPut = (j: Job) => casUpdate<Index>(INDEX, { jobs: [] }, cur => ({ jobs: [jobSummary(j), ...cur.jobs.filter(x => x.id !== j.id)] }));
const indexDrop = (id: string) => casUpdate<Index>(INDEX, { jobs: [] }, cur => ({ jobs: cur.jobs.filter(x => x.id !== id) }));

export const loadJob = async (id: unknown): Promise<Job> => {
  if (!validId(id)) throw new HttpError(400, 'Unknown job', 'bad_id');
  const d = await getDoc<Job>(itemPath(id));
  if (!d) throw new HttpError(404, 'Job not found', 'not_found');
  return d.data;
};

const cleanLine = (l: any, codes: string[]): Line => {
  const pc = clean(l?.priceCurrency, 3).toUpperCase();
  return {
    id: clean(l?.id, 24).replace(/[^\w-]/g, '') || newId().slice(0, 12),
    title: clean(l?.title, 200) || 'Item',
    titleAlt: clean(l?.titleAlt, 200) || undefined,
    detail: clean(l?.detail, 400) || undefined,
    detailAlt: clean(l?.detailAlt, 400) || undefined,
    qty: Math.min(1e6, Math.max(0, Number(l?.qty) || 0)) || 1,
    price: int(l?.price, 0, 1e13, 0),
    priceCurrency: codes.includes(pc) ? pc : undefined,
    unit: clean(l?.unit, 20) || undefined,
    catalogId: clean(l?.catalogId, 30).replace(/[^\w-]/g, '') || undefined,
    cardPurchase: l?.cardPurchase && codes.includes(pc) ? true : undefined,
    renewsOn: isYmd(l?.renewsOn) ? l.renewsOn : undefined,
  };
};

/** Stage moves: the job is done once it reaches the last stage (doneAt), and not done when it leaves it. */
const withStage = (j: Job, stage: string, stages: JobStage[]): Job => {
  const st = stages.some(s => s.id === stage) ? stage : stages[0].id;
  const done = st === doneStageId(stages);
  return { ...j, stage: st, doneAt: done ? j.doneAt || new Date().toISOString() : undefined };
};

/** Create or update a job from the dashboard form. The number, invoice and quotation links are never taken from the body. */
export const saveJob = async (body: any): Promise<{ job: Job; before?: Job }> => {
  const { services } = await loadServicesSettings();
  const stages = jobStages(services);
  const cfg = await loadConfig();
  const codes = cfg.currencies.map(c => c.code);
  const clients = await listClients();
  const existing = validId(body?.id) ? (await getDoc<Job>(itemPath(body.id)))?.data : undefined;
  const client = clients.find(c => c.id === body?.clientId) || (existing ? { id: existing.clientId, name: existing.clientName, company: '' } : undefined);
  if (!client) throw new HttpError(400, 'Choose a client first.', 'no_client');
  const title = clean(body?.title, 160);
  if (title.length < 2) throw new HttpError(400, 'Give the job a title.', 'no_title');
  const fields = (j: Job): Job => withStage({
    ...j,
    clientId: client.id, clientName: client.company || client.name,
    title,
    dueDate: isYmd(body?.dueDate) ? body.dueDate : undefined,
    checklist: (Array.isArray(body?.checklist) ? body.checklist : []).slice(0, 60).map((c: any) => ({ id: clean(c?.id, 24).replace(/[^\w-]/g, '') || newId().slice(0, 12), text: clean(c?.text, 200), done: !!c?.done })).filter((c: any) => c.text),
    notes: clean(body?.notes, 4000, true) || undefined,
    links: (Array.isArray(body?.links) ? body.links : []).slice(0, 30).map((x: any) => ({ id: clean(x?.id, 24).replace(/[^\w-]/g, '') || newId().slice(0, 12), label: clean(x?.label, 80), url: cleanUrl(x?.url) })).filter((x: any) => x.url),
    assigneeId: clean(body?.assigneeId, 40).replace(/[^\w-]/g, '') || undefined,
    assigneeName: clean(body?.assigneeName, 80) || undefined,
    currency: codes.includes(body?.currency) ? body.currency : j.currency || cfg.defaultCurrency,
    // Once invoiced, the lines stay as they were invoiced.
    lines: j.invoiceId ? j.lines : (Array.isArray(body?.lines) ? body.lines : j.lines || []).slice(0, 100).map((l: any) => cleanLine(l, codes)),
    updatedAt: new Date().toISOString(),
  }, clean(body?.stage, 30) || j.stage, stages);
  if (existing) {
    const job = await casMutate<Job>(itemPath(existing.id), fields);
    await indexPut(job);
    return { job, before: existing };
  }
  const now = new Date().toISOString();
  const job = fields({ id: newId(), number: await nextNumber(COUNTERS, 'JOB'), clientId: '', clientName: '', title, stage: stages[0].id, checklist: [], links: [], currency: cfg.defaultCurrency, lines: [], createdAt: now, updatedAt: now });
  await casUpdate<Job | null>(itemPath(job.id), null, cur => { if (cur) throw new HttpError(409, 'Busy, please try again.', 'busy'); return job; });
  await indexPut(job);
  return { job };
};

/** Kanban: drop a job on another stage. */
export const moveJob = async (id: unknown, stage: unknown): Promise<Job> => {
  if (!validId(id)) throw new HttpError(400, 'Unknown job', 'bad_id');
  const stages = jobStages((await loadServicesSettings()).services);
  if (!stages.some(s => s.id === stage)) throw new HttpError(400, 'Unknown stage', 'bad_stage');
  const job = await casMutate<Job>(itemPath(id), j => ({ ...withStage(j, String(stage), stages), updatedAt: new Date().toISOString() }));
  await indexPut(job);
  return job;
};

export const deleteJob = async (id: unknown) => {
  const job = await loadJob(id);
  await deleteDoc(itemPath(job.id));
  await indexDrop(job.id);
  return job;
};

/** The client's chosen lines of a quotation (package and add-ons), as job lines. */
const quoteLines = (q: BillingDoc): Line[] => q.lines.filter(l => lineIncluded(q, l)).map(l => ({ ...l, optional: undefined }));

/**
 * "Create job" on an accepted quotation: the client, title and chosen lines go to a new job in the first stage.
 * Once per quotation: a second click opens the job made the first time.
 */
export const jobFromQuotation = async (quotationId: unknown): Promise<{ job: Job; created: boolean }> => {
  const q = await loadDoc(quotationId);
  if (q.kind !== 'quotation' || (q.status !== 'accepted' && q.status !== 'converted')) throw new HttpError(409, 'Only an accepted quotation can become a job.', 'not_accepted');
  const known = (await listJobs()).find(j => j.quotationId === q.id);
  if (known) return { job: await loadJob(known.id), created: false };
  const stages = jobStages((await loadServicesSettings()).services);
  const now = new Date().toISOString();
  const job: Job = {
    id: newId(), number: await nextNumber(COUNTERS, 'JOB'), clientId: q.clientId, clientName: q.client.company || q.client.name,
    title: clean(q.project?.title, 160) || clean(q.lines.find(l => lineIncluded(q, l))?.title, 160) || q.number || 'Job',
    quotationId: q.id, quotationNumber: q.number || undefined,
    invoiceId: q.convertedInvoiceId, stage: stages[0].id, dueDate: undefined,
    checklist: quoteLines(q).slice(0, 30).map(l => ({ id: newId().slice(0, 12), text: clean(l.title, 200), done: false })),
    notes: q.acceptance?.note ? `Client's note: ${q.acceptance.note}` : undefined, links: [], currency: q.currency, lines: quoteLines(q),
    createdAt: now, updatedAt: now,
  };
  await casUpdate<Job | null>(itemPath(job.id), null, cur => { if (cur) throw new HttpError(409, 'Busy, please try again.', 'busy'); return job; });
  await indexPut(job);
  return { job, created: true };
};

/**
 * "Make invoice": a draft invoice for the job. From its quotation when it has one (the quotation becomes "invoiced",
 * exactly like Quotations → Make invoice), else from the job's own lines. Once per job: a second click returns it.
 */
export const invoiceJob = async (id: unknown): Promise<{ job: Job; invoice: BillingDoc; created: boolean }> => {
  const job = await loadJob(id);
  if (job.invoiceId) {
    const inv = await loadDoc(job.invoiceId).catch(() => null);
    if (inv) return { job, invoice: inv, created: false };
  }
  let invoice: BillingDoc | null = null;
  if (job.quotationId) {
    const q = await loadDoc(job.quotationId).catch(() => null);
    if (q?.status === 'converted' && q.convertedInvoiceId) invoice = await loadDoc(q.convertedInvoiceId).catch(() => null);
    else if (q && (q.status === 'accepted' || q.status === 'sent')) invoice = await convertQuotation(q.id);
  }
  if (!invoice) {
    if (!job.lines.length) throw new HttpError(400, 'Add at least one line to the job first (what you will bill).', 'no_lines');
    invoice = await saveDoc({ kind: 'invoice', clientId: job.clientId, currency: job.currency, lines: job.lines, project: { title: job.title, ref: job.number } });
  }
  const inv = invoice;
  const saved = await casMutate<Job>(itemPath(job.id), j => ({ ...j, invoiceId: inv.id, invoiceNumber: inv.number || undefined, updatedAt: new Date().toISOString() }));
  await indexPut(saved);
  return { job: saved, invoice: inv, created: true };
};
