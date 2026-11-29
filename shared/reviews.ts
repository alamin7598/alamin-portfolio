/**
 * Reviews shared by the site, the dashboard and the API: the services a review can be about,
 * the "I am a…" roles offered on the public review form, and the built-in sample reviews.
 */
type Tri = { en: string; bn: string; ar: string };

export const REVIEW_SERVICES = ['quran', 'web', 'it', 'ai', 'design', 'institution'] as const;
export type ReviewService = (typeof REVIEW_SERVICES)[number];

export const SERVICE_LABEL: Record<ReviewService, Tri> = {
  quran: { en: 'Quran & Tajweed', bn: 'কুরআন ও তাজবীদ', ar: 'القرآن والتجويد' },
  web: { en: 'Web Development', bn: 'ওয়েব ডেভেলপমেন্ট', ar: 'تطوير الويب' },
  it: { en: 'IT & Admin Operations', bn: 'আইটি ও অ্যাডমিন অপারেশনস', ar: 'تقنية المعلومات والإدارة' },
  ai: { en: 'AI Agents & Automation', bn: 'এআই এজেন্ট ও অটোমেশন', ar: 'وكلاء الذكاء الاصطناعي والأتمتة' },
  design: { en: 'Graphics & Social Media', bn: 'গ্রাফিক্স ও সোশ্যাল মিডিয়া', ar: 'التصميم ووسائل التواصل' },
  institution: { en: 'Institution Management', bn: 'প্রতিষ্ঠান ব্যবস্থাপনা', ar: 'إدارة المؤسسات' },
};

export const REVIEW_ROLES = ['student', 'parent', 'client', 'colleague'] as const;
export type ReviewRole = (typeof REVIEW_ROLES)[number];

export const ROLE_LABEL: Record<ReviewRole, Tri> = {
  student: { en: 'Student', bn: 'শিক্ষার্থী', ar: 'طالب' },
  parent: { en: 'Parent / Guardian', bn: 'অভিভাবক', ar: 'وليّ أمر' },
  client: { en: 'Client', bn: 'ক্লায়েন্ট', ar: 'عميل' },
  colleague: { en: 'Colleague', bn: 'সহকর্মী', ar: 'زميل' },
};

/** Who a review is from: students and parents (Tutoring → Student reviews) or clients (Services → Client reviews). */
export type ReviewAudience = 'student' | 'client';
/** The stored audience, else worked out: a Quran review or a student / parent role is a student review. */
export const reviewAudience = (r: { audience?: unknown; service?: unknown; role?: unknown }): ReviewAudience => {
  if (r.audience === 'student' || r.audience === 'client') return r.audience;
  if (r.service === 'quran') return 'student';
  const role = typeof r.role === 'string' ? r.role : (r.role as { en?: string } | undefined)?.en || '';
  return r.role === 'student' || r.role === 'parent' || /student|parent|guardian/i.test(role) ? 'student' : 'client';
};

/** Limits enforced by the API and shown by the form. */
export const REVIEW_LIMITS = { name: 60, role: 60, textMin: 10, text: 1200, photoB64: 400_000 };

/** A review waiting for the owner's approval (stored on its own, never shown publicly). */
export type PendingReview = {
  id: string;
  createdAt: string;
  name: string;
  role: ReviewRole;
  roleText: string;
  service: ReviewService | '';
  rating: number;
  text: string;
  lang: 'en' | 'bn' | 'ar';
  photo?: { mime: string; b64: string };
};

const s = (id: string, service: ReviewService, name: Tri, role: Tri, quote: Tri) =>
  ({ id, visible: true, rating: 5, sample: true, service, name, role, quote });

/** Sample reviews (two per service) shown with a "Sample" tag until real ones replace them. */
export const SAMPLE_REVIEWS = [
  s('sample-quran-1', 'quran',
    { en: 'Abdullah Rahman', bn: 'আব্দুল্লাহ রহমান', ar: 'عبد الله رحمن' },
    { en: 'Quran Student', bn: 'কুরআনের ছাত্র', ar: 'طالب قرآن' },
    { en: 'His Tajweed lessons are patient and clear. Within three months my makharij improved, and now I recite with confidence.',
      bn: 'উনার তাজবীদের ক্লাস ধৈর্যশীল ও স্পষ্ট। তিন মাসেই আমার মাখরাজ অনেক শুদ্ধ হয়েছে, এখন আত্মবিশ্বাসের সাথে তিলাওয়াত করি।',
      ar: 'دروسه في التجويد صبورة وواضحة. خلال ثلاثة أشهر تحسّنت مخارج حروفي، وأصبحت أتلو بثقة.' }),
  s('sample-quran-2', 'quran',
    { en: 'Fatima Akter', bn: 'ফাতেমা আক্তার', ar: 'فاطمة أختر' },
    { en: 'Parent', bn: 'অভিভাবক', ar: 'وليّة أمر' },
    { en: 'My son began Hifz with him. He follows every lesson, keeps us updated and makes memorising feel like a joy, not a burden.',
      bn: 'আমার ছেলে উনার কাছে হিফজ শুরু করেছে। প্রতিটি সবক তিনি খেয়াল রাখেন, আমাদের নিয়মিত জানান, আর মুখস্থ করাটা বোঝা নয়, আনন্দের মনে হয়।',
      ar: 'بدأ ابني الحفظ معه. يتابع كل درس ويطلعنا باستمرار، ويجعل الحفظ متعة لا عبئًا.' }),
  s('sample-web-1', 'web',
    { en: 'Tanvir Hossain', bn: 'তানভীর হোসেন', ar: 'تنوير حسين' },
    { en: 'Business Owner', bn: 'ব্যবসায়ী', ar: 'صاحب عمل' },
    { en: 'He built our company website from scratch: fast, mobile-friendly and in two languages. Enquiries started coming in the first week.',
      bn: 'আমাদের কোম্পানির ওয়েবসাইট তিনি শূন্য থেকে বানিয়েছেন: দ্রুত, মোবাইলে সুন্দর আর দুই ভাষায়। প্রথম সপ্তাহেই অনুসন্ধান আসা শুরু হয়েছে।',
      ar: 'بنى موقع شركتنا من الصفر: سريع ومتوافق مع الجوال وبلغتين. بدأت الاستفسارات تصلنا من الأسبوع الأول.' }),
  s('sample-web-2', 'web',
    { en: 'Nusrat Jahan', bn: 'নুসরাত জাহান', ar: 'نصرت جهان' },
    { en: 'Client', bn: 'ক্লায়েন্ট', ar: 'عميلة' },
    { en: 'Clear communication from start to finish. He explained every step, delivered on time and kept supporting us after launch.',
      bn: 'শুরু থেকে শেষ পর্যন্ত পরিষ্কার যোগাযোগ। প্রতিটি ধাপ বুঝিয়ে বলেছেন, সময়মতো কাজ দিয়েছেন, আর লঞ্চের পরেও সাপোর্ট দিয়ে যাচ্ছেন।',
      ar: 'تواصل واضح من البداية إلى النهاية. شرح كل خطوة، وسلّم في الموعد، وما زال يدعمنا بعد الإطلاق.' }),
  s('sample-it-1', 'it',
    { en: 'Kamrul Hasan', bn: 'কামরুল হাসান', ar: 'قمر الحسن' },
    { en: 'Office Manager', bn: 'অফিস ম্যানেজার', ar: 'مدير مكتب' },
    { en: 'He organised our office IT: email, backups and shared drives. Daily work runs smoothly and nobody waits on IT problems anymore.',
      bn: 'আমাদের অফিসের আইটি তিনি গুছিয়ে দিয়েছেন: ইমেইল, ব্যাকআপ আর শেয়ার্ড ড্রাইভ। এখন রোজকার কাজ মসৃণভাবে চলে, আইটি সমস্যার জন্য কাউকে বসে থাকতে হয় না।',
      ar: 'نظّم تقنية المعلومات في مكتبنا: البريد والنسخ الاحتياطي والمجلدات المشتركة. يسير العمل اليومي بسلاسة، ولم يعد أحد ينتظر حلّ مشكلات التقنية.' }),
  s('sample-it-2', 'it',
    { en: 'Shirin Sultana', bn: 'শিরিন সুলতানা', ar: 'شيرين سلطانة' },
    { en: 'HR Executive', bn: 'এইচআর এক্সিকিউটিভ', ar: 'مسؤولة موارد بشرية' },
    { en: 'Reliable and quick. He set up our admin workflows and documentation so the whole team knows exactly how things work.',
      bn: 'নির্ভরযোগ্য আর দ্রুত। আমাদের অ্যাডমিন ওয়ার্কফ্লো ও ডকুমেন্টেশন এমনভাবে সাজিয়েছেন যে পুরো টিম জানে কোন কাজ কীভাবে হয়।',
      ar: 'موثوق وسريع. رتّب سير العمل الإداري والتوثيق بحيث يعرف الفريق كله كيف تُنجز كل مهمة.' }),
  s('sample-ai-1', 'ai',
    { en: 'Imran Chowdhury', bn: 'ইমরান চৌধুরী', ar: 'عمران تشودري' },
    { en: 'Startup Founder', bn: 'স্টার্টআপ প্রতিষ্ঠাতা', ar: 'مؤسس شركة ناشئة' },
    { en: 'He built a custom AI assistant that answers our customers around the clock. Our reply time dropped from hours to minutes.',
      bn: 'তিনি একটি কাস্টম এআই অ্যাসিস্ট্যান্ট বানিয়েছেন যা সারাক্ষণ আমাদের গ্রাহকদের উত্তর দেয়। উত্তর দেওয়ার সময় ঘণ্টা থেকে মিনিটে নেমে এসেছে।',
      ar: 'بنى مساعدًا ذكيًا مخصصًا يجيب عملاءنا على مدار الساعة. انخفض وقت الرد من ساعات إلى دقائق.' }),
  s('sample-ai-2', 'ai',
    { en: 'Ayesha Siddiqua', bn: 'আয়েশা সিদ্দিকা', ar: 'عائشة صديقة' },
    { en: 'Content Creator', bn: 'কনটেন্ট ক্রিয়েটর', ar: 'صانعة محتوى' },
    { en: 'His AI automation now drafts and schedules my posts. I save hours every week and my content stays consistent.',
      bn: 'উনার এআই অটোমেশন এখন আমার পোস্ট লিখে শিডিউল করে দেয়। প্রতি সপ্তাহে ঘণ্টার পর ঘণ্টা বাঁচে, আর কনটেন্টও নিয়মিত থাকে।',
      ar: 'أتمتته بالذكاء الاصطناعي تكتب منشوراتي وتجدولها الآن. أوفّر ساعات كل أسبوع ويبقى المحتوى منتظمًا.' }),
  s('sample-design-1', 'design',
    { en: 'Rashed Karim', bn: 'রাশেদ করিম', ar: 'راشد كريم' },
    { en: 'Shop Owner', bn: 'দোকান মালিক', ar: 'صاحب متجر' },
    { en: 'Eye-catching graphics and a clear social media plan. Our Facebook page reach grew noticeably within a month.',
      bn: 'নজরকাড়া গ্রাফিক্স আর পরিষ্কার সোশ্যাল মিডিয়া পরিকল্পনা। এক মাসের মধ্যেই আমাদের ফেসবুক পেজের রিচ চোখে পড়ার মতো বেড়েছে।',
      ar: 'تصاميم لافتة وخطة واضحة لوسائل التواصل. ازداد وصول صفحتنا على فيسبوك بشكل ملحوظ خلال شهر.' }),
  s('sample-design-2', 'design',
    { en: 'Mariam Begum', bn: 'মরিয়ম বেগম', ar: 'مريم بيغم' },
    { en: 'Event Organiser', bn: 'ইভেন্ট আয়োজক', ar: 'منظِّمة فعاليات' },
    { en: 'Our event banners and posts looked professional and were ready faster than we expected. Truly creative work.',
      bn: 'আমাদের ইভেন্টের ব্যানার আর পোস্টগুলো পেশাদার দেখিয়েছে, আর প্রত্যাশার চেয়ে দ্রুত তৈরি হয়েছে। সত্যিই সৃজনশীল কাজ।',
      ar: 'بدت لافتات فعاليتنا ومنشوراتها احترافية، وجهزت أسرع مما توقعنا. عمل إبداعي حقًا.' }),
  s('sample-institution-1', 'institution',
    { en: 'Maulana Yusuf Ali', bn: 'মাওলানা ইউসুফ আলী', ar: 'المولانا يوسف علي' },
    { en: 'Madrasah Principal', bn: 'মাদ্রাসা প্রিন্সিপাল', ar: 'مدير مدرسة دينية' },
    { en: 'He set up our admissions, student records and staff routines. Running the madrasah is far more organised now.',
      bn: 'আমাদের ভর্তি, ছাত্রদের রেকর্ড আর শিক্ষক-কর্মীদের রুটিন তিনি সাজিয়ে দিয়েছেন। মাদ্রাসা পরিচালনা এখন অনেক বেশি গোছানো।',
      ar: 'نظّم القبول وسجلات الطلاب وجداول العاملين لدينا. أصبحت إدارة المدرسة أكثر تنظيمًا بكثير.' }),
  s('sample-institution-2', 'institution',
    { en: 'Habibur Rahman', bn: 'হাবিবুর রহমান', ar: 'حبيب الرحمن' },
    { en: 'School Director', bn: 'স্কুল পরিচালক', ar: 'مدير مدرسة' },
    { en: 'From the website to the office system, he understands how an institution really works and delivers practical solutions.',
      bn: 'ওয়েবসাইট থেকে অফিস সিস্টেম পর্যন্ত, একটা প্রতিষ্ঠান আসলে কীভাবে চলে তা তিনি বোঝেন এবং বাস্তবসম্মত সমাধান দেন।',
      ar: 'من الموقع الإلكتروني إلى نظام المكتب، يفهم كيف تعمل المؤسسة فعلًا ويقدّم حلولًا عملية.' }),
];

/** The three placeholder reviews the site shipped with before; the sample set replaces them. */
export const OLD_PLACEHOLDER_IDS = ['r1', 'r2', 'r3'];
