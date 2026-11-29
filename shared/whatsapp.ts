/**
 * WhatsApp automation (WhatsApp Business Platform, Meta Cloud API): the events that can send a message, who gets it,
 * and the values each one fills into its approved template ({{1}}, {{2}} …). Shared by the server
 * (api/_lib/whatsapp.ts) and the dashboard (Settings → Integrations → WhatsApp), so the preview there always
 * matches what is sent. Messages the business starts must use a template Meta has approved (CLAUDE.md §4).
 */
export const WA_EVENTS = ['booking_confirmed', 'booking_reminder', 'owner_new_booking', 'owner_new_lead', 'owner_payment', 'invoice_sent', 'team_assignment',
  // Tutoring (api/_lib/tutoring/*)
  'owner_new_enquiry', 'program_registered', 'program_reminder', 'fee_reminder',
  // Store (api/_lib/shop/*)
  'owner_new_order'] as const;
export type WaEvent = typeof WA_EVENTS[number];
export const isWaEvent = (v: unknown): v is WaEvent => (WA_EVENTS as readonly unknown[]).includes(v);

export type WaRule = { on: boolean; template: string; lang: string };
export type WaSettings = {
  rules: Record<WaEvent, WaRule>;
  /** Owner alerts go here; empty = the WhatsApp number in Settings → Profile & business. */
  ownerNumber: string;
  /** The booking reminder goes this many hours before the session. */
  reminderHours: number;
};

/** Who receives the message, and the template values in order ({{1}}, {{2}} …), as English labels for the dashboard. */
export const WA_EVENT_INFO: Record<WaEvent, { to: 'client' | 'owner' | 'member'; params: string[]; template: string }> = {
  booking_confirmed: { to: 'client', params: ['Client name', 'Session', 'Date and time', 'Join or manage link'], template: 'booking_confirmed' },
  booking_reminder: { to: 'client', params: ['Client name', 'Session', 'Date and time', 'Join or manage link'], template: 'booking_reminder' },
  owner_new_booking: { to: 'owner', params: ['Client name', 'Session', 'Date and time', 'Phone or email'], template: 'owner_new_booking' },
  owner_new_lead: { to: 'owner', params: ['Name', 'Guide', 'WhatsApp', 'Email'], template: 'owner_new_lead' },
  owner_payment: { to: 'owner', params: ['Client name', 'Amount', 'Method and transaction ID', 'Session'], template: 'owner_payment' },
  invoice_sent: { to: 'client', params: ['Client name', 'Invoice number', 'Total', 'Invoice link'], template: 'invoice_sent' },
  // Team → Assignments: a new task for a team member (Settings → Team → Notify on new assignment)
  team_assignment: { to: 'member', params: ['Member name', 'Task', 'Due date', 'Details'], template: 'team_assignment' },
  owner_new_enquiry: { to: 'owner', params: ['Name', 'Came from', 'Phone', 'Email'], template: 'owner_new_enquiry' },
  program_registered: { to: 'client', params: ['Name', 'Program', 'Starts', 'Join or status link'], template: 'program_registered' },
  program_reminder: { to: 'client', params: ['Name', 'Program', 'Date and time', 'Join link'], template: 'program_reminder' },
  fee_reminder: { to: 'client', params: ['Student name', 'Month', 'Amount due', 'Due date'], template: 'fee_reminder' },
  owner_new_order: { to: 'owner', params: ['Buyer name', 'Order number', 'Total', 'Items'], template: 'owner_new_order' },
};

/** Example values for the preview and the test message. */
export const WA_SAMPLE: Record<WaEvent, string[]> = {
  booking_confirmed: ['Rahim', 'Quran class (trial)', 'Sat, 5 Dec 2026, 8:00 PM', 'https://example.com/#booking/…'],
  booking_reminder: ['Rahim', 'Quran class (trial)', 'Sat, 5 Dec 2026, 8:00 PM', 'https://example.com/#booking/…'],
  owner_new_booking: ['Rahim', 'Quran class (trial)', 'Sat, 5 Dec 2026, 8:00 PM', '+8801XXXXXXXXX'],
  owner_new_lead: ['Karim', 'Tajweed starter guide', '8801XXXXXXXXX', 'karim@example.com'],
  owner_payment: ['Rahim', '৳500', 'bKash · TX12345', 'Quran class'],
  invoice_sent: ['Acme Ltd', 'INV-2026-0012', '৳25,000', 'https://example.com/i/…'],
  team_assignment: ['Karim', 'Design the new logo', '5 Dec 2026', 'Three options in purple'],
  owner_new_enquiry: ['Rahim', 'Free trial class', '+8801XXXXXXXXX', 'rahim@example.com'],
  program_registered: ['Rahim', 'Tajweed in 30 days', 'Sat, 5 Dec 2026, 8:00 PM', 'https://meet.google.com/…'],
  program_reminder: ['Rahim', 'Tajweed in 30 days', 'Sat, 5 Dec 2026, 8:00 PM', 'https://meet.google.com/…'],
  fee_reminder: ['Rahim', 'December 2026', '৳3,000', '5 Dec 2026'],
  owner_new_order: ['Rahim', 'ORD-2026-0001', '৳1,560', '2 × Tajweed book'],
};

export const defaultWaSettings = (): WaSettings => ({
  rules: Object.fromEntries(WA_EVENTS.map(e => [e, { on: false, template: WA_EVENT_INFO[e].template, lang: 'en' }])) as Record<WaEvent, WaRule>,
  ownerNumber: '',
  reminderHours: 24,
});

const s = (v: unknown, max: number) => String(typeof v === 'string' ? v : '').trim().slice(0, max);
/** Validated settings (template names are lowercase letters, digits and _; language codes like en, en_US, bn, ar). */
export const cleanWaSettings = (v: any): WaSettings => {
  const d = defaultWaSettings();
  for (const e of WA_EVENTS) {
    const r = v?.rules?.[e] || {};
    const template = s(r.template, 60).toLowerCase();
    const lang = s(r.lang, 10);
    d.rules[e] = { on: r.on === true, template: /^[a-z0-9_]{1,60}$/.test(template) ? template : d.rules[e].template, lang: /^[a-z]{2,3}(_[A-Z]{2})?$/.test(lang) ? lang : 'en' };
  }
  d.ownerNumber = waDigits(v?.ownerNumber);
  const h = Number(v?.reminderHours);
  d.reminderHours = Number.isFinite(h) ? Math.min(72, Math.max(1, Math.round(h))) : 24;
  return d;
};

/** A phone number as WhatsApp wants it: digits with the country code. Bangladeshi 01XXXXXXXXX gets 88. */
export const waDigits = (phone: unknown) => {
  const d = String(phone || '').replace(/\D/g, '').replace(/^00/, '');
  return /^01\d{9}$/.test(d) ? `88${d}` : d.length >= 8 && d.length <= 15 ? d : '';
};

/** Template values for WhatsApp: no new lines or tabs, no runs of 4+ spaces, never empty, size-limited. */
export const waParam = (v: unknown, max = 200) => String(v ?? '').replace(/[\n\t]+/g, ' ').replace(/ {4,}/g, '   ').trim().slice(0, max) || '—';
