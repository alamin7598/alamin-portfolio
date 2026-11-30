import { clientIp, HttpError, json, makeThrottle, readBody, type Req, type Res } from '../http.js';
import { isConfigured } from '../store.js';
import { isAdmin } from '../auth.js';
import { keepPrivate, maintenanceGate } from '../maintenance.js';
import { toMarkdown } from '../agent.js';
import { gatewayOn, startCheckout } from '../gateway.js';
import { currencyOf } from '../../../shared/billing.js';
import { FUNDS, fundName, publicDonors, t3, type CLang, type Campaign, type CampaignSummary } from '../../../shared/community.js';
import { langOf, loadCommunitySettings, partOn, payInfo, siteCtx } from './common.js';
import { campaignBySlug, publicCampaigns } from './campaigns.js';
import { allDonations, campaignAmounts, createDonation, donationByToken, listDonations, loadTotals, receiptLink, submitPayment } from './donations.js';
import { campaignBooks } from './spending.js';
import { signUp } from './volunteers.js';
import {
  campaignMarkdown, campaignsMarkdown, communityNotFound, donateMarkdown, formMessage, renderCampaign, renderCampaignList, renderDonate, renderDonationPage,
  renderReport, renderVolunteer, volunteerMarkdown, type DonateView,
} from './pages.js';

/**
 * Public side of Community work, served by api/blog.ts (vercel.json maps the addresses):
 *   GET|HEAD campaigns / campaigns_md            /campaigns, /campaigns.md
 *   GET|HEAD campaign / campaign_md &slug=       /campaigns/<slug>, /campaigns/<slug>.md (?preview=1 for the owner)
 *   GET|HEAD campaign_report &slug=              /campaigns/<slug>/report (printable impact report)
 *   GET|HEAD donate_page / donate_md             /donate, /donate.md
 *   GET|HEAD volunteer_page / volunteer_md       /volunteer, /volunteer.md
 *   GET|HEAD donation_page &t=                   /donation?t=… the donor's private status and receipt page
 *   POST     com_donate, com_pay, com_checkout   the donate form, a transaction ID sent later, online payment
 *   POST     com_volunteer                       the volunteer sign-up
 *   GET|HEAD com_home                            running campaigns for the website's home section (JSON)
 * Every address answers 404 while its part is off (Settings → Modules); pages respect maintenance mode.
 */
export const COMMUNITY_ACTIONS = ['campaigns', 'campaigns_md', 'campaign', 'campaign_md', 'campaign_report', 'donate_page', 'donate_md', 'volunteer_page', 'volunteer_md',
  'donation_page', 'com_donate', 'com_pay', 'com_checkout', 'com_volunteer', 'com_home'];
const PAGES = new Set(['campaigns', 'campaigns_md', 'campaign', 'campaign_md', 'campaign_report', 'donate_page', 'donate_md', 'volunteer_page', 'volunteer_md', 'donation_page']);

const send = (res: Res, status: number, type: string, body: string, cache: string, head = false) => {
  res.status(status);
  res.setHeader('Content-Type', type);
  res.setHeader('Cache-Control', cache);
  res.send(head ? '' : body);
};
const HTML = 'text/html; charset=utf-8';
const MD = 'text/markdown; charset=utf-8';
const LIST_CACHE = 'public, max-age=0, s-maxage=120, stale-while-revalidate=300';
const forms = makeThrottle({ max: 8, windowMs: 60 * 60_000, globalMax: 400, message: 'Too many tries from here. Please try again later.' });
const checks = makeThrottle({ max: 120, windowMs: 60_000, globalMax: 3000 });

/** What each running campaign lets people give to (for the donate forms). */
const donateOptions = async (list: CampaignSummary[], settings: unknown, withGeneral: boolean, l: CLang, cfgCurrency: string): Promise<DonateView['options']> => {
  const zakat = partOn(settings, 'community.zakat');
  const open = (funds: CampaignSummary['funds']) => funds.filter(f => f !== 'zakat' || zakat);
  return [
    ...(withGeneral ? [{ slug: '', title: formTitle(l), funds: FUNDS.filter(f => f !== 'zakat' || zakat), currency: cfgCurrency }] : []),
    ...list.filter(c => c.status === 'running' && open(c.funds).length).map(c => ({ slug: c.slug, title: t3(c.title, l), funds: open(c.funds), currency: c.currency })),
  ];
};
const formTitle = (l: CLang) => ({ en: 'Where most needed', bn: 'যেখানে বেশি প্রয়োজন', ar: 'حيث تشتد الحاجة' }[l]);

export const communityRoute = async (req: Req, res: Res, action: string, origin: string, settings: unknown) => {
  const read = req.method === 'GET' || req.method === 'HEAD';
  const head = req.method === 'HEAD';
  const l = langOf(req.query.lang);
  const on = (part: string) => isConfigured() && partOn(settings, part);
  const modOn = on('community.campaigns');

  if (PAGES.has(action)) {
    if (!read) throw new HttpError(405, 'Method not allowed', 'bad_method');
    const gate = await maintenanceGate(req, res, settings, action.endsWith('_md') ? 'md' : 'html');
    if (gate.handled) return;
    if (gate.bypass) keepPrivate(res);
  }
  const ctx = modOn ? await siteCtx() : { name: '', tz: 'Asia/Dhaka' } as Awaited<ReturnType<typeof siteCtx>>;
  const notFound = (md = false, cache = 'public, s-maxage=60') => (md
    ? send(res, 404, MD, toMarkdown(origin, '/', 'Not found', `See the home page: ${origin}/index.md`), 'no-store', head)
    : send(res, 404, HTML, communityNotFound(origin, l, ctx.name), cache, head));

  /* ---- /campaigns ---- */
  if (action === 'campaigns' || action === 'campaigns_md') {
    res.setHeader('Vary', 'Accept');
    if (!modOn) return notFound(action === 'campaigns_md');
    const [list, totals, cfg] = await Promise.all([publicCampaigns(), loadTotals(true), loadCommunitySettings(true)]);
    const items = list.map(c => ({ ...c, amounts: campaignAmounts(totals, c) }));
    if (action === 'campaigns_md') return send(res, 200, MD, campaignsMarkdown(items, origin, cfg), req.query.neg ? 'private, no-store' : LIST_CACHE, head);
    return send(res, 200, HTML, renderCampaignList(items, origin, l, { cfg, name: ctx.name, donate: on('community.donations'), volunteer: on('community.volunteers') }), LIST_CACHE, head);
  }

  /* ---- /campaigns/<slug> and its report ---- */
  if (action === 'campaign' || action === 'campaign_md' || action === 'campaign_report') {
    res.setHeader('Vary', 'Accept');
    const slug = String(req.query.slug || '').toLowerCase().slice(0, 80);
    const preview = action === 'campaign' && req.query.preview === '1' && modOn && (await isAdmin(req).catch(() => false));
    const c = modOn ? await campaignBySlug(slug, { drafts: preview }).catch(() => null) : null;
    if (!c) return notFound(action === 'campaign_md');
    const cfg = await loadCommunitySettings(true);
    const totals = await loadTotals(true);
    const amounts = campaignAmounts(totals, c);
    const reportOn = on('community.reports') && c.report.published;
    const books = reportOn || (preview && on('community.reports')) ? await campaignBooks(c.id).then(b => ({ received: b.received, spent: b.spent, spending: b.spending })).catch(() => null) : null;
    if (action === 'campaign_report') {
      if (!books || !reportOn) return notFound();
      return send(res, 200, HTML, renderReport(c, books, origin, l, { cfg, name: ctx.name }), LIST_CACHE, head);
    }
    const donating = on('community.donations') && c.status === 'running';
    if (action === 'campaign_md') return send(res, 200, MD, campaignMarkdown(c, origin, { cfg, amounts, books, donate: donating }), req.query.neg ? 'private, no-store' : LIST_CACHE, head);
    const pay = donating ? await payInfo() : null;
    const options = donating ? await donateOptions([c], settings, false, l, cfg.currency) : [];
    const donors = on('community.donor-list') ? publicDonors(await listDonations(c.id), cfg.donorAmounts, 60) : null;
    if (preview || c.status === 'draft' || c.status === 'archived') res.setHeader('X-Robots-Tag', 'noindex, nofollow');
    const html = renderCampaign(c as Campaign, origin, l, {
      cfg, name: ctx.name, amounts, books, donors, preview,
      donate: donating && options.length ? { cfg, pay: pay!, gateway: gatewayOn(settings), options, selected: c.slug } : null,
      volunteer: on('community.volunteers') && c.status === 'running' && c.volunteers,
    });
    return send(res, 200, HTML, html, preview ? 'private, no-store' : 'public, max-age=0, s-maxage=60, stale-while-revalidate=60', head);
  }

  /* ---- /donate ---- */
  if (action === 'donate_page' || action === 'donate_md') {
    res.setHeader('Vary', 'Accept');
    if (!on('community.donations')) return notFound(action === 'donate_md');
    const [list, cfg, pay] = await Promise.all([publicCampaigns(), loadCommunitySettings(true), payInfo()]);
    if (action === 'donate_md') return send(res, 200, MD, donateMarkdown(origin, { cfg, campaigns: list.filter(c => c.status === 'running'), pay }), req.query.neg ? 'private, no-store' : LIST_CACHE, head);
    const options = await donateOptions(list, settings, true, l, cfg.currency);
    const selected = String(req.query.campaign || '').toLowerCase().slice(0, 80);
    const donors = on('community.donor-list') ? publicDonors(await allDonations(), cfg.donorAmounts, 40) : null;
    return send(res, 200, HTML, renderDonate(origin, l, { cfg, name: ctx.name, donors, donate: { cfg, pay, gateway: gatewayOn(settings), options, selected } }), 'public, max-age=0, s-maxage=60', head);
  }

  /* ---- /volunteer ---- */
  if (action === 'volunteer_page' || action === 'volunteer_md') {
    res.setHeader('Vary', 'Accept');
    if (!on('community.volunteers')) return notFound(action === 'volunteer_md');
    const [list, cfg] = await Promise.all([publicCampaigns(), loadCommunitySettings(true)]);
    const campaigns = list.filter(c => c.status === 'running' && c.volunteers).map(c => ({ slug: c.slug, title: t3(c.title, l) }));
    if (action === 'volunteer_md') return send(res, 200, MD, volunteerMarkdown(origin, { cfg, campaigns }), req.query.neg ? 'private, no-store' : LIST_CACHE, head);
    return send(res, 200, HTML, renderVolunteer(origin, l, { cfg, name: ctx.name, campaigns, selected: String(req.query.campaign || '').toLowerCase().slice(0, 80) }), LIST_CACHE, head);
  }

  /* ---- /donation?t=… (private: never cached, never indexed, no referrer) ---- */
  if (action === 'donation_page') {
    res.setHeader('X-Robots-Tag', 'noindex, nofollow');
    res.setHeader('Referrer-Policy', 'no-referrer');
    if (!on('community.donations')) return notFound(false, 'no-store');
    checks(clientIp(req));
    const found = await donationByToken(req.query.t).catch(() => null);
    if (!found) return notFound(false, 'no-store');
    const [cfg, pay] = await Promise.all([loadCommunitySettings(), payInfo()]);
    return send(res, 200, HTML, renderDonationPage(found.donation, found.campaign, origin, l, { cfg, name: ctx.name, pay, gateway: gatewayOn(settings), tz: ctx.tz }), 'private, no-store', head);
  }

  /* ---- forms ---- */
  if (action === 'com_donate' && req.method === 'POST') {
    if (!on('community.donations')) throw new HttpError(404, 'Donations are not open.', 'not_found');
    forms(clientIp(req));
    const body = await readBody(req, 20_000);
    const bl = langOf(body?.lang);
    if (String(body?.website || '').trim()) return json(res, 200, { ok: true, message: formMessage(bl, 'thanks') });
    const { donation, redirect } = await createDonation(body, origin);
    if (redirect) return json(res, 200, { ok: true, redirect });
    return json(res, 200, { ok: true, message: formMessage(bl, 'thanks'), link: receiptLink(origin, donation, bl), linkLabel: formMessage(bl, 'yourLink') });
  }
  if (action === 'com_pay' && req.method === 'POST') {
    if (!on('community.donations')) throw new HttpError(404, 'Donation not found', 'not_found');
    forms(clientIp(req));
    const body = await readBody(req, 10_000);
    await submitPayment(body?.token, body, origin);
    return json(res, 200, { ok: true });
  }
  if (action === 'com_checkout' && req.method === 'POST') {
    if (!on('community.donations')) throw new HttpError(404, 'Donation not found', 'not_found');
    forms(clientIp(req));
    const body = await readBody(req, 5_000);
    const { donation: d, campaign } = await donationByToken(body?.token);
    if (d.status !== 'pending') throw new HttpError(409, 'This donation is not waiting for a payment.', 'not_pending');
    const cfg = await loadCommunitySettings();
    const go = gatewayOn(settings) ? await startCheckout({
      purpose: 'donation', refId: `${d.campaignId || 'general'}.${d.id}`, amount: d.amount / 10 ** currencyOf(d.currency).decimals, currency: d.currency,
      title: `${fundName(cfg, d.fund, 'en')} — ${campaign ? t3(campaign.title) : 'Where most needed'}`,
      customer: { name: d.anonymous ? undefined : d.name || undefined, email: d.email || undefined, phone: d.phone || undefined }, returnUrl: receiptLink(origin, d),
    }).catch(() => null) : null;
    return json(res, 200, go?.url ? { ok: true, redirect: go.url } : { ok: false, message: formMessage(d.lang, 'noPay') });
  }
  if (action === 'com_volunteer' && req.method === 'POST') {
    if (!on('community.volunteers')) throw new HttpError(404, 'Volunteer sign-up is not open.', 'not_found');
    forms(clientIp(req));
    const body = await readBody(req, 20_000);
    const bl = langOf(body?.lang);
    if (String(body?.website || '').trim()) return json(res, 200, { ok: true, message: formMessage(bl, 'volThanks') });
    if (body?.consent !== true) throw new HttpError(400, 'Please agree to be contacted about volunteering.', 'no_consent');
    await signUp(body, origin);
    return json(res, 200, { ok: true, message: formMessage(bl, 'volThanks') });
  }

  /* ---- the website's home section ---- */
  if (action === 'com_home' && read) {
    if (!on('community.home')) return json(res, 404, { campaigns: [] }, { 'Cache-Control': 'public, s-maxage=60' });
    const [list, totals, cfg] = await Promise.all([publicCampaigns(), loadTotals(true), loadCommunitySettings(true)]);
    const running = list.filter(c => c.status === 'running').slice(0, 6);
    const names = Object.fromEntries(FUNDS.map(f => [f, { en: fundName(cfg, f, 'en'), bn: fundName(cfg, f, 'bn'), ar: fundName(cfg, f, 'ar') }]));
    res.status(200);
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=120, stale-while-revalidate=300');
    res.send(head ? '' : JSON.stringify({
      campaigns: running.map(c => ({ slug: c.slug, title: c.title, summary: c.summary, cover: c.cover, goal: c.goal, currency: c.currency, endsOn: c.endsOn, amounts: campaignAmounts(totals, c) })),
      funds: names, donate: on('community.donations'), intro: cfg.intro.campaigns,
    }));
    return;
  }

  throw new HttpError(404, 'Not found', 'not_found');
};

/** Public campaigns and pages for the sitemap (none while the module is off). */
export const communitySitemapUrls = async (origin: string, settings: unknown) => {
  if (!isConfigured() || !partOn(settings, 'community.campaigns')) return [];
  const list = await publicCampaigns().catch(() => []);
  const now = new Date().toISOString();
  const last = list.map(c => c.updatedAt).sort().pop() || now;
  return [
    { loc: `${origin}/campaigns`, lastmod: last, pri: '0.6' },
    ...list.map(c => ({ loc: `${origin}/campaigns/${c.slug}`, lastmod: c.updatedAt, pri: '0.6', ...(c.cover ? { img: /^https?:/i.test(c.cover) ? c.cover : origin + c.cover } : {}), title: c.title.en || c.title.bn })),
    ...(partOn(settings, 'community.donations') ? [{ loc: `${origin}/donate`, lastmod: last, pri: '0.5' }] : []),
    ...(partOn(settings, 'community.volunteers') ? [{ loc: `${origin}/volunteer`, lastmod: last, pri: '0.4' }] : []),
  ];
};

/** The same for llms.txt (Markdown versions). */
export const communityLlms = async (origin: string, settings: unknown) => {
  if (!isConfigured() || !partOn(settings, 'community.campaigns')) return [];
  const list = await publicCampaigns().catch(() => []);
  return [
    { title: 'Campaigns', url: `${origin}/campaigns.md`, about: 'Charity campaigns (iftar, qurbani, winter clothes, relief) with checked totals per fund' },
    ...list.map(c => ({ title: t3(c.title) || c.slug, url: `${origin}/campaigns/${c.slug}.md`, about: t3(c.summary) || 'Campaign' })),
    ...(partOn(settings, 'community.donations') ? [{ title: 'Donate', url: `${origin}/donate.md`, about: 'How to give: general donations, sadaqah and zakat (kept in a separate fund)' }] : []),
    ...(partOn(settings, 'community.volunteers') ? [{ title: 'Volunteer', url: `${origin}/volunteer.md`, about: 'Sign up to volunteer' }] : []),
  ];
};
