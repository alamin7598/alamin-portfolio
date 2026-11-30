import React, { useCallback, useEffect, useState } from 'react';
import { Check, Eye, Loader2, Lock, Pencil, Plus, ShieldCheck, Trash2 } from 'lucide-react';
import { adminApi } from '../api';
import { useT } from '../i18n';
import { Card, Field, Pill, btnGhost, btnPrimary, input } from '../ui';
import { AREAS, GRANTABLE, type AreaId, type CustomRole, type Level, type Perms } from '../../../shared/users';
import type { SectionProps } from '../settings/registry';
import type { UsersData } from './UsersPage';

const LEVELS: ('' | Level)[] = ['', 'view', 'edit'];

/** One row per area: no access / view / view and change (radio buttons; Website stops at "view"). */
const PermGrid = ({ perms, onChange }: { perms: Perms; onChange: (p: Perms) => void }) => {
  const t = useT();
  const label = (l: '' | Level) => (l === 'edit' ? t('View & change') : l === 'view' ? t('View only') : t('No access'));
  return (
    <div className="overflow-hidden rounded-xl border border-a-line">
      <table className="w-full text-sm">
        <thead className="bg-a-hover text-xs uppercase tracking-wide text-a-muted">
          <tr><th className="px-3 py-2 text-start">{t('Area')}</th>{LEVELS.map(l => <th key={l || 'none'} className="hidden px-2 py-2 text-center sm:table-cell">{label(l)}</th>)}</tr>
        </thead>
        <tbody className="divide-y divide-[var(--a-line)]">
          {GRANTABLE.map(a => (
            <tr key={a.id}>
              <td className="px-3 py-2.5 align-top">
                <span className="block font-semibold text-a-ink">{t(a.label)}</span>
                <span className="block text-xs text-a-muted">{t(a.hint)}</span>
                {/* Phones: the three choices under the area */}
                <div role="radiogroup" aria-label={t(a.label)} className="mt-2 flex flex-wrap gap-1.5 sm:hidden">
                  {LEVELS.map(l => {
                    const blocked = l === 'edit' && a.customMax === 'view';
                    const on = (perms[a.id] || '') === l;
                    return <button key={l || 'none'} type="button" role="radio" aria-checked={on} disabled={blocked} onClick={() => onChange(set(perms, a.id, l))}
                      className={`rounded-full border px-2.5 py-1 text-xs font-semibold disabled:opacity-40 ${on ? 'border-fuchsia-500 bg-fuchsia-500/15 text-a-ink' : 'border-a-line text-a-muted'}`}>{label(l)}</button>;
                  })}
                </div>
              </td>
              {LEVELS.map(l => {
                const blocked = l === 'edit' && a.customMax === 'view';
                return (
                  <td key={l || 'none'} className="hidden px-2 py-2.5 text-center align-top sm:table-cell">
                    <input type="radio" name={`perm-${a.id}`} className="h-4 w-4 accent-fuchsia-600 disabled:opacity-30" checked={(perms[a.id] || '') === l} disabled={blocked}
                      title={blocked ? t('Only the owner and Managers save the website.') : undefined} aria-label={`${t(a.label)}: ${label(l)}`} onChange={() => onChange(set(perms, a.id, l))} />
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
};
const set = (p: Perms, id: AreaId, l: '' | Level): Perms => { const n = { ...p }; if (l) n[id] = l; else delete n[id]; return n; };

/** What a role gives, as small chips. */
const PermChips = ({ perms }: { perms: Perms }) => {
  const t = useT();
  const list = AREAS.filter(a => perms[a.id]);
  return (
    <div className="flex flex-wrap gap-1.5">
      {list.map(a => <span key={a.id} className="inline-flex items-center gap-1 rounded-full bg-a-hover px-2 py-0.5 text-xs font-semibold text-a-ink-2">{perms[a.id] === 'edit' ? <Pencil size={11} aria-hidden /> : <Eye size={11} aria-hidden />}{t(a.label)}</span>)}
    </div>
  );
};

/**
 * Settings → Users & roles → Roles & permissions: the built-in roles (fixed) and the owner's own roles with
 * per-area view / change choices. The server applies them on every request (shared/users.ts).
 */
export const RolesSection = ({ flash }: SectionProps) => {
  const t = useT();
  const [data, setData] = useState<UsersData | null>(null);
  const [edit, setEdit] = useState<{ id?: string; name: string; perms: Perms } | null>(null);
  const [busy, setBusy] = useState(false);
  const load = useCallback(() => adminApi<UsersData>('usr_list').then(setData).catch(e => flash('err', e.message)), [flash]);
  useEffect(() => { load(); }, [load]);
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!edit) return;
    setBusy(true);
    try { await adminApi('usr_role_save', { role: edit }); flash('ok', t('Saved.')); setEdit(null); load(); }
    catch (x: any) { flash('err', x.message); } finally { setBusy(false); }
  };
  const del = async (r: CustomRole) => {
    if (!confirm(t('Delete the role “{name}”?', { name: r.name }))) return;
    try { await adminApi('usr_role_delete', { id: r.id }); flash('ok', t('Deleted.')); load(); } catch (x: any) { flash('err', x.message); }
  };
  if (!data) return <div className="flex justify-center py-10"><Loader2 className="animate-spin text-fuchsia-400" /></div>;
  const usersOf = (id: string) => data.users.filter(u => u.role === id).length;

  return (
    <div className="space-y-6">
      <Card title={t('Built-in roles')} hint={t('Ready to use. Users & roles, Security & backup, integration keys and Design export stay with the owner in every role.')}>
        <ul className="space-y-4">
          <li className="flex gap-3">
            <ShieldCheck size={18} className="mt-0.5 shrink-0 text-fuchsia-600" aria-hidden />
            <div><p className="font-semibold text-a-ink">{t('Owner')} <Pill tone="fuchsia">{t('Everything')}</Pill></p><p className="text-sm text-a-muted">{t('Full access, always. Signs in with the owner password; cannot be removed or given another role.')}</p></div>
          </li>
          {data.builtIn.map(r => (
            <li key={r.id} className="flex gap-3">
              <Lock size={18} className="mt-0.5 shrink-0 text-a-muted" aria-hidden />
              <div className="min-w-0 flex-1">
                <p className="font-semibold text-a-ink">{t(r.label)} <span className="text-xs font-normal text-a-muted">· {t('{n} user(s)', { n: usersOf(r.id) })}</span></p>
                <p className="mb-2 text-sm text-a-muted">{t(r.hint)}</p>
                <PermChips perms={r.perms} />
              </div>
            </li>
          ))}
        </ul>
      </Card>

      <Card title={t('Your roles')} hint={t('Make a role for anyone else: tick what it may see, and what it may change.')}
        action={!edit ? <button type="button" className={btnPrimary} onClick={() => setEdit({ name: '', perms: {} })} data-testid="new-role"><Plus size={14} />{t('New role')}</button> : undefined}>
        {edit && (
          <form onSubmit={save} className="mb-6 space-y-4 rounded-2xl border border-fuchsia-400/40 bg-fuchsia-500/[0.04] p-4" data-testid="role-editor">
            <Field label={t('Role name')}><input className={input} value={edit.name} maxLength={40} onChange={e => setEdit({ ...edit, name: e.target.value })} required placeholder={t('e.g. Office assistant')} /></Field>
            <PermGrid perms={edit.perms} onChange={perms => setEdit({ ...edit, perms })} />
            <div className="flex flex-wrap gap-2">
              <button type="submit" className={btnPrimary} disabled={busy}>{busy ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />}{t('Save role')}</button>
              <button type="button" className={btnGhost} onClick={() => setEdit(null)}>{t('Cancel')}</button>
            </div>
          </form>
        )}
        {!data.roles.length ? <p className="text-sm text-a-muted">{t('No roles of your own yet.')}</p> : (
          <ul className="divide-y divide-[var(--a-line)]">
            {data.roles.map(r => (
              <li key={r.id} className="flex flex-wrap items-start gap-3 py-3">
                <div className="min-w-0 flex-1">
                  <p className="font-semibold text-a-ink"><span dir="auto">{r.name}</span> <span className="text-xs font-normal text-a-muted">· {t('{n} user(s)', { n: usersOf(r.id) })}</span></p>
                  <div className="mt-1.5"><PermChips perms={r.perms} /></div>
                </div>
                <div className="flex gap-2">
                  <button type="button" className={`${btnGhost} !h-9 !px-3`} onClick={() => setEdit({ id: r.id, name: r.name, perms: r.perms })}><Pencil size={14} />{t('Edit')}</button>
                  <button type="button" className={`${btnGhost} !h-9 !px-3 !text-rose-600`} onClick={() => del(r)} aria-label={t('Delete the role “{name}”?', { name: r.name })}><Trash2 size={14} /></button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
};
