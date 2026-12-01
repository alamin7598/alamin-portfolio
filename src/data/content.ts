import {
  BookOpen, Bot, Briefcase, Cloud, Code2, Database, FileCode2, GraduationCap, Globe, Layers, MonitorPlay, Palette, PhoneCall, Rocket,
  School, Server, ShieldCheck, Sparkles, Star, Terminal, Zap, type LucideIcon
} from 'lucide-react';

import type { Area } from '../../shared/areas';
export type Bi<T = string> = { en: T; bn: T; ar?: T };

export const iconMap = {
  book: BookOpen, code: Code2, server: Server, bot: Bot, palette: Palette, school: School, sparkles: Sparkles, rocket: Rocket,
  cloud: Cloud, monitor: MonitorPlay, database: Database, file: FileCode2, shield: ShieldCheck, globe: Globe, zap: Zap, star: Star,
  briefcase: Briefcase, graduation: GraduationCap, terminal: Terminal, layers: Layers, phone: PhoneCall,
} satisfies Record<string, LucideIcon>;
export type IconKey = keyof typeof iconMap;
export const iconOptions = (Object.keys(iconMap) as IconKey[]).map(k => ({ value: k, label: k }));
export const getIcon = (k: string): LucideIcon => (iconMap as Record<string, LucideIcon>)[k] || Sparkles;

export type ServiceItem = {
  id: string; icon: IconKey; accent: string; title: Bi; desc: Bi; points: Bi<string[]>;
  /** Booking type opened by "Book a session" ('' = the booking list). */
  bookType?: string;
  /** Where "See details" goes (a page, /services#…, or https link). */
  link?: string;
  /** Blog category whose latest posts are shown under the card. */
  blogCategory?: string;
  /** Shown as a choice in "What are you looking for?". */
  finder?: { show: boolean; emoji: string; label: Bi };
};

/** Sensible actions for the built-in services, used until they are set in the dashboard. */
const SERVICE_EXTRAS: Record<string, Required<Pick<ServiceItem, 'bookType' | 'link' | 'blogCategory' | 'finder'>>> = {
  quran: { bookType: 'quran-consultation', link: '/teaching', blogCategory: 'Quran & Tajweed', finder: { show: true, emoji: '📖', label: { en: 'I want to learn Quran', bn: 'কুরআন শিখতে চাই', ar: 'أريد تعلّم القرآن' } } },
  web: { bookType: 'web-consultation', link: '/projects', blogCategory: 'Web Development', finder: { show: true, emoji: '🌐', label: { en: 'I need a website', bn: 'ওয়েবসাইট দরকার', ar: 'أحتاج موقعًا' } } },
  ai: { bookType: 'ai-automation', link: '/services#automations', blogCategory: 'AI', finder: { show: true, emoji: '🤖', label: { en: 'AI & automation', bn: 'এআই / অটোমেশন', ar: 'ذكاء اصطناعي وأتمتة' } } },
  it: { bookType: 'domain-hosting', link: '/services', blogCategory: 'Operations', finder: { show: true, emoji: '🏢', label: { en: 'Office & IT help', bn: 'অফিস ও আইটি সাহায্য', ar: 'مساعدة مكتبية وتقنية' } } },
  design: { bookType: 'company-profile', link: '/projects', blogCategory: 'Graphic Design', finder: { show: false, emoji: '🎨', label: { en: 'Design & social media', bn: 'ডিজাইন ও সোশ্যাল মিডিয়া', ar: 'تصميم ووسائل تواصل' } } },
  pbx: { bookType: 'domain-hosting', link: '/services', blogCategory: 'IT Support', finder: { show: true, emoji: '☎️', label: { en: 'Office phone system', bn: 'অফিস টেলিফোন সিস্টেম', ar: 'نظام هاتف للمكتب' } } },
  edu: { bookType: 'islamic-education', link: '/services', blogCategory: 'Islamic Teaching', finder: { show: false, emoji: '🏫', label: { en: 'Run an institution', bn: 'প্রতিষ্ঠান পরিচালনা', ar: 'إدارة مؤسسة' } } },
};
/** A service with its actions filled in (saved values first, then the built-in ones). */
export const withServiceExtras = (s: ServiceItem) => {
  const d = SERVICE_EXTRAS[s.id];
  return {
    ...s,
    bookType: s.bookType ?? d?.bookType ?? '',
    link: s.link ?? d?.link ?? '/services',
    blogCategory: s.blogCategory ?? d?.blogCategory ?? '',
    finder: s.finder ?? d?.finder ?? { show: false, emoji: '✨', label: s.title },
  };
};

/** "At a glance" on the home page. */
export type GlanceStat = { id: string; value: string; label: Bi };
export type GlanceFact = { id: string; emoji: string; text: Bi };
export type Glance = { heading: Bi; intro: Bi; stats: GlanceStat[]; facts: GlanceFact[] };

/** A free guide (PDF) offered in exchange for name, email and WhatsApp. Hidden until enabled. */
export type LeadMagnet = { enabled: boolean; title: Bi; desc: Bi; points: Bi<string[]>; button: Bi; fileUrl: string; cover: string };
export type FaqItem = { id: string; q: Bi; a: Bi };
export type PlatformItem = { id: string; icon: IconKey; href: string; title: Bi; desc: Bi };
export type AutomationItem = { id: string; title: Bi; desc: Bi };
export type JourneySkill = { id: string; icon: IconKey; color: string; pct: number; name: Bi; stack: Bi };
export type JourneyPhase = { id: string; state: 'done' | 'doing' | 'next'; title: Bi };

export type TeachingCourse = { id: string; visible: boolean; popular: boolean; name: string; level: Bi; points: Bi<string[]> };
export type TeachingPlan = { id: string; visible: boolean; popular: boolean; name: string; price: number; days: number; lessons: number };
export type TeachingSettings = {
  /** false = "enrolment paused" notice + "Request a slot" wording. */
  open: boolean;
  profileUrl: string;
  currency: string;
  /** Short lines under the course / plan headings. Empty = hidden. */
  courseNote: Bi;
  planSubNote: Bi;
  planNote: Bi;
};
export type TeachingData = { settings: TeachingSettings; courses: TeachingCourse[]; plans: TeachingPlan[] };

/** Admin-defined group for videos or photos. Order in the array = order on the site. */
export type MediaCategory = { id: string; name: Bi };
/** `area`: the business it belongs to (shared/areas.ts; missing = general). */
export type MediaItem = { id: string; category: string; title: Bi; desc: Bi; url: string; duration: string; area?: Area };
/** `src` is a URL served by /api/gallery (uploaded from the dashboard) or any https image link. */
export type PhotoItem = { id: string; category: string; title: Bi; src: string; area?: Area };

/** Header mark, profile photo framing and the phone bottom bar — edited under Dashboard › Branding. */
export type BrandMark = 'photo' | 'logo' | 'initials';
export type BrandShape = 'circle' | 'rounded' | 'square';
/** Framing of a photo in a fixed box: zoom in %, focus point in % of the image. */
export type Crop = { zoom: number; x: number; y: number };
export type Branding = {
  /** Uploaded profile photo URL. Empty = the built-in photo. Used in the hero, header and footer. */
  photo: string;
  /** Uploaded brand logo (used when mark = 'logo'). */
  logo: string;
  mark: BrandMark;
  initials: string;
  shape: BrandShape;
  /** Header mark size in px (phones use up to 44). */
  size: number;
  headerCrop: Crop;
  heroCrop: Crop;
  ring: boolean;
  status: boolean;
  showName: boolean;
};
export const MOBILE_NAV_KEYS = ['home', 'classes', 'book', 'blog', 'contact', 'services', 'projects', 'media', 'reviews', 'profile', 'whatsapp', 'call'] as const;
export type MobileNavKey = typeof MOBILE_NAV_KEYS[number];
/** Bottom bar on phones. The middle item is drawn as a raised, highlighted button. */
export type MobileNav = { enabled: boolean; items: MobileNavKey[]; /** Floating "Book" button on larger screens. */ desktopButton?: boolean };

export type SiteContent = {
  glance: Glance;
  leadMagnet: LeadMagnet;
  branding: Branding;
  mobileNav: MobileNav;
  media: { heading: Bi; text: Bi; categories: MediaCategory[]; items: MediaItem[]; photoHeading: Bi; photoCategories: MediaCategory[]; photos: PhotoItem[] };
  heroRoles: Bi<string[]>;
  services: ServiceItem[];
  faqs: FaqItem[];
  platforms: PlatformItem[];
  automations: { heading: Bi; text: Bi; items: AutomationItem[] };
  journey: { progress: number; skills: JourneySkill[]; phases: JourneyPhase[] };
  teaching: TeachingData;
};

const b = (en: string, bn: string): Bi => ({ en, bn });
const bl = (en: string[], bn: string[]): Bi<string[]> => ({ en, bn });

export const defaultBranding: Branding = {
  photo: '', logo: '', mark: 'photo', initials: 'AA', shape: 'circle', size: 44,
  headerCrop: { zoom: 100, x: 50, y: 18 },
  heroCrop: { zoom: 100, x: 50, y: 18 },
  ring: true, status: true, showName: true,
};
export const defaultMobileNav: MobileNav = { enabled: true, items: ['home', 'classes', 'book', 'blog', 'contact'], desktopButton: true };

export const defaultGlance: Glance = {
  heading: { en: 'Al Amin — Hafez, educator and AI technologist', bn: 'আল আমিন — হাফেজ, শিক্ষক ও এআই টেকনোলজিস্ট', ar: 'الأمين — حافظ ومعلّم وتقني ذكاء اصطناعي' },
  intro: {
    en: 'I completed my Hifz in 2011 and a Master’s in Al-Quran & Islamic Studies. Since 2019 I have taught Quran online, while running admin and IT for organisations and building websites and automation with AI.',
    bn: '২০১১ সালে হিফজ সম্পন্ন করে আল-কুরআন ও ইসলামিক স্টাডিজে মাস্টার্স করেছি। ২০১৯ থেকে অনলাইনে কুরআন শেখাই, পাশাপাশি প্রতিষ্ঠানের অ্যাডমিন ও আইটি পরিচালনা করি, আর এআই দিয়ে ওয়েবসাইট ও অটোমেশন তৈরি করি।',
    ar: 'أتممت حفظ القرآن عام 2011 ونلت الماجستير في القرآن والدراسات الإسلامية. منذ 2019 أدرّس القرآن عبر الإنترنت، إلى جانب إدارة الشؤون الإدارية والتقنية للمؤسسات وبناء المواقع والأتمتة بالذكاء الاصطناعي.',
  },
  stats: [
    { id: 'g1', value: '8+', label: { en: 'Years teaching', bn: 'বছর শিক্ষকতা', ar: 'سنوات تدريس' } },
    { id: 'g2', value: '1100+', label: { en: 'Online lessons', bn: 'অনলাইন ক্লাস', ar: 'درس عبر الإنترنت' } },
    { id: 'g3', value: '{projects}', label: { en: 'Live projects', bn: 'লাইভ প্রজেক্ট', ar: 'مشروع حيّ' } },
    { id: 'g4', value: '{services}', label: { en: 'Kinds of service', bn: 'ধরনের সার্ভিস', ar: 'أنواع الخدمات' } },
  ],
  facts: [
    { id: 'f1', emoji: '🎓', text: { en: 'Master’s, Al-Quran & Islamic Studies · 2024', bn: 'মাস্টার্স, আল-কুরআন ও ইসলামিক স্টাডিজ · ২০২৪', ar: 'ماجستير في القرآن والدراسات الإسلامية · 2024' } },
    { id: 'f2', emoji: '📖', text: { en: 'Hafez of the Quran · 2011', bn: 'হাফেজে কুরআন · ২০১১', ar: 'حافظ للقرآن الكريم · 2011' } },
    { id: 'f3', emoji: '💼', text: { en: 'Manager — Admin & IT operations', bn: 'ম্যানেজার — অ্যাডমিন ও আইটি অপারেশনস', ar: 'مدير — الشؤون الإدارية والتقنية' } },
  ],
};

export const defaultLeadMagnet: LeadMagnet = {
  enabled: false,
  title: { en: 'Free guide: learn Quran recitation the right way', bn: 'ফ্রি গাইড: সঠিকভাবে কুরআন তিলাওয়াত শেখার পথ', ar: 'دليل مجاني: تعلّم تلاوة القرآن بالطريقة الصحيحة' },
  desc: { en: 'A short PDF with a step-by-step plan. Enter your details and the download opens right away.', bn: 'ধাপে ধাপে পরিকল্পনাসহ একটি ছোট PDF। আপনার তথ্য দিন, সাথে সাথে ডাউনলোড খুলে যাবে।', ar: 'ملف PDF قصير بخطة خطوة بخطوة. أدخل بياناتك ويبدأ التنزيل فورًا.' },
  points: {
    en: [
      'Common pronunciation mistakes and how to fix them',
      'A practical 15-minute daily Tajweed practice routine',
      'How to choose the right Qaida, Nazera or Hifz track',
    ],
    bn: [
      'তিলাওয়াতের সাধারণ ভুলগুলো ও তা সংশোধনের সহজ উপায়',
      'প্রতিদিন মাত্র ১৫ মিনিটের কার্যকর তাজবীদ অনুশীলন রুটিন',
      'কায়দা, নাজেরা বা হিফজ—সঠিক ধাপ বেছে নেওয়ার নির্দেশনা',
    ],
    ar: [
      'أكثر أخطاء التلاوة شيوعًا وكيفية تصحيحها بسهولة',
      'خطة عملية يومية للتدريب على التجويد في 15 دقيقة',
      'كيف تختار المسار الأنسب: القاعدة أو الناظرة أو الحفظ',
    ],
  },
  button: { en: 'Get the free guide', bn: 'ফ্রি গাইডটি নিন', ar: 'احصل على الدليل المجاني' },
  fileUrl: '',
  cover: '',
};

const clampN = (v: unknown, lo: number, hi: number, d: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d);
const cropOf = (c: any, d: Crop): Crop => ({ zoom: clampN(c?.zoom, 100, 300, d.zoom), x: clampN(c?.x, 0, 100, d.x), y: clampN(c?.y, 0, 100, d.y) });
export const mergeBranding = (b?: Partial<Branding> | null): Branding => {
  const d = defaultBranding;
  return {
    ...d, ...(b || {}),
    mark: (['photo', 'logo', 'initials'] as const).includes(b?.mark as BrandMark) ? b!.mark! : d.mark,
    shape: (['circle', 'rounded', 'square'] as const).includes(b?.shape as BrandShape) ? b!.shape! : d.shape,
    size: clampN(b?.size, 32, 64, d.size),
    headerCrop: cropOf(b?.headerCrop, d.headerCrop),
    heroCrop: cropOf(b?.heroCrop, d.heroCrop),
  };
};
const mergeMobileNav = (n?: Partial<MobileNav> | null): MobileNav => {
  const items = (Array.isArray(n?.items) ? n!.items : defaultMobileNav.items).filter((k): k is MobileNavKey => (MOBILE_NAV_KEYS as readonly string[]).includes(k)).slice(0, 5);
  return { enabled: typeof n?.enabled === 'boolean' ? n.enabled : defaultMobileNav.enabled, items: items.length >= 3 ? items : defaultMobileNav.items, desktopButton: n?.desktopButton !== false };
};

export const defaultContent: SiteContent = {
  glance: defaultGlance,
  leadMagnet: defaultLeadMagnet,
  branding: defaultBranding,
  mobileNav: defaultMobileNav,
  media: {
    heading: b('Watch & Listen', 'দেখুন ও শুনুন'),
    text: b('Salah teaching, Quran recitations and recorded classes — straight from my YouTube channel.', 'নামাজ শিক্ষা, কুরআন তিলাওয়াত ও ক্লাসের রেকর্ড — সরাসরি আমার ইউটিউব চ্যানেল থেকে।'),
    categories: [
      { id: 'prayer', name: b('Salah teaching', 'নামাজ শিক্ষা') },
      { id: 'recitation', name: b('Quran recitation', 'কুরআন তিলাওয়াত') },
      { id: 'class', name: b('Class recordings', 'ক্লাস রেকর্ডিং') },
    ],
    photoHeading: b('Photo gallery', 'ফটো গ্যালারি'),
    photoCategories: [
      { id: 'classes', name: b('Classes', 'ক্লাস') },
      { id: 'events', name: b('Events & moments', 'অনুষ্ঠান ও মুহূর্ত') },
    ],
    photos: [],
    items: [
      { id: 'm1', category: 'prayer', url: '', duration: '24:10', title: b('Complete Salah guide: from Wudu to Salam', 'নামাজ শেখার পূর্ণাঙ্গ গাইড: ওযু থেকে সালাম'), desc: b('Step-by-step prayer practice with the correct postures and recitations.', 'সঠিক দাঁড়ানো, রুকু, সিজদা ও পঠনসহ ধাপে ধাপে নামাজ শিক্ষা।') },
      { id: 'm2', category: 'prayer', url: '', duration: '11:45', title: b('Fajr prayer, step by step', 'ফজরের নামাজ: ধাপে ধাপে'), desc: b('Learn the two sunnah and two fard rak’ahs of Fajr with a live demonstration.', 'ফজরের ২ রাকআত সুন্নত ও ২ রাকআত ফরজ সরাসরি দেখে শিখুন।') },
      { id: 'm3', category: 'prayer', url: '', duration: '08:30', title: b('Janazah prayer: the correct method', 'জানাযার নামাজ: সঠিক পদ্ধতি'), desc: b('A calm walkthrough of the funeral prayer and its supplications.', 'জানাযার নামাজের নিয়ম ও দোআ সহজভাবে দেখানো হয়েছে।') },
      { id: 'm4', category: 'recitation', url: '', duration: '12:05', title: b('Surah Ar-Rahman — recitation', 'সূরা আর-রহমান: তিলাওয়াত'), desc: b('Melodious recitation with proper Tajweed.', 'তাজবীদ মেনে সুমধুর তিলাওয়াত।') },
      { id: 'm5', category: 'recitation', url: '', duration: '18:20', title: b('Surah Yaseen — recitation', 'সূরা ইয়াসীন: তিলাওয়াত'), desc: b('The heart of the Quran, recited slowly and clearly.', 'কুরআনের হৃদয় বলে পরিচিত সূরা, ধীরে ও স্পষ্ট তিলাওয়াত।') },
      { id: 'm6', category: 'recitation', url: '', duration: '09:40', title: b('Surah Al-Mulk — recitation', 'সূরা আল-মুলক: তিলাওয়াত'), desc: b('A peaceful night recitation.', 'প্রশান্ত রাতের তিলাওয়াত।') },
      { id: 'm7', category: 'class', url: '', duration: '42:15', title: b('Tajweed class 1: Makharij basics', 'তাজবীদ ক্লাস ১: মাখরাজ পরিচিতি'), desc: b('Recorded live class on the points of articulation.', 'হরফের উচ্চারণস্থান নিয়ে লাইভ ক্লাসের রেকর্ড।') },
      { id: 'm8', category: 'class', url: '', duration: '35:50', title: b('Noorani Qaida — class 2', 'নূরানী কায়দা: ক্লাস ২'), desc: b('Beginner class with practice drills.', 'নতুনদের জন্য অনুশীলনসহ ক্লাস।') },
      { id: 'm9', category: 'class', url: '', duration: '51:00', title: b('Hifz guidance — live class', 'হিফজ নির্দেশনা: লাইভ ক্লাস'), desc: b('Methods and routines for memorising the Quran.', 'কুরআন মুখস্থের পদ্ধতি ও রুটিন।') },
    ],
  },
  heroRoles: bl(
    ['Quran Reciter', 'Quran & Tajweed Instructor', 'Islamic Religious & Moral Instructor', 'Corporate Admin & Operations Professional', 'AI Agent Integrator & Custom GPT Builder', 'Social Media & Digital Marketing Specialist', 'AI Driven Graphics Designer', 'AI Driven Full-Stack Web Engineer'],
    ['কুরআন তিলাওয়াতকারী', 'কুরআন ও তাজবীদ প্রশিক্ষক', 'ইসলামিক ধর্মীয় ও নৈতিক প্রশিক্ষক', 'কর্পোরেট অ্যাডমিন এবং অপারেশন প্রফেশনাল', 'এআই এজেন্ট ইন্টিগ্রেটর এবং কাস্টম জিপিটি বিল্ডার', 'সোশ্যাল মিডিয়া ও ডিজিটাল মার্কেটিং স্পেশালিস্ট', 'এআই চালিত গ্রাফিক্স ডিজাইনার', 'এআই চালিত ফুল-স্ট্যাক ওয়েব ইঞ্জিনিয়ার']
  ),
  services: [
    { id: 'quran', icon: 'book', accent: 'from-emerald-500 to-teal-500',
      title: b('Quran & Tajweed Instruction', 'কুরআন ও তাজবীদ শিক্ষা'),
      desc: b('Guided Quran recitation, Tajweed and Islamic moral education from a Hafez with years of teaching experience.', 'বছরের পর বছর শিক্ষকতার অভিজ্ঞতাসম্পন্ন একজন হাফেজের কাছ থেকে কুরআন তিলাওয়াত, তাজবীদ ও নৈতিক শিক্ষা।'),
      points: bl(['Recitation & Tajweed', 'Hifz guidance', 'Islamic basics for all ages'], ['তিলাওয়াত ও তাজবীদ', 'হিফজ নির্দেশনা', 'সব বয়সীদের জন্য ইসলামী মৌলিক শিক্ষা']) },
    { id: 'web', icon: 'code', accent: 'from-fuchsia-500 to-purple-600',
      title: b('AI-Driven Web Development', 'এআই-চালিত ওয়েব ডেভেলপমেন্ট'),
      desc: b('Fast, responsive business websites, SaaS tools and landing pages built with modern React / Next.js and AI-assisted workflows.', 'আধুনিক React / Next.js ও এআই-সহায়ক ওয়ার্কফ্লোতে তৈরি দ্রুত, রেসপন্সিভ বিজনেস ওয়েবসাইট, সাস টুল ও ল্যান্ডিং পেজ।'),
      points: bl(['Business, school & madrasa websites', 'Accounts & fee management systems', 'SaaS & dashboards', 'Bangla + English interfaces'], ['বিজনেস, স্কুল ও মাদ্রাসার ওয়েবসাইট', 'হিসাব ও ফি ব্যবস্থাপনা সিস্টেম', 'সাস ও ড্যাশবোর্ড', 'বাংলা + ইংরেজি ইন্টারফেস']) },
    { id: 'it', icon: 'server', accent: 'from-sky-500 to-indigo-500',
      title: b('IT & Admin Operations', 'আইটি ও অ্যাডমিন অপারেশনস'),
      desc: b('IT infrastructure, system administration, security and office automation for organisations that want things to run smoothly.', 'যেসব প্রতিষ্ঠান সবকিছু সুচারুভাবে চালাতে চায় তাদের জন্য আইটি অবকাঠামো, সিস্টেম অ্যাডমিন, সিকিউরিটি ও অফিস অটোমেশন।'),
      points: bl(['Domain, email, hosting & social accounts under one admin account', 'Account security checks', 'Networking & servers', 'Google Workspace / Office 365'], ['ডোমেইন, ইমেইল, হোস্টিং ও সোশ্যাল অ্যাকাউন্ট এক অ্যাডমিন অ্যাকাউন্টে', 'অ্যাকাউন্ট সিকিউরিটি চেক', 'নেটওয়ার্কিং ও সার্ভার', 'গুগল ওয়ার্কস্পেস / অফিস ৩৬৫']) },
    { id: 'pbx', icon: 'phone', accent: 'from-sky-500 to-indigo-500',
      title: b('IP-PBX Telephone Systems', 'আইপি-পিবিএক্স টেলিফোন সিস্টেম'),
      desc: b('A professional office phone system: I design and set up the IP-PBX, arrange the telephony subscription from a licensed provider and make it ready to use on desk phones and mobiles.', 'পেশাদার অফিস টেলিফোন সিস্টেম: আইপি-পিবিএক্স ডিজাইন ও সেটআপ করি, লাইসেন্সধারী সরবরাহকারী থেকে টেলিফোনি সাবস্ক্রিপশন এনে ডেস্ক ফোন ও মোবাইলে ব্যবহারের উপযোগী করে দিই।'),
      points: bl(['Extensions, welcome menu (IVR) & call routing', 'Subscription arranged and configured', 'Desk phones & mobile app', 'Call recording & staff training'], ['এক্সটেনশন, ওয়েলকাম মেনু (IVR) ও কল রাউটিং', 'সাবস্ক্রিপশন এনে কনফিগার করা', 'ডেস্ক ফোন ও মোবাইল অ্যাপ', 'কল রেকর্ডিং ও স্টাফ প্রশিক্ষণ']) },
    { id: 'ai', icon: 'bot', accent: 'from-amber-500 to-orange-500',
      title: b('AI Agents & Automation', 'এআই এজেন্ট ও অটোমেশন'),
      desc: b('Custom GPTs, AI agent integration and prompt engineering to automate repetitive work and content.', 'পুনরাবৃত্তিমূলক কাজ ও কনটেন্ট স্বয়ংক্রিয় করতে কাস্টম জিপিটি, এআই এজেন্ট ইন্টিগ্রেশন ও প্রম্পট ইঞ্জিনিয়ারিং।'),
      points: bl(['Custom GPT builder', 'Workflow automation', 'Prompt engineering'], ['কাস্টম জিপিটি বিল্ডার', 'ওয়ার্কফ্লো অটোমেশন', 'প্রম্পট ইঞ্জিনিয়ারিং']) },
    { id: 'design', icon: 'palette', accent: 'from-pink-500 to-rose-500',
      title: b('Graphics & Social Media', 'গ্রাফিক্স ও সোশ্যাল মিডিয়া'),
      desc: b('AI-driven graphic design and Meta marketing support that keeps your brand consistent and visible.', 'এআই-চালিত গ্রাফিক ডিজাইন ও মেটা মার্কেটিং সহায়তা, যা আপনার ব্র্যান্ডকে সামঞ্জস্যপূর্ণ ও দৃশ্যমান রাখে।'),
      points: bl(['Social accounts setup & management', 'Social content design', 'Canva & Adobe CC', 'Meta marketing'], ['সোশ্যাল অ্যাকাউন্ট সেটআপ ও ব্যবস্থাপনা', 'সোশ্যাল কনটেন্ট ডিজাইন', 'ক্যানভা ও অ্যাডোবি সিসি', 'মেটা মার্কেটিং']) },
    { id: 'edu', icon: 'school', accent: 'from-violet-500 to-fuchsia-500',
      title: b('Institution Management', 'প্রতিষ্ঠান ব্যবস্থাপনা'),
      desc: b('Academic administration and LMS setup (such as eSkooly) for madrasahs, schools and training centres.', 'মাদ্রাসা, স্কুল ও প্রশিক্ষণ কেন্দ্রের জন্য একাডেমিক প্রশাসন ও এলএমএস সেটআপ (যেমন eSkooly)।'),
      points: bl(['Academic administration', 'Fees & accounts management', 'LMS & eSkooly', 'Staff & process setup'], ['একাডেমিক প্রশাসন', 'ফি ও হিসাব ব্যবস্থাপনা', 'এলএমএস ও eSkooly', 'স্টাফ ও প্রক্রিয়া সেটআপ']) },
  ],
  faqs: [
    { id: 'f1', q: b('What services do you offer?', 'আপনি কী কী সার্ভিস দেন?'), a: b('Quran & Tajweed instruction, AI-driven web development, IT & admin operations, IP-PBX telephone systems, AI agents and automation, graphics & social media, and institution management. See the Services section above.', 'কুরআন ও তাজবীদ শিক্ষা, এআই-চালিত ওয়েব ডেভেলপমেন্ট, আইটি ও অ্যাডমিন অপারেশনস, আইপি-পিবিএক্স টেলিফোন সিস্টেম, এআই এজেন্ট ও অটোমেশন, গ্রাফিক্স ও সোশ্যাল মিডিয়া এবং প্রতিষ্ঠান ব্যবস্থাপনা। উপরের সার্ভিস সেকশন দেখুন।') },
    { id: 'f2', q: b('How can I contact you?', 'আপনার সাথে কীভাবে যোগাযোগ করব?'), a: b('Book an appointment, or reach me on WhatsApp or email — use the Quick enquiry builder or the contact form.', 'অ্যাপয়েন্টমেন্ট বুক করুন, অথবা হোয়াটসঅ্যাপ বা ইমেইলে যোগাযোগ করুন — কুইক এনকোয়্যারি বা কন্টাক্ট ফর্ম ব্যবহার করুন।') },
    { id: 'f3', q: b('How do appointments work?', 'অ্যাপয়েন্টমেন্ট কীভাবে কাজ করে?'), a: b('Pick a type, date and time in the Appointment section. You instantly get a meeting link and a calendar file; you can join from any device.', 'অ্যাপয়েন্টমেন্ট সেকশনে ধরন, তারিখ ও সময় বেছে নিন। সঙ্গে সঙ্গে মিটিং লিংক ও ক্যালেন্ডার ফাইল পাবেন; যেকোনো ডিভাইস থেকে জয়েন করা যায়।') },
    { id: 'f4', q: b('Which languages do you work in?', 'আপনি কোন কোন ভাষায় কাজ করেন?'), a: b('Bangla (native), English and basic Arabic. Websites I build can be bilingual (Bangla + English).', 'বাংলা (মাতৃভাষা), ইংরেজি ও প্রাথমিক আরবি। আমার তৈরি ওয়েবসাইট দ্বিভাষিক (বাংলা + ইংরেজি) হতে পারে।') },
    { id: 'f5', q: b('Are you open to new projects?', 'আপনি কি নতুন প্রজেক্টের জন্য উন্মুক্ত?'), a: b('Yes. I am open to new projects, professional opportunities and collaborations.', 'হ্যাঁ। আমি নতুন প্রজেক্ট, পেশাদার সুযোগ ও সহযোগিতার জন্য উন্মুক্ত।') },
    { id: 'f6', q: b('Can I see examples of your work?', 'আপনার কাজের উদাহরণ দেখতে পারি?'), a: b('Of course — the Featured Projects section lists live websites and apps by category, each with a Live Demo button.', 'অবশ্যই — ফিচারড প্রজেক্ট সেকশনে ক্যাটাগরি অনুযায়ী লাইভ ওয়েবসাইট ও অ্যাপ আছে, প্রতিটিতে লাইভ ডেমো বাটন রয়েছে।') },
    { id: 'f7', q: b('Do you teach Quran and Tajweed?', 'আপনি কি কুরআন ও তাজবীদ শেখান?'), a: b('Yes, I am a Hafez with teaching experience in Quran recitation, Tajweed and Islamic basics. Book a call to discuss schedule and format.', 'হ্যাঁ, আমি একজন হাফেজ এবং কুরআন তিলাওয়াত, তাজবীদ ও ইসলামী মৌলিক শিক্ষায় শিক্ষকতার অভিজ্ঞতা আছে। সময়সূচি ও পদ্ধতি নিয়ে কল বুক করুন।') },
    { id: 'f8', q: b('What technologies do you use?', 'আপনি কোন কোন প্রযুক্তি ব্যবহার করেন?'), a: b('React, Next.js, TypeScript, Tailwind CSS, Node.js and MongoDB, together with AI-assisted development tools.', 'React, Next.js, TypeScript, Tailwind CSS, Node.js ও MongoDB, সঙ্গে এআই-সহায়ক ডেভেলপমেন্ট টুলস।') },
    { id: 'f9', q: b('Where are you based?', 'আপনি কোথায় থাকেন?'), a: b('Uttara, Dhaka, Bangladesh (Bangladesh time, UTC+6). I can work with clients remotely.', 'উত্তরা, ঢাকা, বাংলাদেশ (বাংলাদেশ সময়, ইউটিসি+৬)। আমি রিমোটলি ক্লায়েন্টদের সাথে কাজ করতে পারি।') },
  ],
  platforms: [
    { id: 'p1', icon: 'sparkles', href: '#projects', title: b('AI Studio apps', 'এআই স্টুডিও অ্যাপ'), desc: b('Turn an idea into a working app with Google AI Studio, then refine it with custom React code.', 'গুগল এআই স্টুডিওতে আইডিয়াকে কার্যকর অ্যাপে রূপ দিই, তারপর কাস্টম React কোডে পরিমার্জন করি।') },
    { id: 'p2', icon: 'rocket', href: '#projects', title: b('Web app deployment', 'ওয়েব অ্যাপ ডিপ্লয়মেন্ট'), desc: b('Deploy React and Next.js apps on Vercel with GitHub auto-deploys and custom domains.', 'Vercel-এ GitHub অটো-ডিপ্লয় ও কাস্টম ডোমেইনসহ React ও Next.js অ্যাপ লাইভ করি।') },
    { id: 'p3', icon: 'cloud', href: '#appointment', title: b('Domains & hosting setup', 'ডোমেইন ও হোস্টিং সেটআপ'), desc: b('DNS records, SSL and subdomains configured so your site goes live properly.', 'ডিএনএস রেকর্ড, এসএসএল ও সাবডোমেইন ঠিকমতো সাজিয়ে সাইট নিরাপদে লাইভ করি।') },
    { id: 'p4', icon: 'school', href: '#services', title: b('Office & LMS systems', 'অফিস ও এলএমএস সিস্টেম'), desc: b('eSkooly, Google Workspace and Office 365 set up for schools and organisations.', 'স্কুল ও প্রতিষ্ঠানের জন্য eSkooly, গুগল ওয়ার্কস্পেস ও অফিস ৩৬৫ সেটআপ।') },
    { id: 'p5', icon: 'bot', href: '#automations', title: b('AI automation', 'এআই অটোমেশন'), desc: b('Custom GPTs, AI agents and n8n workflows that take over repetitive work.', 'কাস্টম জিপিটি, এআই এজেন্ট ও n8n ওয়ার্কফ্লো, যা পুনরাবৃত্তিমূলক কাজ নিজে করে।') },
  ],
  automations: {
    heading: b('Automations', 'অটোমেশন'),
    text: b("Connect your tools, hand repetitive tasks to AI, and keep things running, even when you're not.", 'আপনার টুলগুলো যুক্ত করুন, পুনরাবৃত্তিমূলক কাজ এআই-কে দিন — আপনি না থাকলেও সবকিছু চলতে থাকবে।'),
    items: [
      { id: 'a1', title: b('Custom GPT builder', 'কাস্টম জিপিটি বিল্ডার'), desc: b('Purpose-built GPTs trained on your content, tone and rules, for support, writing or internal help.', 'আপনার কনটেন্ট, সুর ও নিয়মে তৈরি জিপিটি — সাপোর্ট, লেখালেখি বা অভ্যন্তরীণ সহায়তার জন্য।') },
      { id: 'a2', title: b('AI agent integration', 'এআই এজেন্ট ইন্টিগ্রেশন'), desc: b('Connect AI agents to your tools so they can read, decide and act, with a human approval step where it matters.', 'এআই এজেন্টকে আপনার টুলের সাথে যুক্ত করি, যাতে সে পড়ে, সিদ্ধান্ত নেয় ও কাজ করে — জরুরি ধাপে মানুষের অনুমোদনসহ।') },
      { id: 'a3', title: b('n8n workflow automation', 'n8n ওয়ার্কফ্লো অটোমেশন'), desc: b('Self-hosted n8n flows that move data between apps, schedule jobs and trigger posts, emails and alerts.', 'সেলফ-হোস্টেড n8n ফ্লো, যা অ্যাপগুলোর মধ্যে ডেটা সরায়, কাজ শিডিউল করে এবং পোস্ট, ইমেইল ও অ্যালার্ট চালু করে।') },
    ],
  },
  journey: {
    progress: 80,
    skills: [
      { id: 'j1', icon: 'monitor', color: '#38bdf8', pct: 90, name: b('Frontend Engineering', 'ফ্রন্টএন্ড ইঞ্জিনিয়ারিং'), stack: b('React, Next.js, Tailwind CSS', 'React, Next.js, Tailwind CSS') },
      { id: 'j2', icon: 'database', color: '#a78bfa', pct: 80, name: b('Backend APIs & Database', 'ব্যাকএন্ড এপিআই ও ডেটাবেস'), stack: b('Node.js, Express, MongoDB', 'Node.js, Express, MongoDB') },
      { id: 'j3', icon: 'file', color: '#818cf8', pct: 75, name: b('TypeScript & ES6+', 'টাইপস্ক্রিপ্ট ও ES6+'), stack: b('Advanced concepts', 'অ্যাডভান্সড কনসেপ্ট') },
      { id: 'j4', icon: 'sparkles', color: '#e879f9', pct: 85, name: b('AI-Assisted Coding', 'এআই-সহায়ক কোডিং'), stack: b('Cursor, agentic dev, AI tools', 'Cursor, এজেন্টিক ডেভ, এআই টুলস') },
      { id: 'j5', icon: 'shield', color: '#f472b6', pct: 70, name: b('Auth, Security & Payments', 'অথেনটিকেশন, সিকিউরিটি ও পেমেন্ট'), stack: b('RBAC, secure login, payment integration', 'RBAC, নিরাপদ লগইন, পেমেন্ট ইন্টিগ্রেশন') },
    ],
    phases: [
      { id: 'ph1', state: 'done', title: b('Frontend with React & Next.js', 'React ও Next.js দিয়ে ফ্রন্টএন্ড') },
      { id: 'ph2', state: 'done', title: b('Backend APIs & MongoDB', 'ব্যাকএন্ড এপিআই ও MongoDB') },
      { id: 'ph3', state: 'done', title: b('TypeScript & AI-assisted workflow', 'টাইপস্ক্রিপ্ট ও এআই-সহায়ক ওয়ার্কফ্লো') },
      { id: 'ph4', state: 'doing', title: b('Auth, security & payment integration', 'অথ, সিকিউরিটি ও পেমেন্ট ইন্টিগ্রেশন') },
      { id: 'ph5', state: 'next', title: b('Final projects & deployment', 'ফাইনাল প্রজেক্ট ও ডিপ্লয়মেন্ট') },
    ],
  },
  teaching: {
    settings: {
      open: true,
      profileUrl: 'https://www.teacheron.com/tutor/9uzX',
      currency: '$',
      courseNote: b('3 months · 36 live classes · certificate included · group of 6–10', '৩ মাস · ৩৬ লাইভ ক্লাস · সার্টিফিকেটসহ · গ্রুপ ৬–১০ জন'),
      planSubNote: b('40/55 min per lesson · Zoom / Meet / Teams', 'প্রতি ক্লাস ৪০/৫৫ মিনিট · Zoom / Meet / Teams'),
      planNote: b('🇧🇩 30% special discount for students living in Bangladesh · Monthly fee by bKash / Nagad / bank after the free trial', '🇧🇩 বাংলাদেশে বসবাসকারী ছাত্রদের জন্য ৩০% বিশেষ ছাড় · ফ্রি ট্রায়ালের পর বিকাশ / নগদ / ব্যাংকে মাসিক ফি'),
    },
    courses: [
      { id: 'quran-revolution-01', visible: true, popular: true, name: 'Quran Revolution 01', level: b('Basic', 'বেসিক'), points: bl(
        ['Qaida & Tajweed (modern method)', 'Quran reading & purification', '20+ Surah memorization · Learn Salat'],
        ['কায়েদা ও তাজবীদ (আধুনিক পদ্ধতি)', 'তিলাওয়াত ও কুরআন পিউরিফিকেশন', '২০+ সূরা মুখস্থ · নামাজ শেখা']) },
      { id: 'quran-revolution-02', visible: true, popular: false, name: 'Quran Revolution 02', level: b('Advanced', 'অ্যাডভান্স'), points: bl(
        ['3 Juz recitation with Tajweed', 'Dua, Hadith & 99 Names memorization', 'Surah Baqarah portions, Yaseen, Mulk, Kahf'],
        ['৩ পারা তিলাওয়াত ও তাজবীদ', 'দোয়া-হাদিস ও ৯৯ নাম মুখস্থ', 'সূরা বাকারাহ অংশ, ইয়াসীন, মুলক, কাহফ']) },
    ],
    plans: [
      { id: 'silver', visible: true, popular: false, name: 'Silver', price: 50, days: 1, lessons: 4 },
      { id: 'gold', visible: true, popular: true, name: 'Gold', price: 75, days: 2, lessons: 8 },
      { id: 'diamond', visible: true, popular: false, name: 'Diamond', price: 100, days: 3, lessons: 12 },
    ],
  },
};

/** Merge saved content over defaults, section by section (a missing section falls back to the default). */
export const mergeContent = (saved?: Partial<SiteContent> | null): SiteContent => ({
  glance: saved?.glance?.intro ? { ...defaultGlance, ...saved.glance } : defaultGlance,
  leadMagnet: { ...defaultLeadMagnet, ...(saved?.leadMagnet || {}), enabled: saved?.leadMagnet?.enabled === true },
  branding: mergeBranding(saved?.branding),
  mobileNav: mergeMobileNav(saved?.mobileNav),
  media: (() => {
    const m = { ...defaultContent.media, ...(saved?.media || {}) };
    if (!Array.isArray(m.categories) || !m.categories.length) m.categories = defaultContent.media.categories;
    if (!Array.isArray(m.photoCategories)) m.photoCategories = defaultContent.media.photoCategories;
    if (!Array.isArray(m.photos)) m.photos = [];
    return m;
  })(),
  heroRoles: saved?.heroRoles?.en?.length ? saved.heroRoles : defaultContent.heroRoles,
  services: saved?.services ?? defaultContent.services,
  faqs: saved?.faqs ?? defaultContent.faqs,
  platforms: saved?.platforms ?? defaultContent.platforms,
  automations: saved?.automations ? { ...defaultContent.automations, ...saved.automations } : defaultContent.automations,
  journey: saved?.journey ? { ...defaultContent.journey, ...saved.journey } : defaultContent.journey,
  teaching: {
    settings: { ...defaultContent.teaching.settings, ...(saved?.teaching?.settings || {}) },
    courses: Array.isArray(saved?.teaching?.courses) ? saved!.teaching!.courses : defaultContent.teaching.courses,
    plans: Array.isArray(saved?.teaching?.plans) ? saved!.teaching!.plans : defaultContent.teaching.plans,
  },
});
