import { createHash, randomBytes } from 'node:crypto';
import { getDoc } from '../store.js';
import { HttpError } from '../http.js';
import { loadSettings } from '../booking.js';
import { loadConfig } from '../billing.js';
import { loadIntegrations } from '../integrations.js';
import { gatewayOn } from '../gateway.js';
import { featureOn } from '../../../shared/features.js';
import { bookingMethod } from '../../../shared/appointments.js';
import { labelRows } from '../../../shared/billing.js';
import { cleanPortalConfig, type PayInfo, type PortalConfig } from '../../../shared/portal.js';
import { mutate } from '../tutoring/common.js';

/**
 * Storage of the student portal and online courses. Everything is under 'portal/' and 'courses/' (both in the full
 * backup, api/_lib/backup.ts):
 *   portal/settings.json             what the portal shows, link validity, email codes; course options
 *   portal/access.json               each student's portal links (hashed), session epoch and revocation
 *   portal/codes.json                one-time email sign-in codes (hashed, short-lived)
 *   portal/claims.json               "I have paid" for monthly fees, waiting for the owner
 *   courses/index.json               course summaries
 *   courses/items/<id>.json          a course with its sections and lessons
 *   courses/enrolments/<id>.json     a course's enrolments with each learner's progress
 */
export const PP = {
  settings: 'portal/settings.json',
  access: 'portal/access.json',
  codes: 'portal/codes.json',
  claims: 'portal/claims.json',
  courseIndex: 'courses/index.json',
  course: (id: string) => `courses/items/${id}.json`,
  enrolments: (courseId: string) => `courses/enrolments/${courseId}.json`,
};

export const sha = (v: string) => createHash('sha256').update(v).digest('hex');
export const secret = (bytes = 24) => randomBytes(bytes).toString('base64url');
export const hexId = (prefix: string, bytes = 6) => `${prefix}_${randomBytes(bytes).toString('hex')}`;

export const portalOn = (settings: unknown) => featureOn(settings as any, 'tutoring.portal');
export const coursesOn = (settings: unknown) => featureOn(settings as any, 'store.courses');
/** The portal exists while either part is on: tutoring.portal (classes, fees …) or store.courses (learning). */
export const anyPortal = (settings: unknown) => portalOn(settings) || coursesOn(settings);

export const loadPortalConfig = async (): Promise<PortalConfig> => cleanPortalConfig((await getDoc(PP.settings))?.data);
/** Saves one half (portal or courses) and keeps the other as stored. */
export const savePortalConfig = async (part: 'portal' | 'courses', input: unknown): Promise<PortalConfig> =>
  mutate<PortalConfig>(PP.settings, () => cleanPortalConfig({}), cur => cleanPortalConfig({ ...cur, [part]: input }));

/** Is sending email set up (Settings → Integrations)? */
export const mailReady = async () => { const i = await loadIntegrations(); return !!(i.resend?.apiKey && i.resend.from); };

/**
 * What a payer sees: the payment methods from Settings → Payments, billing's Bangla QR and bank details (the same ones
 * invoices show), and whether "Pay online" is offered as well (only when a gateway is set up; never instead).
 */
export const payInfo = async (settings: unknown): Promise<PayInfo> => {
  const [s, cfg] = await Promise.all([loadSettings().catch(() => null), loadConfig().catch(() => null)]);
  const methods = (s?.payment.methods || []).filter(bookingMethod).map(m => ({ id: m.id, label: m.label, account: m.account, instructions: m.instructions?.en || '' }));
  const q = cfg?.qrs?.[0];
  const bank = labelRows(cfg?.bankDetails).filter(r => !methods.some(m => m.account === r.v));
  return { methods, qr: q?.image ? { label: q.label || 'Bangla QR', image: q.image, caption: q.caption || '' } : null, bank, online: gatewayOn(settings) };
};
/** The ways a payer may say they paid ("I have paid" form): the methods, the QR and a bank transfer. */
export const payChoices = (p: PayInfo) => [
  ...p.methods.map(m => ({ id: m.id, label: m.label })),
  ...(p.qr ? [{ id: 'qr', label: p.qr.label }] : []),
  ...(p.bank.length ? [{ id: 'bank', label: 'Bank transfer' }] : []),
];
export const payChoice = (p: PayInfo, id: unknown) => {
  const hit = payChoices(p).find(c => c.id === id);
  if (!hit) throw new HttpError(400, 'Choose how you paid.', 'bad_method');
  return hit;
};

/** HTML-escape (emails and pages). */
export const esc = (v: unknown) => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
/** The owner's address for alerts (the sender address of the site's email). */
export const ownerAddress = async () => { const i = await loadIntegrations(); return i.resend?.from ? i.resend.from.replace(/^.*<|>.*$/g, '') : ''; };
