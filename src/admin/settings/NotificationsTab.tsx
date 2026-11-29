import React from 'react';
import { Bell, Mail, MessageCircle } from 'lucide-react';
import { Card } from '../ui';
import { useT, type T } from '../i18n';
import { featureOn } from '../../../shared/features';
import { NOTIFY_CHANNELS, NOTIFY_EVENTS, NOTIFY_INFO, cleanNotify, notifyOn, type NotifyChannel, type NotifyEvent } from '../../../shared/controls';
import type { HubStatus } from '../integrationsAdmin';
import type { SectionProps } from './registry';

/**
 * Settings → Notifications: a table of events × channels (dashboard bell, email, WhatsApp). Stored as the switched-off
 * pairs in `settings.notify`; the bell feed (api/_lib/notifications.ts) and the owner's email and WhatsApp alerts
 * (api/_lib/notify.ts ownerAlertOn) follow it.
 */
const eventHint = (t: T): Record<NotifyEvent, string> => ({
  booking: t('Someone books a class or a service session.'),
  enquiry: t('Someone asks about classes or books a trial.'),
  program: t('Someone registers for a program or seminar.'),
  lead: t('Someone leaves their details (free guide, offer page).'),
  payment: t('A client or student pays, or sends a payment to check.'),
  overdue: t('An invoice passes its due date unpaid.'),
  review: t('A new review waits for your approval.'),
  quote: t('A client accepts a quotation online.'),
  order: t('A new order from the online shop.'),
  assignment: t('A team member is given a job, class or event.'),
  invitation: t('Someone invites you to speak (Events & speaking).'),
  question: t('Someone asks a question on the Q&A page.'),
  course: t('Someone enrols in an online course.'),
  donation: t('A donor sends a donation for you to check.'),
  volunteer: t('Someone signs up as a volunteer.'),
});
/** The part an event comes from: dimmed while it is off. */
const EVENT_FEATURE: Partial<Record<NotifyEvent, string>> = {
  enquiry: 'tutoring.enquiries', program: 'tutoring.programs', lead: 'services.leads', overdue: 'services.invoices', quote: 'services.quotations',
  order: 'store.orders', assignment: 'team.assignments', invitation: 'knowledge.events', question: 'knowledge.qa', course: 'store.courses', donation: 'community.donations', volunteer: 'community.volunteers',
};
const channels = (t: T): Record<NotifyChannel, { label: string; icon: React.ReactNode }> => ({
  bell: { label: t('Dashboard bell'), icon: <Bell size={15} /> },
  email: { label: t('Email'), icon: <Mail size={15} /> },
  whatsapp: { label: 'WhatsApp', icon: <MessageCircle size={15} /> },
});

export const NotificationsCard = ({ doc, update, status, openTab }: SectionProps & { status: HubStatus | null; openTab: (tab: 'integrations' | 'assistant', section?: string) => void }) => {
  const t = useT();
  const l = t.lang;
  const s = doc.settings;
  const CH = channels(t);
  const hint = eventHint(t);
  const off = new Set(cleanNotify(s.notify).off);
  const set = (e: NotifyEvent, c: NotifyChannel, v: boolean) => {
    const k = `${e}.${c}`;
    if (v) off.delete(k); else off.add(k);
    update({ settings: { ...s, notify: { off: [...off] } } });
  };
  const all = (c: NotifyChannel, v: boolean) => {
    for (const e of NOTIFY_EVENTS) if (NOTIFY_INFO[e].channels.includes(c) && !NOTIFY_INFO[e].phase) { if (v) off.delete(`${e}.${c}`); else off.add(`${e}.${c}`); }
    update({ settings: { ...s, notify: { off: [...off] } } });
  };
  const emailReady = !!(status?.email.resend && status.email.from);
  const waReady = !!status?.whatsapp.sending;
  const chNote: Record<NotifyChannel, React.ReactNode> = {
    bell: <span className="text-emerald-600">{t('Always available')}</span>,
    email: status === null ? null : emailReady ? <span className="text-emerald-600">{t('Connected')}</span> : <button type="button" className="font-semibold text-fuchsia-600 hover:underline" onClick={() => openTab('integrations', 'email')}>{t('Not connected · set up')}</button>,
    whatsapp: status === null ? null : waReady ? <span className="text-emerald-600">{t('Connected')}</span> : <button type="button" className="font-semibold text-fuchsia-600 hover:underline" onClick={() => openTab('assistant', 'whatsapp')}>{t('Not connected · set up')}</button>,
  };
  return (
    <Card title={t('Who hears about what')} hint={t('Tick how each event reaches you. Unticked events still happen and stay in their pages; you are just not alerted.')}>
      <div className="-mx-5 overflow-x-auto sm:-mx-6">
        <table className="w-full min-w-[36rem] border-separate border-spacing-0 text-sm">
          <thead>
            <tr>
              <th scope="col" className="sticky start-0 bg-a-surface px-5 pb-3 text-start text-xs font-bold uppercase tracking-wide text-a-muted sm:px-6">{t('Event')}</th>
              {NOTIFY_CHANNELS.map(c => (
                <th key={c} scope="col" className="px-3 pb-3 text-center align-bottom">
                  <span className="inline-flex items-center gap-1.5 font-bold text-a-ink">{CH[c].icon}{CH[c].label}</span>
                  <span className="mt-0.5 block text-[0.7rem] font-normal">{chNote[c]}</span>
                  <span className="mt-1 flex justify-center gap-2 text-[0.7rem] font-semibold">
                    <button type="button" className="text-fuchsia-600 hover:underline" onClick={() => all(c, true)}>{t('All')}</button>
                    <button type="button" className="text-a-muted hover:underline" onClick={() => all(c, false)}>{t('None')}</button>
                  </span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {NOTIFY_EVENTS.map(e => {
              const info = NOTIFY_INFO[e];
              const soon = !!info.phase;
              const f = EVENT_FEATURE[e];
              const moduleOff = !soon && !!f && !featureOn(s, f);
              return (
                <tr key={e} className={soon || moduleOff ? 'opacity-55' : ''}>
                  <th scope="row" className="sticky start-0 border-t border-a-line bg-a-surface px-5 py-3 text-start font-normal sm:px-6">
                    <span className="flex flex-wrap items-center gap-1.5 font-semibold text-a-ink">{info.name[l]}
                      {soon && <span className="rounded-full bg-a-hover px-1.5 py-px text-[0.68rem] font-bold text-a-muted">{t('Coming in phase {n}', { n: info.phase! })}</span>}
                      {moduleOff && <span className="rounded-full bg-a-hover px-1.5 py-px text-[0.68rem] font-bold text-a-muted">{t('Module off')}</span>}
                    </span>
                    <span className="block text-xs text-a-muted">{hint[e]}</span>
                  </th>
                  {NOTIFY_CHANNELS.map(c => {
                    const has = info.channels.includes(c);
                    const checked = has && notifyOn(s, e, c);
                    return (
                      <td key={c} className="border-t border-a-line px-3 py-3 text-center">
                        {has
                          ? <input type="checkbox" className="h-[1.15rem] w-[1.15rem] accent-fuchsia-600" checked={checked} disabled={soon}
                              aria-label={`${info.name[l]} · ${CH[c].label}`} onChange={ev => set(e, c, ev.target.checked)} />
                          : <span className="text-a-faint" aria-label={t('Not available')}>—</span>}
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="mt-4 text-xs text-a-muted">{t('WhatsApp alerts also need their message rule switched on in Assistant & WhatsApp (Meta only delivers approved templates). Emails go to the sender address set in Integrations → Email.')}</p>
    </Card>
  );
};
