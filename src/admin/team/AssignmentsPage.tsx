import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertTriangle, CalendarClock, CheckCircle2, ClipboardList, Columns3, Link2, Loader2, Pencil, Play, Plus, Search, Send, Trash2, Users } from 'lucide-react';
import { adminApi } from '../api';
import { useT, type T } from '../i18n';
import { Card, Empty, Field, PageHead, Pill, Stat, btnGhost, btnPrimary, input } from '../ui';
import { MoneyInput } from '../billing/shared';
import { useBillingConfig } from '../money/shared';
import { currencyOf } from '../../../shared/billing';
import { featureOn, type FeatureSettings } from '../../../shared/features';
import { ASSIGNMENT_STATUSES, SOURCE_KINDS, assignmentMessage, waChatLink, type Assignment, type AssignmentStatus, type SourceKind, type TeamLang, type TeamSettings } from '../../../shared/team';
import { Avatar, Drawer, TASK_TONE, Tabs, WaButton, fmtDay, fmtMoney, roleLabel, sourceLabel, taskStatusLabel, type Flash } from './shared';

type MemberLite = { id: string; name: string; photo: string; phone: string; role: string; status: string; lang: TeamLang; currency: string; taskPay: boolean };
type Task = Assignment & { overdue: boolean };
type Data = { today: string; settings: TeamSettings; currencies: string[]; defaultCurrency: string; members: MemberLite[]; assignments: Task[] };
type Form = { id?: string; memberId: string; title: string; details: string; due: string; status: AssignmentStatus; source: { kind: SourceKind; id?: string; label: string }; amount: number; currency: string };

const LOCALE: Record<TeamLang, string> = { en: 'en-GB', bn: 'bn-BD-u-nu-latn', ar: 'ar-u-nu-latn' };
const dueIn = (due: string, l: TeamLang) => (due ? new Intl.DateTimeFormat(LOCALE[l], { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' }).format(new Date(`${due}T00:00:00Z`)) : '');

/** Click-to-chat link with the task in the member's own language. */
const taskWaLink = (a: Pick<Assignment, 'title' | 'details' | 'due' | 'amount' | 'currency'>, m: MemberLite | undefined, from: string) =>
  m ? waChatLink(m.phone, assignmentMessage(m.lang, { name: m.name.split(' ')[0], title: a.title, due: dueIn(a.due, m.lang), details: a.details, from, amount: a.amount > 0 ? fmtMoney(a.amount, a.currency) : '' })) : '';

const dueText = (t: T, a: Task, today: string) => {
  if (!a.due) return '';
  if (a.overdue) return t('Overdue since {date}', { date: fmtDay(a.due) });
  if (a.due === today) return t('Due today');
  return t('Due {date}', { date: fmtDay(a.due) });
};

const TaskEditor = ({ initial, data, onClose, onSaved, flash, from }: { initial: Form; data: Data; onClose: () => void; onSaved: (a: Assignment, wa: string) => void; flash: Flash; from: string }) => {
  const t = useT();
  const [cfg] = useBillingConfig();
  const [f, setF] = useState<Form>(initial);
  const [busy, setBusy] = useState(false);
  const set = (p: Partial<Form>) => setF(x => ({ ...x, ...p }));
  const member = data.members.find(m => m.id === f.memberId);
  const choices = data.members.filter(m => m.status !== 'left' || m.id === f.memberId);
  const save = async () => {
    setBusy(true);
    try {
      const r = await adminApi<{ assignment: Assignment; whatsapp: string }>('team_assignment_save', { assignment: f });
      flash('ok', r.whatsapp === 'sent' ? t('Saved, and the WhatsApp message was sent.') : t('Saved.'));
      onSaved(r.assignment, r.whatsapp);
    } catch (e: any) { flash('err', e.message); } finally { setBusy(false); }
  };
  const del = async () => {
    if (!f.id || !confirm(t('Delete this task?'))) return;
    try { await adminApi('team_assignment_delete', { id: f.id }); flash('ok', t('Deleted.')); onSaved(null as unknown as Assignment, ''); } catch (e: any) { flash('err', e.message); }
  };
  return (
    <Drawer title={f.id ? t('Edit task') : t('New task')} onClose={onClose}
      footer={<>
        <button className={btnPrimary} disabled={busy} onClick={save}>{busy && <Loader2 size={14} className="animate-spin" />}{f.id ? t('Save') : t('Give the task')}</button>
        <button className={btnGhost} onClick={onClose}>{t('Cancel')}</button>
        {f.id && <button className={`${btnGhost} ms-auto !text-rose-600`} onClick={del}><Trash2 size={14} />{t('Delete')}</button>}
      </>}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t('Team member')} className="sm:col-span-2">
          <select className={input} value={f.memberId} onChange={e => { const m = data.members.find(x => x.id === e.target.value); set({ memberId: e.target.value, currency: f.amount ? f.currency : m?.currency || f.currency }); }}>
            <option value="">{t('Choose a team member')}</option>
            {choices.map(m => <option key={m.id} value={m.id}>{m.name}{m.role ? ` · ${roleLabel(data.settings.roles, m.role, t)}` : ''}</option>)}
          </select>
        </Field>
        <Field label={t('Task')} className="sm:col-span-2"><input className={input} value={f.title} placeholder={t('e.g. Design the new logo')} onChange={e => set({ title: e.target.value })} /></Field>
        <Field label={t('Details')} className="sm:col-span-2"><textarea rows={3} className={input} value={f.details} onChange={e => set({ details: e.target.value })} /></Field>
        <Field label={t('Due date')}><input type="date" dir="ltr" className={input} value={f.due} onChange={e => set({ due: e.target.value })} /></Field>
        <Field label={t('Status')}><select className={input} value={f.status} onChange={e => set({ status: e.target.value as AssignmentStatus })}>{ASSIGNMENT_STATUSES.map(s => <option key={s} value={s}>{taskStatusLabel(t, s)}</option>)}</select></Field>
      </div>
      <fieldset className="space-y-3 rounded-xl border border-a-line p-4">
        <legend className="px-1 text-sm font-bold text-a-ink-2"><Link2 size={14} className="me-1 inline" />{t('What it is for')}</legend>
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label={t('Kind')}><select className={input} value={f.source.kind} onChange={e => set({ source: { ...f.source, kind: e.target.value as SourceKind } })}>{SOURCE_KINDS.map(k => <option key={k} value={k}>{sourceLabel(t, k)}</option>)}</select></Field>
          <Field label={t('Name or number')} className="sm:col-span-2" hint={t('e.g. the job number and client, the class or the event.')}><input className={input} value={f.source.label} onChange={e => set({ source: { ...f.source, label: e.target.value } })} /></Field>
        </div>
      </fieldset>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t('Pay for this task')} hint={member && !member.taskPay ? t('{name} is not paid per task (see the pay agreement); leave empty.', { name: member.name }) : t('Counts in the month the task is done.')}>
          <MoneyInput value={f.amount || undefined} currency={currencyOf(f.currency, cfg?.currencies)} onChange={v => set({ amount: v || 0 })} />
        </Field>
        <Field label={t('Currency')}><select className={input} value={f.currency} onChange={e => set({ currency: e.target.value })}>{data.currencies.map(c => <option key={c} value={c}>{c}</option>)}</select></Field>
      </div>
      {member?.phone && f.title && (
        <div className="rounded-xl bg-emerald-500/[0.07] p-3 text-sm">
          <p className="mb-2 font-semibold text-emerald-700 dark:text-emerald-300">{t('WhatsApp message (in {name}’s language)', { name: member.name })}</p>
          <pre className="whitespace-pre-wrap font-sans text-a-ink-2" dir={member.lang === 'ar' ? 'rtl' : 'ltr'}>{assignmentMessage(member.lang, { name: member.name.split(' ')[0], title: f.title, due: dueIn(f.due, member.lang), details: f.details, from, amount: f.amount > 0 ? fmtMoney(f.amount, f.currency, cfg) : '' })}</pre>
        </div>
      )}
    </Drawer>
  );
};

type View = 'status' | 'member';
const VIEW_KEY = 'admin-assignments-view';

/**
 * Dashboard → Assignments: tasks given to team members, for a job, AMC visit, program, class or event (or anything
 * else), with a due date, status and pay. Two views: a board by status and a list by member; overdue tasks stand out.
 * "WhatsApp" opens a chat with the task written in the member's language; "Send automatically" uses WhatsApp
 * automation when it is set up.
 */
export const AssignmentsPage = ({ flash, settings }: { flash: Flash; settings?: FeatureSettings }) => {
  const t = useT();
  const [cfg] = useBillingConfig();
  const [data, setData] = useState<Data | null>(null);
  const [owner, setOwner] = useState('');
  const [view, setView] = useState<View>(() => { try { return localStorage.getItem(VIEW_KEY) === 'member' ? 'member' : 'status'; } catch { return 'status'; } });
  const [tab, setTab] = useState<'open' | 'overdue' | 'done' | 'cancelled' | 'all'>('open');
  const [who, setWho] = useState('');
  const [q, setQ] = useState('');
  const [editing, setEditing] = useState<Form | null>(null);
  const [created, setCreated] = useState<Assignment | null>(null);
  const [busyId, setBusyId] = useState('');
  const autoOn = featureOn(settings, 'communication.whatsapp-automation');
  const payOn = featureOn(settings, 'team.pay');

  const load = useCallback(() => adminApi<Data>('team_assignments').then(setData).catch(e => flash('err', e.message)), [flash]);
  useEffect(() => { load(); adminApi<{ account: { displayName: string } }>('account').then(r => setOwner(r.account.displayName)).catch(() => undefined); }, [load]);
  useEffect(() => { try { localStorage.setItem(VIEW_KEY, view); } catch { /* ignore */ } }, [view]);

  const list = data?.assignments || [];
  const filtered = useMemo(() => list.filter(a =>
    (!who || a.memberId === who)
    && (tab === 'all' || (tab === 'open' ? a.status === 'assigned' || a.status === 'in_progress' : tab === 'overdue' ? a.overdue : a.status === tab))
    && (!q || `${a.title} ${a.details} ${a.source.label}`.toLowerCase().includes(q.toLowerCase())),
  ).sort((a, b) => Number(b.overdue) - Number(a.overdue) || (a.due || '9999').localeCompare(b.due || '9999') || b.createdAt.localeCompare(a.createdAt)), [list, who, tab, q]);

  if (!data) return <div className="flex justify-center py-24"><Loader2 className="animate-spin text-fuchsia-400" /></div>;
  const memberOf = (id: string) => data.members.find(m => m.id === id);
  const blank = (): Form => {
    const m = data.members.find(x => x.id === who && x.status !== 'left');
    return { memberId: m?.id || '', title: '', details: '', due: '', status: 'assigned', source: { kind: 'other', label: '' }, amount: 0, currency: m?.currency || data.defaultCurrency };
  };
  const toForm = (a: Assignment): Form => ({ id: a.id, memberId: a.memberId, title: a.title, details: a.details, due: a.due, status: a.status, source: { ...a.source }, amount: a.amount, currency: a.currency });
  const quick = async (a: Task, status: AssignmentStatus) => {
    setBusyId(a.id);
    try { await adminApi('team_assignment_status', { id: a.id, status }); await load(); } catch (e: any) { flash('err', e.message); } finally { setBusyId(''); }
  };
  const autoSend = async (a: Task) => {
    setBusyId(a.id);
    try {
      const r = await adminApi<{ result: string }>('team_assignment_notify', { id: a.id });
      flash(r.result === 'sent' ? 'ok' : 'err', r.result === 'sent' ? t('WhatsApp message sent.') : r.result === 'no_number' ? t('This member has no WhatsApp number.') : r.result === 'off' ? t('WhatsApp automation is not set up, or the "New task to a team member" message is off (Settings → Integrations → WhatsApp). Use the WhatsApp button instead.') : t('The WhatsApp message could not be sent.'));
      await load();
    } catch (e: any) { flash('err', e.message); } finally { setBusyId(''); }
  };
  const counts = {
    open: list.filter(a => a.status === 'assigned' || a.status === 'in_progress').length,
    overdue: list.filter(a => a.overdue).length,
    done: list.filter(a => a.status === 'done').length,
    cancelled: list.filter(a => a.status === 'cancelled').length,
  };
  const thisMonth = data.today.slice(0, 7);

  const TaskCard = ({ a, showMember = true, showStatus = true }: { a: Task; showMember?: boolean; showStatus?: boolean }) => {
    const m = memberOf(a.memberId);
    const wa = a.status === 'assigned' || a.status === 'in_progress' ? taskWaLink(a, m, owner) : '';
    return (
      <li className={`rounded-xl border bg-a-surface p-3.5 ${a.overdue ? 'border-rose-400/60 bg-rose-500/[0.04]' : 'border-a-line'}`}>
        <div className="flex items-start gap-2">
          <button type="button" className="min-w-0 flex-1 text-start" onClick={() => setEditing(toForm(a))}>
            <span className="block font-semibold leading-snug text-a-ink">{a.title}</span>
            {a.source.label && <span className="mt-0.5 block truncate text-xs text-a-muted"><span className="font-semibold text-fuchsia-600">{sourceLabel(t, a.source.kind)}</span> · {a.source.label}</span>}
          </button>
          {showStatus && <Pill tone={TASK_TONE[a.status]}>{taskStatusLabel(t, a.status)}</Pill>}
        </div>
        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-a-muted">
          {showMember && m && <span className="inline-flex items-center gap-1.5"><Avatar name={m.name} photo={m.photo} size={20} />{m.name}</span>}
          {a.due && <span className={`inline-flex items-center gap-1 ${a.overdue ? 'font-bold text-rose-600' : ''}`}>{a.overdue ? <AlertTriangle size={12} /> : <CalendarClock size={12} />}{dueText(t, a, data.today)}</span>}
          {a.status === 'done' && a.doneAt && <span className="inline-flex items-center gap-1 text-emerald-600"><CheckCircle2 size={12} />{t('Done {date}', { date: fmtDay(a.doneAt) })}</span>}
          {payOn && a.amount > 0 && <span className="font-semibold text-a-ink-2" dir="ltr">{fmtMoney(a.amount, a.currency, cfg)}</span>}
          {a.notifiedAt && <span className="text-emerald-600">{t('Sent on WhatsApp')}</span>}
        </div>
        {(a.status === 'assigned' || a.status === 'in_progress') && (
          <div className="mt-3 flex flex-wrap gap-1.5">
            {a.status === 'assigned' && <button className={`${btnGhost} !h-8 !px-3 !text-xs`} disabled={busyId === a.id} onClick={() => quick(a, 'in_progress')}><Play size={12} />{t('Start')}</button>}
            <button className={`${btnGhost} !h-8 !px-3 !text-xs`} disabled={busyId === a.id} onClick={() => quick(a, 'done')}><CheckCircle2 size={12} />{t('Mark done')}</button>
            <WaButton href={wa} label={t('Notify {name} on WhatsApp', { name: m?.name || '' })} />
            {autoOn && m?.phone && <button className={`${btnGhost} !h-8 !px-3 !text-xs`} disabled={busyId === a.id} onClick={() => autoSend(a)} title={t('Send automatically (WhatsApp automation)')}><Send size={12} />{t('Auto-send')}</button>}
            <button className={`${btnGhost} !h-8 !w-8 !px-0`} aria-label={t('Edit task')} onClick={() => setEditing(toForm(a))}><Pencil size={12} /></button>
          </div>
        )}
      </li>
    );
  };

  const columns: AssignmentStatus[] = tab === 'cancelled' ? ['cancelled'] : tab === 'done' ? ['done'] : tab === 'all' ? ['assigned', 'in_progress', 'done', 'cancelled'] : ['assigned', 'in_progress'];
  const byMember = data.members.map(m => ({ m, tasks: filtered.filter(a => a.memberId === m.id) })).filter(g => g.tasks.length);
  const justMember = created ? memberOf(created.memberId) : undefined;
  const justWa = created ? taskWaLink(created, justMember, owner) : '';

  return (
    <>
      <PageHead title={t('Assignments')} sub={t('Tasks you give your team: what, for which job, class or event, by when, and for how much.')}
        action={<button className={btnPrimary} disabled={!data.members.some(m => m.status !== 'left')} onClick={() => setEditing(blank())}><Plus size={15} />{t('New task')}</button>} />

      {created && (
        <div role="status" className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-500/30 bg-emerald-500/[0.07] p-4">
          <p className="flex items-center gap-2 font-semibold text-emerald-700 dark:text-emerald-300"><CheckCircle2 size={18} />{t('Task given to {name}.', { name: justMember?.name || '' })}{created.notifiedAt ? ` ${t('Sent on WhatsApp')}.` : ''}</p>
          <div className="flex gap-2">
            {justWa && !created.notifiedAt && <WaButton href={justWa} label={t('Notify {name} on WhatsApp', { name: justMember?.name || '' })} />}
            <button className={`${btnGhost} !h-9`} onClick={() => setCreated(null)}>{t('Close')}</button>
          </div>
        </div>
      )}

      <div className="mb-5 grid grid-cols-2 gap-3 xl:grid-cols-4">
        <Stat icon={<ClipboardList size={17} />} accent="fuchsia" label={t('Open tasks')} value={counts.open} onClick={() => setTab('open')} />
        <Stat icon={<AlertTriangle size={17} />} accent="rose" alert={counts.overdue > 0} label={t('Overdue tasks')} value={counts.overdue} onClick={() => setTab('overdue')} />
        <Stat icon={<CheckCircle2 size={17} />} accent="green" label={t('Done this month')} value={list.filter(a => a.status === 'done' && a.doneAt.startsWith(thisMonth)).length} onClick={() => setTab('done')} />
        <Stat icon={<Users size={17} />} label={t('People with open tasks')} value={new Set(list.filter(a => a.status === 'assigned' || a.status === 'in_progress').map(a => a.memberId)).size} />
      </div>

      <Card>
        <div className="mb-4 flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
          <Tabs<typeof tab> label={t('Status')} value={tab} onChange={setTab} items={[
            { id: 'open', label: t('Open'), count: counts.open },
            { id: 'overdue', label: t('Overdue'), count: counts.overdue, alert: counts.overdue > 0 },
            { id: 'done', label: t('Done'), count: counts.done },
            { id: 'cancelled', label: t('Cancelled'), count: counts.cancelled },
            { id: 'all', label: t('All'), count: list.length },
          ]} />
          <div className="flex flex-wrap items-center gap-2">
            <select aria-label={t('Team member')} className={`${input} !min-h-10 !w-auto !py-1.5`} value={who} onChange={e => setWho(e.target.value)}>
              <option value="">{t('Everyone')}</option>
              {data.members.map(m => <option key={m.id} value={m.id}>{m.name}</option>)}
            </select>
            <label className="relative"><Search size={14} className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-a-faint" /><input className={`${input} !min-h-10 !w-52 !py-1.5 !ps-9`} placeholder={t('Search tasks')} value={q} onChange={e => setQ(e.target.value)} /></label>
            <div role="group" aria-label={t('View')} className="flex rounded-full border border-a-line p-0.5">
              <button type="button" aria-pressed={view === 'status'} onClick={() => setView('status')} className={`flex h-8 items-center gap-1.5 rounded-full px-3 text-xs font-bold ${view === 'status' ? 'bg-fuchsia-500/15 text-fuchsia-700 dark:text-fuchsia-200' : 'text-a-muted'}`}><Columns3 size={13} />{t('By status')}</button>
              <button type="button" aria-pressed={view === 'member'} onClick={() => setView('member')} className={`flex h-8 items-center gap-1.5 rounded-full px-3 text-xs font-bold ${view === 'member' ? 'bg-fuchsia-500/15 text-fuchsia-700 dark:text-fuchsia-200' : 'text-a-muted'}`}><Users size={13} />{t('By member')}</button>
            </div>
          </div>
        </div>

        {!data.members.length ? <Empty>{t('Add your team members first (Team page), then give them tasks here.')}</Empty>
          : !filtered.length ? <Empty>{list.length ? t('No tasks here.') : t('No tasks yet. Give someone a task with “New task”.')}</Empty>
          : view === 'status' ? (
            <div className={`grid gap-4 ${columns.length > 1 ? 'md:grid-cols-2' : ''} ${columns.length > 2 ? 'xl:grid-cols-4' : ''}`}>
              {columns.map(s => {
                const items = filtered.filter(a => a.status === s);
                return (
                  <section key={s} className="rounded-2xl bg-a-soft/60 p-3" aria-label={taskStatusLabel(t, s)}>
                    <h3 className="mb-3 flex items-center justify-between px-1 text-sm font-bold text-a-ink-2"><span className="flex items-center gap-2"><Pill tone={TASK_TONE[s]}>{taskStatusLabel(t, s)}</Pill></span><span className="tabular-nums text-a-muted">{items.length}</span></h3>
                    {items.length ? <ul className="space-y-2.5">{items.map(a => <TaskCard key={a.id} a={a} showStatus={false} />)}</ul> : <p className="px-1 py-4 text-center text-xs text-a-faint">—</p>}
                  </section>
                );
              })}
            </div>
          ) : (
            <div className="space-y-5">
              {byMember.map(({ m, tasks }) => (
                <section key={m.id} aria-label={m.name}>
                  <h3 className="mb-2 flex items-center gap-2 font-bold text-a-ink"><Avatar name={m.name} photo={m.photo} size={32} />{m.name}
                    {m.role && <span className="text-sm font-semibold text-fuchsia-600">· {roleLabel(data.settings.roles, m.role, t)}</span>}
                    <span className="ms-auto text-xs font-semibold text-a-muted">{tasks.length === 1 ? t('One task') : t('{n} tasks', { n: tasks.length })}{tasks.some(x => x.overdue) && <b className="ms-1 text-rose-600">· {t('{n} overdue', { n: tasks.filter(x => x.overdue).length })}</b>}</span>
                  </h3>
                  <ul className="grid gap-2.5 md:grid-cols-2">{tasks.map(a => <TaskCard key={a.id} a={a} showMember={false} />)}</ul>
                </section>
              ))}
            </div>
          )}
      </Card>

      {editing && <TaskEditor initial={editing} data={data} flash={flash} from={owner} onClose={() => setEditing(null)}
        onSaved={(a) => { const isNew = !editing.id; setEditing(null); if (isNew && a) setCreated(a); load(); }} />}
    </>
  );
};
