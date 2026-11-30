/**
 * Read-only MCP tools of Knowledge (api/mcp.ts lists them next to shared/agentTools.ts while their part is on):
 * published books, lectures, public events and published answers. Nothing private (no inbox, no names of people
 * who asked or invited, except an asker's first name they agreed to show).
 */
import type { AgentTool } from '../../../shared/agentTools.js';
import { featureOn } from '../../../shared/features.js';
import { categoryName, publicAsker, splitEvents, t3 } from '../../../shared/knowledge.js';
import { ToolInputError } from '../agent.js';
import { events, publicEvents, publicLectures, publishedBooks, publishedQuestions, questionBySlug } from './items.js';
import { questionMarkdown, searchQuestions } from './pages.js';
import { loadKnowledgeSettings, siteCtx } from './store.js';

type KTool = AgentTool & { part: string };
const query = { type: 'string', description: 'Words to look for. Leave empty to list everything (newest first).' };
const limit = { type: 'integer', minimum: 1, maximum: 50, default: 20 };

export const KNOWLEDGE_TOOLS: KTool[] = [
  { part: 'knowledge.books', name: 'list_books', title: 'Books', description: 'Books the site owner wrote, translated or edited: title, role, publisher, year, ISBN, language and links to buy, read online or download.',
    inputSchema: { type: 'object', properties: { query, limit }, additionalProperties: false } },
  { part: 'knowledge.lectures', name: 'list_lectures', title: 'Lectures & talks', description: 'Published lecture series and lectures (video and audio): title, series, date, length, topics, page and media links.',
    inputSchema: { type: 'object', properties: { query, topic: { type: 'string', description: 'Optional exact topic.' }, limit }, additionalProperties: false } },
  { part: 'knowledge.events', name: 'list_events', title: 'Events & speaking', description: 'Public upcoming and recent talks and events: title, start and end time (UTC and the owner\'s timezone), venue and online link. Invitations are sent through the form on the /events page.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false } },
  { part: 'knowledge.qa', name: 'search_answers', title: 'Search the questions & answers', description: 'Search published answers to questions people asked, by words or category. Returns the question, category, date and URL.',
    inputSchema: { type: 'object', properties: { query, category: { type: 'string', description: 'Optional category id.' }, limit }, additionalProperties: false } },
  { part: 'knowledge.qa', name: 'get_answer', title: 'Read an answer', description: 'The full published answer (Markdown) to one question, by its slug (the last part of /questions/<slug>).',
    inputSchema: { type: 'object', properties: { slug: { type: 'string', description: 'Slug from search_answers or the URL.' } }, required: ['slug'], additionalProperties: false } },
];

/** The tools whose part is switched on. */
export const knowledgeTools = (settings: unknown): AgentTool[] => KNOWLEDGE_TOOLS.filter(t => featureOn(settings as any, t.part)).map(({ part: _p, ...t }) => t);

const str = (v: unknown, max = 100) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const lim = (v: unknown) => Math.min(50, Math.max(1, Number.isInteger(v) ? Number(v) : 20));
const has = (words: string[], text: string) => words.every(w => text.toLowerCase().includes(w));

/** Runs a Knowledge tool; undefined when `name` is not one of them. */
export const runKnowledgeTool = async (origin: string, name: string, args: Record<string, unknown>, settings: unknown): Promise<unknown> => {
  const tool = KNOWLEDGE_TOOLS.find(t => t.name === name);
  if (!tool) return undefined;
  if (!featureOn(settings as any, tool.part)) throw new ToolInputError(`Unknown tool: ${name}`);
  const words = str(args.query).toLowerCase().split(/\s+/).filter(Boolean).slice(0, 8);
  switch (name) {
    case 'list_books': return (await publishedBooks()).filter(b => has(words, [b.title.en, b.title.bn, b.title.ar, b.subtitle.en, b.publisher, ...b.categories].join(' '))).slice(0, lim(args.limit)).map(b => ({
      title: t3(b.title), titleBn: b.title.bn || undefined, titleAr: b.title.ar || undefined, role: b.role, publisher: b.publisher || undefined, year: b.year || undefined, pages: b.pages || undefined,
      isbn: b.isbn || undefined, language: b.language || undefined, categories: b.categories, url: `${origin}/books/${b.slug}`, markdown: `${origin}/books/${b.slug}.md`,
      buy: b.links.buy || undefined, readOnline: b.links.read || undefined, freePdf: b.links.pdf || undefined,
    }));
    case 'list_lectures': {
      const d = await publicLectures();
      const sName = new Map(d.series.map(s => [s.id, t3(s.title)]));
      const topic = str(args.topic, 40);
      return {
        series: d.series.map(s => ({ title: t3(s.title), summary: t3(s.summary) || undefined, url: `${origin}/lectures/${s.slug}`, lectures: d.lectures.filter(x => x.seriesId === s.id).length })),
        lectures: d.lectures.filter(x => (!topic || x.topics.includes(topic)) && has(words, [x.title.en, x.title.bn, x.title.ar, x.summary.en, ...x.topics, sName.get(x.seriesId) || ''].join(' '))).slice(0, lim(args.limit)).map(x => ({
          title: t3(x.title), series: sName.get(x.seriesId), date: x.date || undefined, minutes: x.minutes || undefined, kind: x.media.kind, topics: x.topics,
          url: `${origin}/lectures/${x.slug}`, markdown: `${origin}/lectures/${x.slug}.md`, media: x.media.kind === 'none' ? undefined : x.media.url,
        })),
      };
    }
    case 'list_events': {
      const { tz } = await siteCtx();
      const list = (await Promise.all((await publicEvents()).map(e => events.get(e.id)))).filter(Boolean) as NonNullable<Awaited<ReturnType<typeof events.get>>>[];
      const { upcoming, past } = splitEvents(list);
      const row = (e: typeof list[number]) => ({
        title: t3(e.title), start: e.start, end: e.end || undefined, timezone: tz, cancelled: e.cancelled || undefined,
        venue: t3(e.venue).replace(/\n/g, ', ') || undefined, online: e.online || undefined, map: e.mapUrl || undefined, about: t3(e.description).slice(0, 600) || undefined,
      });
      const ks = await loadKnowledgeSettings();
      return { upcoming: upcoming.map(row), recent: past.slice(0, 10).map(row), page: `${origin}/events`, invite: ks.inviteOpen ? `${origin}/events#invite` : undefined };
    }
    case 'search_answers': {
      const ks = await loadKnowledgeSettings();
      return searchQuestions(await publishedQuestions(), words.join(' '), str(args.category, 34)).slice(0, lim(args.limit)).map(q => ({
        slug: q.slug, question: t3(q.title) || q.excerpt, category: q.category ? categoryName(ks, q.category) : undefined, askedBy: publicAsker(q) || undefined,
        published: q.publishedAt.slice(0, 10), url: `${origin}/questions/${q.slug}`, markdown: `${origin}/questions/${q.slug}.md`,
      }));
    }
    case 'get_answer': {
      const slug = str(args.slug, 80).toLowerCase();
      if (!slug) throw new ToolInputError('slug is required');
      const q = await questionBySlug(slug);
      if (!q) throw new ToolInputError(`No published answer with slug "${slug}"`);
      const [ks, { name: owner }] = await Promise.all([loadKnowledgeSettings(), siteCtx()]);
      return { slug, url: `${origin}/questions/${slug}`, markdown: questionMarkdown(origin, q, ks, owner) };
    }
  }
  return undefined;
};
