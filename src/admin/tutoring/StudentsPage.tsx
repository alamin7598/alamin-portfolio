import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Award, CalendarClock, GraduationCap, Inbox, Loader2, Plus, Search, Trash2, UserMinus, Users, Wallet } from 'lucide-react';
import { adminApi } from '../api';
import { Card, Empty, Field, PageHead, Pill, Stat, btnGhost, btnPrimary, input } from '../ui';
import { useT } from '../i18n';
import { takeIntent } from '../leaveGuard';
import { MoneyInput } from '../billing/shared';
import { currencyOf } from '../../../shared/billing';
import { featureOn } from '../../../shared/features';
import type { Student } from '../../../shared/appointments';
import { STUDENT_STATES, studentState, summarize, type AttMark, type StudentSchedule, type StudentState, type TutoringSettings } from '../../../shared/tutoring';
import { CURRENCIES, Chips, ContactButtons, Modal, dayNames, fmtDay, money, monthLabel, plansOf, shortDay, studentStateLabel, type PageProps } from './shared';
import { CertificatesPanel } from './certificates';
import { StudentPortalBox } from '../portal/PortalAccess';

/** Weekly classes: days + start time + length + meeting link (the owner's timezone). */
export const ScheduleEditor = ({ value, onChange }: { value?: StudentSchedule; onChange: (v: StudentSchedule | undefined) => void }) => {
  const t = useT();
  const v: StudentSchedule = value || { slots: [], duration: 45, link: '' };
  const names = dayNames(t);
  const has = (d: number) => v.slots.find(s => s.day === d);
  const time = v.slots[0]?.time || '17:00';
  const toggle = (d: number) => {
    const slots = has(d) ? v.slots.filter(s => s.day !== d) : [...v.slots, { day: d, time }].sort((a, b) => a.day - b.day);
    onChange({ ...v, slots });
  };
  return (
    <div className="rounded-xl border border-a-line p-4">
      <div className="mb-2 flex items-center gap-2 text-sm font-semibold text-a-ink-2"><CalendarClock size={15} />{t('Regular classes')}</div>
      <div className="flex flex-wrap gap-1.5" role="group" aria-label={t('Class days')}>
        {names.map((n, d) => (
          <button key={d} type="button" aria-pressed={!!has(d)} title={n} onClick={() => toggle(d)}
            className={`h-9 min-w-12 rounded-lg px-2 text-xs font-bold transition ${has(d) ? 'bg-gradient-to-r from-purple-600 to-fuchsia-600 text-white' : 'bg-a-soft text-a-muted hover:text-a-ink'}`}>{shortDay(d)}</button>
        ))}
      </div>
      {v.slots.length > 0 && (
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          {v.slots.map(s => (
            <label key={s.day} className="flex items-center gap-2 text-sm text-a-ink-2"><span className="w-24 shrink-0">{names[s.day]}</span>
              <input type="time" className={`${input} !w-36`} value={s.time} onChange={e => onChange({ ...v, slots: v.slots.map(x => (x.day === s.day ? { ...x, time: e.target.value } : x)) })} /></label>
          ))}
        </div>
      )}
      <div className="mt-3 grid gap-3 sm:grid-cols-[10rem_1fr]">
        <Field label={t('Length (minutes)')}><input type="number" min={10} max={240} className={input} value={v.duration} onChange={e => onChange({ ...v, duration: Number(e.target.value) })} /></Field>
        <Field label={t('Meeting link')}><input className={input} placeholder="https://meet.google.com/…" value={v.link} onChange={e => onChange({ ...v, link: e.target.value })} /></Field>
      </div>
    </div>
  );
};

const blank = (s: TutoringSettings | null): Partial<Student> => ({ name: '', email: '', phone: '', plan: '', status: 'active', notes: '', startedAt: new Date().toISOString(), currency: s?.currency || 'BDT', feeDay: s?.feeDay || 5 });
const day = (iso?: string) => (iso ? iso.slice(0, 10) : '');

const Editor = ({ initial, doc, settings, onClose, onSaved, flash }: { initial: Partial<Student>; doc?: PageProps['doc']; settings: TutoringSettings | null; onClose: () => void; onSaved: () => void; flash: PageProps['flash'] }) => {
  const t = useT();
  const [s, setS] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [att, setAtt] = useState<AttMark[] | null>(null);
  const plans = doc ? plansOf(doc) : [];
  const set = (patch: Partial<Student>) => setS(x => ({ ...x, ...patch }));
  const cur = s.currency || settings?.currency || 'BDT';
  const month = new Date().toISOString().slice(0, 7);
  useEffect(() => {
    if (!s.id || !doc || !featureOn(doc.settings, 'tutoring.attendance')) return;
    adminApi<{ marks: AttMark[] }>('tut_attendance_summary', undefined, `&month=${month}`).then(r => setAtt(r.marks.filter(m => m.personId === s.id))).catch(() => setAtt([]));
  }, [s.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const save = async () => {
    setBusy(true);
    try { await adminApi('student_save', { student: { ...s, fee: s.fee || 0 } }); flash('ok', t('Saved.')); onSaved(); } catch (e: any) { flash('err', e.message); } finally { setBusy(false); }
  };
  const del = async () => {
    if (!s.id || !confirm(t('Remove {name} from the list?', { name: s.name || '' }))) return;
    try { await adminApi('student_delete', { id: s.id }); flash('ok', t('Removed.')); onSaved(); } catch (e: any) { flash('err', e.message); }
  };
  const state = s.id ? studentState(s as Student) : 'active';
  const sum = att ? summarize(att) : null;
  return (
    <Modal title={s.id ? t('Edit {name}', { name: s.name || '' }) : t('Add student')} onClose={onClose} wide>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t('Name')}><input className={input} value={s.name || ''} onChange={e => set({ name: e.target.value })} /></Field>
        <Field label={t('Status')}>
          <select className={input} value={state === 'prospect' ? '' : state} onChange={e => set({ status: e.target.value as StudentState })}>
            {state === 'prospect' && <option value="">{t('Not enrolled yet')}</option>}
            {STUDENT_STATES.map(x => <option key={x} value={x}>{studentStateLabel(t, x)}</option>)}
          </select>
        </Field>
        <Field label={t('Phone / WhatsApp')}><input className={input} inputMode="tel" value={s.phone || ''} onChange={e => set({ phone: e.target.value })} /></Field>
        <Field label={t('Email')}><input className={input} type="email" value={s.email || ''} onChange={e => set({ email: e.target.value })} /></Field>
        <Field label={t('Parent / guardian')} hint={t('Receipts and monthly reports are addressed to them.')}><input className={input} value={s.guardian || ''} onChange={e => set({ guardian: e.target.value })} /></Field>
        <Field label={t('Plan / course')}>
          <input className={input} list="student-plans" value={s.plan || ''} onChange={e => { const p = plans.find(x => x.name === e.target.value); set({ plan: e.target.value, ...(p?.price && !s.fee ? { fee: p.price * 100 } : {}) }); }} />
          <datalist id="student-plans">{plans.map(p => <option key={p.name} value={p.name} />)}</datalist>
        </Field>
        <div className="grid grid-cols-[1fr_7rem] gap-2">
          <Field label={t('Monthly fee')} hint={t('Empty = no monthly fee.')}><MoneyInput value={s.fee || undefined} currency={currencyOf(cur)} onChange={fee => set({ fee })} /></Field>
          <Field label={t('Currency')}><select className={input} value={cur} onChange={e => set({ currency: e.target.value })}>{CURRENCIES.map(c => <option key={c}>{c}</option>)}</select></Field>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <Field label={t('Fee day')}><input type="number" min={1} max={28} className={input} value={s.feeDay || settings?.feeDay || 5} onChange={e => set({ feeDay: Number(e.target.value) })} /></Field>
          <Field label={t('Classes started')}><input type="date" className={input} value={day(s.startedAt)} onChange={e => set({ startedAt: e.target.value })} /></Field>
        </div>
        <div className="sm:col-span-2"><ScheduleEditor value={s.schedule} onChange={schedule => set({ schedule })} /></div>
        <Field label={t('Notes (fees, timetable, progress)')} className="sm:col-span-2"><textarea rows={3} className={input} value={s.notes || ''} onChange={e => set({ notes: e.target.value })} /></Field>
      </div>
      {sum && sum.total > 0 && (
        <div className="mt-4 rounded-xl border border-a-line p-3 text-sm text-a-ink-2">
          <b>{t('Attendance')} · {monthLabel(month)}:</b> {t('{p} present, {l} late, {a} absent, {e} excused', { p: sum.present, l: sum.late, a: sum.absent, e: sum.excused })} · <b>{sum.rate}%</b>
        </div>
      )}
      {s.id && doc && featureOn(doc.settings, 'tutoring.certificates') && (
        <div className="mt-4"><CertificatesPanel student={s as Student} flash={flash} plans={plans.map(p => p.name)} /></div>
      )}
      <StudentPortalBox student={s} doc={doc} flash={flash} />
      <div className="mt-5 flex flex-wrap gap-2">
        <button className={btnPrimary} disabled={busy} onClick={save}>{busy && <Loader2 size={14} className="animate-spin" />}{t('Save')}</button>
        <button className={btnGhost} onClick={onClose}>{t('Cancel')}</button>
        {s.id && <button className={`${btnGhost} ms-auto !text-rose-500`} onClick={del}><Trash2 size={14} />{t('Remove')}</button>}
      </div>
    </Modal>
  );
};

type Tab = StudentState | 'prospect' | 'all';

/**
 * Tutoring → Students (PageId 'students'): enrolled students with their status (active, paused, left), plan, monthly
 * fee, fee day and weekly classes. New students come from Enquiries ("Enroll student") or are added here.
 */
export const StudentsPage = ({ flash, doc, go }: { flash: PageProps['flash']; doc?: PageProps['doc']; go?: (page: string) => void; plans?: string[] }) => {
  const t = useT();
  const [list, setList] = useState<Student[] | null>(null);
  const [settings, setSettings] = useState<TutoringSettings | null>(null);
  const [tab, setTab] = useState<Tab>('active');
  const [q, setQ] = useState('');
  const [editing, setEditing] = useState<Partial<Student> | null>(null);
  const load = useCallback(() => adminApi<{ students: Student[] }>('students').then(r => setList(r.students)).catch(e => flash('err', e.message)), [flash]);
  useEffect(() => {
    load();
    adminApi<{ settings: TutoringSettings }>('tut_settings').then(r => { setSettings(r.settings); if (takeIntent('new-student')) setEditing(blank(r.settings)); }).catch(() => undefined);
  }, [load]);
  const stateOf = (s: Student) => studentState(s);
  const count = (x: Tab) => (list || []).filter(s => x === 'all' || stateOf(s) === x).length;
  const rows = useMemo(() => (list || []).filter(s => tab === 'all' || stateOf(s) === tab)
    .filter(s => !q || `${s.name} ${s.email} ${s.phone} ${s.plan} ${s.guardian || ''}`.toLowerCase().includes(q.toLowerCase())), [list, tab, q]);
  const names = dayNames(t);
  const active = (list || []).filter(s => stateOf(s) === 'active');
  const monthly: Record<string, number> = {};
  for (const s of active) if (s.fee) monthly[s.currency || settings?.currency || 'BDT'] = (monthly[s.currency || settings?.currency || 'BDT'] || 0) + s.fee;
  const weekly = active.reduce((n, s) => n + (s.schedule?.slots.length || 0), 0);
  const toEnquiry = async (s: Student) => {
    try { await adminApi('tut_student_to_enquiry', { id: s.id }); flash('ok', t('{name} moved to Enquiries.', { name: s.name })); load(); } catch (e: any) { flash('err', e.message); }
  };
  const enquiriesOn = !doc || featureOn(doc.settings, 'tutoring.enquiries');

  return (
    <>
      <PageHead title={t('Students')} sub={t('Enrolled students: status, plan, monthly fee, fee day and weekly classes. New students come from Enquiries with “Enroll student”.')}
        action={<button className={btnPrimary} onClick={() => setEditing(blank(settings))}><Plus size={14} />{t('Add student')}</button>} />
      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat icon={<Users size={17} />} label={t('Active students')} value={active.length} accent="purple" onClick={() => setTab('active')} />
        <Stat icon={<Wallet size={17} />} label={t('Monthly fees')} value={Object.entries(monthly).map(([c, v]) => money(v, c)).join(' · ') || '—'} sub={t('from active students')} accent="green" />
        <Stat icon={<CalendarClock size={17} />} label={t('Classes a week')} value={weekly} accent="sky" />
        <Stat icon={<UserMinus size={17} />} label={t('Paused or left')} value={count('paused') + count('left')} accent="amber" />
      </div>
      {count('prospect') > 0 && enquiriesOn && (
        <Card className="mb-6" title={<span className="flex items-center gap-2"><Inbox size={17} />{t('Not enrolled yet')} <Pill tone="amber">{count('prospect')}</Pill></span>}
          hint={t('These came from free trial bookings before Enquiries existed. Move them to Enquiries, or set their status to Active if they are studying.')}>
          <div className="flex flex-wrap gap-2">
            <button className={btnGhost} onClick={() => setTab('prospect')}>{t('Show them')}</button>
            <button className={btnPrimary} onClick={async () => { for (const s of (list || []).filter(x => stateOf(x) === 'prospect')) await adminApi('tut_student_to_enquiry', { id: s.id }).catch(() => undefined); flash('ok', t('Moved to Enquiries.')); load(); }}><Inbox size={14} />{t('Move all to Enquiries')}</button>
          </div>
        </Card>
      )}
      <Card>
        <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-center">
          <Chips<Tab> value={tab} onChange={setTab} items={[...STUDENT_STATES.map(s => ({ id: s as Tab, label: studentStateLabel(t, s), n: count(s) })), ...(count('prospect') ? [{ id: 'prospect' as Tab, label: studentStateLabel(t, 'prospect'), n: count('prospect') }] : []), { id: 'all', label: t('All'), n: count('all') }]} />
          <label className="relative lg:ms-auto lg:w-64"><Search size={14} className="absolute start-3 top-1/2 -translate-y-1/2 text-a-faint" /><input className={`${input} !ps-9`} placeholder={t('Search students')} value={q} onChange={e => setQ(e.target.value)} /></label>
        </div>
        {!list ? <div className="flex justify-center py-10"><Loader2 className="animate-spin text-fuchsia-500" /></div>
          : !rows.length ? <Empty>{list.length ? t('Nobody here.') : t('No students yet. Enroll them from Enquiries, or add one here.')}</Empty> : (
            <ul className="divide-y divide-a-line">
              {rows.map(st => {
                const state = stateOf(st);
                return (
                  <li key={st.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 py-3.5">
                    <button className="min-w-0 flex-1 text-start" onClick={() => setEditing(st)}>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="truncate text-sm font-semibold text-a-ink">{st.name}</span>
                        {st.plan && <span className="text-xs font-semibold text-fuchsia-600">{st.plan}</span>}
                        {st.guardian && <span className="text-xs text-a-faint">({t('guardian')}: {st.guardian})</span>}
                      </div>
                      <div className="mt-0.5 text-xs text-a-faint">
                        {[st.phone || st.email,
                          st.fee ? `${money(st.fee, st.currency || settings?.currency || 'BDT')} · ${t('fee day {n}', { n: st.feeDay || settings?.feeDay || 5 })}` : '',
                          st.schedule?.slots.length ? st.schedule.slots.map(x => `${names[x.day].slice(0, 3)} ${x.time}`).join(', ') : '',
                          st.startedAt ? t('since {date}', { date: fmtDay(st.startedAt) }) : ''].filter(Boolean).join(' · ')}
                      </div>
                    </button>
                    <Pill tone={state === 'active' ? 'green' : state === 'paused' ? 'amber' : state === 'left' ? 'red' : 'slate'}>{studentStateLabel(t, state)}</Pill>
                    {state === 'prospect' && enquiriesOn && <button className={btnGhost} onClick={() => toEnquiry(st)}><Inbox size={14} />{t('Move to Enquiries')}</button>}
                    {state !== 'prospect' && go && doc && featureOn(doc.settings, 'tutoring.fees') && st.fee ? <button className="grid h-9 w-9 place-items-center rounded-lg text-emerald-600 hover:bg-a-hover" title={t('Fees')} aria-label={t('Fees')} onClick={() => go('fees')}><Wallet size={15} /></button> : null}
                    <ContactButtons phone={st.phone} email={st.email} />
                    <button className="grid h-9 w-9 place-items-center rounded-lg text-amber-600 hover:bg-a-hover" title={t('Certificates')} aria-label={t('Certificates')} onClick={() => setEditing(st)} hidden={!doc || !featureOn(doc.settings, 'tutoring.certificates')}><Award size={15} /></button>
                    <button className="grid h-9 w-9 place-items-center rounded-lg text-a-muted hover:bg-a-hover" title={t('Edit')} aria-label={t('Edit')} onClick={() => setEditing(st)}><GraduationCap size={15} /></button>
                  </li>
                );
              })}
            </ul>
          )}
      </Card>
      {editing && <Editor initial={editing} doc={doc} settings={settings} flash={flash} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); load(); }} />}
    </>
  );
};
