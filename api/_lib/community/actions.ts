import { HttpError, origin as originOf, type Req } from '../http.js';
import { t3, type DonationStatus, type Fund } from '../../../shared/community.js';
import { CAMPAIGN_ID, loadCommunitySettings, needPart, okKey, saveCommunitySettings, siteCtx } from './common.js';
import { deleteCampaign, loadCampaign, loadIndex, saveCampaign, saveReport } from './campaigns.js';
import {
  addManualDonation, allDonations, donationsCsv, hasDonations, listDonations, loadTotals, noteDonation, recountAll, rejectDonation, verifyDonation,
} from './donations.js';
import { addSpending, campaignBooks, deleteSpending } from './spending.js';
import { deleteTask, deleteVolunteer, listVolunteers, saveTask, saveVolunteer, setVolunteerStatus, volunteersCsv } from './volunteers.js';

/**
 * Dashboard actions of Community work (prefix com_, through api/admin.ts: owner only, CSRF-checked on POST).
 * Each refuses while its part is switched off in Settings → Modules.
 */
const str = (v: unknown) => (typeof v === 'string' ? v : Array.isArray(v) ? String(v[0] ?? '') : '');

/** Donations filtered like the dashboard list (campaign: an id, 'general' or ''; fund; status). */
const filtered = async (q: Record<string, unknown>) => {
  const campaign = str(q.campaign);
  const list = okKey(campaign) ? await listDonations(campaign) : await allDonations();
  const fund = str(q.fund);
  const status = str(q.status);
  return list.filter(d => (!fund || d.fund === fund as Fund) && (!status || d.status === status as DonationStatus))
    .sort((a, b) => (b.date || '').localeCompare(a.date || '') || b.createdAt.localeCompare(a.createdAt));
};

export const communityAction = async (req: Req, action: string, method: string, body: any, query: Record<string, unknown>): Promise<unknown> => {
  const { settings } = await siteCtx();
  const get = method === 'GET';
  const post = method === 'POST';
  const origin = originOf(req);
  needPart(settings, 'community.campaigns');

  /* ---- settings ---- */
  if (action === 'com_settings' && get) return { settings: await loadCommunitySettings() };
  if (action === 'com_settings_save' && post) return { settings: await saveCommunitySettings(body?.settings) };

  /* ---- campaigns ---- */
  if (action === 'com_overview' && get) {
    const [campaigns, totals, cfg] = await Promise.all([loadIndex(), loadTotals(), loadCommunitySettings()]);
    return { campaigns: campaigns.sort((a, b) => b.createdAt.localeCompare(a.createdAt)), totals, tz: (await siteCtx()).tz, currency: cfg.currency };
  }
  if (action === 'com_campaign' && get) {
    const c = await loadCampaign(str(query.id));
    if (!c) throw new HttpError(404, 'Campaign not found', 'not_found');
    return { campaign: c, hasDonations: await hasDonations(c.id) };
  }
  if (action === 'com_campaign_save' && post) return { campaign: await saveCampaign(body?.campaign, hasDonations) };
  if (action === 'com_campaign_delete' && post) { await deleteCampaign(String(body?.id || ''), hasDonations); return { ok: true }; }

  /* ---- donations ---- */
  if (action.startsWith('com_donation') || action === 'com_totals_recount') needPart(settings, 'community.donations');
  if (action === 'com_donations' && get) {
    const [donations, campaigns, totals, cfg] = await Promise.all([filtered(query), loadIndex(), loadTotals(), loadCommunitySettings()]);
    return { donations, campaigns, totals, currency: cfg.currency };
  }
  if (action === 'com_donations_csv' && get) {
    const [list, campaigns, cfg] = await Promise.all([filtered(query), loadIndex(), loadCommunitySettings()]);
    return { name: `donations-${new Date().toISOString().slice(0, 10)}.csv`, csv: donationsCsv(list, campaigns, cfg) };
  }
  if (action === 'com_donation_verify' && post) return { donation: await verifyDonation(body?.key, body?.id, origin) };
  if (action === 'com_donation_reject' && post) return { donation: await rejectDonation(body?.key, body?.id, body?.reason) };
  if (action === 'com_donation_note' && post) return { donation: await noteDonation(body?.key, body?.id, body?.note) };
  if (action === 'com_donation_add' && post) return { donation: await addManualDonation(body?.donation, origin) };
  if (action === 'com_totals_recount' && post) return { totals: await recountAll() };

  /* ---- impact reports: spending (per fund; zakat never beyond what came in), report text, people, photos ---- */
  if (action === 'com_books' || action.startsWith('com_spending') || action === 'com_report_save') {
    needPart(settings, 'community.reports');
    const id = String((get ? str(query.id) : body?.id || body?.campaignId) || '');
    if (!CAMPAIGN_ID.test(id)) throw new HttpError(404, 'Campaign not found', 'not_found');
    if (action === 'com_books' && get) return campaignBooks(id);
    if (action === 'com_spending_add' && post) { await addSpending(id, body?.entry); return campaignBooks(id); }
    if (action === 'com_spending_delete' && post) { await deleteSpending(id, body?.entryId); return campaignBooks(id); }
    if (action === 'com_report_save' && post) { await saveReport(id, body?.report); return campaignBooks(id); }
  }

  /* ---- volunteers ---- */
  if (action.startsWith('com_volunteer') || action.startsWith('com_task')) {
    needPart(settings, 'community.volunteers');
    if (action === 'com_volunteers' && get) return { volunteers: await listVolunteers(), campaigns: await loadIndex() };
    if (action === 'com_volunteers_csv' && get) {
      const titles = new Map((await loadIndex()).map(c => [c.id, t3(c.title)]));
      return { name: `volunteers-${new Date().toISOString().slice(0, 10)}.csv`, csv: volunteersCsv(await listVolunteers(), titles) };
    }
    if (action === 'com_volunteer_save' && post) return { volunteer: await saveVolunteer(body?.volunteer) };
    if (action === 'com_volunteer_status' && post) return { volunteer: await setVolunteerStatus(body?.id, body?.status) };
    if (action === 'com_volunteer_delete' && post) { await deleteVolunteer(body?.id); return { ok: true }; }
    if (action === 'com_task_save' && post) return { volunteer: await saveTask(body?.volunteerId, body?.task) };
    if (action === 'com_task_delete' && post) return { volunteer: await deleteTask(body?.volunteerId, body?.taskId) };
  }

  throw new HttpError(404, 'Not found', 'not_found');
};

