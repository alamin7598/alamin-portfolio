export type Lang = 'en' | 'bn';
export type Bi<T = string> = { en: T; bn: T };

export type CategoryId = 'immigration' | 'travel-realestate' | 'saas-ai' | 'print-ecommerce' | 'education';

export const categories: { id: CategoryId; label: Bi; icon: string }[] = [
  { id: 'immigration', label: { en: 'Immigration & Consular', bn: 'ইমিগ্রেশন ও কনস্যুলার' }, icon: 'passport' },
  { id: 'travel-realestate', label: { en: 'Travel & Real Estate', bn: 'ট্রাভেল ও রিয়েল এস্টেট' }, icon: 'plane' },
  { id: 'saas-ai', label: { en: 'SaaS & AI Tools', bn: 'সাস ও এআই টুলস' }, icon: 'sparkles' },
  { id: 'print-ecommerce', label: { en: 'Print & E-commerce', bn: 'প্রিন্ট ও ই-কমার্স' }, icon: 'shopping' },
  { id: 'education', label: { en: 'Education & Presentation', bn: 'শিক্ষা ও প্রেজেন্টেশন' }, icon: 'book' },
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
};

export type SiteSettings = {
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
};

export type Testimonial = {
  id: string;
  visible: boolean;
  rating: number;
  name: Bi;
  role: Bi;
  quote: Bi;
};

export type TeachingCourse = {
  id: string;
  visible: boolean;
  popular: boolean;
  name: string;
  level: Bi;
  points: Bi<string[]>;
};

export type TeachingPlan = {
  id: string;
  visible: boolean;
  popular: boolean;
  name: string;
  price: number;
  days: number;
  lessons: number;
};

export type TeachingSettings = {
  /** false = "enrolment paused" notice + "Request a slot" wording. */
  open: boolean;
  profileUrl: string;
  currency: string;
  /** Short line under the plans, e.g. a discount. Empty = hidden. */
  planNote: Bi;
  courseNote: Bi;
  planSubNote: Bi;
};

export type TeachingData = { settings: TeachingSettings; courses: TeachingCourse[]; plans: TeachingPlan[] };

export type SiteData = { version: 1; settings: SiteSettings; projects: Project[]; testimonials: Testimonial[]; teaching: TeachingData };

export const defaultSettings: SiteSettings = {
  email: 'alaminbd7598@gmail.com',
  phone: '+880 1850-539299',
  whatsapp: '8801850539299',
  website: 'http://www.alamin.us',
  address: 'H-30, R-16, S-12, Uttara, Dhaka-1230',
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
  // ---------- Immigration & Consular ----------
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
    title: bi('স্বপ্নের সোপান', 'স্বপ্নের সোপান'),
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
    id: 'craft-international-institute',
    visible: true,
    featured: true,
    category: 'education',
    title: bi('Craft International Institute', 'ক্রাফট ইন্টারন্যাশনাল ইনস্টিটিউট'),
    tagline: bi('Institute website for courses and admissions', 'কোর্স ও ভর্তির জন্য ইনস্টিটিউট ওয়েবসাইট'),
    desc: bi(
      'A website for Craft International Institute that presents its courses and learning programmes and guides prospective students toward admission and enquiry.',
      'ক্রাফট ইন্টারন্যাশনাল ইনস্টিটিউটের ওয়েবসাইট, যেখানে কোর্স ও শিক্ষা কার্যক্রম তুলে ধরা হয়েছে এবং আগ্রহী শিক্ষার্থীদের ভর্তি ও অনুসন্ধানের দিকে পথ দেখানো হয়েছে।'
    ),
    highlights: hl(
      ['Course and programme showcase', 'Admission and enquiry guidance', 'Credible, education-focused design'],
      ['কোর্স ও প্রোগ্রামের শোকেস', 'ভর্তি ও অনুসন্ধান নির্দেশনা', 'বিশ্বাসযোগ্য, শিক্ষামুখী ডিজাইন']
    ),
    tech: ['React', 'TypeScript', 'Tailwind CSS'],
    live: 'https://craft-international-institute.ai.studio',
    github: '',
    image: '',
    accent: ['#1d4ed8', '#9333ea'],
  },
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

// Sample reviews — replace with real ones in Admin -> Reviews.
export const defaultTestimonials: Testimonial[] = [
  { id: 'r1', visible: true, rating: 5, name: bi('Rafiqul Islam', 'রফিকুল ইসলাম'), role: bi('Quran Student', 'কুরআনের ছাত্র'),
    quote: bi("Al Amin's Tajweed instruction is incredibly clear and patient. My recitation has improved immensely under his guidance.", 'আল আমিনের তাজবীদের নির্দেশনা অবিশ্বাস্যভাবে স্পষ্ট এবং ধৈর্যশীল। উনার নির্দেশনায় আমার তেলাওয়াত ব্যাপক উন্নতি হয়েছে।') },
  { id: 'r2', visible: true, rating: 5, name: bi('Sarah Ahmed', 'সারা আহমেদ'), role: bi('Client', 'ক্লায়েন্ট'),
    quote: bi('His IT support is flawless. Resolved our server issues quickly and set up an efficient workflow for our entire team.', 'উনার আইটি সাপোর্ট ত্রুটিহীন। আমাদের সার্ভারের সমস্যা দ্রুত সমাধান করেছেন এবং আমাদের পুরো টিমের জন্য একটি কার্যকরী ওয়ার্কফ্লো সেট আপ করেছেন।') },
  { id: 'r3', visible: true, rating: 5, name: bi('Mahmud Hasan', 'মাহমুদ হাসান'), role: bi('Parent', 'অভিভাবক'),
    quote: bi("A dedicated teacher who truly cares about his students' spiritual and academic growth. Highly recommended.", 'একজন নিবেদিতপ্রাণ শিক্ষক যিনি তার ছাত্রদের আধ্যাত্মিক ও শিক্ষাগত বৃদ্ধির ব্যাপারে সত্যই যত্নশীল। অত্যন্ত সুপারিশকৃত।') },
];

export const defaultTeaching: TeachingData = {
  settings: {
    open: false,
    profileUrl: 'https://www.teacheron.com/tutor/9uzX',
    currency: '$',
    courseNote: bi('3 months · 36 live classes · certificate included · group of 6–10', '৩ মাস · ৩৬ লাইভ ক্লাস · সার্টিফিকেটসহ · গ্রুপ ৬–১০ জন'),
    planSubNote: bi('40/55 min per lesson · Zoom / Meet / Teams', 'প্রতি ক্লাস ৪০/৫৫ মিনিট · Zoom / Meet / Teams'),
    planNote: bi('🇧🇩 30% special discount for students living in Bangladesh · Payment & classes via TeacherOn', '🇧🇩 বাংলাদেশে বসবাসকারী ছাত্রদের জন্য ৩০% বিশেষ ছাড় · পেমেন্ট ও ক্লাস TeacherOn-এর মাধ্যমে'),
  },
  courses: [
    { id: 'quran-revolution-01', visible: true, popular: true, name: 'Quran Revolution 01', level: bi('Basic', 'বেসিক'), points: hl(
      ['Qaida & Tajweed (modern method)', 'Quran reading & purification', '20+ Surah memorization · Learn Salat'],
      ['কায়েদা ও তাজবীদ (আধুনিক পদ্ধতি)', 'তিলাওয়াত ও কুরআন পিউরিফিকেশন', '২০+ সূরা মুখস্থ · নামাজ শেখা']) },
    { id: 'quran-revolution-02', visible: true, popular: false, name: 'Quran Revolution 02', level: bi('Advanced', 'অ্যাডভান্স'), points: hl(
      ['3 Juz recitation with Tajweed', 'Dua, Hadith & 99 Names memorization', 'Surah Baqarah portions, Yaseen, Mulk, Kahf'],
      ['৩ পারা তিলাওয়াত ও তাজবীদ', 'দোয়া-হাদিস ও ৯৯ নাম মুখস্থ', 'সূরা বাকারাহ অংশ, ইয়াসীন, মুলক, কাহফ']) },
  ],
  plans: [
    { id: 'silver', visible: true, popular: false, name: 'Silver', price: 50, days: 1, lessons: 4 },
    { id: 'gold', visible: true, popular: true, name: 'Gold', price: 75, days: 2, lessons: 8 },
    { id: 'diamond', visible: true, popular: false, name: 'Diamond', price: 100, days: 3, lessons: 12 },
  ],
};

export const defaultSiteData: SiteData = {
  version: 1,
  settings: defaultSettings,
  projects: defaultProjects,
  testimonials: defaultTestimonials,
  teaching: defaultTeaching,
};

/** Merge a stored/imported teaching block over the defaults. */
export const mergeTeaching = (t?: Partial<TeachingData>): TeachingData => ({
  settings: { ...defaultTeaching.settings, ...(t?.settings || {}) },
  courses: Array.isArray(t?.courses) ? t!.courses! : defaultTeaching.courses,
  plans: Array.isArray(t?.plans) ? t!.plans! : defaultTeaching.plans,
});
