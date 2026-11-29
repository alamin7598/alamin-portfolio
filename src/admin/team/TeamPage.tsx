import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, Briefcase, Crown, Globe, ImagePlus, Loader2, Mail, Plus, Search, Trash2, UserPlus, Users, Wallet } from 'lucide-react';
import { adminApi } from '../api';
import { useT } from '../i18n';
import { Card, Empty, Field, PageHead, Pill, Stat, Toggle, btnGhost, btnPrimary, input } from '../ui';
import { BiField } from '../ui';
import { MoneyInput } from '../billing/shared';
import { useBillingConfig } from '../money/shared';
import { uploadPhoto } from '../mediaAdmin';
import { currencyOf } from '../../../shared/billing';
import { addTo, type PerCurrency } from '../../../shared/money';
import { featureOn, type FeatureSettings } from '../../../shared/features';
import { MEMBER_STATUSES, PAY_TYPES, blankAgreement, waChatLink, type Member, type MemberStatus, type PayType, type TeamSettings, type TeamLang } from '../../../shared/team';
import { Avatar, Drawer, STATUS_TONE, Tabs, WaButton, memberStatusLabel, payTypeLabel, perCur, roleLabel, type Flash } from './shared';

type Row = Member & { open: number; overdue: number; done: number; due: PerCurrency };
type Overview = { today: string; settings: TeamSettings; currencies: string[]; defaultCurrency: string; members: Row[] };
type Form = Omit<Member, 'id' | 'createdAt' | 'updatedAt' | 'skills'> & { id?: string; skills: string };

const blank = (currency: string): Form => ({
  name: '', photo: '', phone: '', email: '', role: '', skills: '', status: 'active', notes: '', startDate: '', bio: { en: '', bn: '', ar: '' },
  showOnWebsite: false, order: 0, lang: 'bn', pay: blankAgreement(currency),
});
const toForm = (m: Member): Form => ({ ...m, skills: m.skills.join(', '), bio: { en: m.bio.en || '', bn: m.bio.bn || '', ar: m.bio.ar || '' } });

const LANG_OPTIONS: { id: TeamLang; label: string }[] = [{ id: 'en', label: 'English' }, { id: 'bn', label: 'বাংলা' }, { id: 'ar', label: 'العربية' }];

/** Add / change a member: profile, website card, pay agreement and notes. */
const MemberEditor = ({ initial, data, payOn, websiteOn, onClose, onSaved, flash }: {
  initial: Form; data: Overview; payOn: boolean; websiteOn: boolean; onClose: () => void; onSaved: () => void; flash: Flash;
}) => {
  const t = useT();
  const [cfg] = useBillingConfig();
  const [f, setF] = useState<Form>(initial);
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const set = (p: Partial<Form>) => setF(x => ({ ...x, ...p }));
  const setPay = (p: Partial<Form['pay']>) => setF(x => ({ ...x, pay: { ...x.pay, ...p } }));
  const roles = data.settings.roles;
  const custom = !!f.role && !roles.some(r => r.id === f.role);
  const [typing, setTyping] = useState(custom);
  const cur = currencyOf(f.pay.currency, cfg?.currencies);
  const allowed = PAY_TYPES.filter(p => data.settings.payTypes.includes(p) || f.pay.types.includes(p));
  const on = (p: PayType) => f.pay.types.includes(p);

  const save = async () => {
    setBusy(true);
    try {
      await adminApi('team_member_save', { member: { ...f, skills: f.skills.split(',').map(s => s.trim()).filter(Boolean) } });
      flash('ok', t('Saved.')); onSaved();
    } catch (e: any) { flash('err', e.message); } finally { setBusy(false); }
  };
  const del = async () => {
    if (!f.id || !confirm(t('Remove {name} from the team?', { name: f.name }))) return;
    try { await adminApi('team_member_delete', { id: f.id }); flash('ok', t('Removed.')); onSaved(); } catch (e: any) { flash('err', e.message); }
  };
  const pick = async (file?: File) => {
    if (!file) return;
    setUploading(true);
    try { set({ photo: await uploadPhoto(file) }); } catch (e: any) { flash('err', e.message); } finally { setUploading(false); if (fileRef.current) fileRef.current.value = ''; }
  };

  return (
    <Drawer title={f.id ? t('Edit {name}', { name: f.name }) : t('Add team member')} onClose={onClose}
      footer={<>
        <button className={btnPrimary} disabled={busy} onClick={save}>{busy && <Loader2 size={14} className="animate-spin" />}{t('Save')}</button>
        <button className={btnGhost} onClick={onClose}>{t('Cancel')}</button>
        {f.id && <button className={`${btnGhost} ms-auto !text-rose-600`} onClick={del}><Trash2 size={14} />{t('Remove')}</button>}
      </>}>
      <section className="space-y-4">
        <h3 className="text-sm font-bold uppercase tracking-wider text-fuchsia-600">{t('Profile')}</h3>
        <div className="flex items-center gap-4">
          <Avatar name={f.name || '?'} photo={f.photo} size={72} />
          <div className="flex flex-wrap gap-2">
            <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={e => pick(e.target.files?.[0])} />
            <button type="button" className={btnGhost} disabled={uploading} onClick={() => fileRef.current?.click()}>{uploading ? <Loader2 size={14} className="animate-spin" /> : <ImagePlus size={14} />}{f.photo ? t('Change photo') : t('Add photo')}</button>
            {f.photo && <button type="button" className={btnGhost} onClick={() => set({ photo: '' })}>{t('Remove photo')}</button>}
          </div>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t('Name')}><input className={input} value={f.name} onChange={e => set({ name: e.target.value })} /></Field>
          <Field label={t('Role')}>
            {typing
              ? <input className={input} value={f.role} placeholder={t('Type a role')} onChange={e => set({ role: e.target.value })} onBlur={() => { if (!f.role) setTyping(false); }} />
              : <select className={input} value={f.role} onChange={e => { if (e.target.value === '__custom') { setTyping(true); set({ role: '' }); } else set({ role: e.target.value }); }}>
                  <option value="">{t('Choose a role')}</option>
                  {roles.map(r => <option key={r.id} value={r.id}>{roleLabel(roles, r.id, t)}</option>)}
                  <option value="__custom">{t('Other (type it)…')}</option>
                </select>}
          </Field>
          <Field label={t('Phone / WhatsApp')}><input className={input} dir="ltr" inputMode="tel" value={f.phone} onChange={e => set({ phone: e.target.value })} /></Field>
          <Field label={t('Email')}><input className={input} dir="ltr" type="email" value={f.email} onChange={e => set({ email: e.target.value })} /></Field>
          <Field label={t('Status')}><select className={input} value={f.status} onChange={e => set({ status: e.target.value as MemberStatus })}>{MEMBER_STATUSES.map(s => <option key={s} value={s}>{memberStatusLabel(t, s)}</option>)}</select></Field>
          <Field label={t('Start date')}><input type="date" dir="ltr" className={input} value={f.startDate} onChange={e => set({ startDate: e.target.value })} /></Field>
          <Field label={t('Skills')} hint={t('Separate with commas: Logo design, Canva, Email setup')} className="sm:col-span-2"><input className={input} value={f.skills} onChange={e => set({ skills: e.target.value })} /></Field>
          <Field label={t('Language of WhatsApp messages')}><select className={input} value={f.lang} onChange={e => set({ lang: e.target.value as TeamLang })}>{LANG_OPTIONS.map(l => <option key={l.id} value={l.id}>{l.label}</option>)}</select></Field>
        </div>
      </section>

      <section className="space-y-4 border-t border-a-line pt-5">
        <h3 className="flex items-center gap-2 text-sm font-bold uppercase tracking-wider text-fuchsia-600"><Globe size={15} />{t('On the website')}</h3>
        {!websiteOn && <p className="rounded-lg bg-amber-500/10 px-3 py-2 text-sm text-amber-700">{t('The "My team" section is switched off. Turn it on in Settings → Modules → Team.')}</p>}
        <Toggle checked={f.showOnWebsite} onChange={v => set({ showOnWebsite: v })}>{t('Show on the website (photo, name, role and bio only)')}</Toggle>
        {f.showOnWebsite && <>
          <Field label={t('Order on the website')} hint={t('Smaller numbers show first.')}><input type="number" min={0} max={999} className={`${input} max-w-32`} value={f.order} onChange={e => set({ order: Number(e.target.value) || 0 })} /></Field>
          <BiField label={t('Short bio')} rows={2} value={{ en: f.bio.en, bn: f.bio.bn || '', ar: f.bio.ar }} onChange={v => set({ bio: v })} />
        </>}
      </section>

      {payOn && (
        <section className="space-y-4 border-t border-a-line pt-5">
          <h3 className="flex items-center gap-2 text-sm font-bold uppercase tracking-wider text-fuchsia-600"><Wallet size={15} />{t('Pay agreement')}</h3>
          <div className="flex flex-wrap gap-2">
            {allowed.map(p => (
              <label key={p} className={`flex cursor-pointer items-center gap-2 rounded-full border px-3 py-1.5 text-sm ${on(p) ? 'border-fuchsia-400 bg-fuchsia-500/10 text-fuchsia-700 dark:text-fuchsia-200' : 'border-a-line text-a-ink-2'}`}>
                <input type="checkbox" className="accent-fuchsia-600" checked={on(p)} onChange={() => setPay({ types: on(p) ? f.pay.types.filter(x => x !== p) : [...f.pay.types, p] })} />{payTypeLabel(t, p)}
              </label>
            ))}
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t('Currency')}><select className={input} value={f.pay.currency} onChange={e => setPay({ currency: e.target.value })}>{data.currencies.map(c => <option key={c} value={c}>{c}</option>)}</select></Field>
            <Field label={t('Payout day of the month')} hint={t('Empty = the default in Settings → Team (day {d}).', { d: data.settings.payoutDay })}>
              <input type="number" min={1} max={28} className={input} value={f.pay.payoutDay || ''} onChange={e => setPay({ payoutDay: Math.min(28, Math.max(0, Number(e.target.value) || 0)) })} />
            </Field>
            {on('salary') && <Field label={t('Monthly salary')}><MoneyInput value={f.pay.salary || undefined} currency={cur} onChange={v => setPay({ salary: v || 0 })} /></Field>}
            {on('hourly') && <Field label={t('Rate per hour')}><MoneyInput value={f.pay.hourlyRate || undefined} currency={cur} onChange={v => setPay({ hourlyRate: v || 0 })} /></Field>}
            {on('commission') && <Field label={t('Commission %')} hint={t('Of what the client paid on the invoice.')}><input type="number" min={0} max={100} step="0.01" className={input} value={f.pay.commissionPct || ''} onChange={e => setPay({ commissionPct: Number(e.target.value) || 0 })} /></Field>}
            {on('task') && <p className="self-end text-sm text-a-muted sm:col-span-2">{t('Per task: set the pay on each task in Assignments. Done tasks count in the month they are done.')}</p>}
            <Field label={t('Contract start')}><input type="date" dir="ltr" className={input} value={f.pay.contractStart} onChange={e => setPay({ contractStart: e.target.value })} /></Field>
            <Field label={t('Contract end')} hint={t('Empty = no end date.')}><input type="date" dir="ltr" className={input} value={f.pay.contractEnd} onChange={e => setPay({ contractEnd: e.target.value })} /></Field>
            <Field label={t('Agreement note')} className="sm:col-span-2"><input className={input} value={f.pay.note} onChange={e => setPay({ note: e.target.value })} /></Field>
          </div>
        </section>
      )}

      <section className="space-y-4 border-t border-a-line pt-5">
        <Field label={t('Private notes')} hint={t('Only you see these.')}><textarea rows={3} className={input} value={f.notes} onChange={e => set({ notes: e.target.value })} /></Field>
      </section>
    </Drawer>
  );
};

/**
 * Dashboard → Team: the people who work with you (a designer, someone for email set-up, an assistant teacher,
 * staff or a driver), their roles, skills and status, open tasks and what is due to them this month.
 * Like the owner's other project: you head the team, status tabs with counts, WhatsApp in one tap.
 */
export const TeamPage = ({ flash, settings, go }: { flash: Flash; settings?: FeatureSettings; go?: (page: string) => void }) => {
  const t = useT();
  const [cfg] = useBillingConfig();
  const [data, setData] = useState<Overview | null>(null);
  const [owner, setOwner] = useState('');
  const [tab, setTab] = useState<MemberStatus | 'all'>('active');
  const [q, setQ] = useState('');
  const [editing, setEditing] = useState<Form | null>(null);
  const payOn = featureOn(settings, 'team.pay');
  const tasksOn = featureOn(settings, 'team.assignments');
  const websiteOn = featureOn(settings, 'team.website');

  const load = useCallback(() => adminApi<Overview>('team_overview').then(setData).catch(e => flash('err', e.message)), [flash]);
  useEffect(() => { load(); adminApi<{ account: { displayName: string } }>('account').then(r => setOwner(r.account.displayName)).catch(() => undefined); }, [load]);

  const members = data?.members || [];
  const count = (s: MemberStatus | 'all') => members.filter(m => s === 'all' || m.status === s).length;
  const rows = useMemo(() => members
    .filter(m => (tab === 'all' || m.status === tab) && (!q || `${m.name} ${m.phone} ${m.email} ${roleLabel(data!.settings.roles, m.role, t)} ${m.skills.join(' ')}`.toLowerCase().includes(q.toLowerCase())))
    .sort((a, b) => a.order - b.order || a.name.localeCompare(b.name)), [members, tab, q]); // eslint-disable-line react-hooks/exhaustive-deps
  const totalDue = useMemo(() => { const m: PerCurrency = {}; for (const r of members) for (const [c, v] of Object.entries(r.due)) if (v > 0) addTo(m, c, v); return m; }, [members]);

  if (!data) return <div className="flex justify-center py-24"><Loader2 className="animate-spin text-fuchsia-400" /></div>;
  const active = members.filter(m => m.status === 'active');
  const open = members.reduce((s, m) => s + m.open, 0);
  const overdue = members.reduce((s, m) => s + m.overdue, 0);

  return (
    <>
      <PageHead title={t('Team')} sub={t('The people who work with you: their roles, tasks and what you owe them.')}
        action={<button className={btnPrimary} onClick={() => setEditing(blank(data.defaultCurrency))}><UserPlus size={15} />{t('Add team member')}</button>} />

      <div className="mb-5 grid grid-cols-2 gap-3 xl:grid-cols-4">
        <Stat icon={<Users size={17} />} label={t('Active members')} value={active.length} sub={t('{n} in all', { n: members.length })} />
        <Stat icon={<Briefcase size={17} />} accent="fuchsia" label={t('Open tasks')} value={open} onClick={tasksOn && go ? () => go('assignments') : undefined} sub={tasksOn ? t('Assigned or in progress') : undefined} />
        <Stat icon={<AlertTriangle size={17} />} accent="rose" alert={overdue > 0} label={t('Overdue tasks')} value={overdue} onClick={tasksOn && go ? () => go('assignments') : undefined} />
        {payOn && <Stat icon={<Wallet size={17} />} accent="amber" label={t('Due this month')} value={<span className="text-[0.8em]" dir="ltr">{perCur(totalDue, cfg, data.defaultCurrency, '0')}</span>} onClick={go ? () => go('payouts') : undefined} />}
      </div>

      {owner && (
        <div className="mb-5 flex items-center gap-3 rounded-2xl border border-fuchsia-400/40 bg-fuchsia-500/[0.05] p-3">
          <Avatar name={owner} size={44} />
          <div className="min-w-0">
            <p className="truncate font-bold text-a-ink">{owner}</p>
            <p className="flex items-center gap-1.5 text-xs text-a-muted"><Crown size={13} className="text-amber-500" />{t('You head the team')}</p>
          </div>
        </div>
      )}

      <Card>
        <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <Tabs<typeof tab> label={t('Status')} value={tab} onChange={setTab} items={[
            ...MEMBER_STATUSES.map(s => ({ id: s, label: memberStatusLabel(t, s), count: count(s) })),
            { id: 'all' as const, label: t('All'), count: count('all') },
          ]} />
          <label className="relative sm:w-64"><Search size={14} className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-a-faint" /><input className={`${input} !ps-9`} placeholder={t('Search the team')} value={q} onChange={e => setQ(e.target.value)} /></label>
        </div>
        {!rows.length ? (
          <Empty>{members.length ? t('Nobody here.') : <span className="flex flex-col items-center gap-3">{t('No team members yet. Add the people who help you: a designer, an assistant teacher, a driver …')}<button className={btnPrimary} onClick={() => setEditing(blank(data.defaultCurrency))}><Plus size={14} />{t('Add team member')}</button></span>}</Empty>
        ) : (
          <ul className="grid gap-3 lg:grid-cols-2">
            {rows.map(m => {
              const wa = waChatLink(m.phone, '');
              const due = Object.fromEntries(Object.entries(m.due).filter(([, v]) => v > 0));
              return (
                <li key={m.id} className={`flex gap-3 rounded-2xl border border-a-line bg-a-surface p-4 transition hover:border-fuchsia-400/50 ${m.status === 'left' ? 'opacity-70' : ''}`}>
                  <button type="button" className="flex min-w-0 flex-1 gap-3 text-start" onClick={() => setEditing(toForm(m))} aria-label={t('Edit {name}', { name: m.name })}>
                    <Avatar name={m.name} photo={m.photo} size={48} />
                    <span className="min-w-0 flex-1">
                      <span className="flex flex-wrap items-center gap-2">
                        <span className="truncate font-bold text-a-ink">{m.name}</span>
                        <Pill tone={STATUS_TONE[m.status]}>{memberStatusLabel(t, m.status)}</Pill>
                        {m.showOnWebsite && websiteOn && <Pill tone="fuchsia"><Globe size={11} />{t('On website')}</Pill>}
                      </span>
                      {m.role && <span className="block text-sm font-semibold text-fuchsia-600">{roleLabel(data.settings.roles, m.role, t)}</span>}
                      {m.skills.length > 0 && <span className="mt-1.5 flex flex-wrap gap-1">{m.skills.slice(0, 6).map(s => <span key={s} className="rounded-full bg-a-hover px-2 py-0.5 text-[0.7rem] font-semibold text-a-ink-2">{s}</span>)}</span>}
                      <span className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs text-a-muted">
                        {tasksOn && <span>{m.open === 1 ? t('One open task') : t('{n} open tasks', { n: m.open })}{m.overdue > 0 && <b className="ms-1 text-rose-600">· {t('{n} overdue', { n: m.overdue })}</b>}</span>}
                        {payOn && Object.keys(due).length > 0 && <span>{t('Due this month')}: <b className="text-a-ink" dir="ltr">{perCur(due, cfg, data.defaultCurrency)}</b></span>}
                        {m.phone && <bdi dir="ltr">{m.phone}</bdi>}
                      </span>
                    </span>
                  </button>
                  <div className="flex flex-col items-end gap-2">
                    <WaButton href={wa} label={`WhatsApp ${m.name}`} compact />
                    {m.email && <a href={`mailto:${m.email}`} aria-label={`${t('Email')} ${m.name}`} className="flex h-9 w-9 items-center justify-center rounded-full text-a-muted ring-1 ring-inset ring-a-line hover:text-fuchsia-600"><Mail size={15} /></a>}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </Card>

      {editing && <MemberEditor initial={editing} data={data} payOn={payOn} websiteOn={websiteOn} flash={flash} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); load(); }} />}
    </>
  );
};
