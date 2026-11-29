import { ConflictError, createDoc, getDoc, getDocForUpdate, isConfigured, putDoc } from './store.js';
import { CURRENT_VERSION } from '../../shared/changelog.js';
import type { DeployRec } from '../../shared/deployStamp.js';

/**
 * The "Live" stamp of the version history (Dashboard → What's new). The first time a server answers with a version
 * it records { version, liveAt, buildStartedAt } in private/deploys.json (newest first, capped). Restarts and later
 * instances of the same version change nothing, so each version is recorded once.
 *
 * Build start: `npm install` writes .build-started (package.json "preinstall") and the build copies it into
 * dist/build-info.json (scripts/build-stamp.mjs). Our Node server reads that file from disk; on Vercel it is fetched
 * from the same deployment, like the HTML shell (api/_lib/seo.ts). Vercel preview deployments share the live
 * database, so they never record (VERCEL_ENV other than "production").
 */
const DOC = 'private/deploys.json';
const MAX = 60;
type DeploysDoc = { list: DeployRec[] };

const okIso = (v: unknown) => typeof v === 'string' && v.length <= 40 && Number.isFinite(Date.parse(v));
const clean = (list: unknown): DeployRec[] => (Array.isArray(list) ? list : [])
  .filter((d: any) => d && typeof d.version === 'string' && /^\d+\.\d+\.\d+$/.test(d.version) && okIso(d.liveAt))
  .map((d: any) => ({ version: d.version, liveAt: d.liveAt, ...(okIso(d.buildStartedAt) ? { buildStartedAt: d.buildStartedAt } : {}), ...(d.host === 'node' || d.host === 'vercel' ? { host: d.host } : {}) }));

/** Every recorded deploy, newest first. */
export const loadDeploys = async (): Promise<DeployRec[]> => (isConfigured() ? clean((await getDoc<DeploysDoc>(DOC).catch(() => null))?.data.list) : []);

/** Records a version's first start; returns the record kept for it (the earlier one when it was already there). */
export const recordDeploy = async (rec: DeployRec): Promise<DeployRec> => {
  for (let attempt = 0; attempt < 8; attempt++) {
    const cur = await getDocForUpdate<DeploysDoc>(DOC);
    const list = clean(cur?.data.list);
    const had = list.find(d => d.version === rec.version);
    if (had) return had;
    const next = [rec, ...list].sort((a, b) => b.liveAt.localeCompare(a.liveAt)).slice(0, MAX);
    try {
      if (cur) await putDoc(DOC, { list: next }, { ifMatch: cur.etag });
      else await createDoc(DOC, { list: next });
      return rec;
    } catch (e) {
      if (e instanceof ConflictError) { await new Promise(r => setTimeout(r, 30 + Math.random() * 90)); continue; }
      throw e;
    }
  }
  return rec; // busy: only the version history misses this start
};

/** dist/build-info.json of this build: when it began (only trusted when it is for the version that runs). */
export const readBuildInfo = async (origin: string): Promise<{ buildStartedAt?: string }> => {
  try {
    const dir = process.env.STATIC_DIR;
    if (!dir && !process.env.VERCEL) return {}; // tests, local dev: no build to ask
    const raw = dir
      ? await import('node:fs/promises').then(fs => fs.readFile(`${dir}/build-info.json`, 'utf8'))
      : await fetch(`${origin}/build-info.json`, { headers: { 'x-build-info': '1' }, signal: AbortSignal.timeout(3000) }).then(r => (r.ok ? r.text() : '{}'));
    const j = JSON.parse(raw);
    return j?.version === CURRENT_VERSION && okIso(j.buildStartedAt) ? { buildStartedAt: new Date(j.buildStartedAt).toISOString() } : {};
  } catch { return {}; }
};

/** Should this server record its start? Not without storage, and not on a Vercel preview. */
export const recordsDeploys = () => isConfigured() && (!process.env.VERCEL_ENV || process.env.VERCEL_ENV === 'production');

let stamped: Promise<void> | null = null;
/**
 * Called by the public pages and the dashboard API on their first request (and by server/index.mjs right after it
 * starts listening). Once per process; never throws, never delays the request (not awaited by callers).
 */
export const stampLive = (origin: string, now = new Date()) => {
  if (!recordsDeploys()) return Promise.resolve();
  stamped ??= (async () => {
    const info = await readBuildInfo(origin);
    await recordDeploy({ version: CURRENT_VERSION, liveAt: now.toISOString(), ...info, host: process.env.VERCEL ? 'vercel' : 'node' });
  })().catch(e => { console.error('[deploy] not recorded:', e instanceof Error ? e.message : e); });
  return stamped;
};
/** For tests: forget that this process already stamped. */
export const resetStamp = () => { stamped = null; };
