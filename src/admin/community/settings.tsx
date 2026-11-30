import React, { useEffect, useState } from 'react';
import { Loader2, Save } from 'lucide-react';
import { BiField, Card, Field, Toggle, btnPrimary, input } from '../ui';
import { useT } from '../i18n';
import { DEFAULT_CURRENCIES } from '../../../shared/billing';
import { FUNDS, FUND_NAME, FUND_NOTE, emptyTri, type CommunitySettings, type Tri } from '../../../shared/community';
import type { SectionProps } from '../settings/registry';
import { fundLabel, useCommunitySettings } from './shared';

/**
 * Settings → Community: default currency and suggested amounts, whether the donor list shows amounts, the funds'
 * wording, the organisation details and footer on receipts, and the intro texts of the public pages.
 * Stored in community/settings.json; each card saves on its own.
 */
const CURRENCIES = DEFAULT_CURRENCIES.map(c => c.code);
const tri = (v: { en: string; bn: string; ar?: string }): Tri => ({ ...emptyTri(), ...v, ar: v.ar || '' });

const useCard = (flash: SectionProps['flash']) => {
  const h = useCommunitySettings(flash);
  const t = useT();
  const bar = <div className="mt-5"><button className={btnPrimary} disabled={h.busy || !h.dirty} onClick={() => h.save(t('Saved.'))}>{h.busy ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}{t('Save')}</button></div>;
  return { ...h, bar };
};
const Wait = () => <Card><Loader2 className="animate-spin text-fuchsia-500" /></Card>;

export const CommunityGivingSection = ({ flash }: SectionProps) => {
  const t = useT();
  const { s, set, bar } = useCard(flash);
  const [quick, setQuick] = useState('');
  useEffect(() => { if (s) setQuick(s.quickAmounts.join(', ')); }, [s?.quickAmounts.join(',')]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!s) return <Wait />;
  return (
    <Card title={t('Giving')} hint={t('Donations not tied to a campaign use this currency; each campaign has its own.')}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t('Default currency')}><select className={input} value={s.currency} onChange={e => set(x => ({ ...x, currency: e.target.value }))}>{[...new Set([...CURRENCIES, s.currency])].map(c => <option key={c}>{c}</option>)}</select></Field>
        <Field label={t('Suggested amounts')} hint={t('Whole amounts, separated by commas (up to 6).')}>
          <input className={input} dir="ltr" value={quick} onChange={e => { setQuick(e.target.value); set(x => ({ ...x, quickAmounts: e.target.value.split(/[,\s]+/).map(Number).filter(n => Number.isFinite(n) && n > 0).slice(0, 6) })); }} />
        </Field>
        <div className="sm:col-span-2"><Toggle checked={s.donorAmounts} onChange={donorAmounts => set(x => ({ ...x, donorAmounts }))}>{t('Show amounts on the public donor list')}</Toggle>
          <p className="mt-1 text-xs text-a-faint">{t('Only donors who agreed are named; everyone else shows as anonymous. The fund is never shown.')}</p></div>
      </div>
      {bar}
    </Card>
  );
};

export const CommunityFundsSection = ({ flash }: SectionProps) => {
  const t = useT();
  const { s, set, bar } = useCard(flash);
  if (!s) return <Wait />;
  return (
    <Card title={t('Funds wording')} hint={t('How each fund is named on the website and receipts. Empty = the built-in wording.')}>
      <div className="space-y-5">
        {FUNDS.map(f => (
          <div key={f} className="space-y-3 rounded-xl border border-a-line p-3">
            <div className="text-sm font-bold text-a-ink">{fundLabel(t, f)}{f === 'zakat' && <span className="ms-2 text-xs font-semibold text-emerald-600">{t('Always kept apart')}</span>}</div>
            <BiField label={t('Name')} value={s.fundNames[f]} onChange={v => set(x => ({ ...x, fundNames: { ...x.fundNames, [f]: tri(v) } }))} />
            <BiField label={t('Line under it on the form')} value={s.fundNotes[f]} onChange={v => set(x => ({ ...x, fundNotes: { ...x.fundNotes, [f]: tri(v) } }))} />
            <p className="text-xs text-a-faint">{t('Built-in')}: {FUND_NAME[f].en} — {FUND_NOTE[f].en}</p>
          </div>
        ))}
      </div>
      {bar}
    </Card>
  );
};

export const CommunityReceiptsSection = ({ flash }: SectionProps) => {
  const t = useT();
  const { s, set, bar } = useCard(flash);
  if (!s) return <Wait />;
  const org = (patch: Partial<CommunitySettings['org']>) => set(x => ({ ...x, org: { ...x.org, ...patch } }));
  return (
    <Card title={t('Receipts')} hint={t('Shown at the top of every donation receipt and on the printable impact report. Empty = your site name.')}>
      <div className="space-y-4">
        <BiField label={t('Organisation name')} value={s.org.name} onChange={v => org({ name: tri(v) })} />
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label={t('Registration number')}><input className={input} dir="ltr" value={s.org.reg} onChange={e => org({ reg: e.target.value })} /></Field>
          <Field label={t('Phone')}><input className={input} dir="ltr" value={s.org.phone} onChange={e => org({ phone: e.target.value })} /></Field>
          <Field label={t('Email')}><input className={input} dir="ltr" type="email" value={s.org.email} onChange={e => org({ email: e.target.value })} /></Field>
        </div>
        <BiField label={t('Address')} rows={2} value={s.org.address} onChange={v => org({ address: tri(v) })} />
        <BiField label={t('Receipt footer')} rows={3} value={s.receiptFooter} onChange={v => set(x => ({ ...x, receiptFooter: tri(v) }))} />
      </div>
      {bar}
    </Card>
  );
};

export const CommunityIntroSection = ({ flash }: SectionProps) => {
  const t = useT();
  const { s, set, bar } = useCard(flash);
  if (!s) return <Wait />;
  const intro = (k: keyof CommunitySettings['intro'], v: { en: string; bn: string; ar?: string }) => set(x => ({ ...x, intro: { ...x.intro, [k]: tri(v) } }));
  return (
    <Card title={t('Intro texts')} hint={t('The line under the heading of each public page. Empty = the built-in text.')}>
      <div className="space-y-4">
        <BiField label={t('Campaigns page')} rows={2} value={s.intro.campaigns} onChange={v => intro('campaigns', v)} />
        <BiField label={t('Donate page')} rows={2} value={s.intro.donate} onChange={v => intro('donate', v)} />
        <BiField label={t('Volunteer page')} rows={2} value={s.intro.volunteer} onChange={v => intro('volunteer', v)} />
      </div>
      {bar}
    </Card>
  );
};
