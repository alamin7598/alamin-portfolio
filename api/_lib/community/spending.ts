import { HttpError } from '../http.js';
import { getDoc } from '../store.js';
import { currencyOf, money } from '../../../shared/billing.js';
import { fundBalances, fundTotals, isFund, spentByFund, zakatLeft, type Spending } from '../../../shared/community.js';
import { P, clean, int, mutate, okImage, rowId, ymd } from './common.js';
import { loadCampaign } from './campaigns.js';
import { listDonations } from './donations.js';

/**
 * Impact report → spending entries of a campaign (date, fund, amount, what, receipt photo), in the campaign's currency.
 * Every entry names its fund. Zakat can never be spent beyond the zakat the campaign received (verified donations):
 * the check runs inside the compare-and-set write of the spending document.
 */
type Doc = { entries: Spending[] };
const MAX = 2000;

export const listSpending = async (campaignId: string): Promise<Spending[]> => (await getDoc<Doc>(P.spending(campaignId)))?.data.entries || [];

/** Collected, spent and balance per fund for one campaign (its own currency; never added across funds). */
export const campaignBooks = async (campaignId: string) => {
  const c = await loadCampaign(campaignId);
  if (!c) throw new HttpError(404, 'Campaign not found', 'not_found');
  const [donations, spending] = await Promise.all([listDonations(campaignId), listSpending(campaignId)]);
  const received = fundTotals(donations)[c.currency] || {};
  const spent = spentByFund(spending);
  return { campaign: c, spending, received, spent, funds: fundBalances(received, spent), zakatLeft: zakatLeft(received, spent) };
};

export const addSpending = async (campaignId: string, input: any) => {
  const c = await loadCampaign(campaignId);
  if (!c) throw new HttpError(404, 'Campaign not found', 'not_found');
  const fund = isFund(input?.fund) ? input.fund : null;
  if (!fund) throw new HttpError(400, 'Every spending entry must name its fund.', 'bad_fund');
  const amount = int(input?.amount, 0, 1e13, 0);
  if (amount <= 0) throw new HttpError(400, 'Enter the amount spent.', 'bad_amount');
  const what = clean(input?.what, 200);
  if (what.length < 2) throw new HttpError(400, 'Write what the money was spent on.', 'bad_what');
  const date = ymd(input?.date);
  if (!date) throw new HttpError(400, 'Choose the date.', 'bad_date');
  const receipt = okImage(input?.receipt);
  if (clean(input?.receipt, 500) && !receipt) throw new HttpError(400, 'The receipt must be an uploaded photo or an https link.', 'bad_image');
  const entry: Spending = { id: rowId('', 'sp'), date, fund, amount, what, receipt, createdAt: new Date().toISOString() };
  await mutate<Doc>(P.spending(campaignId), () => ({ entries: [] }), async cur => {
    if (cur.entries.length >= MAX) throw new HttpError(409, 'Too many spending entries for one campaign.', 'too_many');
    if (fund === 'zakat') {
      const received = fundTotals(await listDonations(campaignId))[c.currency]?.zakat || 0;
      const left = received - (spentByFund(cur.entries).zakat || 0);
      if (amount > left) throw new HttpError(409, `This is more zakat than the campaign has received. Zakat left: ${money(Math.max(0, left), currencyOf(c.currency))}.`, 'zakat_over');
    }
    return { entries: [...cur.entries, entry].sort((a, b) => a.date.localeCompare(b.date) || a.createdAt.localeCompare(b.createdAt)) };
  });
  return entry;
};

export const deleteSpending = async (campaignId: string, id: unknown) => {
  if (!(await loadCampaign(campaignId))) throw new HttpError(404, 'Campaign not found', 'not_found');
  let found = false;
  await mutate<Doc>(P.spending(campaignId), () => ({ entries: [] }), cur => {
    found = cur.entries.some(e => e.id === id);
    return { entries: cur.entries.filter(e => e.id !== id) };
  });
  if (!found) throw new HttpError(404, 'Entry not found', 'not_found');
};
