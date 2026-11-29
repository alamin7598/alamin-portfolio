import { translate } from './i18n';
/** The dashboard's language as set on <html lang> (src/admin/Dashboard.tsx). */
export const uiLang = (): 'en' | 'bn' | 'ar' => { const l = typeof document !== 'undefined' ? document.documentElement.lang : ''; return l === 'bn' || l === 'ar' ? l : 'en'; };
export class AdminError extends Error {
  constructor(message: string, public code = '', public status = 0) { super(message); }
}

/** Calls /api/admin. The session lives in an HttpOnly cookie; mutations also send the CSRF header. */
export const adminApi = async <T = any>(action: string, body?: unknown, query = ''): Promise<T> => {
  const post = body !== undefined;
  const r = await fetch(`/api/admin?action=${action}${query}`, {
    method: post ? 'POST' : 'GET',
    credentials: 'same-origin',
    headers: { 'X-Requested-With': 'portfolio-admin', ...(post ? { 'Content-Type': 'application/json' } : {}) },
    body: post ? JSON.stringify(body) : undefined,
  });
  const j = await r.json().catch(() => ({}));
  // Server messages are English; show them in the dashboard's language when the dictionary has them.
  if (!r.ok) throw new AdminError(j.error ? translate(uiLang(), j.error) : translate(uiLang(), 'Request failed ({status})', { status: r.status }), j.code, r.status);
  return j as T;
};
