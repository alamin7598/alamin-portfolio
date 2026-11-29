import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { CalendarDays, ChevronDown, Download, Loader2, MessageCircle, Pencil, Plus, Save, Trash2, UserPlus } from 'lucide-react';
import { adminApi } from '../api';
import { Card, Empty, Field, PageHead, Pill, btnGhost, btnPrimary, input } from '../ui';
import { useT } from '../i18n';
import { Chips, ContactButtons, Modal, downloadText, waLink } from '../tutoring/shared';
import { VOLUNTEER_STATUSES, type CampaignSummary, type Volunteer, type VolunteerStatus, type VolunteerTask } from '../../../shared/community';
import { Spinner, fmtDay, todayYmd, tx, volunteerStatusLabel, volunteerTone, type PageProps } from './shared';

type Data = { volunteers: Volunteer[]; campaigns: CampaignSummary[] };

const EditVolunteer = ({ v, campaigns, onClose, onDone, flash }: { v: Partial<Volunteer>; campaigns: CampaignSummary[]; onClose: () => void; onDone: () => void; flash: PageProps['flash'] }) => {
  const t = useT();
  const [x, setX] = useState<Partial<Volunteer>>({ name: '', phone: '', email: '', area: '', skills: '', availability: '', campaignId: '', status: 'active', note: '', ...v });
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    try { await adminApi('com_volunteer_save', { volunteer: x }); flash('ok', t('Saved.')); onDone(); } catch (e: any) { flash('err', e.message); } finally { setBusy(false); }
  };
  const f = (k: keyof Volunteer, label: string, ltr = false) => <Field label={label}><input className={input} dir={ltr ? 'ltr' : undefined} value={String(x[k] ?? '')} onChange={e => setX({ ...x, [k]: e.target.value })} /></Field>;
  return (
    <Modal title={x.id ? t('Edit volunteer') : t('Add volunteer')} onClose={onClose} wide>
      <div className="grid gap-3 sm:grid-cols-2">
        {f('name', t('Name'))}{f('phone', t('Phone / WhatsApp'), true)}{f('email', t('Email'), true)}{f('area', t('Area / city'))}{f('skills', t('Skills'))}{f('availability', t('When free'))}
        <Field label={t('Campaign')}><select className={input} value={x.campaignId || ''} onChange={e => setX({ ...x, campaignId: e.target.value })}><option value="">{t('Any campaign')}</option>{campaigns.map(c => <option key={c.id} value={c.id}>{tx(c.title, t.lang)}</option>)}</select></Field>
        <Field label={t('Status')}><select className={input} value={x.status} onChange={e => setX({ ...x, status: e.target.value as VolunteerStatus })}>{VOLUNTEER_STATUSES.map(s => <option key={s} value={s}>{volunteerStatusLabel(t, s)}</option>)}</select></Field>
        <Field label={t('Notes')} className="sm:col-span-2"><textarea rows={2} className={input} value={x.note || ''} onChange={e => setX({ ...x, note: e.target.value })} /></Field>
      </div>
      <div className="mt-5 flex gap-2"><button className={btnPrimary} disabled={busy} onClick={save}>{busy ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}{t('Save')}</button><button className={btnGhost} onClick={onClose}>{t('Cancel')}</button></div>
    </Modal>
  );
};

const Tasks = ({ v, campaigns, onChange, flash }: { v: Volunteer; campaigns: CampaignSummary[]; onChange: (v: Volunteer) => void; flash: PageProps['flash'] }) => {
  const t = useT();
  const [task, setTask] = useState<Partial<VolunteerTask>>({ title: '', date: todayYmd(), campaignId: v.campaignId });
  const [busy, setBusy] = useState(false);
  const title = new Map(campaigns.map(c => [c.id, tx(c.title, t.lang)]));
  const call = async (action: string, body: unknown) => {
    setBusy(true);
    try { const r = await adminApi<{ volunteer: Volunteer }>(action, body); onChange(r.volunteer); return true; } catch (e: any) { flash('err', e.message); return false; } finally { setBusy(false); }
  };
  return (
    <div className="mt-3 space-y-3 rounded-xl bg-a-soft p-3">
      {v.tasks.length ? (
        <ul className="divide-y divide-a-line">
          {v.tasks.map(k => (
            <li key={k.id} className="flex items-center gap-2 py-2">
              <input type="checkbox" className="h-4 w-4 accent-fuchsia-600" checked={k.done} disabled={busy} aria-label={t('Done')} onChange={e => call('com_task_save', { volunteerId: v.id, task: { ...k, done: e.target.checked } })} />
              <span className={`min-w-0 flex-1 text-sm ${k.done ? 'text-a-faint line-through' : 'text-a-ink'}`}>{k.title}<span className="ms-2 text-xs text-a-faint">{fmtDay(k.date)}{k.campaignId ? ` · ${title.get(k.campaignId) || ''}` : ''}</span></span>
              <button className="grid h-9 w-9 place-items-center rounded-lg text-rose-500 hover:bg-rose-500/10" aria-label={t('Delete')} disabled={busy} onClick={() => call('com_task_delete', { volunteerId: v.id, taskId: k.id })}><Trash2 size={14} /></button>
            </li>
          ))}
        </ul>
      ) : <p className="text-sm text-a-faint">{t('No tasks yet.')}</p>}
      <div className="grid gap-2 sm:grid-cols-[1fr_10rem_12rem_auto] sm:items-end">
        <Field label={t('Task')}><input className={input} value={task.title} onChange={e => setTask({ ...task, title: e.target.value })} placeholder={t('e.g. Pack iftar boxes')} /></Field>
        <Field label={t('Date')}><input type="date" className={input} value={task.date} onChange={e => setTask({ ...task, date: e.target.value })} /></Field>
        <Field label={t('Campaign')}><select className={input} value={task.campaignId || ''} onChange={e => setTask({ ...task, campaignId: e.target.value })}><option value="">—</option>{campaigns.filter(c => c.status !== 'archived').map(c => <option key={c.id} value={c.id}>{tx(c.title, t.lang)}</option>)}</select></Field>
        <button className={btnPrimary} disabled={busy || (task.title || '').trim().length < 2 || !task.date} onClick={async () => { if (await call('com_task_save', { volunteerId: v.id, task })) setTask({ ...task, title: '' }); }}><Plus size={14} />{t('Add task')}</button>
      </div>
    </div>
  );
};

/** Community → Volunteers: sign-ups from the website and by hand, statuses, tasks per campaign, WhatsApp. */
export const VolunteersPage = ({ flash }: PageProps) => {
  const t = useT();
  const [data, setData] = useState<Data | null>(null);
  const [status, setStatus] = useState<'all' | VolunteerStatus>('all');
  const [campaign, setCampaign] = useState('');
  const [q, setQ] = useState('');
  const [open, setOpen] = useState('');
  const [edit, setEdit] = useState<Partial<Volunteer> | null>(null);
  const load = useCallback(() => adminApi<Data>('com_volunteers').then(setData).catch(e => flash('err', e.message)), [flash]);
  useEffect(() => { void load(); }, [load]);
  const titles = useMemo(() => new Map((data?.campaigns || []).map(c => [c.id, tx(c.title, t.lang)])), [data, t.lang]);
  if (!data) return <Spinner />;
  const needle = q.trim().toLowerCase();
  const list = data.volunteers
    .filter(v => (status === 'all' || v.status === status) && (!campaign || v.campaignId === campaign || v.tasks.some(k => k.campaignId === campaign))
      && (!needle || [v.name, v.phone, v.email, v.area, v.skills].some(x => x.toLowerCase().includes(needle))))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const setVol = (v: Volunteer) => setData(d => (d ? { ...d, volunteers: d.volunteers.map(x => (x.id === v.id ? v : x)) } : d));
  const changeStatus = async (v: Volunteer, s: VolunteerStatus) => {
    try { const r = await adminApi<{ volunteer: Volunteer }>('com_volunteer_status', { id: v.id, status: s }); setVol(r.volunteer); } catch (e: any) { flash('err', e.message); }
  };
  const remove = async (v: Volunteer) => {
    if (!confirm(t('Delete this volunteer and their tasks?'))) return;
    try { await adminApi('com_volunteer_delete', { id: v.id }); flash('ok', t('Deleted.')); void load(); } catch (e: any) { flash('err', e.message); }
  };
  const csv = async () => { try { const r = await adminApi<{ name: string; csv: string }>('com_volunteers_csv'); downloadText(r.name, r.csv); } catch (e: any) { flash('err', e.message); } };
  return (
    <>
      <PageHead title={t('Volunteers')} sub={t('People who signed up on the website or you added. Give them tasks per campaign; message them on WhatsApp.')} action={<>
        <a className={btnGhost} href="/volunteer" target="_blank" rel="noreferrer"><UserPlus size={14} />{t('Sign-up page')}</a>
        <button className={btnGhost} onClick={csv}><Download size={14} />{t('Export CSV')}</button>
        <button className={btnPrimary} onClick={() => setEdit({})}><Plus size={14} />{t('Add volunteer')}</button>
      </>} />
      <Card>
        <div className="mb-4 flex flex-col gap-3">
          <div className="flex flex-col gap-2 sm:flex-row">
            <input className={`${input} sm:max-w-xs`} value={q} onChange={e => setQ(e.target.value)} placeholder={t('Search name, phone, area, skills')} aria-label={t('Search')} />
            <select className={`${input} sm:max-w-xs`} value={campaign} onChange={e => setCampaign(e.target.value)} aria-label={t('Campaign')}><option value="">{t('All campaigns')}</option>{data.campaigns.map(c => <option key={c.id} value={c.id}>{titles.get(c.id)}</option>)}</select>
          </div>
          <Chips<'all' | VolunteerStatus> value={status} onChange={setStatus} items={[{ id: 'all', label: t('All'), n: data.volunteers.length }, ...VOLUNTEER_STATUSES.map(s => ({ id: s, label: volunteerStatusLabel(t, s), n: data.volunteers.filter(v => v.status === s).length }))]} />
        </div>
        {!list.length ? <Empty>{data.volunteers.length ? t('Nothing here.') : t('No volunteers yet. Share the sign-up page, or add someone.')}</Empty> : (
          <ul className="divide-y divide-a-line">
            {list.map(v => {
              const wa = waLink(v.phone, t('Assalamu alaikum {name}.', { name: v.name }));
              const next = v.tasks.find(k => !k.done);
              return (
                <li key={v.id} className="py-3">
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-start">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2"><b className="text-a-ink">{v.name}</b><Pill tone={volunteerTone(v.status)}>{volunteerStatusLabel(t, v.status)}</Pill>{v.campaignId && <span className="text-xs text-a-muted">{titles.get(v.campaignId)}</span>}</div>
                      <p className="mt-0.5 text-xs text-a-muted"><span dir="ltr">{v.phone}</span>{v.area && <> · {v.area}</>}{v.availability && <> · {v.availability}</>}</p>
                      {v.skills && <p className="text-sm text-a-ink-2">{v.skills}</p>}
                      {v.message && <p className="text-sm text-a-muted">“{v.message}”</p>}
                      {next && <p className="mt-1 flex items-center gap-1 text-xs text-fuchsia-600"><CalendarDays size={12} />{fmtDay(next.date)} · {next.title}</p>}
                    </div>
                    <div className="flex flex-wrap items-center gap-1">
                      {wa && <a className={btnGhost} href={wa} target="_blank" rel="noreferrer"><MessageCircle size={14} className="text-emerald-600" />WhatsApp</a>}
                      <ContactButtons email={v.email} />
                      <select className={`${input} !w-auto !py-1.5 text-sm`} value={v.status} aria-label={t('Status')} onChange={e => changeStatus(v, e.target.value as VolunteerStatus)}>{VOLUNTEER_STATUSES.map(s => <option key={s} value={s}>{volunteerStatusLabel(t, s)}</option>)}</select>
                      <button className={btnGhost} onClick={() => setOpen(open === v.id ? '' : v.id)} aria-expanded={open === v.id}><ChevronDown size={14} className={open === v.id ? 'rotate-180' : ''} />{t('Tasks')} ({v.tasks.filter(k => !k.done).length})</button>
                      <button className="grid h-9 w-9 place-items-center rounded-lg text-a-muted hover:bg-a-hover" aria-label={t('Edit')} onClick={() => setEdit(v)}><Pencil size={14} /></button>
                      <button className="grid h-9 w-9 place-items-center rounded-lg text-rose-500 hover:bg-rose-500/10" aria-label={t('Delete')} onClick={() => remove(v)}><Trash2 size={14} /></button>
                    </div>
                  </div>
                  {open === v.id && <Tasks v={v} campaigns={data.campaigns} onChange={setVol} flash={flash} />}
                </li>
              );
            })}
          </ul>
        )}
      </Card>
      {edit && <EditVolunteer v={edit} campaigns={data.campaigns} flash={flash} onClose={() => setEdit(null)} onDone={() => { setEdit(null); void load(); }} />}
    </>
  );
};
