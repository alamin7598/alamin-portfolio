/**
 * Knowledge: books, lecture series and lectures, events with invitation requests, questions & answers — the module
 * switches, the public pages (HTML, Markdown, JSON-LD, languages, HEAD), the forms (honeypot, closed, privacy), the
 * dashboard actions, the calendar, the bell, the MCP tools and the backup. Runs against the file store.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import blog from '../api/blog.js';
import mcp from '../api/mcp.js';
import { putDoc } from '../api/_lib/store.js';
import { BACKUP_PREFIXES } from '../api/_lib/backup.js';
import { CALENDAR_SOURCES, calendarData } from '../api/_lib/calendar.js';
import { collectEvents } from '../api/_lib/notifications.js';
import { knowledgeAdmin } from '../api/_lib/knowledge/index.js';
import { invitations, questions } from '../api/_lib/knowledge/items.js';
import { saveKnowledgeSettings } from '../api/_lib/knowledge/store.js';
import { adminModuleFor, publicModuleFor } from '../api/_lib/modulesApi.js';
import {
  cleanIsbn, cleanKnowledgeSettings, embedUrl, firstName, mediaOf, publicAsker, slugFrom, sortInSeries, splitEvents,
} from '../shared/knowledge.js';

const SITE = 'config/site.json';
const ALL_ON = { off: [] as string[], v: 3 };
const setSite = async (features: { off: string[]; v?: number } = ALL_ON, extra: Record<string, unknown> = {}) => putDoc(SITE, {
  version: 1, settings: { email: 'me@example.com', brandName: 'Shaykh Test', features, ...extra },
  appointments: { timezone: 'Asia/Dhaka' },
});

type Out = { status: number; headers: Record<string, string>; body: string };
const run = async (handler: (req: any, res: any) => Promise<void>, query: Record<string, string>, opts: { method?: string; body?: unknown; headers?: Record<string, string> } = {}): Promise<Out> => {
  const out: Out = { status: 200, headers: {}, body: '' };
  const req: any = { method: opts.method || 'GET', query, headers: { host: 'example.com', ...(opts.headers || {}) }, socket: { remoteAddress: '10.7.0.' + Math.floor(Math.random() * 250) }, body: opts.body };
  const res: any = {
    statusCode: 200,
    status(c: number) { out.status = c; this.statusCode = c; return this; },
    setHeader(k: string, v: string) { out.headers[k.toLowerCase()] = String(v); },
    getHeader(k: string) { return out.headers[k.toLowerCase()]; },
    hasHeader(k: string) { return k.toLowerCase() in out.headers; },
    send(b: unknown) { out.body = b === undefined ? '' : String(b); return this; },
    json(b: unknown) { out.body = JSON.stringify(b); return this; },
    end(b?: unknown) { if (b !== undefined) out.body = String(b); return this; },
    redirect() { return this; }, once() { return this; },
  };
  await handler(req, res);
  return out;
};
const call = (query: Record<string, string>, opts?: Parameters<typeof run>[2]) => run(blog, query, opts);
const post = (action: string, body: unknown) => call({ action }, { method: 'POST', body });
const fakeReq: any = { method: 'POST', query: {}, headers: { host: 'example.com' }, socket: { remoteAddress: '10.9.9.9' } };
const admin = (action: string, body?: unknown, query: Record<string, unknown> = {}) =>
  knowledgeAdmin.run(fakeReq, action, body === undefined ? 'GET' : 'POST', body ?? {}, query) as Promise<any>;
const rejects = async (p: Promise<unknown>, code: string) => assert.rejects(p, (e: any) => { assert.equal(e?.code, code, `expected ${code}, got ${e?.code}: ${e?.message}`); return true; });
const h1s = (html: string) => (html.match(/<h1[\s>]/g) || []).length;
const ld = (html: string) => [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map(m => JSON.parse(m[1]));
const tri = (en: string, bn = '', ar = '') => ({ en, bn, ar });
const day = (d: number) => new Date(Date.now() + d * 86_400_000).toISOString();

/* ------------------------------------------------------------------ pure rules */

test('pure rules: media links, ISBN, first names, event order, settings, slugs', () => {
  assert.deepEqual(mediaOf('https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=10'), { kind: 'youtube', url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=10', ref: 'dQw4w9WgXcQ' });
  assert.equal(mediaOf('https://youtu.be/dQw4w9WgXcQ')!.ref, 'dQw4w9WgXcQ');
  assert.equal(embedUrl(mediaOf('https://youtu.be/dQw4w9WgXcQ')!), 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?rel=0', 'no-cookie player');
  assert.equal(embedUrl(mediaOf('https://vimeo.com/123456789')!), 'https://player.vimeo.com/video/123456789?dnt=1');
  assert.equal(mediaOf('https://archive.org/download/x/lecture.mp3')!.kind, 'audio');
  assert.equal(mediaOf('')!.kind, 'none');
  assert.equal(mediaOf('http://example.com/a.mp3'), null, 'http is refused');
  assert.equal(mediaOf('javascript:alert(1)'), null);
  assert.equal(mediaOf('https://youtube.com/watch?v=short'), null, 'a broken YouTube link is not taken as audio');
  assert.equal(cleanIsbn('978-984-12345-6-7'), '978-984-12345-6-7');
  assert.equal(cleanIsbn('0-306-40615-X'), '0-306-40615-X');
  assert.equal(cleanIsbn('12345'), null);
  assert.equal(cleanIsbn(''), '');
  assert.equal(firstName('Md. Abdul Karim'), 'Abdul');
  assert.equal(firstName('মোঃ রফিকুল ইসলাম'), 'রফিকুল');
  assert.equal(publicAsker({ name: 'Fatima Begum', consent: false }), '', 'no consent: no name');
  assert.equal(publicAsker({ name: 'Fatima Begum', consent: true }), 'Fatima');
  const now = Date.parse('2030-05-01T12:00:00Z');
  const s = splitEvents([{ start: '2030-05-03T10:00:00Z', end: '' }, { start: '2030-04-01T10:00:00Z', end: '' }, { start: '2030-05-02T10:00:00Z', end: '' }, { start: '2030-03-01T10:00:00Z', end: '' }], now);
  assert.deepEqual(s.upcoming.map(e => e.start.slice(0, 10)), ['2030-05-02', '2030-05-03'], 'soonest first');
  assert.deepEqual(s.past.map(e => e.start.slice(0, 10)), ['2030-04-01', '2030-03-01'], 'newest past first');
  const ks = cleanKnowledgeSettings({ categories: [{ id: 'Fiqh!!', name: tri('Fiqh') }, { id: 'fiqh', name: tri('Again') }, { name: tri('') }], qaOpen: 'yes' });
  assert.deepEqual(ks.categories.map(c => c.id), ['fiqh', 'fiqh-x'], 'cleaned, unique ids; empty names dropped');
  assert.equal(ks.qaOpen, true, 'not a boolean: the default');
  assert.equal(cleanKnowledgeSettings({}).categories.length, 4, 'default categories');
  assert.equal(slugFrom('তাফসীর'), '', 'Bangla-only titles make no slug (the server adds a code)');
  assert.deepEqual(sortInSeries([{ part: 2, date: '', createdAt: 'a' }, { part: 0, date: '2020-01-01', createdAt: 'b' }, { part: 1, date: '', createdAt: 'c' }]).map(x => x.part), [1, 2, 0]);
});

/* ------------------------------------------------------------------ switches */

test('the module plugs in; while a part is off its pages are 404, forms refuse, nothing in sitemap / llms, actions refuse', async () => {
  assert.equal(adminModuleFor('kn_books'), knowledgeAdmin);
  assert.ok(publicModuleFor('kn_books') && publicModuleFor('kn_ask') && publicModuleFor('kn_question_md'));
  assert.ok(BACKUP_PREFIXES.includes('knowledge/' as any), 'full backup includes knowledge/');

  await setSite({ off: [] }); // saved before phase 2: the module counts as off
  for (const action of ['kn_books', 'kn_lectures', 'kn_events', 'kn_questions']) {
    const r = await call({ action });
    assert.equal(r.status, 404, action);
    assert.equal(h1s(r.body), 1, 'the 404 page still has one <h1>');
  }
  assert.equal((await call({ action: 'kn_books_md' })).status, 404);
  assert.equal((await post('kn_ask', { question: 'Is this switched off for real?' })).status, 404);
  assert.equal((await post('kn_invite', { name: 'Ali', phone: '01711111111', topic: 'Seerah' })).status, 404);
  await rejects(admin('kn_books'), 'module_off');
  const sitemap = await call({ action: 'sitemap' });
  assert.doesNotMatch(sitemap.body, /\/books|\/lectures|\/questions/);
  const llms = await call({ action: 'llms' });
  assert.doesNotMatch(llms.body, /books\.md|questions\.md/);

  // One part off, the others on
  await setSite({ off: ['knowledge.qa'], v: 3 });
  assert.equal((await call({ action: 'kn_questions' })).status, 404);
  assert.equal((await call({ action: 'kn_books' })).status, 200);
  await rejects(admin('kn_questions'), 'module_off');
  const page = (await call({ action: 'kn_books' })).body;
  assert.doesNotMatch(page, /href="\/questions"/, 'the menu leaves the switched-off part out');
  assert.match(page, /href="\/lectures"/);
});

/* ------------------------------------------------------------------ books */

test('books: save, address, drafts hidden, public page with Book JSON-LD, Markdown, languages, HEAD, filters', async () => {
  await setSite();
  await rejects(admin('kn_book_save', { book: { title: tri('') } }), 'no_title');
  await rejects(admin('kn_book_save', { book: { title: tri('X'), isbn: '123' } }), 'bad_isbn');
  const { book } = await admin('kn_book_save', { book: { title: tri('The Light of Guidance', 'হিদায়াতের আলো', 'نور الهداية'), subtitle: tri('Essays on the heart'), role: 'translator', publisher: 'Maktaba Test',
    year: 2024, pages: 212, isbn: '978-984-12345-6-7', language: 'Bangla', categories: ['Tazkiyah', 'tazkiyah', 'Essays'], description: tri('## Contents\n\nA **book** about the heart.\n\n<script>alert(1)</script>'),
    links: { buy: 'https://shop.example.com/b', read: 'javascript:alert(1)', pdf: 'https://files.example.com/b.pdf' }, cover: 'https://img.example.com/c.jpg' } });
  assert.equal(book.slug, 'the-light-of-guidance');
  assert.equal(book.status, 'draft');
  assert.deepEqual(book.categories, ['Tazkiyah', 'Essays']);
  assert.equal(book.links.read, '', 'unsafe links are dropped');
  assert.equal((await call({ action: 'kn_book', slug: book.slug })).status, 404, 'a draft is not public');
  await rejects(admin('kn_book_save', { book: { title: tri('Other'), slug: 'the-light-of-guidance' } }), 'slug_taken');
  const bn = await admin('kn_book_save', { book: { title: tri('', 'শুধু বাংলা নাম'), status: 'published' } });
  assert.match(bn.book.slug, /^book-[a-f0-9]{6}$/, 'a title only in Bangla gets a code address');

  const pub = (await admin('kn_book_save', { book: { ...book, status: 'published' } })).book;
  assert.equal(pub.slug, book.slug, 'the address stays when edited');
  assert.equal(pub.createdAt, book.createdAt);

  const list = await call({ action: 'kn_books' });
  assert.equal(list.status, 200);
  assert.equal(h1s(list.body), 1);
  assert.match(list.body, /The Light of Guidance/);
  assert.match(list.body, /<link rel="alternate" hreflang="bn" href="https:\/\/example\.com\/books\?lang=bn"/);
  assert.equal(list.headers.vary, 'Accept');
  assert.equal(ld(list.body)[0]['@type'], 'ItemList');
  const filtered = await call({ action: 'kn_books', category: 'Essays' });
  assert.match(filtered.body, /The Light of Guidance/);
  assert.doesNotMatch((await call({ action: 'kn_books', category: 'Nothing' })).body, /The Light of Guidance/);

  const one = await call({ action: 'kn_book', slug: book.slug });
  assert.equal(one.status, 200);
  assert.equal(h1s(one.body), 1);
  assert.doesNotMatch(one.body, /<script>alert/, 'Markdown is escaped');
  assert.match(one.body, /<strong>book<\/strong>/);
  const b = ld(one.body)[0];
  assert.equal(b['@type'], 'Book');
  assert.equal(b.translator.name, 'Shaykh Test', 'the role decides author / translator / editor');
  assert.equal(b.isbn, '978-984-12345-6-7');
  assert.equal(b.numberOfPages, 212);
  assert.match(one.body, /<link rel="canonical" href="https:\/\/example\.com\/books\/the-light-of-guidance"/);
  const ar = await call({ action: 'kn_book', slug: book.slug, lang: 'ar' });
  assert.match(ar.body, /<html lang="ar" dir="rtl">/);
  assert.match(ar.body, /نور الهداية/);
  const head = await call({ action: 'kn_book', slug: book.slug }, { method: 'HEAD' });
  assert.equal(head.status, 200);
  assert.equal(head.body, '', 'HEAD has no body');
  const md = await call({ action: 'kn_book_md', slug: book.slug });
  assert.match(md.headers['content-type'], /text\/markdown/);
  assert.match(md.body, /^# The Light of Guidance/);
  assert.match(md.body, /- Translator: Shaykh Test/);
  assert.match((await call({ action: 'kn_books_md' })).body, /\[The Light of Guidance\]\(https:\/\/example\.com\/books\/the-light-of-guidance\.md\)/);
  assert.match((await call({ action: 'sitemap' })).body, /https:\/\/example\.com\/books\/the-light-of-guidance/);
  assert.match((await call({ action: 'llms' })).body, /books\.md/);

  await admin('kn_book_delete', { id: bn.book.id });
  assert.ok(!(await admin('kn_books')).books.some((x: any) => x.id === bn.book.id));
});

/* ------------------------------------------------------------------ lectures */

test('lectures: series and parts, privacy-friendly players, VideoObject / AudioObject, unpublished hidden', async () => {
  await setSite();
  await rejects(admin('kn_lecture_save', { lecture: { title: tri('Bad'), media: { url: 'http://insecure.example.com/a.mp3' } } }), 'bad_media');
  const { series } = await admin('kn_series_save', { series: { title: tri('Tafsir of Juz Amma'), summary: tri('Short surahs explained'), published: true } });
  const l2 = (await admin('kn_lecture_save', { lecture: { title: tri('An-Naba'), seriesId: series.id, part: 2, published: true, date: '2026-01-08', minutes: 65, media: { url: 'https://www.youtube.com/watch?v=abcdefghijk' }, topics: ['Tafsir', 'Akhirah'], notes: tri('Notes **here**') } })).lecture;
  const l1 = (await admin('kn_lecture_save', { lecture: { title: tri('Introduction'), seriesId: series.id, part: 1, published: true, date: '2026-01-01', media: { url: 'https://archive.org/download/x/intro.mp3' } } })).lecture;
  const hidden = (await admin('kn_lecture_save', { lecture: { title: tri('Not yet'), seriesId: series.id, part: 3, published: false } })).lecture;
  const single = (await admin('kn_lecture_save', { lecture: { title: tri('Ramadan reminder'), published: true, date: '2026-03-01', media: { url: 'https://vimeo.com/123456789' }, topics: ['Ramadan'] } })).lecture;
  await rejects(admin('kn_lecture_save', { lecture: { title: tri('Clash'), slug: series.slug } }), 'slug_taken');

  const list = await call({ action: 'kn_lectures' });
  assert.equal(list.status, 200);
  assert.equal(h1s(list.body), 1);
  assert.match(list.body, /Tafsir of Juz Amma/);
  assert.match(list.body, /Ramadan reminder/);
  assert.doesNotMatch(list.body, /Not yet/);
  const byTopic = await call({ action: 'kn_lectures', topic: 'Akhirah' });
  assert.match(byTopic.body, /An-Naba/);
  assert.doesNotMatch(byTopic.body, /Ramadan reminder/);

  const sp = await call({ action: 'kn_lecture', slug: series.slug });
  assert.equal(sp.status, 200);
  assert.equal(h1s(sp.body), 1);
  assert.ok(sp.body.indexOf('Introduction') < sp.body.indexOf('An-Naba'), 'parts in order');
  assert.doesNotMatch(sp.body, /Not yet/);
  assert.equal(ld(sp.body)[0]['@type'], 'CreativeWorkSeries');

  const lp = await call({ action: 'kn_lecture', slug: l2.slug });
  assert.equal(h1s(lp.body), 1);
  assert.match(lp.body, /src="https:\/\/www\.youtube-nocookie\.com\/embed\/abcdefghijk\?rel=0"/);
  assert.doesNotMatch(lp.body, /<script src=/, 'no third-party scripts');
  assert.match(lp.body, /rel="prev"/, 'previous part');
  const v = ld(lp.body)[0];
  assert.equal(v['@type'], 'VideoObject');
  assert.equal(v.duration, 'PT1H5M');
  assert.equal(v.partOfSeries.name, 'Tafsir of Juz Amma');
  const audio = await call({ action: 'kn_lecture', slug: l1.slug });
  assert.match(audio.body, /<audio controls preload="none" src="https:\/\/archive\.org\/download\/x\/intro\.mp3">/);
  assert.equal(ld(audio.body)[0]['@type'], 'AudioObject');
  assert.match((await call({ action: 'kn_lecture', slug: single.slug })).body, /player\.vimeo\.com\/video\/123456789\?dnt=1/);
  assert.equal((await call({ action: 'kn_lecture', slug: hidden.slug })).status, 404);
  assert.match((await call({ action: 'kn_lecture_md', slug: series.slug })).body, /1\. \[Introduction\]/);
  assert.match((await call({ action: 'kn_lecture_md', slug: l2.slug })).body, /- Video: https:\/\/www\.youtube\.com\/watch\?v=abcdefghijk/);

  // A series switched to draft hides its lectures too; deleting it keeps them as single lectures
  await admin('kn_series_save', { series: { ...series, published: false } });
  assert.equal((await call({ action: 'kn_lecture', slug: l2.slug })).status, 404);
  await admin('kn_series_delete', { id: series.id });
  const after = (await admin('kn_lectures')).lectures.find((x: any) => x.id === l2.id);
  assert.equal(after.seriesId, '');
  assert.equal((await call({ action: 'kn_lecture', slug: l2.slug })).status, 200);

  const latest = JSON.parse((await call({ action: 'kn_latest' })).body);
  assert.ok(latest.lectures.length >= 1 && latest.lectures[0].title);
  assert.ok(Array.isArray(latest.books));
});

/* ------------------------------------------------------------------ events and invitations */

test('events: public listing upcoming then past, private hidden, Event JSON-LD, the calendar shows them', async () => {
  await setSite();
  await rejects(admin('kn_event_save', { event: { title: tri('No date') } }), 'no_start');
  const soon = (await admin('kn_event_save', { event: { title: tri('Friday talk at Baitul Aman'), start: day(3), end: day(3.1), venue: tri('Baitul Aman Mosque\nDhaka'), mapUrl: 'https://maps.example.com/x', visibility: 'public' } })).event;
  const later = (await admin('kn_event_save', { event: { title: tri('Online seminar'), start: day(10), online: 'https://live.example.com/s', visibility: 'public' } })).event;
  const past = (await admin('kn_event_save', { event: { title: tri('Last year conference'), start: day(-30), visibility: 'public' } })).event;
  const secret = (await admin('kn_event_save', { event: { title: tri('Private family majlis'), start: day(5), visibility: 'private' } })).event;

  const r = await call({ action: 'kn_events' });
  assert.equal(r.status, 200);
  assert.equal(h1s(r.body), 1);
  const b = r.body;
  assert.ok(b.indexOf('Friday talk') < b.indexOf('Online seminar') && b.indexOf('Online seminar') < b.indexOf('Last year conference'), 'upcoming (soonest first), then past');
  assert.doesNotMatch(b, /Private family majlis/);
  const graph = ld(b)[0]['@graph'];
  const ev = graph.find((x: any) => x.name === 'Friday talk at Baitul Aman');
  assert.equal(ev['@type'], 'Event');
  assert.equal(ev.eventAttendanceMode, 'https://schema.org/OfflineEventAttendanceMode');
  assert.equal(graph.find((x: any) => x.name === 'Online seminar').eventAttendanceMode, 'https://schema.org/OnlineEventAttendanceMode');
  assert.match(b, /id="invite"/, 'the invitation form');
  assert.match((await call({ action: 'kn_events_md' })).body, /## Upcoming\n\n- \*\*Friday talk/);

  assert.ok(CALENDAR_SOURCES.some(s => s.id === 'talks'));
  const from = day(0).slice(0, 10), to = day(20).slice(0, 10);
  const cal = await calendarData({ from, to, today: from });
  const mine = cal.events.filter((e: any) => e.source === 'talks').map((e: any) => e.title);
  assert.ok(mine.includes('Friday talk at Baitul Aman') && mine.includes('Private family majlis'), 'the owner sees private events in the calendar');
  assert.ok(!mine.includes('Last year conference'));
  for (const id of [soon.id, later.id, past.id, secret.id]) await admin('kn_event_delete', { id });
});

test('invitations: the public form (validation, honeypot, closed), inbox statuses, turning an accepted one into an event', async () => {
  await setSite();
  await saveKnowledgeSettings({ inviteOpen: true });
  assert.equal((await post('kn_invite', { name: 'A', phone: '0171', topic: 'x' })).status, 400);
  const before = (await invitations.list()).length;
  const bot = await post('kn_invite', { name: 'Robot', phone: '01711111111', topic: 'Spam', website: 'http://spam' });
  assert.equal(bot.status, 200, 'a robot gets the same answer');
  assert.equal((await invitations.list()).length, before, '… but nothing is saved');
  const ok = await post('kn_invite', { name: 'Imam Yusuf', org: 'Uttara Central Masjid', phone: '+8801711111111', email: 'imam@example.com', topic: 'Seerah evening', place: 'Uttara', audience: '300', preferredDate: day(20).slice(0, 10), message: 'Please come', lang: 'bn' });
  assert.equal(ok.status, 200);
  assert.match(JSON.parse(ok.body).message, /দাওয়াত/, 'thanked in the form\'s language');
  const inv = (await invitations.list()).find(x => x.name === 'Imam Yusuf')!;
  assert.equal(inv.status, 'new');
  assert.equal(inv.audience, 300);
  const bell = await collectEvents(Date.now(), true);
  assert.ok(bell.some(n => n.kind === 'invitation' && n.name === 'Imam Yusuf'), 'the owner is alerted in the bell');

  await rejects(admin('kn_invitation_event', { id: inv.id }), 'not_accepted');
  await admin('kn_invitation_save', { id: inv.id, status: 'accepted', notes: 'Call on Sunday' });
  const { event, invitation } = await admin('kn_invitation_event', { id: inv.id });
  assert.equal(event.visibility, 'private', 'made private: the owner checks it before showing it');
  assert.equal(event.title.bn, 'Seerah evening');
  assert.equal(event.invitationId, inv.id);
  assert.equal(invitation.eventId, event.id);
  assert.equal((await admin('kn_invitation_event', { id: inv.id })).event.id, event.id, 'only one event per invitation');
  await admin('kn_event_delete', { id: event.id });
  assert.equal((await invitations.get(inv.id))!.eventId, '', 'deleting the event frees the invitation');

  await saveKnowledgeSettings({ inviteOpen: false });
  assert.equal((await post('kn_invite', { name: 'Late', phone: '01711111111', topic: 'Late' })).status, 403);
  assert.doesNotMatch((await call({ action: 'kn_events' })).body, /data-action="kn_invite"/);
  await saveKnowledgeSettings({ inviteOpen: true });
  await admin('kn_invitation_delete', { id: inv.id });
});

/* ------------------------------------------------------------------ questions */

test('questions: ask form, private until published, first name only with consent, search, QAPage, email never shown', async () => {
  await setSite();
  await saveKnowledgeSettings({ qaOpen: true });
  assert.equal((await post('kn_ask', { question: 'short' })).status, 400);
  const n = (await questions.list()).length;
  await post('kn_ask', { question: 'A robot question that is long enough', website: 'x' });
  assert.equal((await questions.list()).length, n, 'honeypot: nothing saved');
  assert.equal((await post('kn_ask', { question: 'How should I make up missed fasts from Ramadan?', name: 'Md. Rahim Uddin', email: 'rahim@example.com', consent: true, category: 'worship', lang: 'en' })).status, 200);
  assert.equal((await post('kn_ask', { question: 'Is it allowed to recite Quran from a phone without wudu?', name: 'Secret Person', email: 'secret@example.com', consent: false, category: 'quran' })).status, 200);
  const all = await questions.list();
  const q1 = all.find(x => x.excerpt.startsWith('How should I make up'))!;
  const q2 = all.find(x => x.excerpt.startsWith('Is it allowed'))!;
  assert.equal(q1.status, 'new');
  assert.equal(q1.category, 'worship');
  assert.ok((await collectEvents(Date.now(), true)).some(x => x.kind === 'question'), 'bell');
  assert.doesNotMatch((await call({ action: 'kn_questions' })).body, /missed fasts/, 'not public before it is published');

  await rejects(admin('kn_question_save', { question: { id: q1.id, status: 'published' } }), 'no_answer');
  const a1 = (await admin('kn_question_save', { question: { id: q1.id, answer: tri('Make them up **before** the next Ramadan.') } })).question;
  assert.equal(a1.status, 'answered', 'an answer moves it to answered');
  const p1 = (await admin('kn_question_save', { question: { id: q1.id, status: 'published', title: tri('Making up missed Ramadan fasts', 'রমজানের কাজা রোজা') } })).question;
  assert.equal(p1.slug, 'making-up-missed-ramadan-fasts');
  const p2 = (await admin('kn_question_save', { question: { id: q2.id, status: 'published', answer: tri('Yes, touching the phone screen is not touching the mushaf.') } })).question;
  assert.ok(p2.slug.length >= 2);

  const list = await call({ action: 'kn_questions' });
  assert.equal(h1s(list.body), 1);
  assert.match(list.body, /Making up missed Ramadan fasts/);
  assert.match(list.body, /id="ask"/);
  const search = await call({ action: 'kn_questions', q: 'mushaf' });
  assert.match(search.body, /recite Quran/);
  assert.doesNotMatch(search.body, /Making up missed/);
  assert.match(search.body, /noindex/, 'search results are not indexed');
  assert.match((await call({ action: 'kn_questions', category: 'worship' })).body, /Making up missed/);

  const one = await call({ action: 'kn_question', slug: p1.slug });
  assert.equal(h1s(one.body), 1);
  assert.match(one.body, /Asked by: <b><bdi>Rahim<\/bdi><\/b>/, 'first name only, "Md." skipped');
  assert.doesNotMatch(one.body, /Uddin|rahim@example\.com/);
  const qa = ld(one.body)[0];
  assert.equal(qa['@type'], 'QAPage');
  assert.equal(qa.mainEntity.acceptedAnswer.author.name, 'Shaykh Test');
  assert.match((await call({ action: 'kn_question', slug: p1.slug, lang: 'bn' })).body, /রমজানের কাজা রোজা/);
  const two = await call({ action: 'kn_question', slug: p2.slug });
  assert.doesNotMatch(two.body, /Secret Person|Secret|secret@example\.com/, 'no consent: no name at all');
  assert.equal(ld(two.body)[0].mainEntity.author, undefined);
  for (const action of ['kn_questions_md', 'sitemap', 'llms']) assert.doesNotMatch((await call({ action })).body, /secret@example\.com|rahim@example\.com/);
  assert.match((await call({ action: 'kn_question_md', slug: p1.slug })).body, /## Answer \(Shaykh Test\)/);

  await rejects(admin('kn_question_reply', { id: q1.id }), 'no_mail');

  await saveKnowledgeSettings({ qaOpen: false });
  assert.equal((await post('kn_ask', { question: 'Is the form closed now for everyone?' })).status, 403);
  await saveKnowledgeSettings({ qaOpen: true });
  await admin('kn_question_delete', { id: q2.id });
  assert.equal((await call({ action: 'kn_question', slug: p2.slug })).status, 404);
});

/* ------------------------------------------------------------------ settings, maintenance, MCP */

test('settings save only the keys sent; maintenance mode covers the pages; MCP lists and runs the tools', async () => {
  await setSite();
  await saveKnowledgeSettings({ intro: { books: tri('My books, by the grace of Allah.') } });
  await saveKnowledgeSettings({ qaNote: tri('Answers can take a week.') });
  const s = (await admin('kn_settings')).settings;
  assert.equal(s.intro.books.en, 'My books, by the grace of Allah.', 'one section saving never wipes another');
  assert.equal(s.qaNote.en, 'Answers can take a week.');
  assert.match((await call({ action: 'kn_books' })).body, /My books, by the grace of Allah\./);

  await setSite(ALL_ON, { maintenance: { on: true, message: { en: 'Back after the update.', bn: '', ar: '' } } });
  for (const action of ['kn_books', 'kn_lectures', 'kn_events', 'kn_questions']) assert.equal((await call({ action })).status, 503, action);
  assert.equal((await call({ action: 'kn_books_md' })).status, 503);
  await setSite();

  const list = JSON.parse((await run(mcp, {}, { method: 'POST', body: { jsonrpc: '2.0', id: 1, method: 'tools/list' } })).body);
  const names = list.result.tools.map((t: any) => t.name);
  for (const n of ['list_books', 'list_lectures', 'list_events', 'search_answers', 'get_answer', 'get_profile']) assert.ok(names.includes(n), n);
  const r = JSON.parse((await run(mcp, {}, { method: 'POST', body: { jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name: 'search_answers', arguments: { query: 'ramadan' } } } })).body);
  assert.equal(r.result.isError, false);
  assert.match(r.result.content[0].text, /making-up-missed-ramadan-fasts/);
  assert.doesNotMatch(r.result.content[0].text, /rahim@example\.com/);
  const books = JSON.parse((await run(mcp, {}, { method: 'POST', body: { jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'list_books', arguments: {} } } })).body);
  assert.match(books.result.content[0].text, /The Light of Guidance/);

  await setSite({ off: ['knowledge'], v: 3 });
  const off = JSON.parse((await run(mcp, {}, { method: 'POST', body: { jsonrpc: '2.0', id: 4, method: 'tools/list' } })).body);
  assert.ok(!off.result.tools.some((t: any) => t.name === 'list_books'), 'module off: its tools are gone');
  const refused = JSON.parse((await run(mcp, {}, { method: 'POST', body: { jsonrpc: '2.0', id: 5, method: 'tools/call', params: { name: 'list_books', arguments: {} } } })).body);
  assert.equal(refused.result.isError, true);
  await setSite();
});

test('vercel.json routes the public addresses (pages, Markdown, Accept: text/markdown) and sends their Link headers', async () => {
  const { readFileSync } = await import('node:fs');
  const v = JSON.parse(readFileSync('vercel.json', 'utf8'));
  const dest = (src: string, md = false) => v.rewrites.find((r: any) => r.source === src && !!r.has === md)?.destination;
  for (const [p, a] of [['books', 'kn_books'], ['lectures', 'kn_lectures'], ['events', 'kn_events'], ['questions', 'kn_questions']]) {
    assert.equal(dest(`/${p}`), `/api/blog?action=${a}`);
    assert.equal(dest(`/${p}`, true), `/api/blog?action=${a}_md&neg=1`);
    assert.equal(dest(`/${p}.md`), `/api/blog?action=${a}_md`);
  }
  assert.equal(dest('/books/:slug([a-z0-9-]+)'), '/api/blog?action=kn_book&slug=:slug');
  assert.equal(dest('/questions/:slug([a-z0-9-]+).md'), '/api/blog?action=kn_question_md&slug=:slug');
  assert.ok(v.headers.some((h: any) => h.source === '/:p(books|lectures|events|questions)' && h.headers.some((x: any) => x.key === 'Vary')));
  assert.ok(v.redirects.every((r: any) => typeof r.destination === 'string'), 'nothing slipped into the redirects');
  const site = v.rewrites.findIndex((r: any) => r.source === '/:p(about|teaching|services|projects|media|contact|privacy|terms).md');
  assert.ok(v.rewrites.findIndex((r: any) => r.source === '/books.md') < site);
});
