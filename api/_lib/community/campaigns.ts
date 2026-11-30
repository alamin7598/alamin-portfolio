import { HttpError } from '../http.js';
import { deleteDoc, getDoc, getDocCached } from '../store.js';
import {
  CAMPAIGN_SLUG, CAMPAIGN_STATUSES, FUNDS, PUBLIC_STATUSES, emptyReport, slugify, sortCampaigns, summarizeCampaign,
  type Campaign, type CampaignSummary, type Fund, type ImpactReport,
} from '../../../shared/community.js';
import { CAMPAIGN_ID, P, clean, cleanTri, int, loadCommunitySettings, mutate, newId, okImage, partOn, ymd } from './common.js';

/**
 * Campaigns (iftar, qurbani, winter clothes, relief): the story, goal, dates, the funds each accepts and its impact
 * report. Every write is a compare-and-set (the dashboard's campaign editor and the impact page never overwrite each
 * other's part).
 */
type Index = { campaigns: CampaignSummary[] };
const MAX_CAMPAIGNS = 400;

export const loadIndex = async (): Promise<CampaignSummary[]> => (await getDoc<Index>(P.index))?.data.campaigns || [];
export const loadCampaign = async (id: string): Promise<Campaign | null> => (CAMPAIGN_ID.test(id) ? (await getDoc<Campaign>(P.campaign(id)))?.data ?? null : null);
const updateIndex = (fn: (list: CampaignSummary[]) => CampaignSummary[]) => mutate<Index>(P.index, () => ({ campaigns: [] }), cur => ({ campaigns: fn(cur.campaigns) }));

/** Running and completed campaigns, running first (public pages read a short-cached copy). */
export const publicCampaigns = async (fresh = false) => {
  const list = fresh ? await loadIndex() : (await getDocCached<Index>(P.index, 15_000))?.data.campaigns || [];
  return sortCampaigns(list.filter(c => PUBLIC_STATUSES.includes(c.status)));
};
export const campaignBySlug = async (slug: string, opts: { drafts?: boolean } = {}) => {
  const hit = (await loadIndex()).find(c => c.slug === slug && (opts.drafts || PUBLIC_STATUSES.includes(c.status)));
  return hit ? loadCampaign(hit.id) : null;
};

/** Funds a campaign may take right now: its own list, zakat only while the zakat part is on. */
export const fundsOpen = (c: Pick<Campaign, 'funds'>, settings: unknown): Fund[] => c.funds.filter(f => f !== 'zakat' || partOn(settings, 'community.zakat'));

const photos = (v: unknown, max: number) => {
  const list = (Array.isArray(v) ? v : []).slice(0, max * 2).map(okImage).filter(Boolean);
  return [...new Set(list)].slice(0, max);
};

export const sanitizeCampaign = (input: any, defaults: { currency: string }) => {
  const cover = okImage(input?.cover);
  if (clean(input?.cover, 500) && !cover) throw new HttpError(400, 'The cover must be an uploaded photo or an https link.', 'bad_image');
  const bad = (Array.isArray(input?.gallery) ? input.gallery : []).find((u: unknown) => clean(u, 500) && !okImage(u));
  if (bad) throw new HttpError(400, 'Gallery photos must be uploaded photos or https links.', 'bad_image');
  const cur = String(input?.currency || defaults.currency).toUpperCase();
  const funds = FUNDS.filter(f => Array.isArray(input?.funds) && input.funds.includes(f));
  const c = {
    slug: slugify(clean(input?.slug, 80)),
    status: (CAMPAIGN_STATUSES as readonly string[]).includes(input?.status) ? input.status as Campaign['status'] : 'draft',
    title: cleanTri(input?.title, 140),
    summary: cleanTri(input?.summary, 300),
    story: cleanTri(input?.story, 12_000, true),
    cover,
    gallery: photos(input?.gallery, 24),
    goal: int(input?.goal, 0, 1e13, 0),
    currency: /^[A-Z]{3}$/.test(cur) ? cur : defaults.currency,
    startsOn: ymd(input?.startsOn),
    endsOn: ymd(input?.endsOn),
    funds: (funds.length ? funds : ['general', 'sadaqah']) as Fund[],
    volunteers: input?.volunteers !== false,
  };
  if (c.startsOn && c.endsOn && c.endsOn < c.startsOn) throw new HttpError(400, 'The campaign must end after it starts.', 'bad_dates');
  return c;
};

export const saveCampaign = async (input: any, hasDonations: (id: string) => Promise<boolean>): Promise<Campaign> => {
  const cfg = await loadCommunitySettings();
  const existing = input?.id ? await loadCampaign(String(input.id)) : null;
  if (input?.id && !existing) throw new HttpError(404, 'Campaign not found', 'not_found');
  const data = sanitizeCampaign(input, cfg);
  if (!data.title.en && !data.title.bn && !data.title.ar) throw new HttpError(400, 'Write a title first.', 'no_title');
  // Money already given stays in the currency it was given in: the campaign's currency is fixed once it has donations.
  if (existing && existing.currency !== data.currency && await hasDonations(existing.id)) throw new HttpError(409, 'This campaign already has donations, so its currency cannot change.', 'has_donations');
  const index = await loadIndex();
  if (!existing && index.length >= MAX_CAMPAIGNS) throw new HttpError(400, 'Too many campaigns. Delete old drafts first.', 'too_many');
  const taken = new Set(index.filter(x => x.id !== existing?.id).map(x => x.slug));
  let slug = data.slug || existing?.slug || slugify(data.title.en) || 'campaign';
  if (!CAMPAIGN_SLUG.test(slug)) slug = 'campaign';
  for (let k = 2, base = slug; taken.has(slug); k++) slug = `${base.slice(0, 54)}-${k}`;
  const now = new Date().toISOString();
  const id = existing?.id || newId('cp');
  const out = await mutate<Campaign>(P.campaign(id), () => ({ ...data, slug, id, report: emptyReport(), createdAt: now, updatedAt: now }), cur => {
    // The impact report is edited on its own page: keep it as stored.
    return { ...cur, ...data, slug, id, report: cur.report || emptyReport(), createdAt: cur.createdAt || now, updatedAt: now };
  });
  if (JSON.stringify(out).length > 400_000) throw new HttpError(413, 'This campaign is too large.', 'too_large');
  await updateIndex(list => [...list.filter(x => x.id !== id), summarizeCampaign(out)]);
  return out;
};

export const deleteCampaign = async (id: string, hasDonations: (id: string) => Promise<boolean>) => {
  const c = await loadCampaign(id);
  if (!c) throw new HttpError(404, 'Campaign not found', 'not_found');
  if (await hasDonations(id)) throw new HttpError(409, 'This campaign has donations. Archive it instead.', 'has_donations');
  await updateIndex(list => list.filter(x => x.id !== id));
  await deleteDoc(P.campaign(id));
  await deleteDoc(P.spending(id)).catch(() => undefined);
};

/** Impact page: the report text, people helped, distribution photos and whether it is published. */
export const saveReport = async (id: string, input: any): Promise<Campaign> => {
  if (!(await loadCampaign(id))) throw new HttpError(404, 'Campaign not found', 'not_found');
  const bad = (Array.isArray(input?.photos) ? input.photos : []).find((u: unknown) => clean(u, 500) && !okImage(u));
  if (bad) throw new HttpError(400, 'Photos must be uploaded photos or https links.', 'bad_image');
  const now = new Date().toISOString();
  const out = await mutate<Campaign>(P.campaign(id), () => { throw new HttpError(404, 'Campaign not found', 'not_found'); }, cur => {
    const published = input?.published === true;
    const report: ImpactReport = {
      published, publishedAt: published ? cur.report?.publishedAt || now : '',
      text: cleanTri(input?.text, 6000, true), people: int(input?.people, 0, 1e9, 0), photos: photos(input?.photos, 40),
    };
    return { ...cur, report, updatedAt: now };
  });
  await updateIndex(list => list.map(x => (x.id === id ? summarizeCampaign(out) : x)));
  return out;
};

/** The dashboard's calendar: start and end days of campaigns that are not archived. */
export const campaignDays = async () => (await loadIndex()).filter(c => c.status !== 'archived');
