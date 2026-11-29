import { randomBytes } from 'node:crypto';
import { waitUntil } from '@vercel/functions';
import { ConflictError, createDoc, deleteDoc, getDoc, getDocForUpdate, listDocs, putDoc } from './store.js';
import { clientIp, type Req, type Res } from './http.js';

/**
 * Audit log: who did what and when (billing writes, settings saves, deletes, sign-ins).
 *
 * Append-only: one document per month (audit/2026-11.json), entries added with compare-and-set so two requests
 * never overwrite each other. Each month keeps its newest 4,000 entries and only the last 12 months
 * are kept, so the log can never grow without limit. Nothing here can break the action it records: a failed
 * write is logged to the console and dropped. Passwords, keys and tokens are never stored.
 */
export type AuditEntry = {
  id: string;
  at: string;
  /** 'owner' (signed in), 'system' (cron, automatic runs), 'visitor' (public actions) or 'unknown' (failed sign-in). */
  who: string;
  /** Dotted name: invoice.issue, payment.add, settings.site_save, auth.login … */
  action: string;
  entity?: string;
  entityId?: string;
  /** One line a person can read: "INV-2026-0004 · Test Client · BDT 1,000.00". */
  summary?: string;
  ip?: string;
  ua?: string;
  before?: unknown;
  after?: unknown;
  /** Anything else worth keeping (sizes are capped). */
  detail?: Record<string, unknown>;
};

export type AuditDetail = {
  entity?: string; id?: string; summary?: string; before?: unknown; after?: unknown; who?: string;
  [k: string]: unknown;
};

const PREFIX = 'audit/';
/** Newest entries kept per month, and months kept (changeable only by tests). */
export const AUDIT_LIMITS = { monthCap: 4000, keepMonths: 12 };
const monthPath = (ym: string) => `${PREFIX}${ym}.json`;
type MonthDoc = { entries: AuditEntry[]; dropped?: number };

/** Keys never stored, at any depth. */
const SECRET = /pass|secret|token|apikey|api_key|key$|^key|authorization|cookie|salt|hash|refresh/i;

/** A copy that is safe and small: no secrets, short strings, short lists, limited depth. */
export const scrub = (v: unknown, depth = 0): unknown => {
  if (v === null || v === undefined) return v ?? null;
  if (typeof v === 'string') return v.length > 300 ? `${v.slice(0, 300)}…` : v;
  if (typeof v === 'number' || typeof v === 'boolean') return v;
  if (depth > 3) return '…';
  if (Array.isArray(v)) return v.slice(0, 20).map(x => scrub(x, depth + 1)).concat(v.length > 20 ? [`… +${v.length - 20}`] : []);
  if (typeof v === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, x] of Object.entries(v as Record<string, unknown>).slice(0, 40)) {
      if (SECRET.test(k)) continue;
      if (/^data:/.test(String(x))) { out[k] = '[file]'; continue; }
      out[k] = scrub(x, depth + 1);
    }
    return out;
  }
  return String(v).slice(0, 100);
};

const shortUa = (ua: string) => {
  const os = /Android/.test(ua) ? 'Android' : /iPhone|iPad/.test(ua) ? 'iOS' : /Windows/.test(ua) ? 'Windows' : /Mac OS/.test(ua) ? 'macOS' : /Linux/.test(ua) ? 'Linux' : '';
  const br = /Edg\//.test(ua) ? 'Edge' : /OPR\//.test(ua) ? 'Opera' : /Chrome\//.test(ua) ? 'Chrome' : /Firefox\//.test(ua) ? 'Firefox' : /Safari\//.test(ua) ? 'Safari' : /curl|node|undici|playwright/i.test(ua) ? 'Script' : '';
  return [br, os].filter(Boolean).join(' · ') || ua.slice(0, 40);
};

/** Drops months older than the last `keepMonths` (runs when a new month starts). */
export const rotateAudit = async (ym: string) => {
  const [y, m] = ym.split('-').map(Number);
  const oldest = new Date(Date.UTC(y, m - AUDIT_LIMITS.keepMonths, 1)).toISOString().slice(0, 7);
  const paths = await listDocs(PREFIX).catch(() => [] as string[]);
  for (const p of paths) {
    const k = /audit\/(\d{4}-\d{2})\.json$/.exec(p)?.[1];
    if (k && k < oldest) await deleteDoc(p).catch(() => {});
  }
};

/** Adds one entry (compare-and-set with retries). */
export const appendAudit = async (e: AuditEntry) => {
  const ym = e.at.slice(0, 7);
  const path = monthPath(ym);
  for (let attempt = 0; attempt < 8; attempt++) {
    const cur = await getDocForUpdate<MonthDoc>(path);
    const list = [...(cur?.data.entries || []), e];
    const over = Math.max(0, list.length - AUDIT_LIMITS.monthCap);
    const next: MonthDoc = { entries: over ? list.slice(over) : list, dropped: (cur?.data.dropped || 0) + over || undefined };
    try {
      if (cur) await putDoc(path, next, { ifMatch: cur.etag });
      else { await createDoc(path, next); await rotateAudit(ym); }
      return;
    } catch (err) {
      if (err instanceof ConflictError) { await new Promise(r => setTimeout(r, 20 + Math.random() * 80)); continue; }
      throw err;
    }
  }
};

/** Builds an entry from the request (who, address, browser) and the detail. */
export const auditEntry = (req: Req | null, action: string, detail: AuditDetail = {}): AuditEntry => {
  const { entity, id, summary, before, after, who, ...rest } = detail;
  const ua = String(req?.headers?.['user-agent'] || '');
  const extra = scrub(rest) as Record<string, unknown>;
  return {
    id: randomBytes(8).toString('hex'),
    at: new Date().toISOString(),
    // A staff login (Users & roles) is named on its requests (api/_lib/users/access.ts); otherwise the owner
    who: String(who || (req ? (req as Req & { auditWho?: string }).auditWho || 'owner' : 'system')).slice(0, 40),
    action: String(action).slice(0, 60),
    entity: entity ? String(entity).slice(0, 40) : undefined,
    entityId: id ? String(id).slice(0, 80) : undefined,
    summary: summary ? String(summary).slice(0, 300) : undefined,
    ip: req ? clientIp(req).slice(0, 64) : undefined,
    ua: ua ? shortUa(ua) : undefined,
    before: before === undefined ? undefined : scrub(before),
    after: after === undefined ? undefined : scrub(after),
    detail: Object.keys(extra).length ? extra : undefined,
  };
};

/**
 * Record one action. Never throws: the action it describes has already happened (or failed on its own).
 * `audit(req, 'invoice.issue', { entity: 'invoice', id: doc.id, summary: 'INV-2026-0004 · Client' })`
 */
export const audit = async (req: Req | null, action: string, detail: AuditDetail = {}): Promise<void> => {
  try { await appendAudit(auditEntry(req, action, detail)); }
  catch (e: any) { console.error('audit log write failed:', action, e?.message || e); }
};

/**
 * Record an action once its response has gone out, with its outcome (status < 400 = done). For handlers that are
 * not changed themselves: one call before the handler runs. `detail` may read the request body (readBody keeps it).
 * On Vercel the write is registered with waitUntil, so the function stays alive for it.
 */
export const auditOnFinish = (req: Req, res: Res, action: string, detail: (ok: boolean) => AuditDetail | null) => {
  const done = new Promise<boolean>(resolve => { res.once('finish', () => resolve(res.statusCode < 400)); res.once('close', () => resolve(res.statusCode < 400)); })
    .then(ok => { const d = detail(ok); return d ? audit(req, action + (ok ? '' : '_failed'), d) : undefined; });
  try { waitUntil(done); } catch { /* outside Vercel the process keeps running */ }
};

/* ------------------------------------------------------------------ api/admin.ts actions */

/** Dashboard actions in api/admin.ts that are recorded, and their names in the log. */
const ADMIN_ACTIONS: Record<string, string> = {
  setup: 'auth.setup', login: 'auth.login', logout: 'auth.logout', password_change: 'auth.password_change', sessions_revoke: 'auth.sessions_revoke',
  site_save: 'settings.site_save', integrations_save: 'settings.integrations_save', google_disconnect: 'settings.google_disconnect', blog_key: 'settings.blog_api_key',
  lead_delete: 'lead.delete', student_delete: 'student.delete', blog_delete: 'blog.delete', review_reject: 'review.reject', review_approve: 'review.approve',
  backup_write: 'backup.restore', booking_update: 'booking.update',
  account_save: 'auth.account_save', student_save: 'student.save', blog_save: 'blog.save', photo_upload: 'media.photo_upload',
  landing_save: 'landing.save', landing_delete: 'landing.delete', landing_duplicate: 'landing.duplicate',
  hub_wa_save: 'settings.whatsapp_save', hub_wa_test: 'settings.whatsapp_test', hub_social_save: 'settings.social_save',
};
export const adminAuditAction = (action: string, method?: string) => ((method === 'POST' || action === 'logout') && ADMIN_ACTIONS[action]) || null;

/** What to keep about an api/admin.ts action (null = nothing: failed changes other than sign-ins are not kept). */
export const adminAuditDetail = (action: string, body: any, ok: boolean): AuditDetail | null => {
  const b = body && typeof body === 'object' ? body : {};
  if (action === 'login' || action === 'setup') return ok ? { entity: 'session', summary: action === 'setup' ? 'Admin password created' : 'Signed in' } : { who: 'unknown', entity: 'session', summary: 'Wrong password or locked out' };
  if (!ok) return null;
  switch (action) {
    case 'logout': return { entity: 'session', summary: 'Signed out' };
    case 'password_change': return { entity: 'session', summary: 'Password changed; other devices signed out' };
    case 'sessions_revoke': return { entity: 'session', summary: 'All other sessions ended' };
    case 'site_save': return { entity: 'site', summary: `Website content and settings saved${Number.isInteger(b.baseRev) ? ` (version ${b.baseRev + 1})` : ''}`, sections: Object.keys(b.site || {}).filter(k => !['version', 'rev', 'savedAt', 'seeds'].includes(k)) };
    case 'integrations_save': return { entity: 'integrations', summary: `Integrations saved: ${['google', 'zoom', 'resend'].filter(k => b[k]).join(', ') || '—'}` };
    case 'google_disconnect': return { entity: 'integrations', summary: 'Google disconnected' };
    case 'blog_key': return { entity: 'integrations', summary: b.revoke ? 'Blog API key revoked' : 'New blog API key made' };
    case 'backup_write': return { entity: 'backup', summary: `Restored ${Object.keys(b.docs || {}).length} documents`, paths: Object.keys(b.docs || {}).slice(0, 25) };
    case 'account_save': return { entity: 'session', summary: 'Display name changed' };
    case 'hub_wa_save': return { entity: 'integrations', summary: 'WhatsApp settings saved' };
    case 'hub_wa_test': return { entity: 'integrations', summary: 'WhatsApp test message sent' };
    case 'hub_social_save': return { entity: 'integrations', summary: 'Social posting settings saved' };
    case 'blog_save': return { entity: 'blog', id: b.post?.id || b.id, summary: 'Article saved' };
    case 'landing_save': return { entity: 'landing', id: b.page?.id || b.id, summary: 'Landing page saved' };
    case 'booking_update': return { entity: 'booking', id: b.id, summary: b.action === 'verify_payment' ? 'Payment verified' : b.action === 'cancel' ? 'Cancelled by you' : b.action === 'notes' ? 'Notes changed' : String(b.action || ''), step: b.action };
    default: return { entity: action.split('_')[0], id: b.id, summary: action.replace('_', ' ') };
  }
};

/* ------------------------------------------------------------------ reading */

export type AuditQuery = { from?: string; to?: string; action?: string; entity?: string; who?: string; q?: string; page?: number | string };
const ymd = (v: unknown) => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : '');

/** Newest first, 50 a page, filtered by date range (UTC days), action prefix, entity, who and free text. */
export const listAudit = async (query: AuditQuery) => {
  const from = ymd(query.from), to = ymd(query.to);
  const paths = (await listDocs(PREFIX)).filter(p => /audit\/\d{4}-\d{2}\.json$/.test(p)).sort().reverse()
    .filter(p => { const ym = p.slice(PREFIX.length, PREFIX.length + 7); return (!from || ym >= from.slice(0, 7)) && (!to || ym <= to.slice(0, 7)); });
  const all: AuditEntry[] = [];
  for (const p of paths) all.push(...((await getDoc<MonthDoc>(p))?.data.entries || []));
  const action = String(query.action || '').trim().toLowerCase().slice(0, 60);
  const entity = String(query.entity || '').trim().slice(0, 40);
  const who = String(query.who || '').trim().slice(0, 40);
  const q = String(query.q || '').trim().toLowerCase().slice(0, 80);
  const rows = all
    .filter(e => (!from || e.at.slice(0, 10) >= from) && (!to || e.at.slice(0, 10) <= to))
    .filter(e => !action || e.action.toLowerCase().startsWith(action))
    .filter(e => !entity || e.entity === entity)
    .filter(e => !who || e.who === who)
    .filter(e => !q || `${e.action} ${e.entity || ''} ${e.entityId || ''} ${e.summary || ''} ${e.ip || ''}`.toLowerCase().includes(q))
    .sort((a, b) => b.at.localeCompare(a.at));
  const size = 50;
  const pages = Math.max(1, Math.ceil(rows.length / size));
  const page = Math.min(pages, Math.max(1, Math.round(Number(query.page) || 1)));
  return {
    rows: rows.slice((page - 1) * size, page * size), total: rows.length, page, pages,
    // For the filter menus: every action group, entity and actor in the months read
    actions: [...new Set(all.map(e => e.action.split('.')[0]))].sort(),
    entities: [...new Set(all.map(e => e.entity).filter(Boolean) as string[])].sort(),
    whos: [...new Set(all.map(e => e.who))].sort(),
  };
};

/** Field-level differences between two snapshots (keys whose value changed). */
export const auditDiff = (before: unknown, after: unknown) => {
  const b = (before && typeof before === 'object' ? before : {}) as Record<string, unknown>;
  const a = (after && typeof after === 'object' ? after : {}) as Record<string, unknown>;
  const show = (v: unknown) => (v === undefined ? '' : typeof v === 'string' ? v : JSON.stringify(v));
  return [...new Set([...Object.keys(b), ...Object.keys(a)])]
    .map(key => ({ key, before: show(b[key]), after: show(a[key]) }))
    .filter(r => r.before !== r.after && !['updatedAt', 'createdAt'].includes(r.key));
};
