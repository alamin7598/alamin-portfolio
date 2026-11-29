/**
 * When each version went live (Dashboard → What's new): the server records the first start of every version
 * (api/_lib/deploys.ts, doc private/deploys.json); the timeline shows "Live since …" for the running one, how long
 * its deploy took when the build start is known, and otherwise when the version was merged. Always in Bangladesh
 * time (the owner works from Dhaka), with the viewer's own time beside it when their device is elsewhere.
 * Client-safe: no server imports.
 */
import { mergedAtOf, type Change } from './changelog.js';

export const DEV_TIME_ZONE = 'Asia/Dhaka';

/** One recorded deploy: the version, when its server first answered, and when its build began (if known). */
export type DeployRec = { version: string; liveAt: string; buildStartedAt?: string; host?: 'node' | 'vercel' };

/** One version's stamp: a recorded deploy (with its duration when known), or only when it was merged. */
export type ReleaseStamp = { kind: 'deploy'; at: string; ms?: number } | { kind: 'merged'; at: string };

/** How long a deploy took: "3m 49s", "48s", "1h 2m". */
export const formatDuration = (ms: number) => {
  const s = Math.max(0, Math.round(ms / 1000));
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
  return h ? `${h}h ${m}m` : m ? `${m}m ${sec}s` : `${sec}s`;
};

/** "09:41 PM" in a time zone. */
export const clockTime = (iso: string, timeZone = DEV_TIME_ZONE, locale = 'en-US') =>
  new Intl.DateTimeFormat(locale, { hour: '2-digit', minute: '2-digit', hour12: true, timeZone }).format(new Date(iso));

/** "29 Nov 2026" in a time zone. */
export const dayLabel = (iso: string, timeZone = DEV_TIME_ZONE, locale = 'en-GB') =>
  new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short', year: 'numeric', timeZone }).format(new Date(iso));

/** YYYY-MM-DD in a time zone (to tell whether two moments fall on the same day there). */
export const ymdIn = (iso: string, timeZone = DEV_TIME_ZONE) => {
  try { return new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(iso)); }
  catch { return iso.slice(0, 10); }
};

/** A deploy's duration, only when both times are known and sensible (under a day). */
export const deployMs = (d: DeployRec): number | undefined => {
  const a = Date.parse(d.buildStartedAt || ''), b = Date.parse(d.liveAt);
  return Number.isFinite(a) && Number.isFinite(b) && b >= a && b - a < 86_400_000 ? b - a : undefined;
};

/**
 * Each version's stamp: its first recorded deploy, else when it was merged (the changelog's date and time).
 * `deploys` may come in any order.
 */
export const releaseStamps = (changes: Change[], deploys: DeployRec[]): Record<string, ReleaseStamp> => {
  const first = new Map<string, DeployRec>();
  for (const d of deploys) {
    const cur = first.get(d.version);
    if (!cur || d.liveAt < cur.liveAt) first.set(d.version, d);
  }
  const out: Record<string, ReleaseStamp> = {};
  for (const c of changes) {
    const d = first.get(c.version);
    out[c.version] = d ? { kind: 'deploy', at: d.liveAt, ms: deployMs(d) } : { kind: 'merged', at: mergedAtOf(c) };
  }
  return out;
};
