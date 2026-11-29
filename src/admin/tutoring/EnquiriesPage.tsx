import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { GraduationCap, Inbox, Loader2, Pencil, Plus, Search, Trash2, UserCheck, UserPlus, Users } from 'lucide-react';
import { adminApi } from '../api';
import { Card, Empty, Field, PageHead, Pill, Stat, btnGhost, btnPrimary, input } from '../ui';
import { useT } from '../i18n';
import { takeIntent } from '../leaveGuard';
import { MoneyInput } from '../billing/shared';
import { currencyOf } from '../../../shared/billing';
import { ENQUIRY_STATUSES, type Enquiry, type EnquiryStatus, type TutoringSettings } from '../../../shared/tutoring';
import { CURRENCIES, Chips, ContactButtons, Modal, enquiryStatusLabel, enquiryTone, fmtDay, fmtWhen, plansOf, sourceLabel, type PageProps } from './shared';
import { ScheduleEditor } from './StudentsPage';

type Filter = 'open' | EnquiryStatus | 'all';

/** Add or edit an enquiry by hand (someone called, messaged or walked in). */
const EnquiryForm = ({ initial, plans, onClose, onSaved, flash }: { initial: Partial<Enquiry>; plans: string[]; onClose: () => void; onSaved: () => void; flash: PageProps['flash'] }) => {
  const t = useT();
  const [e, setE] = useState(initial);
  const [busy, setBusy] = useState(false);
  const set = (p: Partial<Enquiry>) => setE(x => ({ ...x, ...p }));
  const save = async () => {
    setBusy(true);
    try { await adminApi('tut_enquiry_save', { enquiry: e }); flash('ok', t('Saved.')); onSaved(); } catch (x: any) { flash('err', x.message); } finally { setBusy(false); }
  };
  return (
    <Modal title={e.id ? t('Edit enquiry') : t('Add enquiry')} onClose={onClose}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t('Name')}><input className={input} value={e.name || ''} onChange={x => set({ name: x.target.value })} /></Field>
        <Field label={t('Parent / guardian')}><input className={input} value={e.guardian || ''} onChange={x => set({ guardian: x.target.value })} /></Field>
        <Field label={t('Phone / WhatsApp')}><input className={input} inputMode="tel" value={e.phone || ''} onChange={x => set({ phone: x.target.value })} /></Field>
        <Field label={t('Email')}><input className={input} type="email" value={e.email || ''} onChange={x => set({ email: x.target.value })} /></Field>
        <Field label={t('Plan / course')}>
          <input className={input} list="enq-plans" value={e.plan || ''} onChange={x => set({ plan: x.target.value })} />
          <datalist id="enq-plans">{plans.map(p => <option key={p} value={p} />)}</datalist>
        </Field>
        {e.id && <Field label={t('Status')}>
          <select className={input} value={e.status} onChange={x => set({ status: x.target.value as EnquiryStatus })}>
            {ENQUIRY_STATUSES.filter(s => s !== 'enrolled' || e.status === 'enrolled').map(s => <option key={s} value={s}>{enquiryStatusLabel(t, s)}</option>)}
          </select>
        </Field>}
        <Field label={t('Notes')} className="sm:col-span-2"><textarea rows={3} className={input} value={e.notes || ''} onChange={x => set({ notes: x.target.value })} /></Field>
      </div>
      <div className="mt-5 flex flex-wrap gap-2">
        <button className={btnPrimary} disabled={busy} onClick={save}>{busy && <Loader2 size={14} className="animate-spin" />}{t('Save')}</button>
        <button className={btnGhost} onClick={onClose}>{t('Cancel')}</button>
      </div>
    </Modal>
  );
};

/** "Enroll student": plan, fee, start date and fee day; the student keeps everything known about the enquiry. */
export const EnrollForm = ({ enquiry, doc, settings, onClose, onDone, flash }: { enquiry: Enquiry; doc: PageProps['doc']; settings: TutoringSettings | null; onClose: () => void; onDone: () => void; flash: PageProps['flash'] }) => {
  const t = useT();
  const plans = plansOf(doc);
  const today = new Date().toISOString().slice(0, 10);
  const [currency, setCurrency] = useState(settings?.currency || 'BDT');
  const firstPlan = plans.find(p => p.name === enquiry.plan);
  const [f, setF] = useState({ plan: enquiry.plan || '', fee: firstPlan?.price ? firstPlan.price * 100 : undefined as number | undefined, startDate: today, feeDay: settings?.feeDay || 5, schedule: undefined as any });
  const [busy, setBusy] = useState(false);
  const pick = (name: string) => { const p = plans.find(x => x.name === name); setF(x => ({ ...x, plan: name, fee: p?.price ? p.price * 100 : x.fee })); };
  const go = async () => {
    setBusy(true);
    try { await adminApi('tut_enroll', { id: enquiry.id, ...f, fee: f.fee || 0, currency }); flash('ok', t('{name} is now a student.', { name: enquiry.name })); onDone(); }
    catch (x: any) { flash('err', x.message); } finally { setBusy(false); }
  };
  return (
    <Modal title={t('Enroll {name}', { name: enquiry.name })} onClose={onClose} wide>
      <p className="mb-4 text-sm text-a-muted">{t('The student keeps the contact details, guardian, trial and notes from this enquiry.')}</p>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t('Plan / course')}>
          <select className={input} value={plans.some(p => p.name === f.plan) ? f.plan : ''} onChange={e => pick(e.target.value)}>
            <option value="">{f.plan || t('Choose…')}</option>
            {plans.map(p => <option key={p.name} value={p.name}>{p.name}{p.kind === 'course' ? ` · ${t('Course')}` : ''}</option>)}
          </select>
        </Field>
        <div className="grid grid-cols-[1fr_7rem] gap-2">
          <Field label={t('Monthly fee')}><MoneyInput value={f.fee} currency={currencyOf(currency)} onChange={fee => setF(x => ({ ...x, fee }))} /></Field>
          <Field label={t('Currency')}><select className={input} value={currency} onChange={e => setCurrency(e.target.value)}>{CURRENCIES.map(c => <option key={c}>{c}</option>)}</select></Field>
        </div>
        <Field label={t('Start date')}><input type="date" className={input} value={f.startDate} onChange={e => setF(x => ({ ...x, startDate: e.target.value }))} /></Field>
        <Field label={t('Fee day (day of the month)')} hint={t('The monthly fee is due on this day.')}><input type="number" min={1} max={28} className={input} value={f.feeDay} onChange={e => setF(x => ({ ...x, feeDay: Number(e.target.value) }))} /></Field>
        <div className="sm:col-span-2"><ScheduleEditor value={f.schedule} onChange={schedule => setF(x => ({ ...x, schedule }))} /></div>
      </div>
      <div className="mt-5 flex flex-wrap gap-2">
        <button className={btnPrimary} disabled={busy} onClick={go}>{busy ? <Loader2 size={14} className="animate-spin" /> : <GraduationCap size={14} />}{t('Enroll student')}</button>
        <button className={btnGhost} onClick={onClose}>{t('Cancel')}</button>
      </div>
    </Modal>
  );
};

/** Tutoring → Enquiries (PageId 'enquiries'): trial bookings, program registrations and contacts, until they enrol. */
export const EnquiriesPage = ({ doc, flash, go }: PageProps) => {
  const t = useT();
  const [list, setList] = useState<Enquiry[] | null>(null);
  const [settings, setSettings] = useState<TutoringSettings | null>(null);
  const [filter, setFilter] = useState<Filter>('open');
  const [q, setQ] = useState('');
  const [editing, setEditing] = useState<Partial<Enquiry> | null>(() => (takeIntent('new-enquiry') ? { name: '', status: 'new' } : null));
  const [enrolling, setEnrolling] = useState<Enquiry | null>(null);
  const load = useCallback(() => adminApi<{ enquiries: Enquiry[]; settings: TutoringSettings }>('tut_enquiries').then(r => { setList(r.enquiries); setSettings(r.settings); }).catch(e => flash('err', e.message)), [flash]);
  useEffect(() => { load(); }, [load]);
  const plans = plansOf(doc).map(p => p.name);
  const open = (e: Enquiry) => e.status !== 'enrolled' && e.status !== 'not_interested';
  const count = (f: Filter) => (list || []).filter(e => (f === 'all' ? true : f === 'open' ? open(e) : e.status === f)).length;
  const rows = useMemo(() => (list || []).filter(e => (filter === 'all' ? true : filter === 'open' ? open(e) : e.status === filter))
    .filter(e => !q || `${e.name} ${e.email} ${e.phone} ${e.guardian} ${e.plan} ${e.sourceTitle}`.toLowerCase().includes(q.toLowerCase())), [list, filter, q]);
  const month = new Date().toISOString().slice(0, 7);
  const thisMonth = (list || []).filter(e => e.createdAt.startsWith(month));
  const enrolledThisMonth = (list || []).filter(e => e.status === 'enrolled' && e.updatedAt.startsWith(month)).length;
  const conversion = (list || []).length ? Math.round(((list || []).filter(e => e.status === 'enrolled').length / (list || []).length) * 100) : 0;

  const setStatus = async (e: Enquiry, status: EnquiryStatus) => {
    setList(l => (l || []).map(x => (x.id === e.id ? { ...x, status } : x)));
    try { await adminApi('tut_enquiry_status', { id: e.id, status }); } catch (x: any) { flash('err', x.message); load(); }
  };
  const del = async (e: Enquiry) => {
    if (!confirm(t('Remove {name} from the list?', { name: e.name }))) return;
    try { await adminApi('tut_enquiry_delete', { id: e.id }); flash('ok', t('Removed.')); load(); } catch (x: any) { flash('err', x.message); }
  };
  const hello = (e: Enquiry) => t('Assalamu alaikum {name}. Thank you for your interest in the classes.', { name: e.guardian || e.name });

  return (
    <>
      <PageHead title={t('Enquiries')} sub={t('People who booked a trial class, registered for a program or asked about classes, and are not enrolled yet. Enroll them when the plan is agreed.')}
        action={<button className={btnPrimary} onClick={() => setEditing({ name: '', status: 'new' })}><Plus size={14} />{t('Add enquiry')}</button>} />
      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat icon={<Inbox size={17} />} label={t('Open')} value={count('open')} sub={t('{n} new', { n: count('new') })} accent="amber" onClick={() => setFilter('open')} />
        <Stat icon={<UserPlus size={17} />} label={t('This month')} value={thisMonth.length} sub={t('new enquiries')} accent="sky" />
        <Stat icon={<UserCheck size={17} />} label={t('Enrolled this month')} value={enrolledThisMonth} accent="green" onClick={() => setFilter('enrolled')} />
        <Stat icon={<Users size={17} />} label={t('Conversion')} value={`${conversion}%`} sub={t('of all enquiries enrolled')} accent="fuchsia" />
      </div>
      <Card>
        <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-center">
          <Chips<Filter> value={filter} onChange={setFilter} items={[
            { id: 'open', label: t('Open'), n: count('open') }, ...ENQUIRY_STATUSES.map(s => ({ id: s as Filter, label: enquiryStatusLabel(t, s), n: count(s) })), { id: 'all', label: t('All'), n: count('all') },
          ]} />
          <label className="relative lg:ms-auto lg:w-64"><Search size={14} className="absolute start-3 top-1/2 -translate-y-1/2 text-a-faint" /><input className={`${input} !ps-9`} placeholder={t('Search enquiries')} value={q} onChange={e => setQ(e.target.value)} /></label>
        </div>
        {!list ? <div className="flex justify-center py-10"><Loader2 className="animate-spin text-fuchsia-500" /></div>
          : !rows.length ? <Empty>{list.length ? t('Nobody here.') : t('No enquiries yet — trial bookings and program registrations will appear here automatically.')}</Empty> : (
            <ul className="divide-y divide-a-line">
              {rows.map(e => (
                <li key={e.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 py-3.5">
                  <button className="min-w-0 flex-1 text-start" onClick={() => setEditing(e)}>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="truncate text-sm font-semibold text-a-ink">{e.name}</span>
                      {e.guardian && <span className="text-xs text-a-faint">({t('guardian')}: {e.guardian})</span>}
                      <Pill tone="slate">{sourceLabel(t, e.source)}</Pill>
                      {e.plan && <span className="text-xs font-semibold text-fuchsia-600">{e.plan}</span>}
                    </div>
                    <div className="mt-0.5 text-xs text-a-faint">
                      {[e.phone || e.email, e.sourceTitle, e.trialAt ? t('trial {date}', { date: fmtWhen(e.trialAt) }) : '', fmtDay(e.createdAt)].filter(Boolean).join(' · ')}
                    </div>
                    {e.notes && <div className="mt-1 line-clamp-1 text-xs text-a-muted">{e.notes}</div>}
                  </button>
                  <ContactButtons phone={e.phone} email={e.email} text={hello(e)} />
                  {e.status === 'enrolled'
                    ? <><Pill tone="green">{t('Enrolled')}</Pill>{go && <button className={btnGhost} onClick={() => go('students')}>{t('Open student')}</button>}</>
                    : <>
                      <select aria-label={t('Status')} className={`${input} !h-9 !min-h-9 !w-auto !py-0 text-xs`} value={e.status} onChange={x => setStatus(e, x.target.value as EnquiryStatus)}>
                        {ENQUIRY_STATUSES.filter(s => s !== 'enrolled').map(s => <option key={s} value={s}>{enquiryStatusLabel(t, s)}</option>)}
                      </select>
                      <button className={btnPrimary} onClick={() => setEnrolling(e)}><GraduationCap size={14} />{t('Enroll student')}</button>
                    </>}
                  <button className="grid h-9 w-9 place-items-center rounded-lg text-a-muted hover:bg-a-hover" aria-label={t('Edit')} onClick={() => setEditing(e)}><Pencil size={14} /></button>
                  <button className="grid h-9 w-9 place-items-center rounded-lg text-rose-500 hover:bg-rose-500/10" aria-label={t('Remove')} onClick={() => del(e)}><Trash2 size={14} /></button>
                </li>
              ))}
            </ul>
          )}
      </Card>
      {editing && <EnquiryForm initial={editing} plans={plans} flash={flash} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); load(); }} />}
      {enrolling && <EnrollForm enquiry={enrolling} doc={doc} settings={settings} flash={flash} onClose={() => setEnrolling(null)} onDone={() => { setEnrolling(null); load(); }} />}
    </>
  );
};
