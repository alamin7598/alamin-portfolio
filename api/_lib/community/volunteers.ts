import { HttpError } from '../http.js';
import { getDoc } from '../store.js';
import { loadIntegrations } from '../integrations.js';
import { sendMail } from '../mail.js';
import { ownerAlertOn } from '../notify.js';
import { VOLUNTEER_STATUSES, t3, type Volunteer, type VolunteerTask } from '../../../shared/community.js';
import { CAMPAIGN_ID, P, VOLUNTEER_ID, clean, cleanEmail, cleanPhone, cleanText, langOf, mutate, newId, partOn, rowId, siteCtx, ymd } from './common.js';
import { loadCampaign, loadIndex } from './campaigns.js';

/**
 * Volunteers: the public sign-up form (/volunteer), the dashboard list with statuses (new, active, inactive) and the
 * tasks given to each one per campaign with a date (they also show in Dashboard → Calendar).
 */
type Doc = { volunteers: Volunteer[] };
const MAX = 5000;
const MAX_TASKS = 100;

export const listVolunteers = async (): Promise<Volunteer[]> => (await getDoc<Doc>(P.volunteers))?.data.volunteers || [];
const update = (fn: (list: Volunteer[]) => Volunteer[]) => mutate<Doc>(P.volunteers, () => ({ volunteers: [] }), cur => ({ volunteers: fn(cur.volunteers) }));

const fields = (body: any) => ({
  name: clean(body?.name, 80), phone: cleanPhone(body?.phone), email: cleanEmail(body?.email), area: clean(body?.area, 120),
  skills: clean(body?.skills, 300), availability: clean(body?.availability, 200), message: cleanText(body?.message, 600),
});

const esc = (v: string) => v.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));

/** The website form. One sign-up per phone number (a second one refreshes the first). */
export const signUp = async (body: any, origin: string) => {
  const { settings } = await siteCtx();
  if (!partOn(settings, 'community.volunteers')) throw new HttpError(404, 'Volunteer sign-up is not open.', 'not_found');
  const f = fields(body);
  if (f.name.length < 2) throw new HttpError(400, 'Please enter your name.', 'bad_name');
  if (f.phone.replace(/\D/g, '').length < 6) throw new HttpError(400, 'Please enter your WhatsApp or phone number.', 'bad_phone');
  if (clean(body?.email, 120) && !f.email) throw new HttpError(400, 'Please enter a valid email.', 'bad_email');
  let campaignId = '';
  const slug = clean(body?.campaign, 80).toLowerCase();
  if (slug) {
    const hit = (await loadIndex()).find(c => c.slug === slug && c.status === 'running' && c.volunteers);
    if (!hit) throw new HttpError(409, 'This campaign is not taking volunteers now.', 'closed');
    campaignId = hit.id;
  }
  const now = new Date().toISOString();
  const digits = f.phone.replace(/\D/g, '');
  let existing = false;
  let out: Volunteer | undefined;
  await update(list => {
    const hit = list.find(v => v.phone.replace(/\D/g, '') === digits);
    if (hit) {
      existing = true;
      return list.map(v => (v === hit ? (out = { ...v, ...f, campaignId: campaignId || v.campaignId, status: v.status === 'inactive' ? 'new' : v.status, updatedAt: now }) : v));
    }
    if (list.length >= MAX) throw new HttpError(409, 'Sign-ups are full right now. Please contact us directly.', 'full');
    out = { id: newId('vl'), ...f, campaignId, status: 'new', tasks: [], note: '', source: 'web', lang: langOf(body?.lang), createdAt: now, updatedAt: now };
    return [...list, out];
  });
  // Owner alert by email (Settings → Notifications); the bell shows new sign-ups by itself.
  try {
    const i = await loadIntegrations();
    if (i?.resend?.from && await ownerAlertOn('volunteer', 'email')) {
      const c = campaignId ? await loadCampaign(campaignId) : null;
      const rows = [['Name', f.name], ['Phone', f.phone], ['Email', f.email || '—'], ['Area', f.area || '—'], ['Skills', f.skills || '—'], ['Available', f.availability || '—'], ['Campaign', c ? t3(c.title) : 'Any'], ['Message', f.message || '—']];
      void sendMail(i, String(i.resend.from).replace(/^.*<|>.*$/g, ''), `New volunteer: ${f.name}`,
        `<div style="font-family:Arial,sans-serif;max-width:540px;margin:auto;padding:24px;border:1px solid #e5e7eb;border-radius:12px"><h2 style="margin:0 0 12px">New volunteer sign-up</h2><table style="border-collapse:collapse;width:100%">${rows.map(([k, v]) => `<tr><td style="padding:6px 0;color:#64748b">${esc(k)}</td><td style="padding:6px 0">${esc(v)}</td></tr>`).join('')}</table><p><a href="${esc(origin)}/#admin">Open Volunteers</a></p></div>`);
    }
  } catch { /* optional */ }
  return { volunteer: out!, existing };
};

/* ------------------------------------------------------------------ dashboard */

const find = (list: Volunteer[], id: unknown) => {
  const v = list.find(x => x.id === id);
  if (!v) throw new HttpError(404, 'Volunteer not found', 'not_found');
  return v;
};

/** Add (no id) or edit a volunteer by hand. */
export const saveVolunteer = async (body: any) => {
  const f = fields(body);
  if (f.name.length < 2) throw new HttpError(400, 'Enter the name.', 'bad_name');
  const campaignId = CAMPAIGN_ID.test(String(body?.campaignId || '')) ? String(body.campaignId) : '';
  const status = (VOLUNTEER_STATUSES as readonly string[]).includes(body?.status) ? body.status as Volunteer['status'] : 'active';
  const now = new Date().toISOString();
  let out: Volunteer | undefined;
  await update(list => {
    if (body?.id) {
      if (!VOLUNTEER_ID.test(String(body.id))) throw new HttpError(404, 'Volunteer not found', 'not_found');
      find(list, body.id);
      return list.map(v => (v.id === body.id ? (out = { ...v, ...f, campaignId, status, note: cleanText(body?.note, 1000), updatedAt: now }) : v));
    }
    if (list.length >= MAX) throw new HttpError(409, 'Too many volunteers.', 'too_many');
    out = { id: newId('vl'), ...f, campaignId, status, tasks: [], note: cleanText(body?.note, 1000), source: 'manual', lang: 'en', createdAt: now, updatedAt: now };
    return [...list, out];
  });
  return out!;
};

export const setVolunteerStatus = async (id: unknown, status: unknown) => {
  if (!(VOLUNTEER_STATUSES as readonly string[]).includes(status as string)) throw new HttpError(400, 'Unknown status', 'bad_status');
  let out: Volunteer | undefined;
  await update(list => { find(list, id); return list.map(v => (v.id === id ? (out = { ...v, status: status as Volunteer['status'], updatedAt: new Date().toISOString() }) : v)); });
  return out!;
};

export const deleteVolunteer = async (id: unknown) => {
  await update(list => { find(list, id); return list.filter(v => v.id !== id); });
};

/** Add or change a task (campaign, what, date) of a volunteer. */
export const saveTask = async (volunteerId: unknown, input: any) => {
  const title = clean(input?.title, 160);
  if (title.length < 2) throw new HttpError(400, 'Write the task.', 'bad_task');
  const date = ymd(input?.date);
  if (!date) throw new HttpError(400, 'Choose the date.', 'bad_date');
  const campaignId = CAMPAIGN_ID.test(String(input?.campaignId || '')) ? String(input.campaignId) : '';
  if (campaignId && !(await loadCampaign(campaignId))) throw new HttpError(404, 'Campaign not found', 'not_found');
  const task: VolunteerTask = { id: rowId(input?.id, 't'), campaignId, title, date, done: input?.done === true };
  let out: Volunteer | undefined;
  await update(list => {
    const v = find(list, volunteerId);
    const tasks = v.tasks.some(t => t.id === task.id) ? v.tasks.map(t => (t.id === task.id ? task : t)) : [...v.tasks, task];
    if (tasks.length > MAX_TASKS) throw new HttpError(409, 'Too many tasks for one volunteer.', 'too_many');
    tasks.sort((a, b) => a.date.localeCompare(b.date));
    // Giving a task to someone new makes them active.
    return list.map(x => (x.id === v.id ? (out = { ...x, tasks, status: x.status === 'new' ? 'active' : x.status, updatedAt: new Date().toISOString() }) : x));
  });
  return out!;
};

export const deleteTask = async (volunteerId: unknown, taskId: unknown) => {
  let out: Volunteer | undefined;
  await update(list => {
    const v = find(list, volunteerId);
    if (!v.tasks.some(t => t.id === taskId)) throw new HttpError(404, 'Task not found', 'not_found');
    return list.map(x => (x.id === v.id ? (out = { ...x, tasks: x.tasks.filter(t => t.id !== taskId), updatedAt: new Date().toISOString() }) : x));
  });
  return out!;
};

export const volunteersCsv = (list: Volunteer[], titles: Map<string, string>) => {
  const q = (v: unknown) => { const t = String(v ?? ''); return /[",\n\r]/.test(t) || /^[=+\-@]/.test(t) ? `"${(/^[=+\-@]/.test(t) ? `'${t}` : t).replace(/"/g, '""')}"` : t; };
  const head = ['Name', 'Phone', 'Email', 'Area', 'Skills', 'Availability', 'Campaign', 'Status', 'Signed up', 'Tasks', 'Message', 'Note'];
  const rows = list.map(v => [v.name, v.phone, v.email, v.area, v.skills, v.availability, v.campaignId ? titles.get(v.campaignId) || '' : '', v.status, v.createdAt.slice(0, 10),
    v.tasks.map(t => `${t.date} ${t.title}${t.done ? ' (done)' : ''}`).join('; '), v.message, v.note]);
  return '﻿' + [head, ...rows].map(r => r.map(q).join(',')).join('\r\n') + '\r\n';
};
