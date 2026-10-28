import React, { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, ArrowLeft, DatabaseZap, KeyRound, Loader2, LockKeyhole, ShieldCheck } from 'lucide-react';
import { adminApi } from './api';
import { Dashboard } from './Dashboard';
import { btnPrimary, input, label } from './ui';

type Status = { configured: boolean; setupRequired: boolean; authed: boolean; setupKeySet: boolean };

const Shell = ({ children, exit }: { children: React.ReactNode; exit: () => void }) => (
  <div className="flex min-h-screen items-center justify-center bg-[#07011a] px-5 py-12 text-slate-200">
    <div className="w-full max-w-md">
      <button onClick={exit} className="mb-6 inline-flex items-center gap-2 text-xs font-bold text-fuchsia-300 hover:underline"><ArrowLeft size={14} />Back to site</button>
      <div className="rounded-3xl border border-fuchsia-500/20 bg-[#12042b]/80 p-7 shadow-2xl shadow-fuchsia-900/30">{children}</div>
    </div>
  </div>
);

const Icon = ({ children }: { children: React.ReactNode }) => (
  <span className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-purple-600 to-fuchsia-600 text-white shadow-lg shadow-fuchsia-900/40">{children}</span>
);

export const AdminApp = ({ exit }: { exit: () => void }) => {
  const [status, setStatus] = useState<Status | null>(null);
  const [fatal, setFatal] = useState('');
  const [pw, setPw] = useState('');
  const [pw2, setPw2] = useState('');
  const [key, setKey] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  const refresh = useCallback(async () => {
    try { setStatus(await adminApi<Status>('status')); setFatal(''); }
    catch { setFatal('Could not reach the server. Check your connection and reload.'); }
  }, []);
  useEffect(() => { refresh(); }, [refresh]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr('');
    if (status?.setupRequired) {
      if (pw.length < 10) return setErr('Use at least 10 characters.');
      if (pw !== pw2) return setErr('The two passwords do not match.');
    }
    setBusy(true);
    try {
      await adminApi(status?.setupRequired ? 'setup' : 'login', status?.setupRequired ? { key, password: pw } : { password: pw });
      setPw(''); setPw2(''); setKey('');
      await refresh();
    } catch (e2) { setErr((e2 as Error).message); } finally { setBusy(false); }
  };

  if (fatal) return <Shell exit={exit}><p className="text-sm text-red-300">{fatal}</p></Shell>;
  if (!status) return <Shell exit={exit}><div className="flex justify-center py-6"><Loader2 className="animate-spin text-fuchsia-400" /></div></Shell>;

  if (!status.configured) {
    return (
      <Shell exit={exit}>
        <Icon><DatabaseZap size={22} /></Icon>
        <h1 className="font-display text-xl font-bold text-white">Storage is not connected</h1>
        <p className="mt-2 text-sm leading-relaxed text-slate-400">The dashboard keeps its data in a private Vercel Blob store. Create one and connect it to this project, then reload this page.</p>
        <ol className="mt-4 list-decimal space-y-1.5 pl-5 text-sm text-slate-300">
          <li>Vercel → <b>Storage</b> → <b>Create Database</b> → <b>Blob</b></li>
          <li>Choose <b>Private</b> access and connect it to <b>alamin-portfolio</b></li>
          <li>Redeploy, then open <code className="rounded bg-white/10 px-1">/#admin</code> again</li>
        </ol>
      </Shell>
    );
  }

  if (status.authed) return <Dashboard exit={exit} onLogout={async () => { await adminApi('logout', {}).catch(() => undefined); await refresh(); }} />;

  if (status.setupRequired && !status.setupKeySet) {
    return (
      <Shell exit={exit}>
        <Icon><AlertTriangle size={22} /></Icon>
        <h1 className="font-display text-xl font-bold text-white">Setup is locked</h1>
        <p className="mt-2 text-sm text-slate-400">No admin password exists yet and no setup key is configured on the server, so nobody can create one. Add the <code className="rounded bg-white/10 px-1">ADMIN_SETUP_KEY</code> environment variable in Vercel and redeploy.</p>
      </Shell>
    );
  }

  const setup = status.setupRequired;
  return (
    <Shell exit={exit}>
      <Icon>{setup ? <ShieldCheck size={22} /> : <LockKeyhole size={22} />}</Icon>
      <h1 className="font-display text-xl font-bold text-white">{setup ? 'Create the owner account' : 'Owner sign in'}</h1>
      <p className="mt-1 text-sm text-slate-400">{setup ? 'One-time setup. Only the person with the setup key can do this, and it works only once.' : 'This dashboard is private. Enter the owner password to continue.'}</p>
      <form onSubmit={submit} className="mt-5 space-y-4">
        {setup && <div><label className={label}>Setup key</label><input className={input} type="password" autoComplete="off" value={key} onChange={e => setKey(e.target.value)} required /></div>}
        <div><label className={label}>{setup ? 'New password (min 10 characters)' : 'Password'}</label><input className={input} type="password" autoComplete={setup ? 'new-password' : 'current-password'} value={pw} onChange={e => setPw(e.target.value)} required autoFocus /></div>
        {setup && <div><label className={label}>Repeat password</label><input className={input} type="password" autoComplete="new-password" value={pw2} onChange={e => setPw2(e.target.value)} required /></div>}
        {err && <p role="alert" className="text-xs text-red-300">{err}</p>}
        <button type="submit" disabled={busy} className={`${btnPrimary} w-full justify-center py-3 disabled:opacity-60`}>{busy ? <Loader2 size={14} className="animate-spin" /> : <KeyRound size={14} />}{setup ? 'Create & sign in' : 'Sign in'}</button>
      </form>
    </Shell>
  );
};
