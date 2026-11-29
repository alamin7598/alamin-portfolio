/**
 * Glue between modules that were built side by side: it adds their dated things to Dashboard → Calendar and their
 * numbers to the Overview pipeline cards. Imported once by api/admin.ts (side effects only). Every source reads only
 * and is skipped while its module part is off (api/_lib/calendar.ts).
 */
import { registerCalendarSource } from './calendar.js';
import { PIPELINE_HOOKS } from './pipeline.js';
import { loadProgram, loadProgramIndex } from './tutoring/programs.js';
import { listDues } from './tutoring/fees.js';
import { listAmc } from './amc.js';
import { listAssignments, listMembers } from './team.js';
import { ownerDateOf } from './schedule.js';
import type { CalendarEvent } from '../../shared/calendar.js';

const inRange = (d: string, from: string, to: string) => !!d && d >= from && d <= to;
const ownerTime = (ms: number, tz: string) =>
  new Intl.DateTimeFormat('en-GB', { timeZone: tz, hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date(ms));

/** Tutoring → Programs & seminars: every session of a published program. */
registerCalendarSource({
  id: 'programs',
  feature: 'tutoring.programs',
  load: async ctx => {
    const list = (await loadProgramIndex()).filter(p => p.status === 'published' && (!p.endsAt || p.endsAt.slice(0, 10) >= ctx.from));
    const out: CalendarEvent[] = [];
    for (const s of list.slice(0, 40)) {
      const p = await loadProgram(s.id);
      if (!p) continue;
      for (const x of p.sessions) {
        const ms = Date.parse(x.start);
        if (!Number.isFinite(ms)) continue;
        const date = ownerDateOf(ms, ctx.tz);
        if (!inRange(date, ctx.from, ctx.to)) continue;
        out.push({
          id: `p:${p.id}:${x.id}`, source: 'programs', date, time: ownerTime(ms, ctx.tz), endTime: ownerTime(ms + x.minutes * 60_000, ctx.tz),
          title: p.title.en || p.title.bn || p.title.ar, sub: x.title?.en || undefined, tone: 'program', page: 'programs',
        });
      }
    }
    return out;
  },
});

/** Tutoring → Fees & packages: the fee day of every unpaid month. */
registerCalendarSource({
  id: 'fees',
  feature: 'tutoring.fees',
  load: async ctx => (await listDues({ today: ctx.today })).dues
    .filter(d => d.balance > 0 && inRange(d.dueDate, ctx.from, ctx.to))
    .map(d => ({ id: `f:${d.key}`, source: 'fees', date: d.dueDate, title: d.name, sub: d.plan, tone: d.status === 'overdue' ? 'overdue' as const : 'due' as const, page: 'fees' })),
});

/** Services → AMC plans: the end date of every running contract. */
registerCalendarSource({
  id: 'amc',
  feature: 'services.amc',
  load: async ctx => (await listAmc())
    .filter(a => !a.cancelled && !a.renewedToId && inRange(a.endDate, ctx.from, ctx.to))
    .map(a => ({ id: `a:${a.id}`, source: 'amc', date: a.endDate, title: a.title || a.number, sub: a.clientName, tone: 'amc' as const, page: 'amc' })),
});

/** Team → Assignments: the due date of every open task. */
registerCalendarSource({
  id: 'assignments',
  feature: 'team.assignments',
  load: async ctx => {
    const [tasks, members] = await Promise.all([listAssignments(), listMembers()]);
    const name = new Map(members.map(m => [m.id, m.name]));
    return tasks
      .filter(t => (t.status === 'assigned' || t.status === 'in_progress') && inRange(t.due, ctx.from, ctx.to))
      .map(t => ({ id: `t:${t.id}`, source: 'assignments', date: t.due, title: t.title, sub: name.get(t.memberId), tone: (t.due < ctx.today ? 'overdue' : 'team') as CalendarEvent['tone'], page: 'assignments' }));
  },
});

/** Overview → Tutoring card: fees still due this month (count and amount per currency). */
PIPELINE_HOOKS.feesDue = async (today: string) => {
  const dues = (await listDues({ today })).dues.filter(d => d.balance > 0 && d.month <= today.slice(0, 7));
  const amounts: Record<string, number> = {};
  for (const d of dues) amounts[d.currency] = (amounts[d.currency] || 0) + d.balance;
  return { count: dues.length, amounts };
};
