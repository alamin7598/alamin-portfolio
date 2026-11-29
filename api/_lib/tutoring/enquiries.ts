import { HttpError } from '../http.js';
import { getDoc } from '../store.js';
import { addFromTrial, listStudents, saveStudent, updateStudents } from '../students.js';
import { queueWhatsApp } from '../whatsapp.js';
import type { Booking, Student } from '../../../shared/appointments.js';
import { ENQUIRY_SOURCES, ENQUIRY_STATUSES, cleanSchedule, isYmd, studentState, type Enquiry, type EnquirySource } from '../../../shared/tutoring.js';
import { P, clean, cleanEmail, cleanPhone, isoOrEmpty, mutate, newId, partOn, siteCtx } from './common.js';
import { loadTutoringSettings } from './common.js';

/**
 * Enquiries → Students (Tutoring): someone who booked a trial class, registered for a program or asked about classes,
 * and is not enrolled yet. "Enroll student" turns one into a student, keeping everything known about them.
 */
type Doc = { enquiries: Enquiry[] };
const MAX = 3000;

export const listEnquiries = async (): Promise<Enquiry[]> => (await getDoc<Doc>(P.enquiries))?.data.enquiries || [];
const update = (fn: (list: Enquiry[]) => Enquiry[]) =>
  mutate<Doc>(P.enquiries, () => ({ enquiries: [] }), cur => ({ enquiries: fn(cur.enquiries).sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, MAX) }));

/**
 * Adds an enquiry, or refreshes an open one from the same person (same email, else same phone) instead of making a
 * duplicate. Returns the enquiry.
 */
export const upsertEnquiry = async (input: Omit<Enquiry, 'id' | 'createdAt' | 'updatedAt' | 'status' | 'studentId' | 'notes' | 'guardian'> & { notes?: string; guardian?: string }): Promise<Enquiry> => {
  let out: Enquiry | undefined;
  const now = new Date().toISOString();
  await update(list => {
    const digits = input.phone.replace(/\D/g, '');
    const hit = list.find(e => e.status !== 'enrolled' && e.status !== 'not_interested' && ((input.email && e.email === input.email) || (!input.email && digits.length >= 6 && e.phone.replace(/\D/g, '') === digits)));
    if (hit) {
      out = {
        ...hit, phone: hit.phone || input.phone, email: hit.email || input.email, guardian: hit.guardian || input.guardian || '',
        source: input.source, sourceRef: input.sourceRef, sourceTitle: input.sourceTitle, plan: input.plan || hit.plan, trialAt: input.trialAt || hit.trialAt,
        notes: [hit.notes, input.notes].filter(Boolean).join('\n').slice(0, 2000), status: hit.status === 'contacted' || hit.status === 'trial_done' ? hit.status : 'new', updatedAt: now,
      };
      return list.map(e => (e.id === hit.id ? out! : e));
    }
    out = { id: newId('eq'), status: 'new', studentId: '', notes: '', guardian: '', ...input, createdAt: now, updatedAt: now };
    return [out, ...list];
  });
  queueWhatsApp('owner_new_enquiry', { values: [out!.name, out!.sourceTitle || out!.source, out!.phone || '—', out!.email || '—'] });
  return out!;
};

/**
 * A trial-class booking (api/_lib/booking.ts): an enquiry when Enquiries is on. Someone who is already a student is
 * not made an enquiry again: their student record gets the trial time. With Enquiries off, the old behaviour
 * (they are added to Students) stays.
 */
export const enquiryFromTrial = async (b: Booking) => {
  const { settings } = await siteCtx();
  if (!partOn(settings, 'tutoring.enquiries')) return addFromTrial(b);
  const students = await listStudents();
  const st = b.email ? students.find(s => s.email === b.email && studentState(s) !== 'left') : undefined;
  if (st) {
    await updateStudents(list => list.map(s => (s.id === st.id ? { ...s, bookingId: b.id, trialAt: b.start, phone: s.phone || b.phone, updatedAt: new Date().toISOString() } : s)));
    return;
  }
  await upsertEnquiry({ name: b.name, email: b.email, phone: b.phone, source: 'trial', sourceRef: b.id, sourceTitle: b.typeTitle.en, plan: b.plan || '', trialAt: b.start, notes: b.notes });
};

/** Dashboard: add or edit an enquiry by hand (source "contact" when new). */
export const saveEnquiry = async (input: any): Promise<Enquiry> => {
  const name = clean(input?.name, 80);
  if (name.length < 2) throw new HttpError(400, 'Enter the name.', 'bad_name');
  const now = new Date().toISOString();
  let out: Enquiry | undefined;
  await update(list => {
    const prev = input?.id ? list.find(e => e.id === input.id) : undefined;
    if (input?.id && !prev) throw new HttpError(404, 'Enquiry not found', 'not_found');
    const status = ENQUIRY_STATUSES.includes(input?.status) ? input.status : prev?.status || 'new';
    if (status === 'enrolled' && !prev?.studentId) throw new HttpError(400, 'Use “Enroll student” to enrol.', 'use_enroll');
    out = {
      id: prev?.id || newId('eq'), name, email: cleanEmail(input?.email), phone: cleanPhone(input?.phone), guardian: clean(input?.guardian, 80),
      source: prev?.source || (ENQUIRY_SOURCES.includes(input?.source) ? input.source as EnquirySource : 'contact'),
      sourceRef: prev?.sourceRef || '', sourceTitle: prev ? prev.sourceTitle : clean(input?.sourceTitle, 120),
      status, plan: clean(input?.plan, 60), trialAt: isoOrEmpty(input?.trialAt) || prev?.trialAt || '', notes: clean(input?.notes, 2000).slice(0, 2000),
      studentId: prev?.studentId || '', createdAt: prev?.createdAt || now, updatedAt: now,
    };
    return prev ? list.map(e => (e.id === prev.id ? out! : e)) : [out, ...list];
  });
  return out!;
};

export const setEnquiryStatus = async (id: string, status: unknown) => {
  if (!ENQUIRY_STATUSES.includes(status as any) || status === 'enrolled') throw new HttpError(400, 'Unknown status', 'bad_status');
  let out: Enquiry | undefined;
  await update(list => list.map(e => (e.id === id ? (out = { ...e, status: status as Enquiry['status'], updatedAt: new Date().toISOString() }) : e)));
  if (!out) throw new HttpError(404, 'Enquiry not found', 'not_found');
  return out;
};

export const deleteEnquiry = (id: string) => update(list => list.filter(e => e.id !== id));

/**
 * "Enroll student": creates the student from the enquiry (name, contacts, guardian, plan, trial, notes) with the
 * plan, fee, start date and fee day given, then marks the enquiry enrolled. Enrolling twice is refused.
 */
export const enrollEnquiry = async (id: string, input: any): Promise<{ enquiry: Enquiry; student: Student }> => {
  const cfg = await loadTutoringSettings();
  const { today } = await siteCtx();
  const e = (await listEnquiries()).find(x => x.id === id);
  if (!e) throw new HttpError(404, 'Enquiry not found', 'not_found');
  if (e.studentId) throw new HttpError(409, 'Already enrolled.', 'enrolled');
  const start = isYmd(input?.startDate) ? input.startDate : today;
  // Claim the enquiry first (compare-and-set), so a double click cannot make two students.
  const claim = newId('claim');
  await update(list => list.map(x => {
    if (x.id !== id) return x;
    if (x.studentId) throw new HttpError(409, 'Already enrolled.', 'enrolled');
    return { ...x, studentId: claim };
  }));
  try {
    const student = await saveStudent({
      name: e.name, email: e.email, phone: e.phone, guardian: e.guardian, plan: clean(input?.plan, 60) || e.plan, status: 'active', source: 'enquiry',
      bookingId: e.source === 'trial' ? e.sourceRef : '', trialAt: e.trialAt, startedAt: `${start}T00:00:00.000Z`,
      notes: [e.notes, e.sourceTitle ? `Came from: ${e.sourceTitle}` : ''].filter(Boolean).join('\n'),
      fee: Math.max(0, Math.round(Number(input?.fee) || 0)), currency: /^[A-Z]{3}$/.test(input?.currency || '') ? input.currency : cfg.currency,
      feeDay: Number(input?.feeDay) || cfg.feeDay, feesFrom: start.slice(0, 7), enquiryId: e.id,
      ...(input?.schedule ? { schedule: cleanSchedule(input.schedule) } : {}),
    }, today);
    let enquiry: Enquiry | undefined;
    await update(list => list.map(x => (x.id === id ? (enquiry = { ...x, studentId: student.id, status: 'enrolled', updatedAt: new Date().toISOString() }) : x)));
    return { enquiry: enquiry!, student };
  } catch (err) {
    await update(list => list.map(x => (x.id === id && x.studentId === claim ? { ...x, studentId: '' } : x))).catch(() => undefined);
    throw err;
  }
};

/** Older admissions rows ('new', 'trial_done' students) move to Enquiries, keeping what was known. */
export const studentToEnquiry = async (studentId: string): Promise<Enquiry> => {
  const st = (await listStudents()).find(s => s.id === studentId);
  if (!st) throw new HttpError(404, 'Student not found', 'not_found');
  if (studentState(st) !== 'prospect') throw new HttpError(409, 'Only students not enrolled yet can move to Enquiries.', 'enrolled');
  const now = new Date().toISOString();
  const enquiry: Enquiry = {
    id: newId('eq'), name: st.name, email: st.email, phone: st.phone, guardian: st.guardian || '', source: st.source === 'trial' ? 'trial' : 'contact',
    sourceRef: st.bookingId, sourceTitle: st.source === 'trial' ? 'Free trial class' : '', status: st.status === 'trial_done' ? 'trial_done' : 'new',
    plan: st.plan, trialAt: st.trialAt, notes: st.notes, studentId: '', createdAt: st.createdAt || now, updatedAt: now,
  };
  await update(list => [enquiry, ...list]);
  await updateStudents(list => list.filter(s => s.id !== studentId));
  return enquiry;
};
