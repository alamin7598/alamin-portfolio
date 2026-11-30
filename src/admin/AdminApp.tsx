import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AlertTriangle, ArrowLeft, DatabaseZap, KeyRound, Loader2, LockKeyhole, ShieldCheck } from 'lucide-react';
import { adminApi } from './api';
import { Dashboard } from './Dashboard';
import { btnPrimary, input, label } from './ui';
import { ADMIN_LANGS, AdminLangProvider, isAdminLang, translate, useT, type AdminLang } from './i18n';
import type { Me } from '../../shared/users';
import { InviteScreen, takeInviteToken } from './users/InviteScreen';

/** `staffLogins`: Users & roles is on (the form asks for an email too); `user`: a staff member is signed in. */
type Status = { configured: boolean; setupRequired: boolean; authed: boolean; setupKeySet: boolean; staffLogins?: boolean; user?: Me };

/* The dashboard language lives in the same 'admin-prefs' JSON the dashboard uses, so a choice made here carries over. */
const PREFS_KEY = 'admin-prefs';
const readPrefs = (): Record<string, unknown> => {
  try { const v = JSON.parse(localStorage.getItem(PREFS_KEY) || '{}'); return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; }
  catch { return {}; }
};
const readLang = (): AdminLang => { const l = readPrefs().lang; return isAdminLang(l) ? l : 'en'; };
const saveLang = (lang: AdminLang) => { try { localStorage.setItem(PREFS_KEY, JSON.stringify({ ...readPrefs(), lang })); } catch { /* ignore */ } };

const Shell = ({ children, exit, onLang }: { children: React.ReactNode; exit: () => void; onLang: (l: AdminLang) => void }) => {
  const t = useT();
  const dir = ADMIN_LANGS.find(l => l.id === t.lang)?.dir || 'ltr';
  // Arabic: the whole page reads right to left while the sign-in screen is open (the website's setting comes back after).
  useEffect(() => {
    const root = document.documentElement;
    const prev = root.getAttribute('dir'); const prevLang = root.lang;
    root.setAttribute('dir', dir); root.lang = t.lang;
    return () => { if (prev) root.setAttribute('dir', prev); else root.removeAttribute('dir'); root.lang = prevLang; };
  }, [dir, t.lang]);
  return (
    <div lang={t.lang} dir={dir} className={`admin-ui flex min-h-screen items-center justify-center bg-a-page px-5 py-12 text-a-ink-2 ${t.lang === 'bn' ? 'admin-bn' : ''} ${t.lang === 'ar' ? 'admin-ar' : ''}`}>
      <div className="w-full max-w-md">
        <button onClick={exit} className="mb-6 inline-flex items-center gap-2 text-xs font-bold text-fuchsia-300 hover:underline"><ArrowLeft size={14} className="rtl:-scale-x-100" />{t('Back to site')}</button>
        <div className="relative rounded-3xl border border-fuchsia-500/20 bg-a-surface p-7 shadow-2xl shadow-fuchsia-900/30">
          <div role="group" aria-label={t('Dashboard language')} className="mb-5 flex justify-end">
            <div className="inline-flex rounded-full border border-white/10 bg-white/[0.06] p-0.5 text-xs font-semibold">
              {ADMIN_LANGS.map(l => (
                <button key={l.id} type="button" lang={l.id} aria-pressed={t.lang === l.id} onClick={() => onLang(l.id)} data-testid={`login-lang-${l.id}`}
                  className={`rounded-full px-2.5 py-1 transition ${t.lang === l.id ? 'bg-white text-[#1b0b3a]' : 'text-white/70 hover:text-white'}`}>{l.label}</button>
              ))}
            </div>
          </div>
          {children}
        </div>
      </div>
    </div>
  );
};

const Icon = ({ children }: { children: React.ReactNode }) => (
  <span className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-purple-600 to-fuchsia-600 text-white shadow-lg shadow-fuchsia-900/40">{children}</span>
);

export const AdminApp = ({ exit }: { exit: () => void }) => {
  const [status, setStatus] = useState<Status | null>(null);
  const [fatal, setFatal] = useState('');
  const [pw, setPw] = useState('');
  const [pw2, setPw2] = useState('');
  const [key, setKey] = useState('');
  const [email, setEmail] = useState('');
  // A set-password link (/index.html?invite=…#admin): read once, then taken out of the address bar
  const [invite, setInvite] = useState<string>(takeInviteToken);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [lang, setLangState] = useState<AdminLang>(readLang);
  const setLang = (l: AdminLang) => { setLangState(l); saveLang(l); };
  // Through a ref, so messages set from async handlers use the language chosen now.
  const langRef = useRef(lang); langRef.current = lang;
  const t = (k: string, vars?: Record<string, string | number>) => translate(langRef.current, k, vars);

  const refresh = useCallback(async () => {
    try { setStatus(await adminApi<Status>('status')); setFatal(''); }
    catch { setFatal(t('Could not reach the server. Check your connection and reload.')); }
  }, []);
  useEffect(() => { refresh(); }, [refresh]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr('');
    if (status?.setupRequired) {
      if (pw.length < 10) return setErr(t('Use at least 10 characters.'));
      if (pw !== pw2) return setErr(t('The two passwords do not match.'));
    }
    setBusy(true);
    try {
      await adminApi(status?.setupRequired ? 'setup' : 'login', status?.setupRequired ? { key, password: pw } : { password: pw, ...(status?.staffLogins && email.trim() ? { email: email.trim() } : {}) });
      setPw(''); setPw2(''); setKey('');
      await refresh();
    } catch (e2) { setErr((e2 as Error).message); } finally { setBusy(false); }
  };

  const shell = (children: React.ReactNode) => <Shell exit={exit} onLang={setLang}>{children}</Shell>;
  /** Puts JSX (bold words, code) into a translated sentence at its {placeholders}. */
  const fill = (text: string, parts: Record<string, React.ReactNode>) =>
    text.split(/(\{\w+\})/).map((x, i) => { const m = /^\{(\w+)\}$/.exec(x); return m && m[1] in parts ? <React.Fragment key={i}>{parts[m[1]]}</React.Fragment> : x; });

  const screen = () => {
    if (fatal) return shell(<p className="text-sm text-red-300">{fatal}</p>);
    if (!status) return shell(<div className="flex justify-center py-6"><Loader2 className="animate-spin text-fuchsia-400" /></div>);

    if (!status.configured) {
      return shell(<>
        <Icon><DatabaseZap size={22} /></Icon>
        <h1 className="font-display text-xl font-bold text-a-ink">{t('Storage is not connected')}</h1>
        <p className="mt-2 text-sm leading-relaxed text-a-muted">{t('The dashboard keeps its data in the storage chosen by DB_DRIVER: a folder on the server, MySQL, Postgres or Vercel Blob. Set it in the host’s environment variables, then restart the app.')}</p>
        <ol className="mt-4 list-decimal space-y-1.5 ps-5 text-sm text-a-ink-2">
          <li>{fill(t('Hostinger: {path} → {vars}: DB_DRIVER = file (or mysql with DATABASE_URL)'), { path: <b>Websites → Node.js</b>, vars: <b>Environment variables</b> })}</li>
          <li>{fill(t('Vercel: {path}: DB_DRIVER = postgres with DATABASE_URL'), { path: <b>Settings → Environment Variables</b> })}</li>
          <li>{fill(t('Restart or redeploy, then open {path} again'), { path: <code className="rounded bg-a-hover px-1">/#admin</code> })}</li>
        </ol>
      </>);
    }

    if (invite && !status.setupRequired) return shell(<InviteScreen token={invite} onDone={async () => { setInvite(''); await refresh(); }} onCancel={() => setInvite('')} />);

    if (status.authed) return <Dashboard key={status.user?.kind === 'staff' ? status.user.id : 'owner'} me={status.user} exit={exit} onLogout={async () => { await adminApi('logout', {}).catch(() => undefined); await refresh(); setLangState(readLang()); }} />;

    if (status.setupRequired && !status.setupKeySet) {
      return shell(<>
        <Icon><AlertTriangle size={22} /></Icon>
        <h1 className="font-display text-xl font-bold text-a-ink">{t('Setup is locked')}</h1>
        <p className="mt-2 text-sm text-a-muted">{fill(t('No admin password exists yet and no setup key is configured on the server, so nobody can create one. Add the {env} environment variable in Vercel and redeploy.'), { env: <code className="rounded bg-a-hover px-1">ADMIN_SETUP_KEY</code> })}</p>
      </>);
    }

    const setup = status.setupRequired;
    return shell(<>
      <Icon>{setup ? <ShieldCheck size={22} /> : <LockKeyhole size={22} />}</Icon>
      <h1 className="font-display text-xl font-bold text-a-ink">{setup ? t('Create the owner account') : status.staffLogins ? t('Sign in') : t('Owner sign in')}</h1>
      <p className="mt-1 text-sm text-a-muted">{setup ? t('One-time setup. Only the person with the setup key can do this, and it works only once.') : status.staffLogins ? t('Team members sign in with their email and password. The owner leaves the email empty.') : t('This dashboard is private. Enter the owner password to continue.')}</p>
      <form onSubmit={submit} className="mt-5 space-y-4">
        {!setup && status.staffLogins && <div><label className={label} htmlFor="login-email">{t('Email (team members)')}</label><input id="login-email" className={input} type="email" autoComplete="username" value={email} onChange={e => setEmail(e.target.value)} placeholder={t('Leave empty for the owner')} data-testid="login-email" /></div>}
        {setup && <div><label className={label}>{t('Setup key')}</label><input className={input} type="password" autoComplete="off" value={key} onChange={e => setKey(e.target.value)} required /></div>}
        <div><label className={label}>{setup ? t('New password (min 10 characters)') : t('Password')}</label><input className={input} type="password" autoComplete={setup ? 'new-password' : 'current-password'} value={pw} onChange={e => setPw(e.target.value)} required autoFocus /></div>
        {setup && <div><label className={label}>{t('Repeat password')}</label><input className={input} type="password" autoComplete="new-password" value={pw2} onChange={e => setPw2(e.target.value)} required /></div>}
        {err && <p role="alert" className="text-xs text-red-300">{err}</p>}
        <button type="submit" disabled={busy} className={`${btnPrimary} w-full justify-center py-3 disabled:opacity-60`}>{busy ? <Loader2 size={14} className="animate-spin" /> : <KeyRound size={14} />}{setup ? t('Create & sign in') : t('Sign in')}</button>
      </form>
    </>);
  };

  return <AdminLangProvider value={lang}>{screen()}</AdminLangProvider>;
};
