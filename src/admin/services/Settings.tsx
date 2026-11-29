import React, { useState } from 'react';
import { ArrowDown, ArrowUp, Plus, RotateCcw, Trash2 } from 'lucide-react';
import { AvailabilityPage, type SiteDocT } from '../pages';
import { BiField, Card, Field, ListEditor, Toggle, btnGhost, input } from '../ui';
import { useT } from '../i18n';
import { useBillingConfig } from '../money/shared';
import { itemTitle } from '../money/Catalog';
import { MoneyInput, curOf } from '../billing/shared';
import { typeCategory, type AppointmentType, type BookingCategory, type Provider } from '../../../shared/appointments';
import { DEFAULT_JOB_STAGES, amcDefaults, jobStages, type AmcDefaults, type JobStage, type ServicesSettings } from '../../../shared/services';

/**
 * Settings → Services (tab id 'services'): service hours and session types, the stages of a job, and the defaults of
 * a new AMC plan. Each is a section component with the Settings props ({ doc, update, flash }); they save with the site.
 */
type P = { doc: SiteDocT; update: (patch: Partial<SiteDocT>) => void; flash: (k: 'ok' | 'err', t: string) => void };
type WithServices = SiteDocT['settings'] & { services?: ServicesSettings };

const servicesOf = (doc: SiteDocT): ServicesSettings => (doc.settings as WithServices).services || {};
const setServices = (doc: SiteDocT, update: P['update'], patch: Partial<ServicesSettings>) =>
  update({ settings: { ...doc.settings, services: { ...servicesOf(doc), ...patch } } as WithServices });

/* ------------------------------------------------------------------ service hours & session types */

const PROVIDERS: Provider[] = ['jitsi', 'google_meet', 'zoom', 'static'];

/** The service session types (consultations), with a selector to move a type to Tutoring or back. */
export const ServiceTypesCard = ({ doc, update, category = 'service' }: Pick<P, 'doc' | 'update'> & { category?: BookingCategory }) => {
  const t = useT();
  const a = doc.appointments;
  const mine = a.types.filter(x => typeCategory(x) === category);
  const others = a.types.filter(x => typeCategory(x) !== category);
  const save = (list: AppointmentType[]) => update({ appointments: { ...a, types: [...others, ...list] } });
  const providerName = (p: Provider) => (p === 'jitsi' ? t('Jitsi video call (works now)') : p === 'google_meet' ? 'Google Meet' : p === 'zoom' ? 'Zoom' : t('My own fixed link'));
  const blank = (): AppointmentType => ({ id: 'session-' + Date.now().toString(36), active: true, category, title: { en: 'New session', bn: 'নতুন সেশন' }, desc: { en: '', bn: '' }, duration: 30, price: 0, provider: 'jitsi', staticLink: '', color: '#d946ef' });
  return (
    <Card title={category === 'service' ? t('Service session types') : t('Class session types')} hint={t('What people can book. The category decides where a booking shows: Service bookings or Class bookings.')}>
      <ListEditor items={mine} onChange={save} blank={blank} addLabel={t('Add session type')}
        title={ty => `${ty.title.en || t('Untitled')} · ${t('{n} min', { n: ty.duration })} · ${ty.priceText?.en || (ty.price ? '৳' + ty.price : t('Free'))}${ty.active ? '' : ` (${t('hidden')})`}`}
        render={(ty, set) => (
          <>
            <BiField label={t('Title')} value={ty.title} onChange={title => set({ ...ty, title })} />
            <BiField label={t('Description')} rows={2} value={ty.desc} onChange={desc => set({ ...ty, desc })} />
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <Field label={t('Duration (minutes)')}><input type="number" min={5} className={input} value={ty.duration} onChange={e => set({ ...ty, duration: Number(e.target.value) })} /></Field>
              <Field label={t('Fee (৳ BDT)')} hint={t('0 = free')}><input type="number" min={0} className={input} value={ty.price ?? 0} onChange={e => set({ ...ty, price: Number(e.target.value) })} /></Field>
              <Field label={t('Meeting service')}><select className={input} value={ty.provider} onChange={e => set({ ...ty, provider: e.target.value as Provider })}>{PROVIDERS.map(p => <option key={p} value={p}>{providerName(p)}</option>)}</select></Field>
              <Field label={t('Category')}><select className={input} value={typeCategory(ty)} onChange={e => set({ ...ty, category: e.target.value as BookingCategory })}><option value="service">{t('Service')}</option><option value="tutoring">{t('Tutoring')}</option></select></Field>
            </div>
            {ty.provider === 'static' && <Field label={t('Fixed meeting link')}><input className={input} placeholder="https://…" value={ty.staticLink} onChange={e => set({ ...ty, staticLink: e.target.value })} /></Field>}
            <div className="flex flex-wrap items-center gap-4">
              <Toggle checked={ty.active} onChange={v => set({ ...ty, active: v })}>{t('Visible for booking')}</Toggle>
              <label className="inline-flex items-center gap-2 text-sm text-a-ink-2">{t('Colour')}<input type="color" className="h-8 w-12 rounded border border-a-input-line bg-transparent" value={ty.color} onChange={e => set({ ...ty, color: e.target.value })} /></label>
            </div>
          </>
        )} />
    </Card>
  );
};

/** Settings → Services → Service hours & session types. */
export const ServiceHoursSection = ({ doc, update, flash }: P) => (
  <div className="space-y-6">
    <AvailabilityPage doc={doc} update={update} flash={flash} />
    <ServiceTypesCard doc={doc} update={update} />
  </div>
);

/* ------------------------------------------------------------------ job stages */

/** Settings → Services → Jobs: the stages of a job, in order (the last one means done). */
export const JobStagesSection = ({ doc, update }: P) => {
  const t = useT();
  const stages = jobStages(servicesOf(doc));
  const save = (list: JobStage[]) => setServices(doc, update, { jobStages: list });
  const put = (i: number, p: Partial<JobStage>) => save(stages.map((s, k) => (k === i ? { ...s, ...p } : s)));
  const move = (i: number, by: number) => { const a = [...stages]; const [x] = a.splice(i, 1); a.splice(i + by, 0, x); save(a); };
  return (
    <Card title={t('Job stages')} hint={t('The columns of the Active jobs board. The last stage means done: "Make invoice" becomes available there. 2 to 10 stages.')}>
      <ul className="space-y-2">
        {stages.map((s, i) => (
          <li key={s.id} className="grid gap-2 rounded-xl border border-a-line p-2.5 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)_auto] md:items-center">
            <input className={input} aria-label={t('Name (English)')} value={s.name.en} placeholder="English" onChange={e => put(i, { name: { ...s.name, en: e.target.value } })} />
            <input className={input} aria-label={t('Name in Bangla')} lang="bn" value={s.name.bn || ''} placeholder="বাংলা" onChange={e => put(i, { name: { ...s.name, bn: e.target.value } })} />
            <input className={input} aria-label={t('Name in Arabic')} lang="ar" dir="rtl" value={s.name.ar || ''} placeholder="العربية" onChange={e => put(i, { name: { ...s.name, ar: e.target.value } })} />
            <div className="flex items-center gap-1">
              {i === stages.length - 1 && <span className="me-1 rounded-full bg-emerald-500/10 px-2 py-0.5 text-xs font-bold text-emerald-600">{t('Done')}</span>}
              <button type="button" className="rounded p-2 text-a-muted hover:bg-a-hover disabled:opacity-30" disabled={i === 0} onClick={() => move(i, -1)} aria-label={t('Move up')}><ArrowUp size={14} /></button>
              <button type="button" className="rounded p-2 text-a-muted hover:bg-a-hover disabled:opacity-30" disabled={i === stages.length - 1} onClick={() => move(i, 1)} aria-label={t('Move down')}><ArrowDown size={14} /></button>
              <button type="button" className="rounded p-2 text-a-muted hover:text-rose-600 disabled:opacity-30" disabled={stages.length <= 2} onClick={() => confirm(t('Remove this stage? Jobs in it move to the first stage.')) && save(stages.filter((_, k) => k !== i))} aria-label={t('Delete')}><Trash2 size={14} /></button>
            </div>
          </li>
        ))}
      </ul>
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" className={btnGhost} disabled={stages.length >= 10} onClick={() => { const a = [...stages]; a.splice(a.length - 1, 0, { id: `stage-${Date.now().toString(36)}`, name: { en: 'New stage' } }); save(a); }}><Plus size={14} />{t('Add stage')}</button>
        <button type="button" className={btnGhost} onClick={() => confirm(t('Use the four built-in stages again?')) && save(DEFAULT_JOB_STAGES)}><RotateCcw size={14} />{t('Built-in stages')}</button>
      </div>
    </Card>
  );
};

/* ------------------------------------------------------------------ AMC defaults */

/** Settings → Services → AMC plans: what a new contract starts with, and when renewal reminders go out. */
export const AmcDefaultsSection = ({ doc, update }: P) => {
  const t = useT();
  const [cfg] = useBillingConfig();
  const d = amcDefaults(servicesOf(doc));
  const [days, setDays] = useState(d.reminderDays.join(', '));
  const set = (p: Partial<AmcDefaults>) => setServices(doc, update, { amc: { ...d, ...p } });
  const cur = cfg ? curOf(d.currency, cfg) : null;
  return (
    <Card title={t('AMC plans')} hint={t('What a new maintenance contract starts with. You can change everything on each contract.')}>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Field label={t('Length (months)')}><input type="number" min={1} max={60} className={input} value={d.months} onChange={e => set({ months: Math.max(1, Math.min(60, Math.round(Number(e.target.value) || 12))) })} /></Field>
        <Field label={t('Billed')}><select className={input} value={d.cycle} onChange={e => set({ cycle: e.target.value === 'yearly' ? 'yearly' : 'monthly' })}><option value="monthly">{t('Every month')}</option><option value="yearly">{t('Every year')}</option></select></Field>
        {cfg && <Field label={t('Currency')}><select className={input} value={d.currency} onChange={e => set({ currency: e.target.value })}>{cfg.currencies.map(c => <option key={c.code} value={c.code}>{c.code}</option>)}</select></Field>}
        {cur && <Field label={d.cycle === 'monthly' ? t('Fee per month') : t('Fee per year')}><MoneyInput value={d.fee} currency={cur} onChange={v => set({ fee: v ?? 0 })} /></Field>}
        <Field label={t('Renewal reminders (days before the end)')} hint={t('e.g. 30, 7 — the client gets an email at each, and you see it in your daily summary.')} className="sm:col-span-2">
          <input className={input} value={days} onChange={e => setDays(e.target.value)} onBlur={() => { const list = [...new Set(days.split(/[,\s]+/).map(Number).filter(n => Number.isInteger(n) && n > 0 && n <= 180))].sort((a, b) => a - b).slice(0, 4); set({ reminderDays: list }); setDays(list.join(', ')); }} />
        </Field>
        <div className="flex items-end sm:col-span-2"><Toggle checked={d.autoInvoice} onChange={autoInvoice => set({ autoInvoice })}>{t('New monthly plans make a draft invoice every month')}</Toggle></div>
      </div>
      {cfg && (
        <div className="mt-5">
          <p className="mb-2 text-sm font-semibold text-a-ink-2">{t('Services included by default')}</p>
          <div className="flex flex-wrap gap-1.5">
            {cfg.catalog.filter(x => x.active).map(it => { const on = d.items.includes(it.id); return <button key={it.id} type="button" aria-pressed={on} onClick={() => set({ items: on ? d.items.filter(x => x !== it.id) : [...d.items, it.id] })} className={`rounded-full border px-3 py-1 text-xs font-semibold ${on ? 'border-fuchsia-500 bg-fuchsia-500/10 text-fuchsia-700 dark:text-fuchsia-200' : 'border-a-line text-a-muted hover:border-fuchsia-400'}`}>{on ? '✓ ' : ''}{itemTitle(it, t.lang)}</button>; })}
          </div>
        </div>
      )}
    </Card>
  );
};
