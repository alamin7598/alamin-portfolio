import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { CalendarCheck, CheckCheck, ChevronLeft, ChevronRight, ClipboardCheck, GraduationCap, Loader2, Mail, MessageCircle, Plus, Presentation, TrendingUp, Users } from 'lucide-react';
import { adminApi } from '../api';
import { Card, Empty, PageHead, Stat, btnGhost, btnPrimary, input } from '../ui';
import { useT } from '../i18n';
import type { Student } from '../../../shared/appointments';
import {
  ATT_STATUSES, addDays, addMonths, attKey, localDate, localTime, studentState, summarize, weekday,
  type AttKind, type AttMark, type AttStatus, type AttSummary, type L3, type StudentSchedule, type TutoringSettings,
} from '../../../shared/tutoring';
import { ATT_STYLE, Chips, attLabel, fmtDay, monthLabel, tx3, waLink, type PageProps } from './shared';

type Week = {
  days: string[]; tz: string; today: string;
  students: { id: string; name: string; plan: string; phone: string; schedule: StudentSchedule }[];
  bookings: { id: string; name: string; title: L3; start: string; end: string; status: string }[];
  sessions: { programId: string; title: L3; sessionId: string; start: string; minutes: number; regs: number }[];
};
type Row = { kind: AttKind; ref: string; session: string; personId: string; name: string; time: string; what: string; makeup?: boolean };

const MarkButtons = ({ value, onPick, busy }: { value?: AttStatus; onPick: (s: AttStatus | '') => void; busy: boolean }) => {
  const t = useT();
  return (
    <div className="flex flex-wrap gap-1" role="group" aria-label={t('Attendance')}>
      {ATT_STATUSES.map(s => (
        <button key={s} disabled={busy} aria-pressed={value === s} onClick={() => onPick(value === s ? '' : s)}
          className={`h-8 rounded-lg px-2.5 text-xs font-bold transition ${value === s ? ATT_STYLE[s] : 'bg-a-soft text-a-muted hover:text-a-ink'}`}>{attLabel(t, s)}</button>
      ))}
    </div>
  );
};

/** One day's classes to mark: the students scheduled that weekday, booked classes, make-up classes added by hand. */
const MarkDay = ({ flash, go, settings }: { flash: PageProps['flash']; go?: PageProps['go']; settings: TutoringSettings | null }) => {
  const t = useT();
  const [date, setDate] = useState('');
  const [week, setWeek] = useState<Week | null>(null);
  const [marks, setMarks] = useState<AttMark[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [extra, setExtra] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const day = date || week?.today || '';
  const load = useCallback(async () => {
    try {
      const w = await adminApi<Week>('tut_schedule', undefined, date ? `&date=${date}` : '');
      setWeek(w);
      const d = date || w.today;
      const m = await adminApi<{ marks: AttMark[] }>('tut_attendance', undefined, `&from=${d}&to=${d}`);
      setMarks(m.marks);
    } catch (e: any) { flash('err', e.message); }
  }, [date, flash]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => { adminApi<{ students: Student[] }>('students').then(r => setStudents(r.students.filter(s => studentState(s) === 'active'))).catch(() => undefined); }, []);
  useEffect(() => setExtra([]), [date]);
  const rows = useMemo<Row[]>(() => {
    if (!week || !day) return [];
    const out: Row[] = [];
    for (const st of week.students) for (const s of st.schedule.slots) if (s.day === weekday(day)) out.push({ kind: 'class', ref: st.id, session: day, personId: st.id, name: st.name, time: s.time, what: st.plan || t('Regular class') });
    for (const b of week.bookings) if (localDate(Date.parse(b.start), week.tz) === day) out.push({ kind: 'booking', ref: b.id, session: '', personId: b.id, name: b.name, time: localTime(Date.parse(b.start), week.tz), what: tx3(b.title, t.lang) });
    // Marked before for someone not scheduled today (a make-up class), plus the ones added now
    for (const m of marks) if (m.kind === 'class' && m.date === day && !out.some(r => r.personId === m.personId && r.kind === 'class')) out.push({ kind: 'class', ref: m.ref, session: day, personId: m.personId, name: m.personName, time: '', what: t('Make-up class'), makeup: true });
    for (const id of extra) { const st = students.find(s => s.id === id); if (st && !out.some(r => r.personId === id && r.kind === 'class')) out.push({ kind: 'class', ref: id, session: day, personId: id, name: st.name, time: '', what: t('Make-up class'), makeup: true }); }
    return out.sort((a, b) => (a.time || '99').localeCompare(b.time || '99'));
  }, [week, day, marks, extra, students, t]);
  const mk = new Map(marks.map(m => [attKey(m), m]));
  const save = async (list: { r: Row; status: AttStatus | '' }[]) => {
    setBusy(true);
    try {
      await adminApi('tut_attendance_save', { marks: list.map(({ r, status }) => ({ kind: r.kind, ref: r.ref, session: r.session, date: day, personId: r.personId, personName: r.name, status, makeup: r.makeup })) });
      const m = await adminApi<{ marks: AttMark[] }>('tut_attendance', undefined, `&from=${day}&to=${day}`);
      setMarks(m.marks);
    } catch (e: any) { flash('err', e.message); } finally { setBusy(false); }
  };
  const sessions = week ? week.sessions.filter(s => localDate(Date.parse(s.start), week.tz) === day) : [];
  if (!week) return <div className="flex justify-center py-16"><Loader2 className="animate-spin text-fuchsia-500" /></div>;
  const unmarked = rows.filter(r => !mk.has(attKey(r)));
  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <button className={btnGhost} onClick={() => setDate(addDays(day, -1))} aria-label={t('Previous day')}><ChevronLeft size={15} className="rtl:rotate-180" /></button>
        <input type="date" className={`${input} !w-44`} value={day} onChange={e => setDate(e.target.value)} aria-label={t('Date')} />
        <button className={btnGhost} onClick={() => setDate(addDays(day, 1))} aria-label={t('Next day')}><ChevronRight size={15} className="rtl:rotate-180" /></button>
        <button className={btnGhost} onClick={() => setDate('')}>{t('Today')}</button>
        <button className={btnPrimary} disabled={busy || !unmarked.length} onClick={() => save(unmarked.map(r => ({ r, status: 'present' })))}><CheckCheck size={14} />{t('Everyone else present')}</button>
        {busy && <Loader2 size={16} className="animate-spin text-fuchsia-500" />}
      </div>
      <p className="mb-3 text-sm font-semibold text-a-ink">{fmtDay(day)}</p>
      {!rows.length && !sessions.length ? <Empty>{t('No classes on this day. Students’ regular days are set in Students → edit.')}</Empty> : (
        <ul className="divide-y divide-a-line">
          {rows.map(r => (
            <li key={`${r.kind}${r.personId}`} className="flex flex-wrap items-center gap-x-3 gap-y-2 py-3">
              <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl ${r.kind === 'booking' ? 'bg-sky-500/10 text-sky-600' : 'bg-purple-500/10 text-purple-600'}`}>{r.kind === 'booking' ? <CalendarCheck size={16} /> : <GraduationCap size={16} />}</span>
              <div className="min-w-0 flex-1"><div className="truncate text-sm font-semibold text-a-ink">{r.name}</div><div className="text-xs text-a-faint">{[r.time, r.what].filter(Boolean).join(' · ')}</div></div>
              <MarkButtons value={mk.get(attKey(r))?.status} busy={busy} onPick={s => save([{ r, status: s }])} />
            </li>
          ))}
          {sessions.map(s => (
            <li key={s.sessionId} className="flex flex-wrap items-center gap-3 py-3">
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-fuchsia-500/10 text-fuchsia-600"><Presentation size={16} /></span>
              <div className="min-w-0 flex-1"><div className="truncate text-sm font-semibold text-a-ink">{tx3(s.title, t.lang)}</div><div className="text-xs text-a-faint">{localTime(Date.parse(s.start), week.tz)} · {t('{n} registered', { n: s.regs })}</div></div>
              {go && <button className={btnGhost} onClick={() => go('programs')}>{t('Mark in the program')}</button>}
            </li>
          ))}
        </ul>
      )}
      {settings?.attendance.makeup !== false && students.length > 0 && (
        <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-a-line pt-4">
          <Plus size={15} className="text-a-faint" />
          <select className={`${input} !w-auto`} value="" onChange={e => e.target.value && setExtra(x => [...x, e.target.value])} aria-label={t('Add a make-up class')}>
            <option value="">{t('Add a make-up class…')}</option>
            {students.filter(s => !rows.some(r => r.personId === s.id)).map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </div>
      )}
    </div>
  );
};

/** Monthly summary per student, with the report for parents (WhatsApp text, email). */
const MonthSummary = ({ flash }: { flash: PageProps['flash'] }) => {
  const t = useT();
  const [month, setMonth] = useState(new Date().toISOString().slice(0, 7));
  const [d, setD] = useState<{ people: (AttSummary & { personId: string; name: string })[]; marks: AttMark[]; settings: TutoringSettings } | null>(null);
  const [students, setStudents] = useState<Student[]>([]);
  const [busy, setBusy] = useState('');
  useEffect(() => { setD(null); adminApi<any>('tut_attendance_summary', undefined, `&month=${month}`).then(setD).catch(e => flash('err', e.message)); }, [month, flash]);
  useEffect(() => { adminApi<{ students: Student[] }>('students').then(r => setStudents(r.students)).catch(() => undefined); }, []);
  const report = (p: AttSummary & { name: string }) => t('Assalamu alaikum. Monthly class report for {name} — {month}: {total} classes, {present} present, {late} late, {absent} absent, {excused} excused. Attendance: {rate}%. JazakAllahu khairan.',
    { name: p.name, month: monthLabel(month), total: p.total, present: p.present, late: p.late, absent: p.absent, excused: p.excused, rate: p.rate });
  const email = async (studentId: string) => {
    setBusy(studentId);
    try { await adminApi('tut_att_report_email', { studentId, month }); flash('ok', t('Report sent by email.')); } catch (e: any) { flash('err', e.message); } finally { setBusy(''); }
  };
  const all = d ? summarize(d.marks) : null;
  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <button className={btnGhost} onClick={() => setMonth(addMonths(month, -1))} aria-label={t('Previous month')}><ChevronLeft size={15} className="rtl:rotate-180" /></button>
        <b className="min-w-40 text-center text-sm text-a-ink">{monthLabel(month)}</b>
        <button className={btnGhost} onClick={() => setMonth(addMonths(month, 1))} aria-label={t('Next month')}><ChevronRight size={15} className="rtl:rotate-180" /></button>
      </div>
      {all && all.total > 0 && (
        <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Stat icon={<ClipboardCheck size={17} />} label={t('Classes marked')} value={all.total} accent="purple" />
          <Stat icon={<TrendingUp size={17} />} label={t('Attendance')} value={`${all.rate}%`} accent="green" />
          <Stat icon={<Users size={17} />} label={t('Absent')} value={all.absent} accent="rose" />
          <Stat icon={<CalendarCheck size={17} />} label={t('Make-up classes')} value={all.makeup} accent="sky" />
        </div>
      )}
      {!d ? <div className="flex justify-center py-10"><Loader2 className="animate-spin text-fuchsia-500" /></div> : !d.people.length ? <Empty>{t('No attendance marked in this month.')}</Empty> : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-sm">
            <thead><tr className="border-b border-a-line text-start text-xs uppercase tracking-wide text-a-faint">
              <th className="py-2 text-start">{t('Name')}</th><th>{t('Present')}</th><th>{t('Late')}</th><th>{t('Absent')}</th><th>{t('Excused')}</th><th>{t('Rate')}</th><th className="text-end">{d.settings.attendance.parentReport ? t('Report to parent') : ''}</th>
            </tr></thead>
            <tbody>
              {d.people.map(p => {
                const st = students.find(s => s.id === p.personId);
                return (
                  <tr key={p.personId} className="border-b border-a-line/60">
                    <td className="py-2.5 font-semibold text-a-ink">{p.name}{st?.guardian && <span className="ms-1 text-xs font-normal text-a-faint">({st.guardian})</span>}</td>
                    <td className="text-center tabular-nums">{p.present}</td><td className="text-center tabular-nums">{p.late}</td><td className="text-center tabular-nums">{p.absent}</td><td className="text-center tabular-nums">{p.excused}</td>
                    <td className="text-center"><span className={`font-bold tabular-nums ${p.rate >= 80 ? 'text-emerald-600' : p.rate >= 60 ? 'text-amber-600' : 'text-rose-600'}`}>{p.rate}%</span></td>
                    <td className="text-end">{d.settings.attendance.parentReport && st && <span className="inline-flex gap-1">
                      {st.phone && <a className="grid h-8 w-8 place-items-center rounded-lg text-emerald-600 hover:bg-a-hover" href={waLink(st.phone, report(p))} target="_blank" rel="noreferrer" title={t('Send on WhatsApp')} aria-label={t('Send on WhatsApp')}><MessageCircle size={15} /></a>}
                      {st.email && <button className="grid h-8 w-8 place-items-center rounded-lg text-a-ink-2 hover:bg-a-hover" disabled={!!busy} title={t('Send by email')} aria-label={t('Send by email')} onClick={() => email(st.id)}>{busy === st.id ? <Loader2 size={15} className="animate-spin" /> : <Mail size={15} />}</button>}
                    </span>}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};

/** Tutoring → Attendance (PageId 'attendance'): mark each class, see the month, send the report to parents. */
export const AttendancePage = ({ flash, go }: Pick<PageProps, 'flash' | 'go'>) => {
  const t = useT();
  const [tab, setTab] = useState<'mark' | 'month'>('mark');
  const [settings, setSettings] = useState<TutoringSettings | null>(null);
  useEffect(() => { adminApi<{ settings: TutoringSettings }>('tut_settings').then(r => setSettings(r.settings)).catch(() => undefined); }, []);
  return (
    <>
      <PageHead title={t('Attendance')} sub={t('Present, late, absent or excused for every class. Program sessions are marked on the program’s page. The month’s summary goes to parents on WhatsApp or email.')} />
      <Card>
        <div className="mb-5"><Chips<'mark' | 'month'> value={tab} onChange={setTab} items={[{ id: 'mark', label: t('Mark a day') }, { id: 'month', label: t('Monthly summary') }]} /></div>
        {tab === 'mark' ? <MarkDay flash={flash} go={go} settings={settings} /> : <MonthSummary flash={flash} />}
      </Card>
    </>
  );
};
