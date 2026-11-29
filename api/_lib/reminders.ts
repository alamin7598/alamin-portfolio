import { randomBytes } from 'node:crypto';
import { createDoc, getDoc, getDocForUpdate, putDoc, ConflictError } from './store.js';
import { HttpError } from './http.js';
import { waitUntil } from '@vercel/functions';
import { loadSiteDoc, normalizeSettings } from './booking.js';
import { isTestCopy, loadIntegrations } from './integrations.js';
import { sendMail } from './mail.js';
import { ownerDateOf } from './schedule.js';
import { bnNum, docLink, escHtml, listIndex, loadConfig, loadDoc, mailFrame, mutateDoc } from './billing.js';
import { amcDaily, amcEndingSoon } from './amc.js';
import { computeTotals, currencyOf, lineIncluded, money, primaryLang, printOf, waNumber, type BillingConfig, type BillingDoc, type ReminderLog } from '../../shared/billing.js';

/**
 * Automatic reminders:
 *  - to the client: an invoice is due soon, due today or overdue (repeated a few times), and a renewal is coming;
 *  - to the owner: one short daily summary when something needs attention.
 * Every client reminder is recorded on its document first (compare-and-set), so it goes out once, however
 * often the run is started (a cron job, the daily fallback, the "Send now" button).
 * Runs only on the live address in SITE_URL, never on a preview, a test copy or an old Vercel copy.
 */

const STATE = 'billing/reminders-state.json';
/** The writes and the mail sender, behind one object so a test can make them fail. */
export const io = { mutateDoc, sendMail, run: (o: Parameters<typeof runReminders>[0]) => runReminders(o), saveState: (fn: (s: State) => State) => saveState(fn), loadDoc };
const DAY = 86_400_000;
/** How long a claim may stay unconfirmed (sending one email takes seconds; the daily fallback looks again after 10 minutes). */
const SENDING_MS = 5 * 60_000;
type Lang = 'en' | 'bn' | 'ar';
export type RunItem = { docId: string; number: string; client: string; kind: ReminderLog['kind']; to: string; ok: boolean; note?: string };
export type RunResult = { day: string; dryRun: boolean; sent: RunItem[]; digest: 'sent' | 'nothing' | 'off' | 'no_email' | 'not_set_up' | 'failed' | 'already' | 'busy' | 'dry'; emailReady: boolean; readErrors: number; /** Reminders another run has claimed and not yet confirmed. */ busy: number };
type State = { lastDay?: string; /** A run in progress: it holds the day only for RUN_MS, so a run that was stopped part-way is taken over. */ dayClaim?: { day: string; at: number; id: string }; lastRunAt?: string; /** The day the owner's summary was delivered. */ lastDigestDay?: string; /** A summary being sent: holds the day for SENDING_MS. */ digestClaim?: { day: string; at: number; id: string }; last?: { sent: number; failed: number; digest: RunResult['digest'] } };

const daysBetween = (from: string, to: string) => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY);
const ownerTz = async () => normalizeSettings((await loadSiteDoc().catch(() => null))?.data.appointments).timezone || 'Asia/Dhaka';

/** Reminders run only for the live site (SITE_URL), so previews and copies that share the data never email anyone. */
export const isLiveHost = (host: string) => {
  const site = String(process.env.SITE_URL || '').trim();
  if (!/^https?:\/\/[^/\s]+/i.test(site) || isTestCopy()) return false;
  try { return new URL(site).host.toLowerCase() === host.toLowerCase().split(',')[0].trim(); } catch { return false; }
};
export const liveOrigin = () => String(process.env.SITE_URL || '').trim().replace(/\/+$/, '');

/* ------------------------------------------------------------------ texts (each language on its own) */
const T: Record<string, Record<Lang, string>> = {
  hello: { en: 'Assalamu alaikum', bn: 'আসসালামু আলাইকুম', ar: 'السلام عليكم' },
  beforeTitle: { en: 'Payment reminder', bn: 'পেমেন্টের রিমাইন্ডার', ar: 'تذكير بالدفع' },
  dueTitle: { en: 'Payment due today', bn: 'আজ পরিশোধের শেষ দিন', ar: 'موعد الدفع اليوم' },
  overdueTitle: { en: 'Payment overdue', bn: 'পরিশোধের সময় পেরিয়ে গেছে', ar: 'تأخر الدفع' },
  renewTitle: { en: 'Renewal coming up', bn: 'নবায়নের সময় আসছে', ar: 'موعد التجديد يقترب' },
  beforeText: { en: 'This is a friendly reminder that invoice {n} is due on {d}.', bn: 'বিনীতভাবে মনে করিয়ে দিচ্ছি, ইনভয়েস {n}-এর পরিশোধের শেষ তারিখ {d}।', ar: 'نذكّركم بلطف بأن موعد سداد الفاتورة {n} هو {d}.' },
  dueText: { en: 'Invoice {n} is due today ({d}).', bn: 'ইনভয়েস {n}-এর পরিশোধের শেষ তারিখ আজ ({d})।', ar: 'يستحق سداد الفاتورة {n} اليوم ({d}).' },
  overdueText: { en: 'Invoice {n} was due on {d} and still has a balance. If you have already paid, please reply with the transaction ID and we will update it.', bn: 'ইনভয়েস {n}-এর শেষ তারিখ ছিল {d}, এখনো কিছু টাকা বাকি আছে। আপনি যদি ইতিমধ্যে পরিশোধ করে থাকেন, ট্রানজেকশন আইডি জানিয়ে এই ইমেইলের উত্তর দিন, আমরা হালনাগাদ করে দেব।', ar: 'كان موعد سداد الفاتورة {n} في {d} وما زال عليها مبلغ متبقٍ. إن كنتم قد دفعتم بالفعل، فيُرجى الرد برقم العملية وسنحدّثها.' },
  renewText: { en: '{item} renews on {d}. Please let us know if you would like to keep it running, and we will send the invoice.', bn: '{item}-এর নবায়নের তারিখ {d}। চালু রাখতে চাইলে আমাদের জানান, আমরা ইনভয়েস পাঠিয়ে দেব।', ar: 'يتجدّد {item} في {d}. أخبرونا إن كنتم ترغبون في استمراره وسنرسل الفاتورة.' },
  no: { en: 'Invoice', bn: 'ইনভয়েস', ar: 'الفاتورة' },
  due: { en: 'Due date', bn: 'শেষ তারিখ', ar: 'تاريخ الاستحقاق' },
  total: { en: 'Total', bn: 'সর্বমোট', ar: 'الإجمالي' },
  balance: { en: 'Balance due', bn: 'বাকি', ar: 'المتبقي' },
  item: { en: 'Service', bn: 'সেবা', ar: 'الخدمة' },
  renews: { en: 'Renews on', bn: 'নবায়নের তারিখ', ar: 'تاريخ التجديد' },
  view: { en: 'View & download PDF', bn: 'দেখুন ও PDF ডাউনলোড করুন', ar: 'عرض وتنزيل PDF' },
  payHint: { en: 'You can pay with the Bangla QR on the invoice. Please write the invoice number as the reference.', bn: 'ইনভয়েসের বাংলা QR স্ক্যান করে পরিশোধ করুন, রেফারেন্সে ইনভয়েস নম্বর লিখুন।', ar: 'يمكنكم الدفع عبر رمز QR في الفاتورة مع كتابة رقم الفاتورة في المرجع.' },
  ignore: { en: 'If you have already paid, please ignore this message. Thank you.', bn: 'ইতিমধ্যে পরিশোধ করে থাকলে এই বার্তাটি উপেক্ষা করুন। ধন্যবাদ।', ar: 'إن كنتم قد دفعتم بالفعل فتجاهلوا هذه الرسالة. شكراً لكم.' },
};
const fill = (s: string, v: Record<string, string>) => s.replace(/\{(\w+)\}/g, (m, k) => (k in v ? v[k] : m));
const langOf = (d: BillingDoc): Lang => primaryLang(printOf(d)); // English for bilingual documents

/** The client's reminder email, in the document's language. */
const clientMail = (d: BillingDoc, cfg: BillingConfig, origin: string, kind: ReminderLog['kind'], item?: { title: string; date: string }) => {
  const lang = langOf(d);
  const tx = (k: string) => T[k][lang];
  const cur = currencyOf(d.currency, cfg.currencies);
  const t = computeTotals(d, cfg.currencies);
  const m = (x: number) => escHtml(money(x, cur, { bn: lang === 'bn' }));
  const n = (x: string) => escHtml(lang === 'bn' ? bnNum(x) : x);
  const num = n(d.number || ''), due = n(d.dueDate || '');
  if (kind === 'renewal' && item) {
    const html = mailFrame(cfg, lang, tx('renewTitle'),
      `${tx('hello')} ${escHtml(d.client.name)},<br>${fill(tx('renewText'), { item: `<b>${escHtml(item.title)}</b>`, d: `<b>${n(item.date)}</b>` })}`,
      [[tx('item'), escHtml(item.title)], [tx('renews'), n(item.date), true]], [tx('view'), docLink(origin, d)], '');
    return { subject: `${tx('renewTitle')} · ${item.title} · ${item.date}`, html };
  }
  const title = tx(kind === 'before_due' ? 'beforeTitle' : kind === 'due' ? 'dueTitle' : 'overdueTitle');
  const text = fill(tx(kind === 'before_due' ? 'beforeText' : kind === 'due' ? 'dueText' : 'overdueText'), { n: `<b>${num}</b>`, d: `<b>${due}</b>` });
  const html = mailFrame(cfg, lang, title, `${tx('hello')} ${escHtml(d.client.name)},<br>${text}`,
    [[tx('no'), num], [tx('due'), due], [tx('total'), m(t.total)], [tx('balance'), m(Math.max(0, t.balance)), true]],
    [tx('view'), docLink(origin, d)], `${tx('payHint')}${kind === 'overdue' ? '' : `<br>${tx('ignore')}`}`);
  return { subject: `${title} · ${d.number} · ${money(Math.max(0, t.balance), cur)}`, html };
};

/** What a document needs today: at most one reminder (the most relevant), plus its renewals. */
const plan = (d: BillingDoc, cfg: BillingConfig, day: string, tz: string, now: number) => {
  const r = cfg.reminders;
  const out: { kind: ReminderLog['kind']; key: string; item?: { title: string; date: string } }[] = [];
  const log = d.reminders || [];
  // An entry counts once it was sent, or while another run is sending it (a fresh "pending" claim).
  // A pending claim older than SENDING_MS was never confirmed (the run stopped or its writes failed): retry it.
  const live = (x: ReminderLog) => x.ok !== false && !(x.pending && now - Date.parse(x.at) > SENDING_MS);
  const has = (key: string) => log.some(x => x.key === key && live(x));
  const t = computeTotals(d, cfg.currencies);
  const open = d.kind === 'invoice' && (d.status === 'issued' || d.status === 'partially_paid') && t.balance > 0;
  if (open && d.dueDate) {
    const left = daysBetween(day, d.dueDate);
    if (left > 0 && r.beforeDue > 0 && left <= r.beforeDue && !has(`before:${d.dueDate}`)) out.push({ kind: 'before_due', key: `before:${d.dueDate}` });
    else if (left === 0 && r.onDue && !has(`due:${d.dueDate}`)) out.push({ kind: 'due', key: `due:${d.dueDate}` });
    else if (left < 0 && r.overdueEvery > 0) {
      const sent = log.filter(x => x.kind === 'overdue' && x.key.startsWith(`overdue:${d.dueDate}:`) && live(x));
      const last = sent.map(x => ownerDateOf(Date.parse(x.at), tz)).sort().pop();
      if (sent.length < r.overdueMax && (!last || daysBetween(last, day) >= r.overdueEvery)) out.push({ kind: 'overdue', key: `overdue:${d.dueDate}:${sent.length + 1}` });
    }
  }
  if (d.kind === 'invoice' && d.status !== 'draft' && d.status !== 'void' && r.renewalToClient) {
    for (const l of d.lines) {
      if (!l.renewsOn || !lineIncluded(d, l)) continue; // an optional line the client did not take is not theirs to renew
      const left = daysBetween(day, l.renewsOn);
      // The nearest threshold reached (e.g. 7 days, not 30, when the run catches up late)
      const th = [...r.renewalDays].sort((a, b) => a - b).find(x => left >= 0 && left <= x); // the smallest window reached (stored ascending; sorted again for older saved settings)
      if (th && !has(`renew:${l.id}:${l.renewsOn}:${th}`)) out.push({ kind: 'renewal', key: `renew:${l.id}:${l.renewsOn}:${th}`, item: { title: l.title, date: l.renewsOn } });
    }
  }
  return out;
};

/**
 * One run: client reminders for every open invoice and coming renewal, then the owner's summary (once a day).
 * `dryRun` lists what would go out without sending or recording anything.
 */
export const runReminders = async (opts: { origin: string; dryRun?: boolean; now?: number }): Promise<RunResult> => {
  const cfg = await loadConfig();
  const tz = await ownerTz();
  const now = opts.now ?? Date.now();
  const day = ownerDateOf(now, tz);
  const integrations = await loadIntegrations();
  const emailReady = !!(integrations.resend?.apiKey && integrations.resend.from);
  const result: RunResult = { day, dryRun: !!opts.dryRun, sent: [], digest: 'off', emailReady, readErrors: 0, busy: 0 };
  const index = await listIndex();
  const candidates = index.filter(s => s.kind === 'invoice' && s.status !== 'draft' && s.status !== 'void' && (s.dueDate || s.renewals.length));

  if (cfg.reminders.enabled && emailReady) {
    for (const s of candidates) {
      // A missing document (deleted since the index was written) is skipped; any other read error is reported,
      // so the daily fallback tries the day again.
      const d = await io.loadDoc(s.id).catch(e => { if (!(e instanceof HttpError && e.status === 404)) result.readErrors++; return null; });
      // Client reminders go by email only. Clients without one are listed in the owner's summary with a WhatsApp link instead.
      if (!d || d.remindersOff || !d.client.email) continue;
      // Claims another run holds and has not confirmed yet: this run leaves them alone, but the day is not done
      // until they are confirmed or expire (the run holding them may have stopped).
      result.busy += (d.reminders || []).filter(x => x.pending && now - Date.parse(x.at) <= SENDING_MS).length;
      for (const p of plan(d, cfg, day, tz, now)) {
        const item: RunItem = { docId: d.id, number: d.number || '', client: d.client.company || d.client.name, kind: p.kind, to: d.client.email, ok: true };
        if (opts.dryRun) { result.sent.push(item); continue; }
        // Claim first (compare-and-set): a second run at the same moment sees the key and skips it.
        // The claim carries a nonce, and the email goes out only once the stored document shows that nonce,
        // so a failed write never sends an email that the next run would send again. The claim stays "pending"
        // until the send is confirmed: if that last write fails, the claim expires and a later run retries it.
        const nonce = randomBytes(6).toString('hex');
        const saved = await io.mutateDoc(d.id, cur => {
          // Decide again on the latest copy: a payment, a pause or a void saved since planning cancels it.
          if (cur.remindersOff || !cur.client.email || !plan(cur, cfg, day, tz, now).some(x => x.key === p.key)) return cur;
          // Keep every key that can still matter; drop only entries older than any reminder window (2 years).
          const keep = (cur.reminders || []).filter(x => x.key !== p.key && Date.parse(x.at) > (opts.now ?? Date.now()) - 730 * DAY);
          cur.reminders = [...keep, { key: p.key, kind: p.kind, at: new Date(opts.now ?? Date.now()).toISOString(), to: d.client.email, ok: true, pending: true, id: nonce }];
          return cur;
        }, cfg).catch(() => null);
        const stored = saved || (await loadDoc(d.id).catch(() => null)); // the write may have landed before a later step failed
        if (!stored?.reminders?.some(x => x.key === p.key && x.id === nonce)) {
          // Not claimed by us. Skip quietly only when the latest copy shows it is done (another run sent it) or no
          // longer due (paid, paused, void). Otherwise the write failed: report it, so a later visit retries today.
          const settled = stored && (stored.remindersOff || !stored.client.email || !plan(stored, cfg, day, tz, now).some(x => x.key === p.key));
          if (!settled) result.sent.push({ ...item, ok: false, note: 'claim failed' });
          // Another run claimed it in the meantime and has not confirmed it yet: the day stays open until it does.
          else if (stored.reminders?.some(x => x.key === p.key && x.pending && x.id !== nonce && now - Date.parse(x.at) <= SENDING_MS)) result.busy++;
          continue;
        }
        // Write the email from the document as claimed (its latest balance and address)
        const mail = clientMail(stored, cfg, opts.origin, p.kind, p.item);
        const ok = await io.sendMail(integrations, stored.client.email, mail.subject, mail.html).catch(() => false);
        // Confirm it (sent), or mark it failed so the next run tries again. Tried twice; if both writes fail,
        // a failed send is retried once the claim expires, and a sent one may go a second time (a rare duplicate
        // is better than a missed payment reminder).
        const settle = (cur: BillingDoc) => { cur.reminders = (cur.reminders || []).map(x => (x.key === p.key && x.id === nonce ? { ...x, pending: undefined, ok, note: ok ? undefined : 'send failed' } : x)); return cur; };
        await io.mutateDoc(d.id, settle, cfg).catch(() => io.mutateDoc(d.id, settle, cfg)).catch(() => null);
        result.sent.push({ ...item, ok, note: ok ? undefined : 'send failed' });
      }
    }
  }

  // Services → AMC plans: renewal reminders to clients and the monthly draft invoices (api/_lib/amc.ts)
  const amc = await amcDaily({ day, dryRun: !!opts.dryRun, now, origin: opts.origin, cfg, emailReady, send: (to, subject, html) => io.sendMail(integrations, to, subject, html) })
    .catch(e => { console.error('AMC reminders failed:', e?.message || e); result.readErrors++; return { sent: [], drafts: 0 }; });
  result.sent.push(...amc.sent);

  result.digest = await ownerDigest(cfg, index, day, result, opts, emailReady, integrations);
  if (!opts.dryRun) await saveState(s => ({ ...s, lastRunAt: new Date(opts.now ?? Date.now()).toISOString(), last: { sent: result.sent.filter(x => x.ok).length, failed: result.sent.filter(x => !x.ok).length + result.readErrors, digest: result.digest } }));
  return result;
};

/* ------------------------------------------------------------------ the owner's daily summary */
const O: Record<string, Record<'bn' | 'en', string>> = {
  subject: { en: 'Billing summary', bn: 'বিলিংয়ের সারসংক্ষেপ' },
  intro: { en: 'Here is what needs attention today.', bn: 'আজ যেগুলোতে নজর দেওয়া দরকার:' },
  overdue: { en: 'Overdue invoices', bn: 'সময় পেরিয়ে যাওয়া ইনভয়েস' },
  soon: { en: 'Due in the next days', bn: 'শিগগিরই পরিশোধের তারিখ' },
  renew: { en: 'Renewals coming up', bn: 'আসন্ন নবায়ন' },
  quotes: { en: 'Quotations expiring soon', bn: 'শিগগিরই মেয়াদ শেষ হওয়া কোটেশন' },
  sent: { en: 'Reminders sent to clients today', bn: 'আজ ক্লায়েন্টদের পাঠানো রিমাইন্ডার' },
  late: { en: '{n} days late', bn: '{n} দিন দেরি' },
  inDays: { en: 'in {n} days', bn: '{n} দিন পরে' },
  today: { en: 'today', bn: 'আজ' },
  wa: { en: 'WhatsApp', bn: 'WhatsApp' },
  open: { en: 'Open the dashboard', bn: 'ড্যাশবোর্ড খুলুন' },
  noEmail: { en: 'No email address — remind by WhatsApp or phone.', bn: 'ইমেইল নেই — WhatsApp বা ফোনে মনে করিয়ে দিন।' },
  paused: { en: 'reminders paused', bn: 'রিমাইন্ডার বন্ধ' },
  emailOff: { en: 'Client reminders are not going out: the email service (Resend) is not set up yet. Dashboard → Setup → Meet / Zoom / Email.', bn: 'ক্লায়েন্টদের রিমাইন্ডার যাচ্ছে না: ইমেইল সার্ভিস (Resend) এখনো সেট করা হয়নি। ড্যাশবোর্ড → সেটআপ → মিট / জুম / ইমেইল।' },
};
const KIND: Record<ReminderLog['kind'], Record<'bn' | 'en', string>> = {
  before_due: { en: 'before due date', bn: 'শেষ তারিখের আগে' }, due: { en: 'due today', bn: 'আজ শেষ তারিখ' },
  overdue: { en: 'overdue', bn: 'সময় পেরিয়েছে' }, renewal: { en: 'renewal', bn: 'নবায়ন' },
};
/** WhatsApp text for one invoice, in the invoice's language (the owner sends it with one tap). */
const waText = (d: { number: string; dueDate: string | null; balance: string }, lang: Lang) => ({
  en: `Assalamu alaikum. A gentle reminder: invoice ${d.number} (due ${d.dueDate}) has ${d.balance} outstanding. Thank you.`,
  bn: `আসসালামু আলাইকুম। বিনীতভাবে মনে করিয়ে দিচ্ছি: ইনভয়েস ${d.number}-এর (শেষ তারিখ ${d.dueDate}) ${d.balance} বাকি আছে। ধন্যবাদ।`,
  ar: `السلام عليكم. تذكير لطيف: الفاتورة ${d.number} (تاريخ الاستحقاق ${d.dueDate}) عليها مبلغ متبقٍ ${d.balance}. شكراً لكم.`,
})[lang];

const ownerDigest = async (cfg: BillingConfig, index: Awaited<ReturnType<typeof listIndex>>, day: string, result: RunResult, opts: { origin: string; dryRun?: boolean; now?: number }, emailReady: boolean, integrations: Awaited<ReturnType<typeof loadIntegrations>>): Promise<RunResult['digest']> => {
  const r = cfg.reminders;
  if (!r.ownerDigest) return 'off';
  const to = cfg.company.email;
  const state = (await getDoc<State>(STATE))?.data || {};
  if (!opts.dryRun && state.lastDigestDay === day) return 'already';
  const L = r.ownerLang;
  const tx = (k: string, v: Record<string, string> = {}) => fill(O[k][L], v);
  const window = Math.max(r.beforeDue, 3);
  // The owner always sees renewals of the next 7 days (or the longest reminder window), even with client renewal emails off.
  const renewWindow = r.renewalDays.length ? Math.max(...r.renewalDays, 7) : 7;
  const lines: { section: string; html: string }[] = [];
  const open = index.filter(s => s.kind === 'invoice' && (s.status === 'issued' || s.status === 'partially_paid') && s.total - s.paid > 0 && s.dueDate);
  for (const s of open) {
    const left = daysBetween(day, s.dueDate!);
    if (left > window) continue;
    // A deleted invoice (404) is skipped. Any other read error: send no summary now (an incomplete one would be
    // marked delivered); 'failed' keeps the day open, so a later run builds the full summary.
    let readFailed = false;
    const d = await io.loadDoc(s.id).catch(e => { if (!(e instanceof HttpError && e.status === 404)) readFailed = true; return null; });
    if (readFailed) return 'failed';
    if (!d) continue;
    const cur = currencyOf(s.currency, cfg.currencies);
    const bal = money(s.total - s.paid, cur);
    const phone = waNumber(d.client.phone);
    const wa = phone ? ` · <a href="https://wa.me/${phone}?text=${encodeURIComponent(waText({ number: s.number || '', dueDate: s.dueDate, balance: bal }, langOf(d)))}">${tx('wa')}</a>` : '';
    const when = left < 0 ? tx('late', { n: String(-left) }) : left === 0 ? tx('today') : tx('inDays', { n: String(left) });
    const notes = [d.client.email ? '' : tx('noEmail'), d.remindersOff ? tx('paused') : ''].filter(Boolean).join(' · ');
    lines.push({ section: left < 0 ? 'overdue' : 'soon', html: `<b>${escHtml(s.number || '')}</b> · ${escHtml(s.clientName)} · <b>${escHtml(bal)}</b> · ${escHtml(when)}${wa}${notes ? `<br><span style="color:#b45309">${escHtml(notes)}</span>` : ''}` });
  }
  for (const s of index.filter(x => x.kind === 'invoice' && x.status !== 'draft' && x.status !== 'void')) {
    for (const rn of s.renewals) {
      const left = daysBetween(day, rn.date);
      if (left < 0 || left > renewWindow) continue;
      lines.push({ section: 'renew', html: `${escHtml(rn.title)} · ${escHtml(s.clientName)} · ${escHtml(rn.date)} (${escHtml(left === 0 ? tx('today') : tx('inDays', { n: String(left) }))})` });
    }
  }
  // Maintenance contracts (AMC plans) ending within their reminder window
  for (const a of await amcEndingSoon(day).catch(() => [])) {
    lines.push({ section: 'renew', html: `${escHtml(a.title)} · ${escHtml(a.client)} · ${escHtml(a.date)} (${escHtml(a.left === 0 ? tx('today') : tx('inDays', { n: String(a.left) }))})` });
  }
  for (const s of index.filter(x => x.kind === 'quotation' && x.status === 'sent' && x.dueDate)) {
    const left = daysBetween(day, s.dueDate!);
    if (left < 0 || left > 3) continue;
    lines.push({ section: 'quotes', html: `<b>${escHtml(s.number || '')}</b> · ${escHtml(s.clientName)} · ${escHtml(s.dueDate!)}` });
  }
  for (const x of result.sent) lines.push({ section: 'sent', html: `${escHtml(x.number)} · ${escHtml(x.client)} · ${escHtml(KIND[x.kind][L])}${x.ok ? ' ✓' : ' ✗'}` });
  if (!lines.length) return 'nothing';
  if (opts.dryRun) return 'dry';
  if (!to) return 'no_email';
  if (!emailReady) return 'not_set_up'; // not a delivery failure: nothing to retry until email is set up
  // Claim the summary first, so two runs never send two. The claim holds for SENDING_MS and the day counts as done
  // only once delivery is confirmed (lastDigestDay); a run that stopped, or failed and could not release its claim,
  // is retried once the claim expires. 'busy': another run holds a fresh claim (the day is not done yet).
  const nonce = randomBytes(6).toString('hex');
  const now = opts.now ?? Date.now();
  const release = () => io.saveState(s => (s.digestClaim?.id === nonce ? { ...s, digestClaim: undefined } : s)).catch(() => null);
  let outcome = 'already' as 'claimed' | 'already' | 'busy';
  const st = await io.saveState(s => {
    outcome = s.lastDigestDay === day ? 'already' : s.digestClaim?.day === day && now - s.digestClaim.at <= SENDING_MS ? 'busy' : 'claimed';
    return outcome === 'claimed' ? { ...s, digestClaim: { day, at: now, id: nonce } } : s;
  }).catch(() => null);
  if (!st) { await release(); return 'failed'; }
  if (outcome !== 'claimed') return outcome;
  const sections = (['overdue', 'soon', 'renew', 'quotes', 'sent'] as const).map(k => {
    const items = lines.filter(l => l.section === k);
    return items.length ? `<h3 style="margin:18px 0 6px;font-size:15px;color:#3b0764">${escHtml(tx(k))} (${items.length})</h3><ul style="margin:0;padding-left:18px;font-size:14px;line-height:1.6">${items.map(i => `<li>${i.html}</li>`).join('')}</ul>` : '';
  }).join('');
  const html = `<div style="font-family:${L === 'bn' ? "'Hind Siliguri',Arial" : 'Arial'},sans-serif;max-width:600px;margin:auto;color:#1b0b3a">
  <h2 style="margin:0 0 6px">${escHtml(tx('subject'))} · ${escHtml(L === 'bn' ? bnNum(day) : day)}</h2><p style="margin:0">${escHtml(tx('intro'))}</p>
  ${!emailReady || !cfg.reminders.enabled ? `<p style="color:#b45309">${escHtml(tx('emailOff'))}</p>` : ''}${sections}
  <p style="margin-top:20px"><a href="${escHtml(opts.origin)}/#admin">${escHtml(tx('open'))}</a></p></div>`;
  const ok = await io.sendMail(integrations, to, `${tx('subject')} · ${day}`, html).catch(() => false);
  if (ok) await io.saveState(s => ({ ...s, lastDigestDay: day, digestClaim: s.digestClaim?.id === nonce ? undefined : s.digestClaim })).catch(() => null);
  else await release();
  return ok ? 'sent' : 'failed';
};

/* ------------------------------------------------------------------ state and the daily fallback */
const saveState = async (fn: (s: State) => State) => {
  for (let i = 0; i < 6; i++) {
    const cur = await getDocForUpdate<State>(STATE);
    const next = fn(structuredClone(cur?.data || {}));
    try {
      if (cur) await putDoc(STATE, next, { ifMatch: cur.etag }); else await createDoc(STATE, next);
      return next;
    } catch (e) { if (!(e instanceof ConflictError)) throw e; await new Promise(r => setTimeout(r, 30 + Math.random() * 90)); }
  }
  return null;
};

export const reminderStatus = async () => ((await getDoc<State>(STATE))?.data || {}) as State;

// Per-process throttle only (it starts again after a restart or a serverless cold start); the stored day claim
// below is what keeps it to one run a day, so a lost throttle costs at most a cached read.
let lastCheck = 0;
/** How long a run in progress holds the day. A run takes seconds; one stopped part-way (a serverless freeze, a restart) is taken over after this. */
const RUN_MS = 15 * 60_000;
/**
 * The fallback when no cron job is set up: the first request to the live site after 9:00 (owner's time)
 * starts the day's run in the background, once a day. Never blocks or fails the request that started it.
 * On Vercel the run is registered with waitUntil, so the function stays alive until it finishes.
 */
export const maybeRunDaily = (host: string, test?: { skipThrottle?: boolean; now?: number }) => {
  const now = test?.now ?? Date.now();
  if (!test?.skipThrottle && now - lastCheck < 10 * 60_000) return; // look at most every 10 minutes per server process
  lastCheck = now;
  if (!isLiveHost(host)) return;
  const task = (async () => {
    const tz = await ownerTz();
    const day = ownerDateOf(now, tz);
    const hour = Number(new Intl.DateTimeFormat('en-GB', { timeZone: tz, hour: '2-digit', hourCycle: 'h23' }).format(new Date(now)));
    if (hour < 9) return;
    // Claim the day as "running"; it is marked done only when the run finishes cleanly.
    const id = randomBytes(6).toString('hex');
    let claimed = false;
    const st = await saveState(s => {
      claimed = false;
      if (s.lastDay === day || (s.dayClaim?.day === day && now - s.dayClaim.at < RUN_MS)) return s;
      claimed = true;
      return { ...s, dayClaim: { day, at: now, id } };
    });
    if (!st || !claimed) return;
    const mine = (s: State) => s.dayClaim?.id === id;
    let done = false;
    try {
      const r = await io.run({ origin: liveOrigin(), now });
      // A delivery failure (the email service refused or timed out), a failed claim, a failed read or another run's
      // unconfirmed claims keep the day open for a later visit; reminders already sent never go twice.
      done = !((r?.sent || []).some(x => !x.ok) || r?.readErrors || r?.busy || r?.digest === 'failed' || r?.digest === 'busy');
    } finally {
      // Done: mark the day. Otherwise (a failure, or an error thrown): give the day back, so the next visit tries again.
      await saveState(s => (mine(s) ? { ...s, dayClaim: undefined, ...(done ? { lastDay: day } : {}) } : s)).catch(() => null);
    }
  })().catch(e => console.error('reminders:', e?.message || e));
  waitUntil(task); // no-op outside Vercel (on Node the process keeps running)
  return task;
};
