/**
 * Newsletter and website assistant: types and pure logic shared by the dashboard (src/admin/outreach) and the server
 * (api/_lib/outreach). Nothing here touches storage or the network.
 */
export type OutLang = 'en' | 'bn' | 'ar';
export const OUT_LANGS: OutLang[] = ['en', 'bn', 'ar'];
export type Tri3 = { en: string; bn: string; ar: string };
export const isOutLang = (v: unknown): v is OutLang => v === 'en' || v === 'bn' || v === 'ar';
export const outLang = (v: unknown): OutLang => (isOutLang(v) ? v : 'en');

const str = (v: unknown, max: number) => String(v ?? '').replace(/\r\n?/g, '\n').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim().slice(0, max);
/** One line: control characters and runs of spaces collapsed. */
export const line = (v: unknown, max: number) => String(v ?? '').replace(/[\u0000-\u001F\u007F]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
export const tri = (v: unknown, max: number): Tri3 => {
  const o = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>;
  return { en: str(o.en, max), bn: str(o.bn, max), ar: str(o.ar, max) };
};
/** Text in a language, else English, else whichever is filled. */
export const inLang = (t: Partial<Tri3> | undefined, l: OutLang): string => (t ? (t[l] || '').trim() || (t.en || '').trim() || (t.bn || '').trim() || (t.ar || '').trim() : '');
const int = (v: unknown, min: number, max: number, dflt: number) => { const n = Math.round(Number(v)); return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : dflt; };

export const EMAIL_RE = /^[^\s@<>()",;:]{1,64}@[^\s@<>()",;:]+\.[^\s@<>()",;:]{2,}$/;
export const cleanEmail = (v: unknown) => line(v, 160).toLowerCase();

/* ------------------------------------------------------------------ settings */

export const DEFAULT_MODEL = 'claude-haiku-5-5';
export const DEFAULT_GEMINI_MODEL = 'gemini-4-hydrogen';
export const MODEL_RE = /^(claude|gemini)-[a-z0-9][a-z0-9.-]{2,60}$/;

export type NewsletterSettings = {
  /** Name shown as the sender ("Al Amin"); the address is the one set in Settings → Integrations → Email. */
  senderName: string;
  /** Footer under every email: who sends it and the postal address (anti-spam laws ask for one). */
  footer: Tri3;
  /** Shown on the confirmation page and sent as a short welcome email after the subscriber confirms. */
  welcome: Tri3;
  /** New blog posts are sent to confirmed subscribers by themselves. */
  autoSend: boolean;
  /** When the switch was turned on: only posts published after it are sent (never the whole archive). */
  autoSince: string;
  /** Emails a day at most (the provider's plan; Resend free: 100). 0 = no cap. */
  dailyLimit: number;
  /** Emails per batch (one dashboard step or one cron run). */
  batchSize: number;
};
export type AssistantSettings = {
  on: boolean;
  greeting: Tri3;
  /** Extra facts and instructions from the owner (opening hours, policies, what to recommend…). */
  facts: Tri3;
  /** Visitor messages a day for the whole site (cost cap). */
  dailyLimit: number;
  /** Visitor messages a day from one address. */
  perVisitor: number;
  model: string;
};
export type OutreachSettings = { newsletter: NewsletterSettings; assistant: AssistantSettings };

export const DEFAULT_OUTREACH: OutreachSettings = {
  newsletter: {
    senderName: '', footer: { en: '', bn: '', ar: '' },
    welcome: {
      en: 'Thank you for subscribing! You will get new articles and updates by email. You can unsubscribe at any time with the link at the bottom of every email.',
      bn: 'সাবস্ক্রাইব করার জন্য ধন্যবাদ! নতুন লেখা ও আপডেট ইমেইলে পাবেন। প্রতিটি ইমেইলের নিচের লিংক দিয়ে যেকোনো সময় আনসাবস্ক্রাইব করতে পারবেন।',
      ar: 'شكرًا لاشتراكك! ستصلك المقالات والتحديثات الجديدة بالبريد. يمكنك إلغاء الاشتراك في أي وقت من الرابط أسفل كل رسالة.',
    },
    autoSend: false, autoSince: '', dailyLimit: 100, batchSize: 10,
  },
  assistant: {
    on: true,
    greeting: {
      en: 'Assalamu alaikum! I can answer questions about the classes, services and how to get in touch. How can I help?',
      bn: 'আসসালামু আলাইকুম! ক্লাস, সেবা ও যোগাযোগ নিয়ে প্রশ্নের উত্তর দিতে পারি। কীভাবে সাহায্য করতে পারি?',
      ar: 'السلام عليكم! يمكنني الإجابة عن أسئلتك حول الدروس والخدمات وطرق التواصل. كيف أساعدك؟',
    },
    facts: { en: '', bn: '', ar: '' },
    dailyLimit: 300, perVisitor: 30, model: DEFAULT_MODEL,
  },
};

export const cleanNewsletterSettings = (v: unknown, prev?: NewsletterSettings): NewsletterSettings => {
  const o = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>;
  const d = DEFAULT_OUTREACH.newsletter;
  const autoSend = o.autoSend === undefined ? d.autoSend : o.autoSend === true;
  // The start time is set by the server when the switch goes on, and kept while it stays on.
  const since = typeof o.autoSince === 'string' && !Number.isNaN(Date.parse(o.autoSince)) ? new Date(o.autoSince).toISOString() : '';
  return {
    senderName: line(o.senderName, 60).replace(/[<>"]/g, ''),
    footer: o.footer === undefined ? d.footer : tri(o.footer, 600),
    welcome: o.welcome === undefined ? d.welcome : tri(o.welcome, 1500),
    autoSend,
    autoSince: autoSend ? (prev?.autoSend && prev.autoSince ? prev.autoSince : since || new Date().toISOString()) : '',
    dailyLimit: int(o.dailyLimit, 0, 100_000, d.dailyLimit),
    batchSize: int(o.batchSize, 1, 50, d.batchSize),
  };
};
export const cleanAssistantSettings = (v: unknown): AssistantSettings => {
  const o = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>;
  const d = DEFAULT_OUTREACH.assistant;
  const model = line(o.model, 64).toLowerCase();
  return {
    on: o.on === undefined ? d.on : o.on === true,
    greeting: o.greeting === undefined ? d.greeting : tri(o.greeting, 400),
    facts: o.facts === undefined ? d.facts : tri(o.facts, 6000),
    dailyLimit: int(o.dailyLimit, 1, 100_000, d.dailyLimit),
    perVisitor: int(o.perVisitor, 1, 1000, d.perVisitor),
    model: MODEL_RE.test(model) ? model : d.model,
  };
};
export const cleanOutreachSettings = (v: unknown): OutreachSettings => {
  const o = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>;
  const nl = (o.newsletter && typeof o.newsletter === 'object' ? o.newsletter : {}) as NewsletterSettings;
  return { newsletter: cleanNewsletterSettings(nl, nl), assistant: cleanAssistantSettings(o.assistant) };
};

/* ------------------------------------------------------------------ subscribers */

export type SubStatus = 'pending' | 'confirmed' | 'unsubscribed';
export const SUB_STATUSES: SubStatus[] = ['pending', 'confirmed', 'unsubscribed'];
export type SubSource = 'footer' | 'page' | 'manual' | 'chat';
export type Subscriber = {
  id: string;
  email: string;
  name: string;
  lang: OutLang;
  source: SubSource;
  status: SubStatus;
  createdAt: string;
  updatedAt: string;
  /** When the person agreed (confirmed the email, or the owner's note for a manual add). */
  consentAt: string;
  /** How consent was given ("Confirmed by email", or the owner's note). */
  consentNote: string;
  /** A one-way hash of the address the signup came from (never the address itself). */
  ipHash: string;
  /** Secret in the unsubscribe link of every email. */
  token: string;
  /** Secret in the confirmation link (cleared once confirmed). */
  confirmToken: string;
  confirmSentAt: string;
  confirmedAt: string;
  unsubscribedAt: string;
};
/** What the dashboard sees (no secrets). */
export type SubscriberRow = Omit<Subscriber, 'token' | 'confirmToken'>;
export const subRow = (s: Subscriber): SubscriberRow => { const { token: _t, confirmToken: _c, ...rest } = s; return rest; };

/** How long a confirmation link works. */
export const CONFIRM_TTL_MS = 7 * 86_400_000;
/** A new confirmation email for the same address is sent at most this often. */
export const CONFIRM_RESEND_MS = 10 * 60_000;

const csvCell = (v: unknown) => {
  let s = String(v ?? '');
  // Spreadsheet formula injection: a cell that starts with = + - @ is read as text.
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
export const subscribersCsv = (rows: SubscriberRow[]) =>
  [['email', 'name', 'language', 'status', 'source', 'subscribed', 'consent', 'consent_note', 'confirmed', 'unsubscribed'].join(','),
    ...rows.map(r => [r.email, r.name, r.lang, r.status, r.source, r.createdAt, r.consentAt, r.consentNote, r.confirmedAt, r.unsubscribedAt].map(csvCell).join(','))].join('\r\n') + '\r\n';

/* ------------------------------------------------------------------ issues and sending */

export type IssueStatus = 'draft' | 'sending' | 'sent';
export type SendTarget = 'all' | OutLang;
export type Issue = {
  id: string;
  subject: Tri3;
  /** Markdown per language. */
  body: Tri3;
  /** The blog post it was made from (one issue per post: auto-send never sends a post twice). */
  postId: string;
  status: IssueStatus;
  createdAt: string;
  updatedAt: string;
  /** Filled once sending starts. */
  target?: SendTarget;
  sentAt?: string;
  counts?: { total: number; sent: number; failed: number; skipped: number };
  auto?: boolean;
};
export type IssueSummary = Omit<Issue, 'body'>;
export const issueSummary = (i: Issue): IssueSummary => { const { body: _b, ...rest } = i; return rest; };

/** p: waiting, c: claimed by a runner (being sent), s: sent, f: failed, x: skipped (unsubscribed since). */
export type RecipientState = 'p' | 'c' | 's' | 'f' | 'x';
export type Recipient = { id: string; email: string; lang: OutLang; st: RecipientState; at?: string; err?: string };
/** One per issue, created once: starting again (a retry, a second tab, the cron) resumes it and never sends twice. */
export type SendRecord = { issueId: string; target: SendTarget; createdAt: string; finishedAt: string; recipients: Recipient[] };

/** A claim older than this is taken again (the runner that held it died); the provider's idempotency key stops a double send. */
export const STALE_CLAIM_MS = 15 * 60_000;

/** Recipients the next batch may take: waiting ones, then stale claims, at most `n`. */
export const nextBatch = (r: SendRecord, n: number, now = Date.now()): Recipient[] => {
  if (n <= 0) return [];
  return r.recipients.filter(x => x.st === 'p' || (x.st === 'c' && (!x.at || now - Date.parse(x.at) > STALE_CLAIM_MS))).slice(0, n);
};
export const sendCounts = (r: SendRecord) => {
  const c = { total: r.recipients.length, sent: 0, failed: 0, skipped: 0, waiting: 0 };
  for (const x of r.recipients) {
    if (x.st === 's') c.sent++; else if (x.st === 'f') c.failed++; else if (x.st === 'x') c.skipped++; else c.waiting++;
  }
  return c;
};
export const sendDone = (r: SendRecord) => r.recipients.every(x => x.st === 's' || x.st === 'f' || x.st === 'x');

/* ------------------------------------------------------------------ assistant */

export type ChatMsg = { role: 'user' | 'assistant'; text: string; at: string };
export type Chat = {
  id: string;
  lang: OutLang;
  startedAt: string;
  updatedAt: string;
  /** The page the visitor was on when they started. */
  page: string;
  ipHash: string;
  messages: ChatMsg[];
  leadId?: string;
};
export type ChatSummary = { id: string; lang: OutLang; startedAt: string; updatedAt: string; page: string; count: number; first: string; leadId?: string };
export const chatSummary = (c: Chat): ChatSummary => ({
  id: c.id, lang: c.lang, startedAt: c.startedAt, updatedAt: c.updatedAt, page: c.page, count: c.messages.length,
  first: (c.messages.find(m => m.role === 'user')?.text || '').slice(0, 140), ...(c.leadId ? { leadId: c.leadId } : {}),
});

/** Longest visitor message, and visitor messages in one conversation. */
export const MAX_CHAT_MESSAGE = 600;
export const MAX_CHAT_TURNS = 20;
export const CHAT_ID_RE = /^c_[a-f0-9]{24}$/;

/** What the website asks before it shows the signup form and the chat widget. */
export type OutreachPublicConfig = { newsletter: boolean; assistant: { on: boolean; greeting: Tri3 } };
