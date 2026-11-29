/**
 * Marketing → Newsletter (PageId 'newsletter'): issues (write, test, send in batches, history) and subscribers
 * (search, filter, CSV export, add by hand with a consent note, unsubscribe, delete).
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, Download, FileText, Loader2, Mail, MailCheck, Newspaper, Pencil, Plus, RotateCcw, Search, Send, Trash2, UserMinus, UserPlus, Users } from 'lucide-react';
import { adminApi } from '../api';
import { Card, Empty, Field, PageHead, Pill, Stat, btnGhost, btnPrimary, input } from '../ui';
import { useT, dateLocale } from '../i18n';
import { Chips, Modal, downloadText } from '../tutoring/shared';
import { OUT_LANGS, type Issue, type IssueSummary, type NewsletterSettings, type OutLang, type SendTarget, type SubStatus, type SubscriberRow, type Tri3 } from '../../../shared/outreach';
import { LANG_LABEL, TriField, sourceLabel, subStatusLabel, subTone, type Flash } from './shared';

type Overview = { settings: NewsletterSettings; subscribers: SubscriberRow[]; issues: IssueSummary[]; mailReady: boolean; sentToday: number; posts: { id: string; title: { en: string; bn: string; ar?: string }; publishAt: string }[] };
type Counts = { total: number; sent: number; failed: number; skipped: number; waiting: number };
type Props = { flash: Flash; go?: (id: string, tab?: any) => void };

const when = (iso?: string) => (iso ? new Intl.DateTimeFormat(dateLocale(), { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' }).format(new Date(iso)) : '—');
const blank = (): Tri3 => ({ en: '', bn: '', ar: '' });
const firstOf = (x: { en: string; bn: string; ar?: string }) => x.en || x.bn || x.ar || '';

/* ------------------------------------------------------------------ issue editor */

const IssueEditor = ({ initial, onClose, onSaved, flash }: { initial: Partial<Issue>; onClose: () => void; onSaved: (i: Issue) => void; flash: Flash }) => {
  const t = useT();
  const [subject, setSubject] = useState<Tri3>(initial.subject || blank());
  const [body, setBody] = useState<Tri3>(initial.body || blank());
  const [busy, setBusy] = useState('');
  const [testLang, setTestLang] = useState<OutLang>('en');
  const save = async () => {
    setBusy('save');
    try { const r = await adminApi<{ issue: Issue }>('nl_issue_save', { issue: { id: initial.id, subject, body } }); flash('ok', t('Saved.')); onSaved(r.issue); } catch (e: any) { flash('err', e.message); } finally { setBusy(''); }
  };
  const test = async () => {
    setBusy('test');
    try { const r = await adminApi<{ to: string }>('nl_test', { subject, body, lang: testLang }); flash('ok', t('Test email sent to {to}.', { to: r.to })); } catch (e: any) { flash('err', e.message); } finally { setBusy(''); }
  };
  return (
    <Modal title={initial.id ? t('Edit issue') : t('New issue')} onClose={onClose} wide>
      <p className="mb-4 text-sm text-a-muted">{t('Write in the languages you need. Each subscriber gets their own language; if it is empty they get the English (or any filled) version.')}</p>
      <div className="space-y-4">
        <TriField label={t('Subject')} value={subject} onChange={setSubject} />
        <TriField label={t('Message (Markdown: **bold**, [link](https://…), - lists, ## headings)')} value={body} onChange={setBody} rows={10} />
      </div>
      <div className="mt-5 flex flex-wrap items-center gap-2">
        <button className={btnPrimary} disabled={!!busy} onClick={save}>{busy === 'save' && <Loader2 size={14} className="animate-spin" />}{t('Save draft')}</button>
        <span className="flex items-center gap-2">
          <select aria-label={t('Language of the test email')} className={`${input} !h-10 !min-h-0 !w-auto`} value={testLang} onChange={e => setTestLang(e.target.value as OutLang)}>
            {OUT_LANGS.map(l => <option key={l} value={l}>{LANG_LABEL[l]}</option>)}
          </select>
          <button className={btnGhost} disabled={!!busy} onClick={test}>{busy === 'test' ? <Loader2 size={14} className="animate-spin" /> : <MailCheck size={14} />}{t('Send me a test')}</button>
        </span>
        <button className={btnGhost} onClick={onClose}>{t('Cancel')}</button>
      </div>
    </Modal>
  );
};

/* ------------------------------------------------------------------ sending */

const SendDialog = ({ issue, subscribers, onClose, onDone, flash }: { issue: IssueSummary; subscribers: SubscriberRow[]; onClose: () => void; onDone: () => void; flash: Flash }) => {
  const t = useT();
  const confirmed = subscribers.filter(s => s.status === 'confirmed');
  const [target, setTarget] = useState<SendTarget>(issue.target || 'all');
  const [counts, setCounts] = useState<Counts | null>(null);
  const [running, setRunning] = useState(false);
  const [note, setNote] = useState('');
  const stop = useRef(false);
  const n = (x: SendTarget) => confirmed.filter(s => x === 'all' || s.lang === x).length;
  useEffect(() => () => { stop.current = true; }, []);

  /** Batches one after the other until the issue is sent, the daily limit is reached or an error stops it. */
  const run = async (start: boolean) => {
    setRunning(true); stop.current = false; setNote('');
    try {
      if (start) { const r = await adminApi<{ counts: Counts }>('nl_send_start', { id: issue.id, target }); setCounts(r.counts); }
      for (let k = 0; k < 2000 && !stop.current; k++) {
        const r = await adminApi<{ counts: Counts; done: boolean; limited: boolean; error?: string }>('nl_send_batch', { id: issue.id });
        setCounts(r.counts);
        if (r.done) { flash('ok', t('Sent: {n} emails.', { n: r.counts.sent })); break; }
        if (r.limited) { setNote(t("Today's email limit is reached. Sending continues tomorrow from where it stopped (open this page or let the cron job run).")); break; }
        if (r.error) { setNote(t('The email service asked to wait: {error}. Press Continue in a minute.', { error: r.error })); break; }
      }
    } catch (e: any) { flash('err', e.message); } finally { setRunning(false); onDone(); }
  };
  const started = issue.status !== 'draft';
  const pct = counts && counts.total ? Math.round(((counts.sent + counts.failed + counts.skipped) / counts.total) * 100) : 0;
  return (
    <Modal title={t('Send “{subject}”', { subject: firstOf(issue.subject) })} onClose={() => { stop.current = true; onClose(); }}>
      {!started && (
        <Field label={t('Send to')}>
          <select className={input} value={target} disabled={running} onChange={e => setTarget(e.target.value as SendTarget)}>
            <option value="all">{t('All confirmed subscribers')} ({n('all')})</option>
            {OUT_LANGS.map(l => <option key={l} value={l}>{t('Confirmed subscribers in {lang}', { lang: LANG_LABEL[l] })} ({n(l)})</option>)}
          </select>
        </Field>
      )}
      <p className="mt-3 text-sm text-a-muted">{t('Emails go out in small batches within your daily limit. Keep this window open; if it closes, press Continue later — nobody gets the same issue twice.')}</p>
      {counts && (
        <div className="mt-4">
          <div className="h-2.5 overflow-hidden rounded-full bg-a-track" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} aria-label={t('Progress')}>
            <div className="h-full bg-gradient-to-r from-purple-600 to-fuchsia-600 transition-all" style={{ width: `${pct}%` }} />
          </div>
          <p className="mt-2 text-sm text-a-ink-2">{t('{sent} sent · {failed} failed · {waiting} waiting · {skipped} skipped (of {total})', counts)}</p>
        </div>
      )}
      {note && <p className="mt-3 rounded-xl bg-amber-500/10 p-3 text-sm text-amber-700 ring-1 ring-inset ring-amber-500/25 dark:text-amber-300">{note}</p>}
      <div className="mt-5 flex flex-wrap gap-2">
        {!started && <button className={btnPrimary} disabled={running || !n(target)} onClick={() => { if (confirm(t('Send this issue to {n} people now?', { n: n(target) }))) void run(true); }}>{running ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} />}{t('Start sending')}</button>}
        {started && issue.status === 'sending' && <button className={btnPrimary} disabled={running} onClick={() => run(false)}>{running ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} />}{t('Continue sending')}</button>}
        {running && <button className={btnGhost} onClick={() => { stop.current = true; }}>{t('Pause')}</button>}
        <button className={btnGhost} onClick={() => { stop.current = true; onClose(); }}>{t('Close')}</button>
      </div>
    </Modal>
  );
};

const IssueDetail = ({ id, onClose, onChanged, flash }: { id: string; onClose: () => void; onChanged: () => void; flash: Flash }) => {
  const t = useT();
  const [data, setData] = useState<{ issue: Issue; send: null | { target: SendTarget; createdAt: string; finishedAt: string; counts: Counts; failed: { email: string; err: string }[] } } | null>(null);
  const load = useCallback(() => adminApi<any>('nl_issue', undefined, `&id=${encodeURIComponent(id)}`).then(setData).catch(e => flash('err', e.message)), [id, flash]);
  useEffect(() => { void load(); }, [load]);
  const retry = async () => {
    try { await adminApi('nl_send_retry', { id }); flash('ok', t('Failed addresses are back in the queue. Press Continue sending.')); onChanged(); onClose(); } catch (e: any) { flash('err', e.message); }
  };
  const lang = (Object.keys(LANG_LABEL) as OutLang[]).find(l => data?.issue.subject[l]) || 'en';
  return (
    <Modal title={data ? firstOf(data.issue.subject) : t('Issue')} onClose={onClose} wide>
      {!data ? <div className="flex justify-center py-8"><Loader2 className="animate-spin text-fuchsia-500" /></div> : (
        <div className="space-y-4">
          {data.send && (
            <div className="grid grid-cols-2 gap-2 text-sm sm:grid-cols-4">
              <div className="rounded-xl bg-a-soft p-3"><div className="text-a-muted">{t('Sent')}</div><b className="text-lg text-a-ink">{data.send.counts.sent}</b></div>
              <div className="rounded-xl bg-a-soft p-3"><div className="text-a-muted">{t('Failed')}</div><b className="text-lg text-a-ink">{data.send.counts.failed}</b></div>
              <div className="rounded-xl bg-a-soft p-3"><div className="text-a-muted">{t('Waiting')}</div><b className="text-lg text-a-ink">{data.send.counts.waiting}</b></div>
              <div className="rounded-xl bg-a-soft p-3"><div className="text-a-muted">{t('Skipped')}</div><b className="text-lg text-a-ink">{data.send.counts.skipped}</b></div>
            </div>
          )}
          {data.send && <p className="text-sm text-a-muted">{t('Started {when}', { when: when(data.send.createdAt) })}{data.send.finishedAt ? ` · ${t('Finished {when}', { when: when(data.send.finishedAt) })}` : ''}</p>}
          {data.send && data.send.failed.length > 0 && (
            <Card title={t('Failed addresses')} action={<button className={btnGhost} onClick={retry}><RotateCcw size={14} />{t('Try them again')}</button>}>
              <ul className="space-y-1 text-sm">{data.send.failed.map(f => <li key={f.email} className="break-all"><b dir="ltr">{f.email}</b> <span className="text-a-muted">{f.err}</span></li>)}</ul>
            </Card>
          )}
          <div className="rounded-xl border border-a-line p-4" dir={lang === 'ar' ? 'rtl' : undefined}>
            <div className="mb-2 text-xs font-bold uppercase tracking-wider text-a-faint">{LANG_LABEL[lang]}</div>
            <pre className="whitespace-pre-wrap break-words font-sans text-sm text-a-ink-2">{data.issue.body[lang]}</pre>
          </div>
        </div>
      )}
    </Modal>
  );
};

/* ------------------------------------------------------------------ subscribers */

const AddSubscriber = ({ onClose, onSaved, flash }: { onClose: () => void; onSaved: () => void; flash: Flash }) => {
  const t = useT();
  const [f, setF] = useState({ email: '', name: '', lang: 'en' as OutLang, consentNote: '' });
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    try { await adminApi('nl_sub_add', f); flash('ok', t('Subscriber added.')); onSaved(); } catch (e: any) { flash('err', e.message); } finally { setBusy(false); }
  };
  return (
    <Modal title={t('Add subscriber')} onClose={onClose}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t('Email')} className="sm:col-span-2"><input type="email" dir="ltr" className={input} value={f.email} onChange={e => setF({ ...f, email: e.target.value })} /></Field>
        <Field label={t('Name')}><input className={input} value={f.name} onChange={e => setF({ ...f, name: e.target.value })} /></Field>
        <Field label={t('Language')}><select className={input} value={f.lang} onChange={e => setF({ ...f, lang: e.target.value as OutLang })}>{OUT_LANGS.map(l => <option key={l} value={l}>{LANG_LABEL[l]}</option>)}</select></Field>
        <Field label={t('How did this person agree?')} hint={t('Required by anti-spam laws, e.g. “Signed the class sign-up sheet on 3 May”.')} className="sm:col-span-2">
          <input className={input} value={f.consentNote} onChange={e => setF({ ...f, consentNote: e.target.value })} />
        </Field>
      </div>
      <div className="mt-5 flex flex-wrap gap-2">
        <button className={btnPrimary} disabled={busy} onClick={save}>{busy && <Loader2 size={14} className="animate-spin" />}{t('Add')}</button>
        <button className={btnGhost} onClick={onClose}>{t('Cancel')}</button>
      </div>
    </Modal>
  );
};

/* ------------------------------------------------------------------ the page */

type Tab = 'issues' | 'subscribers';
type SubFilter = 'all' | SubStatus;

export const NewsletterPage = ({ flash, go }: Props) => {
  const t = useT();
  const [data, setData] = useState<Overview | null>(null);
  const [tab, setTab] = useState<Tab>('issues');
  const [editing, setEditing] = useState<Partial<Issue> | null>(null);
  const [sending, setSending] = useState<IssueSummary | null>(null);
  const [viewing, setViewing] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState<SubFilter>('confirmed');
  const [langF, setLangF] = useState<'all' | OutLang>('all');
  const [postId, setPostId] = useState('');
  const load = useCallback(() => adminApi<Overview>('nl_overview').then(setData).catch(e => flash('err', e.message)), [flash]);
  useEffect(() => { void load(); }, [load]);

  const subs = data?.subscribers || [];
  const count = (s: SubFilter) => subs.filter(x => s === 'all' || x.status === s).length;
  const rows = useMemo(() => subs.filter(x => (filter === 'all' || x.status === filter) && (langF === 'all' || x.lang === langF))
    .filter(x => !q || `${x.email} ${x.name}`.toLowerCase().includes(q.toLowerCase()))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt)), [subs, filter, langF, q]);

  const openIssue = async (id: string) => {
    try { const r = await adminApi<{ issue: Issue }>('nl_issue', undefined, `&id=${encodeURIComponent(id)}`); setEditing(r.issue); } catch (e: any) { flash('err', e.message); }
  };
  const fromPost = async () => {
    if (!postId) return;
    try { const r = await adminApi<{ issue: Issue }>('nl_issue_from_post', { postId }); setPostId(''); await load(); setEditing(r.issue); } catch (e: any) { flash('err', e.message); }
  };
  const delIssue = async (i: IssueSummary) => {
    if (!confirm(t('Delete “{subject}”?', { subject: firstOf(i.subject) }))) return;
    try { await adminApi('nl_issue_delete', { id: i.id }); flash('ok', t('Deleted.')); load(); } catch (e: any) { flash('err', e.message); }
  };
  const unsub = async (s: SubscriberRow) => {
    if (!confirm(t('Mark {email} as unsubscribed?', { email: s.email }))) return;
    try { await adminApi('nl_sub_unsub', { id: s.id }); load(); } catch (e: any) { flash('err', e.message); }
  };
  const delSub = async (s: SubscriberRow) => {
    if (!confirm(t('Delete {email} from the list? Their consent record goes too.', { email: s.email }))) return;
    try { await adminApi('nl_sub_delete', { id: s.id }); flash('ok', t('Deleted.')); load(); } catch (e: any) { flash('err', e.message); }
  };
  const exportCsv = async () => {
    try { const r = await adminApi<{ csv: string }>('nl_export'); downloadText(`subscribers-${new Date().toISOString().slice(0, 10)}.csv`, r.csv); } catch (e: any) { flash('err', e.message); }
  };
  const issueTone = (s: IssueSummary['status']) => (s === 'sent' ? 'green' : s === 'sending' ? 'amber' : 'slate') as 'green' | 'amber' | 'slate';
  const issueLabel = (s: IssueSummary['status']) => (s === 'sent' ? t('Sent') : s === 'sending' ? t('Sending') : t('Draft'));

  return (
    <>
      <PageHead title={t('Newsletter')} sub={t('Email updates to people who asked for them: double opt-in, an unsubscribe link in every email, sent in batches within your daily limit.')}
        action={<button className={btnPrimary} onClick={() => setEditing({})}><Plus size={14} />{t('New issue')}</button>} />
      {data && !data.mailReady && (
        <div className="mb-6 flex flex-wrap items-start gap-3 rounded-2xl border border-amber-400/40 bg-amber-500/10 p-4 text-sm text-amber-800 dark:text-amber-200">
          <AlertTriangle size={18} className="mt-0.5 shrink-0" />
          <p className="min-w-0 flex-1">{t('Email sending is not set up, so the signup form is hidden on the website and nothing can be sent. Add a Resend key and a From address in Settings → Integrations → Email.')}</p>
          {go && <button className={btnGhost} onClick={() => go('settings', 'integrations')}>{t('Open Integrations')}</button>}
        </div>
      )}
      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat icon={<Users size={17} />} label={t('Confirmed')} value={count('confirmed')} accent="green" onClick={() => { setTab('subscribers'); setFilter('confirmed'); }} />
        <Stat icon={<Mail size={17} />} label={t('Waiting for confirmation')} value={count('pending')} accent="amber" onClick={() => { setTab('subscribers'); setFilter('pending'); }} />
        <Stat icon={<UserMinus size={17} />} label={t('Unsubscribed')} value={count('unsubscribed')} accent="rose" onClick={() => { setTab('subscribers'); setFilter('unsubscribed'); }} />
        <Stat icon={<Send size={17} />} label={t('Emails today')} value={data ? (data.settings.dailyLimit ? `${data.sentToday} / ${data.settings.dailyLimit}` : data.sentToday) : '—'} sub={t('daily limit in Settings')} accent="fuchsia" onClick={go ? () => go('settings', 'marketing') : undefined} />
      </div>
      <div className="mb-4"><Chips<Tab> value={tab} onChange={setTab} items={[{ id: 'issues', label: t('Issues'), n: data?.issues.length }, { id: 'subscribers', label: t('Subscribers'), n: subs.length }]} /></div>

      {!data ? <div className="flex justify-center py-10"><Loader2 className="animate-spin text-fuchsia-500" /></div> : tab === 'issues' ? (
        <Card>
          {data.posts.length > 0 && (
            <div className="mb-5 flex flex-col gap-2 sm:flex-row sm:items-end">
              <Field label={t('Send a published article as an issue')} className="min-w-0 flex-1">
                <select className={input} value={postId} onChange={e => setPostId(e.target.value)}>
                  <option value="">{t('Choose an article…')}</option>
                  {data.posts.map(p => <option key={p.id} value={p.id}>{firstOf(p.title)} · {p.publishAt.slice(0, 10)}</option>)}
                </select>
              </Field>
              <button className={btnGhost} disabled={!postId} onClick={fromPost}><Newspaper size={14} />{t('Make an issue')}</button>
            </div>
          )}
          {!data.issues.length ? <Empty>{t('No issues yet. Write one, or make one from a published article.')}</Empty> : (
            <ul className="divide-y divide-a-line">
              {data.issues.map(i => (
                <li key={i.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 py-3.5">
                  <button className="min-w-0 flex-1 text-start" onClick={() => (i.status === 'draft' ? openIssue(i.id) : setViewing(i.id))}>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="truncate text-sm font-semibold text-a-ink">{firstOf(i.subject)}</span>
                      <Pill tone={issueTone(i.status)}>{issueLabel(i.status)}</Pill>
                      {i.auto && <Pill tone="fuchsia">{t('Automatic')}</Pill>}
                      {i.postId && <FileText size={13} className="text-a-faint" aria-label={t('From an article')} />}
                    </div>
                    <div className="mt-0.5 text-xs text-a-faint">
                      {i.status === 'draft' ? t('Edited {when}', { when: when(i.updatedAt) }) : i.counts ? t('{sent} of {total} sent · {failed} failed', i.counts) : ''}
                      {i.sentAt ? ` · ${when(i.sentAt)}` : ''}
                      {i.target ? ` · ${i.target === 'all' ? t('All languages') : LANG_LABEL[i.target]}` : ''}
                    </div>
                  </button>
                  <span className="flex shrink-0 items-center gap-1">
                    {i.status === 'draft' && <button className="grid h-9 w-9 place-items-center rounded-lg text-a-muted hover:bg-a-hover" aria-label={t('Edit')} title={t('Edit')} onClick={() => openIssue(i.id)}><Pencil size={15} /></button>}
                    {i.status !== 'sent' && <button className={btnGhost} disabled={!data.mailReady} onClick={() => setSending(i)}><Send size={14} />{i.status === 'sending' ? t('Continue') : t('Send')}</button>}
                    {i.status === 'sent' && <CheckCircle2 size={18} className="text-emerald-500" aria-label={t('Sent')} />}
                    {i.status !== 'sending' && <button className="grid h-9 w-9 place-items-center rounded-lg text-rose-500 hover:bg-a-hover" aria-label={t('Delete')} title={t('Delete')} onClick={() => delIssue(i)}><Trash2 size={15} /></button>}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      ) : (
        <Card>
          <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:flex-wrap lg:items-center">
            <Chips<SubFilter> value={filter} onChange={setFilter} items={[
              { id: 'confirmed', label: t('Confirmed'), n: count('confirmed') }, { id: 'pending', label: t('Waiting'), n: count('pending') },
              { id: 'unsubscribed', label: t('Unsubscribed'), n: count('unsubscribed') }, { id: 'all', label: t('All'), n: count('all') },
            ]} />
            <div className="flex flex-wrap gap-2 lg:ms-auto">
              <select aria-label={t('Language')} className={`${input} !w-auto`} value={langF} onChange={e => setLangF(e.target.value as 'all' | OutLang)}>
                <option value="all">{t('All languages')}</option>{OUT_LANGS.map(l => <option key={l} value={l}>{LANG_LABEL[l]}</option>)}
              </select>
              <label className="relative min-w-0 flex-1 sm:w-56 sm:flex-none"><Search size={14} className="absolute start-3 top-1/2 -translate-y-1/2 text-a-faint" /><input className={`${input} !ps-9`} placeholder={t('Search subscribers')} value={q} onChange={e => setQ(e.target.value)} /></label>
              <button className={btnGhost} onClick={exportCsv}><Download size={14} />{t('CSV')}</button>
              <button className={btnPrimary} onClick={() => setAdding(true)}><UserPlus size={14} />{t('Add')}</button>
            </div>
          </div>
          {!rows.length ? <Empty>{subs.length ? t('Nobody here.') : t('No subscribers yet. The signup form is in the website footer and on /newsletter.')}</Empty> : (
            <ul className="divide-y divide-a-line">
              {rows.slice(0, 500).map(s => (
                <li key={s.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="break-all text-sm font-semibold text-a-ink" dir="ltr">{s.email}</span>
                      {s.name && <span className="text-xs text-a-muted">{s.name}</span>}
                      <Pill tone={subTone(s.status)}>{subStatusLabel(t, s.status)}</Pill>
                      <span className="text-xs font-semibold text-fuchsia-600">{LANG_LABEL[s.lang]}</span>
                    </div>
                    <div className="mt-0.5 text-xs text-a-faint">{sourceLabel(t, s.source)} · {when(s.createdAt)}{s.consentAt ? ` · ${t('Consent: {note}', { note: s.consentNote })} (${when(s.consentAt)})` : ''}</div>
                  </div>
                  <span className="flex shrink-0 items-center">
                    {s.status !== 'unsubscribed' && <button className="grid h-9 w-9 place-items-center rounded-lg text-a-muted hover:bg-a-hover" aria-label={t('Unsubscribe')} title={t('Unsubscribe')} onClick={() => unsub(s)}><UserMinus size={15} /></button>}
                    <button className="grid h-9 w-9 place-items-center rounded-lg text-rose-500 hover:bg-a-hover" aria-label={t('Delete')} title={t('Delete')} onClick={() => delSub(s)}><Trash2 size={15} /></button>
                  </span>
                </li>
              ))}
            </ul>
          )}
          {rows.length > 500 && <p className="mt-3 text-xs text-a-faint">{t('Showing the first 500. Search or download the CSV for all.')}</p>}
        </Card>
      )}

      {editing && <IssueEditor initial={editing} flash={flash} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); load(); }} />}
      {sending && data && <SendDialog issue={sending} subscribers={data.subscribers} flash={flash} onClose={() => setSending(null)} onDone={load} />}
      {viewing && <IssueDetail id={viewing} flash={flash} onClose={() => setViewing(null)} onChanged={load} />}
      {adding && <AddSubscriber flash={flash} onClose={() => setAdding(false)} onSaved={() => { setAdding(false); load(); }} />}
    </>
  );
};
