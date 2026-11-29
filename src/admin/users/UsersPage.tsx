import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Ban, Check, Copy, Crown, History, KeyRound, Link2, Loader2, LogOut, MessageCircle, MonitorSmartphone, Pencil, RotateCcw, Trash2, UserPlus } from 'lucide-react';
import { adminApi } from '../api';
import { dateLocale, useT } from '../i18n';
import { Card, Empty, Field, PageHead, Pill, Stat, btnGhost, btnPrimary, input } from '../ui';
import { Avatar, Drawer } from '../team/shared';
import { Tabs } from './Tabs';
import { BUILTIN_ROLES, isBuiltInRole, type CustomRole, type Perms, type UserView } from '../../../shared/users';

type Flash = (k: 'ok' | 'err', t: string) => void;
export type UsersData = {
  users: UserView[];
  roles: CustomRole[];
  builtIn: { id: string; label: string; hint: string; perms: Perms }[];
  members: { id: string; name: string; active: boolean }[];
  inviteHours: number;
};
type LinkOut = { link: string; emailed: boolean; expires: string };
type Session = { id: string; createdAt: string; lastSeen: string; ip: string; ua: string; expires: string };
type Activity = { signIns: { at: string; ip: string; ok: boolean }[]; sessions: Session[]; log: { at: string; action: string; summary: string }[]; notes: { id: string; text: string; at: string }[] };

export const fmtWhen = (iso: string) => (iso ? new Intl.DateTimeFormat(dateLocale(), { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }).format(new Date(iso)) : '—');

/** "Manager" / a custom role's name, in the dashboard's language for the built-in ones. */
export const useRoleName = (roles: CustomRole[]) => {
  const t = useT();
  return (role: string) => (isBuiltInRole(role) ? t(BUILTIN_ROLES[role].label) : roles.find(r => r.id === role)?.name || t('No role'));
};

/** The set-password link, to copy or send on WhatsApp (and whether it was emailed). */
const LinkBox = ({ out, name }: { out: LinkOut; name: string }) => {
  const t = useT();
  const [copied, setCopied] = useState(false);
  const copy = async () => { try { await navigator.clipboard.writeText(out.link); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { /* the field below can be selected by hand */ } };
  const wa = `https://wa.me/?text=${encodeURIComponent(t('Hello {name}, set your dashboard password here (the link works once): {link}', { name, link: out.link }))}`;
  return (
    <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/[0.06] p-4" data-testid="invite-link">
      <p className="flex items-center gap-2 text-sm font-bold text-a-ink"><Link2 size={16} className="text-emerald-600" aria-hidden />{t('Set-password link for {name}', { name })}</p>
      <p className="mt-1 text-xs text-a-muted">{t('It works once and runs out on {date}. Share it only with this person.', { date: fmtWhen(out.expires) })}</p>
      <input readOnly dir="ltr" className={`${input} mt-3 font-mono text-xs`} value={out.link} onFocus={e => e.currentTarget.select()} aria-label={t('Set-password link')} />
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" className={btnPrimary} onClick={copy}>{copied ? <Check size={14} /> : <Copy size={14} />}{copied ? t('Copied') : t('Copy link')}</button>
        <a className={`${btnGhost} !text-emerald-700`} href={wa} target="_blank" rel="noopener noreferrer"><MessageCircle size={14} />{t('Send on WhatsApp')}</a>
      </div>
      <p className="mt-2 text-xs text-a-muted">{out.emailed ? t('It was also emailed to them.') : t('Email is not set up, so share the link yourself.')}</p>
    </div>
  );
};

type Form = { id?: string; name: string; email: string; role: string; memberId: string };

/** Invite someone, or change a user's name, email, role and linked team member. */
const UserEditor = ({ initial, data, onClose, onSaved, flash }: { initial: Form; data: UsersData; onClose: () => void; onSaved: (link?: LinkOut, name?: string) => void; flash: Flash }) => {
  const t = useT();
  const [f, setF] = useState<Form>(initial);
  const [busy, setBusy] = useState(false);
  const roleName = useRoleName(data.roles);
  const set = (p: Partial<Form>) => setF(x => ({ ...x, ...p }));
  const taken = new Set(data.users.filter(u => u.id !== f.id && u.memberId).map(u => u.memberId));
  const roleHint = isBuiltInRole(f.role) ? t(BUILTIN_ROLES[f.role].hint) : '';
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      if (f.id) { await adminApi('usr_save', { user: f }); flash('ok', t('Saved.')); onSaved(); }
      else { const r = await adminApi<LinkOut>('usr_invite', { user: f }); flash('ok', t('Invitation ready.')); onSaved(r, f.name); }
    } catch (x: any) { flash('err', x.message); } finally { setBusy(false); }
  };
  return (
    <Drawer title={f.id ? t('Edit user') : t('Invite a user')} onClose={onClose}
      footer={<><button type="submit" form="user-form" className={btnPrimary} disabled={busy}>{busy ? <Loader2 size={14} className="animate-spin" /> : f.id ? <Check size={14} /> : <UserPlus size={14} />}{f.id ? t('Save') : t('Create the invitation')}</button><button type="button" className={btnGhost} onClick={onClose}>{t('Cancel')}</button></>}>
      <form id="user-form" onSubmit={save} className="space-y-4">
        <Field label={t('Name')}><input className={input} value={f.name} maxLength={80} onChange={e => set({ name: e.target.value })} required /></Field>
        <Field label={t('Email (their login)')} hint={f.id ? t('Changing the email or the role signs them out; they sign in again with the new details.') : undefined}>
          <input className={input} type="email" dir="ltr" value={f.email} maxLength={120} onChange={e => set({ email: e.target.value })} required autoComplete="off" />
        </Field>
        <Field label={t('Role')} hint={roleHint}>
          <select className={input} value={f.role} onChange={e => set({ role: e.target.value })} required>
            <optgroup label={t('Built-in roles')}>{data.builtIn.map(r => <option key={r.id} value={r.id}>{roleName(r.id)}</option>)}</optgroup>
            {data.roles.length > 0 && <optgroup label={t('Your roles')}>{data.roles.map(r => <option key={r.id} value={r.id}>{r.name}</option>)}</optgroup>}
          </select>
        </Field>
        <Field label={t('Linked team member')} hint={t('Needed for the Staff role: they see only the tasks of this member in “My work”.')}>
          <select className={input} value={f.memberId} onChange={e => set({ memberId: e.target.value })}>
            <option value="">{t('None')}</option>
            {data.members.filter(m => m.active || m.id === f.memberId).map(m => <option key={m.id} value={m.id} disabled={taken.has(m.id)}>{m.name}{taken.has(m.id) ? ` · ${t('has a login')}` : ''}</option>)}
          </select>
        </Field>
        {!f.id && <p className="text-sm text-a-muted">{t('They get a one-time link to set their own password (valid {n} hours). You can copy it or send it on WhatsApp; it is emailed too when email is set up.', { n: data.inviteHours })}</p>}
      </form>
    </Drawer>
  );
};

/** One user's live sessions, sign-ins, recent actions and work notes. */
const ActivityDrawer = ({ user, onClose, onChanged, flash }: { user: UserView; onClose: () => void; onChanged: () => void; flash: Flash }) => {
  const t = useT();
  const [a, setA] = useState<Activity | null>(null);
  const load = useCallback(() => adminApi<Activity>('usr_activity', undefined, `&id=${user.id}`).then(setA).catch(e => flash('err', e.message)), [user.id, flash]);
  useEffect(() => { load(); }, [load]);
  const end = async (sid?: string) => {
    if (!sid && !confirm(t('Sign {name} out on every device?', { name: user.name }))) return;
    try { await adminApi('usr_session_end', { id: user.id, ...(sid ? { sid } : {}) }); flash('ok', t('Signed out.')); load(); onChanged(); } catch (x: any) { flash('err', x.message); }
  };
  return (
    <Drawer title={t('{name}: sessions & activity', { name: user.name })} onClose={onClose}>
      {!a ? <div className="flex justify-center py-8"><Loader2 className="animate-spin text-fuchsia-400" /></div> : <>
        <Card title={t('Signed-in devices')} action={a.sessions.length > 0 ? <button type="button" className={`${btnGhost} !text-rose-600`} onClick={() => end()}><LogOut size={14} className="rtl:-scale-x-100" />{t('Sign out everywhere')}</button> : undefined}>
          {!a.sessions.length ? <p className="text-sm text-a-muted">{t('Not signed in anywhere.')}</p> : (
            <ul className="divide-y divide-[var(--a-line)] rounded-xl border border-a-line">
              {a.sessions.map(s => (
                <li key={s.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                  <MonitorSmartphone size={18} className="shrink-0 text-a-muted" aria-hidden />
                  <span className="min-w-0 flex-1 text-sm"><span className="block font-semibold text-a-ink">{s.ua || t('Browser')}</span><span className="block text-xs text-a-muted"><span dir="ltr">{s.ip || '—'}</span> · {t('Last seen {date}', { date: fmtWhen(s.lastSeen) })}</span></span>
                  <button type="button" className={`${btnGhost} !h-8 !px-3 !text-xs`} onClick={() => end(s.id)}>{t('Sign out')}</button>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card title={t('Sign-ins')}>
          {!a.signIns.length ? <p className="text-sm text-a-muted">{t('No sign-ins recorded yet.')}</p> : (
            <ul className="space-y-1.5 text-sm">{a.signIns.map((s, i) => <li key={i} className="flex items-center gap-2">{s.ok ? <Pill tone="green">{t('Signed in')}</Pill> : <Pill tone="red">{t('Wrong password')}</Pill>}<span className="text-a-ink-2">{fmtWhen(s.at)}</span><span className="text-xs text-a-muted" dir="ltr">{s.ip}</span></li>)}</ul>
          )}
        </Card>
        <Card title={t('Recent actions')} hint={t('From the audit log (Settings → Audit log has everything).')}>
          {!a.log.length ? <p className="text-sm text-a-muted">{t('Nothing yet.')}</p> : (
            <ul className="space-y-2 text-sm">{a.log.map((e, i) => <li key={i}><span className="font-mono text-xs text-fuchsia-600" dir="ltr">{e.action}</span> <span className="text-a-ink-2">{e.summary}</span><span className="block text-xs text-a-muted">{fmtWhen(e.at)}</span></li>)}</ul>
          )}
        </Card>
        {a.notes.length > 0 && (
          <Card title={t('Work notes')}>
            <ul className="space-y-2 text-sm">{a.notes.map(n => <li key={n.id}><span className="whitespace-pre-wrap text-a-ink-2">{n.text}</span><span className="block text-xs text-a-muted">{fmtWhen(n.at)}</span></li>)}</ul>
          </Card>
        )}
      </>}
    </Drawer>
  );
};

/**
 * Dashboard → Team → Users & roles: the owner (always full access) and the staff logins — invite, change role,
 * disable / enable, new set-password link, sessions and activity. Roles are edited in Settings → Users & roles.
 */
export const UsersPage = ({ flash, ownerName, openRoles }: { flash: Flash; ownerName: string; openRoles: () => void }) => {
  const t = useT();
  const [data, setData] = useState<UsersData | null>(null);
  const [edit, setEdit] = useState<Form | null>(null);
  const [link, setLink] = useState<{ out: LinkOut; name: string } | null>(null);
  const [activity, setActivity] = useState<UserView | null>(null);
  const [tab, setTab] = useState<'all' | 'active' | 'waiting' | 'disabled'>('all');
  const load = useCallback(() => adminApi<UsersData>('usr_list').then(setData).catch(e => flash('err', e.message)), [flash]);
  useEffect(() => { load(); }, [load]);
  const roleName = useRoleName(data?.roles || []);
  const memberName = (id: string) => data?.members.find(m => m.id === id)?.name || '';
  const waiting = (u: UserView) => !u.hasPassword && u.status === 'active';
  const list = useMemo(() => (data?.users || []).filter(u => tab === 'all' || (tab === 'disabled' ? u.status === 'disabled' : tab === 'waiting' ? waiting(u) : u.status === 'active' && u.hasPassword)), [data, tab]);

  const act = async (fn: () => Promise<unknown>, ok: string) => { try { await fn(); flash('ok', ok); load(); } catch (x: any) { flash('err', x.message); } };
  const reset = (u: UserView) => {
    if (u.hasPassword && !confirm(t('Make a new set-password link for {name}? Their current password stops working and they are signed out.', { name: u.name }))) return;
    act(async () => { const r = await adminApi<LinkOut>('usr_reset', { id: u.id }); setLink({ out: r, name: u.name }); }, t('New link ready.'));
  };
  const toggle = (u: UserView) => {
    const off = u.status === 'active';
    if (off && !confirm(t('Turn off {name}’s login? They are signed out at once.', { name: u.name }))) return;
    act(() => adminApi('usr_status', { id: u.id, status: off ? 'disabled' : 'active' }), off ? t('Login turned off.') : t('Login turned on.'));
  };
  const remove = (u: UserView) => {
    if (!confirm(t('Delete {name}’s login? Their history stays in the audit log.', { name: u.name }))) return;
    act(() => adminApi('usr_delete', { id: u.id }), t('Deleted.'));
  };

  if (!data) return <div className="flex justify-center py-24"><Loader2 className="animate-spin text-fuchsia-400" /></div>;
  const counts = { all: data.users.length, active: data.users.filter(u => u.status === 'active' && u.hasPassword).length, waiting: data.users.filter(waiting).length, disabled: data.users.filter(u => u.status === 'disabled').length };

  return (
    <div>
      <PageHead title={t('Users & Roles')} sub={t('Let your team sign in with their own email and password. Each role sees only its own part of the dashboard.')}
        action={<><button type="button" className={btnGhost} onClick={openRoles}><KeyRound size={14} />{t('Roles & permissions')}</button><button type="button" className={btnPrimary} onClick={() => { setLink(null); setEdit({ name: '', email: '', role: 'staff', memberId: '' }); }} data-testid="invite-user"><UserPlus size={14} />{t('Invite a user')}</button></>} />
      <div className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat icon={<UserPlus size={17} />} label={t('Users')} value={counts.all} />
        <Stat icon={<Check size={17} />} label={t('Active')} value={counts.active} accent="green" />
        <Stat icon={<Link2 size={17} />} label={t('Waiting for a password')} value={counts.waiting} accent="amber" />
        <Stat icon={<Ban size={17} />} label={t('Turned off')} value={counts.disabled} accent="rose" />
      </div>
      {link && <div className="mb-6"><LinkBox out={link.out} name={link.name} /></div>}

      <div className="space-y-3">
        {/* The owner: always every right; cannot be removed or given a role */}
        <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-fuchsia-400/30 bg-a-surface p-4 shadow-[var(--a-shadow)]" data-testid="owner-row">
          <Avatar name={ownerName} size={42} />
          <div className="min-w-0 flex-1">
            <p className="flex flex-wrap items-center gap-2 font-semibold text-a-ink"><span dir="auto">{ownerName}</span><Pill tone="fuchsia"><Crown size={12} aria-hidden />{t('Owner')}</Pill></p>
            <p className="text-sm text-a-muted">{t('Full access, always. Signs in with the owner password; cannot be removed or given another role.')}</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
          <Tabs label={t('Filter users')} value={tab} onChange={k => setTab(k as typeof tab)} items={[
            { id: 'all', label: t('All'), count: counts.all }, { id: 'active', label: t('Active'), count: counts.active },
            { id: 'waiting', label: t('Waiting for a password'), count: counts.waiting }, { id: 'disabled', label: t('Turned off'), count: counts.disabled },
          ]} />
        </div>

        {!list.length ? <Empty>{data.users.length ? t('No users here.') : t('No staff logins yet. Invite a teacher, an accountant or a team member to give them their own sign-in.')}</Empty> : (
          <ul className="space-y-3">
            {list.map(u => (
              <li key={u.id} className={`rounded-2xl border border-a-line bg-a-surface p-4 shadow-[var(--a-shadow)] ${u.status === 'disabled' ? 'opacity-75' : ''}`} data-user={u.email}>
                <div className="flex flex-wrap items-start gap-3">
                  <Avatar name={u.name} size={42} />
                  <div className="min-w-0 flex-1">
                    <p className="flex flex-wrap items-center gap-2 font-semibold text-a-ink">
                      <span dir="auto" className="break-words">{u.name}</span>
                      <Pill tone="fuchsia">{roleName(u.role)}</Pill>
                      {u.status === 'disabled' ? <Pill tone="slate">{t('Turned off')}</Pill> : waiting(u) ? <Pill tone="amber">{t('Waiting for a password')}</Pill> : <Pill tone="green">{t('Active')}</Pill>}
                    </p>
                    <p className="break-all text-sm text-a-muted" dir="ltr">{u.email}</p>
                    <p className="mt-1 text-xs text-a-faint">
                      {memberName(u.memberId) && <>{t('Team member: {name}', { name: memberName(u.memberId) })} · </>}
                      {u.lastSignIn ? t('Last sign-in {date}', { date: fmtWhen(u.lastSignIn) }) : t('Never signed in')}
                      {u.sessions > 0 && <> · {t('{n} device(s) signed in', { n: u.sessions })}</>}
                      {u.inviteExpires && <> · {t('Link valid until {date}', { date: fmtWhen(u.inviteExpires) })}</>}
                    </p>
                  </div>
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  <button type="button" className={`${btnGhost} !h-9 !px-3`} onClick={() => { setLink(null); setEdit({ id: u.id, name: u.name, email: u.email, role: u.role, memberId: u.memberId }); }}><Pencil size={14} />{t('Edit')}</button>
                  <button type="button" className={`${btnGhost} !h-9 !px-3`} onClick={() => reset(u)}><RotateCcw size={14} />{u.hasPassword ? t('Reset password') : t('New link')}</button>
                  <button type="button" className={`${btnGhost} !h-9 !px-3`} onClick={() => setActivity(u)}><History size={14} />{t('Sessions & activity')}</button>
                  <button type="button" className={`${btnGhost} !h-9 !px-3 ${u.status === 'active' ? '!text-amber-700' : '!text-emerald-700'}`} onClick={() => toggle(u)}>{u.status === 'active' ? <><Ban size={14} />{t('Turn off')}</> : <><Check size={14} />{t('Turn on')}</>}</button>
                  <button type="button" className={`${btnGhost} !h-9 !px-3 !text-rose-600`} onClick={() => remove(u)} aria-label={t('Delete {name}’s login', { name: u.name })}><Trash2 size={14} /></button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      {edit && <UserEditor initial={edit} data={data} flash={flash} onClose={() => setEdit(null)} onSaved={(out, name) => { setEdit(null); if (out) setLink({ out, name: name || '' }); load(); }} />}
      {activity && <ActivityDrawer user={activity} flash={flash} onClose={() => setActivity(null)} onChanged={load} />}
    </div>
  );
};
