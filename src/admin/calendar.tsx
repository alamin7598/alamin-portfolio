import React, { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Loader2, RefreshCw } from 'lucide-react';
import { adminApi } from './api';
import { useT, dateLocale } from './i18n';
import { Empty, PageHead, btnGhost } from './ui';
import { featureOn, type FeatureSettings } from '../../shared/features';
import { dayIn } from '../../shared/promo';
import {
  monthGrid, monthOf, stepAnchor, viewRange, weekDays, type CalendarEvent, type CalendarTone, type CalendarView,
} from '../../shared/calendar';

/**
 * Dashboard → Calendar: month and week views of everything with a date (api/_lib/calendar.ts → CALENDAR_SOURCES).
 * Bookings are coloured by business (tutoring / service); renewals and invoice due dates come from billing. New kinds
 * (programs, AMC visits, assignments) only need a server source and an entry in TONES below.
 */

/** Colour and legend label per kind; `kind` groups tones under one legend chip (due + overdue). */
export const TONES: Record<CalendarTone, { label: string; kind: string; dot: string; chip: string }> = {
  tutoring: { label: 'Tutoring bookings', kind: 'tutoring', dot: 'bg-violet-500', chip: 'border-violet-500 bg-violet-500/10 text-violet-800 [.admin-ui:not(.a-light)_&]:text-violet-200' },
  service: { label: 'Service bookings', kind: 'service', dot: 'bg-sky-500', chip: 'border-sky-500 bg-sky-500/10 text-sky-800 [.admin-ui:not(.a-light)_&]:text-sky-200' },
  renewal: { label: 'Renewals', kind: 'renewal', dot: 'bg-amber-500', chip: 'border-amber-500 bg-amber-500/10 text-amber-800 [.admin-ui:not(.a-light)_&]:text-amber-200' },
  due: { label: 'Invoices due', kind: 'due', dot: 'bg-emerald-500', chip: 'border-emerald-500 bg-emerald-500/10 text-emerald-800 [.admin-ui:not(.a-light)_&]:text-emerald-200' },
  overdue: { label: 'Overdue', kind: 'due', dot: 'bg-rose-500', chip: 'border-rose-500 bg-rose-500/10 text-rose-800 [.admin-ui:not(.a-light)_&]:text-rose-200' },
  program: { label: 'Programs', kind: 'program', dot: 'bg-fuchsia-500', chip: 'border-fuchsia-500 bg-fuchsia-500/10 text-fuchsia-800 [.admin-ui:not(.a-light)_&]:text-fuchsia-200' },
  amc: { label: 'AMC visits', kind: 'amc', dot: 'bg-teal-500', chip: 'border-teal-500 bg-teal-500/10 text-teal-800 [.admin-ui:not(.a-light)_&]:text-teal-200' },
  team: { label: 'Assignments', kind: 'team', dot: 'bg-slate-500', chip: 'border-slate-500 bg-slate-500/10 text-slate-800 [.admin-ui:not(.a-light)_&]:text-slate-200' },
  talk: { label: 'Events & talks', kind: 'talk', dot: 'bg-indigo-500', chip: 'border-indigo-500 bg-indigo-500/10 text-indigo-800 [.admin-ui:not(.a-light)_&]:text-indigo-200' },
  community: { label: 'Community', kind: 'community', dot: 'bg-orange-500', chip: 'border-orange-500 bg-orange-500/10 text-orange-800 [.admin-ui:not(.a-light)_&]:text-orange-200' },
};
/** Legend chips (one per kind): the module part each needs and the server source that brings it (shown once it exists). */
const KINDS: { kind: string; tone: CalendarTone; feature: string; source: string }[] = [
  { kind: 'tutoring', tone: 'tutoring', feature: 'tutoring.class-bookings', source: 'bookings' },
  { kind: 'service', tone: 'service', feature: 'services.service-bookings', source: 'bookings' },
  { kind: 'renewal', tone: 'renewal', feature: 'services.renewals', source: 'renewals' },
  { kind: 'due', tone: 'due', feature: 'services.invoices', source: 'invoices' },
  { kind: 'program', tone: 'program', feature: 'tutoring.programs', source: 'programs' },
  { kind: 'amc', tone: 'amc', feature: 'services.amc', source: 'amc' },
  { kind: 'team', tone: 'team', feature: 'team.assignments', source: 'assignments' },
  { kind: 'talk', tone: 'talk', feature: 'knowledge.events', source: 'talks' },
  { kind: 'community', tone: 'community', feature: 'community.campaigns', source: 'campaigns' },
];

const VIEW_KEY = 'admin-cal-view';
const HIDE_KEY = 'admin-cal-hidden';
const readJson = <T,>(k: string, d: T): T => { try { const v = JSON.parse(localStorage.getItem(k) || 'null'); return v ?? d; } catch { return d; } };
const writeJson = (k: string, v: unknown) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode */ } };

const fmt = (ymd: string, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(dateLocale(), { timeZone: 'UTC', ...o }).format(new Date(`${ymd}T00:00:00Z`));

export const CalendarPage = ({ tz, settings, onOpen }: { tz: string; settings: FeatureSettings; onOpen: (page: string, docId?: string) => void }) => {
  const t = useT();
  const today = useMemo(() => dayIn(tz || 'Asia/Dhaka'), [tz]);
  const [view, setViewState] = useState<CalendarView>(() => (readJson<string>(VIEW_KEY, 'month') === 'week' ? 'week' : 'month'));
  const [anchor, setAnchor] = useState(today);
  const [selected, setSelected] = useState(today);
  const [hidden, setHidden] = useState<string[]>(() => { const v = readJson<unknown>(HIDE_KEY, []); return Array.isArray(v) ? v.filter(x => typeof x === 'string') : []; });
  const [data, setData] = useState<{ key: string; events: CalendarEvent[]; sources: string[] } | null>(null);
  const [err, setErr] = useState('');
  const [nonce, setNonce] = useState(0);
  const setView = (v: CalendarView) => { setViewState(v); writeJson(VIEW_KEY, v); };
  const toggle = (k: string) => setHidden(h => { const n = h.includes(k) ? h.filter(x => x !== k) : [...h, k]; writeJson(HIDE_KEY, n); return n; });

  const [from, to] = viewRange(view, anchor);
  const key = `${from}|${to}|${nonce}`;
  useEffect(() => {
    let live = true;
    setErr('');
    adminApi<{ events: CalendarEvent[]; sources: string[] }>('calendar', undefined, `&from=${from}&to=${to}`)
      .then(r => { if (live) setData({ key, events: r.events, sources: r.sources || [] }); })
      .catch(e => { if (live) { setErr(e.message || t('Could not load the calendar.')); setData(d => ({ key, events: [], sources: d?.sources || [] })); } });
    return () => { live = false; };
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  const loading = !data || data.key !== key;

  const kinds = KINDS.filter(k => featureOn(settings, k.feature) && (data?.sources || []).includes(k.source));
  const events = (data?.events || []).filter(e => !hidden.includes(TONES[e.tone]?.kind || e.tone));
  const byDay = useMemo(() => {
    const m = new Map<string, CalendarEvent[]>();
    for (const e of events) { const l = m.get(e.date); if (l) l.push(e); else m.set(e.date, [e]); }
    return m;
  }, [events]);

  const go = (dir: 1 | -1) => { const a = stepAnchor(view, anchor, dir); setAnchor(a); setSelected(view === 'week' ? a : `${monthOf(a)}-01`); };
  const goToday = () => { setAnchor(today); setSelected(today); };
  const title = view === 'month'
    ? fmt(`${monthOf(anchor)}-01`, { month: 'long', year: 'numeric' })
    : (() => { const d = weekDays(anchor); return `${fmt(d[0], { day: 'numeric', month: 'short' })} – ${fmt(d[6], { day: 'numeric', month: 'short', year: 'numeric' })}`; })();
  const weekNames = weekDays(today).map(d => ({ short: fmt(d, { weekday: 'short' }), long: fmt(d, { weekday: 'long' }) }));

  const evButton = (e: CalendarEvent, compact: boolean) => {
    const tone = TONES[e.tone] || TONES.service;
    return (
      <button key={e.id} type="button" onClick={() => onOpen(e.page, e.docId)} title={[e.time, e.title, e.sub].filter(Boolean).join(' · ')}
        data-testid="cal-event" data-tone={e.tone}
        className={`block w-full rounded-md border-s-[3px] text-start transition hover:brightness-95 ${tone.chip} ${compact ? 'truncate px-1.5 py-0.5 text-[0.7rem] font-semibold leading-tight' : 'px-2.5 py-2 text-sm'}`}>
        {compact ? <>{e.time && <span className="me-1 tabular-nums" dir="ltr">{e.time}</span>}<span dir="auto">{e.title}</span></> : <>
          <span className="flex items-center justify-between gap-2">
            <span className="font-bold tabular-nums" dir="ltr">{e.time ? (e.endTime ? `${e.time}–${e.endTime}` : e.time) : t('All day')}</span>
            <span className="truncate text-[0.7rem] font-bold uppercase tracking-wide opacity-80">{t(tone.label)}</span>
          </span>
          <span className="mt-0.5 block truncate font-semibold" dir="auto">{e.title}</span>
          {e.sub && <span className="block truncate text-xs opacity-80" dir="auto">{e.sub}</span>}
        </>}
      </button>
    );
  };

  const agenda = (day: string) => {
    const list = byDay.get(day) || [];
    return (
      <section className="rounded-2xl border border-a-line bg-a-surface p-4 shadow-[var(--a-shadow)] sm:p-5" aria-live="polite" data-testid="cal-agenda">
        <h3 className="mb-3 font-display text-base font-bold text-a-ink">{fmt(day, { weekday: 'long', day: 'numeric', month: 'long' })}{day === today && <span className="ms-2 rounded-full bg-fuchsia-500/10 px-2 py-0.5 text-xs font-bold text-fuchsia-600">{t('Today')}</span>}</h3>
        {list.length ? <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">{list.map(e => evButton(e, false))}</div> : <p className="text-sm text-a-muted">{t('Nothing on this day.')}</p>}
      </section>
    );
  };

  return (
    <>
      <PageHead title={t('Calendar')} sub={t('Bookings, renewals and invoice due dates in one place. Times are in your timezone ({tz}).', { tz })} />
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <button type="button" className={`${btnGhost} !px-2.5`} onClick={() => go(-1)} aria-label={t('Previous')} title={t('Previous')}><ChevronLeft size={16} className="rtl:-scale-x-100" /></button>
          <button type="button" className={btnGhost} onClick={goToday}>{t('Today')}</button>
          <button type="button" className={`${btnGhost} !px-2.5`} onClick={() => go(1)} aria-label={t('Next')} title={t('Next')}><ChevronRight size={16} className="rtl:-scale-x-100" /></button>
          <h2 className="ms-2 font-display text-lg font-bold text-a-ink" data-testid="cal-title">{title}</h2>
          {loading && <Loader2 size={16} className="animate-spin text-fuchsia-500" aria-label={t('Loading…')} />}
        </div>
        <div className="flex items-center gap-2">
          <button type="button" className={`${btnGhost} !px-2.5`} onClick={() => setNonce(n => n + 1)} aria-label={t('Refresh')} title={t('Refresh')}><RefreshCw size={15} /></button>
          <div role="tablist" aria-label={t('View')} className="inline-flex rounded-xl bg-a-hover p-1">
            {(['month', 'week'] as const).map(v => (
              <button key={v} type="button" role="tab" aria-selected={view === v} onClick={() => setView(v)} data-testid={`cal-view-${v}`}
                className={`rounded-lg px-3 py-1.5 text-sm font-semibold ${view === v ? 'bg-a-surface-2 text-a-ink shadow-sm' : 'text-a-muted hover:text-a-ink'}`}>{v === 'month' ? t('Month') : t('Week')}</button>
            ))}
          </div>
        </div>
      </div>
      {kinds.length > 0 && (
        <div className="mb-4 flex flex-wrap gap-2" role="group" aria-label={t('Show or hide')}>
          {kinds.map(k => {
            const off = hidden.includes(k.kind);
            return (
              <button key={k.kind} type="button" aria-pressed={!off} onClick={() => toggle(k.kind)}
                className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-bold transition ${off ? 'border-a-line text-a-faint line-through' : 'border-a-line bg-a-surface text-a-ink-2'}`}>
                <span className={`h-2.5 w-2.5 rounded-full ${TONES[k.tone].dot} ${off ? 'opacity-30' : ''}`} aria-hidden />{t(TONES[k.tone].label)}
                {k.kind === 'due' && <span className="inline-flex items-center gap-1 font-semibold text-a-faint"><span className={`h-2 w-2 rounded-full ${TONES.overdue.dot}`} aria-hidden />{t('Overdue')}</span>}
              </button>
            );
          })}
        </div>
      )}
      {err && <p role="alert" className="mb-3 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-2.5 text-sm text-rose-700">{err}</p>}

      {view === 'month' ? (
        <>
          <div className="overflow-hidden rounded-2xl border border-a-line bg-a-surface shadow-[var(--a-shadow)]" data-testid="cal-month">
            <div className="grid grid-cols-7 border-b border-a-line bg-a-hover/60">
              {weekNames.map(w => <div key={w.long} className="px-1 py-2 text-center text-[0.7rem] font-bold uppercase tracking-wide text-a-faint"><abbr title={w.long} className="no-underline">{w.short}</abbr></div>)}
            </div>
            <div className="grid grid-cols-7">
              {monthGrid(anchor).map((d, idx) => {
                const list = byDay.get(d) || [];
                const out = monthOf(d) !== monthOf(anchor);
                const isSel = d === selected;
                return (
                  <div key={d} className={`relative min-h-[4.25rem] border-a-line p-1 sm:min-h-[6.5rem] sm:p-1.5 ${idx % 7 ? 'border-s' : ''} ${idx >= 7 ? 'border-t' : ''} ${out ? 'bg-a-hover/40' : ''} ${isSel ? 'ring-2 ring-inset ring-fuchsia-500/60' : ''}`}>
                    <button type="button" onClick={() => setSelected(d)} aria-label={fmt(d, { weekday: 'long', day: 'numeric', month: 'long' })} aria-pressed={isSel}
                      className="absolute inset-0 z-0" data-testid={`cal-day-${d}`} />
                    <div className="relative z-10 flex items-center justify-between">
                      <span className={`grid h-6 min-w-6 place-items-center rounded-full px-1 text-xs font-bold tabular-nums ${d === today ? 'bg-gradient-to-br from-purple-600 to-fuchsia-600 text-white' : out ? 'text-a-faint' : 'text-a-ink-2'}`}>{Number(d.slice(8))}</span>
                    </div>
                    {list.length > 0 && <div className="relative z-10 mt-1 flex flex-wrap gap-0.5 ps-1 sm:hidden" aria-hidden>{list.slice(0, 4).map(e => <span key={e.id} className={`h-1.5 w-1.5 rounded-full ${TONES[e.tone]?.dot || 'bg-slate-400'}`} />)}</div>}
                    <div className="relative z-10 mt-1 hidden space-y-0.5 sm:block">
                      {list.slice(0, 3).map(e => evButton(e, true))}
                      {list.length > 3 && <button type="button" onClick={() => setSelected(d)} className="w-full text-start text-[0.7rem] font-bold text-fuchsia-600 hover:underline">{t('+{n} more', { n: list.length - 3 })}</button>}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
          <div className="mt-4">{agenda(selected)}</div>
        </>
      ) : (
        <div className="grid gap-3 md:grid-cols-7" data-testid="cal-week">
          {weekDays(anchor).map(d => {
            const list = byDay.get(d) || [];
            return (
              <section key={d} aria-label={fmt(d, { weekday: 'long', day: 'numeric', month: 'long' })}
                className={`min-h-32 rounded-2xl border bg-a-surface p-2.5 shadow-[var(--a-shadow)] ${d === today ? 'border-fuchsia-500/60 ring-1 ring-fuchsia-500/30' : 'border-a-line'}`}>
                <h3 className="mb-2 flex items-center justify-between gap-1 text-sm font-bold text-a-ink">
                  <span className="truncate">{fmt(d, { weekday: 'short' })} <span className="tabular-nums text-a-muted">{fmt(d, { day: 'numeric', month: 'short' })}</span></span>
                  {list.length > 0 && <span className="rounded-full bg-a-hover px-2 text-xs tabular-nums text-a-muted">{list.length}</span>}
                </h3>
                {list.length ? <div className="space-y-1.5">{list.map(e => evButton(e, false))}</div> : <p className="text-xs text-a-faint">{t('Nothing on this day.')}</p>}
              </section>
            );
          })}
        </div>
      )}
      {!loading && !err && !events.length && <div className="mt-4"><Empty>{view === 'month' ? t('Nothing on the calendar this month.') : t('Nothing on the calendar this week.')}</Empty></div>}
    </>
  );
};
