import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Loader2, Mail, MessageCircle, Plus, Search, Trash2, X } from 'lucide-react';
import { adminApi } from './api';
import { Card, Empty, Field, PageHead, Pill, btnGhost, btnPrimary, input } from './ui';
import { useT, type T, dateLocale } from './i18n';
import { takeIntent } from './leaveGuard';
import type { Student, StudentStatus } from '../../shared/appointments';

type Flash = (k: 'ok' | 'err', t: string) => void;

const STATUS: { id: StudentStatus; tone: 'slate' | 'amber' | 'green' | 'red' }[] = [
  { id: 'new', tone: 'amber' },
  { id: 'trial_done', tone: 'slate' },
  { id: 'enrolled', tone: 'green' },
  { id: 'dropped', tone: 'red' },
];
const statusOf = (s: StudentStatus) => STATUS.find(x => x.id === s) || STATUS[0];
/** Shown label for a stored status value (the value itself stays English in the database). */
const statusLabel = (t: T, s: StudentStatus) =>
  s === 'trial_done' ? t('Trial done') : s === 'enrolled' ? t('Enrolled') : s === 'dropped' ? t('Dropped') : t('New (trial booked)');
const fmt = (iso: string) => (iso ? new Intl.DateTimeFormat(dateLocale(), { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(iso)) : '—');
const day = (iso: string) => (iso ? iso.slice(0, 10) : '');
const blank = (): Partial<Student> => ({ name: '', email: '', phone: '', plan: '', status: 'enrolled', notes: '', startedAt: '' });

const Editor = ({ initial, plans, onClose, onSaved, flash }: { initial: Partial<Student>; plans: string[]; onClose: () => void; onSaved: () => void; flash: Flash }) => {
  const t = useT();
  const [s, setS] = useState(initial);
  const [busy, setBusy] = useState(false);
  const set = (patch: Partial<Student>) => setS(x => ({ ...x, ...patch }));
  const save = async () => {
    setBusy(true);
    try { await adminApi('student_save', { student: s }); flash('ok', t('Saved.')); onSaved(); } catch (e: any) { flash('err', e.message); } finally { setBusy(false); }
  };
  const del = async () => {
    if (!s.id || !confirm(t('Remove {name} from the list?', { name: s.name || '' }))) return;
    try { await adminApi('student_delete', { id: s.id }); flash('ok', t('Removed.')); onSaved(); } catch (e: any) { flash('err', e.message); }
  };
  return (
    <Card title={s.id ? t('Edit {name}', { name: s.name || '' }) : t('Add student')} action={<button className="rounded p-1.5 text-a-muted hover:bg-a-hover" aria-label={t('Close')} onClick={onClose}><X size={16} /></button>}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t('Name')}><input className={input} value={s.name || ''} onChange={e => set({ name: e.target.value })} /></Field>
        <Field label={t('Status')}><select className={input} value={s.status} onChange={e => set({ status: e.target.value as StudentStatus })}>{STATUS.map(x => <option key={x.id} value={x.id}>{statusLabel(t, x.id)}</option>)}</select></Field>
        <Field label={t('Email')}><input className={input} value={s.email || ''} onChange={e => set({ email: e.target.value })} /></Field>
        <Field label={t('Phone / WhatsApp')}><input className={input} value={s.phone || ''} onChange={e => set({ phone: e.target.value })} /></Field>
        <Field label={t('Plan / course')}>
          <input className={input} list="student-plans" value={s.plan || ''} onChange={e => set({ plan: e.target.value })} />
          <datalist id="student-plans">{plans.map(p => <option key={p} value={p} />)}</datalist>
        </Field>
        <Field label={t('Classes started')}><input type="date" className={input} value={day(s.startedAt || '')} onChange={e => set({ startedAt: e.target.value })} /></Field>
        <Field label={t('Notes (fees, timetable, progress)')} className="sm:col-span-2"><textarea rows={3} className={input} value={s.notes || ''} onChange={e => set({ notes: e.target.value })} /></Field>
      </div>
      <div className="mt-4 flex flex-wrap gap-2">
        <button className={btnPrimary} disabled={busy} onClick={save}>{busy && <Loader2 size={14} className="animate-spin" />}{t('Save')}</button>
        <button className={btnGhost} onClick={onClose}>{t('Cancel')}</button>
        {s.id && <button className={`${btnGhost} ml-auto !text-red-300`} onClick={del}><Trash2 size={14} />{t('Remove')}</button>}
      </div>
    </Card>
  );
};

/** Admissions pipeline: free-trial bookings land here automatically; move each student along as they enrol. */
export const StudentsPage = ({ flash, plans }: { flash: Flash; plans: string[] }) => {
  const t = useT();
  const [list, setList] = useState<Student[] | null>(null);
  const [tab, setTab] = useState<StudentStatus | 'all'>('all');
  const [q, setQ] = useState('');
  const [editing, setEditing] = useState<Partial<Student> | null>(() => (takeIntent('new-student') ? blank() : null));
  const load = useCallback(() => adminApi<{ students: Student[] }>('students').then(r => setList(r.students)).catch(e => flash('err', e.message)), [flash]);
  useEffect(() => { load(); }, [load]);
  const count = (s: StudentStatus | 'all') => (list || []).filter(x => s === 'all' || x.status === s).length;
  const rows = useMemo(() => (list || []).filter(x => (tab === 'all' || x.status === tab) && (!q || `${x.name} ${x.email} ${x.phone} ${x.plan}`.toLowerCase().includes(q.toLowerCase()))), [list, tab, q]);
  const quick = async (st: Student, status: StudentStatus) => {
    try { await adminApi('student_save', { student: { ...st, status, startedAt: status === 'enrolled' && !st.startedAt ? new Date().toISOString() : st.startedAt } }); load(); } catch (e: any) { flash('err', e.message); }
  };

  return (
    <>
      <PageHead title={t('Students')} sub={t('Everyone who books the free trial class appears here. Move them to Enrolled once the plan and payment are agreed.')}
        action={<button className={btnPrimary} onClick={() => setEditing(blank())}><Plus size={14} />{t('Add student')}</button>} />
      <div className="space-y-6">
        {editing && <Editor initial={editing} plans={plans} flash={flash} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); load(); }} />}
        <Card>
          <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center">
            <div className="flex flex-wrap gap-1">
              {(['all', ...STATUS.map(x => x.id)] as const).map(s => (
                <button key={s} onClick={() => setTab(s)} className={`rounded-lg px-3 py-1.5 text-xs font-bold ${tab === s ? 'bg-fuchsia-500/20 text-fuchsia-200' : 'text-a-muted hover:text-a-ink'}`}>{s === 'all' ? t('All') : statusLabel(t, s)} ({count(s)})</button>
              ))}
            </div>
            <label className="relative sm:ml-auto sm:w-64"><Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-a-faint" /><input className={`${input} !pl-9`} placeholder={t('Search students')} value={q} onChange={e => setQ(e.target.value)} /></label>
          </div>
          {!list ? <Loader2 className="animate-spin text-fuchsia-400" /> : !rows.length ? <Empty>{list.length ? t('Nobody here.') : t('No students yet — free trial bookings will appear here automatically.')}</Empty> : (
            <ul className="divide-y divide-a-line">
              {rows.map(st => {
                const status = statusOf(st.status);
                const wa = st.phone.replace(/[^\d]/g, '');
                return (
                  <li key={st.id} className="flex flex-wrap items-center gap-3 py-3">
                    <button className="min-w-0 flex-1 text-left" onClick={() => setEditing(st)}>
                      <div className="truncate text-sm font-semibold text-a-ink">{st.name}{st.plan && <span className="ml-2 text-xs font-normal text-fuchsia-300">{st.plan}</span>}</div>
                      <div className="mt-0.5 text-xs text-a-faint">{st.email || st.phone || '—'} · {t('trial {date}', { date: fmt(st.trialAt) })}{st.startedAt ? ` · ${t('started {date}', { date: day(st.startedAt) })}` : ''}</div>
                    </button>
                    <Pill tone={status.tone}>{statusLabel(t, st.status)}</Pill>
                    {st.status === 'new' && <button className={btnGhost} onClick={() => quick(st, 'trial_done')}>{t('Trial done')}</button>}
                    {st.status === 'trial_done' && <button className={btnPrimary} onClick={() => quick(st, 'enrolled')}>{t('Enrol')}</button>}
                    {wa && <a className="rounded p-1.5 text-emerald-300 hover:bg-a-hover" href={`https://wa.me/${wa}`} target="_blank" rel="noreferrer" aria-label="WhatsApp"><MessageCircle size={15} /></a>}
                    {st.email && <a className="rounded p-1.5 text-a-ink-2 hover:bg-a-hover" href={`mailto:${st.email}`} aria-label={t('Email')}><Mail size={15} /></a>}
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
      </div>
    </>
  );
};
