import React, { useCallback, useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, History, Loader2, RefreshCw, Search, X } from 'lucide-react';
import { adminApi } from '../api';
import { useT } from '../i18n';
import { Card, Empty, Pill, btnGhost, input } from '../ui';
import type { Flash } from '../billing/shared';
import { CsvButton, downloadCsv, fmtDateTime } from './shared';

type Entry = { id: string; at: string; who: string; action: string; entity?: string; entityId?: string; summary?: string; ip?: string; ua?: string; before?: unknown; after?: unknown; detail?: Record<string, unknown> };
type Page = { rows: Entry[]; total: number; page: number; pages: number; actions: string[]; entities: string[]; whos: string[] };

/** What each recorded action means, in words (English keys; Bangla and Arabic in the dictionaries). */
const ACTION_LABEL: Record<string, string> = {
  'auth.login': 'Signed in', 'auth.login_failed': 'Sign-in failed', 'auth.setup': 'Admin password created', 'auth.setup_failed': 'Setup failed', 'auth.logout': 'Signed out',
  'auth.password_change': 'Password changed', 'auth.sessions_revoke': 'Other devices signed out',
  'settings.site_save': 'Website content and settings saved', 'settings.integrations_save': 'Integrations saved', 'settings.google_disconnect': 'Google disconnected', 'settings.blog_api_key': 'Blog API key changed',
  'billing.settings_save': 'Billing settings saved', 'catalog.save': 'Catalog saved',
  'client.create': 'Client added', 'client.update': 'Client changed', 'client.delete': 'Client deleted',
  'invoice.create': 'Invoice draft created', 'invoice.update': 'Invoice changed', 'invoice.issue': 'Invoice issued', 'invoice.void': 'Invoice voided', 'invoice.delete': 'Draft invoice deleted',
  'invoice.duplicate': 'Invoice duplicated', 'invoice.email': 'Invoice emailed', 'invoice.reminders_off': 'Reminders paused', 'invoice.reminders_on': 'Reminders resumed',
  'quotation.create': 'Quotation draft created', 'quotation.update': 'Quotation changed', 'quotation.send': 'Quotation sent', 'quotation.delete': 'Draft quotation deleted', 'quotation.duplicate': 'Quotation duplicated',
  'quotation.email': 'Quotation emailed', 'quotation.accept': 'Quotation accepted by the client', 'quotation.convert': 'Quotation turned into an invoice',
  'quotation.status_accepted': 'Quotation marked accepted', 'quotation.status_rejected': 'Quotation marked declined', 'quotation.status_sent': 'Quotation reopened',
  'payment.add': 'Payment recorded', 'payment.refund': 'Refund recorded', 'payment.remove': 'Payment removed', 'payment.email': 'Receipt emailed',
  'reminders.run': 'Reminders sent', 'promo.create': 'Promo code created', 'promo.update': 'Promo code changed', 'promo.delete': 'Promo code deleted',
  'lead.delete': 'Lead deleted', 'student.delete': 'Student deleted', 'blog.delete': 'Blog post deleted', 'review.reject': 'Review rejected', 'review.approve': 'Review approved',
  'backup.restore': 'Backup restored', 'booking.update': 'Booking changed',
};
const WHO: Record<string, string> = { owner: 'You', system: 'Automatic', client: 'Client', unknown: 'Unknown' };
const tone = (a: string): 'red' | 'green' | 'amber' | 'fuchsia' | 'slate' => (/failed|delete|void|remove|revoke/.test(a) ? 'red' : /payment\.add|issue|accept|login$|send$/.test(a) ? 'green' : /refund|reminders|email/.test(a) ? 'amber' : /^auth\./.test(a) ? 'fuchsia' : 'slate');

const show = (v: unknown) => (v === undefined || v === null ? '' : typeof v === 'string' ? v : JSON.stringify(v));
/** Fields whose value changed between two snapshots. */
const diff = (before: unknown, after: unknown) => {
  const b = (before && typeof before === 'object' ? before : {}) as Record<string, unknown>;
  const a = (after && typeof after === 'object' ? after : {}) as Record<string, unknown>;
  return [...new Set([...Object.keys(b), ...Object.keys(a)])].map(key => ({ key, before: show(b[key]), after: show(a[key]) })).filter(r => r.before !== r.after && !['updatedAt', 'createdAt'].includes(r.key));
};

/**
 * Settings → Security → Audit log: who changed what and when (billing, settings, deletes, sign-ins), newest first,
 * with filters and the changed fields. The log only grows; it keeps the last 12 months.
 */
export const AuditLogPage = ({ flash }: { flash: Flash }) => {
  const t = useT();
  const [f, setF] = useState({ from: '', to: '', action: '', entity: '', who: '', q: '' });
  const [page, setPage] = useState(1);
  const [data, setData] = useState<Page | null>(null);
  const [loading, setLoading] = useState(false);
  const [q, setQ] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      // `area` carries the action filter (`action` names the API route)
      const qs = Object.entries({ ...f, page: String(page) }).filter(([, v]) => v).map(([k, v]) => `&${k === 'action' ? 'area' : k}=${encodeURIComponent(v)}`).join('');
      setData(await adminApi<Page>('audit_list', undefined, qs));
    } catch (e: any) { flash('err', e.message); }
    setLoading(false);
  }, [f, page, flash]);
  useEffect(() => { load(); }, [load]);
  // Typing in the search box filters after a short pause
  useEffect(() => { const h = setTimeout(() => { setF(x => (x.q === q ? x : { ...x, q })); setPage(1); }, 350); return () => clearTimeout(h); }, [q]);
  const put = (p: Partial<typeof f>) => { setF(x => ({ ...x, ...p })); setPage(1); };
  const label = (a: string) => (ACTION_LABEL[a] ? t(ACTION_LABEL[a]) : a);
  const filtered = Object.values(f).some(Boolean);
  const sel = `${input} !min-h-10 !py-1.5`;

  return (
    <Card title={<span className="flex items-center gap-2"><History size={17} className="text-fuchsia-500" />{t('Audit log')}</span>}
      hint={t('Who changed what, and when: billing, settings, deletes and sign-ins. Passwords and keys are never recorded. The last 12 months are kept.')}
      action={<div className="flex gap-2">
        <button type="button" className={`${btnGhost} !h-9 !px-3`} onClick={load} aria-label={t('Refresh')}>{loading ? <Loader2 size={14} className="animate-spin" /> : <RefreshCw size={14} />}</button>
        {data && <CsvButton label={t('Audit log')} onClick={() => downloadCsv(`audit-log-page-${data.page}`, ['Time (UTC)', 'Who', 'Action', 'Entity', 'ID', 'Summary', 'IP', 'Browser'], data.rows.map(r => [r.at, r.who, r.action, r.entity || '', r.entityId || '', r.summary || '', r.ip || '', r.ua || '']))} />}
      </div>}>
      <div className="mb-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-[repeat(5,minmax(0,1fr))_auto] lg:items-end">
        <div><label className="mb-1 block text-xs font-semibold text-a-muted" htmlFor="audit-area">{t('Area')}</label>
          <select id="audit-area" className={sel} value={f.action} onChange={e => put({ action: e.target.value })}><option value="">{t('All')}</option>{(data?.actions || []).map(a => <option key={a} value={a}>{a}</option>)}</select></div>
        <div><label className="mb-1 block text-xs font-semibold text-a-muted" htmlFor="audit-who">{t('Who')}</label>
          <select id="audit-who" className={sel} value={f.who} onChange={e => put({ who: e.target.value })}><option value="">{t('All')}</option>{(data?.whos || []).map(w => <option key={w} value={w}>{WHO[w] ? t(WHO[w]) : w}</option>)}</select></div>
        <div><label className="mb-1 block text-xs font-semibold text-a-muted" htmlFor="audit-from">{t('From')}</label><input id="audit-from" type="date" dir="ltr" className={sel} value={f.from} onChange={e => put({ from: e.target.value })} /></div>
        <div><label className="mb-1 block text-xs font-semibold text-a-muted" htmlFor="audit-to">{t('To')}</label><input id="audit-to" type="date" dir="ltr" className={sel} value={f.to} onChange={e => put({ to: e.target.value })} /></div>
        <div className="relative"><label className="mb-1 block text-xs font-semibold text-a-muted" htmlFor="audit-q">{t('Search')}</label><Search size={14} className="pointer-events-none absolute start-3 bottom-3 text-a-faint" /><input id="audit-q" className={`${sel} ps-9`} placeholder={t('Number, name, address…')} value={q} onChange={e => setQ(e.target.value)} /></div>
        {filtered ? <button type="button" className={`${btnGhost} !h-10`} onClick={() => { setF({ from: '', to: '', action: '', entity: '', who: '', q: '' }); setQ(''); setPage(1); }}><X size={14} />{t('Clear')}</button> : <span />}
      </div>

      {!data ? <div className="flex justify-center py-10"><Loader2 className="animate-spin text-fuchsia-400" /></div> : !data.rows.length ? <Empty>{filtered ? t('Nothing matches.') : t('Nothing recorded yet. Changes to billing, settings, deletes and sign-ins will appear here.')}</Empty> : (
        <>
          <p className="mb-2 text-sm text-a-muted">{t('{n} entries', { n: data.total })}</p>
          <ol className="divide-y divide-a-line rounded-xl border border-a-line">
            {data.rows.map(r => {
              const changes = diff(r.before, r.after);
              const extra = r.detail && Object.keys(r.detail).length ? r.detail : null;
              return (
                <li key={r.id} className="p-3 sm:p-4">
                  <div className="flex flex-col gap-1 sm:flex-row sm:items-start sm:justify-between">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2"><Pill tone={tone(r.action)}>{label(r.action)}</Pill><span className="font-mono text-xs text-a-faint" dir="ltr">{r.action}</span></div>
                      {r.summary && <p className="mt-1 break-words text-sm text-a-ink">{r.summary}</p>}
                    </div>
                    <p className="shrink-0 text-xs text-a-muted sm:text-end">
                      <b className="text-a-ink-2">{WHO[r.who] ? t(WHO[r.who]) : r.who}</b> · <bdi>{fmtDateTime(r.at)}</bdi>
                      {(r.ip || r.ua) && <span className="block" dir="ltr">{[r.ip, r.ua].filter(Boolean).join(' · ')}</span>}
                    </p>
                  </div>
                  {(changes.length > 0 || extra) && (
                    <details className="mt-2">
                      <summary className="cursor-pointer text-sm font-semibold text-fuchsia-600">{changes.length ? t('Changes ({n})', { n: changes.length }) : t('Details')}</summary>
                      {changes.length > 0 && (
                        <div className="mt-2 overflow-x-auto">
                          <table className="w-full min-w-[480px] text-xs">
                            <thead><tr className="border-b border-a-line text-a-muted"><th scope="col" className="py-1 pe-3 text-start">{t('Field')}</th><th scope="col" className="py-1 pe-3 text-start">{t('Before')}</th><th scope="col" className="py-1 text-start">{t('After')}</th></tr></thead>
                            <tbody dir="ltr">{changes.map(d => <tr key={d.key} className="border-b border-a-line align-top last:border-0"><td className="py-1 pe-3 font-mono font-semibold">{d.key}</td><td className="whitespace-pre-wrap break-all py-1 pe-3 text-rose-600">{d.before.slice(0, 600) || '—'}</td><td className="whitespace-pre-wrap break-all py-1 text-emerald-600">{d.after.slice(0, 600) || '—'}</td></tr>)}</tbody>
                          </table>
                        </div>
                      )}
                      {extra && <pre className="mt-2 overflow-x-auto whitespace-pre-wrap break-all rounded-lg bg-a-soft p-2 text-xs text-a-ink-2" dir="ltr">{JSON.stringify(extra, null, 2)}</pre>}
                    </details>
                  )}
                </li>
              );
            })}
          </ol>
          {data.pages > 1 && (
            <nav className="mt-4 flex items-center justify-between gap-3" aria-label={t('Pages')}>
              <button type="button" className={btnGhost} disabled={page <= 1} onClick={() => setPage(page - 1)}><ChevronLeft size={14} className="rtl:rotate-180" />{t('Newer')}</button>
              <span className="text-sm text-a-muted">{t('Page {page} of {pages}', { page: data.page, pages: data.pages })}</span>
              <button type="button" className={btnGhost} disabled={page >= data.pages} onClick={() => setPage(page + 1)}>{t('Older')}<ChevronRight size={14} className="rtl:rotate-180" /></button>
            </nav>
          )}
        </>
      )}
    </Card>
  );
};
