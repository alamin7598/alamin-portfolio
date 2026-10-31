import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Loader2, Mail, MessageCircle, Plus, Search, Trash2, X } from 'lucide-react';
import { adminApi } from './api';
import { Card, Empty, Field, PageHead, Pill, btnGhost, btnPrimary, input } from './ui';
import type { Student, StudentStatus } from '../../shared/appointments';

type Flash = (k: 'ok' | 'err', t: string) => void;

const STATUS: { id: StudentStatus; label: string; tone: 'slate' | 'amber' | 'green' | 'red' }[] = [
  { id: 'new', label: 'New (trial booked)', tone: 'amber' },
  { id: 'trial_done', label: 'Trial done', tone: 'slate' },
  { id: 'enrolled', label: 'Enrolled', tone: 'green' },
  { id: 'dropped', label: 'Dropped', tone: 'red' },
];
const statusOf = (s: StudentStatus) => STATUS.find(x => x.id === s) || STATUS[0];
const fmt = (iso: string) => (iso ? new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(iso)) : '—');
const day = (iso: string) => (iso ? iso.slice(0, 10) : '');
const blank = (): Partial<Student> => ({ name: '', email: '', phone: '', plan: '', status: 'enrolled', notes: '', startedAt: '' });

const Editor = ({ initial, plans, onClose, onSaved, flash }: { initial: Partial<Student>; plans: string[]; onClose: () => void; onSaved: () => void; flash: Flash }) => {
  const [s, setS] = useState(initial);
  const [busy, setBusy] = useState(false);
  const set = (patch: Partial<Student>) => setS(x => ({ ...x, ...patch }));
  const save = async () => {
    setBusy(true);
    try { await adminApi('student_save', { student: s }); flash('ok', 'Saved.'); onSaved(); } catch (e: any) { flash('err', e.message); } finally { setBusy(false); }
  };
  const del = async () => {
    if (!s.id || !confirm(`Remove ${s.name} from the list?`)) return;
    try { await adminApi('student_delete', { id: s.id }); flash('ok', 'Removed.'); onSaved(); } catch (e: any) { flash('err', e.message); }
  };
  return (
    <Card title={s.id ? `Edit ${s.name}` : 'Add student'} action={<button className="rounded p-1.5 text-slate-400 hover:bg-white/10" aria-label="Close" onClick={onClose}><X size={16} /></button>}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Name"><input className={input} value={s.name || ''} onChange={e => set({ name: e.target.value })} /></Field>
        <Field label="Status"><select className={input} value={s.status} onChange={e => set({ status: e.target.value as StudentStatus })}>{STATUS.map(x => <option key={x.id} value={x.id}>{x.label}</option>)}</select></Field>
        <Field label="Email"><input className={input} value={s.email || ''} onChange={e => set({ email: e.target.value })} /></Field>
        <Field label="Phone / WhatsApp"><input className={input} value={s.phone || ''} onChange={e => set({ phone: e.target.value })} /></Field>
        <Field label="Plan / course">
          <input className={input} list="student-plans" value={s.plan || ''} onChange={e => set({ plan: e.target.value })} />
          <datalist id="student-plans">{plans.map(p => <option key={p} value={p} />)}</datalist>
        </Field>
        <Field label="Classes started"><input type="date" className={input} value={day(s.startedAt || '')} onChange={e => set({ startedAt: e.target.value })} /></Field>
        <Field label="Notes (fees, timetable, progress)" className="sm:col-span-2"><textarea rows={3} className={input} value={s.notes || ''} onChange={e => set({ notes: e.target.value })} /></Field>
      </div>
      <div className="mt-4 flex flex-wrap gap-2">
        <button className={btnPrimary} disabled={busy} onClick={save}>{busy && <Loader2 size={14} className="animate-spin" />}Save</button>
        <button className={btnGhost} onClick={onClose}>Cancel</button>
        {s.id && <button className={`${btnGhost} ml-auto !text-red-300`} onClick={del}><Trash2 size={14} />Remove</button>}
      </div>
    </Card>
  );
};

/** Admissions pipeline: free-trial bookings land here automatically; move each student along as they enrol. */
export const StudentsPage = ({ flash, plans }: { flash: Flash; plans: string[] }) => {
  const [list, setList] = useState<Student[] | null>(null);
  const [tab, setTab] = useState<StudentStatus | 'all'>('all');
  const [q, setQ] = useState('');
  const [editing, setEditing] = useState<Partial<Student> | null>(null);
  const load = useCallback(() => adminApi<{ students: Student[] }>('students').then(r => setList(r.students)).catch(e => flash('err', e.message)), [flash]);
  useEffect(() => { load(); }, [load]);
  const count = (s: StudentStatus | 'all') => (list || []).filter(x => s === 'all' || x.status === s).length;
  const rows = useMemo(() => (list || []).filter(x => (tab === 'all' || x.status === tab) && (!q || `${x.name} ${x.email} ${x.phone} ${x.plan}`.toLowerCase().includes(q.toLowerCase()))), [list, tab, q]);
  const quick = async (st: Student, status: StudentStatus) => {
    try { await adminApi('student_save', { student: { ...st, status, startedAt: status === 'enrolled' && !st.startedAt ? new Date().toISOString() : st.startedAt } }); load(); } catch (e: any) { flash('err', e.message); }
  };

  return (
    <>
      <PageHead title="Students" sub="Everyone who books the free trial class appears here. Move them to Enrolled once the plan and payment are agreed."
        action={<button className={btnPrimary} onClick={() => setEditing(blank())}><Plus size={14} />Add student</button>} />
      <div className="space-y-6">
        {editing && <Editor initial={editing} plans={plans} flash={flash} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); load(); }} />}
        <Card>
          <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center">
            <div className="flex flex-wrap gap-1">
              {(['all', ...STATUS.map(x => x.id)] as const).map(t => (
                <button key={t} onClick={() => setTab(t)} className={`rounded-lg px-3 py-1.5 text-xs font-bold ${tab === t ? 'bg-fuchsia-500/20 text-fuchsia-200' : 'text-slate-400 hover:text-white'}`}>{t === 'all' ? 'All' : statusOf(t).label} ({count(t)})</button>
              ))}
            </div>
            <label className="relative sm:ml-auto sm:w-64"><Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" /><input className={`${input} !pl-9`} placeholder="Search students" value={q} onChange={e => setQ(e.target.value)} /></label>
          </div>
          {!list ? <Loader2 className="animate-spin text-fuchsia-400" /> : !rows.length ? <Empty>{list.length ? 'Nobody here.' : 'No students yet — free trial bookings will appear here automatically.'}</Empty> : (
            <ul className="divide-y divide-white/5">
              {rows.map(st => {
                const status = statusOf(st.status);
                const wa = st.phone.replace(/[^\d]/g, '');
                return (
                  <li key={st.id} className="flex flex-wrap items-center gap-3 py-3">
                    <button className="min-w-0 flex-1 text-left" onClick={() => setEditing(st)}>
                      <div className="truncate text-sm font-semibold text-white">{st.name}{st.plan && <span className="ml-2 text-xs font-normal text-fuchsia-300">{st.plan}</span>}</div>
                      <div className="mt-0.5 text-xs text-slate-500">{st.email || st.phone || '—'} · trial {fmt(st.trialAt)}{st.startedAt ? ` · started ${day(st.startedAt)}` : ''}</div>
                    </button>
                    <Pill tone={status.tone}>{status.label}</Pill>
                    {st.status === 'new' && <button className={btnGhost} onClick={() => quick(st, 'trial_done')}>Trial done</button>}
                    {st.status === 'trial_done' && <button className={btnPrimary} onClick={() => quick(st, 'enrolled')}>Enrol</button>}
                    {wa && <a className="rounded p-1.5 text-emerald-300 hover:bg-white/10" href={`https://wa.me/${wa}`} target="_blank" rel="noreferrer" aria-label="WhatsApp"><MessageCircle size={15} /></a>}
                    {st.email && <a className="rounded p-1.5 text-slate-300 hover:bg-white/10" href={`mailto:${st.email}`} aria-label="Email"><Mail size={15} /></a>}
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
