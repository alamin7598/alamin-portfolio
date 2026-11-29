import React, { useState } from 'react';
import { Contact, Loader2, UserCheck } from 'lucide-react';
import { AppointmentsPage } from '../pages';
import { btnGhost } from '../ui';
import { useT } from '../i18n';
import { openBilling } from '../billing/BillingPage';
import type { Booking } from '../../../shared/appointments';
import { adminGo, svcApi, type Flash } from './shared';

/** "Make client" on a service booking: a billing client from the guest's details (an existing one with the same email is linked). */
const MakeClientButton = ({ b, flash, reload, go }: { b: Booking & { clientId?: string }; flash: Flash; reload: () => void; go?: (page: string) => void }) => {
  const t = useT();
  const [busy, setBusy] = useState(false);
  if (b.clientId) {
    return <button type="button" className={btnGhost} onClick={() => { openBilling('clients'); if (go) go('clients'); else adminGo('clients'); }}><Contact size={14} />{t('Open client')}</button>;
  }
  return (
    <button type="button" className={btnGhost} disabled={busy} data-testid="booking-make-client" onClick={async () => {
      if (!confirm(t('Make {name} a client? Their name, email and phone are copied.', { name: b.name }))) return;
      setBusy(true);
      try { const r = await svcApi<{ existing: boolean }>('svc_booking_client', { id: b.id }); flash('ok', r.existing ? t('Linked to the client who has this email.') : t('Client created.')); reload(); }
      catch (e: any) { flash('err', e.message); }
      setBusy(false);
    }}>{busy ? <Loader2 size={14} className="animate-spin" /> : <UserCheck size={14} />}{t('Make client')}</button>
  );
};

/** Services → Service bookings: the bookings of service sessions (consultations), each with "Make client". */
export const ServiceBookingsPage = ({ flash, go }: { flash: Flash; go?: (page: string) => void }) => {
  const t = useT();
  return <AppointmentsPage flash={flash} category="service" title={t('Service bookings')} actions={(b, reload) => <MakeClientButton b={b} flash={flash} reload={reload} go={go} />} />;
};
