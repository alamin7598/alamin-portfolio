import React, { useEffect, useMemo, useState } from 'react';
import { ExternalLink, Globe, History, LayoutDashboard, Rocket, Sparkles } from 'lucide-react';
import { CHANGELOG, CURRENT_VERSION, REPO_URL, byDay, triIn, type Change, type ChangeKind } from '../../shared/changelog';
import { DEV_TIME_ZONE, clockTime, dayLabel, formatDuration, releaseStamps, ymdIn, type DeployRec, type ReleaseStamp } from '../../shared/deployStamp';
import { whatsNewOf } from '../../shared/promotions';
import { adminApi } from './api';
import { Card, Empty, PageHead, Pill, Toggle, btnGhost } from './ui';
import { dateLocale, useT } from './i18n';
import type { SiteDocT } from './pages';

/**
 * Dashboard → What's new: every version of the site, newest first, as a timeline by day (like an app store's
 * update history). Each version shows its kind, its pull request and when it went live: the running version has a
 * green "Live" badge with "Live since …" and how long its deploy took; older ones the moment they went live, or
 * when they were merged. Opening it marks the version as seen (the "new" dot by the menu's version goes away).
 */
export const SEEN_KEY = 'admin-seen-version';

export const KIND_UI: Record<ChangeKind, { label: string; chip: string; dot: string }> = {
  feature: { label: 'New', chip: 'bg-emerald-500/12 text-emerald-700 ring-emerald-500/25 dark:text-emerald-300', dot: 'bg-emerald-500' },
  improved: { label: 'Improved', chip: 'bg-sky-500/12 text-sky-700 ring-sky-500/25 dark:text-sky-300', dot: 'bg-sky-500' },
  fix: { label: 'Fixed', chip: 'bg-amber-500/12 text-amber-800 ring-amber-500/25 dark:text-amber-300', dot: 'bg-amber-500' },
  internal: { label: 'Behind the scenes', chip: 'bg-slate-500/12 text-slate-700 ring-slate-500/25 dark:text-slate-300', dot: 'bg-slate-400' },
  removed: { label: 'Removed', chip: 'bg-rose-500/12 text-rose-700 ring-rose-500/25 dark:text-rose-300', dot: 'bg-rose-500' },
};
type Filter = 'all' | 'feature' | 'improved' | 'fix' | 'internal';
const FILTERS: { id: Filter; label: string }[] = [
  { id: 'all', label: 'All' }, { id: 'feature', label: 'Features' }, { id: 'improved', label: 'Improvements' }, { id: 'fix', label: 'Fixes' }, { id: 'internal', label: 'Internal' },
];

/** The viewer's own time zone when it is not Bangladesh time (worked out in the browser). */
const localZone = () => { try { const z = Intl.DateTimeFormat().resolvedOptions().timeZone; return z && z !== DEV_TIME_ZONE ? z : ''; } catch { return ''; } };

/** "Live since 29 Nov 2026, 10:40 PM (BD) · deploy took 3m 49s" — Bangladesh time, plus the viewer's own time. */
const StampLine = ({ stamp, current }: { stamp: ReleaseStamp; current: boolean }) => {
  const t = useT();
  const loc = dateLocale();
  const zone = localZone();
  const when = `${dayLabel(stamp.at, DEV_TIME_ZONE, loc)}, ${clockTime(stamp.at, DEV_TIME_ZONE, loc)}`;
  const mine = zone ? (ymdIn(stamp.at, zone) === ymdIn(stamp.at) ? clockTime(stamp.at, zone, loc) : `${dayLabel(stamp.at, zone, loc)}, ${clockTime(stamp.at, zone, loc)}`) : '';
  const label = stamp.kind === 'merged' ? t('Merged') : current ? t('Live since') : t('Went live');
  return (
    <span className="inline-flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs font-medium tabular-nums text-a-muted" data-testid="deploy-stamp">
      <Rocket size={13} aria-hidden className="shrink-0" />
      <span>{label}</span>
      <time dateTime={stamp.at} className="font-semibold text-a-ink-2">{when}</time>
      <span>({t('BD')})</span>
      {mine && <span className="text-a-faint">· {mine} ({t('your time')})</span>}
      {stamp.kind === 'deploy' && stamp.ms !== undefined && <span>· {t('deploy took')} <b className="font-semibold text-a-ink-2">{formatDuration(stamp.ms)}</b></span>}
    </span>
  );
};

const LiveBadge = () => {
  const t = useT();
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/12 px-2 py-0.5 text-xs font-bold text-emerald-700 ring-1 ring-inset ring-emerald-500/25 dark:text-emerald-300" data-testid="release-live">
      <span className="relative flex h-2.5 w-2.5" aria-hidden>
        <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75 motion-reduce:animate-none" />
        <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-emerald-500" />
      </span>
      {t('Live')}
    </span>
  );
};

const Release = ({ c, stamp }: { c: Change; stamp?: ReleaseStamp }) => {
  const t = useT();
  const isCurrent = c.version === CURRENT_VERSION;
  const k = KIND_UI[c.kind];
  return (
    <li className="relative" data-testid={`release-${c.version}`}>
      <span className={`absolute -start-[1.95rem] top-5 h-3.5 w-3.5 rounded-full ring-4 ring-a-page ${k.dot}`} aria-hidden />
      <article className={`rounded-2xl border bg-a-surface p-4 shadow-[var(--a-shadow)] sm:p-5 ${isCurrent ? 'border-fuchsia-400/60 ring-4 ring-fuchsia-500/10' : 'border-a-line'}`}>
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-full bg-a-ink px-2.5 py-0.5 font-mono text-xs font-bold tabular-nums text-a-page">v{c.version}</span>
          <span className={`rounded-full px-2.5 py-0.5 text-xs font-bold ring-1 ring-inset ${k.chip}`}>{t(k.label)}</span>
          {isCurrent && <span className="inline-flex items-center gap-1 text-xs font-bold text-fuchsia-600"><Sparkles size={13} aria-hidden />{t('This version')}</span>}
          {isCurrent && stamp?.kind === 'deploy' && <LiveBadge />}
          {!c.public && <Pill>{t('Dashboard only')}</Pill>}
          <span className="ms-auto inline-flex flex-wrap items-center justify-end gap-x-3 gap-y-1">
            {c.pr ? (
              <a href={`${REPO_URL}/pull/${c.pr}`} target="_blank" rel="noopener" className="inline-flex items-center gap-1 text-xs font-semibold text-a-muted hover:text-a-ink">
                {t('PR')} #{c.pr} <ExternalLink size={12} aria-hidden />
              </a>
            ) : isCurrent ? (
              // The running version's pull request number is written into the next entry; until then, search by version.
              <a href={`${REPO_URL}/pulls?q=${encodeURIComponent(`is:pr "${c.version}"`)}`} target="_blank" rel="noopener" className="inline-flex items-center gap-1 text-xs font-semibold text-a-muted hover:text-a-ink" data-testid="release-code">
                {t('Code')} <ExternalLink size={12} aria-hidden />
              </a>
            ) : null}
          </span>
        </div>
        <h3 className="mt-2.5 font-display text-[1.05rem] font-bold leading-snug text-a-ink">{triIn(c.title, t.lang)}</h3>
        <p className="mt-1 text-sm leading-relaxed text-a-ink-2">{triIn(c.summary, t.lang)}</p>
        {!!c.items?.length && <ul className="mt-2 list-disc space-y-1 ps-5 text-sm leading-relaxed text-a-muted">{c.items.map((x, i) => <li key={i}>{triIn(x, t.lang)}</li>)}</ul>}
        {stamp && <div className="mt-3 border-t border-a-line pt-2.5"><StampLine stamp={stamp} current={isCurrent} /></div>}
      </article>
    </li>
  );
};

/** The timeline page. `doc` (optional): respects Settings → Version → Dashboard. */
export const WhatsNewPage = ({ doc, onSeen }: { doc?: SiteDocT | null; onSeen?: () => void } = {}) => {
  const t = useT();
  const [filter, setFilter] = useState<Filter>('all');
  const [deploys, setDeploys] = useState<DeployRec[] | null>(null);
  useEffect(() => {
    try { localStorage.setItem(SEEN_KEY, CURRENT_VERSION); } catch { /* private mode */ }
    onSeen?.();
    let live = true;
    adminApi<{ deploys: DeployRec[] }>('whats_new').then(r => { if (live) setDeploys(r.deploys || []); }).catch(() => { if (live) setDeploys([]); });
    return () => { live = false; };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const stamps = useMemo(() => releaseStamps(CHANGELOG, deploys || []), [deploys]);
  const counts = useMemo(() => Object.fromEntries(FILTERS.map(f => [f.id, f.id === 'all' ? CHANGELOG.length : CHANGELOG.filter(c => c.kind === f.id).length])) as Record<Filter, number>, []);
  const list = CHANGELOG.filter(c => filter === 'all' || c.kind === filter);
  const day = (d: string) => new Intl.DateTimeFormat(dateLocale(), { dateStyle: 'long', timeZone: 'UTC' }).format(new Date(`${d}T12:00:00Z`));

  if (doc && !whatsNewOf(doc.settings).dashboard) {
    return (<><PageHead title={t("What's new")} /><Empty>{t('The version history is switched off in Settings → Version.')}</Empty></>);
  }
  return (
    <div className="mx-auto max-w-3xl">
      <PageHead title={t("What's new")} sub={t('Version {v} · {n} versions so far. Every update of this site, newest first.', { v: CURRENT_VERSION, n: CHANGELOG.length })}
        action={<a className={btnGhost} href="/whats-new" target="_blank" rel="noopener"><Globe size={14} />{t('Public page')}</a>} />
      <nav aria-label={t('Filter by kind')} className="mb-6 flex flex-wrap gap-1.5">
        {FILTERS.map(f => (
          <button key={f.id} type="button" onClick={() => setFilter(f.id)} aria-pressed={filter === f.id} data-testid={`whats-new-filter-${f.id}`}
            className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-sm font-semibold transition-colors ${filter === f.id ? 'border-transparent bg-gradient-to-r from-purple-600 to-fuchsia-600 text-white' : 'border-a-line text-a-muted hover:bg-a-hover hover:text-a-ink'}`}>
            {t(f.label)} <span className="tabular-nums opacity-70">{counts[f.id]}</span>
          </button>
        ))}
      </nav>
      {!list.length ? <Empty>{t('No versions of this kind yet.')}</Empty> : (
        <ol className="space-y-8" data-testid="release-timeline">
          {byDay(list).map(g => (
            <li key={g.date}>
              <h3 className="mb-3 text-xs font-bold uppercase tracking-wider text-a-muted">{day(g.date)}</h3>
              <ol className="relative space-y-3 border-s-2 border-a-line ps-6">
                {g.changes.map(c => <Release key={c.version} c={c} stamp={stamps[c.version]} />)}
              </ol>
            </li>
          ))}
        </ol>
      )}
      <p className="mt-8 text-center text-xs text-a-faint">{t('Every update that goes live is one version: a new feature raises the middle number (0.5 → 0.6), a fix the last one (0.6.0 → 0.6.1). Times are Bangladesh time (BD).')}</p>
    </div>
  );
};

/**
 * Settings → Version (tab "version", section "version"): where the version history shows. Website: the public
 * /whats-new page and the "v0.6.0 · What's new" badge in the footer. Dashboard: the version link at the foot of the
 * menu with its timeline, and the "new" dot after an update.
 */
export const VersionSettings = ({ doc, update, onOpen }: { doc: SiteDocT; update: (patch: Partial<SiteDocT>) => void; flash?: (k: 'ok' | 'err', t: string) => void; onOpen?: () => void }) => {
  const t = useT();
  const w = whatsNewOf(doc.settings);
  const set = (patch: Partial<typeof w>) => update({ settings: { ...doc.settings, whatsNew: { ...w, ...patch } } });
  const latest = CHANGELOG[0];
  const box = 'rounded-xl border border-a-line p-4';
  return (
    <Card title={<span className="flex flex-wrap items-center gap-2"><History size={18} className="text-fuchsia-600" aria-hidden />{t("Version & what's new")} <Pill tone="fuchsia">v{CURRENT_VERSION}</Pill></span>}
      hint={t('This site is at version {v}. Choose where its history shows. Changes save automatically.', { v: CURRENT_VERSION })}
      action={onOpen && <button type="button" className={btnGhost} onClick={onOpen}>{t("Open What's new")}</button>}>
      <div className="grid gap-3 md:grid-cols-2" data-testid="version-settings">
        <div className={box}>
          <p className="mb-2 flex items-center gap-2 text-sm font-bold text-a-ink"><Globe size={16} className="text-fuchsia-600" aria-hidden />{t('Website')}</p>
          <Toggle checked={w.website} onChange={website => set({ website })}>{t('“What’s new” page and the version in the footer')}</Toggle>
          <p className="mt-2 ps-14 text-xs text-a-faint">{t('Visitors see only the changes they notice. The page is at /whats-new.')}</p>
        </div>
        <div className={box}>
          <p className="mb-2 flex items-center gap-2 text-sm font-bold text-a-ink"><LayoutDashboard size={16} className="text-fuchsia-600" aria-hidden />{t('Dashboard')}</p>
          <div className="space-y-3">
            <Toggle checked={w.dashboard} onChange={dashboard => set({ dashboard })}>{t('Version link and timeline')}</Toggle>
            <Toggle checked={w.badge && w.dashboard} onChange={badge => set({ badge })}>{t('“New” dot after an update')}</Toggle>
          </div>
        </div>
      </div>
      {latest && (
        <div className="mt-4 rounded-xl border border-a-line p-3.5">
          <p className="text-sm font-bold text-a-ink"><span className="font-mono text-fuchsia-600">v{latest.version}</span> · {triIn(latest.title, t.lang)}</p>
          <p className="mt-1 text-sm text-a-ink-2">{triIn(latest.summary, t.lang)}</p>
        </div>
      )}
    </Card>
  );
};
