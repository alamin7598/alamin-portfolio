/**
 * Community work in the shared dashboard parts (side effects, loaded with the module through modulesApi.ts):
 * campaign start / end days and volunteer tasks in Dashboard → Calendar, donations to check and new volunteers in
 * the bell. Every source only reads, and is skipped while its part is off.
 */
import { registerCalendarSource } from '../calendar.js';
import { registerNoteSource } from '../notifications.js';
import { featureOn } from '../../../shared/features.js';
import { t3 } from '../../../shared/community.js';
import type { CalendarEvent } from '../../../shared/calendar.js';
import { siteCtx } from './common.js';
import { campaignDays, loadIndex } from './campaigns.js';
import { donationsToCheck } from './donations.js';
import { listVolunteers } from './volunteers.js';

const inRange = (d: string, from: string, to: string) => !!d && d >= from && d <= to;

registerCalendarSource({
  id: 'campaigns',
  feature: 'community.campaigns',
  load: async ctx => {
    const out: CalendarEvent[] = [];
    for (const c of await campaignDays()) {
      const title = t3(c.title) || c.slug;
      if (inRange(c.startsOn, ctx.from, ctx.to)) out.push({ id: `cs:${c.id}`, source: 'campaigns', date: c.startsOn, title, sub: 'Starts', tone: 'community', status: c.status, page: 'campaigns' });
      if (c.endsOn && c.endsOn !== c.startsOn && inRange(c.endsOn, ctx.from, ctx.to)) out.push({ id: `ce:${c.id}`, source: 'campaigns', date: c.endsOn, title, sub: 'Ends', tone: 'community', status: c.status, page: 'campaigns' });
    }
    return out;
  },
});

registerCalendarSource({
  id: 'volunteer-tasks',
  feature: 'community.volunteers',
  load: async ctx => {
    const [vols, campaigns] = await Promise.all([listVolunteers(), loadIndex()]);
    const title = new Map(campaigns.map(c => [c.id, t3(c.title)]));
    return vols.filter(v => v.status !== 'inactive').flatMap(v => v.tasks.filter(t => !t.done && inRange(t.date, ctx.from, ctx.to)).map(t => ({
      id: `vt:${v.id}:${t.id}`, source: 'volunteer-tasks', date: t.date, title: t.title, sub: [v.name, t.campaignId ? title.get(t.campaignId) : ''].filter(Boolean).join(' · '),
      tone: (t.date < ctx.today ? 'overdue' : 'community') as CalendarEvent['tone'], page: 'volunteers',
    })));
  },
});

registerNoteSource(async () => {
  const { settings } = await siteCtx();
  if (!featureOn(settings, 'community.donations')) return [];
  return (await donationsToCheck()).filter(d => d.submittedAt).map(d => ({
    key: `dn:${d.id}:${d.txId}`, kind: 'donation' as const, name: d.name || 'Anonymous', ref: [d.method, d.txId].filter(Boolean).join(' · '), page: 'donations', amount: d.amount, currency: d.currency, at: d.submittedAt,
  }));
});

registerNoteSource(async () => {
  const { settings } = await siteCtx();
  if (!featureOn(settings, 'community.volunteers')) return [];
  return (await listVolunteers()).filter(v => v.status === 'new' && v.source === 'web').map(v => ({ key: `vl:${v.id}`, kind: 'volunteer' as const, name: v.name, ref: v.area, page: 'volunteers', at: v.createdAt }));
});
