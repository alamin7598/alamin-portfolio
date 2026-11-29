import React, { useEffect, useState } from 'react';
import { Check, KeyRound, Loader2, LogOut, Monitor, Moon, ShieldCheck, Sun, UserRound } from 'lucide-react';
import { adminApi } from '../api';
import { ADMIN_LANGS, useT, type AdminLang } from '../i18n';
import { Card, Field, PageHead, Pill, btnGhost, btnPrimary, input } from '../ui';
import { TEXT_SIZES, THEMES, type Prefs } from './prefs';

export type AccountInfo = { displayName: string; passwordSetAt: string; signIns: { at: string; ip: string; current: boolean }[] };
const LOCALE = { en: 'en-GB', bn: 'bn-BD-u-nu-latn', ar: 'ar-u-nu-latn' } as const;

/** Initials for the round avatar ("Al Amin" → "AA"). */
export const initials = (name: string) => {
  const w = name.trim().split(/\s+/).filter(Boolean);
  return ((w[0]?.[0] || '') + (w.length > 1 ? w[w.length - 1][0] : '')).toUpperCase() || 'A';
};

/**
 * Dashboard → Account (opened from the avatar menu, like the owner's other project): the name shown in the dashboard,
 * this browser's display choices, the password, and where the dashboard was opened lately.
 */
export const AccountPage = ({ info, onName, prefs, setPrefs, flash, onLogout }: {
  info: AccountInfo | null; onName: (name: string) => void; prefs: Prefs; setPrefs: (p: Partial<Prefs>) => void;
  flash: (k: 'ok' | 'err', text: string) => void; onLogout: () => void;
}) => {
  const t = useT();
  const [name, setName] = useState(info?.displayName || '');
  useEffect(() => { if (info) setName(info.displayName); }, [info?.displayName]); // eslint-disable-line react-hooks/exhaustive-deps
  const [savingName, setSavingName] = useState(false);
  const [cur, setCur] = useState(''); const [n1, setN1] = useState(''); const [n2, setN2] = useState('');
  const [busy, setBusy] = useState(false);
  const fmt = (iso: string) => (iso ? new Date(iso).toLocaleString(LOCALE[t.lang], { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—');

  const saveName = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingName(true);
    try { const r = await adminApi<{ displayName: string }>('account_save', { displayName: name }); onName(r.displayName); setName(r.displayName); flash('ok', t('Name saved.')); }
    catch (x: any) { flash('err', x.message); } finally { setSavingName(false); }
  };
  const changePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    if (n1.length < 10) return flash('err', t('Use a password of at least 10 characters.'));
    if (n1 !== n2) return flash('err', t('The new passwords do not match.'));
    setBusy(true);
    try { await adminApi('password_change', { current: cur, password: n1 }); setCur(''); setN1(''); setN2(''); flash('ok', t('Password changed. Other devices were signed out.')); }
    catch (x: any) { flash('err', x.message); } finally { setBusy(false); }
  };
  const choice = (on: boolean) => `inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-sm font-semibold transition-colors ${on ? 'border-fuchsia-500 bg-fuchsia-500/12 text-a-ink' : 'border-a-line bg-a-surface text-a-muted hover:bg-a-hover hover:text-a-ink'}`;

  return (
    <div className="mx-auto max-w-3xl">
      <PageHead title={t('Account')} sub={t('Your name in the dashboard, how the dashboard looks on this device, and your password.')} />
      <div className="space-y-6">
        <Card title={t('Profile')}>
          <form onSubmit={saveName} className="flex flex-col gap-4 sm:flex-row sm:items-start">
            <span className="grid h-16 w-16 shrink-0 place-items-center rounded-full bg-gradient-to-br from-purple-600 via-fuchsia-600 to-amber-400 font-display text-xl font-extrabold text-white shadow-lg shadow-fuchsia-900/25 sm:mt-3" aria-hidden>{initials(name || info?.displayName || '')}</span>
            <Field label={t('Display name')} className="min-w-0 flex-1" hint={t('Shown in the top bar and the account menu. The name on the website is set in Settings → Profile & business.')}>
              <input className={input} value={name} maxLength={60} onChange={e => setName(e.target.value)} required autoComplete="name" />
            </Field>
            <button className={`${btnPrimary} sm:mt-[1.85rem]`} type="submit" disabled={savingName || !name.trim() || name.trim() === info?.displayName}>{savingName ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />}{t('Save')}</button>
          </form>
        </Card>

        <Card title={t('Display on this device')} hint={t('Kept in this browser only. The same choices are in the round tools at the top.')}>
          <div className="space-y-4">
            <div role="radiogroup" aria-label={t('Language')} className="flex flex-wrap gap-2">
              {ADMIN_LANGS.map(l => <button key={l.id} type="button" role="radio" aria-checked={prefs.lang === l.id} lang={l.id} onClick={() => setPrefs({ lang: l.id as AdminLang })} className={choice(prefs.lang === l.id)}>{l.label}</button>)}
            </div>
            <div role="radiogroup" aria-label={t('Text size')} className="flex flex-wrap gap-2">
              {TEXT_SIZES.map(s => <button key={s.id} type="button" role="radio" aria-checked={prefs.size === s.id} onClick={() => setPrefs({ size: s.id })} className={choice(prefs.size === s.id)}><span className={s.cls}>{t(s.label)}</span></button>)}
            </div>
            <div role="radiogroup" aria-label={t('Theme')} className="flex flex-wrap gap-2">
              {THEMES.map(c => { const Icon = c.id === 'light' ? Sun : c.id === 'dark' ? Moon : Monitor; return <button key={c.id} type="button" role="radio" aria-checked={prefs.theme === c.id} onClick={() => setPrefs({ theme: c.id })} className={choice(prefs.theme === c.id)}><Icon size={15} />{t(c.label)}</button>; })}
            </div>
          </div>
        </Card>

        <Card title={t('Change password')} hint={info?.passwordSetAt ? t('Password last set: {date}', { date: fmt(info.passwordSetAt) }) : undefined}>
          <form onSubmit={changePassword} className="grid gap-4 sm:grid-cols-3">
            <Field label={t('Current password')}><input type="password" className={input} value={cur} onChange={e => setCur(e.target.value)} required autoComplete="current-password" /></Field>
            <Field label={t('New password (min 10)')}><input type="password" className={input} value={n1} onChange={e => setN1(e.target.value)} required minLength={10} autoComplete="new-password" /></Field>
            <Field label={t('Repeat new password')}><input type="password" className={input} value={n2} onChange={e => setN2(e.target.value)} required autoComplete="new-password" /></Field>
            <div className="sm:col-span-3"><button className={btnPrimary} type="submit" disabled={busy}>{busy ? <Loader2 size={14} className="animate-spin" /> : <KeyRound size={14} />}{t('Update password')}</button></div>
          </form>
        </Card>

        <Card title={t('Recent sign-ins')} hint={t('Addresses that signed in during the last 30 days (the end of each address is hidden).')}>
          {!info ? <div className="flex justify-center py-4"><Loader2 className="animate-spin text-fuchsia-400" /></div>
            : !info.signIns.length ? <p className="text-sm text-a-muted">{t('No sign-ins recorded yet.')}</p>
              : (
                <ul className="divide-y divide-[var(--a-line)] rounded-xl border border-a-line">
                  {info.signIns.map((s, i) => (
                    <li key={i} className="flex items-center gap-3 px-4 py-3">
                      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-a-hover text-a-muted"><ShieldCheck size={16} /></span>
                      <span className="min-w-0 flex-1"><span className="block text-sm font-semibold text-a-ink">{fmt(s.at)}</span><span className="block text-xs text-a-muted" dir="ltr">{s.ip || '—'}</span></span>
                      {s.current && <Pill tone="green">{t('This network')}</Pill>}
                    </li>
                  ))}
                </ul>
              )}
          <div className="mt-4 flex flex-wrap gap-2">
            <button type="button" className={`${btnGhost} !border-red-500/40 !text-rose-600`} onClick={async () => { if (!confirm(t('Sign out all devices?'))) return; try { await adminApi('sessions_revoke', {}); flash('ok', t('All other sessions ended.')); } catch (x: any) { flash('err', x.message); } }}><UserRound size={14} />{t('Sign out other devices')}</button>
            <button type="button" className={btnGhost} onClick={onLogout}><LogOut size={14} className="rtl:-scale-x-100" />{t('Sign out here')}</button>
          </div>
        </Card>
      </div>
    </div>
  );
};
