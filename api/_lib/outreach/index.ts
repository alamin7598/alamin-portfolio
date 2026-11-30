/**
 * Newsletter and the website assistant.
 * Plugged in through api/_lib/modulesApi.ts: dashboard actions (nl_, chat_…) via api/admin.ts, public actions via api/blog.ts.
 *
 * Public (vercel.json rewrites → /api/blog?action=…):
 *   GET|HEAD newsletter[&lang=]          /newsletter: the signup page        (marketing.newsletter on and email set up)
 *   GET|HEAD newsletter_md               /newsletter.md and "Accept: text/markdown"
 *   POST     newsletter_subscribe        the signup form (footer and /newsletter): honeypot, rate limit, double opt-in
 *   GET      newsletter_confirm&t=       /newsletter/confirm: the link in the confirmation email (HEAD changes nothing)
 *   GET|POST newsletter_unsub&t=[&do=resubscribe]  /newsletter/unsubscribe: the page, the button, one-click (RFC 8058)
 *   GET|POST newsletter_cron             Authorization: Bearer <CRON_SECRET>: auto-send new posts, continue sends
 *   GET|HEAD outreach_config             what the website shows (signup form, chat widget + greeting)
 *   POST     assistant_chat              one visitor message → the assistant's reply (communication.assistant on + key)
 */
import { timingSafeEqual } from 'node:crypto';
import { clientIp, HttpError, json, makeThrottle, origin as originOf, readBody, type Req, type Res } from '../http.js';
import { isConfigured } from '../store.js';
import { loadSiteDoc } from '../booking.js';
import { keepPrivate, maintenanceGate } from '../maintenance.js';
import { toMarkdown } from '../agent.js';
import { featureOn } from '../../../shared/features.js';
import { cleanAssistantSettings, cleanNewsletterSettings, inLang, outLang, sendCounts, subscribersCsv, type OutreachPublicConfig } from '../../../shared/outreach.js';
import type { AdminModule, PublicModule } from '../modulesApi.js';
import { loadOutreachSettings, mailReady, saveAssistantSettings, saveNewsletterSettings, siteName } from './common.js';
import {
  addSubscriber, autoSendPosts, confirmSubscription, deleteIssue, deleteSubscriber, issueFromPost, listIssues, loadIssue, loadSend, parseSignup,
  resubscribe, retryFailed, runBatch, runPending, saveIssue, setSubscriberStatus, startSend, subscribe, subscriberByToken, subscriberRows, testSend, unsubscribe, usageToday,
} from './newsletter.js';
import { assistantKey, assistantOn, assistantReply, chatToLead, deleteChat, listChats, loadChat, tryAssistant } from './assistant.js';
import { renderResultPage, renderSignupPage, signupMarkdown } from './pages.js';
import { loadIndex } from '../blog.js';
import { isLive } from '../../../shared/blog.js';

const NL = 'marketing.newsletter';
const AS = 'communication.assistant';
const siteSettings = async () => (isConfigured() ? (await loadSiteDoc().catch(() => null))?.data.settings : undefined);

/* ------------------------------------------------------------------ dashboard */

const need = (settings: unknown, part: string) => {
  if (!featureOn(settings as any, part)) throw new HttpError(404, 'This part is switched off (Settings → Modules).', 'feature_off');
};

export const outreachAdmin: AdminModule = {
  prefixes: ['nl_', 'chat_'],
  run: async (req, action, method, body, query) => {
    const get = method === 'GET';
    const settings = await siteSettings();
    const origin = originOf(req);
    if (action.startsWith('nl_')) {
      need(settings, NL);
      switch (action) {
        case 'nl_overview': if (get) {
          // Opening the page also does the newsletter's background work: new posts (auto-send) start sending.
          await autoSendPosts(origin).catch(e => console.error('Newsletter auto-send', e?.message || e));
          const [s, subscribers, issues, ready, usage, posts] = await Promise.all([loadOutreachSettings(true), subscriberRows(), listIssues(), mailReady(), usageToday(), loadIndex()]);
          return {
            settings: s.newsletter, subscribers, issues, mailReady: ready, sentToday: usage.mail,
            posts: posts.filter(p => isLive(p)).slice(0, 60).map(p => ({ id: p.id, title: p.title, publishAt: p.publishAt })),
          };
        } break;
        case 'nl_settings': if (get) return { settings: (await loadOutreachSettings(true)).newsletter, mailReady: await mailReady() }; break;
        case 'nl_settings_save': if (!get) return { settings: (await saveNewsletterSettings(cleanNewsletterSettings(body?.settings, (await loadOutreachSettings(true)).newsletter))).newsletter }; break;
        case 'nl_sub_add': if (!get) return { subscriber: await addSubscriber(body) }; break;
        case 'nl_sub_delete': if (!get) { await deleteSubscriber(body?.id); return { ok: true }; } break;
        case 'nl_sub_unsub': if (!get) { await setSubscriberStatus(body?.id, 'unsubscribed'); return { ok: true }; } break;
        case 'nl_export': if (get) return { csv: subscribersCsv(await subscriberRows()) }; break;
        case 'nl_issue': if (get) {
          const issue = await loadIssue(query.id);
          const rec = await loadSend(issue.id);
          return { issue, send: rec ? { target: rec.target, createdAt: rec.createdAt, finishedAt: rec.finishedAt, counts: sendCounts(rec), failed: rec.recipients.filter(r => r.st === 'f').slice(0, 50).map(r => ({ email: r.email, err: r.err || '' })) } : null };
        } break;
        case 'nl_issue_save': if (!get) return { issue: await saveIssue(body?.issue) }; break;
        case 'nl_issue_delete': if (!get) { await deleteIssue(body?.id); return { ok: true }; } break;
        case 'nl_issue_from_post': if (!get) return { issue: await issueFromPost(body?.postId, origin) }; break;
        case 'nl_test': if (!get) return await testSend(body, origin); break;
        case 'nl_send_start': if (!get) { const r = await startSend(body?.id, body?.target); return { issue: r.issue, counts: sendCounts(r.record), resumed: r.resumed }; } break;
        case 'nl_send_batch': if (!get) return await runBatch(body?.id, origin); break;
        case 'nl_send_retry': if (!get) return { counts: await retryFailed(body?.id) }; break;
      }
      throw new HttpError(404, 'Not found', 'not_found');
    }
    need(settings, AS);
    switch (action) {
      case 'chat_overview': if (get) {
        const [s, chats, usage] = await Promise.all([loadOutreachSettings(true), listChats(), usageToday()]);
        return { settings: s.assistant, chats, keySet: !!assistantKey(), messagesToday: usage.chat };
      } break;
      case 'chat_get': if (get) { const chat = await loadChat(query.id); if (!chat) throw new HttpError(404, 'Conversation not found', 'not_found'); const { ipHash: _h, ...rest } = chat; return { chat: rest }; } break;
      case 'chat_delete': if (!get) { await deleteChat(body?.id); return { ok: true }; } break;
      case 'chat_lead': if (!get) { const r = await chatToLead(body); return { leadId: r.lead.id }; } break;
      case 'chat_settings': if (get) return { settings: (await loadOutreachSettings(true)).assistant, keySet: !!assistantKey() }; break;
      case 'chat_settings_save': if (!get) return { settings: (await saveAssistantSettings(cleanAssistantSettings(body?.settings))).assistant }; break;
      case 'chat_try': if (!get) return await tryAssistant(body, origin, settings); break;
    }
    throw new HttpError(404, 'Not found', 'not_found');
  },
};

/* ------------------------------------------------------------------ website */

const HTML = 'text/html; charset=utf-8';
const MD = 'text/markdown; charset=utf-8';
const send = (res: Res, status: number, type: string, body: string, cache: string, head = false) => {
  res.status(status);
  res.setHeader('Content-Type', type);
  res.setHeader('Cache-Control', cache);
  res.send(head ? '' : body);
};
const signups = makeThrottle({ max: 5, windowMs: 60 * 60_000, globalMax: 200, message: 'Too many signups from here. Please try again later.' });
const links = makeThrottle({ max: 30, windowMs: 10 * 60_000, globalMax: 2000 });
const chats = makeThrottle({ max: 12, windowMs: 60_000, globalMax: 600, message: 'Please slow down a little and try again in a minute.' });
const safeEqual = (a: string, b: string) => { const x = Buffer.from(a), y = Buffer.from(b); return x.length === y.length && timingSafeEqual(x, y); };

/** The signup is offered: the part is on and email sending is set up. */
export const newsletterOn = async (settings: unknown) => isConfigured() && featureOn(settings as any, NL) && (await mailReady());

const notFound = (res: Res, origin: string, md: boolean, head: boolean) => (md
  ? send(res, 404, MD, toMarkdown(origin, '/', 'Not found', `See the home page: ${origin}/index.md`), 'no-store', head)
  : send(res, 404, HTML, `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>Not found</title></head><body style="font-family:system-ui;background:#030014;color:#e2e8f0;display:grid;place-items:center;min-height:100vh;margin:0"><main><h1>Not found</h1><p><a style="color:#f0abfc" href="/">Home</a></p></main></body></html>`, 'public, s-maxage=60', head));

export const outreachPublic: PublicModule = {
  actions: ['newsletter', 'newsletter_md', 'newsletter_subscribe', 'newsletter_confirm', 'newsletter_unsub', 'newsletter_cron', 'outreach_config', 'assistant_chat'],
  route: async (req: Req, res: Res, action: string, origin: string, settings: unknown): Promise<void> => {
    const read = req.method === 'GET' || req.method === 'HEAD';
    const head = req.method === 'HEAD';
    const l = outLang(req.query.lang);

    if (action === 'outreach_config' && read) {
      const [nl, as] = await Promise.all([newsletterOn(settings), isConfigured() ? assistantOn(settings) : Promise.resolve(false)]);
      const cfg: OutreachPublicConfig = { newsletter: nl, assistant: { on: as, greeting: as ? (await loadOutreachSettings()).assistant.greeting : { en: '', bn: '', ar: '' } } };
      return json(res, 200, cfg, { 'Cache-Control': 'public, max-age=60, s-maxage=60' });
    }

    if ((action === 'newsletter' || action === 'newsletter_md') && read) {
      const md = action === 'newsletter_md';
      const gate = await maintenanceGate(req, res, settings, md ? 'md' : 'html');
      if (gate.handled) return;
      if (gate.bypass) keepPrivate(res);
      res.setHeader('Vary', 'Accept');
      if (!(await newsletterOn(settings))) return notFound(res, origin, md, head);
      if (md) return send(res, 200, MD, signupMarkdown(origin), req.query.neg ? 'private, no-store' : 'public, max-age=0, s-maxage=300', head);
      return send(res, 200, HTML, renderSignupPage(l, origin, siteName(settings)), 'public, max-age=0, s-maxage=300', head);
    }

    if (action === 'newsletter_subscribe' && req.method === 'POST') {
      if (!(await newsletterOn(settings))) throw new HttpError(404, 'The newsletter is not available right now.', 'not_found');
      signups(clientIp(req));
      const input = parseSignup(await readBody(req, 4_000));
      if (input) await subscribe(input, clientIp(req), origin);
      return json(res, 200, { ok: true });
    }

    if (action === 'newsletter_confirm' && read) {
      res.setHeader('X-Robots-Tag', 'noindex, nofollow');
      if (!isConfigured() || !featureOn(settings as any, NL)) return notFound(res, origin, false, head);
      // Link checkers in mail apps send HEAD: answered, but nothing is confirmed.
      if (head) return send(res, 200, HTML, '', 'no-store', true);
      links(clientIp(req));
      const r = await confirmSubscription(req.query.t, origin);
      const lang = r.sub?.lang || l;
      const welcome = r.result === 'confirmed' ? inLang((await loadOutreachSettings()).newsletter.welcome, lang) : '';
      const kind = r.result;
      return send(res, kind === 'invalid' ? 404 : 200, HTML, renderResultPage({ l: lang, origin, site: siteName(settings), path: '/newsletter/confirm', status: 200, kind, welcome }), 'no-store');
    }

    if (action === 'newsletter_unsub' && (read || req.method === 'POST')) {
      // Unsubscribing always works, even while the newsletter is switched off: earlier emails carry the link.
      res.setHeader('X-Robots-Tag', 'noindex, nofollow');
      if (!isConfigured()) return notFound(res, origin, false, head);
      if (head) return send(res, 200, HTML, '', 'no-store', true);
      links(clientIp(req));
      const site = siteName(settings);
      const token = String(req.query.t || '');
      const base = { origin, site, path: '/newsletter/unsubscribe', status: 200, token };
      if (req.method === 'POST' && req.query.do === 'resubscribe') {
        if (!featureOn(settings as any, NL)) return notFound(res, origin, false, false);
        const s = await resubscribe(token);
        if (!s) return send(res, 404, HTML, renderResultPage({ ...base, l, kind: 'invalid' }), 'no-store');
        return send(res, 200, HTML, renderResultPage({ ...base, l: req.query.lang ? l : s.lang, kind: s.status === 'confirmed' ? 'resub_done' : 'unsub_done', canResub: false }), 'no-store');
      }
      if (req.method === 'POST') {
        // The button on the page, or a mail app's one-click unsubscribe (body "List-Unsubscribe=One-Click").
        const s = await unsubscribe(token);
        if (!s) return send(res, 404, HTML, renderResultPage({ ...base, l, kind: 'invalid' }), 'no-store');
        return send(res, 200, HTML, renderResultPage({ ...base, l: req.query.lang ? l : s.lang, kind: 'unsub_done', canResub: !!s.confirmedAt && featureOn(settings as any, NL) }), 'no-store');
      }
      const s = await subscriberByToken(token);
      if (!s) return send(res, 404, HTML, renderResultPage({ ...base, l, kind: 'invalid' }), 'no-store');
      const lang = req.query.lang ? l : s.lang;
      if (s.status === 'unsubscribed') return send(res, 200, HTML, renderResultPage({ ...base, l: lang, kind: 'unsub_done', canResub: !!s.confirmedAt && featureOn(settings as any, NL) }), 'no-store');
      return send(res, 200, HTML, renderResultPage({ ...base, l: lang, kind: 'unsub_ask', email: s.email }), 'no-store');
    }

    if (action === 'newsletter_cron' && (read || req.method === 'POST')) {
      const secret = String(process.env.CRON_SECRET || '');
      const given = String(req.headers.authorization || '').replace(/^Bearer\s+/i, '').trim();
      if (!secret || secret.length < 16 || !safeEqual(given, secret)) throw new HttpError(401, 'Unauthorized', 'unauthorized');
      if (!isConfigured() || !featureOn(settings as any, NL)) return json(res, 200, { off: true });
      const live = String(process.env.SITE_URL || '').trim().replace(/\/+$/, '') || origin;
      const made = await autoSendPosts(live);
      const ran = await runPending(live, 20_000);
      return json(res, 200, { started: made.length, batches: ran.length, sent: ran.reduce((n, r) => Math.max(n, r.sent), 0) });
    }

    if (action === 'assistant_chat' && req.method === 'POST') {
      if (!isConfigured()) throw new HttpError(404, 'The assistant is not available.', 'not_found');
      chats(clientIp(req));
      const body = await readBody(req, 8_000);
      if (String(body?.website || '').trim()) return json(res, 200, { id: '', reply: '' });
      return json(res, 200, await assistantReply(body, clientIp(req), origin, settings));
    }

    throw new HttpError(404, 'Not found', 'not_found');
  },
  sitemapUrls: async (origin, settings) => ((await newsletterOn(settings)) ? [{ loc: `${origin}/newsletter`, lastmod: new Date().toISOString().slice(0, 10), pri: '0.4' }] : []),
  llms: async (origin, settings) => ((await newsletterOn(settings)) ? [{ title: 'Newsletter', url: `${origin}/newsletter.md`, about: 'Subscribe to new articles and updates by email (double opt-in, one-click unsubscribe).' }] : []),
};
