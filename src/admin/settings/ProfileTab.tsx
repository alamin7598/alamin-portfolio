import React, { useEffect, useMemo, useState } from 'react';
import { Building2, Check, MessageCircle, Phone, Plus, Send, Trash2, UserRound } from 'lucide-react';
import { BiField, Card, Field, btnGhost, input } from '../ui';
import { useT, dateLocale, type T } from '../i18n';
import { identityOf, type Identity } from '../../../shared/features';
import { CALL_MAX, CALL_TYPES, callHref, callUsable, cleanCallMenu, type CallItem, type CallType } from '../../../shared/controls';
import type { SectionProps } from './registry';

/**
 * Settings → My profile: identity (person / organisation, the wording follows it), name and title or company name,
 * the call menu (numbers and apps people can reach you on), and the time zone. Contact details, social links and
 * the dashboard clock are the existing cards (src/admin/pages.tsx, src/admin/sky.tsx).
 */

/** How the website and dashboard speak for each identity (shown live while choosing). */
const wording = (t: T): { label: string; person: string; organization: string }[] => [
  { label: t('About page'), person: t('About me'), organization: t('About us') },
  { label: t('Booking button'), person: t('Book a session with me'), organization: t('Book with us') },
  { label: t('Contact'), person: t('Contact me'), organization: t('Contact us') },
  { label: t('Search engines'), person: t('Person (with your name)'), organization: t('Organisation (with your company name)') },
];

export const IdentityCard = ({ doc, update }: SectionProps) => {
  const t = useT();
  const id = identityOf(doc.settings);
  const set = (v: Identity) => update({ settings: { ...doc.settings, identity: v } });
  const opt = (v: Identity, icon: React.ReactNode, title: string, desc: string) => (
    <button type="button" role="radio" aria-checked={id === v} onClick={() => set(v)}
      className={`flex items-start gap-3 rounded-2xl border p-4 text-start transition ${id === v ? 'border-fuchsia-500 bg-fuchsia-500/[0.07] ring-2 ring-fuchsia-500/20' : 'border-a-line hover:border-fuchsia-400/50'}`}>
      <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ${id === v ? 'bg-gradient-to-br from-purple-600 to-fuchsia-600 text-white' : 'bg-a-hover text-a-muted'}`}>{icon}</span>
      <span className="min-w-0">
        <span className="flex items-center gap-2 font-bold text-a-ink">{title}{id === v && <Check size={15} className="text-fuchsia-600" aria-hidden />}</span>
        <span className="mt-0.5 block text-sm text-a-muted">{desc}</span>
      </span>
    </button>
  );
  return (
    <Card title={t('Identity type')} hint={t('Who this site is for. The wording on the website and in the dashboard follows it.')}>
      <div role="radiogroup" aria-label={t('Identity type')} className="grid gap-3 sm:grid-cols-2">
        {opt('person', <UserRound size={19} />, t('Person'), t('A scholar, teacher, freelancer or professional: the site speaks as “I”.'))}
        {opt('organization', <Building2 size={19} />, t('Organisation'), t('A company, school, shop or team: the site speaks as “we”.'))}
      </div>
      <div className="mt-5 overflow-hidden rounded-xl border border-a-line">
        <p className="border-b border-a-line bg-a-hover/60 px-3 py-2 text-xs font-bold uppercase tracking-wide text-a-muted">{t('What changes')}</p>
        <dl className="divide-y divide-a-line text-sm">
          {wording(t).map(w => (
            <div key={w.label} className="grid grid-cols-[minmax(0,9rem)_1fr] gap-3 px-3 py-2">
              <dt className="text-a-muted">{w.label}</dt>
              <dd className="font-semibold text-a-ink" aria-live="polite">“{w[id]}”</dd>
            </div>
          ))}
        </dl>
      </div>
    </Card>
  );
};

export const NameCard = ({ doc, update }: SectionProps) => {
  const t = useT();
  const s = doc.settings;
  const org = identityOf(s) === 'organization';
  const set = (patch: Partial<typeof s>) => update({ settings: { ...s, ...patch } });
  const title = s.profileTitle || { en: '', bn: '', ar: '' };
  return (
    <Card title={org ? t('Company name') : t('Name & title')} hint={org ? t('The name of your company or organisation, shown in the header, on documents and to search engines.') : t('Your name and what you do, shown on the website and to search engines. The brand name is optional (for example the name on your logo).')}>
      {org ? (
        <Field label={t('Company name')}><input className={input} maxLength={80} value={s.brandName || ''} onChange={e => set({ brandName: e.target.value })} placeholder={t('e.g. Bright Future Academy')} /></Field>
      ) : (
        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t('Your name')}><input className={input} maxLength={80} value={s.profileName || ''} onChange={e => set({ profileName: e.target.value })} placeholder="Al Amin" /></Field>
            <Field label={t('Brand name (optional)')}><input className={input} maxLength={80} value={s.brandName || ''} onChange={e => set({ brandName: e.target.value })} /></Field>
          </div>
          <BiField label={t('Title (what you do)')} value={title} onChange={v => set({ profileTitle: { en: v.en, bn: v.bn, ar: v.ar || '' } })} />
        </div>
      )}
    </Card>
  );
};

const typeLabel = (t: T): Record<CallType, string> => ({ phone: t('Phone call'), whatsapp: 'WhatsApp', telegram: 'Telegram', imo: 'IMO', viber: 'Viber' });
const TYPE_ICON: Record<CallType, React.ReactNode> = { phone: <Phone size={15} />, whatsapp: <MessageCircle size={15} />, telegram: <Send size={15} />, imo: <MessageCircle size={15} />, viber: <Phone size={15} /> };

/** Call menu: one list for the profile and the website (edited here; shared/siteLook.ts stores it). */
export { CallMenuCard } from '../website/HeaderFooterSettings';

const zoneList = (): string[] => {
  try { return (Intl as any).supportedValuesOf?.('timeZone') || []; } catch { return []; }
};
const validZone = (z: string) => { try { new Intl.DateTimeFormat('en', { timeZone: z }); return !!z; } catch { return false; } };

export const TimeZoneCard = ({ doc, update }: SectionProps) => {
  const t = useT();
  const a = doc.appointments;
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { const id = window.setInterval(() => setNow(Date.now()), 30_000); return () => window.clearInterval(id); }, []);
  const zones = useMemo(zoneList, []);
  // Typed text stays here until it is a real time zone (the server would replace a half-typed one with Asia/Dhaka).
  const [text, setText] = useState(a.timezone);
  useEffect(() => setText(a.timezone), [a.timezone]);
  const ok = validZone(text);
  const local = ok ? new Intl.DateTimeFormat(dateLocale(), { weekday: 'short', hour: 'numeric', minute: '2-digit', timeZone: text }).format(now) : '';
  const set = (timezone: string) => { setText(timezone); if (validZone(timezone) && timezone !== a.timezone) update({ appointments: { ...a, timezone } }); };
  return (
    <Card title={t('Time zone')} hint={t('Your booking hours, class schedule, reminders and the dates on documents use this time zone. Visitors see times converted to their own.')}>
      <div className="grid gap-4 sm:grid-cols-[minmax(0,22rem)_1fr] sm:items-end">
        <Field label={t('Your time zone')} hint={ok ? undefined : t('Not a known time zone: pick one from the list.')}>
          <input className={input} dir="ltr" list="tz-list" value={text} onChange={e => set(e.target.value.trim())} />
        </Field>
        {zones.length > 0 && <datalist id="tz-list">{zones.map(z => <option key={z} value={z} />)}</datalist>}
        <div className="flex flex-wrap items-center gap-2 pb-2 text-sm">
          {ok && <span className="rounded-full bg-a-hover px-3 py-1 font-semibold text-a-ink">{t('Now there: {time}', { time: local })}</span>}
          <button type="button" className="font-semibold text-fuchsia-600 hover:underline" onClick={() => { const z = Intl.DateTimeFormat().resolvedOptions().timeZone; if (z) set(z); }}>{t('Use this device’s time zone')}</button>
        </div>
      </div>
    </Card>
  );
};
