import type { TeamSettings } from '../../shared/team';
import { SAMPLE_REVIEWS } from '../../shared/reviews.js';
import type { Promo, ReviewDisplay, SiteLangs, Tracking, WhatsNewDisplay } from '../../shared/promotions.js';
export type { Lang } from '../i18n';
import { SEED_PROJECTS } from '../../shared/projectSeeds.js';
import type { SkySettings } from '../../shared/sky.js';
import type { AgentSettings, MaintenanceSettings, NotifySettings } from '../../shared/controls.js';
import type { LegalSettings } from '../../shared/legal.js';
import type { CallItem, SiteLook } from '../../shared/siteLook.js';
export type Bi<T = string> = { en: T; bn: T; ar?: T };

/** Project category id. The built-in ones are below; the owner can add more from the dashboard. */
export type CategoryId = string;
export type ProjectCategory = { id: CategoryId; label: Bi; icon: string };

/** Icons a category can use (rendered by the projects section and the dashboard). */
export const CATEGORY_ICONS = ['passport', 'plane', 'sparkles', 'shopping', 'book', 'graduation', 'building', 'code', 'heart', 'briefcase', 'moon', 'globe'] as const;

export const categories: ProjectCategory[] = [
  { id: 'immigration', label: { en: 'Immigration & Consular', bn: 'ইমিগ্রেশন ও কনস্যুলার', ar: 'الهجرة والخدمات القنصلية' }, icon: 'passport' },
  { id: 'travel-realestate', label: { en: 'Travel & Real Estate', bn: 'ট্রাভেল ও রিয়েল এস্টেট', ar: 'السفر والعقارات' }, icon: 'plane' },
  { id: 'saas-ai', label: { en: 'SaaS & AI Tools', bn: 'সাস ও এআই টুলস', ar: 'تطبيقات SaaS وأدوات الذكاء الاصطناعي' }, icon: 'sparkles' },
  { id: 'print-ecommerce', label: { en: 'Print & E-commerce', bn: 'প্রিন্ট ও ই-কমার্স', ar: 'الطباعة والتجارة الإلكترونية' }, icon: 'shopping' },
  { id: 'education', label: { en: 'Education & Presentation', bn: 'শিক্ষা ও প্রেজেন্টেশন', ar: 'التعليم والعروض التقديمية' }, icon: 'book' },
];

export type Project = {
  id: string;
  visible: boolean;
  featured: boolean;
  category: CategoryId;
  title: Bi;
  tagline: Bi;
  desc: Bi;
  highlights: Bi<string[]>;
  tech: string[];
  live: string;
  github: string;
  /** Optional screenshot URL or data URI. Empty = generated 3D mockup. */
  image: string;
  accent: [string, string];
  /** Optional case story. Shown only when filled in the dashboard — never made up. */
  story?: { problem: Bi; solution: Bi; result: Bi };
};

/** True when the project has at least one part of its story written. */
export const hasStory = (p: Project) => !!p.story && [p.story.problem, p.story.solution, p.story.result].some(b => b?.en?.trim() || b?.bn?.trim());

export type SiteSettings = {
  /** Modules switched off in Settings → Profile & business (shared/modules.ts); missing = all on. */
  /** Old switch list (before the Modules Store); read only when `features` is missing. */
  modulesOff?: string[];
  /** Modules Store: module and part ids switched off (shared/features.ts). */
  features?: { off: string[]; v?: number };
  /** Who the site is for; the dashboard's and the website's wording follows it (shared/features.ts). */
  identity?: 'person' | 'organization';
  email: string;
  phone: string;
  whatsapp: string;
  website: string;
  address: string;
  facebook: string;
  linkedin: string;
  github: string;
  youtube: string;
  instagram: string;
  twitter: string;
  /** Google Analytics 4 measurement ID (G-…). Empty = no Google Analytics. */
  gaId?: string;
  /** The address in Bangla and Arabic. Empty = the English address is shown. */
  addressBn?: string;
  addressAr?: string;
  /** Search and link-preview text set in the dashboard (Site settings & SEO). Empty fields keep the built-in text. */
  seo?: SiteSeo;
  /** Dashboard clock, prayer times and weather (place, method, display). Missing = Dhaka defaults (shared/sky.ts). Never sent to visitors. */
  sky?: SkySettings;
  /** Settings → Promotions: announcement ticker and pop-up (shared/promotions.ts). */
  promo?: Promo;
  /** Settings → Promotions → Reviews display. */
  reviewDisplay?: ReviewDisplay;
  /** Settings → Integrations → Tracking: tag IDs besides GA4 (gaId). */
  tracking?: Tracking;
  /** Settings → Website → Languages: Bangla / Arabic in the visitor's language button. */
  siteLangs?: SiteLangs;
  /** Settings → Website → What's new. */
  whatsNew?: WhatsNewDisplay;
  /** Settings → Team: roles, pay kinds, default payout day, WhatsApp on a new task (shared/team.ts). Never sent to visitors. */
  team?: TeamSettings;
  /** Settings → My profile (shared/controls.ts): your name and title (a person) or the brand / company name (an organisation). */
  profileName?: string;
  profileTitle?: { en: string; bn: string; ar: string };
  brandName?: string;
  /** Settings → Notifications: event × channel pairs switched off (shared/controls.ts). */
  notify?: NotifySettings;
  /** Settings → Maintenance mode: the public site shows a "Back soon" page (api/_lib/maintenance.ts). */
  maintenance?: MaintenanceSettings;
  /** Settings → Search & languages → AI agents: llms.txt, the MCP server, AI training in robots.txt. */
  agents?: AgentSettings;
  /** Settings → Legal pages: your own privacy policy and terms (empty = the built-in text, shared/legal.ts). */
  legal?: LegalSettings;
  /** Settings → Control Center: setup steps marked as done by hand. */
  setup?: { done: string[] };
  /** Settings → Site look / Header & footer / Home & portfolio (shared/siteLook.ts). Missing = today's look. */
  site?: SiteLook;
  /** Settings → Header & footer → Call menu: numbers and apps in the call menu (shared/siteLook.ts). */
  callMenu?: { items: CallItem[] };
};

/** Search engine and social preview settings. Every field is optional; see shared/seo.ts for how they are read. */
export type SiteSeo = {
  /** Browser tab and search result title of the home page. */
  title?: { en?: string; bn?: string; ar?: string };
  /** Search result description of the home page (and the short summary agents read). */
  description?: { en?: string; bn?: string; ar?: string };
  /** Image shown when a link is shared (Facebook, WhatsApp, LinkedIn …): an uploaded photo or an https URL. */
  image?: string;
  /** Google Search Console "HTML tag" verification code (only the content value). */
  google?: string;
  /** Bing Webmaster Tools verification code (msvalidate.01). */
  bing?: string;
};

export type Testimonial = {
  id: string;
  visible: boolean;
  rating: number;
  name: Bi;
  role: Bi;
  quote: Bi;
  /** Which service the review is about (see shared/reviews.ts). */
  service?: string;
  /** Student or client review (missing: worked out by reviewAudience in shared/reviews.ts). */
  audience?: 'student' | 'client';
  /** Uploaded reviewer photo (/api/gallery?id=…). */
  photo?: string;
  /** Built-in sample, shown with a "Sample" tag. */
  sample?: boolean;
  /** Set on reviews sent through the public review form. */
  createdAt?: string;
};

export type SiteData = { version: 1; settings: SiteSettings; projects: Project[]; testimonials: Testimonial[]; categories: ProjectCategory[] };

export const defaultSettings: SiteSettings = {
  identity: 'person',
  profileName: 'Al Amin',
  profileTitle: {
    en: 'Hafez, Educator & AI Technologist',
    bn: 'হাফেজ, শিক্ষক ও এআই প্রযুক্তিবিদ',
    ar: 'حافظ ومعلّم وتقني ذكاء اصطناعي',
  },
  email: 'alaminbd7598@gmail.com',
  phone: '+880 1850-539299',
  whatsapp: '8801850539299',
  website: 'https://portfolio.alamin.us',
  address: 'H-30, R-16, S-12, Uttara, Dhaka-1230',
  addressBn: 'বাড়ি-৩০, রোড-১৬, সেক্টর-১২, উত্তরা, ঢাকা-১২৩০',
  addressAr: 'منزل 30، شارع 16، قطاع 12، أُتّارا، دكا-1230',
  seo: {
    title: {
      en: 'Al Amin | Hafez, Educator & AI Technologist',
      bn: 'আল আমিন | হাফেজ, শিক্ষক ও এআই প্রযুক্তিবিদ',
      ar: 'الأمين | حافظ ومعلّم وتقني ذكاء اصطناعي',
    },
    description: {
      en: 'Al Amin — Hafez, educator and AI technologist in Dhaka: AI-driven websites, automation and IT operations, plus online Quran & Tajweed classes.',
      bn: 'আল আমিন — ঢাকার হাফেজ, শিক্ষক ও এআই প্রযুক্তিবিদ। এআই-চালিত ওয়েবসাইট, এআই অটোমেশন ও আইটি অপারেশনস, সাথে কুরআন ও তাজবীদ শিক্ষা। লাইভ প্রজেক্ট দেখুন এবং যোগাযোগ করুন।',
      ar: 'الأمين — حافظ ومعلّم وتقني ذكاء اصطناعي في دكا، بنغلاديش. تطوير مواقع بالذكاء الاصطناعي، وأتمتة، وعمليات تقنية المعلومات، مع تعليم القرآن والتجويد.',
    },
    image: 'https://portfolio.alamin.us/og-image.jpg',
  },
  callMenu: {
    items: [
      { label: { en: 'Phone', bn: 'ফোন', ar: 'هاتف' }, type: 'phone', value: '+8801850539299' },
      { label: { en: 'WhatsApp', bn: 'হোয়াটসঅ্যাপ', ar: 'واتساب' }, type: 'whatsapp', value: '+8801850539299' },
    ],
  },
  facebook: '',
  linkedin: '',
  github: '',
  youtube: '',
  instagram: '',
  twitter: '',
};

const bi = (en: string, bn: string): Bi => ({ en, bn });
const hl = (en: string[], bn: string[]): Bi<string[]> => ({ en, bn });

export const defaultProjects: Project[] = [
  ...SEED_PROJECTS,
  {
    id: 'heading-west-immigration',
    visible: true,
    featured: true,
    category: 'immigration',
    title: bi('Heading-West Immigration', 'হেডিং-ওয়েস্ট ইমিগ্রেশন'),
    tagline: bi('Corporate site for an immigration services firm', 'ইমিগ্রেশন সার্ভিস ফার্মের কর্পোরেট ওয়েবসাইট'),
    desc: bi(
      'Official web presence of Heading-West Immigration Services Inc. It presents the firm’s immigration and visa consulting services in a clean, trust-focused layout with a clear path to book a consultation.',
      'হেডিং-ওয়েস্ট ইমিগ্রেশন সার্ভিসেস ইনক.-এর অফিসিয়াল ওয়েব উপস্থিতি। পরিচ্ছন্ন ও আস্থাজাগানিয়া ডিজাইনে ইমিগ্রেশন ও ভিসা পরামর্শ সেবা তুলে ধরা হয়েছে, সঙ্গে কনসালটেশন বুকিংয়ের স্পষ্ট পথ।'
    ),
    highlights: hl(
      ['Service-focused landing experience', 'Clear consultation call-to-action', 'Fully responsive on mobile and desktop'],
      ['সেবাভিত্তিক ল্যান্ডিং অভিজ্ঞতা', 'কনসালটেশনের জন্য স্পষ্ট কল-টু-অ্যাকশন', 'মোবাইল ও ডেস্কটপে সম্পূর্ণ রেসপন্সিভ']
    ),
    tech: ['React', 'TypeScript', 'Tailwind CSS'],
    live: 'https://heading-west-immigration.ai.studio',
    github: '',
    image: '',
    accent: ['#2563eb', '#0ea5e9'],
  },
  {
    id: 'nixsul-consular-solutions',
    visible: true,
    featured: false,
    category: 'immigration',
    title: bi('Nixsul Consular Solutions', 'নিক্সসুল কনস্যুলার সলিউশনস'),
    tagline: bi('Consular and document-support services', 'কনস্যুলার ও ডকুমেন্ট সাপোর্ট সেবা'),
    desc: bi(
      'A professional website for a consular solutions provider, explaining document-support and consular services step by step and guiding visitors to get in touch quickly.',
      'কনস্যুলার সলিউশন প্রদানকারী প্রতিষ্ঠানের পেশাদার ওয়েবসাইট। ডকুমেন্ট সাপোর্ট ও কনস্যুলার সেবাগুলো ধাপে ধাপে বুঝিয়ে দ্রুত যোগাযোগে উৎসাহিত করে।'
    ),
    highlights: hl(
      ['Structured service explanations', 'Quick-contact enquiry flow', 'Professional, credibility-first design'],
      ['গোছানো সেবা-বিবরণ', 'দ্রুত যোগাযোগের এনকোয়্যারি ফ্লো', 'পেশাদার ও বিশ্বাসযোগ্য ডিজাইন']
    ),
    tech: ['React', 'TypeScript', 'Tailwind CSS'],
    live: 'https://nixsul-consular-solutions.ai.studio',
    github: '',
    image: '',
    accent: ['#7c3aed', '#c026d3'],
  },
  {
    id: 'nrb-consular-services',
    visible: true,
    featured: false,
    category: 'immigration',
    title: bi('NRB Consular Services', 'এনআরবি কনস্যুলার সার্ভিসেস'),
    tagline: bi('Services portal for non-resident Bangladeshis', 'প্রবাসী বাংলাদেশিদের জন্য সেবা পোর্টাল'),
    desc: bi(
      'A services website built for non-resident Bangladeshis (NRB), making consular and documentation help easy to discover and request from anywhere in the world.',
      'প্রবাসী বাংলাদেশিদের (এনআরবি) জন্য তৈরি সেবা-ওয়েবসাইট, যাতে বিশ্বের যেকোনো স্থান থেকে কনস্যুলার ও ডকুমেন্টেশন সহায়তা সহজে খুঁজে নিয়ে অনুরোধ করা যায়।'
    ),
    highlights: hl(
      ['Built around the needs of expatriates', 'Easy-to-scan service categories', 'Mobile-first for on-the-go users'],
      ['প্রবাসীদের প্রয়োজনকে কেন্দ্র করে তৈরি', 'সহজে চোখ বোলানো যায় এমন সেবা-ক্যাটাগরি', 'চলতি পথের ব্যবহারকারীদের জন্য মোবাইল-ফার্স্ট']
    ),
    tech: ['React', 'TypeScript', 'Tailwind CSS'],
    live: 'https://nrb-consular-services.ai.studio/',
    github: '',
    image: '',
    accent: ['#059669', '#14b8a6'],
  },

  // ---------- Travel & Real Estate ----------
  {
    id: 'wakalat-travel',
    visible: true,
    featured: true,
    category: 'travel-realestate',
    title: bi('Wakalat Travel & Migration', 'ওয়াকালাত ট্রাভেল অ্যান্ড মাইগ্রেশন'),
    tagline: bi('Air tickets, visa, Hajj & Umrah — book, pay and track online', 'এয়ার টিকিট, ভিসা, হজ্জ ও ওমরাহ — অনলাইনে বুক, পেমেন্ট ও ট্র্যাক'),
    desc: bi(
      'A full travel-agency platform for a MoCAT-registered agency in Mirpur, Dhaka. Customers can search flights and hotels, explore tour and Hajj & Umrah packages, check visa requirements by country, pay via bKash/Nagad/bank and track a booking live. Travel agencies get a B2B agent portal.',
      'মিরপুর, ঢাকার একটি মোকাত-নিবন্ধিত এজেন্সির সম্পূর্ণ ট্রাভেল প্ল্যাটফর্ম। গ্রাহকরা ফ্লাইট ও হোটেল খুঁজতে, ট্যুর ও হজ্জ-ওমরাহ প্যাকেজ দেখতে, দেশভিত্তিক ভিসা তথ্য জানতে, বিকাশ/নগদ/ব্যাংকে পেমেন্ট করতে এবং বুকিং লাইভ ট্র্যাক করতে পারেন। ট্রাভেল এজেন্সির জন্য আছে বি-টু-বি এজেন্ট পোর্টাল।'
    ),
    highlights: hl(
      ['Live booking tracking with status timeline', 'Instant visa checker: documents, fees, processing time', 'B2B agent portal with wallet and group fares', 'Online payment verification (bKash, Nagad, bank)'],
      ['স্ট্যাটাস টাইমলাইনসহ লাইভ বুকিং ট্র্যাকিং', 'ইনস্ট্যান্ট ভিসা চেকার: ডকুমেন্ট, ফি, প্রসেসিং সময়', 'ওয়ালেট ও গ্রুপ ফেয়ারসহ বি-টু-বি এজেন্ট পোর্টাল', 'অনলাইন পেমেন্ট ভেরিফিকেশন (বিকাশ, নগদ, ব্যাংক)']
    ),
    tech: ['HTML5', 'CSS3', 'JavaScript', 'Vercel'],
    live: 'https://wakalat-travel.vercel.app/',
    github: '',
    image: 'https://wakalat-travel.vercel.app/assets/img/og-cover.png',
    accent: ['#e8000d', '#f97316'],
  },
  {
    id: 'safasa-builders',
    visible: true,
    featured: true,
    category: 'travel-realestate',
    title: bi('SAFASA Builders Inc.', 'সাফাসা বিল্ডার্স ইনক.'),
    tagline: bi('Bilingual real estate & mortgage advisory for the GTA', 'জিটিএ-র জন্য দ্বিভাষিক রিয়েল এস্টেট ও মর্টগেজ অ্যাডভাইজরি'),
    desc: bi(
      'A bilingual (English/French) real estate and mortgage advisory website for the Greater Toronto Area. Visitors can search listings by city and property type, explore buying, selling, pre-construction and mortgage services, and book a consultation.',
      'গ্রেটার টরন্টো এরিয়ার জন্য দ্বিভাষিক (ইংরেজি/ফরাসি) রিয়েল এস্টেট ও মর্টগেজ অ্যাডভাইজরি ওয়েবসাইট। শহর ও প্রপার্টির ধরন অনুযায়ী লিস্টিং খোঁজা, কেনা-বেচা, প্রি-কনস্ট্রাকশন ও মর্টগেজ সেবা দেখা এবং কনসালটেশন বুক করা যায়।'
    ),
    highlights: hl(
      ['English and French language routes', 'Listing search by city and property type', 'Buy, sell, pre-construction and mortgage service pages', 'Consultation booking call-to-action'],
      ['ইংরেজি ও ফরাসি ভাষার রুট', 'শহর ও প্রপার্টির ধরন অনুযায়ী লিস্টিং সার্চ', 'কেনা, বেচা, প্রি-কনস্ট্রাকশন ও মর্টগেজ সেবা পেজ', 'কনসালটেশন বুকিং কল-টু-অ্যাকশন']
    ),
    tech: ['Next.js', 'React', 'Tailwind CSS', 'Vercel'],
    live: 'https://sbinc-one.vercel.app/en',
    github: '',
    image: '',
    accent: ['#0f766e', '#2563eb'],
  },

  // ---------- SaaS & AI ----------
  {
    id: 'ai-content-os',
    visible: true,
    featured: true,
    category: 'saas-ai',
    title: bi('AI Content OS', 'এআই কনটেন্ট ওএস'),
    tagline: bi('AI that researches, writes and publishes for your brand', 'যে এআই আপনার ব্র্যান্ডের জন্য রিসার্চ, লেখা ও পাবলিশ করে'),
    desc: bi(
      'A brand-content automation platform. Configure your brand once and AI Content OS researches topics, drafts posts, images and videos, runs automated quality checks and publishes only after your approval — in English and Bangla, with bKash/Nagad payments.',
      'ব্র্যান্ড কনটেন্ট অটোমেশন প্ল্যাটফর্ম। একবার ব্র্যান্ড সেটআপ করলে এআই কনটেন্ট ওএস টপিক রিসার্চ, পোস্ট-ছবি-ভিডিও ড্রাফট, স্বয়ংক্রিয় কোয়ালিটি চেক করে এবং আপনার অনুমোদনের পরই পাবলিশ করে — ইংরেজি ও বাংলায়, বিকাশ/নগদ পেমেন্টসহ।'
    ),
    highlights: hl(
      ['Brand Brain & Brand Kit for on-brand output', 'Approval Center with automated quality checks', 'Publishing to Facebook and Instagram with calendar', 'Team roles, analytics and automation webhooks'],
      ['অন-ব্র্যান্ড আউটপুটের জন্য ব্র্যান্ড ব্রেইন ও ব্র্যান্ড কিট', 'স্বয়ংক্রিয় কোয়ালিটি চেকসহ অ্যাপ্রুভাল সেন্টার', 'ক্যালেন্ডারসহ ফেসবুক ও ইনস্টাগ্রামে পাবলিশিং', 'টিম রোল, অ্যানালিটিক্স ও অটোমেশন ওয়েবহুক']
    ),
    tech: ['Next.js', 'TypeScript', 'Gemini AI', 'n8n', 'Vercel'],
    live: 'https://ai-content-os-khaki.vercel.app/',
    github: '',
    image: 'https://ai-content-os-khaki.vercel.app/opengraph-image',
    accent: ['#7c3aed', '#ec4899'],
  },
  {
    id: 'e-office-suite',
    visible: true,
    featured: true,
    category: 'saas-ai',
    title: bi('e-Office Suite', 'ই-অফিস স্যুট'),
    tagline: bi('All office accounting, in one place', 'অফিসের সব হিসাব, এক জায়গায়'),
    desc: bi(
      'A bilingual (Bangla/English) all-in-one office suite for vouchers, invoices, money receipts, salary sheets and subscriptions, with AI autofill to speed up data entry. Comes with a 14-day free trial.',
      'ভাউচার, ইনভয়েস, মানি রিসিপ্ট, স্যালারি শিট ও সাবস্ক্রিপশনের জন্য বাংলা-ইংরেজি দ্বিভাষিক অল-ইন-ওয়ান অফিস স্যুট। ডেটা এন্ট্রি দ্রুত করতে এআই অটোফিল আছে। ১৪ দিনের ফ্রি ট্রায়ালসহ।'
    ),
    highlights: hl(
      ['Vouchers, invoices, receipts and payroll sheets', 'AI autofill for faster entry', 'Bilingual Bangla and English interface', 'Print-ready PDF documents'],
      ['ভাউচার, ইনভয়েস, রিসিপ্ট ও স্যালারি শিট', 'দ্রুত এন্ট্রির জন্য এআই অটোফিল', 'বাংলা ও ইংরেজি দ্বিভাষিক ইন্টারফেস', 'প্রিন্ট-রেডি পিডিএফ ডকুমেন্ট']
    ),
    tech: ['React', 'TypeScript', 'Tailwind CSS', 'Gemini AI', 'Vercel'],
    live: 'https://e-office-suite.vercel.app',
    github: '',
    image: '',
    accent: ['#0ea5e9', '#6366f1'],
  },
  {
    id: 'crossplatform-app',
    visible: true,
    featured: false,
    category: 'saas-ai',
    title: bi('CrossPlatform App', 'ক্রসপ্ল্যাটফর্ম অ্যাপ'),
    tagline: bi('One responsive app for every screen', 'সব স্ক্রিনের জন্য একটি রেসপন্সিভ অ্যাপ'),
    desc: bi(
      'A responsive application designed to work consistently across phones, tablets and desktop browsers from a single codebase.',
      'একটি কোডবেস থেকে ফোন, ট্যাবলেট ও ডেস্কটপ ব্রাউজারে সমানভাবে কাজ করার জন্য ডিজাইন করা রেসপন্সিভ অ্যাপ্লিকেশন।'
    ),
    highlights: hl(
      ['Single codebase for all devices', 'Adaptive layouts for phone, tablet and desktop', 'Fast, lightweight front-end'],
      ['সব ডিভাইসের জন্য একই কোডবেস', 'ফোন, ট্যাবলেট ও ডেস্কটপের জন্য অ্যাডাপটিভ লেআউট', 'দ্রুত ও হালকা ফ্রন্টএন্ড']
    ),
    tech: ['React', 'TypeScript', 'Tailwind CSS'],
    live: 'https://crossplatform-app.ai.studio',
    github: '',
    image: '',
    accent: ['#f59e0b', '#ef4444'],
  },

  // ---------- Print & E-commerce ----------
  {
    id: 'shopner-shopan',
    visible: true,
    featured: true,
    category: 'print-ecommerce',
    title: bi('Shopner Shopan', 'স্বপ্নের সোপান'),
    tagline: bi('A personalised career-roadmap gift diary', 'ব্যক্তিগতকৃত ক্যারিয়ার রোডম্যাপ উপহার ডায়েরি'),
    desc: bi(
      'Shopner Shopan is a Bangla storefront for a personalised career-roadmap gift diary — a gift of love and dreams from parents to their children, tailored for each child.',
      'স্বপ্নের সোপান একটি বাংলা স্টোরফ্রন্ট — অভিভাবকের ভালোবাসা ও স্বপ্নের উপহার হিসেবে প্রতিটি সন্তানের জন্য ব্যক্তিগতকৃত ক্যারিয়ার রোডম্যাপ ডায়েরি।'
    ),
    highlights: hl(
      ['Bangla-first design with elegant typography', 'Personalised product storytelling', 'Warm, gift-oriented visual identity'],
      ['সুন্দর টাইপোগ্রাফিসহ বাংলা-ফার্স্ট ডিজাইন', 'ব্যক্তিগতকৃত পণ্যের গল্প বলা', 'উষ্ণ, উপহারমুখী ভিজ্যুয়াল আইডেন্টিটি']
    ),
    tech: ['React', 'Vite', 'Tailwind CSS', 'Vercel'],
    live: 'https://shopnershopan.vercel.app',
    github: '',
    image: '',
    accent: ['#16a34a', '#ca8a04'],
  },
  {
    id: 'auto-photo-print',
    visible: true,
    featured: false,
    category: 'print-ecommerce',
    title: bi('Auto Photo Print', 'অটো ফটো প্রিন্ট'),
    tagline: bi('Automatic photo layout for printing', 'প্রিন্টের জন্য স্বয়ংক্রিয় ফটো লেআউট'),
    desc: bi(
      'A web tool that prepares photos for printing automatically, helping print shops and customers get print-ready sheets in a few clicks.',
      'প্রিন্টের জন্য ছবি স্বয়ংক্রিয়ভাবে প্রস্তুত করার ওয়েব টুল, যা প্রিন্ট শপ ও গ্রাহককে কয়েক ক্লিকে প্রিন্ট-রেডি শিট পেতে সাহায্য করে।'
    ),
    highlights: hl(
      ['Automatic photo arrangement', 'Print-ready output', 'Simple, fast workflow'],
      ['স্বয়ংক্রিয় ছবি সাজানো', 'প্রিন্ট-রেডি আউটপুট', 'সহজ ও দ্রুত ওয়ার্কফ্লো']
    ),
    tech: ['React', 'TypeScript', 'Tailwind CSS'],
    live: 'https://auto-photo-print.ai.studio',
    github: '',
    image: '',
    accent: ['#db2777', '#f97316'],
  },
  {
    id: 'photoprintpro',
    visible: true,
    featured: false,
    category: 'print-ecommerce',
    title: bi('PhotoPrintPro', 'ফটোপ্রিন্টপ্রো'),
    tagline: bi('Professional photo-printing web app', 'পেশাদার ফটো-প্রিন্টিং ওয়েব অ্যাপ'),
    desc: bi(
      'A professional photo-printing web app for preparing and ordering high-quality prints with a smooth, guided experience.',
      'উচ্চমানের প্রিন্ট প্রস্তুত ও অর্ডার করার জন্য মসৃণ ও গাইডেড অভিজ্ঞতার পেশাদার ফটো-প্রিন্টিং ওয়েব অ্যাপ।'
    ),
    highlights: hl(
      ['Guided print preparation', 'High-quality output focus', 'Clean, distraction-free interface'],
      ['গাইডেড প্রিন্ট প্রস্তুতি', 'উচ্চমানের আউটপুটে গুরুত্ব', 'পরিচ্ছন্ন ও বিভ্রান্তিমুক্ত ইন্টারফেস']
    ),
    tech: ['React', 'TypeScript', 'Tailwind CSS'],
    live: 'https://photoprintpro.ai.studio',
    github: '',
    image: '',
    accent: ['#4f46e5', '#06b6d4'],
  },
  {
    id: 'sumes-kitchen',
    visible: true,
    featured: false,
    category: 'print-ecommerce',
    title: bi('Sume’s Kitchen', 'সুমে’স কিচেন'),
    tagline: bi('Food business website with an appetising menu', 'রুচিকর মেনুসহ ফুড বিজনেস ওয়েবসাইট'),
    desc: bi(
      'A food-business website for Sume’s Kitchen that showcases dishes in an appetising layout and makes it easy for customers to get in touch and order.',
      'সুমে’স কিচেনের ফুড-বিজনেস ওয়েবসাইট, যেখানে রুচিকর লেআউটে খাবারের আইটেম দেখানো হয়েছে এবং গ্রাহক সহজে যোগাযোগ ও অর্ডার করতে পারেন।'
    ),
    highlights: hl(
      ['Visual-first menu presentation', 'Easy ordering and contact', 'Warm, appetising design'],
      ['ভিজ্যুয়াল-ফার্স্ট মেনু উপস্থাপনা', 'সহজ অর্ডার ও যোগাযোগ', 'উষ্ণ ও রুচিকর ডিজাইন']
    ),
    tech: ['React', 'TypeScript', 'Tailwind CSS'],
    live: 'https://sumes-kitchen-v-11-5.ai.studio/',
    github: '',
    image: '',
    accent: ['#ea580c', '#dc2626'],
  },

  // ---------- Education & Presentation ----------
  {
    id: 'mahrat-madrasah-deck',
    visible: true,
    featured: true,
    category: 'education',
    title: bi('Mahrat Model Madrasah — Profile Deck', 'মাহারাত মডেল মাদ্রাসা — প্রতিষ্ঠান প্রোফাইল'),
    tagline: bi('A 29-slide Bangla institutional presentation', '২৯ স্লাইডের বাংলা প্রাতিষ্ঠানিক প্রেজেন্টেশন'),
    desc: bi(
      'A polished Bangla presentation introducing Mahrat Model Madrasah to guardians: leadership, campus, Dakhil and Hifz programmes, curriculum, facilities, hostel, transport, student development, fees and monthly costs.',
      'অভিভাবকদের কাছে মাহারাত মডেল মাদ্রাসাকে তুলে ধরার পরিপাটি বাংলা প্রেজেন্টেশন: নেতৃত্ব, ক্যাম্পাস, দাখিল ও হিফজ প্রোগ্রাম, শিক্ষাক্রম, সুবিধা, হোস্টেল, পরিবহন, শিক্ষার্থী উন্নয়ন, ফি ও মাসিক খরচ।'
    ),
    highlights: hl(
      ['29 slides in 7 clear sections', 'Bangla typography with Amiri, Hind Siliguri and Noto Serif Bengali', 'Fee and monthly-cost guidance for guardians'],
      ['৭টি সুস্পষ্ট সেকশনে ২৯টি স্লাইড', 'আমিরি, হিন্দ শিলিগুড়ি ও নোটো সেরিফ বেঙ্গলি দিয়ে বাংলা টাইপোগ্রাফি', 'অভিভাবকদের জন্য ফি ও মাসিক খরচের নির্দেশনা']
    ),
    tech: ['Claude Slides', 'Bangla Typography', 'Presentation Design'],
    live: 'https://claude.ai/artifact/3u8MLKPaAUo8pZ917uYRnC#slide-0b694f0b2b45',
    github: '',
    image: '',
    accent: ['#b45309', '#15803d'],
  },
];

// Sample reviews (tagged "Sample" on the site) — real ones arrive through the review link and are approved in Admin -> Reviews.
export const defaultTestimonials: Testimonial[] = SAMPLE_REVIEWS;

export const defaultSiteData: SiteData = {
  version: 1,
  settings: defaultSettings,
  projects: defaultProjects,
  testimonials: defaultTestimonials,
  categories,
};

const nonEmpty = (v: string | undefined, fallback: string) => (typeof v === 'string' && v.trim() ? v : fallback);

/** Merge saved site settings over defaults, backfilling empty profile, trilingual address and SEO defaults. */
export const mergeSiteSettings = (saved?: Partial<SiteSettings> | null): SiteSettings => {
  const s = saved || {};
  const d = defaultSettings;
  const ds = d.seo!;
  const ss = s.seo || {};
  const dt = d.profileTitle!;
  const st = s.profileTitle || { en: '', bn: '', ar: '' };
  return {
    ...d,
    ...s,
    profileName: nonEmpty(s.profileName, d.profileName || 'Al Amin'),
    profileTitle: {
      en: nonEmpty(st.en, dt.en),
      bn: nonEmpty(st.bn, dt.bn),
      ar: nonEmpty(st.ar, dt.ar),
    },
    address: nonEmpty(s.address, d.address),
    addressBn: nonEmpty(s.addressBn, d.addressBn || ''),
    addressAr: nonEmpty(s.addressAr, d.addressAr || ''),
    seo: {
      ...ds,
      ...ss,
      title: {
        en: nonEmpty(ss.title?.en, ds.title!.en!),
        bn: nonEmpty(ss.title?.bn, ds.title!.bn!),
        ar: nonEmpty(ss.title?.ar, ds.title!.ar!),
      },
      description: {
        en: nonEmpty(ss.description?.en, ds.description!.en!),
        bn: nonEmpty(ss.description?.bn, ds.description!.bn!),
        ar: nonEmpty(ss.description?.ar, ds.description!.ar!),
      },
      image: nonEmpty(ss.image, ds.image || ''),
    },
    callMenu: s.callMenu?.items?.length ? s.callMenu : d.callMenu,
  };
};
