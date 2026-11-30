import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowLeft, CalendarPlus, Check, Eye, Inbox, Loader2, MapPin, Pencil, Plus, Save, Trash2, Video } from 'lucide-react';
import { adminApi } from '../api';
import { BiField, Card, Empty, Field, PageHead, Pill, Toggle, btnGhost, btnPrimary, input } from '../ui';
import { useT, type T } from '../i18n';
import { Chips, ContactButtons, Modal } from '../tutoring/shared';
import { INVITE_STATUSES, e3, splitEvents, type Invitation, type InviteStatus, type KEvent, type KEventSummary } from '../../../shared/knowledge';
import { Segments, filled, fmtDate, fmtWhen, fromInput, toInput, useTx, type KPageProps } from './shared';

type InviteRow = Omit<Invitation, 'message'> & { excerpt: string };
type Data = { events: KEventSummary[]; invitations: InviteRow[]; tz: string };

const statusLabel = (t: T, s: InviteStatus) => (s === 'new' ? t('New') : s === 'talking' ? t('Talking') : s === 'accepted' ? t('Accepted') : s === 'declined' ? t('Declined') : t('Done'));
const statusTone = (s: InviteStatus) => (s === 'new' ? 'amber' : s === 'talking' ? 'fuchsia' : s === 'accepted' ? 'green' : s === 'declined' ? 'red' : 'slate') as 'amber' | 'fuchsia' | 'green' | 'red' | 'slate';
const blank = (): Partial<KEvent> => ({ visibility: 'public', cancelled: false, title: e3(), start: '', end: '', venue: e3(), online: '', mapUrl: '', description: e3(), slug: '' });

const EventEditor = ({ initial, tz, onClose, onSaved, flash }: { initial: Partial<KEvent>; tz: string; onClose: () => void; onSaved: (e: KEvent) => void; flash: KPageProps['flash'] }) => {
  const t = useT();
  const [e, setE] = useState(initial);
  const [busy, setBusy] = useState(false);
  const set = (patch: Partial<KEvent>) => setE(x => ({ ...x, ...patch }));
  const save = async () => {
    setBusy(true);
    try { const r = await adminApi<{ event: KEvent }>('kn_event_save', { event: e }); flash('ok', t('Saved.')); setE(r.event); onSaved(r.event); } catch (err: any) { flash('err', err.message); } finally { setBusy(false); }
  };
  return (
    <>
      <PageHead title={e.id ? t('Edit event') : t('New event')} sub={t('Times are in your timezone ({tz}).', { tz })} action={<>
        <button className={btnGhost} onClick={onClose}><ArrowLeft size={14} className="rtl:rotate-180" />{t('Back')}</button>
        <button className={btnPrimary} disabled={busy} onClick={save}>{busy ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}{t('Save')}</button>
      </>} />
      <div className="space-y-6">
        <Card title={t('The event')}>
          <div className="space-y-4">
            <BiField label={t('Title')} value={filled(e.title)} onChange={v => set({ title: filled(v) })} />
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label={t('Starts')}><input type="datetime-local" className={input} value={toInput(e.start || '', tz)} onChange={x => set({ start: fromInput(x.target.value, tz) })} /></Field>
              <Field label={t('Ends (optional)')}><input type="datetime-local" className={input} value={toInput(e.end || '', tz)} onChange={x => set({ end: fromInput(x.target.value, tz) })} /></Field>
            </div>
            <BiField label={t('Venue and address')} rows={2} value={filled(e.venue)} onChange={v => set({ venue: filled(v) })} />
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label={t('Map link')}><input className={input} dir="ltr" placeholder="https://maps.google.com/…" value={e.mapUrl || ''} onChange={x => set({ mapUrl: x.target.value.trim() })} /></Field>
              <Field label={t('Online link (live stream, Zoom …)')}><input className={input} dir="ltr" placeholder="https://…" value={e.online || ''} onChange={x => set({ online: x.target.value.trim() })} /></Field>
            </div>
            <BiField label={t('Description (Markdown)')} rows={4} value={filled(e.description)} onChange={v => set({ description: filled(v) })} />
          </div>
        </Card>
        <Card title={t('On the website')}>
          <div className="space-y-4">
            <Segments label={t('Who sees it')} value={e.visibility || 'public'} onChange={visibility => set({ visibility })} items={[{ id: 'public', label: t('Public — on /events') }, { id: 'private', label: t('Private — only in my calendar') }]} />
            <Toggle checked={!!e.cancelled} onChange={cancelled => set({ cancelled })}>{t('Cancelled (shown as cancelled)')}</Toggle>
          </div>
        </Card>
        <div className="flex flex-wrap gap-2 pb-6"><button className={btnPrimary} disabled={busy} onClick={save}>{busy ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}{t('Save')}</button><button className={btnGhost} onClick={onClose}>{t('Cancel')}</button></div>
      </div>
    </>
  );
};

const InvitationView = ({ id, onClose, onChanged, onEvent, flash }: { id: string; onClose: () => void; onChanged: () => void; onEvent: (e: KEvent) => void; flash: KPageProps['flash'] }) => {
  const t = useT();
  const [inv, setInv] = useState<Invitation | null>(null);
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => { adminApi<{ invitation: Invitation }>('kn_invitation', undefined, `&id=${id}`).then(r => { setInv(r.invitation); setNotes(r.invitation.notes); }).catch(e => flash('err', e.message)); }, [id, flash]);
  const save = async (patch: { status?: InviteStatus; notes?: string }) => {
    setBusy(true);
    try { const r = await adminApi<{ invitation: Invitation }>('kn_invitation_save', { id, ...patch }); setInv(r.invitation); onChanged(); flash('ok', t('Saved.')); } catch (e: any) { flash('err', e.message); } finally { setBusy(false); }
  };
  const makeEvent = async () => {
    setBusy(true);
    try { const r = await adminApi<{ event: KEvent }>('kn_invitation_event', { id }); onChanged(); onEvent(r.event); } catch (e: any) { flash('err', e.message); } finally { setBusy(false); }
  };
  const row = (k: string, v: React.ReactNode) => (v ? <div className="grid grid-cols-[9rem_1fr] gap-2 py-1.5 text-sm"><span className="text-a-muted">{k}</span><span className="min-w-0 break-words text-a-ink">{v}</span></div> : null);
  return (
    <Modal title={inv ? inv.name : t('Invitation')} onClose={onClose} wide>
      {!inv ? <Loader2 className="animate-spin text-fuchsia-500" /> : (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2"><Pill tone={statusTone(inv.status)}>{statusLabel(t, inv.status)}</Pill><span className="text-xs text-a-faint">{fmtWhen(inv.createdAt, Intl.DateTimeFormat().resolvedOptions().timeZone)}</span><span className="flex-1" />
            <ContactButtons phone={inv.phone} email={inv.email} text={t('Assalamu alaikum {name}, thank you for your invitation about “{topic}”.', { name: inv.name, topic: inv.topic })} /></div>
          <div className="divide-y divide-a-line rounded-xl border border-a-line px-4">
            {row(t('Organisation'), inv.org)}{row(t('Phone'), <span dir="ltr">{inv.phone}</span>)}{row(t('Email'), inv.email)}{row(t('Topic'), inv.topic)}
            {row(t('Preferred date'), inv.preferredDate ? fmtDate(inv.preferredDate) : '')}{row(t('Place'), inv.place)}{row(t('Audience'), inv.audience ? String(inv.audience) : '')}
            {row(t('Message'), inv.message ? <span className="whitespace-pre-line">{inv.message}</span> : '')}
          </div>
          <Field label={t('Status')}>
            <div className="flex flex-wrap gap-1.5">{INVITE_STATUSES.map(s => (
              <button key={s} type="button" disabled={busy} aria-pressed={inv.status === s} onClick={() => save({ status: s })}
                className={`h-9 rounded-lg px-3 text-xs font-bold ${inv.status === s ? 'bg-gradient-to-r from-purple-600 to-fuchsia-600 text-white' : 'bg-a-soft text-a-muted hover:text-a-ink'}`}>{statusLabel(t, s)}</button>
            ))}</div>
          </Field>
          <Field label={t('My notes (private)')}><textarea rows={3} className={input} maxLength={4000} value={notes} onChange={e => setNotes(e.target.value)} /></Field>
          <div className="flex flex-wrap gap-2">
            <button className={btnGhost} disabled={busy || notes === inv.notes} onClick={() => save({ notes })}><Save size={14} />{t('Save notes')}</button>
            {inv.status === 'accepted' && <button className={btnPrimary} disabled={busy} onClick={makeEvent}><CalendarPlus size={14} />{inv.eventId ? t('Open the event') : t('Make it an event')}</button>}
          </div>
          {inv.status !== 'accepted' && !inv.eventId && <p className="text-xs text-a-faint">{t('Mark it accepted to turn it into an event (private until you make it public).')}</p>}
        </div>
      )}
    </Modal>
  );
};

/** Knowledge → Events & speaking (PageId 'events'): the talk schedule and the invitation inbox. */
export const EventsPage = ({ flash }: KPageProps) => {
  const t = useT();
  const tx = useTx();
  const [data, setData] = useState<Data | null>(null);
  const [tab, setTab] = useState<'events' | 'invitations'>('events');
  const [edit, setEdit] = useState<Partial<KEvent> | null>(null);
  const [inv, setInv] = useState<string | null>(null);
  const [st, setSt] = useState<'open' | InviteStatus | 'all'>('open');
  const load = useCallback(() => adminApi<Data>('kn_events').then(setData).catch(e => flash('err', e.message)), [flash]);
  useEffect(() => { void load(); }, [load]);
  const split = useMemo(() => splitEvents(data?.events || []), [data]);
  const invites = useMemo(() => [...(data?.invitations || [])].sort((a, b) => b.createdAt.localeCompare(a.createdAt)), [data]);
  const fresh = invites.filter(i => i.status === 'new').length;
  const open = async (id: string) => { try { setEdit((await adminApi<{ event: KEvent }>('kn_event', undefined, `&id=${id}`)).event); } catch (e: any) { flash('err', e.message); } };
  const del = async (e: KEventSummary) => {
    if (!confirm(t('Delete “{name}”? This cannot be undone.', { name: tx(e.title) }))) return;
    try { await adminApi('kn_event_delete', { id: e.id }); flash('ok', t('Deleted.')); void load(); } catch (err: any) { flash('err', err.message); }
  };
  const delInvite = async (i: InviteRow) => {
    if (!confirm(t('Delete “{name}”? This cannot be undone.', { name: `${i.name} · ${i.topic}` }))) return;
    try { await adminApi('kn_invitation_delete', { id: i.id }); flash('ok', t('Deleted.')); void load(); } catch (err: any) { flash('err', err.message); }
  };
  const tz = data?.tz || 'Asia/Dhaka';
  if (edit) return <EventEditor initial={edit} tz={tz} flash={flash} onClose={() => setEdit(null)} onSaved={() => void load()} />;
  const eventRow = (e: KEventSummary) => (
    <li key={e.id} className="flex items-center gap-3 py-3">
      <span className="grid h-11 w-11 shrink-0 place-items-center rounded-lg bg-a-soft text-a-muted">{e.online && !e.venue.en && !e.venue.bn && !e.venue.ar ? <Video size={16} /> : <MapPin size={16} />}</span>
      <button className="min-w-0 flex-1 text-start" onClick={() => open(e.id)}>
        <span className="block truncate font-semibold text-a-ink">{tx(e.title)}</span>
        <span className="block truncate text-xs text-a-muted">{fmtWhen(e.start, tz)}{tx(e.venue) ? ` · ${tx(e.venue).split('\n')[0]}` : ''}</span>
      </button>
      {e.cancelled && <Pill tone="red">{t('Cancelled')}</Pill>}
      <Pill tone={e.visibility === 'public' ? 'green' : 'slate'}>{e.visibility === 'public' ? t('Public') : t('Private')}</Pill>
      <button className="grid h-9 w-9 place-items-center rounded-lg text-a-muted hover:bg-a-hover" aria-label={t('Edit')} onClick={() => open(e.id)}><Pencil size={15} /></button>
      <button className="grid h-9 w-9 place-items-center rounded-lg text-rose-500 hover:bg-rose-500/10" aria-label={t('Delete')} onClick={() => del(e)}><Trash2 size={15} /></button>
    </li>
  );
  const shownInv = invites.filter(i => (st === 'all' ? true : st === 'open' ? ['new', 'talking', 'accepted'].includes(i.status) : i.status === st));
  return (
    <>
      <PageHead title={t('Events & speaking')} sub={t('Your talks (public ones are on /events) and the invitations people send you.')} action={<>
        <a className={btnGhost} href="/events" target="_blank" rel="noreferrer"><Eye size={14} />{t('View page')}</a>
        <button className={btnPrimary} onClick={() => setEdit(blank())}><Plus size={14} />{t('New event')}</button>
      </>} />
      <div className="mb-5"><Segments label={t('Show')} value={tab} onChange={k => setTab(k as typeof tab)} items={[{ id: 'events', label: t('Events'), icon: <CalendarPlus size={15} /> }, { id: 'invitations', label: fresh ? `${t('Invitations')} (${fresh})` : t('Invitations'), icon: <Inbox size={15} /> }]} /></div>
      {!data ? <Card><Loader2 className="animate-spin text-fuchsia-500" /></Card> : tab === 'events' ? (
        <div className="space-y-6">
          <Card title={t('Upcoming')}>{split.upcoming.length ? <ul className="divide-y divide-a-line" data-testid="kn-events">{split.upcoming.map(eventRow)}</ul> : <Empty>{t('No upcoming events.')}</Empty>}</Card>
          <Card title={t('Past events')}>{split.past.length ? <ul className="divide-y divide-a-line">{split.past.slice(0, 100).map(eventRow)}</ul> : <p className="text-sm text-a-muted">{t('Nothing yet.')}</p>}</Card>
        </div>
      ) : (
        <Card>
          <div className="mb-4"><Chips value={st} onChange={k => setSt(k as typeof st)} items={[
            { id: 'open', label: t('Open'), n: invites.filter(i => ['new', 'talking', 'accepted'].includes(i.status)).length },
            ...INVITE_STATUSES.map(s => ({ id: s, label: statusLabel(t, s), n: invites.filter(i => i.status === s).length })),
            { id: 'all', label: t('All'), n: invites.length },
          ]} /></div>
          {!shownInv.length ? <Empty>{t('No invitations here. People invite you with the form on /events.')}</Empty> : (
            <ul className="divide-y divide-a-line" data-testid="kn-invitations">
              {shownInv.map(i => (
                <li key={i.id} className="flex items-center gap-3 py-3">
                  <button className="min-w-0 flex-1 text-start" onClick={() => setInv(i.id)}>
                    <span className="block truncate font-semibold text-a-ink">{i.name}{i.org ? <span className="font-normal text-a-muted"> · {i.org}</span> : null}</span>
                    <span className="block truncate text-xs text-a-muted">{i.topic}{i.preferredDate ? ` · ${fmtDate(i.preferredDate)}` : ''}{i.place ? ` · ${i.place}` : ''}</span>
                  </button>
                  <Pill tone={statusTone(i.status)}>{statusLabel(t, i.status)}</Pill>
                  {i.eventId && <span title={t('Has an event')} className="text-emerald-600"><Check size={15} /></span>}
                  <button className="grid h-9 w-9 place-items-center rounded-lg text-rose-500 hover:bg-rose-500/10" aria-label={t('Delete')} onClick={() => delInvite(i)}><Trash2 size={15} /></button>
                </li>
              ))}
            </ul>
          )}
        </Card>
      )}
      {inv && <InvitationView id={inv} flash={flash} onClose={() => setInv(null)} onChanged={() => void load()} onEvent={e => { setInv(null); setEdit(e); }} />}
    </>
  );
};
