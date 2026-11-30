import React, { useEffect, useState } from 'react';
import { Loader2, Save } from 'lucide-react';
import { adminApi } from '../api';
import { BiField, Card, Field, Toggle, btnPrimary, input } from '../ui';
import { useT } from '../i18n';
import { featureOn } from '../../../shared/features';
import { PORTAL_SHOW_KEYS, type PortalConfig, type PortalShow } from '../../../shared/portal';
import type { SectionProps } from '../settings/registry';

/** portal/settings.json: each section edits its own half and saves it with its own button. */
const useConfig = (flash: SectionProps['flash']) => {
  const [c, setC] = useState<PortalConfig | null>(null);
  const [mail, setMail] = useState(false);
  const [busy, setBusy] = useState(false);
  const [dirty, setDirty] = useState(false);
  useEffect(() => { adminApi<{ config: PortalConfig; mail: boolean }>('portal_settings').then(r => { setC(r.config); setMail(r.mail); }).catch(e => flash('err', e.message)); }, [flash]);
  const set = (fn: (x: PortalConfig) => PortalConfig) => { setC(x => (x ? fn(x) : x)); setDirty(true); };
  const save = async (part: 'portal' | 'courses', ok: string) => {
    if (!c) return;
    setBusy(true);
    try { const r = await adminApi<{ config: PortalConfig }>('portal_settings_save', { part, settings: c[part] }); setC(r.config); setDirty(false); flash('ok', ok); } catch (e: any) { flash('err', e.message); } finally { setBusy(false); }
  };
  return { c, set, save, busy, dirty, mail };
};
const Loading = () => <div className="flex justify-center py-6"><Loader2 className="animate-spin text-fuchsia-500" /></div>;

/** Settings → Tutoring → Student portal. */
export const PortalSettingsSection = ({ doc, flash }: SectionProps) => {
  const t = useT();
  const x = useConfig(flash);
  const labels: Record<keyof PortalShow, string> = {
    classes: t('Upcoming classes'), attendance: t('Attendance'), fees: t('Fees and receipts'), certificates: t('Certificates'), programs: t('Programs & seminars'), courses: t('Online courses'),
  };
  const coursesOff = !featureOn(doc.settings, 'store.courses');
  if (!x.c) return <Card title={t('Student portal')}><Loading /></Card>;
  const p = x.c.portal;
  const setP = (patch: Partial<PortalConfig['portal']>) => x.set(c => ({ ...c, portal: { ...c.portal, ...patch } }));
  return (
    <Card title={t('Student portal')} hint={t('Each student opens their own page at /portal with a private link (made on the Students page). It is never shown to search engines.')}>
      <div className="space-y-5">
        <div>
          <div className="mb-2 text-sm font-semibold text-a-ink-2">{t('What the portal shows')}</div>
          <div className="grid gap-3 sm:grid-cols-2">
            {PORTAL_SHOW_KEYS.map(k => (
              <Toggle key={k} checked={p.show[k]} onChange={v => setP({ show: { ...p.show, [k]: v } })}>{labels[k]}{k === 'courses' && coursesOff ? ` (${t('Online courses are off in Modules')})` : ''}</Toggle>
            ))}
          </div>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t('A portal link works for (days)')} hint={t('0 = until you revoke it.')}><input type="number" min={0} max={365} className={input} value={p.linkDays} onChange={e => setP({ linkDays: Number(e.target.value) })} /></Field>
          <Field label={t('Stay signed in on a device (days)')}><input type="number" min={1} max={180} className={input} value={p.sessionDays} onChange={e => setP({ sessionDays: Number(e.target.value) })} /></Field>
        </div>
        <Toggle checked={p.emailCodes} onChange={emailCodes => setP({ emailCodes })}>{t('Students can also sign in with a one-time code sent to their email')}</Toggle>
        {p.emailCodes && !x.mail && <p className="text-xs text-amber-600">{t('Email is not set up yet (Settings → Integrations): codes are offered once it is.')}</p>}
        <Toggle checked={p.payFees} onChange={payFees => setP({ payFees })}>{t('Students can pay fees from the portal (your payment details and “I have paid”; online too when a payment gateway is set up)')}</Toggle>
        <button className={btnPrimary} disabled={x.busy || !x.dirty} onClick={() => x.save('portal', t('Saved.'))}>{x.busy ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}{t('Save')}</button>
      </div>
    </Card>
  );
};

/** Settings → Store → Online courses. */
export const CourseSettingsSection = ({ doc, flash }: SectionProps) => {
  const t = useT();
  const x = useConfig(flash);
  if (!x.c) return <Card title={t('Online courses')}><Loading /></Card>;
  const c = x.c.courses;
  const setC = (patch: Partial<PortalConfig['courses']>) => x.set(v => ({ ...v, courses: { ...v.courses, ...patch } }));
  const certs = featureOn(doc.settings, 'tutoring.certificates');
  return (
    <Card title={t('Online courses')} hint={t('Learners study in their student portal. Paid courses use your payment methods and Bangla QR (Settings → Payments), and online payment when a gateway is set up.')}>
      <div className="space-y-5">
        <Toggle checked={c.autoCertificate} onChange={autoCertificate => setC({ autoCertificate })}>{t('Issue a certificate by itself when a learner completes every lesson')}</Toggle>
        {c.autoCertificate && !certs && <p className="text-xs text-amber-600">{t('Turn on Tutoring → Certificates in Modules for this to work.')}</p>}
        <Toggle checked={c.alertOwner} onChange={alertOwner => setC({ alertOwner })}>{t('Email me when someone enrols or sends a payment')}</Toggle>
        <BiField label={t('Note with the payment details (optional)')} rows={2} value={c.paymentNote} onChange={v => setC({ paymentNote: { en: v.en, bn: v.bn, ar: v.ar || '' } })} />
        <button className={btnPrimary} disabled={x.busy || !x.dirty} onClick={() => x.save('courses', t('Saved.'))}>{x.busy ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}{t('Save')}</button>
      </div>
    </Card>
  );
};
