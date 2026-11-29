import { HttpError } from '../http.js';
import { getDoc } from '../store.js';
import { ATT_STATUSES, attKey, isYm, isYmd, monthsBetween, summarize, type AttMark, type AttStatus } from '../../../shared/tutoring.js';
import { P, clean, mutate } from './common.js';

/**
 * Attendance (Tutoring): present / late / absent / excused for each regular class, booked class or program session.
 * One document per month (by the class date): tutoring/attendance/YYYY-MM.json { marks: { key → mark } }.
 * The same marks feed the monthly report to parents and the certificate rule for programs.
 */
type Doc = { marks: Record<string, AttMark> };

export const loadMonth = async (month: string): Promise<AttMark[]> => (isYm(month) ? Object.values((await getDoc<Doc>(P.attendance(month)))?.data.marks || {}) : []);
/** Marks in a date range (inclusive), read month by month. */
export const loadRange = async (from: string, to: string): Promise<AttMark[]> => {
  if (!isYmd(from) || !isYmd(to) || from > to) return [];
  const months = monthsBetween(from.slice(0, 7), to.slice(0, 7), 24);
  const all = (await Promise.all(months.map(loadMonth))).flat();
  return all.filter(m => m.date >= from && m.date <= to);
};

/** Marks for a program: its sessions may span months. */
export const loadProgramMarks = async (programId: string, dates: string[]): Promise<AttMark[]> => {
  const months = [...new Set(dates.filter(isYmd).map(d => d.slice(0, 7)))];
  return (await Promise.all(months.map(loadMonth))).flat().filter(m => m.kind === 'program' && m.ref === programId);
};

/**
 * Saves marks (several at once: "mark everyone present"). A mark with status '' removes it. Grouped by month, each
 * month written with compare-and-set.
 */
export const saveMarks = async (input: unknown): Promise<number> => {
  const list = (Array.isArray(input) ? input : []).slice(0, 500);
  const byMonth = new Map<string, (AttMark | { remove: string })[]>();
  for (const x of list as any[]) {
    const kind = x?.kind === 'booking' || x?.kind === 'program' ? x.kind : x?.kind === 'class' ? 'class' : null;
    const date = isYmd(x?.date) ? x.date : '';
    if (!kind || !date) throw new HttpError(400, 'Each mark needs a class and a date.', 'bad_mark');
    const base = { kind, ref: clean(x?.ref, 40), session: clean(x?.session, 40), personId: clean(x?.personId, 40) };
    if (!base.ref || !base.personId) throw new HttpError(400, 'Each mark needs a class and a person.', 'bad_mark');
    const key = attKey(base);
    const month = date.slice(0, 7);
    const arr = byMonth.get(month) || [];
    if (!x?.status) arr.push({ remove: key });
    else {
      if (!ATT_STATUSES.includes(x.status)) throw new HttpError(400, 'Unknown attendance status', 'bad_status');
      arr.push({ ...base, date, personName: clean(x?.personName, 80), status: x.status as AttStatus, ...(x?.makeup ? { makeup: true } : {}), ...(clean(x?.note, 200) ? { note: clean(x.note, 200) } : {}), at: new Date().toISOString() });
    }
    byMonth.set(month, arr);
  }
  for (const [month, items] of byMonth) {
    await mutate<Doc>(P.attendance(month), () => ({ marks: {} }), cur => {
      const marks = { ...cur.marks };
      for (const it of items) {
        if ('remove' in it) delete marks[it.remove];
        else marks[attKey(it)] = it;
      }
      return { marks };
    });
  }
  return list.length;
};

/** Monthly summary per person (students and program registrants). */
export const monthSummary = async (month: string) => {
  const marks = await loadMonth(month);
  const people = new Map<string, { personId: string; name: string; marks: AttMark[] }>();
  for (const m of marks) {
    const x = people.get(m.personId) || { personId: m.personId, name: m.personName, marks: [] };
    x.marks.push(m);
    people.set(m.personId, x);
  }
  return [...people.values()].map(x => ({ personId: x.personId, name: x.name, ...summarize(x.marks) })).sort((a, b) => a.name.localeCompare(b.name));
};
