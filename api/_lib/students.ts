import { randomBytes } from 'node:crypto';
import { ConflictError, createDoc, getDoc, getDocForUpdate, putDoc } from './store.js';
import { HttpError } from './http.js';
import type { Booking, Student, StudentStatus } from '../../shared/appointments.js';

/** Admissions list: one small document, updated with ETag checks so concurrent writes never drop a row. */
const INDEX = 'students/index.json';
type Index = { students: Student[] };
const STATUSES: StudentStatus[] = ['new', 'trial_done', 'enrolled', 'dropped'];

const clean = (v: unknown, max: number) => String(v ?? '').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').trim().slice(0, max);
const iso = (v: unknown) => (Date.parse(String(v || '')) ? new Date(String(v)).toISOString() : '');

export const listStudents = async (): Promise<Student[]> => (await getDoc<Index>(INDEX))?.data.students || [];

const update = async (fn: (list: Student[]) => Student[]) => {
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

/** A trial booking adds the guest (or refreshes them, matched by email) as a new student. */
export const addFromTrial = (b: Booking) => update(list => {
  const now = new Date().toISOString();
  const hit = list.find(s => s.email && s.email === b.email);
  if (hit) return list.map(s => (s === hit ? { ...s, phone: s.phone || b.phone, plan: b.plan || s.plan, bookingId: b.id, trialAt: b.start, updatedAt: now } : s));
  return [...list, {
    id: 'st_' + randomBytes(6).toString('hex'), name: b.name, email: b.email, phone: b.phone, plan: b.plan || '',
    status: 'new', source: 'trial', bookingId: b.id, trialAt: b.start, startedAt: '', notes: b.notes, createdAt: now, updatedAt: now,
  }];
});

export const saveStudent = async (input: any): Promise<Student> => {
  const now = new Date().toISOString();
  const name = clean(input?.name, 80);
  if (name.length < 2) throw new HttpError(400, 'Enter the student’s name.', 'bad_name');
  let saved: Student | undefined;
  await update(list => {
    const prev = input?.id ? list.find(s => s.id === input.id) : undefined;
    if (input?.id && !prev) throw new HttpError(404, 'Student not found', 'not_found');
    saved = {
      id: prev?.id || 'st_' + randomBytes(6).toString('hex'),
      name,
      email: clean(input?.email, 120).toLowerCase(),
      phone: clean(input?.phone, 30),
      plan: clean(input?.plan, 60),
      status: STATUSES.includes(input?.status) ? input.status : prev?.status || 'new',
      source: prev?.source || 'manual',
      bookingId: prev?.bookingId || '',
      trialAt: iso(input?.trialAt) || prev?.trialAt || '',
      startedAt: iso(input?.startedAt),
      notes: clean(input?.notes, 2000),
      createdAt: prev?.createdAt || now,
      updatedAt: now,
    };
    return [...list.filter(s => s.id !== saved!.id), saved];
  });
  return saved!;
};

export const deleteStudent = (id: string) => update(list => list.filter(s => s.id !== id));
