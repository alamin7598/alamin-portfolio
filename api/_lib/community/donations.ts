import { HttpError } from '../http.js';
import { getDoc, getDocCached } from '../store.js';
import { safeEqual } from '../auth.js';
import { loadIntegrations } from '../integrations.js';
import { sendMail } from '../mail.js';
import { queueWhatsApp } from '../whatsapp.js';
import { ownerAlertOn } from '../notify.js';
import { gatewayOn, onGatewayPaid, startCheckout, type PaidEvent } from '../gateway.js';
import { currencyOf, money, toMinor } from '../../../shared/billing.js';
import {
  FUNDS, donationKey, fundName, fundTotals, isFund, receiptSeries, spentByFund, t3,
  type ByCurrency, type CLang, type Campaign, type CampaignSummary, type CommunitySettings, type Donation, type Fund,
} from '../../../shared/community.js';
import {
  CAMPAIGN_ID, DONATION_ID, P, clean, cleanEmail, cleanPhone, cleanText, int, langOf, loadCommunitySettings, methodLabel, mutate,
  newId, okKey, partOn, payInfo, secret, siteCtx, ymd,
} from './common.js';
import { fundsOpen, loadCampaign, loadIndex } from './campaigns.js';

/**
 * Donations: the public donate forms, the manual payment path (the donor pays with a method from Settings → Payments
 * or the Bangla QR and submits the transaction ID; the owner verifies or rejects it), offline cash entered by the
 * owner, and online payment through api/_lib/gateway.ts when one is set up (an addition, never a replacement).
 *
 * One document per campaign (community/donations/<id>.json, 'general' for gifts not tied to one); every change is a
 * compare-and-set. Verified totals (community/totals.json) are rebuilt from a campaign's donations after each change,
 * per currency and per fund — zakat is never added to the other funds. Receipt numbers come from a compare-and-set
 * counter, one series for zakat (ZKT-2026-0001) and one for the rest (DON-2026-0001).
 */
type Doc = { donations: Donation[] };
export type Totals = { byCampaign: Record<string, ByCurrency>; updatedAt: string };
const MAX_PER_DOC = 8000;

export const listDonations = async (key: string): Promise<Donation[]> => (okKey(key) ? (await getDoc<Doc>(P.donations(key)))?.data.donations || [] : []);
const updateDonations = (key: string, fn: (list: Donation[]) => Donation[]) =>
  mutate<Doc>(P.donations(key), () => ({ donations: [] }), cur => {
    const next = fn(cur.donations);
    if (next.length > MAX_PER_DOC) throw new HttpError(409, 'This campaign has too many donations to add more here.', 'too_many');
    return { donations: next };
  });

/** Every donations document key: 'general' and each campaign. */
export const donationKeys = async () => ['general', ...(await loadIndex()).map(c => c.id)];
export const allDonations = async (): Promise<Donation[]> => (await Promise.all((await donationKeys()).map(k => listDonations(k).catch(() => [])))).flat();
export const hasDonations = async (campaignId: string) => (await listDonations(campaignId)).some(d => d.status !== 'rejected');

/* ------------------------------------------------------------------ totals */

/** Rebuilds one campaign's verified totals (a set, not an increment: running it twice changes nothing). */
export const recount = async (key: string) => {
  const sums = fundTotals(await listDonations(key));
  await mutate<Totals>(P.totals, () => ({ byCampaign: {}, updatedAt: '' }), cur => {
    const byCampaign = { ...cur.byCampaign };
    if (Object.keys(sums).length) byCampaign[key] = sums; else delete byCampaign[key];
    return { byCampaign, updatedAt: new Date().toISOString() };
  });
  return sums;
};
export const recountAll = async () => {
  const byCampaign: Record<string, ByCurrency> = {};
  for (const k of await donationKeys()) { const s = fundTotals(await listDonations(k)); if (Object.keys(s).length) byCampaign[k] = s; }
  await mutate<Totals>(P.totals, () => ({ byCampaign: {}, updatedAt: '' }), () => ({ byCampaign, updatedAt: new Date().toISOString() }));
  return byCampaign;
};
export const loadTotals = async (cached = false): Promise<Totals['byCampaign']> => {
  const d = cached ? await getDocCached<Totals>(P.totals, 15_000) : await getDoc<Totals>(P.totals);
  if (d) return d.data.byCampaign || {};
  return recountAll();
};
/** A campaign's verified amounts per fund, in its own currency. */
export const campaignAmounts = (totals: Totals['byCampaign'], c: Pick<CampaignSummary, 'id' | 'currency'>) => totals[c.id]?.[c.currency] || {};

/* ------------------------------------------------------------------ receipt numbers */

export const nextReceipt = async (fund: Fund, year: string) => {
  const series = `${receiptSeries(fund)}-${year}`;
  let n = 0;
  await mutate<Record<string, number>>(P.counter, () => ({}), cur => { n = (Number(cur[series]) || 0) + 1; return { ...cur, [series]: n }; });
  return `${series}-${String(n).padStart(4, '0')}`;
};

/* ------------------------------------------------------------------ links and alerts */

export const receiptLink = (origin: string, d: Pick<Donation, 'token' | 'lang'>, l: CLang = d.lang) => `${origin}/donation?t=${encodeURIComponent(d.token)}${l === 'en' ? '' : `&lang=${l}`}`;
const esc = (v: string) => v.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
const amountText = (d: Pick<Donation, 'amount' | 'currency'>) => money(d.amount, currencyOf(d.currency));
const ownerEmail = (from?: string) => String(from || '').replace(/^.*<|>.*$/g, '');

/** A donation (or a gateway payment) arrived: email (Settings → Notifications) and WhatsApp to the owner. */
const alertOwner = async (d: Donation, title: string, origin: string, cfg: CommunitySettings) => {
  const fund = fundName(cfg, d.fund, 'en');
  const who = d.name || 'Anonymous';
  try {
    const i = await loadIntegrations();
    if (i?.resend?.from && await ownerAlertOn('donation', 'email')) {
      const rows = [['Donor', who], ['Fund', fund], ['Amount', amountText(d)], ['For', title], ['Paid with', [d.method, d.txId].filter(Boolean).join(' · ') || '—'], ['Phone', d.phone || '—'], ['Email', d.email || '—'], ['Message', d.message || '—']];
      void sendMail(i, ownerEmail(i.resend.from), `${d.status === 'verified' ? 'Donation received' : 'Donation to check'}: ${amountText(d)} ${fund} — ${who}`,
        `<div style="font-family:Arial,sans-serif;max-width:540px;margin:auto;padding:24px;border:1px solid #e5e7eb;border-radius:12px"><h2 style="margin:0 0 12px">${esc(d.status === 'verified' ? 'Donation received online' : 'A donation is waiting for your check')}</h2>
<table style="border-collapse:collapse;width:100%">${rows.map(([k, v]) => `<tr><td style="padding:6px 0;color:#64748b;vertical-align:top">${esc(k)}</td><td style="padding:6px 0">${esc(v)}</td></tr>`).join('')}</table>
<p style="margin-top:18px"><a href="${esc(origin)}/#admin" style="display:inline-block;background:#9333ea;color:#fff;padding:12px 20px;border-radius:8px;text-decoration:none">Open Donations</a></p></div>`);
    }
  } catch { /* email is optional */ }
  if (d.status === 'submitted') queueWhatsApp('owner_payment', { values: [who, amountText(d), `${d.method} · ${d.txId}`, `${fund} — ${title}`] });
};

const MAIL: Record<CLang, { hello: string; thanks: string; zakat: string; fund: string; amount: string; receipt: string; open: string; subject: string }> = {
  en: { hello: 'Assalamu alaikum', thanks: 'Thank you — your donation was received.', zakat: 'This was received as ZAKAT and is kept in the separate zakat fund.', fund: 'Fund', amount: 'Amount', receipt: 'Receipt number', open: 'Open your receipt', subject: 'Your donation receipt' },
  bn: { hello: 'আসসালামু আলাইকুম', thanks: 'জাযাকাল্লাহু খাইরান — আপনার অনুদান গ্রহণ করা হয়েছে।', zakat: 'এটি যাকাত হিসেবে গ্রহণ করা হয়েছে এবং আলাদা যাকাত তহবিলে রাখা হয়েছে।', fund: 'তহবিল', amount: 'পরিমাণ', receipt: 'রসিদ নম্বর', open: 'আপনার রসিদ দেখুন', subject: 'আপনার অনুদানের রসিদ' },
  ar: { hello: 'السلام عليكم', thanks: 'جزاكم الله خيرًا — تم استلام تبرعكم.', zakat: 'استُلم هذا المبلغ زكاةً ويُحفظ في صندوق الزكاة المنفصل.', fund: 'الصندوق', amount: 'المبلغ', receipt: 'رقم الإيصال', open: 'افتح إيصالك', subject: 'إيصال تبرعكم' },
};
/** The thank-you email with the receipt link (only when email is set up and the donor gave an address). */
export const mailReceipt = async (d: Donation, origin: string, cfg: CommunitySettings) => {
  if (!d.email) return false;
  const l = d.lang;
  const m = MAIL[l];
  const i = await loadIntegrations();
  const rows = [[m.fund, fundName(cfg, d.fund, l)], [m.amount, amountText(d)], [m.receipt, d.receipt]];
  const html = `<div dir="${l === 'ar' ? 'rtl' : 'ltr'}" style="font-family:Arial,sans-serif;max-width:540px;margin:auto;padding:24px;border:1px solid #e5e7eb;border-radius:12px">
<p style="color:#64748b;margin:0 0 4px">${esc(m.hello)}${d.name ? ` ${esc(d.name)}` : ''},</p><h2 style="margin:0 0 12px">${esc(m.thanks)}</h2>
${d.fund === 'zakat' ? `<p style="padding:10px 12px;border-radius:8px;background:#ecfdf5;color:#065f46;font-weight:bold">${esc(m.zakat)}</p>` : ''}
<table style="border-collapse:collapse;width:100%">${rows.map(([k, v]) => `<tr><td style="padding:6px 0;color:#64748b">${esc(k)}</td><td style="padding:6px 0">${esc(v)}</td></tr>`).join('')}</table>
<p style="margin-top:18px"><a href="${esc(receiptLink(origin, d))}" style="display:inline-block;background:#9333ea;color:#fff;padding:12px 20px;border-radius:8px;text-decoration:none">${esc(m.open)}</a></p></div>`;
  return sendMail(i, d.email, `${m.subject} ${d.receipt}`, html);
};

/* ------------------------------------------------------------------ the public form */

/** What the donor may give to: a running campaign's open funds, or (no campaign) any fund that is on. */
export const openFunds = (c: Pick<Campaign, 'funds'> | null, settings: unknown): Fund[] =>
  c ? fundsOpen(c, settings) : FUNDS.filter(f => f !== 'zakat' || partOn(settings, 'community.zakat'));

const amountFrom = (v: unknown, cur: string) => {
  const major = Number(String(v ?? '').replace(/[^\d.]/g, ''));
  if (!Number.isFinite(major) || major < 1) throw new HttpError(400, 'Enter the amount you are giving.', 'bad_amount');
  if (major > 1e9) throw new HttpError(400, 'This amount is too large.', 'bad_amount');
  return toMinor(major, currencyOf(cur));
};

/**
 * A donation from the website. Manual path: the donor has paid and sends the method and transaction ID (status
 * "submitted", the owner checks it). Online (only when a gateway is on): it waits as "pending" and the donor is sent to
 * the hosted checkout; if checkout cannot start, the status page offers the manual methods instead.
 */
export const createDonation = async (body: any, origin: string): Promise<{ donation: Donation; redirect?: string }> => {
  const ctx = await siteCtx();
  if (!partOn(ctx.settings, 'community.donations')) throw new HttpError(404, 'Donations are not open.', 'not_found');
  const cfg = await loadCommunitySettings();
  const slug = clean(body?.campaign, 80).toLowerCase();
  let campaign: Campaign | null = null;
  if (slug) {
    const hit = (await loadIndex()).find(c => c.slug === slug);
    campaign = hit ? await loadCampaign(hit.id) : null;
    if (!campaign || campaign.status !== 'running') throw new HttpError(409, 'This campaign is not taking donations now.', 'closed');
  }
  const fund = isFund(body?.fund) ? body.fund : '';
  if (!fund || !openFunds(campaign, ctx.settings).includes(fund)) throw new HttpError(400, 'Choose a fund this campaign accepts.', 'bad_fund');
  const currency = campaign?.currency || cfg.currency;
  const amount = amountFrom(body?.amount, currency);
  const anonymous = body?.anonymous === true;
  const name = clean(body?.name, 80);
  if (!anonymous && name.length < 2) throw new HttpError(400, 'Please enter your name (or give anonymously).', 'bad_name');
  const email = cleanEmail(body?.email);
  if (clean(body?.email, 120) && !email) throw new HttpError(400, 'Please enter a valid email.', 'bad_email');
  const phone = cleanPhone(body?.phone);
  if (phone && phone.replace(/\D/g, '').length < 6) throw new HttpError(400, 'Please enter a valid phone number.', 'bad_phone');
  const online = body?.online === true && gatewayOn(ctx.settings);
  const info = await payInfo();
  let method = '';
  let txId = '';
  if (!online) {
    method = methodLabel(info, body?.method);
    txId = clean(body?.txId, 40);
    if (!method) throw new HttpError(400, 'Choose how you paid.', 'bad_method');
    if (txId.length < 4) throw new HttpError(400, 'Enter the transaction ID from your payment message.', 'bad_tx');
  }
  const key = donationKey(campaign?.id || '');
  const id = newId('dn');
  const now = new Date().toISOString();
  const showName = !anonymous && body?.showName === true;
  const d: Donation = {
    id, token: `${key}.${id}.${secret()}`, campaignId: campaign?.id || '', fund, amount, currency,
    name, anonymous, showName, publicName: showName ? clean(body?.publicName, 40) : '', phone, email, message: cleanText(body?.message, 500),
    lang: langOf(body?.lang), status: online ? 'pending' : 'submitted', source: online ? 'gateway' : 'web',
    method, txId, sender: online ? '' : clean(body?.sender, 40), submittedAt: online ? '' : now, verifiedAt: '', rejectedAt: '', reason: '', receipt: '',
    note: '', date: ctx.today, createdAt: now,
  };
  await updateDonations(key, list => {
    // The same transaction ID sent twice (a double click, a reload) is one donation.
    if (txId && list.some(x => x.txId.toLowerCase() === txId.toLowerCase() && x.status !== 'rejected')) throw new HttpError(409, 'This transaction ID was already sent. We will check it soon.', 'duplicate');
    return [...list, d];
  });
  const title = campaign ? t3(campaign.title) : 'Where most needed';
  if (!online) { await alertOwner(d, title, origin, cfg).catch(() => undefined); return { donation: d }; }
  const go = await startCheckout({
    purpose: 'donation', refId: `${key}.${id}`, amount: amount / 10 ** currencyOf(currency).decimals, currency,
    title: `${fundName(cfg, fund, 'en')} — ${title}`, customer: { name: anonymous ? undefined : name, email: email || undefined, phone: phone || undefined },
    returnUrl: receiptLink(origin, d),
  }).catch(() => null);
  return { donation: d, ...(go?.url ? { redirect: go.url } : {}) };
};

export const donationByToken = async (tok: unknown): Promise<{ donation: Donation; campaign: Campaign | null }> => {
  const t = String(tok || '').slice(0, 120);
  const [key, id] = t.split('.');
  if (!okKey(key) || !DONATION_ID.test(id || '')) throw new HttpError(404, 'Donation not found', 'not_found');
  const d = (await listDonations(key)).find(x => x.id === id);
  if (!d || !safeEqual(d.token, t)) throw new HttpError(404, 'Donation not found', 'not_found');
  return { donation: d, campaign: d.campaignId ? await loadCampaign(d.campaignId) : null };
};

/** The donor sends the transaction ID later (an online payment that did not start, or "pay later"). */
export const submitPayment = async (tok: unknown, body: any, origin: string) => {
  const { donation, campaign } = await donationByToken(tok);
  if (donation.status !== 'pending') throw new HttpError(409, 'This donation is not waiting for a payment.', 'not_pending');
  const method = methodLabel(await payInfo(), body?.method);
  const txId = clean(body?.txId, 40);
  if (!method) throw new HttpError(400, 'Choose how you paid.', 'bad_method');
  if (txId.length < 4) throw new HttpError(400, 'Enter the transaction ID from your payment message.', 'bad_tx');
  let out: Donation | undefined;
  await updateDonations(donationKey(donation.campaignId), list => list.map(x => {
    if (x.id !== donation.id) return x;
    if (x.status !== 'pending') throw new HttpError(409, 'This donation is not waiting for a payment.', 'not_pending');
    return (out = { ...x, status: 'submitted', source: 'web', method, txId, sender: clean(body?.sender, 40), submittedAt: new Date().toISOString() });
  }));
  await alertOwner(out!, campaign ? t3(campaign.title) : 'Where most needed', origin, await loadCommunitySettings()).catch(() => undefined);
  return out!;
};

/* ------------------------------------------------------------------ the owner's checks */

const find = async (key: unknown, id: unknown) => {
  if (!okKey(key) || !DONATION_ID.test(String(id || ''))) throw new HttpError(404, 'Donation not found', 'not_found');
  const d = (await listDonations(key)).find(x => x.id === id);
  if (!d) throw new HttpError(404, 'Donation not found', 'not_found');
  return { key, d };
};

/**
 * Verified: the status is set first (compare-and-set, so two clicks cannot make two receipts), then the receipt
 * number, the totals, the thank-you email. `gateway` marks a payment the gateway confirmed (idempotent by txnId).
 */
export const verifyDonation = async (keyIn: unknown, idIn: unknown, origin: string, opts: { gateway?: PaidEvent; mail?: boolean } = {}) => {
  const { key, d } = await find(keyIn, idIn);
  const ctx = await siteCtx();
  let already = false;
  await updateDonations(key, list => list.map(x => {
    if (x.id !== d.id) return x;
    if (x.status === 'verified') {
      if (opts.gateway) { already = true; return x; }
      throw new HttpError(409, 'Already verified.', 'verified');
    }
    return {
      ...x, status: 'verified', verifiedAt: new Date().toISOString(), rejectedAt: '', reason: '',
      ...(opts.gateway ? { source: 'gateway' as const, method: opts.gateway.provider || 'Online', txId: clean(opts.gateway.txnId, 40), gatewayTxn: clean(opts.gateway.txnId, 120), submittedAt: x.submittedAt || opts.gateway.at } : {}),
    };
  }));
  if (already) return (await find(key, d.id)).d;
  let receipt = d.receipt;
  if (!receipt) {
    receipt = await nextReceipt(d.fund, ctx.today.slice(0, 4));
    await updateDonations(key, list => list.map(x => (x.id === d.id && !x.receipt ? { ...x, receipt } : x)));
  }
  await recount(key);
  const out = (await find(key, d.id)).d;
  if (opts.mail !== false) await mailReceipt(out, origin, await loadCommunitySettings()).catch(() => false);
  return out;
};

/** Rejected (the payment was not found), or a verified one cancelled. Zakat already spent can never go negative. */
export const rejectDonation = async (keyIn: unknown, idIn: unknown, reasonIn: unknown) => {
  const { key, d } = await find(keyIn, idIn);
  if (d.status === 'rejected') throw new HttpError(409, 'Already rejected.', 'rejected');
  if (d.status === 'verified' && d.fund === 'zakat' && CAMPAIGN_ID.test(key)) {
    const c = await loadCampaign(key);
    const received = fundTotals((await listDonations(key)).filter(x => x.id !== d.id))[c?.currency || d.currency]?.zakat || 0;
    const spent = spentByFund((await getDoc<{ entries: { fund: Fund; amount: number }[] }>(P.spending(key)))?.data.entries || []).zakat || 0;
    if (spent > received) throw new HttpError(409, 'This zakat has already been spent. Remove the zakat spending first.', 'zakat_spent');
  }
  await updateDonations(key, list => list.map(x => (x.id === d.id ? { ...x, status: 'rejected', rejectedAt: new Date().toISOString(), reason: clean(reasonIn, 200) } : x)));
  if (d.status === 'verified') await recount(key);
  return (await find(key, d.id)).d;
};

/** The owner's private note on a donation. */
export const noteDonation = async (keyIn: unknown, idIn: unknown, note: unknown) => {
  const { key, d } = await find(keyIn, idIn);
  await updateDonations(key, list => list.map(x => (x.id === d.id ? { ...x, note: cleanText(note, 1000) } : x)));
  return (await find(key, d.id)).d;
};

/** Offline cash (or a transfer the owner received directly): entered by the owner, verified at once with its receipt. */
export const addManualDonation = async (body: any, origin: string) => {
  const ctx = await siteCtx();
  const cfg = await loadCommunitySettings();
  const cid = clean(body?.campaignId, 20);
  const campaign = cid ? await loadCampaign(cid) : null;
  if (cid && !campaign) throw new HttpError(404, 'Campaign not found', 'not_found');
  const fund = isFund(body?.fund) ? body.fund : '';
  if (!fund) throw new HttpError(400, 'Choose the fund.', 'bad_fund');
  if (fund === 'zakat' && !partOn(ctx.settings, 'community.zakat')) throw new HttpError(400, 'The zakat fund is switched off in Settings → Modules.', 'bad_fund');
  if (campaign && !campaign.funds.includes(fund)) throw new HttpError(400, 'This campaign does not accept this fund.', 'bad_fund');
  const currency = campaign?.currency || (/^[A-Z]{3}$/.test(String(body?.currency || '')) ? String(body.currency) : cfg.currency);
  const amount = int(body?.amount, 0, 1e13, 0);
  if (amount <= 0) throw new HttpError(400, 'Enter the amount.', 'bad_amount');
  const anonymous = body?.anonymous === true;
  const name = clean(body?.name, 80);
  const key = donationKey(campaign?.id || '');
  const id = newId('dn');
  const now = new Date().toISOString();
  const d: Donation = {
    id, token: `${key}.${id}.${secret()}`, campaignId: campaign?.id || '', fund, amount, currency, name, anonymous,
    showName: !anonymous && body?.showName === true, publicName: clean(body?.publicName, 40), phone: cleanPhone(body?.phone), email: cleanEmail(body?.email),
    message: '', lang: langOf(body?.lang), status: 'submitted', source: 'manual', method: clean(body?.method, 60) || 'Cash', txId: clean(body?.txId, 40), sender: '',
    submittedAt: now, verifiedAt: '', rejectedAt: '', reason: '', receipt: '', note: cleanText(body?.note, 1000), date: ymd(body?.date) || ctx.today, createdAt: now,
  };
  await updateDonations(key, list => [...list, d]);
  // The receipt is emailed unless the owner unticks it (the donor may be standing in front of them).
  return verifyDonation(key, id, origin, { mail: body?.sendReceipt !== false });
};

/* ------------------------------------------------------------------ online payments */

/** The gateway confirmed a donation (api/_lib/gateway.ts): verified with its receipt; the same txnId twice is ignored. */
onGatewayPaid('donation', async e => {
  const [key, id] = String(e.refId || '').split('.');
  const { d } = await find(key, id);
  if (d.status === 'verified') return;
  // A payment for a different amount is left for the owner to check.
  const paid = Math.round(Number(e.amount) * 10 ** currencyOf(d.currency).decimals);
  if (e.currency !== d.currency || Math.abs(paid - d.amount) > 1) {
    await updateDonations(key, list => list.map(x => (x.id === d.id && x.status !== 'verified' ? { ...x, status: 'submitted', method: e.provider || 'Online', txId: clean(e.txnId, 40), submittedAt: e.at, note: `${x.note}\nGateway paid ${e.amount} ${e.currency}`.trim() } : x)));
    return;
  }
  const origin = String(process.env.SITE_URL || '').trim().replace(/\/+$/, '');
  const v = await verifyDonation(key, id, origin, { gateway: e });
  const c = v.campaignId ? await loadCampaign(v.campaignId) : null;
  await alertOwner(v, c ? t3(c.title) : 'Where most needed', origin, await loadCommunitySettings()).catch(() => undefined);
});

/* ------------------------------------------------------------------ dashboard list and CSV */

export const donationsCsv = (list: Donation[], campaigns: Pick<CampaignSummary, 'id' | 'title'>[], cfg: CommunitySettings) => {
  const title = new Map(campaigns.map(c => [c.id, t3(c.title)]));
  const q = (v: unknown) => { const t = String(v ?? ''); return /[",\n\r]/.test(t) || /^[=+\-@]/.test(t) ? `"${(/^[=+\-@]/.test(t) ? `'${t}` : t).replace(/"/g, '""')}"` : t; };
  const head = ['Date', 'Receipt', 'Status', 'Fund', 'Amount', 'Currency', 'Campaign', 'Name', 'Anonymous', 'Show on list', 'Phone', 'Email', 'Method', 'Transaction', 'Sender', 'Source', 'Message', 'Note'];
  const rows = list.map(d => [d.date, d.receipt, d.status, fundName(cfg, d.fund, 'en'), (d.amount / 10 ** currencyOf(d.currency).decimals).toFixed(currencyOf(d.currency).decimals), d.currency,
    d.campaignId ? title.get(d.campaignId) || d.campaignId : 'Where most needed', d.name, d.anonymous ? 'yes' : '', d.showName ? 'yes' : '', d.phone, d.email, d.method, d.txId, d.sender, d.source, d.message, d.note]);
  return '﻿' + [head, ...rows].map(r => r.map(q).join(',')).join('\r\n') + '\r\n';
};

/** The bell: donations waiting for a check (api/_lib/notifications.ts). */
export const donationsToCheck = async () => (await allDonations()).filter(d => d.status === 'submitted');
