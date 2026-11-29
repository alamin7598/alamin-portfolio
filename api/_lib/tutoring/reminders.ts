import { waitUntil } from '@vercel/functions';
import { getDoc } from '../store.js';
import { isLiveHost, liveOrigin } from '../reminders.js';
import { localTime, programStart, regEffective, sortedSessions } from '../../../shared/tutoring.js';
import { P, loadTutoringSettings, mutate, partOn, siteCtx } from './common.js';
import { listRegs, loadProgram, loadProgramIndex, notifyRegistrant, releaseLapsedPromos } from './programs.js';
import { runFeeReminders } from './fees.js';
import { autoIssue } from './certificates.js';

/**
 * Tutoring's automatic messages, started by ordinary site traffic (at most every 10 minutes per server) and by the
 * reminders cron job (api/billing.ts?action=run_reminders), only on the live address (SITE_URL):
 *  - programs: the day before the first session, and N minutes before every session (Tutoring settings);
 *  - fees: before the fee day, on it, and while overdue (once a day, after 9:00 owner time);
 *  - certificates: programs set to "automatic" issue them once they have ended.
 * Each reminder is claimed in tutoring/reminders.json first (compare-and-set), so it goes out once.
 */
type State = { sent: Record<string, string>; feeDay?: string };
const KEEP_MS = 45 * 86_400_000;

const claim = async (keys: string[], now: number) => {
  const mine: string[] = [];
  await mutate<State>(P.reminders, () => ({ sent: {} }), cur => {
    mine.length = 0;
    const sent = { ...cur.sent };
    for (const [k, at] of Object.entries(sent)) if (now - Date.parse(at) > KEEP_MS) delete sent[k];
    for (const k of keys) if (!sent[k]) { sent[k] = new Date(now).toISOString(); mine.push(k); }
    return { ...cur, sent };
  });
  return mine;
};

export const runProgramReminders = async (origin: string, now = Date.now()) => {
  const cfg = (await loadTutoringSettings()).programs;
  if (!cfg.dayBefore && !cfg.beforeSession) return 0;
  const soon = (await loadProgramIndex()).filter(p => p.status === 'published' && p.endsAt && Date.parse(p.endsAt) > now && p.startsAt && Date.parse(p.startsAt) - now < 2 * 86_400_000 + 3600_000);
  let sent = 0;
  for (const s of soon) {
    const p = await loadProgram(s.id);
    if (!p) continue;
    const due: { key: string; when: string }[] = [];
    const first = programStart(p);
    // The day before: within the 24 hours before the first session (and not already inside the "just before" window).
    if (cfg.dayBefore && first) {
      const left = Date.parse(first) - now;
      if (left > cfg.beforeMinutes * 60_000 && left <= 24 * 3600_000) due.push({ key: `pday:${p.id}`, when: first });
    }
    if (cfg.beforeSession) for (const sx of sortedSessions(p)) {
      const left = Date.parse(sx.start) - now;
      if (left > 0 && left <= cfg.beforeMinutes * 60_000) due.push({ key: `pses:${p.id}:${sx.id}`, when: sx.start });
    }
    if (!due.length) continue;
    const regs = (await listRegs(p.id)).map(r => regEffective(r, now)).filter(r => r.status === 'confirmed' && (r.email || r.phone));
    const keys = due.flatMap(d => regs.map(r => `${d.key}:${r.id}`));
    const mine = new Set(await claim(keys, now));
    for (const d of due) for (const r of regs) {
      if (!mine.has(`${d.key}:${r.id}`)) continue;
      await notifyRegistrant(p, r, origin, 'reminder', d.when).catch(() => undefined);
      sent++;
    }
  }
  return sent;
};

export const runTutoringReminders = async (o: { origin: string; now?: number; force?: boolean }) => {
  const now = o.now ?? Date.now();
  const ctx = await siteCtx(now);
  if (!partOn(ctx.settings, 'tutoring')) return { programs: 0, fees: 0, certificates: 0 };
  const out = { programs: 0, fees: 0, certificates: 0 };
  if (partOn(ctx.settings, 'tutoring.programs')) {
    out.programs = await runProgramReminders(o.origin, now).catch(e => { console.error('program reminders:', e?.message); return 0; });
    // Promo uses taken by registrations whose unpaid hold ran out go back (no event marks that moment)
    await releaseLapsedPromos(undefined, now).catch(e => console.error('program promo release:', e?.message));
  }
  // Once a day, after 9:00 in the owner's timezone (a cron run may force it)
  const hour = Number(localTime(now, ctx.tz).slice(0, 2));
  const state = (await getDoc<State>(P.reminders))?.data;
  if ((o.force || hour >= 9) && state?.feeDay !== ctx.today) {
    let mineDay = false;
    await mutate<State>(P.reminders, () => ({ sent: {} }), cur => { mineDay = cur.feeDay !== ctx.today; return mineDay ? { ...cur, feeDay: ctx.today } : cur; });
    if (mineDay) {
      if (partOn(ctx.settings, 'tutoring.fees')) out.fees = await runFeeReminders({ today: ctx.today }).catch(e => { console.error('fee reminders:', e?.message); return 0; });
      if (partOn(ctx.settings, 'tutoring.certificates')) out.certificates = await autoIssue().catch(e => { console.error('certificates:', e?.message); return 0; });
    }
  }
  return out;
};

let last = 0;
/** From site traffic: at most every 10 minutes per server process, live site only, never blocks the request. */
export const maybeRunTutoring = (host: string) => {
  const now = Date.now();
  if (now - last < 10 * 60_000) return;
  last = now;
  if (!isLiveHost(host)) return;
  waitUntil(runTutoringReminders({ origin: liveOrigin(), now }).catch(e => console.error('tutoring reminders:', e?.message || e)));
};
