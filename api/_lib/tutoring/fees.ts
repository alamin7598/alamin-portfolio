import { HttpError } from '../http.js';
import { getDoc } from '../store.js';
import { listIndex, loadDoc, type Summary } from '../billing.js';
import { listStudents, patchStudent } from '../students.js';
import { loadIntegrations } from '../integrations.js';
import { sendMail } from '../mail.js';
import { notifyWhatsApp } from '../whatsapp.js';
import { currencyOf, money } from '../../../shared/billing.js';
import { addMonths, computeDues, daysBetween, feeKey, isYm, studentState, type FeeDue, type FeeRecord } from '../../../shared/tutoring.js';
import { P, clean, loadTutoringSettings, mutate, newId, siteCtx } from './common.js';
import { clientFor, invoiceWithPayment, issueInvoice, paymentOn } from './money.js';

/**
 * Fees & packages (Tutoring): each student's monthly fee and fee day give one due per month, worked out when the page
 * is opened (no cron). Recording a payment makes a receipt through billing (api/_lib/tutoring/money.ts); this document
 * only remembers which invoice belongs to which student and month, and which fee reminders went out.
 */
type Rec = FeeRecord & { claim?: string; voided?: string[] };
type Doc = { records: Record<string, Rec>; reminders: Record<string, { kind: string; at: string }[]> };
const empty = (): Doc => ({ records: {}, reminders: {} });

const loadFeesDoc = async () => (await getDoc<Doc>(P.fees))?.data || empty();

/** The stored records, with what was paid read from the billing index (a receipt removed in billing shows here too). */
const liveRecords = async (doc: Doc): Promise<Record<string, FeeRecord>> => {
  const idx = new Map((await listIndex().catch(() => [] as Summary[])).map(s => [s.id, s] as const));
  const out: Record<string, FeeRecord> = {};
  for (const [k, r] of Object.entries(doc.records)) {
    if (!r.invoiceId) continue;
    const s = idx.get(r.invoiceId);
    if (!s || s.status === 'void') continue;
    out[k] = { invoiceId: r.invoiceId, total: s.total, currency: s.currency, paid: s.paid };
  }
  return out;
};

/** Is this invoice still there and not void? (Read errors other than "not found" are thrown, never taken as void.) */
const invoiceLive = async (id: string) => {
  try { return (await loadDoc(id)).status !== 'void'; }
  catch (e) { if (e instanceof HttpError && (e.status === 404 || e.status === 400)) return false; throw e; }
};

export const listDues = async (opts: { today?: string } = {}) => {
  const [cfg, students, doc, ctx] = await Promise.all([loadTutoringSettings(), listStudents(), loadFeesDoc(), siteCtx()]);
  const today = opts.today || ctx.today;
  const dues = computeDues(students, await liveRecords(doc), cfg, today);
  return { today, dues, reminders: doc.reminders, settings: cfg };
};

/** Totals per month and currency: expected, received, still due. */
export const monthTotals = (dues: FeeDue[]) => {
  const out: Record<string, Record<string, { expected: number; received: number; outstanding: number; count: number; paid: number }>> = {};
  for (const d of dues) {
    const m = (out[d.month] ||= {});
    const x = (m[d.currency] ||= { expected: 0, received: 0, outstanding: 0, count: 0, paid: 0 });
    x.expected += d.amount; x.received += d.paid; x.outstanding += d.balance; x.count++;
    if (d.status === 'paid') x.paid++;
  }
  return out;
};

/**
 * Records a payment for a student's month. The first payment of a month issues that month's invoice (made out to the
 * guardian when there is one); later payments go on the same invoice. Returns the receipt.
 */
export const recordFeePayment = async (body: any, origin: string) => {
  const studentId = clean(body?.studentId, 40);
  const month = isYm(body?.month) ? body.month : '';
  if (!month) throw new HttpError(400, 'Choose the month.', 'bad_month');
  const st = (await listStudents()).find(s => s.id === studentId);
  if (!st) throw new HttpError(404, 'Student not found', 'not_found');
  const amount = Math.round(Number(body?.amount) || 0);
  if (amount <= 0) throw new HttpError(400, 'Enter the amount received.', 'bad_amount');
  const cfg = await loadTutoringSettings();
  const key = feeKey(st.id, month);
  const payment = { amount, method: clean(body?.method, 40) || 'Cash', reference: clean(body?.reference, 80) || undefined, paidAt: body?.paidAt ? String(body.paidAt) : undefined, note: clean(body?.note, 200) || undefined };
  const email = body?.email === true;

  const existing = (await loadFeesDoc()).records[key];
  // The month's invoice was voided in Billing (a refund, then "Void") or removed: the dues list no longer counts it
  // (liveRecords), so the month is unpaid again and this payment issues a new invoice for it, replacing the link.
  const stale = existing?.invoiceId && !(await invoiceLive(existing.invoiceId)) ? existing.invoiceId : '';
  if (existing?.invoiceId && !stale) return { key, ...(await paymentOn(existing.invoiceId, payment, origin, email)) };

  // Claim the month first (compare-and-set), so two payments at once cannot issue two invoices for it.
  const claim = newId('fc');
  let before: Rec | undefined;
  const doc = await mutate<Doc>(P.fees, empty, cur => {
    const r = cur.records[key];
    before = r;
    if (r?.invoiceId && r.invoiceId !== stale) return cur;
    if (r?.claim && r.claim !== claim) throw new HttpError(409, 'Another payment for this month is being recorded. Try again in a moment.', 'busy');
    const voided = [...(r?.voided || []), ...(r?.invoiceId ? [r.invoiceId] : [])].slice(-10);
    return { ...cur, records: { ...cur.records, [key]: { invoiceId: '', total: 0, currency: '', paid: 0, claim, ...(voided.length ? { voided } : {}) } } };
  });
  if (doc.records[key]?.invoiceId) return { key, ...(await paymentOn(doc.records[key].invoiceId, payment, origin, email)) };
  const voided = doc.records[key]?.voided;
  try {
    const fee = st.fee || amount;
    const currency = st.currency || cfg.currency;
    const client = await clientFor({ name: st.guardian || st.name, email: st.email, phone: st.phone }, currency, st.billingClientId);
    if (client.id !== st.billingClientId) await patchStudent(st.id, { billingClientId: client.id }).catch(() => undefined);
    const label = new Intl.DateTimeFormat('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${month}-01T00:00:00Z`));
    const out = await invoiceWithPayment({
      client, currency, title: `Tutoring fee · ${label}`, ref: st.id, period: label, origin, email,
      lines: [{ title: `Monthly fee — ${st.plan || 'Classes'} — ${label}`, detail: st.guardian ? `Student: ${st.name}` : undefined, price: Math.max(fee, amount) }],
      payment,
    });
    await mutate<Doc>(P.fees, empty, cur => ({ ...cur, records: { ...cur.records, [key]: { invoiceId: out.invoiceId, total: Math.max(fee, amount), currency, paid: amount, ...(voided ? { voided } : {}) } } }));
    return { key, ...out };
  } catch (e) {
    // Nothing was issued: the month goes back to what it was (no record, or the link to the voided invoice)
    await mutate<Doc>(P.fees, empty, cur => {
      if (cur.records[key]?.claim !== claim) return cur;
      const records = { ...cur.records };
      if (before?.invoiceId) records[key] = before;
      else delete records[key];
      return { ...cur, records };
    }).catch(() => undefined);
    throw e;
  }
};

/**
 * The month's invoice for a student, issued now without a payment when there is none yet (the student portal pays it
 * online). Claimed first like recordFeePayment, so a payment recorded at the same time cannot issue a second one.
 */
export const ensureFeeInvoice = async (studentId: string, month: string): Promise<string> => {
  if (!isYm(month)) throw new HttpError(400, 'Choose the month.', 'bad_month');
  const st = (await listStudents()).find(s => s.id === studentId);
  if (!st) throw new HttpError(404, 'Student not found', 'not_found');
  const key = feeKey(st.id, month);
  const existing = (await loadFeesDoc()).records[key];
  if (existing?.invoiceId && (await invoiceLive(existing.invoiceId))) return existing.invoiceId;
  const stale = existing?.invoiceId || '';
  const claim = newId('fc');
  let before: Rec | undefined;
  const doc = await mutate<Doc>(P.fees, empty, cur => {
    const r = cur.records[key];
    before = r;
    if (r?.invoiceId && r.invoiceId !== stale) return cur;
    if (r?.claim && r.claim !== claim) throw new HttpError(409, 'Another payment for this month is being recorded. Try again in a moment.', 'busy');
    const voided = [...(r?.voided || []), ...(r?.invoiceId ? [r.invoiceId] : [])].slice(-10);
    return { ...cur, records: { ...cur.records, [key]: { invoiceId: '', total: 0, currency: '', paid: 0, claim, ...(voided.length ? { voided } : {}) } } };
  });
  if (doc.records[key]?.invoiceId) return doc.records[key].invoiceId;
  const voided = doc.records[key]?.voided;
  try {
    const cfg = await loadTutoringSettings();
    const currency = st.currency || cfg.currency;
    const fee = st.fee || 0;
    if (fee <= 0) throw new HttpError(400, 'This student has no monthly fee.', 'no_fee');
    const client = await clientFor({ name: st.guardian || st.name, email: st.email, phone: st.phone }, currency, st.billingClientId);
    if (client.id !== st.billingClientId) await patchStudent(st.id, { billingClientId: client.id }).catch(() => undefined);
    const label = new Intl.DateTimeFormat('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${month}-01T00:00:00Z`));
    const doc2 = await issueInvoice({
      client, currency, title: `Tutoring fee · ${label}`, ref: st.id, period: label,
      lines: [{ title: `Monthly fee — ${st.plan || 'Classes'} — ${label}`, detail: st.guardian ? `Student: ${st.name}` : undefined, price: fee }],
    });
    await mutate<Doc>(P.fees, empty, cur => ({ ...cur, records: { ...cur.records, [key]: { invoiceId: doc2.id, total: fee, currency, paid: 0, ...(voided ? { voided } : {}) } } }));
    return doc2.id;
  } catch (e) {
    await mutate<Doc>(P.fees, empty, cur => {
      if (cur.records[key]?.claim !== claim) return cur;
      const records = { ...cur.records };
      if (before?.invoiceId) records[key] = before;
      else delete records[key];
      return { ...cur, records };
    }).catch(() => undefined);
    throw e;
  }
};

/* ------------------------------------------------------------------ reminders */

const T = {
  en: (name: string, month: string, amt: string, due: string, late: boolean) => `Assalamu alaikum. ${late ? 'A gentle reminder: the' : 'The'} fee for ${name} for ${month} (${amt}) ${late ? 'was due on' : 'is due on'} ${due}. If you have already paid, please ignore this message. JazakAllahu khairan.`,
  bn: (name: string, month: string, amt: string, due: string, late: boolean) => `আসসালামু আলাইকুম। ${name}-এর ${month} মাসের ফি (${amt}) ${late ? `${due} তারিখে পরিশোধের কথা ছিল — বিনীতভাবে মনে করিয়ে দিচ্ছি` : `${due} তারিখের মধ্যে পরিশোধ করতে হবে`}। ইতিমধ্যে পরিশোধ করে থাকলে এই বার্তাটি উপেক্ষা করুন। জাযাকাল্লাহু খাইরান।`,
};
export const feeMessage = (d: FeeDue, lang: 'en' | 'bn' = 'en') => {
  const month = new Intl.DateTimeFormat(lang === 'bn' ? 'bn-BD' : 'en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${d.month}-01T00:00:00Z`));
  return T[lang](d.name, month, money(d.balance, currencyOf(d.currency)), d.dueDate, d.status === 'overdue');
};

/** Which reminder a due needs today, if any (one per kind and month; overdue ones repeat a few times). */
export const reminderFor = (d: FeeDue, sent: { kind: string; at: string }[], rules: Awaited<ReturnType<typeof loadTutoringSettings>>, today: string): string | null => {
  const r = rules.feeReminders;
  if (!r.on || d.balance <= 0) return null;
  const left = daysBetween(today, d.dueDate);
  if (left > 0) return r.beforeDays > 0 && left <= r.beforeDays && !sent.some(x => x.kind === 'before') ? 'before' : null;
  if (left === 0) return r.onDue && !sent.some(x => x.kind === 'due') ? 'due' : null;
  if (-left <= rules.overdueAfter || r.overdueEvery <= 0) return null;
  const over = sent.filter(x => x.kind.startsWith('overdue')).sort((a, b) => a.at.localeCompare(b.at));
  if (over.length >= r.overdueMax) return null;
  const last = over[over.length - 1];
  if (last && daysBetween(last.at.slice(0, 10), today) < r.overdueEvery) return null;
  return `overdue${over.length + 1}`;
};

/** Sends fee reminders that are due today (email and WhatsApp, each when set up). Claimed first, so each goes once. */
export const runFeeReminders = async (opts: { today?: string } = {}) => {
  const { dues, reminders, settings, today } = await listDues(opts);
  const plan = dues.map(d => ({ d, kind: reminderFor(d, reminders[d.key] || [], settings, today) })).filter(x => x.kind && (x.d.email || x.d.phone)) as { d: FeeDue; kind: string }[];
  if (!plan.length) return 0;
  const at = new Date().toISOString();
  const claimed = new Set<string>();
  await mutate<Doc>(P.fees, empty, cur => {
    claimed.clear();
    const rem = { ...cur.reminders };
    for (const { d, kind } of plan) {
      const list = rem[d.key] || [];
      if (list.some(x => x.kind === kind)) continue;
      rem[d.key] = [...list, { kind, at }];
      claimed.add(`${d.key}|${kind}`);
    }
    return { ...cur, reminders: rem };
  });
  const integrations = await loadIntegrations();
  const students = await listStudents();
  let sent = 0;
  for (const { d, kind } of plan) {
    if (!claimed.has(`${d.key}|${kind}`)) continue;
    const st = students.find(s => s.id === d.studentId);
    if (!st || studentState(st) !== 'active' && d.status !== 'overdue') continue;
    const text = feeMessage(d, 'en');
    if (settings.feeReminders.email && d.email) if (await sendMail(integrations, d.email, `Fee reminder — ${d.month}`, `<div style="font-family:Arial,sans-serif;max-width:520px;margin:auto;padding:20px">${text.replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]!))}</div>`)) sent++;
    if (settings.feeReminders.whatsapp && d.phone) {
      const month = new Intl.DateTimeFormat('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${d.month}-01T00:00:00Z`));
      if ((await notifyWhatsApp('fee_reminder', { to: d.phone, values: [d.name, month, money(d.balance, currencyOf(d.currency)), d.dueDate] })) === 'sent') sent++;
    }
  }
  return sent;
};

/** Marks a manual reminder (the owner pressed WhatsApp / email on a due), so the automatic one does not repeat it today. */
export const noteReminder = async (key: string, kind: string) => {
  if (!/^st_[a-f0-9]{12}:\d{4}-\d{2}$/.test(key)) throw new HttpError(400, 'Unknown fee', 'bad_key');
  await mutate<Doc>(P.fees, empty, cur => ({ ...cur, reminders: { ...cur.reminders, [key]: [...(cur.reminders[key] || []), { kind: clean(kind, 20) || 'manual', at: new Date().toISOString() }].slice(-20) } }));
};

/** The last months for the totals chart. */
export const lastMonths = (today: string, n = 6) => Array.from({ length: n }, (_, i) => addMonths(today.slice(0, 7), i - n + 1));
