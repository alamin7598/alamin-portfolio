/**
 * Modules: parts of the site the owner can switch off in Settings → Profile & business (the way the owner's other
 * project does it). Switching one off hides its dashboard pages, its website sections, links and pages (they answer
 * 404 and leave the sitemap), and its public forms stop taking entries. Nothing is deleted: switching it on again
 * brings everything back. The core (dashboard home, profile, projects, services, settings) is never a module.
 *
 * Stored in the site settings as `modulesOff: ModuleId[]` (missing = everything on).
 */
import { featureOn, type FeatureSettings } from './features.js';

export type ModuleId = 'bookings' | 'teaching' | 'billing' | 'blog' | 'reviews' | 'leads' | 'media' | 'landing';

type Bi = { en: string; bn: string; ar: string };
export type ModuleInfo = {
  id: ModuleId;
  name: Bi;
  what: Bi;
  /** Dashboard pages that belong to it (src/admin/Dashboard.tsx PageId). */
  pages: string[];
};

export const MODULES: ModuleInfo[] = [
  { id: 'bookings', name: { en: 'Bookings', bn: 'বুকিং', ar: 'الحجوزات' }, what: { en: 'Online booking of calls and classes, paid sessions, the booking form on the website.', bn: 'কল ও ক্লাসের অনলাইন বুকিং, পেইড সেশন, ওয়েবসাইটের বুকিং ফর্ম।', ar: 'حجز المكالمات والحصص عبر الإنترنت، الجلسات المدفوعة، ونموذج الحجز على الموقع.' }, pages: ['appointments'] },
  { id: 'teaching', name: { en: 'Teaching & students', bn: 'শিক্ষা ও শিক্ষার্থী', ar: 'التعليم والطلاب' }, what: { en: 'The Teaching page and section, courses and plans, the students list.', bn: 'শিক্ষা পেজ ও অংশ, কোর্স ও প্ল্যান, শিক্ষার্থীদের তালিকা।', ar: 'صفحة التعليم وقسمه، الدورات والخطط، وقائمة الطلاب.' }, pages: ['teaching', 'students'] },
  { id: 'billing', name: { en: 'Billing', bn: 'বিলিং', ar: 'الفواتير' }, what: { en: 'Clients, quotations, invoices, receipts and renewals in the dashboard. Links already sent to clients keep working.', bn: 'ড্যাশবোর্ডে ক্লায়েন্ট, কোটেশন, ইনভয়েস, রসিদ ও রিনিউয়াল। ক্লায়েন্টকে পাঠানো লিংক কাজ করতেই থাকবে।', ar: 'العملاء وعروض الأسعار والفواتير والإيصالات والتجديدات في لوحة التحكم. الروابط المرسلة للعملاء تبقى تعمل.' }, pages: ['clients', 'quotations', 'invoices', 'receipts', 'renewals', 'payments', 'reports', 'catalog', 'promos'] },
  { id: 'blog', name: { en: 'Blog', bn: 'ব্লগ', ar: 'المدونة' }, what: { en: 'The blog pages, the articles section on the home page and the RSS feed.', bn: 'ব্লগ পেজ, হোম পেজের লেখার অংশ ও RSS ফিড।', ar: 'صفحات المدونة، قسم المقالات في الصفحة الرئيسية، وموجز RSS.' }, pages: ['blog'] },
  { id: 'reviews', name: { en: 'Reviews', bn: 'রিভিউ', ar: 'التقييمات' }, what: { en: 'Client reviews on the website and the "write a review" form.', bn: 'ওয়েবসাইটে ক্লায়েন্টদের রিভিউ ও “রিভিউ লিখুন” ফর্ম।', ar: 'تقييمات العملاء على الموقع ونموذج «اكتب تقييمًا».' }, pages: ['reviews'] },
  { id: 'leads', name: { en: 'Free guide & leads', bn: 'ফ্রি গাইড ও লিড', ar: 'الدليل المجاني والعملاء المحتملون' }, what: { en: 'The free guide offer on the website and the leads list.', bn: 'ওয়েবসাইটের ফ্রি গাইড অফার ও লিডের তালিকা।', ar: 'عرض الدليل المجاني على الموقع وقائمة العملاء المحتملين.' }, pages: ['leads'] },
  { id: 'landing', name: { en: 'Landing pages', bn: 'ল্যান্ডিং পেজ', ar: 'صفحات الهبوط' }, what: { en: 'Campaign pages for ads and social posts (/lp/…), their visit counts and enquiry forms.', bn: 'বিজ্ঞাপন ও সোশ্যাল পোস্টের ক্যাম্পেইন পেজ (/lp/…), সেগুলোর ভিজিট গণনা ও যোগাযোগ ফর্ম।', ar: 'صفحات الحملات للإعلانات ومنشورات التواصل (/lp/…) مع عدد الزيارات ونماذج الاستفسار.' }, pages: ['landing'] },
  { id: 'media', name: { en: 'Media showcase', bn: 'মিডিয়া শোকেস', ar: 'معرض الوسائط' }, what: { en: 'The media page with recitation and class videos and photos.', bn: 'তিলাওয়াত ও ক্লাসের ভিডিও আর ছবির মিডিয়া পেজ।', ar: 'صفحة الوسائط بمقاطع التلاوة والحصص وصورها.' }, pages: ['media'] },
];

export const isModuleId = (v: unknown): v is ModuleId => MODULES.some(m => m.id === v);

/**
 * Is this (old-style) module switched on? Kept for the callers written before the Modules Store: each old name
 * is answered from the new modules and parts (shared/features.ts), so both settings shapes work.
 */
export const moduleOn = (settings: FeatureSettings & { modulesOff?: unknown }, id: ModuleId): boolean => {
  const on = (x: string) => featureOn(settings, x);
  switch (id) {
    case 'bookings': return on('tutoring.class-bookings') || on('services.service-bookings');
    case 'teaching': return on('tutoring');
    case 'billing': return on('services.invoices') || on('services.quotations');
    case 'blog': return on('marketing.blog');
    case 'reviews': return on('tutoring.student-reviews') || on('services.client-reviews');
    case 'leads': return on('services.leads');
    case 'media': return on('marketing.media');
    case 'landing': return on('marketing.landing');
    default: return true;
  }
};

/** The module a dashboard page belongs to (none for core pages). */
export const moduleOfPage = (page: string): ModuleId | undefined => MODULES.find(m => m.pages.includes(page))?.id;

/** Only known module ids, once each (for saving). */
export const cleanModulesOff = (v: unknown): ModuleId[] => (Array.isArray(v) ? [...new Set(v.filter(isModuleId))] : []);
