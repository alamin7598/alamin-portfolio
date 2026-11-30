import React, { useEffect, useState } from 'react';
import { KeyRound, Loader2, UserRound } from 'lucide-react';
import { adminApi } from '../api';
import { useT } from '../i18n';
import { btnGhost, btnPrimary, input, label } from '../ui';
import { MIN_PASSWORD } from '../../../shared/users';

/**
 * The set-password link a staff member gets from the owner (/index.html?invite=…#admin). The token is read once and
 * taken out of the address bar at once, so it is not kept in the history or shared by accident.
 */
export const takeInviteToken = (): string => {
  if (typeof window === 'undefined') return '';
  try {
    const u = new URL(window.location.href);
    const tok = u.searchParams.get('invite') || '';
    if (!u.searchParams.has('invite')) return '';
    u.searchParams.delete('invite');
    window.history.replaceState(window.history.state, '', `${u.pathname}${u.search}${u.hash || '#admin'}`);
    return /^[A-Za-z0-9_-]{40,60}$/.test(tok) ? tok : '';
  } catch { return ''; }
};

export const InviteScreen = ({ token, onDone, onCancel }: { token: string; onDone: () => void; onCancel: () => void }) => {
  const t = useT();
  const [info, setInfo] = useState<{ name: string; email: string; kind: 'invite' | 'reset' } | null>(null);
  const [err, setErr] = useState('');
  const [dead, setDead] = useState(false);
  const [pw, setPw] = useState(''); const [pw2, setPw2] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    adminApi<{ name: string; email: string; kind: 'invite' | 'reset' }>('usr_invite_info', { token })
      .then(setInfo).catch(e => { setErr(e.message); setDead(true); });
  }, [token]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr('');
    if (pw.length < MIN_PASSWORD) return setErr(t('Use at least 10 characters.'));
    if (pw !== pw2) return setErr(t('The two passwords do not match.'));
    setBusy(true);
    try { await adminApi('usr_invite_accept', { token, password: pw }); setPw(''); setPw2(''); onDone(); }
    catch (x: any) { setErr(x.message); if (x.code === 'invite_invalid') setDead(true); }
    finally { setBusy(false); }
  };

  return (
    <div data-testid="invite-screen">
      <span className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-purple-600 to-fuchsia-600 text-white shadow-lg shadow-fuchsia-900/40"><UserRound size={22} /></span>
      <h1 className="font-display text-xl font-bold text-a-ink">{info?.kind === 'reset' ? t('Set a new password') : t('Welcome to the team')}</h1>
      {!info && !dead && <div className="flex justify-center py-6"><Loader2 className="animate-spin text-fuchsia-400" /></div>}
      {info && <p className="mt-1 text-sm text-a-muted">{t('Hello {name}. Choose your password; you sign in with {email}.', { name: info.name, email: info.email })}</p>}
      {dead ? (
        <>
          <p role="alert" className="mt-4 text-sm text-red-300">{err}</p>
          <button type="button" onClick={onCancel} className={`${btnGhost} mt-5 w-full justify-center`}>{t('Go to sign in')}</button>
        </>
      ) : info && (
        <form onSubmit={submit} className="mt-5 space-y-4">
          <input type="email" autoComplete="username" value={info.email} readOnly hidden />
          <div><label className={label} htmlFor="inv-pw">{t('New password (min 10 characters)')}</label><input id="inv-pw" className={input} type="password" autoComplete="new-password" value={pw} onChange={e => setPw(e.target.value)} required autoFocus /></div>
          <div><label className={label} htmlFor="inv-pw2">{t('Repeat password')}</label><input id="inv-pw2" className={input} type="password" autoComplete="new-password" value={pw2} onChange={e => setPw2(e.target.value)} required /></div>
          {err && <p role="alert" className="text-xs text-red-300">{err}</p>}
          <button type="submit" disabled={busy} className={`${btnPrimary} w-full justify-center py-3 disabled:opacity-60`}>{busy ? <Loader2 size={14} className="animate-spin" /> : <KeyRound size={14} />}{t('Save password & sign in')}</button>
        </form>
      )}
    </div>
  );
};
