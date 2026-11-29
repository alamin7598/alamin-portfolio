import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { CalendarDays, Check, ClipboardList, Loader2, MessageSquarePlus, Play, RotateCcw } from 'lucide-react';
import { adminApi } from '../api';
import { useT } from '../i18n';
import { Empty, PageHead, Pill, Stat, btnGhost, btnPrimary, input } from '../ui';
import { Tabs } from './Tabs';
import { Avatar, TASK_TONE, fmtDay, localToday, sourceLabel, taskStatusLabel } from '../team/shared';
import type { AssignmentStatus, SourceKind } from '../../../shared/team';
import { fmtWhen } from './UsersPage';

type Task = { id: string; title: string; details: string; due: string; status: AssignmentStatus; source: { kind: SourceKind; label: string }; doneAt: string; createdAt: string };
type Note = { id: string; assignmentId: string; text: string; at: string; name: string };
type Data = { member: { id: string; name: string; photo: string } | null; tasks: Task[]; notes: Note[] };

/** One task: what, when, status buttons and notes. */
const TaskCard = ({ task, notes, today, onStatus, onNote }: { task: Task; notes: Note[]; today: string; onStatus: (s: AssignmentStatus) => Promise<void>; onNote: (text: string) => Promise<boolean> }) => {
  const t = useT();
  const [text, setText] = useState('');
  const [busy, setBusy] = useState('');
  const overdue = !!task.due && task.due < today && (task.status === 'assigned' || task.status === 'in_progress');
  const run = async (key: string, fn: () => Promise<unknown>) => { setBusy(key); try { await fn(); } finally { setBusy(''); } };
  return (
    <li className={`rounded-2xl border bg-a-surface p-4 shadow-[var(--a-shadow)] ${overdue ? 'border-rose-400/50' : 'border-a-line'}`} data-task={task.id}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <p className="break-words font-semibold text-a-ink" dir="auto">{task.title}</p>
          <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-a-muted">
            {task.due && <span className={`inline-flex items-center gap-1 ${overdue ? 'font-bold text-rose-600' : ''}`}><CalendarDays size={12} aria-hidden />{overdue ? t('Overdue since {date}', { date: fmtDay(task.due) }) : t('Due {date}', { date: fmtDay(task.due) })}</span>}
            {task.source.label && <span>{sourceLabel(t, task.source.kind)}: <span dir="auto">{task.source.label}</span></span>}
          </p>
        </div>
        <Pill tone={TASK_TONE[task.status]}>{taskStatusLabel(t, task.status)}</Pill>
      </div>
      {task.details && <p className="mt-2 whitespace-pre-wrap break-words text-sm text-a-ink-2" dir="auto">{task.details}</p>}
      {task.status !== 'cancelled' && (
        <div className="mt-3 flex flex-wrap gap-2">
          {task.status === 'assigned' && <button type="button" className={`${btnGhost} !h-9 !px-3`} disabled={!!busy} onClick={() => run('start', () => onStatus('in_progress'))}>{busy === 'start' ? <Loader2 size={14} className="animate-spin" /> : <Play size={14} />}{t('Start')}</button>}
          {task.status !== 'done' && <button type="button" className={`${btnPrimary} !h-9 !px-3`} disabled={!!busy} onClick={() => run('done', () => onStatus('done'))}>{busy === 'done' ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />}{t('Mark done')}</button>}
          {task.status === 'done' && <button type="button" className={`${btnGhost} !h-9 !px-3`} disabled={!!busy} onClick={() => run('reopen', () => onStatus('in_progress'))}>{busy === 'reopen' ? <Loader2 size={14} className="animate-spin" /> : <RotateCcw size={14} />}{t('Reopen')}</button>}
        </div>
      )}
      {notes.length > 0 && (
        <ul className="mt-3 space-y-2 border-t border-a-line pt-3">
          {notes.map(n => <li key={n.id} className="text-sm"><span className="whitespace-pre-wrap break-words text-a-ink-2" dir="auto">{n.text}</span><span className="block text-xs text-a-faint">{fmtWhen(n.at)}</span></li>)}
        </ul>
      )}
      <form className="mt-3 flex flex-col gap-2 sm:flex-row" onSubmit={e => { e.preventDefault(); if (text.trim()) run('note', async () => { if (await onNote(text)) setText(''); }); }}>
        <label className="sr-only" htmlFor={`note-${task.id}`}>{t('Add a note')}</label>
        <textarea id={`note-${task.id}`} className={`${input} min-h-11 flex-1`} rows={1} maxLength={1000} value={text} onChange={e => setText(e.target.value)} placeholder={t('Add a note for the owner (what you did, what is needed)…')} />
        <button type="submit" className={`${btnGhost} sm:self-start`} disabled={!text.trim() || !!busy}>{busy === 'note' ? <Loader2 size={14} className="animate-spin" /> : <MessageSquarePlus size={14} />}{t('Add note')}</button>
      </form>
    </li>
  );
};

/**
 * Dashboard → Team → My work (a staff login linked to a team member): only their own tasks, without pay. They change
 * the status and add notes; the owner sees both on Assignments and in the audit log.
 */
export const MyWorkPage = ({ flash }: { flash: (k: 'ok' | 'err', t: string) => void }) => {
  const t = useT();
  const [d, setD] = useState<Data | null>(null);
  const [tab, setTab] = useState<'open' | 'done' | 'all'>('open');
  const load = useCallback(() => adminApi<Data>('usr_my_work').then(setD).catch(e => flash('err', e.message)), [flash]);
  useEffect(() => { load(); }, [load]);
  const today = localToday();
  const isOpen = (x: Task) => x.status === 'assigned' || x.status === 'in_progress';
  const list = useMemo(() => (d?.tasks || []).filter(x => tab === 'all' || (tab === 'open' ? isOpen(x) : x.status === 'done'))
    .sort((a, b) => (a.due || '9999').localeCompare(b.due || '9999') || b.createdAt.localeCompare(a.createdAt)), [d, tab]);

  const status = async (id: string, s: AssignmentStatus) => {
    try { await adminApi('usr_my_status', { id, status: s }); flash('ok', t('Saved.')); await load(); } catch (x: any) { flash('err', x.message); }
  };
  const note = async (id: string, text: string) => {
    try { await adminApi('usr_my_note', { id, text }); flash('ok', t('Note added.')); await load(); return true; } catch (x: any) { flash('err', x.message); return false; }
  };

  if (!d) return <div className="flex justify-center py-24"><Loader2 className="animate-spin text-fuchsia-400" /></div>;
  const open = d.tasks.filter(isOpen).length;
  const overdue = d.tasks.filter(x => isOpen(x) && x.due && x.due < today).length;
  const done = d.tasks.filter(x => x.status === 'done').length;
  return (
    <div className="mx-auto max-w-4xl">
      <PageHead title={t('My work')} sub={t('The tasks given to you. Mark them as you go and leave a note when something is needed.')} />
      {!d.member ? <Empty>{t('Your login is not linked to a team member yet. Ask the owner to link it in Users & roles.')}</Empty> : <>
        <div className="mb-5 flex items-center gap-3">
          <Avatar name={d.member.name} photo={d.member.photo} size={44} />
          <p className="font-semibold text-a-ink" dir="auto">{d.member.name}</p>
        </div>
        <div className="mb-5 grid grid-cols-3 gap-3">
          <Stat icon={<ClipboardList size={17} />} label={t('Still to do')} value={open} />
          <Stat icon={<CalendarDays size={17} />} label={t('Overdue')} value={overdue} accent="rose" alert={overdue > 0} />
          <Stat icon={<Check size={17} />} label={t('Done')} value={done} accent="green" />
        </div>
        <div className="mb-4"><Tabs label={t('Filter tasks')} value={tab} onChange={k => setTab(k as typeof tab)} items={[{ id: 'open', label: t('Still to do'), count: open, alert: overdue > 0 }, { id: 'done', label: t('Done'), count: done }, { id: 'all', label: t('All'), count: d.tasks.length }]} /></div>
        {!list.length ? <Empty>{tab === 'open' ? t('Nothing open. Well done!') : t('No tasks here.')}</Empty> : (
          <ul className="space-y-3">
            {list.map(x => <TaskCard key={x.id} task={x} today={today} notes={d.notes.filter(n => n.assignmentId === x.id)} onStatus={s => status(x.id, s)} onNote={text => note(x.id, text)} />)}
          </ul>
        )}
      </>}
    </div>
  );
};
