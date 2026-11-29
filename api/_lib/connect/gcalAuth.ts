/**
 * Google Calendar access for the sync (gcal.ts) and the busy-time check (gcalBusy.ts): the owner's saved Google login
 * (Settings → Integrations → Google Meet & Zoom), the settings document and small API helpers. Tests replace the login.
 */
import { createHash } from 'node:crypto';
import { getDoc, putDoc } from '../store.js';
import { loadIntegrations } from '../integrations.js';
import { cleanGcal, type GcalSettings } from '../../../shared/connect.js';
import type { Range } from '../schedule.js';

export const G = { settings: 'connect/gcal.json', state: 'connect/gcal-state.json' };
export const busyCache = new Map<string, { at: number; ranges: Range[] }>();
export const loadGcal = async (): Promise<GcalSettings> => cleanGcal((await getDoc<GcalSettings>(G.settings))?.data);
export const saveGcal = async (v: unknown): Promise<GcalSettings> => { const s = cleanGcal(v); await putDoc(G.settings, s); busyCache.clear(); return s; };


export const f = async (url: string, init: RequestInit = {}, ms = 15000) => {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), ms);
  try { return await fetch(url, { ...init, signal: ctrl.signal }); } finally { clearTimeout(t); }
};
let tokenCache: { key: string; token: string; until: number } | null = null;

/** An access token from the saved Google login, or null when Google is not connected. Tests pass their own. */
export type GcalDeps = { token: () => Promise<string | null> };
export const defaultDeps: GcalDeps = {
  token: async () => {
    const g = (await loadIntegrations()).google;
    if (!g?.clientId || !g.clientSecret || !g.refreshToken) return null;
    const key = createHash('sha256').update(g.refreshToken).digest('hex');
    if (tokenCache && tokenCache.key === key && tokenCache.until > Date.now()) return tokenCache.token;
    const r = await f('https://oauth2.googleapis.com/token', {
      method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ client_id: g.clientId, client_secret: g.clientSecret, refresh_token: g.refreshToken, grant_type: 'refresh_token' }),
    });
    const j: any = await r.json().catch(() => ({}));
    if (!r.ok || !j.access_token) throw new Error(`Google sign-in: ${String(j.error_description || j.error || r.status).slice(0, 120)}`);
    tokenCache = { key, token: j.access_token, until: Date.now() + Math.max(60, Number(j.expires_in || 3600) - 120) * 1000 };
    return tokenCache.token;
  },
};
let deps: GcalDeps = defaultDeps;
/** The login in use (the real one, or a test's). */
export const gcalToken = () => deps.token();
/** Tests: replace the Google login (null puts the real one back). */
export const setGcalDeps = (d: GcalDeps | null) => { deps = d || defaultDeps; tokenCache = null; busyCache.clear(); };
export const googleReady = async () => { try { return !!(await deps.token()); } catch { return false; } };

export const API = 'https://www.googleapis.com/calendar/v3/calendars';
export const gapi = async (token: string, path: string, init: { method?: string; body?: unknown } = {}) => {
  const r = await f(`${API}/${path}`, {
    method: init.method || 'GET',
    headers: { Authorization: `Bearer ${token}`, ...(init.body ? { 'Content-Type': 'application/json' } : {}) },
    body: init.body ? JSON.stringify(init.body) : undefined,
  });
  const j: any = r.status === 204 ? {} : await r.json().catch(() => ({}));
  return { status: r.status, ok: r.ok, j };
};
export const gErr = (x: { status: number; j: any }) => new Error(`Google Calendar: ${String(x.j?.error?.message || x.status).slice(0, 160)}`);

