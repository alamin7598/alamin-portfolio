/**
 * Design export (Settings → Design export): a brief for a new client's site, the module details the master prompt
 * lists, and the settings template (a public-safe copy of this site's look, layout, modules and identity).
 *
 * Shared by the server (api/_lib/export: builds the prompt and the template, checks an uploaded template) and the
 * dashboard (src/admin/export: the form, the preview of what a template changes and applying it through the normal
 * site save). Client-safe: no server imports.
 *
 * Private data never goes into a template or a prompt: the template is built from an allow-list of settings, links
 * that lead outside the site become placeholders, and every text is scrubbed of this site's private values (names,
 * emails, phones, WhatsApp, addresses, social links, payment accounts, keys) and of anything shaped like an email
 * address or a phone number. Applying a template never touches contact details, keys or content.
 */
import {
  CURRENT_PHASE, FEATURES_VERSION, FEATURE_MODULES, PRESETS, cleanFeaturesOff, featureOn, featuresOff, partKey,
  type FeatureModule, type FeaturePart, type Identity, type PresetId, type Tri,
} from './features.js';
import {
  BACKGROUNDS, PALETTE_IDS, THEME_CHOICES, cleanSiteLook, siteLookOf,
  type ActionButton, type FooterSettings, type HeaderSettings, type HomeSection, type Look, type MenuLink, type SiteLook,
} from './siteLook.js';
import { agentsOf, type AgentSettings } from './controls.js';
import { siteLangsOf, whatsNewOf, type WhatsNewDisplay } from './promotions.js';
import { PRIVACY, TERMS } from './legal.js';
import type { BookingCategory } from './appointments.js';

/* ------------------------------------------------------------------ limits */

export const TEMPLATE_KIND = 'site-template';
/** Raised when the template's shape changes; an older or newer template is refused with a clear message. */
export const TEMPLATE_SCHEMA = 1;
/** Largest template file the dashboard accepts (bytes of JSON). */
export const TEMPLATE_MAX_BYTES = 200_000;
export const BRIEF_NAME_MAX = 80;
export const BRIEF_NOTES_MAX = 2000;
export const BRIEF_DOMAIN_MAX = 100;

/* ------------------------------------------------------------------ the brief (the form) */

export type HostTarget = 'hostinger' | 'vercel';
export type BriefPreset = PresetId | 'custom';
export type ClientBrief = {
  /** The new site's person or organisation name (the owner types it; not this site's data). */
  name: string;
  identity: Identity;
  preset: BriefPreset;
  /** English is always on; Bangla and Arabic are optional. */
  langs: { bn: boolean; ar: boolean };
  domain: string;
  host: HostTarget;
  notes: string;
  /** Modules and parts switched off for the client (shared/features.ts ids). */
  off: string[];
  /** Add this site's public sample content (services texts, FAQ) to the prompt and the template. */
  sample: boolean;
};

const str = (v: unknown, max: number) => (typeof v === 'string' ? v.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '').trim().slice(0, max) : '');
const line = (v: unknown, max: number) => str(v, max).replace(/\s+/g, ' ');

/** A domain as typed (with or without https:// and a path) → just the host name, or '' when it is not one. */
export const cleanDomain = (v: unknown): string => {
  const h = line(v, BRIEF_DOMAIN_MAX + 20).toLowerCase().replace(/^https?:\/\//, '').replace(/[/?#].*$/, '').replace(/\.$/, '');
  return h.length <= BRIEF_DOMAIN_MAX && /^(?=.{1,100}$)([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24}$/.test(h) ? h : '';
};

const PRESET_IDS = new Set<string>(PRESETS.map(p => p.id));
/** The brief as the server uses it: every field checked and size-limited. */
export const cleanBrief = (v: any): ClientBrief => ({
  name: line(v?.name, BRIEF_NAME_MAX),
  identity: v?.identity === 'organization' ? 'organization' : 'person',
  preset: PRESET_IDS.has(v?.preset) ? v.preset : 'custom',
  langs: { bn: v?.langs?.bn !== false, ar: v?.langs?.ar === true },
  domain: cleanDomain(v?.domain),
  host: v?.host === 'vercel' ? 'vercel' : 'hostinger',
  notes: str(v?.notes, BRIEF_NOTES_MAX),
  off: cleanFeaturesOff(v?.off),
  sample: v?.sample === true,
});

/** The module choice of a brief, read like a site's settings (always the current features version). */
export const briefFeatures = (b: Pick<ClientBrief, 'off'>) => ({ features: { off: cleanFeaturesOff(b.off), v: FEATURES_VERSION } });

/** This site's own choice as a starting point for the form. */
export const briefFromSite = (s: { features?: unknown; modulesOff?: unknown; identity?: unknown; siteLangs?: unknown } | null | undefined): ClientBrief => {
  const off = cleanFeaturesOff([...featuresOff(s as any)]);
  const match = PRESETS.find(p => sameSet(cleanFeaturesOff(p.off), off));
  return {
    name: '', identity: s?.identity === 'organization' ? 'organization' : 'person', preset: match ? match.id : 'custom',
    langs: siteLangsOf(s as any), domain: '', host: 'hostinger', notes: '', off, sample: false,
  };
};
const sameSet = (a: string[], b: string[]) => a.length === b.length && a.every(x => b.includes(x));

const later = (x: { phase?: number }) => !!x.phase && x.phase > CURRENT_PHASE;
/** The modules and parts a brief (or any settings) has on, in the registry order. */
export const chosenModules = (s: Parameters<typeof featureOn>[0]): { m: FeatureModule; parts: FeaturePart[] }[] => {
  const off = featuresOff(s);
  return FEATURE_MODULES.filter(m => !later(m) && featureOn(s, m.id, off))
    .map(m => ({ m, parts: m.parts.filter(p => featureOn(s, partKey(m.id, p.id), off)) }))
    .filter(x => x.parts.length > 0);
};

/* ------------------------------------------------------------------ what each part is (for the master prompt) */

/** Dashboard page names (src/admin/shell/nav.tsx), in English, for the prompt. */
export const PAGE_LABEL: Record<string, string> = {
  enquiries: 'Enquiries', programs: 'Programs & Seminars', 'class-bookings': 'Class Bookings', 'class-schedule': 'Class Schedule',
  students: 'Students', attendance: 'Attendance', teaching: 'Plans & Courses', fees: 'Fees & Packages', 'student-reviews': 'Student Reviews',
  leads: 'Leads', 'service-bookings': 'Service Bookings', clients: 'Clients', quotations: 'Quotations', jobs: 'Active Jobs', invoices: 'Invoices',
  receipts: 'Receipts', renewals: 'Renewals', amc: 'AMC Plans', 'client-reviews': 'Client Reviews', projects: 'Projects', services: 'Services',
  journey: 'Journey & Skills', platforms: 'Platforms', automations: 'Automations', faq: 'FAQ', books: 'Books', lectures: 'Lectures & Talks',
  events: 'Events & Speaking', questions: 'Q&A', campaigns: 'Campaigns', donations: 'Donations', volunteers: 'Volunteers', impact: 'Impact Reports',
  catalog: 'Catalog & Categories', orders: 'Orders', courses: 'Online Courses', blog: 'Blog', media: 'Media Showcase', pages: 'Pages',
  landing: 'Landing Pages', promos: 'Promo Codes', newsletter: 'Newsletter', chats: 'Assistant Chats', team: 'Team Members',
  assignments: 'Assignments', payouts: 'Pay & Payouts', users: 'Users & Roles',
};

export type PartDetail = {
  /** What it stores (through the one storage door, under its own key prefix). */
  data: string;
  /** Public pages, URLs and forms ('' or missing: dashboard only). */
  public?: string[];
  /** Settings tab and what is set there. */
  settings?: string;
  /** Optional integrations; each switches off silently when its keys are missing. */
  integrations?: string[];
};

const EMAIL = 'Email (Resend key; off without it)';
const WA = 'WhatsApp Cloud API (WA_TOKEN, WA_PHONE_ID; off without them)';
const MEET = 'Google Meet or Zoom (OAuth / server-to-server keys; Jitsi link without them)';
const PAY = 'Manual payment (Settings → Payments methods, buyer sends a transaction id, owner verifies); online gateway optional';

/** Every part of shared/features.ts (tests/export.test.ts checks none is missing). */
export const PART_DETAILS: Record<string, PartDetail> = {
  'tutoring.students': { data: 'students/: name, guardian, contact, plan, fee, fee day, class schedule, status, notes', settings: 'Tutoring → enrolment, teacher profile, currency', integrations: [EMAIL, WA] },
  'tutoring.enquiries': { data: 'Enquiries (from trial bookings and the contact form) until they enrol; "Enroll student" turns one into a student', public: ['Contact form and trial booking create enquiries'], integrations: [EMAIL] },
  'tutoring.programs': { data: 'tutoring/: programs and seminars (fee, seats, enrolment window, sessions, meeting link) and registrations with payment state', public: ['/programs and /programs/<slug> (+ .md): list and detail pages', 'Registration form with seats, waitlist and manual payment'], settings: 'Tutoring → program defaults', integrations: [MEET, EMAIL, PAY] },
  'tutoring.certificates': { data: 'Certificates (number CERT-YYYY-NNNN, student, program, issued/revoked)', public: ['/certificates/<number>: public check page'], settings: 'Tutoring → certificates (auto-issue, signature line)' },
  'tutoring.class-bookings': { data: 'bookings/: trial and regular class bookings (time, type, meeting link, payment state)', public: ['Booking flow on the website (#appointment → tutoring card of the chooser)', 'Session types of category "tutoring"'], settings: 'Tutoring → class times & class types (weekly hours, notice, buffer)', integrations: [MEET, EMAIL, WA, PAY] },
  'tutoring.plans': { data: 'Courses and monthly plans (site content)', public: ['/teaching: courses, plans and prices'], settings: 'Tutoring → enrolment notes' },
  'tutoring.fees': { data: 'Monthly dues per student, payments and receipts (receipts through billing)', settings: 'Tutoring → fee rules (due day, grace days, reminders)', integrations: [EMAIL, WA, PAY] },
  'tutoring.schedule': { data: 'Read from students\' class slots and program sessions (no data of its own)' },
  'tutoring.attendance': { data: 'tutoring/: present / absent marks per class and program session, monthly report', settings: 'Tutoring → attendance' },
  'tutoring.student-reviews': { data: 'reviews/: student and parent reviews waiting for approval, approved ones in the site', public: ['Public review form', 'Reviews section on the home page (Review JSON-LD)'], settings: 'Marketing → reviews display' },
  'tutoring.portal': { data: 'A private, revocable link per student', public: ['/portal: private student page (classes, attendance, fees, certificates, courses; noindex, never in sitemap)'], settings: 'Tutoring → student portal' },
  'services.clients': { data: 'billing/clients: people and companies, their contact details and history', settings: 'Documents → your details on documents, currencies, numbering' },
  'services.leads': { data: 'leads/: name, contact, source, interest, status ("Make client" turns one into a client)', public: ['Contact form, offer pop-up and free guide create leads (honeypot + rate limit)'], integrations: [EMAIL, WA] },
  'services.service-bookings': { data: 'bookings/: consultation bookings (category "service")', public: ['Booking flow on the website (#appointment → service card of the chooser)'], settings: 'Services → service hours & session types', integrations: [MEET, EMAIL, WA, PAY] },
  'services.quotations': { data: 'billing/: quotations with lines, taxes, validity; accepted → job', public: ['Private document link: view, accept online, PDF'], settings: 'Documents', integrations: [EMAIL] },
  'services.invoices': { data: 'billing/: invoices, payments and receipts', public: ['Private document link: view, pay by the listed methods, PDF and receipt'], settings: 'Documents, Payments, Reminders', integrations: [EMAIL, PAY] },
  'services.jobs': { data: 'jobs/: work after a quotation is accepted, with stages and notes', settings: 'Services → job stages' },
  'services.renewals': { data: 'Yearly renewals (domain, hosting) that create invoices', settings: 'Reminders', integrations: [EMAIL] },
  'services.amc': { data: 'amc/: maintenance contracts and their monthly work log, billed through invoices', settings: 'Services → AMC defaults' },
  'services.client-reviews': { data: 'reviews/: client reviews waiting for approval', public: ['Public review form', 'Reviews section (Review JSON-LD)'], settings: 'Marketing → reviews display' },
  'knowledge.books': { data: 'Books: title, cover, description, language, where to buy or read', public: ['/books and /books/<slug> (+ .md, Book JSON-LD)'], settings: 'Knowledge' },
  'knowledge.lectures': { data: 'Lectures and talks in series (audio / video link, date, topic)', public: ['/lectures and /lectures/<slug> (+ .md)'], settings: 'Knowledge' },
  'knowledge.events': { data: 'Events (date, place or online link) and invitation requests', public: ['/events (+ .md, Event JSON-LD)', 'Invitation request form'], settings: 'Knowledge', integrations: [EMAIL] },
  'knowledge.qa': { data: 'Questions from people (private until answered) and published answers', public: ['/questions and /questions/<slug> (+ .md, QAPage JSON-LD)', 'Ask-a-question form'], settings: 'Knowledge' },
  'community.campaigns': { data: 'Campaigns: story, goal, dates, photos, status', public: ['/campaigns and /campaigns/<slug> (+ .md), progress per fund, gallery', '/campaigns/<slug>/report: printable impact report'], settings: 'Community' },
  'community.donations': { data: 'Donations checked by the owner, thank-you receipts', public: ['/donate and the donate form on each campaign: manual methods, Bangla QR, online gateway when on', '/donation?t=…: private status and receipt page'], settings: 'Community, Payments', integrations: [EMAIL, PAY] },
  'community.zakat': { data: 'A separate zakat fund kept apart from sadaqah and general gifts', settings: 'Community' },
  'community.donor-list': { data: 'Donors who agreed to be named', public: ['Donor list on the campaign page (only donors who said yes)'] },
  'community.volunteers': { data: 'Volunteer sign-ups and their tasks', public: ['/volunteer: sign-up form'], settings: 'Community' },
  'community.reports': { data: 'Impact reports: collected, spent, people helped, photos', public: ['Impact report on /campaigns/<slug> and /campaigns/<slug>/report'] },
  'community.home': { data: 'None (reads campaigns)', public: ['Home page section: ongoing campaigns and totals'] },
  'store.catalog': { data: 'Catalog items (service / physical / digital, price, category)', public: ['/services price list; shop pages when orders are on'], settings: 'Store' },
  'store.orders': { data: 'Orders with lines, delivery and payment state', public: ['/shop and /shop/<slug> (+ .md, Product JSON-LD)', '/shop/cart, /shop/checkout (manual methods, Bangla QR, cash on delivery, online gateway when on)', '/shop/order/<token>: private order page'], settings: 'Store, Payments', integrations: [EMAIL, WA, PAY] },
  'store.physical': { data: 'Stock flag and delivery need on catalog items' },
  'store.digital': { data: 'Files for digital products (never public; served after payment)' },
  'store.courses': { data: 'Online courses with lessons and enrolments', public: ['/courses and /courses/<slug> (+ .md, Course JSON-LD); only preview lessons play publicly', 'Learning in the student portal (/portal)'], settings: 'Store → online courses', integrations: [PAY] },
  'store.delivery': { data: 'Delivery charges and areas', settings: 'Store → delivery' },
  'store.downloads': { data: 'Signed, expiring download links after payment', public: ['/download/<token>: counted, expiring link per paid order'] },
  'team.members': { data: 'team/: members, roles and contact (private)', settings: 'Team → roles' },
  'team.assignments': { data: 'team/: who does which job, class or event', settings: 'Team → notify on new assignment', integrations: [WA] },
  'team.pay': { data: 'team/: agreements, monthly dues and payouts (costs in Reports)', settings: 'Team → pay' },
  'team.website': { data: 'Public fields of chosen members only', public: ['/team (+ .md) and the home page "My team" section'] },
  'team.logins': { data: 'Staff logins (scrypt hash) and roles; each sees only their own work', settings: 'Users & roles' },
  'portfolio.projects': { data: 'Projects with categories, images, links and case stories (site content)', public: ['/projects (+ .md)', 'Home page projects section'] },
  'portfolio.services-showcase': { data: 'Services cards: title, text, points, booking type, link (site content)', public: ['/services (+ .md, Service JSON-LD)', 'Home page services section and "What are you looking for?" finder'] },
  'portfolio.journey': { data: 'Current focus, timeline and skills (site content)', public: ['Journey & skills section on /about'] },
  'portfolio.platforms': { data: 'Platforms and workflows (site content)', public: ['Platforms section'] },
  'portfolio.automations': { data: 'Automation showcase (site content)', public: ['Automations section on /services'] },
  'portfolio.faq': { data: 'Questions and answers (site content)', public: ['FAQ section (FAQPage JSON-LD)'] },
  'portfolio.cv': { data: 'A CV link or file', public: ['CV / resume link in the header or footer'] },
  'marketing.blog': { data: 'blog/: posts in three languages, categories, drafts', public: ['/blog, /blog/<slug> (+ .md, BlogPosting JSON-LD)', '/rss.xml', 'Home page articles'], settings: 'Marketing → blog categories', integrations: ['Facebook Page sharing (META_PAGE_TOKEN, FB_PAGE_ID; off without them)'] },
  'marketing.media': { data: 'Videos and photos by category (site content, uploaded photos in gallery/)', public: ['/media (+ .md)'] },
  'marketing.pages': { data: 'pages/: the owner\'s own pages and their order in the header and footer menus', public: ['/p/<slug> (+ .md)'] },
  'marketing.landing': { data: 'landing/: campaign pages with their own form and visit counts', public: ['/lp/<slug> (+ .md)'], integrations: ['Tracking tags (optional)'] },
  'marketing.promos': { data: 'Promo codes (percent or amount, limits, dates)', public: ['Code box on booking, invoice and checkout'] },
  'marketing.free-guide': { data: 'The guide file (never public) and the leads it collects', public: ['Free guide form on the home page; the file is sent after the form'], integrations: [EMAIL] },
  'marketing.newsletter': { data: 'Subscribers (double opt-in) and sent issues', public: ['Subscribe form, one-click unsubscribe'], integrations: [EMAIL] },
  'communication.whatsapp-automation': { data: 'private/: WhatsApp templates, message log and inbox', settings: 'Assistant & WhatsApp', integrations: [WA + ' + webhook /api/whatsapp with WA_VERIFY_TOKEN, WA_APP_SECRET (X-Hub-Signature-256 checked)'] },
  'communication.whatsapp-button': { data: 'None (the number comes from the profile)', public: ['Floating WhatsApp button: https://wa.me/<number>?text=…'] },
  'communication.notifications': { data: 'Owner alerts (bell) and which event × channel pairs are off', settings: 'Notifications', integrations: [EMAIL, WA] },
  'communication.assistant': { data: 'Assistant chats (no personal data sent to the AI beyond the visitor\'s own question)', public: ['Chat helper on the website'], settings: 'Assistant & WhatsApp', integrations: ['AI key (ANTHROPIC_API_KEY, OPENAI_API_KEY or GEMINI_API_KEY; off without one)'] },
};

/* ------------------------------------------------------------------ private values and placeholders */

/** Placeholders a template or prompt can hold, and what the new site's owner fills in instead. */
export const PLACEHOLDERS: Record<string, string> = {
  '{{NAME}}': 'Name of the person or organisation (Settings → My profile)',
  '{{EMAIL}}': 'Email address (Settings → My profile → Contact details)',
  '{{EMAIL_LINK}}': 'mailto: link to the email address',
  '{{PHONE}}': 'Phone number (Settings → My profile → Contact details)',
  '{{PHONE_LINK}}': 'tel: link to the phone number',
  '{{WHATSAPP}}': 'WhatsApp number (Settings → My profile)',
  '{{WHATSAPP_LINK}}': 'https://wa.me/<number> link',
  '{{ADDRESS}}': 'Postal address (Settings → My profile)',
  '{{SOCIAL_LINK}}': 'A social profile link (Settings → My profile → Social links)',
  '{{LINK}}': 'A link outside the site (set it again in Settings → Header & footer)',
  '{{PAYMENT_ACCOUNT}}': 'Payment account (Settings → Payments)',
  '{{SECRET}}': 'A key or ID kept in the environment variables or Integrations, never in a template',
  '{{PRIVATE}}': 'Private detail left out',
};
const PLACEHOLDER_RE = /\{\{[A-Z_]{2,24}\}\}/;

export type PrivateValue = { value: string; token: string };

const SOCIAL_KEYS = ['facebook', 'linkedin', 'github', 'youtube', 'instagram', 'twitter', 'website'];
/**
 * This site's private values, longest first: everything a template or prompt must never contain. `extra` adds
 * strings from private documents (integration keys, WhatsApp settings, billing details).
 */
export const privateValues = (site: { settings?: any; appointments?: any; content?: any } | null | undefined, extra: string[] = []): PrivateValue[] => {
  const s = site?.settings || {};
  const out: PrivateValue[] = [];
  const add = (v: unknown, token: string) => {
    if (typeof v !== 'string') return;
    const x = v.trim();
    if (x.length >= 3) out.push({ value: x, token });
    // A phone written with spaces or dashes also hides as its digits alone
    if (token === '{{PHONE}}' || token === '{{WHATSAPP}}' || token === '{{PAYMENT_ACCOUNT}}') { const d = x.replace(/\D/g, ''); if (d.length >= 6) out.push({ value: d, token }); }
  };
  add(s.email, '{{EMAIL}}');
  add(s.phone, '{{PHONE}}');
  add(s.whatsapp, '{{WHATSAPP}}');
  for (const k of ['address', 'addressBn', 'addressAr']) add(s[k], '{{ADDRESS}}');
  for (const k of SOCIAL_KEYS) add(s[k], '{{SOCIAL_LINK}}');
  for (const k of ['profileName', 'brandName']) add(s[k], '{{NAME}}');
  add(s.gaId, '{{SECRET}}');
  for (const v of Object.values(s.tracking || {})) add(v, '{{SECRET}}');
  add(s.seo?.google, '{{SECRET}}'); add(s.seo?.bing, '{{SECRET}}');
  for (const x of [...(Array.isArray(s.callMenu) ? s.callMenu : []), ...(Array.isArray(s.callMenu?.items) ? s.callMenu.items : [])]) add(x?.value, x?.type === 'email' ? '{{EMAIL}}' : '{{PHONE}}');
  for (const m of Array.isArray(site?.appointments?.payment?.methods) ? site!.appointments.payment.methods : []) add(m?.account, '{{PAYMENT_ACCOUNT}}');
  add(s.site?.cvUrl, '{{LINK}}');
  add(site?.content?.teaching?.settings?.profileUrl, '{{LINK}}');
  for (const v of extra) add(v, '{{SECRET}}');
  // Longest first, so "Al Amin Hossain" goes before "Al Amin"
  const seen = new Set<string>();
  return out.filter(x => { const k = x.value.toLowerCase(); if (seen.has(k)) return false; seen.add(k); return true; }).sort((a, b) => b.value.length - a.value.length);
};

/** Every string inside a value (for gathering secrets from private documents). */
export const stringsIn = (v: unknown, out: string[] = [], depth = 0): string[] => {
  if (depth > 8 || out.length > 2000) return out;
  if (typeof v === 'string') { if (v.trim().length >= 6) out.push(v); }
  else if (Array.isArray(v)) v.forEach(x => stringsIn(x, out, depth + 1));
  else if (v && typeof v === 'object') Object.values(v).forEach(x => stringsIn(x, out, depth + 1));
  return out;
};

const escRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const EMAIL_RE = /[^\s@<>"'(),;:]+@[^\s@<>"'(),;:]+\.[a-z]{2,24}/gi;
/** 9 to 15 digits with optional spaces or dashes (phone, WhatsApp, account numbers); dates and versions are shorter. */
const PHONE_RE = /(?<![\w#./-])\+?\d(?:[\s-]?\d){8,14}(?![\w/-])/g;

/** A text with this site's private values and anything shaped like an email or phone number replaced by placeholders. */
export const scrubText = (text: string, priv: PrivateValue[]): string => {
  let t = text;
  // Whole words only (a name "Ali" must not change "quality"); Bangla and Arabic letters count as word letters
  for (const p of priv) t = t.replace(new RegExp(`(?<![\\p{L}\\p{N}_])${escRe(p.value)}(?![\\p{L}\\p{N}_])`, 'giu'), p.token);
  return t.replace(EMAIL_RE, '{{EMAIL}}').replace(PHONE_RE, '{{PHONE}}');
};
/** The same for every string inside a value (keys stay as they are). */
export const scrubDeep = <T>(v: T, priv: PrivateValue[]): T => {
  if (typeof v === 'string') return scrubText(v, priv) as T;
  if (Array.isArray(v)) return v.map(x => scrubDeep(x, priv)) as T;
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, scrubDeep(x, priv)])) as T;
  return v;
};

/** Inside the site ('/about', '#contact') or a placeholder for a link that leads elsewhere. */
export const linkPlaceholder = (href: string): string => {
  const h = href.trim();
  if (/^\/(?!\/)/.test(h) || /^#[\w-]{1,60}$/.test(h) || h === '') return h;
  if (/^tel:/i.test(h)) return '{{PHONE_LINK}}';
  if (/^mailto:/i.test(h)) return '{{EMAIL_LINK}}';
  if (/^https:\/\/(wa\.me|api\.whatsapp\.com|chat\.whatsapp\.com)\//i.test(h)) return '{{WHATSAPP_LINK}}';
  if (/^https:\/\/([a-z0-9-]+\.)*(facebook|fb|instagram|linkedin|youtube|youtu|twitter|x|tiktok|github|t|m)\.(com|me|be|in)\b/i.test(h)) return '{{SOCIAL_LINK}}';
  return '{{LINK}}';
};

/* ------------------------------------------------------------------ the template */

export type TemplateGroup = 'look' | 'layout' | 'features' | 'identity' | 'languages';
export const TEMPLATE_GROUPS: TemplateGroup[] = ['look', 'layout', 'features', 'identity', 'languages'];

export const MOBILE_NAV_KEYS = ['home', 'classes', 'book', 'blog', 'contact', 'services', 'projects', 'media', 'reviews', 'profile', 'whatsapp', 'call'] as const;
export type MobileNavT = { enabled: boolean; items: string[]; desktopButton: boolean };
export type BrandingStyle = { mark: 'photo' | 'logo' | 'initials'; shape: 'circle' | 'rounded' | 'square'; size: number; ring: boolean; status: boolean; showName: boolean };
const DEFAULT_MOBILE: MobileNavT = { enabled: true, items: ['home', 'classes', 'book', 'blog', 'contact'], desktopButton: true };
const DEFAULT_BRANDING: BrandingStyle = { mark: 'photo', shape: 'circle', size: 44, ring: true, status: true, showName: true };

export type TemplateLayout = Pick<SiteLook, 'header' | 'footer' | 'heroButtons' | 'sections' | 'bookingFirst' | 'chooser'> & { mobileNav: MobileNavT; branding: BrandingStyle };

export type SiteTemplate = {
  kind: typeof TEMPLATE_KIND;
  schema: number;
  exportedAt: string;
  platformVersion: string;
  /** What kind of site (preset) the template was made for. */
  preset: BriefPreset;
  identity: Identity;
  features: { off: string[]; v: number };
  languages: { bn: boolean; ar: boolean };
  look: Look;
  layout: TemplateLayout;
  /** Shown for the record; not applied. */
  whatsNew: WhatsNewDisplay;
  agents: AgentSettings;
  legal: { privacy: { custom: Record<'en' | 'bn' | 'ar', boolean>; sections: string[] }; terms: { custom: Record<'en' | 'bn' | 'ar', boolean>; sections: string[] } };
  bookingCategories: { id: BookingCategory; on: boolean }[];
  placeholders: { token: string; fill: string }[];
  sample?: { services: { title: Tri; desc: Tri; points: { en: string[]; bn: string[]; ar: string[] } }[]; faqs: { q: Tri; a: Tri }[] };
};

/** Keys a template may have; any other key is listed as ignored and never applied. */
export const TEMPLATE_KEYS = ['kind', 'schema', 'exportedAt', 'platformVersion', 'preset', 'identity', 'features', 'languages', 'look', 'layout', 'whatsNew', 'agents', 'legal', 'bookingCategories', 'placeholders', 'sample'] as const;
const LAYOUT_KEYS = ['header', 'footer', 'heroButtons', 'sections', 'bookingFirst', 'chooser', 'mobileNav', 'branding'];

const tri3 = (v: any, max = 400): Tri => ({ en: str(v?.en, max), bn: str(v?.bn, max), ar: str(v?.ar, max) });
const bool = (v: unknown, d: boolean) => (typeof v === 'boolean' ? v : d);
const clampN = (v: unknown, lo: number, hi: number, d: number) => { const n = Number(v); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, Math.round(n))) : d; };

export const cleanMobileNav = (n: any): MobileNavT => {
  const items: string[] = (Array.isArray(n?.items) ? n.items : DEFAULT_MOBILE.items).filter((k: unknown): k is string => typeof k === 'string' && (MOBILE_NAV_KEYS as readonly string[]).includes(k));
  const uniq: string[] = [...new Set(items)].slice(0, 5);
  return { enabled: bool(n?.enabled, DEFAULT_MOBILE.enabled), items: uniq.length >= 3 ? uniq : DEFAULT_MOBILE.items, desktopButton: n?.desktopButton !== false };
};
export const cleanBrandingStyle = (b: any): BrandingStyle => ({
  mark: (['photo', 'logo', 'initials'] as const).includes(b?.mark) ? b.mark : DEFAULT_BRANDING.mark,
  shape: (['circle', 'rounded', 'square'] as const).includes(b?.shape) ? b.shape : DEFAULT_BRANDING.shape,
  size: clampN(b?.size, 32, 64, DEFAULT_BRANDING.size),
  ring: bool(b?.ring, DEFAULT_BRANDING.ring), status: bool(b?.status, DEFAULT_BRANDING.status), showName: bool(b?.showName, DEFAULT_BRANDING.showName),
});

const exportLink = (l: MenuLink): MenuLink => (l.kind === 'url' ? { ...l, value: linkPlaceholder(l.value) } : l);
const exportButton = (b: ActionButton): ActionButton => ({ ...b, href: b.href ? linkPlaceholder(b.href) : '' });

/** This site as a template for the brief's client (modules, identity and languages from the brief). */
export const buildTemplate = (
  site: { settings?: any; content?: any; appointments?: any } | null | undefined,
  brief: ClientBrief,
  opts: { version: string; now?: string; priv?: PrivateValue[] },
): SiteTemplate => {
  const s = site?.settings || {};
  const look = siteLookOf(s);
  const client = briefFeatures(brief);
  const legal = (s.legal || {}) as Record<string, Record<string, unknown>>;
  const custom = (k: 'privacy' | 'terms') => ({ en: !!str(legal[k]?.en, 10), bn: !!str(legal[k]?.bn, 10), ar: !!str(legal[k]?.ar, 10) });
  const used = new Set<string>();
  const tpl: SiteTemplate = {
    kind: TEMPLATE_KIND, schema: TEMPLATE_SCHEMA, exportedAt: opts.now || new Date().toISOString(), platformVersion: opts.version,
    preset: brief.preset, identity: brief.identity, features: client.features, languages: { ...brief.langs },
    look: look.look,
    layout: {
      header: { ...look.header, links: look.header.links.map(exportLink), book: exportButton(look.header.book) },
      footer: { ...look.footer, links: look.footer.links.map(exportLink) },
      heroButtons: look.heroButtons.map(exportButton),
      sections: look.sections,
      bookingFirst: look.bookingFirst,
      chooser: look.chooser,
      mobileNav: cleanMobileNav(site?.content?.mobileNav),
      branding: cleanBrandingStyle(site?.content?.branding),
    },
    whatsNew: whatsNewOf(s), agents: agentsOf(s),
    legal: {
      privacy: { custom: custom('privacy'), sections: PRIVACY.map(x => x.h[0]) },
      terms: { custom: custom('terms'), sections: TERMS.map(x => x.h[0]) },
    },
    bookingCategories: (['tutoring', 'service'] as BookingCategory[]).map(id => ({ id, on: featureOn(client, id === 'tutoring' ? 'tutoring.class-bookings' : 'services.service-bookings') })),
    placeholders: [],
  };
  if (brief.sample) {
    const c = site?.content || {};
    const list = (v: any) => ({ en: Array.isArray(v?.en) ? v.en.slice(0, 12).map((x: unknown) => str(x, 200)) : [], bn: Array.isArray(v?.bn) ? v.bn.slice(0, 12).map((x: unknown) => str(x, 200)) : [], ar: Array.isArray(v?.ar) ? v.ar.slice(0, 12).map((x: unknown) => str(x, 200)) : [] });
    tpl.sample = {
      services: (Array.isArray(c.services) ? c.services : []).slice(0, 20).map((x: any) => ({ title: tri3(x?.title, 120), desc: tri3(x?.desc, 600), points: list(x?.points) })),
      faqs: (Array.isArray(c.faqs) ? c.faqs : []).slice(0, 40).map((x: any) => ({ q: tri3(x?.q, 300), a: tri3(x?.a, 1500) })),
    };
  }
  const clean = scrubDeep(tpl, opts.priv || privateValues(site));
  for (const m of JSON.stringify(clean).matchAll(/\{\{[A-Z_]{2,24}\}\}/g)) used.add(m[0]);
  clean.placeholders = [...used].filter(k => PLACEHOLDERS[k]).sort().map(token => ({ token, fill: PLACEHOLDERS[token] }));
  return clean;
};

/* ------------------------------------------------------------------ reading an uploaded template */

export class TemplateError extends Error {
  constructor(message: string, public code: string) { super(message); }
}

export type CleanTemplate = {
  preset: BriefPreset;
  identity?: Identity;
  features?: { off: string[]; v: number };
  languages?: { bn: boolean; ar: boolean };
  look?: Look;
  layout?: TemplateLayout;
  exportedAt: string;
  platformVersion: string;
};

/** Removes placeholders (a link to {{LINK}} is dropped by the normal checks, a label with one goes back to the built-in text). */
const noPlaceholders = (v: unknown): unknown => {
  if (typeof v === 'string') return PLACEHOLDER_RE.test(v) ? '' : v;
  if (Array.isArray(v)) return v.map(noPlaceholders);
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, noPlaceholders(x)]));
  return v;
};
/** Links of an imported template stay inside the site: a phone, email, WhatsApp or outside link belongs to the other site. */
const ownLinksOnly = (h: HeaderSettings | FooterSettings) => h.links.filter(l => l.kind !== 'url' || /^\/(?!\/)|^#/.test(l.value));
const ownButton = (b: ActionButton): ActionButton => (b.action === 'link' && !/^\/(?!\/)|^#/.test(b.href) ? { ...b, action: 'chooser', href: '' } : b);

/**
 * Checks an uploaded template: a plain object of at most TEMPLATE_MAX_BYTES, this kind and schema version. Only the
 * known keys are read (the rest are listed in `ignored`), every value goes through the same checks as a normal save.
 */
export const parseTemplate = (raw: unknown): { template: CleanTemplate; ignored: string[] } => {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new TemplateError('This file is not a site template.', 'bad_template');
  let size = 0;
  try { size = JSON.stringify(raw).length; } catch { throw new TemplateError('This file is not a site template.', 'bad_template'); }
  if (size > TEMPLATE_MAX_BYTES) throw new TemplateError('The template is too large (200 KB at most).', 'too_large');
  const t = raw as Record<string, any>;
  if (t.kind !== TEMPLATE_KIND) throw new TemplateError('This file is not a site template.', 'bad_template');
  if (typeof t.schema !== 'number' || !Number.isInteger(t.schema)) throw new TemplateError('The template has no schema version.', 'bad_schema');
  if (t.schema > TEMPLATE_SCHEMA) throw new TemplateError('This template was made by a newer version of the platform. Update this site first.', 'newer_schema');
  if (t.schema < TEMPLATE_SCHEMA) throw new TemplateError('This template version is not supported any more.', 'old_schema');
  const ignored = Object.keys(t).filter(k => !(TEMPLATE_KEYS as readonly string[]).includes(k)).slice(0, 50);
  const out: CleanTemplate = { preset: PRESET_IDS.has(t.preset) ? t.preset : 'custom', exportedAt: str(t.exportedAt, 40), platformVersion: str(t.platformVersion, 20) };
  if (t.identity !== undefined) {
    if (t.identity === 'person' || t.identity === 'organization') out.identity = t.identity;
    else ignored.push('identity');
  }
  if (t.features !== undefined) {
    if (t.features && typeof t.features === 'object' && Array.isArray(t.features.off)) out.features = { off: cleanFeaturesOff(t.features.off), v: FEATURES_VERSION };
    else ignored.push('features');
  }
  if (t.languages !== undefined) {
    if (t.languages && typeof t.languages === 'object') out.languages = { bn: t.languages.bn !== false, ar: t.languages.ar === true };
    else ignored.push('languages');
  }
  if (t.look !== undefined) {
    const l = t.look;
    if (l && typeof l === 'object' && (PALETTE_IDS as string[]).includes(l.palette) && (THEME_CHOICES as string[]).includes(l.theme) && (BACKGROUNDS as string[]).includes(l.background)) out.look = cleanSiteLook({ look: l }).look;
    else ignored.push('look');
  }
  if (t.layout !== undefined) {
    const y = t.layout;
    if (y && typeof y === 'object' && !Array.isArray(y)) {
      for (const k of Object.keys(y)) if (!LAYOUT_KEYS.includes(k)) ignored.push(`layout.${k}`.slice(0, 60));
      const c = cleanSiteLook(noPlaceholders({ header: y.header, footer: y.footer, heroButtons: y.heroButtons, sections: y.sections, bookingFirst: y.bookingFirst, chooser: y.chooser }));
      out.layout = {
        header: { ...c.header, links: ownLinksOnly(c.header), book: ownButton(c.header.book) },
        footer: { ...c.footer, links: ownLinksOnly(c.footer) },
        heroButtons: c.heroButtons.map(ownButton), sections: c.sections, bookingFirst: c.bookingFirst, chooser: c.chooser,
        mobileNav: cleanMobileNav(y.mobileNav), branding: cleanBrandingStyle(y.branding),
      };
    } else ignored.push('layout');
  }
  if (!out.identity && !out.features && !out.languages && !out.look && !out.layout) throw new TemplateError('The template has nothing to apply.', 'empty_template');
  return { template: out, ignored: [...new Set(ignored)] };
};

/** The groups a checked template can change. */
export const templateGroups = (t: CleanTemplate): TemplateGroup[] => TEMPLATE_GROUPS.filter(g => t[g] !== undefined);

/**
 * The site with the template's chosen groups applied: look, layout (header, footer, hero buttons, home sections,
 * booking chooser, phone bar, logo style), modules, identity and languages. Contact details, keys, the CV link,
 * photos, logo, initials and every piece of content stay as they are.
 */
export const applyTemplate = <D extends { settings: any; content: any }>(doc: D, t: CleanTemplate, groups: TemplateGroup[]): Pick<D, 'settings' | 'content'> => {
  const on = (g: TemplateGroup) => groups.includes(g) && t[g] !== undefined;
  const settings = { ...(doc.settings || {}) };
  let content = doc.content;
  if (on('look') || on('layout')) {
    const cur = siteLookOf(settings);
    const next: SiteLook = { ...cur };
    if (on('look')) next.look = t.look!;
    if (on('layout')) {
      const y = t.layout!;
      Object.assign(next, { header: y.header, footer: y.footer, heroButtons: y.heroButtons, sections: y.sections, bookingFirst: y.bookingFirst, chooser: y.chooser });
    }
    settings.site = next;
  }
  if (on('layout')) {
    const y = t.layout!;
    content = { ...(content || {}), mobileNav: { ...y.mobileNav }, branding: { ...(content?.branding || {}), ...y.branding } };
  }
  if (on('features')) settings.features = { off: [...t.features!.off], v: FEATURES_VERSION };
  if (on('identity')) settings.identity = t.identity;
  if (on('languages')) settings.siteLangs = { ...t.languages };
  return { settings, content };
};

/* ------------------------------------------------------------------ preview */

export type TemplateChange = { group: TemplateGroup; key: string; from: string; to: string };
const list = (v: string[]) => v.join(', ');
const linksOf = (l: MenuLink[]) => list(l.map(x => (x.kind === 'url' ? x.label.en || x.value : x.label.en || x.value)));
const btnOf = (b: ActionButton) => (b.show ? b.action : 'hidden');

/** What applying the chosen groups would change, one line per setting (empty: nothing changes). */
export const diffTemplate = (doc: { settings: any; content: any }, t: CleanTemplate, groups: TemplateGroup[] = TEMPLATE_GROUPS): TemplateChange[] => {
  const out: TemplateChange[] = [];
  const s = doc.settings || {};
  const cur = siteLookOf(s);
  const push = (group: TemplateGroup, key: string, from: string, to: string) => { if (from !== to) out.push({ group, key, from, to }); };
  const on = (g: TemplateGroup) => groups.includes(g) && t[g] !== undefined;
  if (on('look')) {
    const l = t.look!;
    push('look', 'Colours', cur.look.palette === 'custom' ? `${cur.look.custom.primary} / ${cur.look.custom.secondary}` : cur.look.palette, l.palette === 'custom' ? `${l.custom.primary} / ${l.custom.secondary}` : l.palette);
    push('look', 'Theme', cur.look.theme, l.theme);
    push('look', 'Background', cur.look.background, l.background);
  }
  if (on('layout')) {
    const y = t.layout!;
    push('layout', 'Header links', linksOf(cur.header.links), linksOf(y.header.links));
    push('layout', 'Header buttons', list([`book: ${btnOf(cur.header.book)}`, `call: ${cur.header.call.show}`, `WhatsApp: ${cur.header.whatsapp.show}`]), list([`book: ${btnOf(y.header.book)}`, `call: ${y.header.call.show}`, `WhatsApp: ${y.header.whatsapp.show}`]));
    push('layout', 'Footer links', linksOf(cur.footer.links), linksOf(y.footer.links));
    push('layout', 'Hero buttons', list(cur.heroButtons.map(btnOf)), list(y.heroButtons.map(btnOf)));
    const secs = (x: HomeSection[]) => list(x.filter(z => z.on).map(z => z.key));
    push('layout', 'Home sections', secs(cur.sections), secs(y.sections));
    push('layout', 'Booking chooser first', cur.bookingFirst, y.bookingFirst);
    const mn = cleanMobileNav(doc.content?.mobileNav);
    push('layout', 'Phone bottom bar', mn.enabled ? list(mn.items) : 'off', y.mobileNav.enabled ? list(y.mobileNav.items) : 'off');
    const br = cleanBrandingStyle(doc.content?.branding);
    push('layout', 'Logo style', `${br.mark}, ${br.shape}, ${br.size}px`, `${y.branding.mark}, ${y.branding.shape}, ${y.branding.size}px`);
  }
  if (on('features')) {
    const now = { features: s.features, modulesOff: s.modulesOff };
    const next = { features: t.features };
    const keys = FEATURE_MODULES.flatMap(m => (later(m) ? [] : [m.id as string, ...m.parts.filter(p => !later(p)).map(p => partKey(m.id, p.id))]));
    // A module that goes on or off is listed once, not with each of its parts
    const goOn = keys.filter(k => !featureOn(now, k) && featureOn(next, k)).filter((k, _, all) => !k.includes('.') || !all.includes(k.split('.')[0]));
    const goOff = keys.filter(k => featureOn(now, k) && !featureOn(next, k)).filter((k, _, all) => !k.includes('.') || !all.includes(k.split('.')[0]));
    if (goOn.length) out.push({ group: 'features', key: 'Turn on', from: '', to: list(goOn) });
    if (goOff.length) out.push({ group: 'features', key: 'Turn off', from: list(goOff), to: '' });
  }
  if (on('identity')) push('identity', 'Identity', s.identity === 'organization' ? 'organization' : 'person', t.identity!);
  if (on('languages')) {
    const l = siteLangsOf(s);
    const words = (x: { bn: boolean; ar: boolean }) => list(['en', ...(x.bn ? ['bn'] : []), ...(x.ar ? ['ar'] : [])]);
    push('languages', 'Languages', words(l), words(t.languages!));
  }
  return out;
};
