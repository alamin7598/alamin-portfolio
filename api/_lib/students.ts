import { randomBytes } from 'node:crypto';
import { ConflictError, createDoc, getDoc, getDocForUpdate, putDoc } from './store.js';
import { HttpError } from './http.js';
import type { Booking, Student, StudentStatus } from '../../shared/appointments.js';
import { cleanSchedule, isYm, isYmd, nextPauses } from '../../shared/tutoring.js';

/** Students list (Tutoring → Students): one small document, updated with ETag checks so concurrent writes never drop a row. */
const INDEX = 'students/index.json';
type Index = { students: Student[] };
/** Statuses a save may set. The admissions values ('new', 'trial_done') are kept on older rows but never set again. */
const STATUSES: StudentStatus[] = ['active', 'paused', 'left', 'enrolled', 'dropped', 'new', 'trial_done'];

const clean = (v: unknown, max: number) => String(v ?? '').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').trim().slice(0, max);
const iso = (v: unknown) => (Date.parse(String(v || '')) ? new Date(String(v)).toISOString() : '');
const int = (v: unknown, lo: number, hi: number) => { const n = Number(v); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, Math.round(n))) : undefined; };

export const listStudents = async (): Promise<Student[]> => (await getDoc<Index>(INDEX))?.data.students || [];
export const getStudent = async (id: string) => (await listStudents()).find(s => s.id === id) || null;

export const updateStudents = async (fn: (list: Student[]) => Student[]) => {
  for (let attempt = 0; attempt < 8; attempt++) {
    const cur = await getDocForUpdate<Index>(INDEX);
    const students = fn(cur?.data.students || []).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    try {
      if (cur) await putDoc(INDEX, { students }, { ifMatch: cur.etag });
      else await createDoc(INDEX, { students });
      return students;
    } catch (e) {
      if (e instanceof ConflictError) { await new Promise(r => setTimeout(r, 40 + Math.random() * 120)); continue; }
      throw e;
    }
  }
  throw new HttpError(409, 'Busy, please try again.', 'busy');
};

/**
 * The old behaviour, kept for sites with Enquiries switched off: a trial booking adds the guest (or refreshes them,
 * matched by email) to the students list. With Enquiries on, a trial creates an enquiry instead (api/_lib/tutoring/enquiries.ts).
 */
export const addFromTrial = (b: Booking) => updateStudents(list => {
  const now = new Date().toISOString();
  const hit = list.find(s => s.email && s.email === b.email);
  if (hit) return list.map(s => (s === hit ? { ...s, phone: s.phone || b.phone, plan: b.plan || s.plan, bookingId: b.id, trialAt: b.start, updatedAt: now } : s));
  return [...list, {
    id: 'st_' + randomBytes(6).toString('hex'), name: b.name, email: b.email, phone: b.phone, plan: b.plan || '',
    status: 'new', source: 'trial', bookingId: b.id, trialAt: b.start, startedAt: '', notes: b.notes, createdAt: now, updatedAt: now,
  }];
});

/** The fields a save may carry, checked. `prev` fills anything not sent. */
const build = (input: any, prev: Student | undefined, today: string): Student => {
  const now = new Date().toISOString();
  const name = clean(input?.name, 80);
  if (name.length < 2) throw new HttpError(400, 'Enter the student’s name.', 'bad_name');
  const status: StudentStatus = STATUSES.includes(input?.status) ? input.status : prev?.status || 'active';
  const has = (k: string) => input && Object.prototype.hasOwnProperty.call(input, k);
  const fee = has('fee') ? int(input.fee, 0, 1e12) ?? 0 : prev?.fee;
  const feeDay = has('feeDay') ? int(input.feeDay, 1, 28) : prev?.feeDay;
  const schedule = has('schedule') ? cleanSchedule(input.schedule) : prev?.schedule;
  const since = prev && prev.status === status ? prev.statusSince || ''
    : isYmd(input?.statusSince) && input.statusSince !== prev?.statusSince ? input.statusSince : today;
  const pauses = prev && prev.status !== status ? nextPauses(prev, status, since) : prev?.pauses;
  return {
    id: prev?.id || 'st_' + randomBytes(6).toString('hex'),
    name,
    email: clean(input?.email, 120).toLowerCase(),
    phone: clean(input?.phone, 30),
    plan: clean(input?.plan, 60),
    status,
    source: prev?.source || (['enquiry', 'program', 'trial', 'course'].includes(input?.source) ? input.source : 'manual'),
    bookingId: prev?.bookingId || clean(input?.bookingId, 40),
    trialAt: iso(input?.trialAt) || prev?.trialAt || '',
    startedAt: iso(input?.startedAt),
    notes: clean(input?.notes, 2000),
    createdAt: prev?.createdAt || now,
    updatedAt: now,
    ...(has('guardian') || prev?.guardian ? { guardian: clean(has('guardian') ? input.guardian : prev?.guardian, 80) } : {}),
    ...(fee ? { fee } : {}),
    ...((has('currency') ? /^[A-Z]{3}$/.test(input.currency) : prev?.currency) ? { currency: has('currency') ? input.currency : prev!.currency } : {}),
    ...(feeDay ? { feeDay } : {}),
    ...((has('feesFrom') ? isYm(input.feesFrom) : prev?.feesFrom) ? { feesFrom: has('feesFrom') ? input.feesFrom : prev!.feesFrom } : {}),
    // The day the status changed: fees stop from that month while paused or after leaving. The form sends the
    // student back as loaded, so its old statusSince is not a new date: only a different, valid one is taken.
    statusSince: since,
    // Pauses that ended stay on record, so their months never come back as unpaid fees (shared/tutoring.ts nextPauses)
    ...(pauses ? { pauses } : {}),
    ...(schedule ? { schedule } : {}),
    ...(prev?.enquiryId || input?.enquiryId ? { enquiryId: prev?.enquiryId || clean(input.enquiryId, 40) } : {}),
    ...(prev?.billingClientId ? { billingClientId: prev.billingClientId } : {}),
  };
};

export const saveStudent = async (input: any, today = new Date().toISOString().slice(0, 10)): Promise<Student> => {
  let saved: Student | undefined;
  await updateStudents(list => {
    const prev = input?.id ? list.find(s => s.id === input.id) : undefined;
    if (input?.id && !prev) throw new HttpError(404, 'Student not found', 'not_found');
    saved = build(input, prev, today);
    return [...list.filter(s => s.id !== saved!.id), saved];
  });
  return saved!;
};

/** Changes stored fields the dashboard form does not send (billing client id). */
export const patchStudent = async (id: string, patch: Partial<Student>) => {
  let out: Student | undefined;
  await updateStudents(list => list.map(s => (s.id === id ? (out = { ...s, ...patch, updatedAt: new Date().toISOString() }) : s)));
  if (!out) throw new HttpError(404, 'Student not found', 'not_found');
  return out;
};

export const deleteStudent = (id: string) => updateStudents(list => list.filter(s => s.id !== id));
