/**
 * Newsletter: subscribers with double opt-in, issues, and sending in resumable batches.
 *
 * Storage (all under outreach/):
 *   subscribers.json         every subscriber in one document (compare-and-set; at most MAX_SUBS)
 *   issues.json              issue summaries for the list; issues/<id>.json the full issue (subject and body per language)
 *   sends/<issueId>.json     the one send record of an issue: who gets it and how far it got (created once, never twice)
 *   auto/<postId>.json       marks a blog post that was made into an issue by "send new posts automatically"
 *   usage/<day>.json         emails sent that day (the daily cap) and the assistant's message counts
 */
import { ConflictError, createDoc, deleteDoc, getDoc, getDocForUpdate, putDoc } from '../store.js';
import { HttpError } from '../http.js';
import { loadIndex, loadPost } from '../blog.js';
import { isLive, pick, type BlogPost } from '../../../shared/blog.js';
import {
  CONFIRM_RESEND_MS, CONFIRM_TTL_MS, EMAIL_RE, OUT_LANGS, cleanEmail, inLang, isOutLang, issueSummary, line, nextBatch, outLang, sendCounts, sendDone, subRow, tri,
  type Issue, type IssueSummary, type OutLang, type Recipient, type SendRecord, type SendTarget, type SubSource, type Subscriber, type SubscriberRow,
} from '../../../shared/outreach.js';
import { casUpdate, hashIp, loadOutreachSettings, loadSiteSettings, mailConfig, newId, newToken, siteName, sleep, today } from './common.js';
import { confirmUrl, emailBody, emailHtml, mailText, sendNewsletterMail, unsubUrl } from './mailer.js';

const SUBS = 'outreach/subscribers.json';
const ISSUES = 'outreach/issues.json';
const issuePath = (id: string) => `outreach/issues/${id}.json`;
const sendPath = (id: string) => `outreach/sends/${id}.json`;
const autoPath = (postId: string) => `outreach/auto/${postId}.json`;
const usagePath = (day: string) => `outreach/usage/${day}.json`;
export const MAX_SUBS = 20_000;
const ISSUE_ID = /^i_[a-f0-9]{18}$/;
const SUB_ID = /^s_[a-f0-9]{18}$/;
/** Gap between two emails (Resend allows a few requests a second). */
export let SEND_GAP_MS = 550;
export const setSendGapForTests = (ms: number) => { SEND_GAP_MS = ms; };

type SubsDoc = { subs: Subscriber[] };
type IssuesDoc = { issues: IssueSummary[] };
export type Usage = { mail: number; chat: number; ips: Record<string, number> };

/* ------------------------------------------------------------------ usage (daily caps) */

/** Takes up to `n` from today's email allowance; returns how many may be sent (0 = the daily cap is reached). */
export const reserveMail = async (n: number, limit: number, now = Date.now()) => {
  if (n <= 0) return 0;
  let got = 0;
  await casUpdate<Usage>(usagePath(today(now)), { mail: 0, chat: 0, ips: {} }, u => {
    got = limit > 0 ? Math.max(0, Math.min(n, limit - (u.mail || 0))) : n;
    return { ...u, mail: (u.mail || 0) + got };
  });
  return got;
};
/** Gives back allowance that was reserved but not used (a batch stopped early). */
const releaseMail = async (n: number, now = Date.now()) => {
  if (n <= 0) return;
  await casUpdate<Usage>(usagePath(today(now)), { mail: 0, chat: 0, ips: {} }, u => ({ ...u, mail: Math.max(0, (u.mail || 0) - n) }));
};
export const usageToday = async (now = Date.now()): Promise<Usage> => (await getDoc<Usage>(usagePath(today(now))))?.data || { mail: 0, chat: 0, ips: {} };
export { usagePath };

/* ------------------------------------------------------------------ subscribers */

export const listSubscribers = async (): Promise<Subscriber[]> => (await getDoc<SubsDoc>(SUBS))?.data.subs || [];
export const subscriberRows = async (): Promise<SubscriberRow[]> => (await listSubscribers()).map(subRow);
const updateSubs = (fn: (subs: Subscriber[]) => Subscriber[]) => casUpdate<SubsDoc>(SUBS, { subs: [] }, d => ({ subs: fn(d.subs) }));

const SOURCES: SubSource[] = ['footer', 'page', 'manual', 'chat'];
/** The public form (footer or /newsletter). Returns null for bots (the hidden field was filled). */
export const parseSignup = (body: any) => {
  if (String(body?.website || '').trim()) return null;
  const email = cleanEmail(body?.email);
  if (!EMAIL_RE.test(email)) throw new HttpError(400, 'Please enter a valid email address.', 'bad_email');
  if (body?.consent !== true) throw new HttpError(400, 'Please agree to get the newsletter.', 'no_consent');
  return { email, name: line(body?.name, 80), lang: outLang(body?.lang), source: (SOURCES.includes(body?.source) && body.source !== 'manual' ? body.source : 'page') as SubSource };
};

const confirmMail = async (s: Subscriber, origin: string) => {
  const cfg = await mailConfig();
  if (!cfg) throw new HttpError(503, 'The newsletter is not available right now.', 'mail_off');
  const [ns, site] = await Promise.all([loadOutreachSettings(), loadSiteSettings()]);
  if (!(await reserveMail(1, ns.newsletter.dailyLimit))) throw new HttpError(503, 'Signups are paused for today. Please try again tomorrow.', 'daily_limit');
  const t = mailText(s.lang);
  const btn = `<p style="margin:22px 0"><a href="${confirmUrl(origin, s.confirmToken)}" style="display:inline-block;background:#9333ea;color:#fff;padding:12px 22px;border-radius:10px;text-decoration:none;font-weight:700">${t.confirmBtn}</a></p>`;
  const html = emailHtml({ l: s.lang, site: siteName(site), origin, title: t.confirmTitle, inner: `<p>${t.confirmText}</p>${btn}<p style="font-size:13px;color:#64748b;word-break:break-all">${confirmUrl(origin, s.confirmToken)}</p>`, footer: ns.newsletter.footer });
  const r = await sendNewsletterMail(cfg, { to: s.email, subject: t.confirmTitle, html, senderName: ns.newsletter.senderName });
  if (!r.ok) {
    await releaseMail(1);
    throw new HttpError(502, 'Could not send the confirmation email. Please try again later.', 'mail_failed');
  }
};

/**
 * Signup: a new address (or one that unsubscribed) gets a confirmation email and stays "pending" until the link is
 * opened. The answer is the same whether the address was known or not (nobody can test who is subscribed).
 */
export const subscribe = async (input: { email: string; name: string; lang: OutLang; source: SubSource }, ip: string, origin: string) => {
  const now = new Date();
  const ipHash = await hashIp(ip);
  let mail: Subscriber | null = null;
  await updateSubs(subs => {
    mail = null;
    const old = subs.find(x => x.email === input.email);
    if (old?.status === 'confirmed') return subs;
    if (old?.status === 'pending' && old.confirmSentAt && now.getTime() - Date.parse(old.confirmSentAt) < CONFIRM_RESEND_MS) return subs;
    if (!old && subs.length >= MAX_SUBS) throw new HttpError(503, 'The newsletter is not available right now.', 'subs_full');
    const s: Subscriber = old
      ? { ...old, name: old.name || input.name, lang: input.lang, status: 'pending', updatedAt: now.toISOString(), confirmToken: newToken(), confirmSentAt: now.toISOString(), ipHash }
      : {
        id: newId('s_'), email: input.email, name: input.name, lang: input.lang, source: input.source, status: 'pending', createdAt: now.toISOString(), updatedAt: now.toISOString(),
        consentAt: '', consentNote: '', ipHash, token: newToken(), confirmToken: newToken(), confirmSentAt: now.toISOString(), confirmedAt: '', unsubscribedAt: '',
      };
    mail = s;
    return old ? subs.map(x => (x === old ? s : x)) : [...subs, s];
  });
  const s = mail as Subscriber | null;
  if (s) {
    try { await confirmMail(s, origin); } catch (e) {
      // Let the visitor try again right away: the confirmation was not sent.
      await updateSubs(subs => subs.map(x => (x.id === s.id && x.confirmToken === s.confirmToken ? { ...x, confirmSentAt: '' } : x))).catch(() => null);
      throw e;
    }
  }
  return { ok: true };
};

const byToken = (subs: Subscriber[], kind: 'token' | 'confirmToken', token: unknown) => {
  const t = String(token || '');
  return /^[a-f0-9]{48}$/.test(t) ? subs.find(x => x[kind] === t) || null : null;
};

export type ConfirmResult = { result: 'confirmed' | 'already' | 'expired' | 'invalid'; sub?: Subscriber };
/** The link in the confirmation email. Confirming twice is harmless; an old link (7 days) asks to sign up again. */
export const confirmSubscription = async (token: unknown, origin: string): Promise<ConfirmResult> => {
  let out: ConfirmResult = { result: 'invalid' };
  const now = new Date().toISOString();
  await updateSubs(subs => {
    const s = byToken(subs, 'confirmToken', token);
    if (!s) { out = { result: 'invalid' }; return subs; }
    if (s.confirmSentAt && Date.now() - Date.parse(s.confirmSentAt) > CONFIRM_TTL_MS) { out = { result: 'expired', sub: s }; return subs; }
    const next: Subscriber = { ...s, status: 'confirmed', confirmToken: '', confirmedAt: now, consentAt: now, consentNote: 'Confirmed by email (double opt-in)', unsubscribedAt: '', updatedAt: now };
    out = { result: 'confirmed', sub: next };
    return subs.map(x => (x === s ? next : x));
  });
  if (out.result === 'invalid') {
    // Opened again after confirming: the token is gone, so look for nothing more (no detail is given away).
  }
  if (out.result === 'confirmed' && out.sub) void welcomeMail(out.sub, origin).catch(() => null);
  return out;
};

const welcomeMail = async (s: Subscriber, origin: string) => {
  const cfg = await mailConfig();
  const ns = await loadOutreachSettings();
  const text = inLang(ns.newsletter.welcome, s.lang);
  if (!cfg || !text) return;
  if (!(await reserveMail(1, ns.newsletter.dailyLimit))) return;
  const site = await loadSiteSettings();
  const unsub = unsubUrl(origin, s.token);
  const t = mailText(s.lang);
  const html = emailHtml({ l: s.lang, site: siteName(site), origin, title: t.welcome, inner: emailBody(text, origin), footer: ns.newsletter.footer, unsub });
  const r = await sendNewsletterMail(cfg, { to: s.email, subject: `${t.welcome} — ${siteName(site)}`, html, senderName: ns.newsletter.senderName, unsub, idempotencyKey: `nl-welcome-${s.id}-${s.confirmedAt}` });
  if (!r.ok) await releaseMail(1);
};

/** The unsubscribe link (and the one-click POST from mail apps). */
export const unsubscribe = async (token: unknown): Promise<Subscriber | null> => {
  let hit: Subscriber | null = null;
  const now = new Date().toISOString();
  await updateSubs(subs => {
    const s = byToken(subs, 'token', token);
    hit = s;
    if (!s || s.status === 'unsubscribed') return subs;
    hit = { ...s, status: 'unsubscribed', unsubscribedAt: now, confirmToken: '', updatedAt: now };
    return subs.map(x => (x === s ? hit! : x));
  });
  return hit;
};
/** "Subscribe again" on the unsubscribe page: the link in their own email proves the address, so no new confirmation. */
export const resubscribe = async (token: unknown): Promise<Subscriber | null> => {
  let hit: Subscriber | null = null;
  const now = new Date().toISOString();
  await updateSubs(subs => {
    const s = byToken(subs, 'token', token);
    hit = s;
    if (!s || s.status === 'confirmed') return subs;
    // A pending address never confirmed: the unsubscribe link alone is not proof of a new consent.
    if (!s.confirmedAt) return subs;
    hit = { ...s, status: 'confirmed', unsubscribedAt: '', consentAt: now, consentNote: 'Subscribed again from the unsubscribe page', updatedAt: now };
    return subs.map(x => (x === s ? hit! : x));
  });
  return hit;
};
export const subscriberByToken = async (token: unknown) => byToken(await listSubscribers(), 'token', token);

/** Added by the owner (a paper form, a class sign-up sheet): needs a note saying how the person agreed. */
export const addSubscriber = async (input: any): Promise<SubscriberRow> => {
  const email = cleanEmail(input?.email);
  if (!EMAIL_RE.test(email)) throw new HttpError(400, 'Please enter a valid email address.', 'bad_email');
  const note = line(input?.consentNote, 300);
  if (note.length < 3) throw new HttpError(400, 'Write how this person agreed to get the newsletter.', 'no_consent');
  const now = new Date().toISOString();
  let row: Subscriber | null = null;
  await updateSubs(subs => {
    if (subs.some(x => x.email === email)) throw new HttpError(409, 'This email is already on the list.', 'exists');
    if (subs.length >= MAX_SUBS) throw new HttpError(503, 'The subscriber list is full.', 'subs_full');
    row = {
      id: newId('s_'), email, name: line(input?.name, 80), lang: outLang(input?.lang), source: 'manual', status: 'confirmed', createdAt: now, updatedAt: now,
      consentAt: now, consentNote: `Added by the owner: ${note}`, ipHash: '', token: newToken(), confirmToken: '', confirmSentAt: '', confirmedAt: now, unsubscribedAt: '',
    };
    return [...subs, row];
  });
  return subRow(row!);
};
export const deleteSubscriber = async (id: unknown) => {
  if (!SUB_ID.test(String(id))) throw new HttpError(400, 'Unknown subscriber', 'bad_id');
  await updateSubs(subs => subs.filter(x => x.id !== id));
};
/** The owner marks someone unsubscribed (they asked by phone or email). */
export const setSubscriberStatus = async (id: unknown, status: unknown) => {
  if (!SUB_ID.test(String(id))) throw new HttpError(400, 'Unknown subscriber', 'bad_id');
  if (status !== 'unsubscribed') throw new HttpError(400, 'Only unsubscribing is possible here; a person subscribes again from their own email.', 'bad_status');
  const now = new Date().toISOString();
  await updateSubs(subs => subs.map(x => (x.id === id && x.status !== 'unsubscribed' ? { ...x, status: 'unsubscribed', unsubscribedAt: now, confirmToken: '', updatedAt: now } : x)));
};

/* ------------------------------------------------------------------ issues */

export const listIssues = async (): Promise<IssueSummary[]> => (await getDoc<IssuesDoc>(ISSUES))?.data.issues || [];
export const loadIssue = async (id: unknown): Promise<Issue> => {
  if (!ISSUE_ID.test(String(id))) throw new HttpError(400, 'Unknown issue', 'bad_id');
  const d = await getDoc<Issue>(issuePath(String(id)));
  if (!d) throw new HttpError(404, 'Issue not found', 'not_found');
  return d.data;
};
const indexPut = (i: Issue) => casUpdate<IssuesDoc>(ISSUES, { issues: [] }, d => ({ issues: [issueSummary(i), ...d.issues.filter(x => x.id !== i.id)].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 2000) }));

/** Change an issue with compare-and-set (and keep the list in step). */
const mutateIssue = async (id: string, fn: (i: Issue) => Issue): Promise<Issue> => {
  for (let attempt = 0; attempt < 10; attempt++) {
    const cur = await getDocForUpdate<Issue>(issuePath(id));
    if (!cur) throw new HttpError(404, 'Issue not found', 'not_found');
    const next = fn(structuredClone(cur.data));
    try { await putDoc(issuePath(id), next, { ifMatch: cur.etag }); await indexPut(next); return next; } catch (e) {
      if (e instanceof ConflictError) { await sleep(30 + Math.random() * 100); continue; }
      throw e;
    }
  }
  throw new HttpError(409, 'Busy, please try again.', 'busy');
};

const cleanIssueInput = (v: any) => ({ subject: tri(v?.subject, 200), body: tri(v?.body, 60_000) });
const hasContent = (i: { subject: Issue['subject']; body: Issue['body'] }) => OUT_LANGS.some(l => i.subject[l].trim() && i.body[l].trim());

/** New or edited draft. A sent (or sending) issue cannot change: what people got stays on record. */
export const saveIssue = async (input: any): Promise<Issue> => {
  const c = cleanIssueInput(input);
  if (!hasContent(c)) throw new HttpError(400, 'Write a subject and a message in at least one language.', 'empty');
  const now = new Date().toISOString();
  if (input?.id) {
    return mutateIssue(String((await loadIssue(input.id)).id), i => {
      if (i.status !== 'draft') throw new HttpError(409, 'This issue was already sent and cannot be changed.', 'not_draft');
      return { ...i, ...c, updatedAt: now };
    });
  }
  const issue: Issue = { id: newId('i_'), ...c, postId: line(input?.postId, 40), status: 'draft', createdAt: now, updatedAt: now };
  await createDoc(issuePath(issue.id), issue);
  await indexPut(issue);
  return issue;
};
export const deleteIssue = async (id: unknown) => {
  const i = await loadIssue(id);
  if (i.status === 'sending') throw new HttpError(409, 'This issue is being sent. Wait until it finishes.', 'sending');
  await deleteDoc(issuePath(i.id));
  await deleteDoc(sendPath(i.id)).catch(() => null);
  await casUpdate<IssuesDoc>(ISSUES, { issues: [] }, d => ({ issues: d.issues.filter(x => x.id !== i.id) }));
};

const POST_TEXT: Record<OutLang, { read: string }> = { en: { read: 'Read the full article' }, bn: { read: 'পুরো লেখাটি পড়ুন' }, ar: { read: 'اقرأ المقال كاملًا' } };
/** A blog post as an issue: title, cover, summary and a link to the article, in every language the post has. */
export const issueTextFromPost = (p: Pick<BlogPost, 'slug' | 'title' | 'excerpt' | 'cover'>, origin: string) => {
  const subject = { en: '', bn: '', ar: '' };
  const body = { en: '', bn: '', ar: '' };
  for (const l of OUT_LANGS) {
    const title = (p.title[l] || '').trim();
    if (!title) continue;
    const url = `${origin}/blog/${p.slug}${l === 'en' ? '' : `?lang=${l}`}`;
    const cover = p.cover ? `![${title.replace(/[\[\]]/g, '')}](${/^https?:/i.test(p.cover) ? p.cover : origin + (p.cover.startsWith('/') ? '' : '/') + p.cover})\n\n` : '';
    subject[l] = title;
    body[l] = `${cover}${pick(p.excerpt, l)}\n\n[${POST_TEXT[l].read} →](${url})`;
  }
  return { subject, body };
};
export const issueFromPost = async (postId: unknown, origin: string, auto = false): Promise<Issue> => {
  const p = /^p_[a-z0-9]{8,20}$/.test(String(postId)) ? await loadPost(String(postId)) : null;
  if (!p || !isLive(p)) throw new HttpError(404, 'Only a published article can be sent.', 'not_found');
  const now = new Date().toISOString();
  const issue: Issue = { id: newId('i_'), ...issueTextFromPost(p, origin), postId: p.id, status: 'draft', createdAt: now, updatedAt: now, ...(auto ? { auto: true } : {}) };
  await createDoc(issuePath(issue.id), issue);
  await indexPut(issue);
  return issue;
};

/* ------------------------------------------------------------------ one email of an issue */

const issueMail = (issue: Pick<Issue, 'subject' | 'body'>, l: OutLang, origin: string, site: string, footer: Issue['subject'], unsub?: string) => {
  // The subscriber's language, else English, else whichever language the issue has.
  const lang: OutLang = issue.subject[l].trim() && issue.body[l].trim() ? l : (OUT_LANGS.find(x => issue.subject[x].trim() && issue.body[x].trim()) || 'en');
  const subject = issue.subject[lang].trim();
  const md = issue.body[lang];
  const preheader = md.replace(/!\[[^\]]*\]\([^)]*\)/g, '').replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').replace(/[#*_>`~]/g, '').replace(/\s+/g, ' ').trim().slice(0, 140);
  return { subject, html: emailHtml({ l: lang, site, origin, title: subject, inner: emailBody(md, origin), footer, unsub, preheader }) };
};

/** A test email to the owner (the site's email in Settings → Profile, else the sending address). */
export const testSend = async (input: any, origin: string) => {
  const cfg = await mailConfig();
  if (!cfg) throw new HttpError(400, 'Set up email first (Settings → Integrations → Email).', 'mail_off');
  const issue = input?.id ? await loadIssue(input.id) : { ...cleanIssueInput(input) };
  if (!hasContent(issue)) throw new HttpError(400, 'Write a subject and a message in at least one language.', 'empty');
  const [ns, site] = await Promise.all([loadOutreachSettings(), loadSiteSettings()]);
  const to = cleanEmail(site.email) || cleanEmail(cfg.from.match(/<([^>]+)>/)?.[1] || cfg.from);
  if (!EMAIL_RE.test(to)) throw new HttpError(400, 'Add your email in Settings → Profile first.', 'no_owner_email');
  const l: OutLang = isOutLang(input?.lang) ? input.lang : 'en';
  const m = issueMail(issue, l, origin, siteName(site), ns.newsletter.footer, `${origin}/newsletter`);
  if (!(await reserveMail(1, ns.newsletter.dailyLimit))) throw new HttpError(429, "Today's email limit is reached. Try again tomorrow or raise the limit in Settings.", 'daily_limit');
  const r = await sendNewsletterMail(cfg, { to, subject: `[${mailText('en').test}] ${m.subject}`, html: m.html, senderName: ns.newsletter.senderName });
  if (!r.ok) { await releaseMail(1); throw new HttpError(502, `The email was not sent: ${r.error || 'unknown error'}`, 'mail_failed'); }
  return { to };
};

/* ------------------------------------------------------------------ sending */

export const loadSend = async (issueId: string) => (await getDoc<SendRecord>(sendPath(issueId)))?.data || null;

/**
 * Starts sending an issue to the confirmed subscribers of one language (or all). The send record is created once:
 * calling this again (a retry, a second tab, the cron) returns the existing one and never adds anyone twice.
 */
export const startSend = async (id: unknown, target: unknown): Promise<{ record: SendRecord; issue: Issue; resumed: boolean }> => {
  const issue = await loadIssue(id);
  const existing = await loadSend(issue.id);
  if (existing) return { record: existing, issue, resumed: true };
  if (issue.status !== 'draft') throw new HttpError(409, 'This issue was already sent.', 'not_draft');
  if (!(await mailConfig())) throw new HttpError(400, 'Set up email first (Settings → Integrations → Email).', 'mail_off');
  const t: SendTarget = target === 'all' || isOutLang(target) ? target : 'all';
  const subs = (await listSubscribers()).filter(s => s.status === 'confirmed' && (t === 'all' || s.lang === t));
  if (!subs.length) throw new HttpError(400, 'No confirmed subscribers to send to.', 'no_subscribers');
  const record: SendRecord = { issueId: issue.id, target: t, createdAt: new Date().toISOString(), finishedAt: '', recipients: subs.map(s => ({ id: s.id, email: s.email, lang: s.lang, st: 'p' })) };
  try { await createDoc(sendPath(issue.id), record); } catch (e) {
    if (e instanceof ConflictError) return { record: (await loadSend(issue.id))!, issue, resumed: true };
    throw e;
  }
  const c = sendCounts(record);
  const next = await mutateIssue(issue.id, i => ({ ...i, status: 'sending', target: t, counts: { total: c.total, sent: 0, failed: 0, skipped: 0 } }));
  return { record, issue: next, resumed: false };
};

/** Compare-and-set on the send record. */
const mutateSend = async (issueId: string, fn: (r: SendRecord) => SendRecord): Promise<SendRecord> => {
  for (let attempt = 0; attempt < 12; attempt++) {
    const cur = await getDocForUpdate<SendRecord>(sendPath(issueId));
    if (!cur) throw new HttpError(404, 'This issue has not started sending.', 'not_found');
    const next = fn(structuredClone(cur.data));
    try { await putDoc(sendPath(issueId), next, { ifMatch: cur.etag }); return next; } catch (e) {
      if (e instanceof ConflictError) { await sleep(20 + Math.random() * 80); continue; }
      throw e;
    }
  }
  throw new HttpError(409, 'Busy, please try again.', 'busy');
};

export type BatchResult = { counts: ReturnType<typeof sendCounts>; done: boolean; limited: boolean; error?: string };

/**
 * Sends one batch of an issue: claims the next recipients (so a second runner at the same time takes others),
 * sends each with an idempotency key made of the issue and the subscriber, then records the result. A runner that
 * dies mid-batch leaves claims that are taken again after STALE_CLAIM_MS; the provider drops the repeat.
 */
export const runBatch = async (id: unknown, origin: string, now = Date.now()): Promise<BatchResult> => {
  const issue = await loadIssue(id);
  const [ns, cfg, site, subs] = await Promise.all([loadOutreachSettings(true), mailConfig(), loadSiteSettings(), listSubscribers()]);
  if (!cfg) throw new HttpError(400, 'Set up email first (Settings → Integrations → Email).', 'mail_off');
  const live = new Map(subs.map(s => [s.id, s]));
  const stamp = new Date(now).toISOString();
  let claimed: Recipient[] = [];
  let record = await mutateSend(issue.id, r => {
    claimed = [];
    for (const x of nextBatch(r, ns.newsletter.batchSize, now)) {
      const s = live.get(x.id);
      // Unsubscribed (or deleted) after the send began: skipped, never emailed.
      if (!s || s.status !== 'confirmed') { x.st = 'x'; x.at = stamp; continue; }
      x.st = 'c'; x.at = stamp; claimed.push({ ...x });
    }
    return r;
  });
  const allowed = await reserveMail(claimed.length, ns.newsletter.dailyLimit, now);
  const results = new Map<string, { st: 's' | 'f' | 'p'; err?: string }>();
  let stopped = false;
  let error = '';
  let used = 0;
  for (let k = 0; k < claimed.length; k++) {
    const x = claimed[k];
    if (k >= allowed || stopped) { results.set(x.id, { st: 'p' }); continue; }
    if (used > 0) await sleep(SEND_GAP_MS);
    const s = live.get(x.id)!;
    const m = issueMail(issue, s.lang, origin, siteName(site), ns.newsletter.footer, unsubUrl(origin, s.token));
    const r = await sendNewsletterMail(cfg, { to: s.email, subject: m.subject, html: m.html, senderName: ns.newsletter.senderName, unsub: unsubUrl(origin, s.token), idempotencyKey: `nl-${issue.id}-${s.id}` });
    used++;
    if (r.ok) results.set(x.id, { st: 's' });
    else if (r.retry) { results.set(x.id, { st: 'p' }); stopped = true; error = r.error || ''; }
    else results.set(x.id, { st: 'f', err: r.error });
  }
  await releaseMail(Math.max(0, allowed - used), now);
  record = await mutateSend(issue.id, r => {
    for (const x of r.recipients) {
      const v = results.get(x.id);
      if (!v || x.st !== 'c') continue;
      x.st = v.st; x.at = new Date().toISOString();
      if (v.err) x.err = v.err.slice(0, 160); else delete x.err;
    }
    if (sendDone(r) && !r.finishedAt) r.finishedAt = new Date().toISOString();
    return r;
  });
  const counts = sendCounts(record);
  const done = sendDone(record);
  await mutateIssue(issue.id, i => ({ ...i, status: done ? 'sent' : 'sending', ...(done && !i.sentAt ? { sentAt: new Date().toISOString() } : {}), counts: { total: counts.total, sent: counts.sent, failed: counts.failed, skipped: counts.skipped } }));
  return { counts, done, limited: claimed.length > 0 && allowed < claimed.length, ...(error ? { error } : {}) };
};

/** Failed addresses back in the queue (after fixing the cause, e.g. a provider outage). */
export const retryFailed = async (id: unknown) => {
  const issue = await loadIssue(id);
  const record = await mutateSend(issue.id, r => {
    for (const x of r.recipients) if (x.st === 'f') { x.st = 'p'; delete x.err; }
    if (!sendDone(r)) r.finishedAt = '';
    return r;
  });
  const c = sendCounts(record);
  await mutateIssue(issue.id, i => ({ ...i, status: sendDone(record) ? 'sent' : 'sending', counts: { total: c.total, sent: c.sent, failed: c.failed, skipped: c.skipped } }));
  return c;
};

/** Every issue still sending gets batches until `budgetMs` is used (the cron, or opening the dashboard page). */
export const runPending = async (origin: string, budgetMs = 8000) => {
  const start = Date.now();
  const out: { id: string; sent: number; done: boolean }[] = [];
  for (const i of (await listIssues()).filter(x => x.status === 'sending')) {
    while (Date.now() - start < budgetMs) {
      const r = await runBatch(i.id, origin);
      out.push({ id: i.id, sent: r.counts.sent, done: r.done });
      if (r.done || r.limited || r.error) break;
    }
  }
  return out;
};

/**
 * "Send new blog posts automatically": every post published after the switch went on becomes an issue and starts
 * sending to all confirmed subscribers. A marker per post (created once) makes sure a post is never sent twice.
 */
export const autoSendPosts = async (origin: string) => {
  const ns = (await loadOutreachSettings(true)).newsletter;
  if (!ns.autoSend || !ns.autoSince || !(await mailConfig())) return [];
  const since = Date.parse(ns.autoSince);
  const posts = (await loadIndex()).filter(p => isLive(p) && Date.parse(p.publishAt) > since).sort((a, b) => a.publishAt.localeCompare(b.publishAt));
  const made: string[] = [];
  // At most three new issues per run, counted after posts already sent are skipped (their marker exists), so the
  // fourth and later posts are reached too.
  let taken = 0;
  for (const p of posts) {
    if (taken >= 3) break;
    try { await createDoc(autoPath(p.id), { postId: p.id, at: new Date().toISOString() }); } catch (e) {
      if (e instanceof ConflictError) continue;
      throw e;
    }
    taken++;
    const issue = await issueFromPost(p.id, origin, true);
    try { await startSend(issue.id, 'all'); } catch (e) {
      if (e instanceof HttpError && e.code === 'no_subscribers') continue; // stays a draft
      throw e;
    }
    made.push(issue.id);
  }
  return made;
};
