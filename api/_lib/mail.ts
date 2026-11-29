import { bookingMethod, type AppointmentSettings, type Booking } from '../../shared/appointments.js';
import type { Integrations } from './integrations.js';

export const fmtWhen = (iso: string, tz: string, lang: 'en' | 'bn' = 'en') =>
  new Intl.DateTimeFormat(lang === 'bn' ? 'bn-BD' : 'en-GB', { timeZone: tz, dateStyle: 'full', timeStyle: 'short' }).format(new Date(iso)) + ` (${tz})`;

const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));

export const sendMail = async (i: Integrations, to: string, subject: string, html: string): Promise<boolean> => {
  const r = i.resend;
  if (!r?.apiKey || !r.from || !to) return false;
  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${r.apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from: r.from, to: [to], subject, html }),
    });
    return res.ok;
  } catch { return false; }
};

export const confirmationHtml = (b: Booking, manageUrl: string) => `
<div style="font-family:Arial,sans-serif;max-width:520px;margin:auto;padding:24px;border:1px solid #e5e7eb;border-radius:12px">
  <h2 style="margin:0 0 8px">Your appointment is confirmed</h2>
  <p style="color:#475569">${esc(b.typeTitle.en)} with Al Amin</p>
  <p><b>${esc(fmtWhen(b.start, b.timezone))}</b></p>
  <p><a href="${esc(b.meeting.joinUrl)}" style="display:inline-block;background:#9333ea;color:#fff;padding:12px 20px;border-radius:8px;text-decoration:none">Join the meeting</a></p>
  <p style="color:#64748b;font-size:13px">Meeting link: ${esc(b.meeting.joinUrl)}<br>Manage or cancel: <a href="${esc(manageUrl)}">${esc(manageUrl)}</a></p>
</div>`;

export const ownerHtml = (b: Booking, tz: string, dashboardUrl: string) => `
<div style="font-family:Arial,sans-serif;max-width:520px;margin:auto;padding:24px">
  <h2>${b.status === 'cancelled' ? 'Appointment cancelled by the guest' : b.status === 'pending_payment' ? (b.payment?.txId ? 'Payment submitted — please verify' : 'New booking (awaiting payment)') : 'New appointment'}</h2>
  ${b.status === 'cancelled' && b.payment?.verifiedAt ? '<p><b>The payment was verified.</b> Arrange the refund with the guest.</p>' : b.status === 'cancelled' && b.payment?.txId ? '<p>A payment was submitted but not verified yet: check it before you refund.</p>' : ''}
  ${b.payment ? `<p>Fee ${esc(b.payment.amount)}${b.payment.txId ? ` · ${esc(b.payment.method)} · Tx <b>${esc(b.payment.txId)}</b>${b.payment.sender ? ` from ${esc(b.payment.sender)}` : ''}` : ''}</p>` : ''}
  <p><b>${esc(b.name)}</b> &lt;${esc(b.email)}&gt;${b.phone ? ' · ' + esc(b.phone) : ''}</p>
  <p>${esc(b.typeTitle.en)} — <b>${esc(fmtWhen(b.start, tz))}</b></p>
  ${b.notes ? `<p>Notes: ${esc(b.notes)}</p>` : ''}
  <p>Host link: <a href="${esc(b.meeting.hostUrl || b.meeting.joinUrl)}">${esc(b.meeting.hostUrl || b.meeting.joinUrl)}</a></p>
  <p><a href="${esc(dashboardUrl)}">Open dashboard</a></p>
</div>`;

export const paymentPendingHtml = (b: Booking, manageUrl: string, s: AppointmentSettings) => `
<div style="font-family:Arial,sans-serif;max-width:520px;margin:auto;padding:24px;border:1px solid #e5e7eb;border-radius:12px">
  <h2 style="margin:0 0 8px">Your time is reserved — one step left</h2>
  <p style="color:#475569">${esc(b.typeTitle.en)} with Al Amin · <b>${esc(fmtWhen(b.start, b.timezone))}</b></p>
  <p>Fee: <b>${esc(b.payment?.amount || '')}</b>. ${esc(s.payment.note.en)}</p>
  ${s.payment.methods.filter(bookingMethod).map(m => `<p style="margin:4px 0"><b>${esc(m.label)}:</b> ${esc(m.account)}</p>`).join('')}
  <p><a href="${esc(manageUrl)}" style="display:inline-block;background:#9333ea;color:#fff;padding:12px 20px;border-radius:8px;text-decoration:none">Submit payment</a></p>
  <p style="color:#64748b;font-size:13px">Unpaid reservations are released on ${esc(fmtWhen(b.payment?.expiresAt || b.start, b.timezone))}.</p>
</div>`;
