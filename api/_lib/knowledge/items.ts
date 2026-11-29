/**
 * Knowledge records: books, lecture series and lectures, events, invitation requests and questions. Saving, the
 * public lists (published only) and the owner's alerts. Every function reads and writes through store.ts.
 */
import { HttpError } from '../http.js';
import { loadIntegrations } from '../integrations.js';
import { sendMail } from '../mail.js';
import { ownerAlertOn } from '../notify.js';
import { queueWhatsApp } from '../whatsapp.js';
import { renderMarkdown } from '../../../shared/markdown.js';
import { zonedToUtc, localDate } from '../../../shared/tutoring.js';
import {
  INVITE_STATUSES, QA_STATUSES, clean, cleanAskForm, cleanBookFields, cleanEventFields, cleanInviteForm, cleanIsbn, cleanL3, cleanLectureFields,
  cleanSeriesFields, cleanText, e3, hasL3, slugFrom, slugOk, sortBooks, sortInSeries, sortNewest, t3,
  type Book, type BookSummary, type Invitation, type InviteStatus, type KEvent, type KEventSummary, type Lecture, type LectureSummary,
  type QaStatus, type Question, type QuestionSummary, type Series,
} from '../../../shared/knowledge.js';
import { ID_RE, collection, newId } from './store.js';

const now = () => new Date().toISOString();
const bad = (msg: string, code = 'bad_input') => new HttpError(400, msg, code);
const esc = (s: string) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
const plain = (s: string) => s.replace(/!\[[^\]]*\]\([^)]*\)/g, ' ').replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').replace(/[#*_>`~|]/g, ' ').replace(/\s+/g, ' ').trim();

/**
 * The address of an item: the one asked for (refused when it is taken or not valid), else made from the English
 * title (a number is added when taken), else `fallback` + a short code (titles only in Bangla or Arabic).
 */
const pickSlug = (wanted: unknown, title: string, taken: Set<string>, fallback: string, id: string) => {
  const w = clean(wanted, 60).toLowerCase();
  if (w) {
    if (!slugOk(w)) throw bad('Use only small English letters, numbers and dashes in the address.', 'bad_slug');
    if (taken.has(w)) throw bad('This address is already used. Choose another one.', 'slug_taken');
    return w;
  }
  const base = slugFrom(title) || `${fallback}-${id.slice(-6)}`;
  let s = base.length >= 2 ? base : `${fallback}-${id.slice(-6)}`;
  for (let n = 2; taken.has(s); n++) s = `${base.slice(0, 55)}-${n}`;
  return s;
};

/* ------------------------------------------------------------------ books */

export const books = collection<Book, BookSummary>('books', ({ description: _d, ...s }) => s);

export const saveBook = async (input: any): Promise<Book> => {
  const f = cleanBookFields(input);
  if (!hasL3(f.title)) throw bad('Give it a title.', 'no_title');
  if (cleanIsbn(input?.isbn) === null) throw bad('The ISBN should have 10 or 13 digits.', 'bad_isbn');
  const old = input?.id ? await books.get(String(input.id)) : null;
  if (input?.id && !old) throw new HttpError(404, 'Not found', 'not_found');
  const id = old?.id || newId('bk');
  const t = now();
  const item: Book = { ...f, id, slug: old?.slug || '', createdAt: old?.createdAt || t, updatedAt: t };
  return books.save(item, others => {
    const wanted = clean(input?.slug, 60).toLowerCase();
    item.slug = old?.slug && (!wanted || wanted === old.slug) ? old.slug : pickSlug(wanted, f.title.en, new Set(others.map(o => o.slug)), 'book', id);
  });
};
export const publishedBooks = async () => sortBooks((await books.list()).filter(b => b.status === 'published'));
export const bookBySlug = async (slug: string, drafts = false) => {
  const hit = (await books.list()).find(b => b.slug === slug && (drafts || b.status === 'published'));
  return hit ? books.get(hit.id) : null;
};

/* ------------------------------------------------------------------ series and lectures */

export const series = collection<Series, Series>('series', s => s);
export const lectures = collection<Lecture, LectureSummary>('lectures', ({ notes: _n, ...s }) => s);

/** Lecture and series addresses share /lectures/<slug>, so they are unique across both. */
const lectureSlugs = async (exceptId: string) => new Set([...(await series.list()), ...(await lectures.list())].filter(x => x.id !== exceptId).map(x => x.slug));

export const saveSeries = async (input: any): Promise<Series> => {
  const f = cleanSeriesFields(input);
  if (!hasL3(f.title)) throw bad('Give it a title.', 'no_title');
  const old = input?.id ? await series.get(String(input.id)) : null;
  if (input?.id && !old) throw new HttpError(404, 'Not found', 'not_found');
  const id = old?.id || newId('sr');
  const t = now();
  const taken = await lectureSlugs(id);
  const item: Series = { ...f, id, slug: '', createdAt: old?.createdAt || t, updatedAt: t };
  const wanted = clean(input?.slug, 60).toLowerCase();
  item.slug = old?.slug && (!wanted || wanted === old.slug) ? old.slug : pickSlug(wanted, f.title.en, taken, 'series', id);
  return series.save(item);
};

export const saveLecture = async (input: any): Promise<Lecture> => {
  let f: ReturnType<typeof cleanLectureFields>;
  try { f = cleanLectureFields(input); } catch { throw bad('Paste a YouTube or Vimeo link, or an https link to an audio file.', 'bad_media'); }
  if (!hasL3(f.title)) throw bad('Give it a title.', 'no_title');
  if (f.seriesId && !(await series.get(f.seriesId))) f.seriesId = '';
  const old = input?.id ? await lectures.get(String(input.id)) : null;
  if (input?.id && !old) throw new HttpError(404, 'Not found', 'not_found');
  const id = old?.id || newId('lc');
  const t = now();
  const taken = await lectureSlugs(id);
  const item: Lecture = { ...f, id, slug: '', createdAt: old?.createdAt || t, updatedAt: t };
  const wanted = clean(input?.slug, 60).toLowerCase();
  item.slug = old?.slug && (!wanted || wanted === old.slug) ? old.slug : pickSlug(wanted, f.title.en, taken, 'lecture', id);
  return lectures.save(item);
};

/** Deleting a series keeps its lectures (they become single lectures). */
export const deleteSeries = async (id: string) => {
  for (const l of (await lectures.list()).filter(x => x.seriesId === id)) await lectures.update(l.id, x => ({ ...x, seriesId: '', part: 0 }));
  await series.remove(id);
};

/** What the public sees: published series, and published lectures that are single or in a published series. */
export const publicLectures = async () => {
  const [ss, ls] = await Promise.all([series.list(), lectures.list()]);
  const live = ss.filter(s => s.published).sort((a, b) => a.order - b.order || b.createdAt.localeCompare(a.createdAt));
  const ok = new Set(live.map(s => s.id));
  const known = new Set(ss.map(s => s.id));
  const list = ls.filter(l => l.published && (!l.seriesId || ok.has(l.seriesId) || !known.has(l.seriesId)))
    .map(l => (l.seriesId && !known.has(l.seriesId) ? { ...l, seriesId: '' } : l));
  return { series: live, lectures: sortNewest(list) };
};
export const lecturesOf = (all: LectureSummary[], seriesId: string) => sortInSeries(all.filter(l => l.seriesId === seriesId));

/* ------------------------------------------------------------------ events */

export const events = collection<KEvent, KEventSummary>('events', ({ description: _d, ...s }) => s);

export const saveEvent = async (input: any): Promise<KEvent> => {
  const f = cleanEventFields(input);
  if (!hasL3(f.title)) throw bad('Give it a title.', 'no_title');
  if (!f.start) throw bad('Choose the date and time.', 'no_start');
  const old = input?.id ? await events.get(String(input.id)) : null;
  if (input?.id && !old) throw new HttpError(404, 'Not found', 'not_found');
  const id = old?.id || newId('ev');
  const t = now();
  const item: KEvent = { ...f, id, slug: '', invitationId: old?.invitationId || (ID_RE.test(String(input?.invitationId || '')) ? input.invitationId : ''), createdAt: old?.createdAt || t, updatedAt: t };
  return events.save(item, others => {
    const wanted = clean(input?.slug, 60).toLowerCase();
    item.slug = old?.slug && (!wanted || wanted === old.slug) ? old.slug : pickSlug(wanted, `${f.title.en} ${f.start.slice(0, 10)}`, new Set(others.map(o => o.slug)), 'event', id);
  });
};
export const deleteEvent = async (id: string) => {
  const e = await events.get(id);
  await events.remove(id);
  if (e?.invitationId) await invitations.update(e.invitationId, x => (x.eventId === id ? { ...x, eventId: '', updatedAt: now() } : x)).catch(() => undefined);
};
export const publicEvents = async () => (await events.list()).filter(e => e.visibility === 'public');

/* ------------------------------------------------------------------ invitations */

type InvitationSummary = Omit<Invitation, 'message'> & { excerpt: string };
export const invitations = collection<Invitation, InvitationSummary>('invitations', ({ message, ...s }) => ({ ...s, excerpt: message.slice(0, 160) }));

/** The public "Invite me" form. Tells the owner (bell, email and WhatsApp when set up). */
export const submitInvitation = async (input: any, origin: string): Promise<Invitation> => {
  let f: ReturnType<typeof cleanInviteForm>;
  try { f = cleanInviteForm(input); } catch (e: any) { throw bad(INVITE_ERRORS[e?.message] || 'Please check the form.', e?.message || 'bad_input'); }
  const t = now();
  const inv: Invitation = { ...f, id: newId('iv'), status: 'new', notes: '', eventId: '', createdAt: t, updatedAt: t };
  await invitations.save(inv);
  void alertOwner('invitation', `New invitation: ${inv.name}`, `<h2>New invitation request</h2>
<p><b>${esc(inv.name)}</b>${inv.org ? ` · ${esc(inv.org)}` : ''}<br />${esc(inv.phone)}${inv.email ? ` · ${esc(inv.email)}` : ''}</p>
<p>Topic: ${esc(inv.topic)}${inv.preferredDate ? `<br />Date: ${esc(inv.preferredDate)}` : ''}${inv.place ? `<br />Place: ${esc(inv.place)}` : ''}${inv.audience ? `<br />Audience: ${inv.audience}` : ''}</p>
${inv.message ? `<p style="white-space:pre-line">${esc(inv.message)}</p>` : ''}`, origin);
  if (await ownerAlertOn('invitation', 'whatsapp').catch(() => false)) queueWhatsApp('owner_new_enquiry', { values: [inv.name, `Invitation: ${inv.topic}`, inv.phone || '—', inv.email || '—'] });
  return inv;
};
const INVITE_ERRORS: Record<string, string> = {
  invite_name: 'Please write your name.', invite_contact: 'Please give a phone number or an email address.',
  invite_email: 'Please check the email address.', invite_topic: 'Please write the topic.', ask_short: 'Please write your question (at least 10 letters).',
};

export const saveInvitation = async (input: any) => invitations.update(String(input?.id || ''), x => ({
  ...x,
  status: (INVITE_STATUSES as readonly string[]).includes(input?.status) ? input.status as InviteStatus : x.status,
  notes: input?.notes === undefined ? x.notes : cleanText(input.notes, 4000),
  updatedAt: now(),
}));

/** An accepted invitation becomes a private event (date: the preferred day at 10:00, else a week from now). */
export const invitationToEvent = async (id: string, tz: string) => {
  const inv = await invitations.get(id);
  if (!inv) throw new HttpError(404, 'Not found', 'not_found');
  if (inv.status !== 'accepted') throw bad('Mark the invitation as accepted first.', 'not_accepted');
  const existing = inv.eventId ? await events.get(inv.eventId) : null;
  if (existing) return { event: existing, invitation: inv };
  const day = inv.preferredDate && inv.preferredDate >= localDate(Date.now(), tz) ? inv.preferredDate : localDate(Date.now() + 7 * 86_400_000, tz);
  const title = { ...e3(), [inv.lang]: inv.topic };
  const venue = inv.place || inv.org ? { ...e3(), [inv.lang]: [inv.org, inv.place].filter(Boolean).join('\n') } : e3();
  const event = await saveEvent({ title, venue, start: new Date(zonedToUtc(day, '10:00', tz)).toISOString(), visibility: 'private', invitationId: inv.id,
    description: { ...e3(), [inv.lang]: inv.message } });
  const invitation = await invitations.update(id, x => ({ ...x, eventId: event.id, updatedAt: now() }));
  return { event, invitation };
};

/* ------------------------------------------------------------------ questions */

const qSummary = (q: Question): QuestionSummary => {
  const { answer, question, ...s } = q;
  return { ...s, excerpt: question.slice(0, 240), keywords: plain([t3(q.title), question, t3(answer), q.answer.bn, q.answer.ar].join(' ')).toLowerCase().slice(0, 700) } as QuestionSummary;
};
export const questions = collection<Question, QuestionSummary>('questions', qSummary);

export const submitQuestion = async (input: any, categories: string[], origin: string): Promise<Question> => {
  let f: ReturnType<typeof cleanAskForm>;
  try { f = cleanAskForm(input, categories); } catch (e: any) { throw bad(INVITE_ERRORS[e?.message] || 'Please check the form.', e?.message || 'bad_input'); }
  const t = now();
  const q: Question = { ...f, id: newId('qa'), slug: '', status: 'new', title: e3(), answer: e3(), repliedAt: '', answeredAt: '', publishedAt: '', createdAt: t, updatedAt: t };
  await questions.save(q);
  void alertOwner('question', 'New question on your website', `<h2>New question</h2>
<p style="white-space:pre-line">${esc(q.question)}</p><p>${q.name ? esc(q.name) : 'Anonymous'}${q.email ? ` · ${esc(q.email)}` : ''}</p>`, origin);
  return q;
};

/** The owner's edit: the public wording, the answer, the category and the status (published needs an answer). */
export const saveQuestion = async (input: any): Promise<Question> => {
  const id = String(input?.id || '');
  const all = await questions.list();
  return questions.update(id, x => {
    const answer = input?.answer === undefined ? x.answer : cleanL3(input.answer, 12000, true);
    const title = input?.title === undefined ? x.title : cleanL3(input.title, 400);
    let status: QaStatus = (QA_STATUSES as readonly string[]).includes(input?.status) ? input.status : x.status;
    if (status === 'published' && !hasL3(answer)) throw bad('Write the answer before publishing.', 'no_answer');
    if (status === 'new' && hasL3(answer)) status = 'answered';
    const t = now();
    let slug = x.slug;
    if (status === 'published' && !slug) {
      const taken = new Set(all.filter(o => o.id !== x.id && o.slug).map(o => o.slug));
      slug = pickSlug('', t3(title, 'en') || (x.lang === 'en' ? x.question : ''), taken, 'question', x.id).slice(0, 60).replace(/-+$/, '');
      if (taken.has(slug) || slug.length < 2) slug = `question-${x.id.slice(-6)}`;
    }
    return {
      ...x, title, answer, status, slug,
      category: input?.category === undefined ? x.category : clean(input.category, 34),
      question: input?.question === undefined ? x.question : (cleanText(input.question, 2000) || x.question),
      answeredAt: hasL3(answer) ? x.answeredAt || t : '',
      publishedAt: status === 'published' ? x.publishedAt || t : x.publishedAt,
      updatedAt: t,
    };
  });
};
export const publishedQuestions = async () => (await questions.list()).filter(q => q.status === 'published' && q.slug)
  .sort((a, b) => (b.publishedAt || b.createdAt).localeCompare(a.publishedAt || a.createdAt));
export const questionBySlug = async (slug: string) => {
  const hit = (await publishedQuestions()).find(q => q.slug === slug);
  return hit ? questions.get(hit.id) : null;
};

/** Sends the answer to the person privately, by email (needs the email integration). */
export const replyByEmail = async (id: string, origin: string, ownerName: string) => {
  const q = await questions.get(id);
  if (!q) throw new HttpError(404, 'Not found', 'not_found');
  if (!q.email) throw bad('This person did not give an email address.', 'no_email');
  const answer = t3(q.answer, q.lang);
  if (!answer) throw bad('Write the answer first.', 'no_answer');
  const i = await loadIntegrations().catch(() => null);
  if (!i?.resend?.from) throw new HttpError(409, 'Email is not set up (Settings → Integrations → Email). Use the mail link instead.', 'no_mail');
  const head = q.lang === 'bn' ? 'আপনার প্রশ্নের উত্তর' : q.lang === 'ar' ? 'جواب سؤالك' : 'The answer to your question';
  const ok = await sendMail(i, q.email, `${head} — ${ownerName}`, `<div style="font-family:Arial,sans-serif;max-width:600px;margin:auto;padding:24px;line-height:1.6"${q.lang === 'ar' ? ' dir="rtl"' : ''}>
<h2 style="margin:0 0 12px">${esc(head)}</h2><blockquote style="margin:0 0 16px;padding:8px 14px;border-inline-start:3px solid #a78bfa;color:#475569;white-space:pre-line">${esc(q.question)}</blockquote>
${renderMarkdown(answer)}<p style="color:#64748b;margin-top:20px">— ${esc(ownerName)} · <a href="${esc(origin)}">${esc(origin.replace(/^https?:\/\//, ''))}</a></p></div>`);
  if (!ok) throw new HttpError(502, 'The email could not be sent. Please try again.', 'mail_failed');
  return questions.update(id, x => ({ ...x, repliedAt: now(), updatedAt: now() }));
};

/* ------------------------------------------------------------------ owner alerts */

const alertOwner = async (event: 'invitation' | 'question', subject: string, html: string, origin: string) => {
  try {
    const i = await loadIntegrations().catch(() => null);
    const to = i?.resend?.from?.replace(/^.*<|>.*$/g, '');
    if (!to || !(await ownerAlertOn(event, 'email'))) return;
    await sendMail(i!, to, subject, `<div style="font-family:Arial,sans-serif;max-width:560px;margin:auto;padding:24px">${html}<p><a href="${esc(origin)}/#admin">Open the dashboard</a></p></div>`);
  } catch { /* an alert never breaks the form */ }
};

/** The dashboard bell: new invitations and new questions of the last days (only while their part is on). */
export const knowledgeBellItems = async (since: string, on: { events: boolean; qa: boolean }) => {
  const [inv, qs] = await Promise.all([on.events ? invitations.list().catch(() => []) : [], on.qa ? questions.list().catch(() => []) : []]);
  return [
    ...inv.filter(x => x.status === 'new' && x.createdAt >= since).map(x => ({ key: `kn:i:${x.id}`, kind: 'invitation' as const, name: x.name, ref: x.topic.slice(0, 80), page: 'events', at: x.createdAt })),
    ...qs.filter(x => x.status === 'new' && x.createdAt >= since).map(x => ({ key: `kn:q:${x.id}`, kind: 'question' as const, name: x.name || '—', ref: x.excerpt.slice(0, 80), page: 'questions', at: x.createdAt })),
  ];
};
