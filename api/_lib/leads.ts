import { randomBytes } from 'node:crypto';
import { ConflictError, createDoc, getDoc, getDocForUpdate, putDoc } from './store.js';
import { HttpError } from './http.js';
import { loadIntegrations } from './integrations.js';
import { sendMail } from './mail.js';
import { queueWhatsApp } from './whatsapp.js';
import { ownerAlertOn } from './notify.js';
import type { LeadRow } from '../../shared/services.js';

/**
 * Leads: people who downloaded the free guide, sent a landing page form, or were added by hand (contact form, a
 * service booking). One small document, updated with ETag checks so no row is ever lost. Status, notes, source and
 * the client made from a lead are set in the dashboard (Services → Leads, api/_lib/services.ts).
 */
export type Lead = LeadRow;
const INDEX = 'leads/index.json';
const MAX = 5000;
type Index = { leads: Lead[] };

const clean = (v: unknown, max: number) => String(v ?? '').replace(/[\u0000-\u001F\u007F]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/** Validate the public form. Returns null for bots (hidden field filled). */
export const parseLead = (body: any) => {
  if (String(body?.website || '').trim()) return null;
  const name = clean(body?.name, 80);
  const email = clean(body?.email, 120).toLowerCase();
  const whatsapp = clean(body?.whatsapp, 24).replace(/[^\d+]/g, '');
  const lang = body?.lang === 'bn' || body?.lang === 'ar' ? body.lang : 'en';
  if (name.length < 2) throw new HttpError(400, 'Please enter your name.', 'bad_name');
  if (!EMAIL.test(email)) throw new HttpError(400, 'Please enter a valid email address.', 'bad_email');
  if (whatsapp.replace(/\D/g, '').length < 8) throw new HttpError(400, 'Please enter your WhatsApp number.', 'bad_whatsapp');
  if (body?.consent !== true) throw new HttpError(400, 'Please agree to be contacted.', 'no_consent');
  return { name, email, whatsapp, lang };
};

const update = async (fn: (list: Lead[]) => Lead[]) => {
  for (let attempt = 0; attempt < 8; attempt++) {
    const cur = await getDocForUpdate<Index>(INDEX);
    const leads = fn(cur?.data.leads || []).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    try {
      if (cur) await putDoc(INDEX, { leads }, { ifMatch: cur.etag });
      else await createDoc(INDEX, { leads });
      return leads;
    } catch (e) {
      if (e instanceof ConflictError) { await new Promise(r => setTimeout(r, 40 + Math.random() * 120)); continue; }
      throw e;
    }
  }
  throw new HttpError(409, 'Busy, please try again.', 'busy');
};

const esc = (s: string) => s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));

/** Save (same email again = the existing row is refreshed, not duplicated) and tell the owner by email when set up. */
export const addLead = async (l: { name: string; email: string; whatsapp: string; lang: string }, guide: string, origin: string, source: 'guide' | 'landing' = /^Landing page:/i.test(guide) ? 'landing' : 'guide') => {
  const now = new Date().toISOString();
  let repeat = false;
  await update(list => {
    const old = list.find(x => x.email === l.email);
    repeat = !!old;
    // A repeat only counts: the name and WhatsApp number first given are kept (a form post cannot overwrite them).
    if (old) return list.map(x => (x === old ? { ...x, guide, createdAt: now, count: (x.count || 1) + 1 } : x));
    // A full list never drops older leads to make room (a flood of fake posts must not push real ones out).
    if (list.length >= MAX) throw new HttpError(503, 'Not available right now. Please try again later.', 'leads_full');
    return [{ id: randomBytes(9).toString('hex'), ...l, guide, createdAt: now, count: 1, status: 'new', source }, ...list];
  });
  if (!repeat) {
    queueWhatsApp('owner_new_lead', { values: [l.name, guide, l.whatsapp, l.email] });
    const i = await loadIntegrations().catch(() => null);
    if (i?.resend?.from && await ownerAlertOn('lead', 'email')) void sendMail(i, i.resend.from.replace(/^.*<|>.*$/g, ''), `New guide download: ${l.name}`,
      `<div style="font-family:Arial,sans-serif;max-width:520px;margin:auto;padding:24px"><h2>New free-guide download</h2>
<p><b>${esc(l.name)}</b> &lt;${esc(l.email)}&gt; · WhatsApp ${esc(l.whatsapp)}</p><p>Guide: ${esc(guide)}</p>
<p><a href="${esc(origin)}/#admin">Open the dashboard</a></p></div>`);
  }
};

export const listLeads = async (): Promise<Lead[]> => (await getDoc<Index>(INDEX))?.data.leads || [];
export const deleteLead = async (id: string) => { await update(list => list.filter(x => x.id !== id)); };
/** Change one lead with compare-and-set (`fn` gets a copy; return it changed). Returns the saved lead. */
export const patchLead = async (id: string, fn: (l: Lead) => Lead): Promise<Lead> => {
  let saved: Lead | null = null;
  await update(list => list.map(x => (x.id === id ? (saved = fn({ ...x })) : x)));
  if (!saved) throw new HttpError(404, 'Lead not found', 'not_found');
  return saved;
};
/** A lead added in the dashboard (a contact form message, a call, a service booking). */
export const insertLead = async (l: Omit<Lead, 'id' | 'createdAt' | 'count'>): Promise<Lead> => {
  const row: Lead = { ...l, id: randomBytes(9).toString('hex'), createdAt: new Date().toISOString(), count: 1 };
  await update(list => {
    if (list.length >= MAX) throw new HttpError(503, 'The lead list is full. Delete old leads first.', 'leads_full');
    return [row, ...list];
  });
  return row;
};
