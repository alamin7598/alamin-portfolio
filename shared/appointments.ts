/** Types and defaults shared by the browser app and the serverless API. */
export type Bi<T = string> = { en: T; bn: T; ar?: T };

export type Provider = 'jitsi' | 'google_meet' | 'zoom' | 'static';

export type AppointmentType = {
  id: string;
  active: boolean;
  title: Bi;
  desc: Bi;
  duration: number; // minutes
  price: number; // BDT, 0 = free
  priceText?: Bi; // optional label that replaces the price, e.g. "$50 / month"
  badge?: Bi; // optional small tag, e.g. "Popular"
  group?: Bi; // optional dropdown group title; default groups are Free / Paid
  /** Free trial class for new students: the guest is also added to the Students list. */
  trial?: boolean;
  /**
   * Which side of the business it belongs to: tutoring (classes, students) or service (IT, web, AI work for clients).
   * The website's booking chooser, the dashboard's Tutoring and Services groups and the reports split on it.
   * Missing on older settings: worked out by typeCategory().
   */
  category?: BookingCategory;
  provider: Provider;
  staticLink: string; // used when provider === 'static'
  color: string;
};

export type BookingCategory = 'tutoring' | 'service';
export const BOOKING_CATEGORIES: BookingCategory[] = ['tutoring', 'service'];
const TUTORING_HINT = /quran|qur'an|islam|tajweed|tajwid|hifz|class|tutor|student|lesson|কুরআন|ক্লাস|শিক্ষা/i;
/** The category of a session type: as set, else a trial class or a Quran/Islamic/class type is tutoring, else service. */
export const typeCategory = (t: Pick<AppointmentType, 'category' | 'trial' | 'id' | 'title'>): BookingCategory =>
  t.category === 'tutoring' || t.category === 'service' ? t.category : t.trial || TUTORING_HINT.test(`${t.id} ${t.title?.en || ''} ${t.title?.bn || ''}`) ? 'tutoring' : 'service';
/** The category of a booking: stored when it was made, else from its session type (if it still exists), else service. */
export const bookingCategory = (b: Pick<Booking, 'category' | 'typeId' | 'typeTitle'>, types: AppointmentType[]): BookingCategory => {
  if (b.category === 'tutoring' || b.category === 'service') return b.category;
  const t = types.find(x => x.id === b.typeId);
  return typeCategory(t || { id: b.typeId, title: b.typeTitle });
};

export type TimeWindow = { start: string; end: string }; // 'HH:MM' in owner timezone

/** A way to pay for paid sessions (manual mobile banking / bank transfer). Hidden on the site while `account` is empty. */
/**
 * One list for every way people pay (Settings → Payments): shown to guests of paid sessions and printed on invoices.
 * `forBookings` / `onInvoices` false hides it from that place (missing = shown).
 */
export type PaymentMethod = { id: string; label: string; account: string; instructions: Bi; forBookings?: boolean; onInvoices?: boolean };
/** A method guests can use for a paid session. */
export const bookingMethod = (m: PaymentMethod) => !!m.account.trim() && m.forBookings !== false;
export type PaymentSettings = {
  /** When on, paid sessions are held as "awaiting payment" and the meeting link is released after you verify it. */
  enabled: boolean;
  /** Unpaid holds without a submitted transaction are released after this many hours (or at the session start, if sooner). */
  holdHours: number;
  methods: PaymentMethod[];
  note: Bi;
};

export type AppointmentSettings = {
  enabled: boolean;
  timezone: string; // IANA, owner's timezone
  minNoticeHours: number;
  maxDaysAhead: number;
  bufferMinutes: number;
  slotStepMinutes: number;
  weekly: Record<string, TimeWindow[]>; // '0'..'6', 0 = Sunday
  blockedDates: string[]; // 'YYYY-MM-DD'
  requirePhone: boolean;
  intro: Bi;
  types: AppointmentType[];
  payment: PaymentSettings;
};

const bi = (en: string, bn: string): Bi => ({ en, bn });

export const defaultAppointmentSettings: AppointmentSettings = {
  enabled: true,
  timezone: 'Asia/Dhaka',
  minNoticeHours: 6,
  maxDaysAhead: 45,
  bufferMinutes: 10,
  slotStepMinutes: 30,
  weekly: {
    '0': [{ start: '10:00', end: '13:00' }, { start: '16:00', end: '20:00' }],
    '1': [{ start: '10:00', end: '13:00' }, { start: '16:00', end: '20:00' }],
    '2': [{ start: '10:00', end: '13:00' }, { start: '16:00', end: '20:00' }],
    '3': [{ start: '10:00', end: '13:00' }, { start: '16:00', end: '20:00' }],
    '4': [{ start: '10:00', end: '13:00' }, { start: '16:00', end: '20:00' }],
    '5': [],
    '6': [{ start: '16:00', end: '20:00' }],
  },
  blockedDates: [],
  requirePhone: false,
  intro: bi(
    'Pick a time that suits you. You will get a meeting link right after booking.',
    'আপনার সুবিধামতো সময় বেছে নিন। বুকিংয়ের পরপরই মিটিং লিংক পেয়ে যাবেন।'
  ),
  payment: {
    enabled: true,
    holdHours: 24,
    methods: [
      { id: 'bkash', label: 'bKash (Send Money)', account: '', instructions: bi('Send Money to this personal number and use your name as the reference.', 'এই পার্সোনাল নম্বরে সেন্ড মানি করুন, রেফারেন্সে আপনার নাম লিখুন।') },
      { id: 'nagad', label: 'Nagad (Send Money)', account: '', instructions: bi('Send Money to this personal number.', 'এই পার্সোনাল নম্বরে সেন্ড মানি করুন।') },
      { id: 'bank', label: 'Bank transfer', account: '', instructions: bi('Transfer to this account and keep the receipt.', 'এই অ্যাকাউন্টে ট্রান্সফার করে রসিদ রাখুন।') },
    ],
    note: bi('Your slot is held for you. Pay and submit the transaction ID — the meeting link is sent as soon as the payment is verified.', 'আপনার সময়টি সংরক্ষিত আছে। পেমেন্ট করে ট্রানজেকশন আইডি দিন — পেমেন্ট যাচাই হলেই মিটিং লিংক পাঠানো হবে।'),
  },
  types: [
    { id: 'quran-consultation', active: true, category: 'tutoring', duration: 30, price: 0, provider: 'jitsi', staticLink: '', color: '#34d399',
      title: bi('Quran Learning Consultation', 'কুরআন শিক্ষা সংক্রান্ত পরামর্শ'),
      desc: bi('Guidance on learning Quran, Tajweed and Hifz.', 'কুরআন, তাজবীদ ও হিফজ শেখার বিষয়ে পরামর্শ।') },
    { id: 'islamic-education', active: true, category: 'tutoring', duration: 30, price: 0, provider: 'jitsi', staticLink: '', color: '#22d3ee',
      title: bi('Islamic Education Consultation', 'ইসলামিক এডুকেশন কনসালটেশন'),
      desc: bi('Advice on Islamic studies, courses and institutions.', 'ইসলামিক শিক্ষা, কোর্স ও প্রতিষ্ঠান বিষয়ে পরামর্শ।') },
    { id: 'career-roadmap', active: true, category: 'service', duration: 30, price: 500, provider: 'jitsi', staticLink: '', color: '#fbbf24',
      title: bi('Career Guideline & Roadmap', 'ক্যারিয়ার গাইডলাইন ও রোডম্যাপ কনসালটেশন'),
      desc: bi('A clear, step-by-step career plan for your goals.', 'আপনার লক্ষ্য অনুযায়ী ধাপে ধাপে ক্যারিয়ার পরিকল্পনা।') },
    { id: 'web-consultation', active: true, category: 'service', duration: 30, price: 500, provider: 'jitsi', staticLink: '', color: '#d946ef',
      title: bi('Web Design & Development Consultation', 'ওয়েব ডিজাইন ও ডেভেলপমেন্ট কনসালটেশন'),
      desc: bi('Plan your website, web app or redesign.', 'আপনার ওয়েবসাইট, ওয়েব অ্যাপ বা রিডিজাইনের পরিকল্পনা।') },
    { id: 'ai-automation', active: true, category: 'service', duration: 30, price: 500, provider: 'jitsi', staticLink: '', color: '#a78bfa',
      title: bi('AI Agent & Automation Consultation', 'এআই এজেন্ট ও অটোমেশন কনসালটেশন'),
      desc: bi('Find what AI agents and workflows can automate for you.', 'এআই এজেন্ট ও ওয়ার্কফ্লো দিয়ে কী স্বয়ংক্রিয় করা যায় তা খুঁজে বের করা।') },
    { id: 'domain-hosting', active: true, category: 'service', duration: 30, price: 500, provider: 'jitsi', staticLink: '', color: '#38bdf8',
      title: bi('Domain, Hosting & Business Email', 'ডোমেইন, হোস্টিং ও বিজনেস ইমেইল কনসালটেশন'),
      desc: bi('Choose and set up the right domain, hosting and professional email.', 'সঠিক ডোমেইন, হোস্টিং ও প্রফেশনাল ইমেইল বাছাই ও সেটআপ।') },
    { id: 'company-profile', active: true, category: 'service', duration: 30, price: 500, provider: 'jitsi', staticLink: '', color: '#f472b6',
      title: bi('Company Profile & Presentation', 'কোম্পানি প্রোফাইল ও প্রেজেন্টেশন'),
      desc: bi('Plan a professional company profile or presentation deck.', 'প্রফেশনাল কোম্পানি প্রোফাইল বা প্রেজেন্টেশনের পরিকল্পনা।') },
    { id: 'trial-class', active: true, trial: true, category: 'tutoring', duration: 30, price: 0, provider: 'jitsi', staticLink: '', color: '#10b981',
      badge: bi('Start here', 'এখান থেকে শুরু'), group: bi('Quran classes (1-to-1)', 'কুরআন ক্লাস (১-টু-১)'),
      title: bi('Free trial Quran class', 'ফ্রি ট্রায়াল কুরআন ক্লাস'),
      desc: bi('A 30-minute 1-to-1 trial: a level check, a short lesson and the plan that fits you. Monthly plans are agreed after the trial.', '৩০ মিনিটের ১-টু-১ ট্রায়াল: লেভেল যাচাই, ছোট একটি ক্লাস এবং আপনার জন্য উপযুক্ত প্ল্যান। মাসিক প্ল্যান ট্রায়ালের পর ঠিক হয়।') },
  ],
};

export type Booking = {
  id: string;
  token: string;
  status: 'pending_payment' | 'confirmed' | 'cancelled';
  typeId: string;
  typeTitle: Bi;
  /** Tutoring or service, from the session type when it was booked (see bookingCategory). */
  category?: BookingCategory;
  start: string; // UTC ISO
  end: string; // UTC ISO
  timezone: string; // attendee timezone
  name: string;
  email: string;
  phone: string;
  notes: string;
  adminNotes: string;
  /** Monthly plan the student is interested in (trial classes). */
  plan?: string;
  meeting: {
    provider: Provider;
    joinUrl: string;
    hostUrl: string;
    externalId: string;
    fallback: boolean;
    error: string;
  };
  /** Present on paid sessions. */
  payment?: {
    amount: string;
    method: string;
    txId: string;
    sender: string;
    submittedAt: string;
    verifiedAt: string;
    /** Unpaid hold ends at this time unless a transaction is submitted. */
    expiresAt: string;
    /** What the guest pays in whole taka, after any promo code (bookings made before this have only `amount`). */
    price?: number;
  };
  /** A promo code used for this booking: the code, the taka it took off and the session's full price. */
  promo?: { code: string; off: number; price: number };
  createdAt: string;
  cancelledAt: string;
  cancelledBy: '' | 'attendee' | 'admin' | 'expired';
};

export const isPaidType = (t: Pick<AppointmentType, 'price' | 'priceText'>) => !!(t.price || t.priceText?.en || t.priceText?.bn);

export type PublicBooking = Pick<Booking, 'id' | 'status' | 'typeId' | 'typeTitle' | 'start' | 'end' | 'timezone' | 'name' | 'cancelledBy'> & {
  meeting: { provider: Provider; joinUrl: string };
  payment?: Pick<NonNullable<Booking['payment']>, 'amount' | 'method' | 'txId' | 'submittedAt' | 'expiresAt'> & { methods: PaymentMethod[]; note: Bi };
};

/** Monthly plans used to be bookable appointment types; they now start with the free trial class instead. */
export const LEGACY_PLAN_TYPE_IDS = ['plan-silver', 'plan-gold', 'plan-diamond'];

/* ---------- students ---------- */
/**
 * active / paused / left (Tutoring → Students). Older records may still hold the admissions-pipeline values:
 * 'enrolled' (= active), 'dropped' (= left), 'new' and 'trial_done' (not enrolled yet: they belong in Enquiries).
 * See studentState() in shared/tutoring.ts.
 */
export type StudentStatus = 'active' | 'paused' | 'left' | 'new' | 'trial_done' | 'enrolled' | 'dropped';
/** 'YYYY-MM' months: fees stop from `from` and start again in `to` (missing = not back yet). */
export type StudentPause = { from: string; to?: string };
export type Student = {
  id: string;
  name: string;
  email: string;
  phone: string;
  plan: string;
  status: StudentStatus;
  source: 'trial' | 'manual' | 'enquiry' | 'program' | 'course';
  bookingId: string;
  trialAt: string;
  startedAt: string;
  notes: string;
  createdAt: string;
  updatedAt: string;
  /** Parent / guardian (receipts and reports go to them). */
  guardian?: string;
  /** Monthly fee in minor units of `currency` (0 / missing = no monthly fee). */
  fee?: number;
  currency?: string;
  /** Day of the month the fee is due (else the Tutoring setting). */
  feeDay?: number;
  /** First month a fee is due ('YYYY-MM'). */
  feesFrom?: string;
  /** When the status last changed ('YYYY-MM-DD'): no fees are due from that month while paused or after leaving. */
  statusSince?: string;
  /**
   * Months without fees, kept by saveStudent when the status goes from active to paused / left and back:
   * `from` is the first month without a fee, `to` the month fees started again (not itself skipped; open while
   * still paused or left). Older students have none and are worked out from statusSince alone.
   */
  pauses?: StudentPause[];
  /** Regular weekly classes (owner's timezone) and their meeting link. */
  schedule?: { slots: { day: number; time: string }[]; duration: number; link: string };
  /** The enquiry this student came from. */
  enquiryId?: string;
  /** The billing client their receipts are made out to. */
  billingClientId?: string;
};
