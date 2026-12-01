import { translate } from './i18n';
/** The dashboard's language as set on <html lang> (src/admin/Dashboard.tsx). */
export const uiLang = (): 'en' | 'bn' | 'ar' => { const l = typeof document !== 'undefined' ? document.documentElement.lang : ''; return l === 'bn' || l === 'ar' ? l : 'en'; };
export class AdminError extends Error {
  constructor(message: string, public code = '', public status = 0) { super(message); }
}

// Held strictly in JS memory (never localStorage/sessionStorage) as a fallback when
// browsers block third-party/iframe cookies (e.g. embedded preview windows).
let sessionToken = '';
export const getSessionToken = () => sessionToken;
export const setSessionToken = (t: string) => { sessionToken = t; };

const TOKEN_ACTIONS = new Set(['setup', 'login', 'password_change', 'sessions_revoke', 'usr_invite_accept']);

/** Calls /api/admin. Uses HttpOnly cookie + in-memory Bearer fallback; mutations also send the CSRF header. */
export const adminApi = async <T = any>(action: string, body?: unknown, query = ''): Promise<T> => {
  const post = body !== undefined;
  const r = await fetch(`/api/admin?action=${action}${query}`, {
    method: post ? 'POST' : 'GET',
    credentials: 'include',
    headers: {
      'X-Requested-With': 'portfolio-admin',
      ...(sessionToken ? { Authorization: `Bearer ${sessionToken}` } : {}),
      ...(post ? { 'Content-Type': 'application/json' } : {}),
    },
    body: post ? JSON.stringify(body) : undefined,
  });
  const j = await r.json().catch(() => ({}));
  if (action === 'logout') sessionToken = '';
  else if (r.ok && TOKEN_ACTIONS.has(action) && typeof j.token === 'string' && j.token) sessionToken = j.token;
  else if (r.status === 401 && action !== 'login' && action !== 'password_change') sessionToken = '';
  // Server messages are English; show them in the dashboard's language when the dictionary has them.
  if (!r.ok) throw new AdminError(j.error ? translate(uiLang(), j.error) : translate(uiLang(), 'Request failed ({status})', { status: r.status }), j.code, r.status);
  return j as T;
};
