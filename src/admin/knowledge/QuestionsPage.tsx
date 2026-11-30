import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Archive, ArrowLeft, Check, EyeOff, Eye, Globe, Loader2, Mail, Save, Search, ShieldCheck, Trash2 } from 'lucide-react';
import { adminApi } from '../api';
import { BiField, Card, Empty, Field, PageHead, Pill, btnGhost, btnPrimary, input } from '../ui';
import { useT, type T } from '../i18n';
import { Chips } from '../tutoring/shared';
import { QA_STATUSES, firstName, questionPath, t3, type KnowledgeSettings, type QaStatus, type Question, type QuestionSummary } from '../../../shared/knowledge';
import { ViewLink, filled, fmtWhen, useTx, type KPageProps } from './shared';

const statusLabel = (t: T, s: QaStatus) => (s === 'new' ? t('New') : s === 'answered' ? t('Answered') : s === 'published' ? t('Published') : t('Archived'));
const statusTone = (s: QaStatus) => (s === 'new' ? 'amber' : s === 'answered' ? 'fuchsia' : s === 'published' ? 'green' : 'slate') as 'amber' | 'fuchsia' | 'green' | 'slate';
const LANG_NAME = { en: 'English', bn: 'বাংলা', ar: 'العربية' } as const;
const localTz = () => Intl.DateTimeFormat().resolvedOptions().timeZone;

const QuestionEditor = ({ id, settings, onClose, onSaved, flash }: { id: string; settings: KnowledgeSettings; onClose: () => void; onSaved: () => void; flash: KPageProps['flash'] }) => {
  const t = useT();
  const tx = useTx();
  const [q, setQ] = useState<Question | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { adminApi<{ question: Question }>('kn_question', undefined, `&id=${id}`).then(r => setQ(r.question)).catch(e => flash('err', e.message)); }, [id, flash]);
  if (!q) return <Card><Loader2 className="animate-spin text-fuchsia-500" /></Card>;
  const set = (patch: Partial<Question>) => setQ(x => (x ? { ...x, ...patch } : x));
  const save = async (status?: QaStatus, ok = t('Saved.')) => {
    setBusy(true);
    try {
      const r = await adminApi<{ question: Question }>('kn_question_save', { question: { id: q.id, title: q.title, answer: q.answer, category: q.category, question: q.question, ...(status ? { status } : {}) } });
      setQ(r.question); onSaved(); flash('ok', ok);
    } catch (e: any) { flash('err', e.message); } finally { setBusy(false); }
  };
  const reply = async () => {
    setBusy(true);
    try { const r = await adminApi<{ question: Question }>('kn_question_reply', { id: q.id }); setQ(r.question); onSaved(); flash('ok', t('The answer was emailed.')); } catch (e: any) { flash('err', e.message); } finally { setBusy(false); }
  };
  const mailto = q.email ? `mailto:${q.email}?subject=${encodeURIComponent(t('The answer to your question'))}&body=${encodeURIComponent(`${q.question}\n\n— — —\n\n${t3(q.answer, q.lang)}`)}` : '';
  return (
    <>
      <PageHead title={t('Answer a question')} action={<>
        <button className={btnGhost} onClick={onClose}><ArrowLeft size={14} className="rtl:rotate-180" />{t('Back')}</button>
        {q.status === 'published' && q.slug && <a className={btnGhost} href={questionPath(q.slug)} target="_blank" rel="noreferrer"><Eye size={14} />{t('View on the website')}</a>}
      </>} />
      <div className="space-y-6">
        <Card title={t('The question (private)')} action={<Pill tone={statusTone(q.status)}>{statusLabel(t, q.status)}</Pill>}>
          <div className="space-y-3">
            <textarea className={input} rows={4} dir="auto" value={q.question} maxLength={2000} onChange={e => set({ question: e.target.value })} aria-label={t('The question (private)')} />
            <div className="flex flex-wrap gap-x-5 gap-y-1 text-sm text-a-muted">
              <span>{q.name || t('No name given')}{q.email ? <> · <a className="text-fuchsia-600" href={`mailto:${q.email}`}>{q.email}</a></> : null}</span>
              <span>{LANG_NAME[q.lang]}</span><span>{fmtWhen(q.createdAt, localTz())}</span>
            </div>
            <p className={`flex items-center gap-2 text-xs font-semibold ${q.consent ? 'text-emerald-600' : 'text-a-faint'}`}><ShieldCheck size={14} />
              {q.consent ? t('They agreed to show their first name: “{name}”.', { name: firstName(q.name) }) : t('Their name is never shown on the website.')}</p>
          </div>
        </Card>
        <Card title={t('Answer')}>
          <div className="space-y-4">
            <Field label={t('Category')}>
              <select className={`${input} sm:max-w-xs`} value={q.category} onChange={e => set({ category: e.target.value })}>
                <option value="">{t('No category')}</option>{settings.categories.map(c => <option key={c.id} value={c.id}>{tx(c.name)}</option>)}
              </select>
            </Field>
            <BiField label={t('The question as shown on the website (empty = their own words)')} rows={2} value={filled(q.title)} onChange={v => set({ title: filled(v) })} />
            <BiField label={t('Answer (Markdown)')} rows={9} value={filled(q.answer)} onChange={v => set({ answer: filled(v) })} />
          </div>
        </Card>
        <div className="flex flex-wrap gap-2 pb-2">
          <button className={btnGhost} disabled={busy} onClick={() => save()}>{busy ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}{t('Save')}</button>
          {q.status !== 'published' && <button className={btnPrimary} disabled={busy} onClick={() => save('published', t('Published.'))}><Globe size={14} />{t('Publish on the website')}</button>}
          {q.status === 'published' && <button className={btnGhost} disabled={busy} onClick={() => save('answered', t('Removed from the website.'))}><EyeOff size={14} />{t('Unpublish')}</button>}
          {q.status !== 'archived' && <button className={btnGhost} disabled={busy} onClick={() => save('archived', t('Archived.'))}><Archive size={14} />{t('Archive')}</button>}
        </div>
        {q.email && (
          <Card title={t('Private reply')} hint={q.repliedAt ? t('Emailed on {when}.', { when: fmtWhen(q.repliedAt, localTz()) }) : t('Send the answer to {email} (in the language they asked in).', { email: q.email })}>
            <div className="flex flex-wrap gap-2">
              <button className={btnPrimary} disabled={busy || !t3(q.answer, q.lang)} onClick={reply}><Mail size={14} />{t('Email the answer')}</button>
              <a className={btnGhost} href={mailto}><Mail size={14} />{t('Open in my mail app')}</a>
            </div>
            <p className="mt-2 text-xs text-a-faint">{t('Sending needs the email integration (Settings → Integrations → Email); the mail-app link always works.')}</p>
          </Card>
        )}
      </div>
    </>
  );
};

/** Knowledge → Q&A (PageId 'questions'): the inbox of questions, answering, publishing and private replies. */
export const QuestionsPage = ({ flash }: KPageProps) => {
  const t = useT();
  const tx = useTx();
  const [list, setList] = useState<QuestionSummary[] | null>(null);
  const [settings, setSettings] = useState<KnowledgeSettings | null>(null);
  const [st, setSt] = useState<QaStatus | 'all'>('new');
  const [cat, setCat] = useState('');
  const [q, setQ] = useState('');
  const [open, setOpen] = useState<string | null>(null);
  const load = useCallback(() => adminApi<{ questions: QuestionSummary[]; settings: KnowledgeSettings }>('kn_questions').then(r => { setList(r.questions); setSettings(r.settings); }).catch(e => flash('err', e.message)), [flash]);
  useEffect(() => { void load(); }, [load]);
  const all = useMemo(() => [...(list || [])].sort((a, b) => b.createdAt.localeCompare(a.createdAt)), [list]);
  const shown = all.filter(x => (st === 'all' || x.status === st) && (!cat || x.category === cat) && (!q || x.keywords.includes(q.toLowerCase()) || tx(x.title).toLowerCase().includes(q.toLowerCase())));
  const del = async (x: QuestionSummary) => {
    if (!confirm(t('Delete this question? This cannot be undone.'))) return;
    try { await adminApi('kn_question_delete', { id: x.id }); flash('ok', t('Deleted.')); void load(); } catch (e: any) { flash('err', e.message); }
  };
  if (open && settings) return <QuestionEditor id={open} settings={settings} flash={flash} onClose={() => setOpen(null)} onSaved={() => void load()} />;
  return (
    <>
      <PageHead title={t('Questions & answers')} sub={t('Questions people send from /questions. Answer them, publish the useful ones, or reply privately.')} action={
        <a className={btnGhost} href="/questions" target="_blank" rel="noreferrer"><Eye size={14} />{t('View page')}</a>} />
      {!list || !settings ? <Card><Loader2 className="animate-spin text-fuchsia-500" /></Card> : (
        <Card>
          <div className="mb-4 space-y-3">
            <Chips value={st} onChange={k => setSt(k as typeof st)} items={[...QA_STATUSES.map(s => ({ id: s, label: statusLabel(t, s), n: all.filter(x => x.status === s).length })), { id: 'all' as const, label: t('All'), n: all.length }]} />
            <div className="flex flex-wrap gap-2">
              <div className="relative min-w-0 flex-1 sm:max-w-xs"><Search size={15} className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-a-faint" /><input className={`${input} !ps-9`} placeholder={t('Search')} aria-label={t('Search')} value={q} onChange={e => setQ(e.target.value)} /></div>
              {settings.categories.length > 0 && <select className={`${input} !w-auto`} aria-label={t('Category')} value={cat} onChange={e => setCat(e.target.value)}><option value="">{t('All categories')}</option>{settings.categories.map(c => <option key={c.id} value={c.id}>{tx(c.name)}</option>)}</select>}
            </div>
          </div>
          {!shown.length ? <Empty>{st === 'new' && !q && !cat ? t('No new questions. People ask with the form on /questions.') : t('Nothing here.')}</Empty> : (
            <ul className="divide-y divide-a-line" data-testid="kn-questions">
              {shown.map(x => (
                <li key={x.id} className="flex items-center gap-3 py-3">
                  <button className="min-w-0 flex-1 text-start" onClick={() => setOpen(x.id)}>
                    <span className="line-clamp-2 font-semibold text-a-ink" dir="auto">{tx(x.title) || x.excerpt}</span>
                    <span className="block truncate text-xs text-a-muted">{[x.name || t('No name given'), settings.categories.find(c => c.id === x.category) ? tx(settings.categories.find(c => c.id === x.category)!.name) : '', fmtWhen(x.createdAt, localTz())].filter(Boolean).join(' · ')}</span>
                  </button>
                  {x.repliedAt && <span className="text-emerald-600" title={t('Answer emailed')}><Check size={15} /></span>}
                  <Pill tone={statusTone(x.status)}>{statusLabel(t, x.status)}</Pill>
                  {x.status === 'published' && x.slug && <ViewLink href={questionPath(x.slug)} />}
                  <button className="grid h-9 w-9 place-items-center rounded-lg text-rose-500 hover:bg-rose-500/10" aria-label={t('Delete')} onClick={() => del(x)}><Trash2 size={15} /></button>
                </li>
              ))}
            </ul>
          )}
        </Card>
      )}
    </>
  );
};
