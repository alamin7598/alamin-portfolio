/**
 * Public side of Knowledge, served by api/blog.ts (vercel.json maps the addresses):
 *   GET|HEAD kn_books[&category=][&lang=]          /books              kn_books_md      /books.md
 *   GET|HEAD kn_book&slug=…[&preview=1]            /books/<slug>       kn_book_md       /books/<slug>.md
 *   GET|HEAD kn_lectures[&topic=]                  /lectures           kn_lectures_md   /lectures.md
 *   GET|HEAD kn_lecture&slug=…                     /lectures/<slug>    kn_lecture_md    /lectures/<slug>.md   (a series or one lecture)
 *   GET|HEAD kn_events                             /events             kn_events_md     /events.md
 *   GET|HEAD kn_questions[&q=][&category=]         /questions          kn_questions_md  /questions.md
 *   GET|HEAD kn_question&slug=…                    /questions/<slug>   kn_question_md   /questions/<slug>.md
 *   POST     kn_ask                                the "Ask a question" form
 *   POST     kn_invite                             the "Invite me" form
 *   GET|HEAD kn_latest                             newest lectures and books (JSON) for the home page section
 * Each part answers 404 while it is switched off (Settings → Modules); pages follow maintenance mode.
 */
import { clientIp, HttpError, json, makeThrottle, readBody, type Req, type Res } from '../http.js';
import { isConfigured } from '../store.js';
import { isAdmin } from '../auth.js';
import { keepPrivate, maintenanceGate } from '../maintenance.js';
import { featureOn } from '../../../shared/features.js';
import { kLang, sortInSeries, t3, type KLang, type KnowledgePage } from '../../../shared/knowledge.js';
import type { SitemapUrl } from '../seo.js';
import { loadKnowledgeSettings, siteCtx } from './store.js';
import {
  bookBySlug, books, lectures, lecturesOf, publicEvents, publicLectures, publishedBooks, publishedQuestions, questionBySlug, series, submitInvitation,
  submitQuestion, events,
} from './items.js';
import {
  bookMarkdown, booksMarkdown, eventsMarkdown, lectureMarkdown, lecturesMarkdown, notFoundPage, questionMarkdown, questionsMarkdown, renderBook, renderBooks,
  renderEvents, renderLecture, renderLectures, renderQuestion, renderQuestions, renderSeries, seriesMarkdown, ui, type PageCtx,
} from './pages.js';
import { toMarkdown } from '../agent.js';

const HTML = 'text/html; charset=utf-8';
const MD = 'text/markdown; charset=utf-8';
const LIST_CACHE = 'public, max-age=0, s-maxage=120, stale-while-revalidate=300';
const PAGE_ACTIONS = ['kn_books', 'kn_book', 'kn_lectures', 'kn_lecture', 'kn_events', 'kn_questions', 'kn_question'];
export const KNOWLEDGE_ACTIONS = [...PAGE_ACTIONS, ...PAGE_ACTIONS.map(a => `${a}_md`), 'kn_ask', 'kn_invite', 'kn_latest'];
const PART: Record<string, string> = { book: 'knowledge.books', lecture: 'knowledge.lectures', event: 'knowledge.events', question: 'knowledge.qa', ask: 'knowledge.qa', invite: 'knowledge.events' };
const partOf = (action: string) => PART[action.replace(/^kn_/, '').replace(/_md$/, '').replace(/s$/, '')] || '';
const backOf = (action: string): KnowledgePage => (action.includes('book') ? 'books' : action.includes('lecture') ? 'lectures' : action.includes('event') ? 'events' : 'questions');

const FORM_ERRORS = {
  en: { invite_name: 'Please write your name.', invite_contact: 'Please give a phone number or an email address.', invite_email: 'Please check the email address.', invite_topic: 'Please write the topic.',
    ask_short: 'Please write your question (at least 10 letters).', closed: 'This form is closed right now.', rate_limited: 'Too many messages from here. Please try again later.' },
  bn: { invite_name: 'আপনার নাম লিখুন।', invite_contact: 'একটি ফোন নম্বর বা ইমেইল দিন।', invite_email: 'ইমেইল ঠিকানাটি দেখে নিন।', invite_topic: 'বিষয় লিখুন।',
    ask_short: 'আপনার প্রশ্ন লিখুন (অন্তত ১০ অক্ষর)।', closed: 'এই ফর্মটি এখন বন্ধ।', rate_limited: 'এখান থেকে অনেক বার্তা এসেছে। কিছুক্ষণ পর আবার চেষ্টা করুন।' },
  ar: { invite_name: 'اكتب اسمك من فضلك.', invite_contact: 'أدخل رقم هاتف أو بريدًا إلكترونيًا.', invite_email: 'تحقّق من البريد الإلكتروني.', invite_topic: 'اكتب الموضوع من فضلك.',
    ask_short: 'اكتب سؤالك (10 أحرف على الأقل).', closed: 'هذا النموذج مغلق الآن.', rate_limited: 'رسائل كثيرة من هنا. حاول لاحقًا.' },
};
const forms = makeThrottle({ max: 5, windowMs: 60 * 60_000, globalMax: 200, message: 'Too many messages from here. Please try again later.' });

const send = (res: Res, status: number, type: string, body: string, cache: string, head: boolean) => {
  res.status(status);
  res.setHeader('Content-Type', type);
  res.setHeader('Cache-Control', cache);
  res.send(head ? '' : body);
};

export const knowledgeRoute = async (req: Req, res: Res, action: string, origin: string, settings: unknown) => {
  const read = req.method === 'GET' || req.method === 'HEAD';
  const head = req.method === 'HEAD';
  const on = (part: string) => isConfigured() && featureOn(settings as any, part);
  const l: KLang = kLang(req.query.lang);
  const isMd = action.endsWith('_md');

  /* ---- forms ---- */
  if (action === 'kn_ask' || action === 'kn_invite') {
    if (req.method !== 'POST') throw new HttpError(405, 'Use POST', 'method');
    if (!on(partOf(action))) throw new HttpError(404, 'This form is not available.', 'not_found');
    const body = await readBody(req, 12_000);
    const fl = kLang(body?.ui ?? body?.lang);
    const message = action === 'kn_ask' ? ui(fl).askOk : ui(fl).inviteOk;
    try {
      const ks = await loadKnowledgeSettings();
      if (action === 'kn_ask' ? !ks.qaOpen : !ks.inviteOpen) throw new HttpError(403, 'This form is closed right now.', 'closed');
      forms(clientIp(req));
      // A filled hidden field: a robot. It gets the same answer and nothing is saved.
      if (String(body?.website || '').trim()) return json(res, 200, { ok: true, message });
      if (action === 'kn_ask') await submitQuestion(body, ks.categories.map(c => c.id), origin);
      else await submitInvitation(body, origin);
    } catch (e) {
      // The visitor reads the reason in the page's language.
      const local = e instanceof HttpError ? FORM_ERRORS[fl][e.code as keyof typeof FORM_ERRORS.en] : '';
      if (local && e instanceof HttpError) throw new HttpError(e.status, local, e.code);
      throw e;
    }
    return json(res, 200, { ok: true, message }, { 'Cache-Control': 'no-store' });
  }

  if (!read) throw new HttpError(405, 'Method not allowed', 'method');

  /* ---- the home page section's data ---- */
  if (action === 'kn_latest') {
    const [bs, ls] = await Promise.all([on('knowledge.books') ? publishedBooks() : [], on('knowledge.lectures') ? publicLectures().then(x => x.lectures) : []]);
    return json(res, 200, {
      books: bs.slice(0, 4).map(b => ({ slug: b.slug, title: b.title, cover: b.cover, role: b.role, year: b.year })),
      lectures: ls.slice(0, 4).map(x => ({ slug: x.slug, title: x.title, date: x.date, minutes: x.minutes, kind: x.media.kind, thumb: x.media.kind === 'youtube' ? `https://i.ytimg.com/vi/${x.media.ref}/mqdefault.jpg` : '' })),
    }, { 'Cache-Control': LIST_CACHE });
  }

  /* ---- pages ---- */
  res.setHeader('Vary', 'Accept');
  const gate = await maintenanceGate(req, res, settings, isMd ? 'md' : 'html');
  if (gate.handled) return;
  if (gate.bypass) keepPrivate(res);
  const back = backOf(action);
  const part = partOf(action);
  const mdCache = req.query.neg ? 'private, no-store' : LIST_CACHE;
  const site = await siteCtx();
  const ks = await loadKnowledgeSettings();
  const c: PageCtx = { origin, l, settings, name: site.name, tz: site.tz, ks };
  const missing = () => (isMd
    ? send(res, 404, MD, toMarkdown(origin, `/${back}`, 'Not found', `See: ${origin}/${back}.md`), 'no-store', head)
    : send(res, 404, HTML, notFoundPage(c, back), 'public, max-age=0, s-maxage=60', head));
  if (!on(part)) return missing();
  const slug = String(req.query.slug || '').toLowerCase().slice(0, 80);
  const preview = !isMd && req.query.preview === '1' && (await isAdmin(req).catch(() => false));
  if (preview) { keepPrivate(res); res.setHeader('X-Robots-Tag', 'noindex, nofollow'); }

  switch (action) {
    case 'kn_books': return send(res, 200, HTML, renderBooks(c, await publishedBooks(), String(req.query.category || '').slice(0, 40)), LIST_CACHE, head);
    case 'kn_books_md': return send(res, 200, MD, booksMarkdown(origin, await publishedBooks(), ks), mdCache, head);
    case 'kn_book': case 'kn_book_md': {
      const b = await bookBySlug(slug, preview);
      if (!b) return missing();
      return isMd ? send(res, 200, MD, bookMarkdown(origin, b, site.name), mdCache, head) : send(res, 200, HTML, renderBook(c, b, preview), preview ? 'private, no-store' : LIST_CACHE, head);
    }
    case 'kn_lectures': return send(res, 200, HTML, renderLectures(c, await publicLectures(), String(req.query.topic || '').slice(0, 40)), LIST_CACHE, head);
    case 'kn_lectures_md': return send(res, 200, MD, lecturesMarkdown(origin, await publicLectures(), ks), mdCache, head);
    case 'kn_lecture': case 'kn_lecture_md': {
      const pub = await publicLectures();
      const draftsOk = preview;
      const sHit = pub.series.find(s => s.slug === slug) || (draftsOk ? (await series.list()).find(s => s.slug === slug) : undefined);
      if (sHit) {
        const list = draftsOk ? lecturesOf(await lectures.list(), sHit.id) : lecturesOf(pub.lectures, sHit.id);
        return isMd ? send(res, 200, MD, seriesMarkdown(origin, sHit, list), mdCache, head) : send(res, 200, HTML, renderSeries(c, sHit, list), preview ? 'private, no-store' : LIST_CACHE, head);
      }
      const lHit = pub.lectures.find(x => x.slug === slug) || (draftsOk ? (await lectures.list()).find(x => x.slug === slug) : undefined);
      const x = lHit ? await lectures.get(lHit.id) : null;
      if (!x || !lHit) return missing();
      const s = lHit.seriesId ? await series.get(lHit.seriesId) : null;
      const siblings = s ? sortInSeries(pub.lectures.filter(o => o.seriesId === s.id)) : [];
      const lec = { ...x, seriesId: lHit.seriesId };
      return isMd ? send(res, 200, MD, lectureMarkdown(origin, lec, s), mdCache, head) : send(res, 200, HTML, renderLecture(c, lec, s, siblings), preview ? 'private, no-store' : LIST_CACHE, head);
    }
    case 'kn_events': case 'kn_events_md': {
      const list = await publicEvents();
      const full = (await Promise.all(list.map(e => events.get(e.id)))).filter(Boolean) as NonNullable<Awaited<ReturnType<typeof events.get>>>[];
      // Times move from "upcoming" to "past": shared caches keep it only a minute.
      return isMd ? send(res, 200, MD, eventsMarkdown(origin, full, site.tz, ks), mdCache, head) : send(res, 200, HTML, renderEvents(c, full), 'public, max-age=0, s-maxage=60, stale-while-revalidate=120', head);
    }
    case 'kn_questions': {
      const q = String(req.query.q || '').slice(0, 80).trim();
      return send(res, 200, HTML, renderQuestions(c, await publishedQuestions(), q, String(req.query.category || '').slice(0, 34)), q ? 'public, max-age=0, s-maxage=60' : LIST_CACHE, head);
    }
    case 'kn_questions_md': return send(res, 200, MD, questionsMarkdown(origin, await publishedQuestions(), ks), mdCache, head);
    case 'kn_question': case 'kn_question_md': {
      const x = await questionBySlug(slug);
      if (!x) return missing();
      if (isMd) return send(res, 200, MD, questionMarkdown(origin, x, ks, site.name), mdCache, head);
      const all = await publishedQuestions();
      const related = all.filter(o => o.id !== x.id && x.category && o.category === x.category).slice(0, 5);
      return send(res, 200, HTML, renderQuestion(c, x, related.length ? related : all.filter(o => o.id !== x.id).slice(0, 5)), LIST_CACHE, head);
    }
  }
  throw new HttpError(404, 'Not found', 'not_found');
};

/* ------------------------------------------------------------------ sitemap and llms.txt */

const newest = (list: { updatedAt: string }[]) => list.map(x => x.updatedAt).sort().pop() || new Date().toISOString();
const absImg = (origin: string, u: string) => (!u ? {} : { img: /^https?:/i.test(u) ? u : origin + u });

export const knowledgeSitemapUrls = async (origin: string, settings: unknown): Promise<SitemapUrl[]> => {
  if (!isConfigured()) return [];
  const on = (p: string) => featureOn(settings as any, p);
  const out: SitemapUrl[] = [];
  if (on('knowledge.books')) {
    const list = await publishedBooks();
    out.push({ loc: `${origin}/books`, lastmod: newest(list), pri: '0.6' }, ...list.map(b => ({ loc: `${origin}/books/${b.slug}`, lastmod: b.updatedAt, pri: '0.6', title: t3(b.title), ...absImg(origin, b.cover) })));
  }
  if (on('knowledge.lectures')) {
    const { series: ss, lectures: ls } = await publicLectures();
    out.push({ loc: `${origin}/lectures`, lastmod: newest([...ss, ...ls]), pri: '0.6' }, ...ss.map(s => ({ loc: `${origin}/lectures/${s.slug}`, lastmod: s.updatedAt, pri: '0.6', title: t3(s.title), ...absImg(origin, s.cover) })),
      ...ls.map(x => ({ loc: `${origin}/lectures/${x.slug}`, lastmod: x.updatedAt, pri: '0.5', title: t3(x.title) })));
  }
  if (on('knowledge.events')) out.push({ loc: `${origin}/events`, lastmod: newest(await publicEvents()), pri: '0.5' });
  if (on('knowledge.qa')) {
    const list = await publishedQuestions();
    out.push({ loc: `${origin}/questions`, lastmod: newest(list), pri: '0.5' }, ...list.map(q => ({ loc: `${origin}/questions/${q.slug}`, lastmod: q.updatedAt, pri: '0.5' })));
  }
  return out;
};

export const knowledgeLlms = async (origin: string, settings: unknown) => {
  if (!isConfigured()) return [];
  const on = (p: string) => featureOn(settings as any, p);
  const out: { title: string; url: string; about: string }[] = [];
  if (on('knowledge.books')) out.push({ title: 'Books', url: `${origin}/books.md`, about: `${(await publishedBooks()).length} books written, translated or edited, with where to buy or read them` });
  if (on('knowledge.lectures')) { const d = await publicLectures(); out.push({ title: 'Lectures & talks', url: `${origin}/lectures.md`, about: `${d.series.length} series and ${d.lectures.length} lectures (video and audio)` }); }
  if (on('knowledge.events')) out.push({ title: 'Events & speaking', url: `${origin}/events.md`, about: 'Upcoming and past talks; invitations through the form on the page' });
  if (on('knowledge.qa')) out.push({ title: 'Questions & answers', url: `${origin}/questions.md`, about: `${(await publishedQuestions()).length} published answers` });
  return out;
};

