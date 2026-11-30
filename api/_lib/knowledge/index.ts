/**
 * Knowledge: books, lectures & talks, events & speaking (with invitation requests), Q&A.
 * Plugged in through api/_lib/modulesApi.ts: dashboard actions (kn_…) via api/admin.ts, public pages and forms via
 * api/blog.ts. This file also adds events to Dashboard → Calendar (registerCalendarSource).
 */
import type { AdminModule, PublicModule } from '../modulesApi.js';
import { registerCalendarSource } from '../calendar.js';
import { ownerDateOf } from '../schedule.js';
import { t3 } from '../../../shared/knowledge.js';
import { knowledgeAction } from './admin.js';
import { KNOWLEDGE_ACTIONS, knowledgeLlms, knowledgeRoute, knowledgeSitemapUrls } from './route.js';
import { events } from './items.js';

export const knowledgeAdmin: AdminModule = {
  prefixes: ['kn_'],
  maxBody: 300_000,
  run: knowledgeAction,
};

export const knowledgePublic: PublicModule = {
  actions: KNOWLEDGE_ACTIONS,
  route: knowledgeRoute,
  sitemapUrls: knowledgeSitemapUrls,
  llms: knowledgeLlms,
};

const hhmm = (ms: number, tz: string) => {
  try { return new Intl.DateTimeFormat('en-GB', { timeZone: tz, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(ms)); }
  catch { return new Date(ms).toISOString().slice(11, 16); }
};

/** Dashboard → Calendar: every event (public and private) in the owner's timezone; cancelled ones are left out. */
registerCalendarSource({
  id: 'talks',
  feature: 'knowledge.events',
  load: async ctx => (await events.list()).flatMap(e => {
    const ms = Date.parse(e.start);
    if (e.cancelled || !Number.isFinite(ms)) return [];
    const date = ownerDateOf(ms, ctx.tz);
    if (date < ctx.from || date > ctx.to) return [];
    const end = e.end ? Date.parse(e.end) : NaN;
    return [{
      id: `kn:${e.id}`, source: 'talks', date, time: hhmm(ms, ctx.tz), ...(Number.isFinite(end) ? { endTime: hhmm(end, ctx.tz) } : {}),
      title: t3(e.title), sub: t3(e.venue).split('\n')[0] || (e.online ? 'Online' : undefined), tone: 'talk' as const, page: 'events',
    }];
  }),
});
