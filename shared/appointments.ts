/** Types and defaults shared by the browser app and the serverless API. */
export type Bi<T = string> = { en: T; bn: T };

export type Provider = 'jitsi' | 'google_meet' | 'zoom' | 'static';

export type AppointmentType = {
  id: string;
  active: boolean;
  title: Bi;
  desc: Bi;
  duration: number; // minutes
  price: number; // BDT, 0 = free
  provider: Provider;
  staticLink: string; // used when provider === 'static'
  color: string;
};

export type TimeWindow = { start: string; end: string }; // 'HH:MM' in owner timezone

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
  types: [
    { id: 'quran-consultation', active: true, duration: 30, price: 0, provider: 'jitsi', staticLink: '', color: '#34d399',
      title: bi('Quran Learning Consultation', 'কুরআন শিক্ষা সংক্রান্ত পরামর্শ'),
      desc: bi('Guidance on learning Quran, Tajweed and Hifz.', 'কুরআন, তাজবীদ ও হিফজ শেখার বিষয়ে পরামর্শ।') },
    { id: 'islamic-education', active: true, duration: 30, price: 0, provider: 'jitsi', staticLink: '', color: '#22d3ee',
      title: bi('Islamic Education Consultation', 'ইসলামিক এডুকেশন কনসালটেশন'),
      desc: bi('Advice on Islamic studies, courses and institutions.', 'ইসলামিক শিক্ষা, কোর্স ও প্রতিষ্ঠান বিষয়ে পরামর্শ।') },
    { id: 'career-roadmap', active: true, duration: 30, price: 500, provider: 'jitsi', staticLink: '', color: '#fbbf24',
      title: bi('Career Guideline & Roadmap', 'ক্যারিয়ার গাইডলাইন ও রোডম্যাপ কনসালটেশন'),
      desc: bi('A clear, step-by-step career plan for your goals.', 'আপনার লক্ষ্য অনুযায়ী ধাপে ধাপে ক্যারিয়ার পরিকল্পনা।') },
    { id: 'web-consultation', active: true, duration: 30, price: 500, provider: 'jitsi', staticLink: '', color: '#d946ef',
      title: bi('Web Design & Development Consultation', 'ওয়েব ডিজাইন ও ডেভেলপমেন্ট কনসালটেশন'),
      desc: bi('Plan your website, web app or redesign.', 'আপনার ওয়েবসাইট, ওয়েব অ্যাপ বা রিডিজাইনের পরিকল্পনা।') },
    { id: 'ai-automation', active: true, duration: 30, price: 500, provider: 'jitsi', staticLink: '', color: '#a78bfa',
      title: bi('AI Agent & Automation Consultation', 'এআই এজেন্ট ও অটোমেশন কনসালটেশন'),
      desc: bi('Find what AI agents and workflows can automate for you.', 'এআই এজেন্ট ও ওয়ার্কফ্লো দিয়ে কী স্বয়ংক্রিয় করা যায় তা খুঁজে বের করা।') },
    { id: 'domain-hosting', active: true, duration: 30, price: 500, provider: 'jitsi', staticLink: '', color: '#38bdf8',
      title: bi('Domain, Hosting & Business Email', 'ডোমেইন, হোস্টিং ও বিজনেস ইমেইল কনসালটেশন'),
      desc: bi('Choose and set up the right domain, hosting and professional email.', 'সঠিক ডোমেইন, হোস্টিং ও প্রফেশনাল ইমেইল বাছাই ও সেটআপ।') },
    { id: 'company-profile', active: true, duration: 30, price: 500, provider: 'jitsi', staticLink: '', color: '#f472b6',
      title: bi('Company Profile & Presentation', 'কোম্পানি প্রোফাইল ও প্রেজেন্টেশন'),
      desc: bi('Plan a professional company profile or presentation deck.', 'প্রফেশনাল কোম্পানি প্রোফাইল বা প্রেজেন্টেশনের পরিকল্পনা।') },
  ],
};

export type Booking = {
  id: string;
  token: string;
  status: 'confirmed' | 'cancelled';
  typeId: string;
  typeTitle: Bi;
  start: string; // UTC ISO
  end: string; // UTC ISO
  timezone: string; // attendee timezone
  name: string;
  email: string;
  phone: string;
  notes: string;
  adminNotes: string;
  meeting: {
    provider: Provider;
    joinUrl: string;
    hostUrl: string;
    externalId: string;
    fallback: boolean;
    error: string;
  };
  createdAt: string;
  cancelledAt: string;
  cancelledBy: '' | 'attendee' | 'admin';
};

export type PublicBooking = Pick<Booking, 'id' | 'status' | 'typeId' | 'typeTitle' | 'start' | 'end' | 'timezone' | 'name'> & {
  meeting: { provider: Provider; joinUrl: string };
};
