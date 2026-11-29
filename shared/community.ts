/**
 * Community work (module "community", shared/features.ts): campaigns, donations with three funds kept apart
 * (general gifts, sadaqah and zakat), the public donor list, volunteers and impact reports. Client-safe: the server
 * (api/_lib/community), the dashboard (src/admin/community) and the website home section share these shapes.
 *
 * Money is stored in minor units (poisha, cents) like billing and program fees (shared/billing.ts).
 * Zakat rule (Islamic requirement): zakat is never added to sadaqah or general gifts — every total, balance, report
 * and receipt here is kept per fund, and no function returns a sum across funds.
 */
export type CLang = 'en' | 'bn' | 'ar';
export const C_LANGS: CLang[] = ['en', 'bn', 'ar'];
export type Tri = { en: string; bn: string; ar: string };
export const emptyTri = (): Tri => ({ en: '', bn: '', ar: '' });
/** The text in a language, English (then Bangla, Arabic) when that one is empty. */
export const t3 = (v: Partial<Tri> | undefined | null, l: CLang = 'en') => ((v?.[l] || '').trim() || (v?.en || '').trim() || (v?.bn || '').trim() || (v?.ar || '').trim());

/* ------------------------------------------------------------------ funds */

export const FUNDS = ['general', 'sadaqah', 'zakat'] as const;
export type Fund = typeof FUNDS[number];
export const isFund = (v: unknown): v is Fund => (FUNDS as readonly string[]).includes(v as string);

/** Built-in fund names (Settings → Community can reword them). */
export const FUND_NAME: Record<Fund, Tri> = {
  general: { en: 'General donation', bn: 'সাধারণ অনুদান', ar: 'تبرع عام' },
  sadaqah: { en: 'Sadaqah', bn: 'সাদাকা', ar: 'صدقة' },
  zakat: { en: 'Zakat', bn: 'যাকাত', ar: 'زكاة' },
};
export const FUND_NOTE: Record<Fund, Tri> = {
  general: { en: 'Used wherever the work needs it most.', bn: 'কাজের যেখানে সবচেয়ে বেশি প্রয়োজন সেখানে ব্যবহার হবে।', ar: 'يُصرف حيث تشتد الحاجة.' },
  sadaqah: { en: 'Voluntary charity for the poor and for good causes.', bn: 'গরিব ও ভালো কাজের জন্য নফল দান।', ar: 'صدقة تطوعية للفقراء وأعمال الخير.' },
  zakat: { en: 'Kept in a separate zakat fund and given only to those eligible for zakat.', bn: 'আলাদা যাকাত তহবিলে রাখা হয় এবং শুধু যাকাতের হকদারদের দেওয়া হয়।', ar: 'تُحفظ في صندوق زكاة منفصل ولا تُعطى إلا لمستحقيها.' },
};

/* ------------------------------------------------------------------ settings */

export type CommunitySettings = {
  /** Currency of new campaigns and of donations that are not for a campaign. */
  currency: string;
  /** Suggested amounts on the donate forms, in major units (taka, dollars). */
  quickAmounts: number[];
  /** Amounts next to names on the public donor list. */
  donorAmounts: boolean;
  /** Fund wording on the website and receipts ('' = built-in). */
  fundNames: Record<Fund, Tri>;
  fundNotes: Record<Fund, Tri>;
  /** Shown on receipts. */
  org: { name: Tri; reg: string; address: Tri; phone: string; email: string };
  receiptFooter: Tri;
  intro: { campaigns: Tri; donate: Tri; volunteer: Tri };
};

const str = (v: unknown, max: number) => String(typeof v === 'string' ? v : '').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').replace(/\r\n?/g, '\n').slice(0, max);
const tri = (v: any, max: number): Tri => ({ en: str(v?.en, max), bn: str(v?.bn, max), ar: str(v?.ar, max) });
const byFund = (v: any, max: number) => Object.fromEntries(FUNDS.map(f => [f, tri(v?.[f], max)])) as Record<Fund, Tri>;

export const DEFAULT_COMMUNITY_SETTINGS: CommunitySettings = {
  currency: 'BDT', quickAmounts: [500, 1000, 2000, 5000], donorAmounts: false,
  fundNames: byFund({}, 60), fundNotes: byFund({}, 200),
  org: { name: emptyTri(), reg: '', address: emptyTri(), phone: '', email: '' },
  receiptFooter: emptyTri(), intro: { campaigns: emptyTri(), donate: emptyTri(), volunteer: emptyTri() },
};

export const cleanCommunitySettings = (v: any): CommunitySettings => {
  const cur = String(v?.currency || '').toUpperCase();
  const quick = (Array.isArray(v?.quickAmounts) ? v.quickAmounts : DEFAULT_COMMUNITY_SETTINGS.quickAmounts)
    .map((x: unknown) => Math.round(Number(x))).filter((x: number) => Number.isFinite(x) && x > 0 && x <= 1e9);
  return {
    currency: /^[A-Z]{3}$/.test(cur) ? cur : 'BDT',
    quickAmounts: [...new Set<number>(quick)].slice(0, 6),
    donorAmounts: v?.donorAmounts === true,
    fundNames: byFund(v?.fundNames, 60),
    fundNotes: byFund(v?.fundNotes, 200),
    org: { name: tri(v?.org?.name, 120), reg: str(v?.org?.reg, 80).trim(), address: tri(v?.org?.address, 300), phone: str(v?.org?.phone, 40).trim(), email: str(v?.org?.email, 120).trim() },
    receiptFooter: tri(v?.receiptFooter, 600),
    intro: { campaigns: tri(v?.intro?.campaigns, 600), donate: tri(v?.intro?.donate, 600), volunteer: tri(v?.intro?.volunteer, 600) },
  };
};

/** The owner's wording in this language, else the built-in name in this language. */
export const fundName = (s: Pick<CommunitySettings, 'fundNames'> | null | undefined, f: Fund, l: CLang) => (s?.fundNames?.[f]?.[l] || '').trim() || FUND_NAME[f][l];
export const fundNote = (s: Pick<CommunitySettings, 'fundNotes'> | null | undefined, f: Fund, l: CLang) => ((s?.fundNotes?.[f]?.[l] || '').trim() || FUND_NOTE[f][l]);

/* ------------------------------------------------------------------ campaigns */

export const CAMPAIGN_STATUSES = ['draft', 'running', 'completed', 'archived'] as const;
export type CampaignStatus = typeof CAMPAIGN_STATUSES[number];
/** Statuses shown on the website. */
export const PUBLIC_STATUSES: CampaignStatus[] = ['running', 'completed'];
export const CAMPAIGN_SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const slugify = (s: string) => String(s || '').toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '')
  .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60).replace(/-+$/g, '');

export type Spending = {
  id: string;
  /** 'YYYY-MM-DD'. */
  date: string;
  fund: Fund;
  /** Minor units of the campaign's currency. */
  amount: number;
  what: string;
  /** Photo of the bill or receipt (uploaded or https). */
  receipt: string;
  createdAt: string;
};

export type ImpactReport = {
  published: boolean;
  publishedAt: string;
  /** Short report (Markdown). */
  text: Tri;
  /** People helped. */
  people: number;
  /** Distribution photos. */
  photos: string[];
};
export const emptyReport = (): ImpactReport => ({ published: false, publishedAt: '', text: emptyTri(), people: 0, photos: [] });

export type Campaign = {
  id: string;
  slug: string;
  status: CampaignStatus;
  title: Tri;
  summary: Tri;
  /** Markdown. */
  story: Tri;
  cover: string;
  gallery: string[];
  /** Minor units; 0 = no goal. */
  goal: number;
  currency: string;
  /** 'YYYY-MM-DD' ('' = not set). */
  startsOn: string;
  endsOn: string;
  /** Funds it accepts (zakat only while the zakat part is on). */
  funds: Fund[];
  /** Volunteers can sign up for it. */
  volunteers: boolean;
  report: ImpactReport;
  createdAt: string;
  updatedAt: string;
};
export type CampaignSummary = Pick<Campaign, 'id' | 'slug' | 'status' | 'title' | 'summary' | 'cover' | 'goal' | 'currency' | 'startsOn' | 'endsOn' | 'funds' | 'volunteers' | 'createdAt' | 'updatedAt'> & { reportPublished: boolean };
export const summarizeCampaign = (c: Campaign): CampaignSummary => ({
  id: c.id, slug: c.slug, status: c.status, title: c.title, summary: c.summary, cover: c.cover, goal: c.goal, currency: c.currency,
  startsOn: c.startsOn, endsOn: c.endsOn, funds: c.funds, volunteers: c.volunteers, createdAt: c.createdAt, updatedAt: c.updatedAt, reportPublished: !!c.report?.published,
});
export const campaignPath = (slug: string, l: CLang = 'en') => `/campaigns/${slug}${l === 'en' ? '' : `?lang=${l}`}`;
/** Running first, then completed, newest start first. */
export const sortCampaigns = <T extends Pick<Campaign, 'status' | 'startsOn' | 'createdAt'>>(list: T[]) =>
  [...list].sort((a, b) => CAMPAIGN_STATUSES.indexOf(a.status) - CAMPAIGN_STATUSES.indexOf(b.status) || (b.startsOn || b.createdAt).localeCompare(a.startsOn || a.createdAt) || b.createdAt.localeCompare(a.createdAt));

/* ------------------------------------------------------------------ donations */

export const DONATION_STATUSES = ['pending', 'submitted', 'verified', 'rejected'] as const;
export type DonationStatus = typeof DONATION_STATUSES[number];
export type DonationSource = 'web' | 'manual' | 'gateway';

export type Donation = {
  id: string;
  /** The donor's private link (receipt page); '' never. */
  token: string;
  /** '' = not for a campaign ("where most needed"). */
  campaignId: string;
  fund: Fund;
  /** Minor units. */
  amount: number;
  currency: string;
  /** As given (for the receipt; never shown publicly unless `showName`). */
  name: string;
  /** Hide the name everywhere public. */
  anonymous: boolean;
  /** "Show my name on the donor list" (consent). */
  showName: boolean;
  /** Name for the donor list ('' = the first name). */
  publicName: string;
  phone: string;
  email: string;
  message: string;
  lang: CLang;
  status: DonationStatus;
  source: DonationSource;
  /** How it was paid: a Settings → Payments label, "Cash", or the gateway provider. */
  method: string;
  txId: string;
  sender: string;
  submittedAt: string;
  verifiedAt: string;
  rejectedAt: string;
  reason: string;
  /** Receipt number (DON-2026-0001; zakat: ZKT-2026-0001). */
  receipt: string;
  gatewayTxn?: string;
  /** Owner's note (never public). */
  note: string;
  /** Day it was given ('YYYY-MM-DD', owner's calendar). */
  date: string;
  createdAt: string;
};

/** The donations document key of a campaign ('general' for gifts not tied to one). */
export const donationKey = (campaignId: string) => campaignId || 'general';
export const receiptSeries = (f: Fund) => (f === 'zakat' ? 'ZKT' : 'DON');

/** Verified amounts per currency per fund (never added across funds). */
export type FundAmounts = Partial<Record<Fund, number>>;
export type ByCurrency = Record<string, FundAmounts>;
export const fundTotals = (list: Pick<Donation, 'status' | 'currency' | 'fund' | 'amount'>[]): ByCurrency => {
  const out: ByCurrency = {};
  for (const d of list) {
    if (d.status !== 'verified' || !(d.amount > 0)) continue;
    const c = (out[d.currency] ||= {});
    c[d.fund] = (c[d.fund] || 0) + d.amount;
  }
  return out;
};
/** Spent per fund (one currency: the campaign's). */
export const spentByFund = (list: Pick<Spending, 'fund' | 'amount'>[]): FundAmounts => {
  const out: FundAmounts = {};
  for (const s of list) out[s.fund] = (out[s.fund] || 0) + s.amount;
  return out;
};
/** Collected, spent and balance of each fund (only funds with money in or out). */
export const fundBalances = (received: FundAmounts, spent: FundAmounts) =>
  FUNDS.filter(f => (received[f] || 0) || (spent[f] || 0)).map(f => ({ fund: f, received: received[f] || 0, spent: spent[f] || 0, balance: (received[f] || 0) - (spent[f] || 0) }));
/** How much zakat may still be spent (never below zero). */
export const zakatLeft = (received: FundAmounts, spent: FundAmounts) => Math.max(0, (received.zakat || 0) - (spent.zakat || 0));

/**
 * The bars of a campaign's progress: one segment per fund, each its own width of the goal (capped so the bar never
 * runs past 100%). The funds are drawn side by side, never added into one number.
 */
export const progressSegments = (goal: number, amounts: FundAmounts) => {
  let room = 100;
  return FUNDS.filter(f => (amounts[f] || 0) > 0).map(f => {
    const pct = goal > 0 ? Math.min(room, (amounts[f]! / goal) * 100) : 0;
    room -= pct;
    return { fund: f, amount: amounts[f]!, pct: Math.round(pct * 10) / 10 };
  });
};

/** A donor as the public list shows them: a name only with consent, never the fund, the amount only when allowed. */
export type PublicDonor = { name: string; amount?: number; currency?: string; date: string };
export const firstName = (n: string) => String(n || '').trim().split(/\s+/)[0] || '';
export const publicDonors = (list: Donation[], showAmounts: boolean, max = 100): PublicDonor[] =>
  list.filter(d => d.status === 'verified')
    .sort((a, b) => (b.verifiedAt || b.createdAt).localeCompare(a.verifiedAt || a.createdAt))
    .slice(0, max)
    .map(d => ({
      name: d.showName && !d.anonymous ? (d.publicName || firstName(d.name)) : '',
      ...(showAmounts ? { amount: d.amount, currency: d.currency } : {}),
      date: (d.verifiedAt || d.createdAt).slice(0, 10),
    }));

/* ------------------------------------------------------------------ volunteers */

export const VOLUNTEER_STATUSES = ['new', 'active', 'inactive'] as const;
export type VolunteerStatus = typeof VOLUNTEER_STATUSES[number];
export type VolunteerTask = { id: string; campaignId: string; title: string; /** 'YYYY-MM-DD'. */ date: string; done: boolean };
export type Volunteer = {
  id: string;
  name: string;
  phone: string;
  email: string;
  area: string;
  skills: string;
  availability: string;
  /** Campaign they signed up for ('' = any). */
  campaignId: string;
  message: string;
  status: VolunteerStatus;
  tasks: VolunteerTask[];
  note: string;
  source: 'web' | 'manual';
  lang: CLang;
  createdAt: string;
  updatedAt: string;
};
