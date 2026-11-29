import React, { useEffect, useState } from 'react';
import { ImagePlus, Loader2, Save, X } from 'lucide-react';
import { adminApi } from '../api';
import { AvailabilityPage, TypesPage } from '../pages';
import { BiField, Card, Field, Toggle, btnGhost, btnPrimary, input } from '../ui';
import { useT } from '../i18n';
import { uploadPhoto } from '../mediaAdmin';
import { CERT_TEMPLATES, type TLang, type TutoringSettings } from '../../../shared/tutoring';
import { CURRENCIES, type PageProps } from './shared';
import { templateLabel } from './certificates';

/**
 * Settings → Tutoring sections. Each takes the usual { doc, update, flash }. Enrolment and Teacher profile edit the
 * site's teaching settings (saved with the site); the others edit tutoring/settings.json with their own Save button.
 */
type S = PageProps;

const useTutoringSettings = (flash: S['flash']) => {
  const [s, setS] = useState<TutoringSettings | null>(null);
  const [busy, setBusy] = useState(false);
  const [dirty, setDirty] = useState(false);
  useEffect(() => { adminApi<{ settings: TutoringSettings }>('tut_settings').then(r => setS(r.settings)).catch(e => flash('err', e.message)); }, [flash]);
  const set = (fn: (x: TutoringSettings) => TutoringSettings) => { setS(x => (x ? fn(x) : x)); setDirty(true); };
  const save = async (okText: string) => {
    if (!s) return;
    setBusy(true);
    try { const r = await adminApi<{ settings: TutoringSettings }>('tut_settings_save', { settings: s }); setS(r.settings); setDirty(false); flash('ok', okText); } catch (e: any) { flash('err', e.message); } finally { setBusy(false); }
  };
  return { s, set, save, busy, dirty };
};
const SaveBar = ({ busy, dirty, onSave }: { busy: boolean; dirty: boolean; onSave: () => void }) => {
  const t = useT();
  return <div className="mt-5"><button className={btnPrimary} disabled={busy || !dirty} onClick={onSave}>{busy ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}{t('Save')}</button></div>;
};
const num = (v: string) => Math.max(0, Number(v) || 0);

/** Enrolment: accepting new students or paused, and the lines shown with the courses and plans. */
export const EnrolmentSection = ({ doc, update }: S) => {
  const t = useT();
  const tc = doc.content.teaching;
  const st = tc.settings;
  const setSt = (patch: Partial<typeof st>) => update({ content: { ...doc.content, teaching: { ...tc, settings: { ...st, ...patch } } } });
  return (
    <Card title={t('Enrolment')} hint={t('Paused: the class page says enrolment is paused and its buttons become “Join the waitlist” on WhatsApp.')}>
      <div className="space-y-4">
        <Toggle checked={st.open} onChange={open => setSt({ open })}>{st.open ? t('Open — accepting new students') : t('Paused — not taking new students')}</Toggle>
        <BiField label={t('Note under the plans (e.g. discount)')} value={st.planNote} onChange={planNote => setSt({ planNote })} />
        <BiField label={t('Line under the courses heading')} value={st.courseNote} onChange={courseNote => setSt({ courseNote })} />
      </div>
    </Card>
  );
};

/** Teacher profile: the outside profile link, the plans' currency symbol and the currency fees are billed in. */
export const TeacherProfileSection = ({ doc, update, flash }: S) => {
  const t = useT();
  const tc = doc.content.teaching;
  const st = tc.settings;
  const setSt = (patch: Partial<typeof st>) => update({ content: { ...doc.content, teaching: { ...tc, settings: { ...st, ...patch } } } });
  const ts = useTutoringSettings(flash);
  return (
    <Card title={t('Teacher profile')}>
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label={t('TeacherOn (or booking) profile link')} className="sm:col-span-3"><input className={input} dir="ltr" value={st.profileUrl} onChange={e => setSt({ profileUrl: e.target.value })} placeholder="https://…" /></Field>
        <Field label={t('Currency symbol on the plans')}><input className={input} value={st.currency} onChange={e => setSt({ currency: e.target.value })} placeholder="$" /></Field>
        <Field label={t('Teaching currency (fees and receipts)')}>
          <select className={input} value={ts.s?.currency || 'BDT'} disabled={!ts.s} onChange={e => ts.set(x => ({ ...x, currency: e.target.value }))}>{CURRENCIES.map(c => <option key={c}>{c}</option>)}</select>
        </Field>
        <div className="flex items-end"><button className={btnGhost} disabled={ts.busy || !ts.dirty} onClick={() => ts.save(t('Saved.'))}>{ts.busy ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}{t('Save currency')}</button></div>
      </div>
    </Card>
  );
};

/** Class times & class types: the booking hours and the tutoring session types (with their category). */
export const ClassTimesSection = (p: S) => (
  <div className="space-y-6"><AvailabilityPage {...p} /><TypesPage {...p} category="tutoring" /></div>
);

/** Fee rules: default fee day, when a fee is overdue, the reminder schedule. */
export const FeeRulesSection = ({ flash }: S) => {
  const t = useT();
  const { s, set, save, busy, dirty } = useTutoringSettings(flash);
  if (!s) return <Card><Loader2 className="animate-spin text-fuchsia-500" /></Card>;
  const r = s.feeReminders;
  const setR = (patch: Partial<typeof r>) => set(x => ({ ...x, feeReminders: { ...x.feeReminders, ...patch } }));
  return (
    <Card title={t('Fee rules')} hint={t('Monthly dues come from each student’s fee and fee day. Reminders go by email and WhatsApp when those are set up.')}>
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label={t('Default fee day')} hint={t('Day of the month (1–28)')}><input type="number" min={1} max={28} className={input} value={s.feeDay} onChange={e => set(x => ({ ...x, feeDay: num(e.target.value) }))} /></Field>
        <Field label={t('Overdue after (days)')} hint={t('Days after the fee day')}><input type="number" min={0} max={60} className={input} value={s.overdueAfter} onChange={e => set(x => ({ ...x, overdueAfter: num(e.target.value) }))} /></Field>
        <Field label={t('Count fees from')} hint={t('Older months were settled before.')}><input type="month" className={input} value={s.trackFrom} onChange={e => set(x => ({ ...x, trackFrom: e.target.value }))} /></Field>
      </div>
      <div className="mt-5 space-y-4 border-t border-a-line pt-5">
        <Toggle checked={r.on} onChange={on => setR({ on })}>{t('Send fee reminders automatically')}</Toggle>
        {r.on && <>
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label={t('Days before the fee day')} hint={t('0 = none')}><input type="number" min={0} max={15} className={input} value={r.beforeDays} onChange={e => setR({ beforeDays: num(e.target.value) })} /></Field>
            <Field label={t('Repeat overdue every (days)')} hint={t('0 = never')}><input type="number" min={0} max={30} className={input} value={r.overdueEvery} onChange={e => setR({ overdueEvery: num(e.target.value) })} /></Field>
            <Field label={t('At most (overdue reminders)')}><input type="number" min={0} max={10} className={input} value={r.overdueMax} onChange={e => setR({ overdueMax: num(e.target.value) })} /></Field>
          </div>
          <div className="flex flex-wrap gap-6">
            <Toggle checked={r.onDue} onChange={onDue => setR({ onDue })}>{t('On the fee day')}</Toggle>
            <Toggle checked={r.email} onChange={email => setR({ email })}>{t('By email')}</Toggle>
            <Toggle checked={r.whatsapp} onChange={whatsapp => setR({ whatsapp })}>{t('By WhatsApp')}</Toggle>
          </div>
        </>}
      </div>
      <SaveBar busy={busy} dirty={dirty} onSave={() => save(t('Saved.'))} />
    </Card>
  );
};

/** Attendance: make-up classes and the monthly report to parents. */
export const AttendanceSection = ({ flash }: S) => {
  const t = useT();
  const { s, set, save, busy, dirty } = useTutoringSettings(flash);
  if (!s) return <Card><Loader2 className="animate-spin text-fuchsia-500" /></Card>;
  return (
    <Card title={t('Attendance')}>
      <div className="space-y-4">
        <Toggle checked={s.attendance.makeup} onChange={makeup => set(x => ({ ...x, attendance: { ...x.attendance, makeup } }))}>{t('Make-up classes allowed (mark a class on another day)')}</Toggle>
        <Toggle checked={s.attendance.parentReport} onChange={parentReport => set(x => ({ ...x, attendance: { ...x.attendance, parentReport } }))}>{t('Monthly report to parents (WhatsApp / email buttons)')}</Toggle>
      </div>
      <SaveBar busy={busy} dirty={dirty} onSave={() => save(t('Saved.'))} />
    </Card>
  );
};

/** Program defaults: seats, waitlist, payment hold and reminder timings. */
export const ProgramDefaultsSection = ({ flash }: S) => {
  const t = useT();
  const { s, set, save, busy, dirty } = useTutoringSettings(flash);
  if (!s) return <Card><Loader2 className="animate-spin text-fuchsia-500" /></Card>;
  const p = s.programs;
  const setP = (patch: Partial<typeof p>) => set(x => ({ ...x, programs: { ...x.programs, ...patch } }));
  return (
    <Card title={t('Programs')} hint={t('Defaults for new programs, and when registrants are reminded.')}>
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label={t('Default seats')} hint={t('0 = no limit')}><input type="number" min={0} className={input} value={p.seats} onChange={e => setP({ seats: num(e.target.value) })} /></Field>
        <Field label={t('Seat held for unpaid registrations (hours)')}><input type="number" min={1} max={336} className={input} value={p.holdHours} onChange={e => setP({ holdHours: num(e.target.value) })} /></Field>
        <Field label={t('Reminder before each session (minutes)')}><input type="number" min={10} max={1440} className={input} value={p.beforeMinutes} onChange={e => setP({ beforeMinutes: num(e.target.value) })} /></Field>
      </div>
      <div className="mt-4 flex flex-wrap gap-6">
        <Toggle checked={p.waitlist} onChange={waitlist => setP({ waitlist })}>{t('Waitlist when full')}</Toggle>
        <Toggle checked={p.dayBefore} onChange={dayBefore => setP({ dayBefore })}>{t('Reminder the day before the start')}</Toggle>
        <Toggle checked={p.beforeSession} onChange={beforeSession => setP({ beforeSession })}>{t('Reminder before each session')}</Toggle>
      </div>
      <SaveBar busy={busy} dirty={dirty} onSave={() => save(t('Saved.'))} />
    </Card>
  );
};

/** Certificates: the default design and language, who signs, and the attendance needed. */
export const CertificatesSection = ({ flash }: S) => {
  const t = useT();
  const { s, set, save, busy, dirty } = useTutoringSettings(flash);
  const [up, setUp] = useState(false);
  if (!s) return <Card><Loader2 className="animate-spin text-fuchsia-500" /></Card>;
  const c = s.certificates;
  const setC = (patch: Partial<typeof c>) => set(x => ({ ...x, certificates: { ...x.certificates, ...patch } }));
  const sign = async (f?: File) => { if (!f) return; setUp(true); try { setC({ signature: await uploadPhoto(f) }); } catch (e: any) { flash('err', e.message); } finally { setUp(false); } };
  return (
    <Card title={t('Certificates')} hint={t('A4 certificates with a number and a QR code that opens the public check page.')}>
      <div className="mb-4 grid gap-3 sm:grid-cols-3">
        {CERT_TEMPLATES.map(x => (
          <button key={x} type="button" onClick={() => setC({ template: x })} aria-pressed={c.template === x}
            className={`rounded-xl border p-3 text-start transition ${c.template === x ? 'border-fuchsia-500 ring-2 ring-fuchsia-500/20' : 'border-a-line hover:border-fuchsia-300'}`}>
            <span className={`mb-2 block aspect-[297/210] rounded-md ${x === 'classic' ? 'border-4 border-double border-amber-600 bg-amber-50' : x === 'modern' ? 'border-s-8 border-purple-600 bg-gradient-to-br from-purple-50 to-fuchsia-50' : 'border border-stone-300 bg-white'}`} />
            <span className="text-sm font-semibold text-a-ink">{templateLabel(t, x)}</span>
          </button>
        ))}
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t('Name at the top (organisation or your name)')}><input className={input} value={c.org} onChange={e => setC({ org: e.target.value })} /></Field>
        <Field label={t('Default language')}><select className={input} value={c.lang} onChange={e => setC({ lang: e.target.value as TLang })}><option value="en">English</option><option value="bn">বাংলা</option><option value="ar">العربية</option></select></Field>
        <Field label={t('Signed by')}><input className={input} value={c.signerName} onChange={e => setC({ signerName: e.target.value })} /></Field>
        <Field label={t('Title under the signature')}><input className={input} value={c.signerTitle} onChange={e => setC({ signerTitle: e.target.value })} /></Field>
        <Field label={t('Signature image')} hint={t('A PNG with a transparent background looks best.')}>
          <div className="flex items-center gap-2">
            {c.signature && <img src={c.signature} alt="" className="h-11 max-w-32 rounded bg-white object-contain p-1" />}
            <label className={`${btnGhost} cursor-pointer`}>{up ? <Loader2 size={14} className="animate-spin" /> : <ImagePlus size={14} />}{t('Upload')}<input type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={e => sign(e.target.files?.[0])} /></label>
            {c.signature && <button type="button" className="grid h-9 w-9 place-items-center rounded-lg text-rose-500 hover:bg-a-hover" aria-label={t('Remove')} onClick={() => setC({ signature: '' })}><X size={14} /></button>}
          </div>
        </Field>
        <Field label={t('Attendance needed (%)')} hint={t('For automatic certificates at the end of a program')}><input type="number" min={0} max={100} className={input} value={c.threshold} onChange={e => setC({ threshold: num(e.target.value) })} /></Field>
      </div>
      <SaveBar busy={busy} dirty={dirty} onSave={() => save(t('Saved.'))} />
    </Card>
  );
};
