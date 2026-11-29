import React from 'react';
import { ArrowDown, ArrowUp, Plus, RotateCcw, Trash2 } from 'lucide-react';
import { useT } from '../i18n';
import { Card, Field, Toggle, btnGhost, input } from '../ui';
import type { SiteDocT } from '../pages';
import { PAY_TYPES, cleanTeamSettings, defaultTeamSettings, type Role, type TeamSettings } from '../../../shared/team';
import { payTypeLabel } from './shared';

/**
 * Settings → Team sections (the settings hub shows them in the "team" tab). They change the site settings
 * (`settings.team`), saved with the dashboard's Save button like every other setting.
 */
type P = { doc: SiteDocT; update: (patch: Partial<SiteDocT>) => void; flash: (k: 'ok' | 'err', t: string) => void };

const useTeamSettings = ({ doc, update }: P) => {
  const s = cleanTeamSettings(doc.settings.team);
  const set = (patch: Partial<TeamSettings>) => update({ settings: { ...doc.settings, team: { ...s, ...patch } } });
  return [s, set] as const;
};

/** Roles offered for team members (Designer, Developer, IT support … and your own), in three languages. */
export const TeamRolesCard = (p: P) => {
  const t = useT();
  const [s, set] = useTeamSettings(p);
  const setRole = (i: number, r: Role) => set({ roles: s.roles.map((x, k) => (k === i ? r : x)) });
  const move = (i: number, d: number) => { const j = i + d; if (j < 0 || j >= s.roles.length) return; const r = [...s.roles]; [r[i], r[j]] = [r[j], r[i]]; set({ roles: r }); };
  const add = () => { let id = `role-${s.roles.length + 1}`; while (s.roles.some(r => r.id === id)) id += '-x'; set({ roles: [...s.roles, { id, name: { en: t('New role') } }] }); };
  return (
    <Card title={t('Team roles')} hint={t('The roles you can give a team member. Names show on the website in the visitor’s language; a role you delete stays on members who have it, as typed text.')}
      action={<button type="button" className={btnGhost} onClick={() => set({ roles: defaultTeamSettings().roles })}><RotateCcw size={14} />{t('Default roles')}</button>}>
      <ul className="space-y-2">
        {s.roles.map((r, i) => (
          <li key={r.id} className="grid items-center gap-2 rounded-xl border border-a-line p-2 sm:grid-cols-[1fr_1fr_1fr_auto]">
            <input aria-label={`${t('Role')} — English`} className={input} value={r.name.en} onChange={e => setRole(i, { ...r, name: { ...r.name, en: e.target.value } })} onBlur={() => { if (!r.name.en.trim()) setRole(i, { ...r, name: { ...r.name, en: r.id } }); }} />
            <input aria-label={`${t('Role')} — বাংলা`} className={input} placeholder="বাংলা" value={r.name.bn || ''} onChange={e => setRole(i, { ...r, name: { ...r.name, bn: e.target.value } })} />
            <input aria-label={`${t('Role')} — العربية`} className={input} placeholder="العربية" dir="rtl" lang="ar" value={r.name.ar || ''} onChange={e => setRole(i, { ...r, name: { ...r.name, ar: e.target.value } })} />
            <div className="flex">
              <button type="button" aria-label={t('Move up')} onClick={() => move(i, -1)} className="flex h-10 w-10 items-center justify-center rounded-lg text-a-muted hover:bg-a-hover"><ArrowUp size={14} /></button>
              <button type="button" aria-label={t('Move down')} onClick={() => move(i, 1)} className="flex h-10 w-10 items-center justify-center rounded-lg text-a-muted hover:bg-a-hover"><ArrowDown size={14} /></button>
              <button type="button" aria-label={t('Delete')} onClick={() => set({ roles: s.roles.filter((_, k) => k !== i) })} className="flex h-10 w-10 items-center justify-center rounded-lg text-rose-500 hover:bg-rose-500/10"><Trash2 size={14} /></button>
            </div>
          </li>
        ))}
      </ul>
      <button type="button" className={`${btnGhost} mt-3`} onClick={add}><Plus size={14} />{t('Add role')}</button>
    </Card>
  );
};

/** Which kinds of pay you use, and the usual payout day. */
export const TeamPayCard = (p: P) => {
  const t = useT();
  const [s, set] = useTeamSettings(p);
  return (
    <Card title={t('Team pay')} hint={t('The kinds of pay offered in a member’s agreement, and the day of the month you usually pay. A member can have their own day.')}>
      <div className="space-y-4">
        <div className="flex flex-wrap gap-2">
          {PAY_TYPES.map(k => {
            const on = s.payTypes.includes(k);
            return (
              <label key={k} className={`flex cursor-pointer items-center gap-2 rounded-full border px-3 py-1.5 text-sm ${on ? 'border-fuchsia-400 bg-fuchsia-500/10 text-fuchsia-700 dark:text-fuchsia-200' : 'border-a-line text-a-ink-2'}`}>
                <input type="checkbox" className="accent-fuchsia-600" checked={on} onChange={() => { const next = on ? s.payTypes.filter(x => x !== k) : [...s.payTypes, k]; if (next.length) set({ payTypes: PAY_TYPES.filter(x => next.includes(x)) }); }} />{payTypeLabel(t, k)}
              </label>
            );
          })}
        </div>
        <Field label={t('Default payout day')} hint={t('Day 1–28 of each month.')}><input type="number" min={1} max={28} className={`${input} max-w-32`} value={s.payoutDay} onChange={e => set({ payoutDay: Math.min(28, Math.max(1, Number(e.target.value) || 1)) })} /></Field>
      </div>
    </Card>
  );
};

/** WhatsApp message to the member when you give them a task. */
export const TeamNotifyCard = (p: P) => {
  const t = useT();
  const [s, set] = useTeamSettings(p);
  return (
    <Card title={t('Notify on new assignment')} hint={t('Sends the approved WhatsApp template “team_assignment” to the member when you give them a task. Needs WhatsApp automation (Settings → Integrations → WhatsApp, rule “New task to a team member”). The WhatsApp button on each task works without it.')}>
      <Toggle checked={s.notifyOnAssign} onChange={v => set({ notifyOnAssign: v })}>{t('Send a WhatsApp message on every new task')}</Toggle>
    </Card>
  );
};
