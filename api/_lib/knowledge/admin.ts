/**
 * Dashboard actions of Knowledge (api/admin.ts sends every `kn_*` action here, after the admin and CSRF checks).
 * Each action belongs to a part of the module and answers 404 while that part is switched off.
 */
import { HttpError, origin as originOf, type Req } from '../http.js';
import { audit } from '../audit.js';
import { t3 } from '../../../shared/knowledge.js';
import { loadKnowledgeSettings, needPart, saveKnowledgeSettings, siteCtx } from './store.js';
import {
  books, deleteEvent, deleteSeries, events, invitationToEvent, invitations, lectures, questions, replyByEmail, saveBook, saveEvent, saveInvitation, saveLecture,
  saveQuestion, saveSeries, series,
} from './items.js';

const PART: [RegExp, string][] = [
  [/^kn_book/, 'knowledge.books'],
  [/^kn_(lecture|series)/, 'knowledge.lectures'],
  [/^kn_(event|invitation)/, 'knowledge.events'],
  [/^kn_question/, 'knowledge.qa'],
  [/^kn_settings/, 'knowledge'],
];

const found = <T>(x: T | null): T => { if (!x) throw new HttpError(404, 'Not found', 'not_found'); return x; };

export const knowledgeAction = async (req: Req, action: string, method: string, body: any, query: Record<string, unknown>): Promise<unknown> => {
  const get = method === 'GET' || method === 'HEAD';
  const post = method === 'POST';
  const part = PART.find(([re]) => re.test(action))?.[1];
  if (!part) throw new HttpError(404, 'Not found', 'not_found');
  const ctx = await siteCtx();
  needPart(ctx.settings, part);
  const id = String((post ? body?.id : query.id) || '');
  const gone = async (entity: string, summary: string) => audit(req, `${entity}.delete`, { entity, id, summary });

  switch (action) {
    case 'kn_settings': if (get) return { settings: await loadKnowledgeSettings() }; break;
    case 'kn_settings_save': if (post) return { settings: await saveKnowledgeSettings(body?.patch) }; break;

    case 'kn_books': if (get) return { books: await books.list() }; break;
    case 'kn_book': if (get) return { book: found(await books.get(id)) }; break;
    case 'kn_book_save': if (post) return { book: await saveBook(body?.book) }; break;
    case 'kn_book_delete': if (post) { const b = found(await books.get(id)); await books.remove(id); await gone('book', t3(b.title)); return { ok: true }; } break;

    case 'kn_lectures': if (get) return { series: await series.list(), lectures: await lectures.list() }; break;
    case 'kn_lecture': if (get) return { lecture: found(await lectures.get(id)) }; break;
    case 'kn_lecture_save': if (post) return { lecture: await saveLecture(body?.lecture) }; break;
    case 'kn_lecture_delete': if (post) { const x = found(await lectures.get(id)); await lectures.remove(id); await gone('lecture', t3(x.title)); return { ok: true }; } break;
    case 'kn_series_save': if (post) return { series: await saveSeries(body?.series) }; break;
    case 'kn_series_delete': if (post) { const s = found(await series.get(id)); await deleteSeries(id); await gone('series', t3(s.title)); return { ok: true }; } break;

    case 'kn_events': if (get) return { events: await events.list(), invitations: await invitations.list(), tz: ctx.tz }; break;
    case 'kn_event': if (get) return { event: found(await events.get(id)) }; break;
    case 'kn_event_save': if (post) return { event: await saveEvent(body?.event) }; break;
    case 'kn_event_delete': if (post) { const e = found(await events.get(id)); await deleteEvent(id); await gone('event', t3(e.title)); return { ok: true }; } break;
    case 'kn_invitation': if (get) return { invitation: found(await invitations.get(id)) }; break;
    case 'kn_invitation_save': if (post) return { invitation: await saveInvitation(body) }; break;
    case 'kn_invitation_event': if (post) return invitationToEvent(id, ctx.tz); break;
    case 'kn_invitation_delete': if (post) { const x = found(await invitations.get(id)); await invitations.remove(id); await gone('invitation', `${x.name} · ${x.topic}`); return { ok: true }; } break;

    case 'kn_questions': if (get) return { questions: await questions.list(), settings: await loadKnowledgeSettings() }; break;
    case 'kn_question': if (get) return { question: found(await questions.get(id)) }; break;
    case 'kn_question_save': if (post) return { question: await saveQuestion(body?.question) }; break;
    case 'kn_question_reply': if (post) return { question: await replyByEmail(id, originOf(req), ctx.name) }; break;
    case 'kn_question_delete': if (post) { found(await questions.get(id)); await questions.remove(id); await gone('question', 'Question deleted'); return { ok: true }; } break;
  }
  throw new HttpError(404, 'Not found', 'not_found');
};
