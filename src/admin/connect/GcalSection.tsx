import React, { useEffect, useState } from 'react';
import { CalendarCheck, Loader2, PlugZap, RefreshCw, Save, Trash2 } from 'lucide-react';
import { adminApi } from '../api';
import { useT } from '../i18n';
import { Card, Field, Pill, Toggle, btnGhost, btnPrimary, input } from '../ui';
import { goSettings } from '../settingsNav';
import type { SectionProps } from '../settings/registry';
import { fmtDateTime } from '../money/shared';
import { cleanGcal, type GcalSettings, type GcalStatus } from '../../../shared/connect';

/**
 * Settings → Integrations → Google Calendar: one-way push of confirmed bookings, program sessions and accepted events
 * into the owner's Google Calendar (updated when they move, removed when cancelled), and optionally busy times there
 * hide booking slots. Uses the Google login of "Google Meet & Zoom"; saved in its own document (connect/gcal.json).
 */
const SOURCE_LABEL: Record<string, string> = {
  bookings: 'Confirmed bookings', programs: 'Program sessions', events: 'Accepted events', renewals: 'Renewal dates', invoices: 'Invoice due dates',
  fees: 'Fee days', amc: 'AMC plan end dates', assignments: 'Team task due dates',
};

export const GcalSection = ({ flash }: SectionProps) => {
  const t = useT();
  const [st, setSt] = useState<GcalStatus | null>(null);
  const [s, setS] = useState<GcalSettings | null>(null);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState('');
  const [test, setTest] = useState('');
  useEffect(() => { adminApi<{ status: GcalStatus }>('gcal_status').then(r => { setSt(r.status); setS(r.status.settings); }).catch(e => flash('err', e.message)); }, [flash]);
  const set = (patch: Partial<GcalSettings>) => { setS(x => (x ? cleanGcal({ ...x, ...patch }) : x)); setDirty(true); };
  const run = async (action: string, body: unknown, ok: string) => {
    setBusy(action);
    try {
      const r = await adminApi<{ status: GcalStatus; result?: { ok: boolean; error?: string; created: number; updated: number; deleted: number } }>(action, body);
      setSt(r.status); setS(r.status.settings); setDirty(false);
      if (r.result && !r.result.ok) flash('err', r.result.error || t('The sync did not finish.'));
      else flash('ok', r.result ? t('Synced: {c} new, {u} updated, {d} removed.', { c: r.result.created, u: r.result.updated, d: r.result.deleted }) : ok);
    } catch (e: any) { flash('err', e.message); } finally { setBusy(''); }
  };
  const testIt = async () => {
    setBusy('test'); setTest('');
    try { const r = await adminApi<{ calendar: string }>('gcal_test', { calendarId: s?.calendarId }); setTest(t('Connected: {name}', { name: r.calendar })); }
    catch (e: any) { setTest(e.message); } finally { setBusy(''); }
  };
  if (!st || !s) return <Card title={t('Google Calendar')}><Loader2 className="animate-spin text-fuchsia-600" size={18} /></Card>;
  const sources = [...new Set([...st.sources, ...s.sources])];
  return (
    <Card title={t('Google Calendar')} hint={t('Puts your confirmed bookings, program sessions and accepted events into your Google Calendar, and moves or removes them when they change. One way: changes made in Google do not come back here.')}
      action={st.google ? <Pill tone="green">{t('Google connected')}</Pill> : <Pill>{t('Google not connected')}</Pill>}>
      <div className="space-y-5">
        {!st.google && (
          <div className="rounded-xl border border-a-line p-3 text-sm text-a-muted">
            {t('It uses the same Google login as Google Meet. Connect Google first, then come back here.')}{' '}
            <button type="button" className="font-semibold text-fuchsia-600 hover:underline" onClick={() => goSettings('integrations', 'meet')}>{t('Open Google Meet & Zoom')}</button>
          </div>
        )}
        <Toggle checked={s.on} onChange={on => set({ on })}>{s.on ? t('On — keep my Google Calendar up to date') : t('Off')}</Toggle>
        <div className="grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
          <Field label={t('Calendar ID')} hint={t('“primary” is your main calendar. For another one: Google Calendar → the calendar’s settings → Integrate calendar → Calendar ID.')}>
            <input className={input} dir="ltr" value={s.calendarId} onChange={e => { setS({ ...s, calendarId: e.target.value }); setDirty(true); }} onBlur={() => set({ calendarId: s.calendarId })} placeholder="primary" maxLength={200} />
          </Field>
          <button type="button" className={btnGhost} disabled={!st.google || !!busy} onClick={testIt}>{busy === 'test' ? <Loader2 size={14} className="animate-spin" /> : <PlugZap size={14} />}{t('Test connection')}</button>
        </div>
        {test && <p className="text-sm text-a-muted" role="status">{test}</p>}
        <Field label={t('What goes into the calendar')}>
          <div className="grid gap-2 sm:grid-cols-2">
            {sources.map(id => (
              <label key={id} className="flex items-center gap-2 text-sm text-a-ink">
                <input type="checkbox" checked={s.sources.includes(id)} onChange={e => set({ sources: e.target.checked ? [...s.sources, id] : s.sources.filter(x => x !== id) })} />
                {SOURCE_LABEL[id] ? t(SOURCE_LABEL[id]) : id}
              </label>
            ))}
          </div>
        </Field>
        <Toggle checked={s.blockBusy} onChange={blockBusy => set({ blockBusy })}>{t('Hide booking times that clash with busy times in this Google Calendar')}</Toggle>
        <div className="flex flex-wrap gap-2">
          <button type="button" className={btnPrimary} disabled={!dirty || !!busy} onClick={() => run('gcal_settings_save', { settings: s }, t('Saved.'))}>{busy === 'gcal_settings_save' ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}{t('Save')}</button>
          <button type="button" className={btnGhost} disabled={dirty || !s.on || !st.google || !!busy} onClick={() => run('gcal_sync', {}, t('Synced.'))}>{busy === 'gcal_sync' ? <Loader2 size={14} className="animate-spin" /> : <RefreshCw size={14} />}{t('Sync now')}</button>
          {st.synced > 0 && <button type="button" className={btnGhost} disabled={!!busy} onClick={() => { if (window.confirm(t('Remove every event this site added to your Google Calendar?'))) run('gcal_remove', {}, t('Removed.')); }}>{busy === 'gcal_remove' ? <Loader2 size={14} className="animate-spin" /> : <Trash2 size={14} />}{t('Remove synced events')}</button>}
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs text-a-muted">
          <CalendarCheck size={14} />
          {t('{n} items in your calendar from this site.', { n: st.synced })}
          {st.last && <span>{t('Last sync')}: {fmtDateTime(st.last.at)} · {st.last.ok ? t('OK') : <span className="text-rose-600">{st.last.error || t('failed')}</span>}</span>}
        </div>
        <p className="text-xs text-a-faint">{t('It syncs by itself every few minutes while the site or the dashboard is in use, and with the daily reminder job.')}</p>
      </div>
    </Card>
  );
};
