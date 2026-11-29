import React, { useCallback, useEffect, useState } from 'react';
import { CalendarCheck, ChevronLeft, ChevronRight, ExternalLink, GraduationCap, Loader2, Presentation, Printer } from 'lucide-react';
import { adminApi } from '../api';
import { Card, Empty, PageHead, btnGhost } from '../ui';
import { useT, dateLocale } from '../i18n';
import { addDays, localDate, localTime, weekday, type L3, type StudentSchedule } from '../../../shared/tutoring';
import { tx3, type PageProps } from './shared';

type Data = {
  days: string[]; tz: string; today: string;
  students: { id: string; name: string; plan: string; phone: string; schedule: StudentSchedule }[];
  bookings: { id: string; name: string; title: L3; start: string; end: string; link: string; status: string }[];
  sessions: { programId: string; title: L3; sessionId: string; start: string; minutes: number; link: string; regs: number }[];
};
type Item = { key: string; time: string; end: string; kind: 'class' | 'booking' | 'program'; title: string; sub: string; link: string };

const plusMin = (hm: string, min: number) => { const [h, m] = hm.split(':').map(Number); const x = (h * 60 + m + min) % 1440; return `${String(Math.floor(x / 60)).padStart(2, '0')}:${String(x % 60).padStart(2, '0')}`; };
const STYLE = {
  class: 'border-s-purple-500 bg-purple-500/[0.07]',
  booking: 'border-s-sky-500 bg-sky-500/[0.07]',
  program: 'border-s-fuchsia-500 bg-fuchsia-500/[0.08]',
};

/**
 * Tutoring → Class schedule (PageId 'class-schedule'): the week's regular classes (from each student's days and time),
 * booked tutoring sessions and program sessions, in the owner's timezone. Printable.
 */
export const ClassSchedulePage = ({ flash, go }: Pick<PageProps, 'flash' | 'go'>) => {
  const t = useT();
  const [date, setDate] = useState('');
  const [d, setD] = useState<Data | null>(null);
  const load = useCallback(() => adminApi<Data>('tut_schedule', undefined, date ? `&date=${date}` : '').then(setD).catch(e => flash('err', e.message)), [date, flash]);
  useEffect(() => { load(); }, [load]);
  if (!d) return <div className="flex justify-center py-24"><Loader2 className="animate-spin text-fuchsia-500" /></div>;

  const byDay = new Map<string, Item[]>(d.days.map(x => [x, []]));
  for (const st of d.students) for (const s of st.schedule.slots) {
    const dayStr = d.days.find(x => weekday(x) === s.day);
    if (dayStr) byDay.get(dayStr)!.push({ key: `c${st.id}${s.day}`, time: s.time, end: plusMin(s.time, st.schedule.duration), kind: 'class', title: st.name, sub: st.plan, link: st.schedule.link });
  }
  for (const b of d.bookings) {
    const day = localDate(Date.parse(b.start), d.tz);
    byDay.get(day)?.push({ key: b.id, time: localTime(Date.parse(b.start), d.tz), end: localTime(Date.parse(b.end), d.tz), kind: 'booking', title: b.name, sub: tx3(b.title, t.lang), link: b.link });
  }
  for (const s of d.sessions) {
    const day = localDate(Date.parse(s.start), d.tz);
    byDay.get(day)?.push({ key: `${s.programId}${s.sessionId}`, time: localTime(Date.parse(s.start), d.tz), end: localTime(Date.parse(s.start) + s.minutes * 60_000, d.tz), kind: 'program', title: tx3(s.title, t.lang), sub: t('{n} registered', { n: s.regs }), link: s.link });
  }
  const total = [...byDay.values()].reduce((n, l) => n + l.length, 0);
  const range = `${new Intl.DateTimeFormat(dateLocale(), { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(new Date(`${d.days[0]}T00:00:00Z`))} – ${new Intl.DateTimeFormat(dateLocale(), { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${d.days[6]}T00:00:00Z`))}`;
  const label = (k: Item['kind']) => (k === 'class' ? t('Regular class') : k === 'booking' ? t('Booked class') : t('Program session'));
  const icon = (k: Item['kind']) => (k === 'class' ? <GraduationCap size={13} /> : k === 'booking' ? <CalendarCheck size={13} /> : <Presentation size={13} />);

  return (
    <>
      <PageHead title={t('Class schedule')} sub={t('Your week: regular classes from each student’s days and time, booked classes and program sessions ({tz}).', { tz: d.tz })} action={<>
        <button className={btnGhost} onClick={() => setDate(addDays(d.days[0], -7))} aria-label={t('Previous week')}><ChevronLeft size={15} className="rtl:rotate-180" /></button>
        <button className={btnGhost} onClick={() => setDate('')}>{t('This week')}</button>
        <button className={btnGhost} onClick={() => setDate(addDays(d.days[0], 7))} aria-label={t('Next week')}><ChevronRight size={15} className="rtl:rotate-180" /></button>
        <button className={btnGhost} onClick={() => window.print()}><Printer size={14} />{t('Print')}</button>
      </>} />
      <div className="mb-3 flex flex-wrap items-center gap-3 text-sm">
        <b className="text-a-ink">{range}</b><span className="text-a-faint">· {t('{n} classes', { n: total })}</span>
        <span className="ms-auto flex flex-wrap gap-3 text-xs text-a-muted print:hidden">
          {(['class', 'booking', 'program'] as const).map(k => <span key={k} className="flex items-center gap-1.5"><span className={`h-3 w-3 rounded-sm border-s-4 ${STYLE[k]}`} />{label(k)}</span>)}
        </span>
      </div>
      {total === 0 ? <Card><Empty>{t('Nothing this week. Set days and a time on a student (Students → edit) to see their regular classes here.')}</Empty>{go && <div className="mt-3 flex justify-center"><button className={btnGhost} onClick={() => go('students')}>{t('Open students')}</button></div>}</Card> : (
        <div className="grid gap-3 md:grid-cols-7 print:grid-cols-7">
          {d.days.map(day => {
            const items = (byDay.get(day) || []).sort((a, b) => a.time.localeCompare(b.time));
            const today = day === d.today;
            return (
              <section key={day} className={`min-h-28 rounded-2xl border bg-a-surface p-2.5 ${today ? 'border-fuchsia-400 ring-2 ring-fuchsia-500/20' : 'border-a-line'}`}>
                <h3 className={`mb-2 px-1 text-xs font-bold uppercase tracking-wide ${today ? 'text-fuchsia-600' : 'text-a-muted'}`}>
                  {new Intl.DateTimeFormat(dateLocale(), { weekday: 'short', day: 'numeric', timeZone: 'UTC' }).format(new Date(`${day}T00:00:00Z`))}
                </h3>
                <ul className="space-y-1.5">
                  {items.map(it => (
                    <li key={it.key} className={`rounded-lg border-s-4 px-2 py-1.5 text-xs ${STYLE[it.kind]}`} title={label(it.kind)}>
                      <div className="flex items-center gap-1 font-bold text-a-ink tabular-nums">{icon(it.kind)}<bdi>{it.time}–{it.end}</bdi>
                        {it.link && <a className="ms-auto text-a-faint hover:text-fuchsia-600 print:hidden" href={it.link} target="_blank" rel="noreferrer" aria-label={t('Meeting link')}><ExternalLink size={12} /></a>}</div>
                      <div className="truncate font-semibold text-a-ink-2">{it.title}</div>
                      {it.sub && <div className="truncate text-a-faint">{it.sub}</div>}
                    </li>
                  ))}
                </ul>
              </section>
            );
          })}
        </div>
      )}
    </>
  );
};
