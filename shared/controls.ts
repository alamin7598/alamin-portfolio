/**
 * Settings that the Control Center (src/admin/settingsHub.tsx) adds to the site settings, shared by the dashboard
 * and the server: who you are (profile name, brand name, call menu), which events alert you and how (notify),
 * maintenance mode, AI-agent switches (llms.txt, MCP, AI training) and the setup checklist. Every value is cleaned
 * with the functions here before it is stored (api/admin.ts → site_save), so the server never trusts the browser.
 */
export type Tri = { en: string; bn: string; ar: string };
const tri = (en: string, bn: string, ar: string): Tri => ({ en, bn, ar });

/** Text as typed (no trimming: the dashboard shows the saved copy back while you type), without control characters. */
const str = (v: unknown, max: number) => (typeof v === 'string' ? v : '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '').slice(0, max);
const tri3 = (v: any, max: number): Tri => ({ en: str(v?.en, max), bn: str(v?.bn, max), ar: str(v?.ar, max) });

/* ------------------------------------------------------------------ call menu */

/** How a number in the call menu is reached (the website shows the right icon and link). */
export const CALL_TYPES = ['phone', 'whatsapp', 'telegram', 'imo', 'viber'] as const;
export type CallType = typeof CALL_TYPES[number];
export type CallItem = { id: string; label: string; type: CallType; value: string };
export const CALL_MAX = 8;

/** A usable value: a number of 6+ digits (+ allowed), or for Telegram also a username. */
const callValue = (type: CallType, raw: string) =>
  type === 'telegram' && /^@?[A-Za-z][A-Za-z0-9_]{3,31}$/.test(raw) ? raw.replace(/^@/, '') : raw.replace(/[^\d+]/g, '').replace(/(?!^)\+/g, '');
export const callUsable = (c: CallItem) => !!c.value && (c.type === 'telegram' && /^[A-Za-z]/.test(c.value) ? true : c.value.replace(/\D/g, '').length >= 6);

/**
 * Cleaned call menu as stored: known types, cleaned values, at most CALL_MAX rows. A row still being typed is kept
 * (the dashboard shows the saved copy back); the website only uses usable rows (callMenuOf).
 */
export const cleanCallMenu = (v: unknown): CallItem[] => {
  if (!Array.isArray(v)) return [];
  const seen = new Set<string>();
  const out: CallItem[] = [];
  for (const x of v.slice(0, CALL_MAX)) {
    if (!x || typeof x !== 'object') continue;
    const type: CallType = (CALL_TYPES as readonly string[]).includes(x.type) ? x.type : 'phone';
    let id = str(x.id, 24).replace(/[^a-z0-9-]/gi, '') || `c${out.length + 1}`;
    while (seen.has(id)) id += 'x';
    seen.add(id);
    out.push({ id, label: str(x.label, 40), type, value: callValue(type, str(x.value, 40).trim()) });
  }
  return out;
};
/** The rows the website shows. */
export const callMenuOf = (s: { callMenu?: unknown } | null | undefined): CallItem[] => cleanCallMenu(s?.callMenu).filter(callUsable);

/** The link a call-menu row opens on the website. */
export const callHref = (c: CallItem): string => {
  const digits = c.value.replace(/\D/g, '');
  switch (c.type) {
    case 'whatsapp': return `https://wa.me/${digits}`;
    case 'telegram': return /^\d+$/.test(c.value.replace('+', '')) ? `https://t.me/+${digits}` : `https://t.me/${c.value}`;
    case 'viber': return `viber://chat?number=%2B${digits}`;
    case 'imo': return `tel:+${digits}`; // imo has no public web link: the number is dialled
    default: return `tel:${c.value.startsWith('+') ? '+' : ''}${digits}`;
  }
};

/* ------------------------------------------------------------------ notifications */

/** Events that can alert the owner. Phase 2 events are listed (greyed out) but never sent yet. */
export const NOTIFY_EVENTS = ['booking', 'enquiry', 'program', 'lead', 'payment', 'overdue', 'review', 'quote', 'order', 'assignment', 'invitation', 'question', 'course', 'donation', 'volunteer'] as const;
export type NotifyEvent = typeof NOTIFY_EVENTS[number];
export const NOTIFY_CHANNELS = ['bell', 'email', 'whatsapp'] as const;
export type NotifyChannel = typeof NOTIFY_CHANNELS[number];

export const NOTIFY_INFO: Record<NotifyEvent, { name: Tri; channels: NotifyChannel[]; phase?: 2 | 3 }> = {
  booking: { name: tri('New booking', 'নতুন বুকিং', 'حجز جديد'), channels: ['bell', 'email', 'whatsapp'] },
  enquiry: { name: tri('New enquiry', 'নতুন জিজ্ঞাসা', 'استفسار جديد'), channels: ['bell', 'email', 'whatsapp'] },
  program: { name: tri('Program registration', 'প্রোগ্রামে নিবন্ধন', 'تسجيل في برنامج'), channels: ['bell', 'email', 'whatsapp'] },
  lead: { name: tri('New lead', 'নতুন লিড', 'عميل محتمل جديد'), channels: ['bell', 'email', 'whatsapp'] },
  payment: { name: tri('Payment received', 'পেমেন্ট এসেছে', 'دفعة مستلمة'), channels: ['bell', 'email', 'whatsapp'] },
  overdue: { name: tri('Invoice overdue', 'ইনভয়েসের মেয়াদ পার', 'فاتورة متأخرة'), channels: ['bell', 'email'] },
  review: { name: tri('New review', 'নতুন রিভিউ', 'تقييم جديد'), channels: ['bell', 'email'] },
  quote: { name: tri('Quotation accepted', 'কোটেশন গ্রহণ', 'قبول عرض سعر'), channels: ['bell', 'email'] },
  order: { name: tri('New order', 'নতুন অর্ডার', 'طلب جديد'), channels: ['bell', 'email', 'whatsapp'] },
  assignment: { name: tri('Assignment', 'কাজ ভাগ', 'مهمة مسندة'), channels: ['bell', 'email', 'whatsapp'] },
  invitation: { name: tri('Invitation to speak', 'দাওয়াতের অনুরোধ', 'دعوة لإلقاء محاضرة'), channels: ['bell', 'email', 'whatsapp'] },
  question: { name: tri('New question (Q&A)', 'নতুন প্রশ্ন (প্রশ্নোত্তর)', 'سؤال جديد'), channels: ['bell', 'email'] },
  course: { name: tri('Course enrolment', 'কোর্সে ভর্তি', 'تسجيل في دورة'), channels: ['bell', 'email'] },
  donation: { name: tri('Donation to check', 'যাচাইয়ের অপেক্ষায় অনুদান', 'تبرع بانتظار التحقق'), channels: ['bell', 'email'] },
  volunteer: { name: tri('New volunteer', 'নতুন স্বেচ্ছাসেবক', 'متطوع جديد'), channels: ['bell', 'email'] },
};

/** Stored as the switched-off pairs ("booking.email"), so a new event or channel starts switched on. */
export type NotifySettings = { off: string[] };
const NOTIFY_KEYS = new Set<string>(NOTIFY_EVENTS.flatMap(e => NOTIFY_INFO[e].channels.map(c => `${e}.${c}`)));
export const cleanNotify = (v: unknown): NotifySettings => {
  const off = Array.isArray((v as any)?.off) ? (v as any).off : [];
  return { off: [...new Set<string>(off.filter((x: unknown): x is string => typeof x === 'string' && NOTIFY_KEYS.has(x)))] };
};
/** Does this event alert the owner on this channel? Missing settings = every alert on. */
export const notifyOn = (s: { notify?: unknown } | null | undefined, event: NotifyEvent, channel: NotifyChannel): boolean => {
  if (!NOTIFY_INFO[event]?.channels.includes(channel)) return false;
  const off = (s?.notify as any)?.off;
  return !(Array.isArray(off) && off.includes(`${event}.${channel}`));
};

/** The dashboard bell's kinds (api/_lib/notifications.ts NoteKind) → the event that controls them. */
export const NOTE_KIND_EVENT: Record<string, NotifyEvent> = {
  booking: 'booking', booking_payment: 'payment', lead: 'lead', review: 'review', overdue: 'overdue', payment: 'payment', quote_accepted: 'quote',
  enquiry: 'enquiry', program: 'program', registration: 'program', order: 'order', assignment: 'assignment', invitation: 'invitation', question: 'question', order_payment: 'payment',
  course_enrolment: 'course', course_payment: 'payment', fee_claim: 'payment',
  donation: 'donation', volunteer: 'volunteer',
};
/** The owner's WhatsApp alerts (shared/whatsapp.ts WaEvent) → the event that controls them. */
export const WA_OWNER_EVENT: Record<string, NotifyEvent> = { owner_new_booking: 'booking', owner_new_lead: 'lead', owner_payment: 'payment', owner_new_order: 'order' };

/* ------------------------------------------------------------------ maintenance mode */

export type MaintenanceSettings = { on: boolean; message: Tri; since?: string };
export const MAINTENANCE_DEFAULT: Tri = tri(
  'We are making a few improvements. The site will be back shortly, thank you for your patience.',
  'ওয়েবসাইটে কিছু উন্নতির কাজ চলছে। খুব শিগগির ফিরে আসছি, ধৈর্যের জন্য ধন্যবাদ।',
  'نُجري بعض التحسينات على الموقع، وسنعود قريبًا. شكرًا لصبركم.',
);
export const cleanMaintenance = (v: any, prev?: any): MaintenanceSettings => {
  const on = v?.on === true;
  const since = on ? (prev?.on === true && typeof prev?.since === 'string' ? prev.since : typeof v?.since === 'string' && Number.isFinite(Date.parse(v.since)) ? v.since : new Date().toISOString()) : undefined;
  return { on, message: tri3(v?.message, 600), ...(since ? { since } : {}) };
};
export const maintenanceOf = (s: { maintenance?: unknown } | null | undefined): MaintenanceSettings | null => {
  const m = s?.maintenance as any;
  return m && m.on === true ? { on: true, message: tri3(m.message, 600), since: typeof m.since === 'string' ? m.since : undefined } : null;
};
/** The visitor's message in a language (empty → the built-in text). */
export const maintenanceText = (m: MaintenanceSettings | null, l: 'en' | 'bn' | 'ar') => (m?.message?.[l] || '').trim() || MAINTENANCE_DEFAULT[l];

/* ------------------------------------------------------------------ AI agents */

/** Settings → Search & languages → AI agents. Missing = llms.txt and MCP on, AI training not allowed (as before). */
export type AgentSettings = { llms: boolean; mcp: boolean; aiTrain: boolean };
export const agentsOf = (s: { agents?: unknown } | null | undefined): AgentSettings => {
  const a = (s?.agents || {}) as any;
  return { llms: a.llms !== false, mcp: a.mcp !== false, aiTrain: a.aiTrain === true };
};
export const cleanAgents = (v: unknown): AgentSettings => agentsOf({ agents: v });

/** robots.txt with the Content Signal for AI training from the settings, and the sitemap at this site's address. */
export const robotsTxt = (origin: string, s: { agents?: unknown } | null | undefined) => [
  `# Content signals (https://contentsignals.org): search and AI answers may use this site; AI model training ${agentsOf(s).aiTrain ? 'may' : 'may not'}.`,
  'User-agent: *',
  `Content-Signal: search=yes, ai-input=yes, ai-train=${agentsOf(s).aiTrain ? 'yes' : 'no'}`,
  'Allow: /',
  '',
  `Sitemap: ${origin}/sitemap.xml`,
  '',
].join('\n');

/* ------------------------------------------------------------------ setup checklist */

/** Steps the owner marks as done by hand (the others are checked from the data). */
export const SETUP_MANUAL = ['site-look', 'header-footer', 'legal'] as const;
export const cleanSetup = (v: any) => ({ done: Array.isArray(v?.done) ? [...new Set<string>(v.done.filter((x: unknown): x is string => typeof x === 'string' && (SETUP_MANUAL as readonly string[]).includes(x)))] : [] });

/* ------------------------------------------------------------------ all together */

/**
 * Cleans the Control Center's part of the site settings in place (only the keys that are present), so a save from
 * an older dashboard keeps working. `prev`: the stored settings (maintenance keeps the moment it was switched on).
 */
export const cleanControlSettings = (settings: Record<string, any>, prev?: Record<string, any> | null) => {
  if ('profileName' in settings) settings.profileName = str(settings.profileName, 80);
  if ('profileTitle' in settings) settings.profileTitle = tri3(settings.profileTitle, 120);
  if ('brandName' in settings) settings.brandName = str(settings.brandName, 80);
  if ('notify' in settings) settings.notify = cleanNotify(settings.notify);
  if ('maintenance' in settings) settings.maintenance = cleanMaintenance(settings.maintenance, prev?.maintenance);
  if ('agents' in settings) settings.agents = cleanAgents(settings.agents);
  if ('setup' in settings) settings.setup = cleanSetup(settings.setup);
  return settings;
};
