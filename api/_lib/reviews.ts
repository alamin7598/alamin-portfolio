import { randomBytes } from 'node:crypto';
import { HttpError } from './http.js';
import { createDoc, deleteDoc, getDoc, listDocs, putDoc } from './store.js';
import {
  REVIEW_LIMITS, REVIEW_ROLES, REVIEW_SERVICES, ROLE_LABEL, reviewAudience, type PendingReview, type ReviewRole, type ReviewService,
} from '../../shared/reviews.js';

const DIR = 'reviews/pending/';
const MAX_PENDING = 200;
const pathOf = (id: string) => `${DIR}${id}.json`;
const validId = (id: string) => /^[a-f0-9]{24}$/.test(id);

/** Collapse whitespace and strip control characters; keep line breaks in the review text. */
const clean = (v: unknown, max: number, keepLines = false) => {
  let t = String(v ?? '').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '');
  t = keepLines ? t.replace(/\r\n?/g, '\n').replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n') : t.replace(/\s+/g, ' ');
  return t.trim().slice(0, max);
};

/** Validate a submission from the public form. Returns null for bot submissions (honeypot filled). */
export const parseSubmission = (body: any): Omit<PendingReview, 'id' | 'createdAt'> | null => {
  if (String(body?.website || '').trim()) return null;
  const name = clean(body?.name, REVIEW_LIMITS.name);
  const text = clean(body?.text, REVIEW_LIMITS.text, true);
  const rating = Number(body?.rating);
  const role = (REVIEW_ROLES as readonly string[]).includes(body?.role) ? (body.role as ReviewRole) : 'client';
  const service = (REVIEW_SERVICES as readonly string[]).includes(body?.service) ? (body.service as ReviewService) : '';
  const lang = body?.lang === 'bn' || body?.lang === 'ar' ? body.lang : 'en';
  if (name.length < 2) throw new HttpError(400, 'Please enter your name.', 'bad_name');
  if (text.length < REVIEW_LIMITS.textMin) throw new HttpError(400, 'Please write a few words about your experience.', 'bad_text');
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) throw new HttpError(400, 'Please choose a rating.', 'bad_rating');
  if (body?.consent !== true) throw new HttpError(400, 'Please allow your review to be shown on the website.', 'no_consent');
  let photo: PendingReview['photo'];
  if (body?.photo) {
    const m = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(String(body.photo));
    if (!m) throw new HttpError(400, 'The photo must be a JPG, PNG or WebP image.', 'bad_photo');
    if (m[2].length > REVIEW_LIMITS.photoB64) throw new HttpError(413, 'The photo is too large.', 'photo_too_large');
    photo = { mime: m[1], b64: m[2] };
  }
  const roleText = clean(body?.roleText, REVIEW_LIMITS.role) || ROLE_LABEL[role].en;
  return { name, role, roleText, service, rating, text, lang, ...(photo ? { photo } : {}) };
};

export const savePending = async (r: Omit<PendingReview, 'id' | 'createdAt'>) => {
  if ((await listDocs(DIR)).length >= MAX_PENDING) throw new HttpError(503, 'Reviews are paused for a moment. Please try again later.', 'queue_full');
  const review: PendingReview = { ...r, id: randomBytes(12).toString('hex'), createdAt: new Date().toISOString() };
  await createDoc(pathOf(review.id), review);
  return review;
};

/** Pending reviews, newest first (photos inline as data URLs for the dashboard preview). */
export const listPending = async () => {
  const paths = await listDocs(DIR);
  const docs = await Promise.all(paths.map(p => getDoc<PendingReview>(p)));
  return docs
    .filter((d): d is NonNullable<typeof d> => !!d)
    .map(({ data: { photo, ...r } }) => ({ ...r, photo: photo ? `data:${photo.mime};base64,${photo.b64}` : '' }))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
};

const loadPending = async (id: string) => {
  if (!validId(id)) throw new HttpError(400, 'Unknown review', 'bad_id');
  const doc = await getDoc<PendingReview>(pathOf(id));
  if (!doc) throw new HttpError(404, 'This review was already handled.', 'gone');
  return doc.data;
};

/**
 * Approve: the photo moves to the public gallery store and the review is returned in the site's
 * testimonial shape for the dashboard to add to the site. The pending copy is removed.
 */
export const approvePending = async (id: string) => {
  const r = await loadPending(id);
  let photo = '';
  if (r.photo) {
    const gid = randomBytes(12).toString('hex');
    await putDoc(`gallery/${gid}.json`, { mime: r.photo.mime, b64: r.photo.b64 });
    photo = `/api/gallery?id=${gid}`;
  }
  const same = (v: string) => ({ en: v, bn: v, ar: v });
  const known = Object.values(ROLE_LABEL).find(l => l.en === r.roleText);
  const testimonial = {
    id: `rv-${r.id}`,
    visible: true,
    rating: r.rating,
    name: same(r.name),
    role: known ? { ...known } : same(r.roleText),
    quote: same(r.text),
    ...(r.service ? { service: r.service } : {}),
    audience: reviewAudience(r),
    ...(photo ? { photo } : {}),
    createdAt: r.createdAt,
  };
  await deleteDoc(pathOf(id));
  return testimonial;
};

export const rejectPending = async (id: string) => {
  await loadPending(id);
  await deleteDoc(pathOf(id));
};
