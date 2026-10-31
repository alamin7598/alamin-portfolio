/**
 * Project updates shipped with the code. The live site keeps its projects in the saved site document,
 * so new entries are merged into that document once (tracked by `seeds`), the same way on the public
 * site and in the dashboard. After the owner saves, the merged list is stored and nothing is re-applied:
 * deleting or editing these projects afterwards sticks.
 */
import type { Project, Testimonial } from '../src/data/siteData';
import { OLD_PLACEHOLDER_IDS, SAMPLE_REVIEWS } from './reviews.js';

/** Newest work first: these go to the top of the projects list. */
export const SEED_PROJECTS: Project[] = [
  {
    id: 'craft-international-institute',
    visible: true,
    featured: true,
    category: 'education',
    title: { en: 'Craft International Institute', bn: 'ক্রাফট ইন্টারন্যাশনাল ইনস্টিটিউট', ar: 'معهد كرافت الدولي' },
    tagline: {
      en: 'Complete school website with admissions portal and admin panel',
      bn: 'ভর্তি পোর্টাল ও অ্যাডমিন প্যানেলসহ পূর্ণাঙ্গ স্কুল ওয়েবসাইট',
      ar: 'موقع مدرسي متكامل مع بوابة قبول ولوحة تحكم',
    },
    desc: {
      en: 'A complete website and back-office admin panel for a school that blends Islamic and modern, skills-based education (Pre-One to Class 8 plus a Hifzul Quran department). It covers the curriculum and syllabus modules, a 6-step admission form, online registration with campus-visit booking, a fee calculator, a notice board, role-based access control and email notifications.',
      bn: 'ইসলামি ও আধুনিক স্কিলস-বেইসড শিক্ষার সমন্বয়ে পরিচালিত একটি প্রতিষ্ঠানের (প্রি-ওয়ান থেকে অষ্টম শ্রেণি ও হিফজুল কুরআন বিভাগ) পূর্ণাঙ্গ ওয়েবসাইট ও ব্যাক-অফিস অ্যাডমিন প্যানেল। এতে আছে কারিকুলাম ও সিলেবাস মডিউল, ৬-ধাপের ভর্তি ফরম, ক্যাম্পাস ভিজিট বুকিংসহ অনলাইন রেজিস্ট্রেশন, ফি ক্যালকুলেটর, নোটিশ বোর্ড, রোল-ভিত্তিক অ্যাক্সেস কন্ট্রোল এবং ইমেইল নোটিফিকেশন।',
      ar: 'موقع متكامل ولوحة تحكم إدارية لمدرسة تجمع بين التعليم الإسلامي والتعليم الحديث القائم على المهارات (من التمهيدي إلى الصف الثامن مع قسم لتحفيظ القرآن). يضم وحدات المنهج والمقررات، ونموذج قبول من ست خطوات، وتسجيلًا إلكترونيًا مع حجز زيارة للحرم، وحاسبة للرسوم، ولوحة إعلانات، وصلاحيات حسب الأدوار، وإشعارات بالبريد الإلكتروني.',
    },
    highlights: {
      en: ['6-step admission form and online registration', 'Fee calculator, notice board and admission offers', 'Admin panel with role-based access and email alerts', 'Curriculum pages: 12 IT tracks and 50+ life skills'],
      bn: ['৬-ধাপের ভর্তি ফরম ও অনলাইন রেজিস্ট্রেশন', 'ফি ক্যালকুলেটর, নোটিশ বোর্ড ও ভর্তি অফার', 'রোল-ভিত্তিক অ্যাক্সেস ও ইমেইল অ্যালার্টসহ অ্যাডমিন প্যানেল', 'কারিকুলাম পেজ: ১২টি আইটি ট্র্যাক ও ৫০+ জীবনমুখী দক্ষতা'],
      ar: ['نموذج قبول من ست خطوات وتسجيل إلكتروني', 'حاسبة رسوم ولوحة إعلانات وعروض القبول', 'لوحة تحكم بصلاحيات حسب الأدوار وتنبيهات بالبريد', 'صفحات المنهج: 12 مسارًا تقنيًا وأكثر من 50 مهارة حياتية'],
    },
    tech: ['React', 'TypeScript', 'Tailwind CSS', 'Admin Dashboard', 'Email Notifications'],
    live: 'https://ciidemo.ai.studio',
    github: '',
    image: '',
    accent: ['#1d4ed8', '#9333ea'],
  },
  {
    id: 'maharat-model-madrasah',
    visible: true,
    featured: true,
    category: 'education',
    title: { en: 'Maharat Model Madrasah — Website', bn: 'মাহারাত মডেল মাদ্রাসা — ওয়েবসাইট', ar: 'مدرسة المهارات النموذجية — الموقع الإلكتروني' },
    tagline: {
      en: 'Multi-page madrasah portal with admissions and a fee calculator',
      bn: 'ভর্তি ও ফি ক্যালকুলেটরসহ মাল্টি-পেজ মাদ্রাসা পোর্টাল',
      ar: 'بوابة متعددة الصفحات للمدرسة مع القبول وحاسبة الرسوم',
    },
    desc: {
      en: 'The official website of Maharat Model Madrasah (EIIN 140630) in Uttara, Dhaka, for its General section (Play to Class 9, Arabic and English versions) and Tahfiz section (Nurani, Nazera and Hifz). Interactive pages explain the 50/50 curriculum, a 10-year study roadmap, the Hifz day-care routine and transport routes, and a fee calculator produces an official A4 estimate. A 6-step admission form, online registration, a notice board and guardian video reviews complete it.',
      bn: 'উত্তরা, ঢাকার মাহারাত মডেল মাদ্রাসার (EIIN 140630) অফিসিয়াল ওয়েবসাইট, জেনারেল সেকশন (প্লে থেকে ৯ম শ্রেণি, আরবি ও ইংলিশ ভার্সন) ও তাহফিজ সেকশনের (নূরানী, নাজেরা ও হিফজ) জন্য। ইন্টারঅ্যাক্টিভ পেজে আছে ৫০/৫০ কারিকুলাম, ১০ বছরের পাঠ পরিকল্পনা, হিফজ ডে-কেয়ারের রুটিন ও পরিবহন রুট; ফি ক্যালকুলেটর অফিসিয়াল A4 প্রাক্কলন তৈরি করে। সাথে ৬-ধাপের ভর্তি ফরম, অনলাইন রেজিস্ট্রেশন, নোটিশ বোর্ড ও অভিভাবকদের ভিডিও রিভিউ।',
      ar: 'الموقع الرسمي لمدرسة المهارات النموذجية (EIIN 140630) في أُتّارا، دكا، لقسمها العام (من مرحلة اللعب إلى الصف التاسع، بنسختين عربية وإنجليزية) وقسم التحفيظ (النورانية والنظرة والحفظ). تشرح صفحات تفاعلية منهج 50/50، وخطة دراسية لعشر سنوات، والجدول اليومي لرعاية الحفظ، وخطوط النقل، وتُصدر حاسبة الرسوم تقديرًا رسميًا بحجم A4. ويكتمل الموقع بنموذج قبول من ست خطوات، وتسجيل إلكتروني، ولوحة إعلانات، ومراجعات مصوّرة لأولياء الأمور.',
    },
    highlights: {
      en: ['6-step admission form and online registration', 'Fee calculator with an official A4 estimate', 'Transport routes with a fare calculator', 'Separate boys’ and girls’ campuses, notice board and guardian reviews'],
      bn: ['৬-ধাপের ভর্তি ফরম ও অনলাইন রেজিস্ট্রেশন', 'অফিসিয়াল A4 প্রাক্কলনসহ ফি ক্যালকুলেটর', 'ভাড়া ক্যালকুলেটরসহ পরিবহন রুট', 'বালক ও বালিকাদের পৃথক ক্যাম্পাস, নোটিশ বোর্ড ও অভিভাবক রিভিউ'],
      ar: ['نموذج قبول من ست خطوات وتسجيل إلكتروني', 'حاسبة رسوم مع تقدير رسمي بحجم A4', 'خطوط النقل مع حاسبة الأجرة', 'حرمان منفصلان للبنين والبنات ولوحة إعلانات ومراجعات أولياء الأمور'],
    },
    tech: ['React', 'TypeScript', 'Tailwind CSS', 'PDF Generation', 'Multi-page Portal'],
    live: 'https://mmmdemo.ai.studio',
    github: '',
    image: '',
    accent: ['#047857', '#b45309'],
  },
  // ---------- Immigration & Consular ----------
];

type SeedDoc = { projects?: unknown; testimonials?: unknown; seeds?: string[] };
type Seed = { id: string; apply?: (list: Project[]) => Project[]; applyReviews?: (list: Testimonial[]) => Testimonial[] };

/** Opening words of the three placeholder reviews the site first shipped with (left alone if the owner rewrote them). */
const OLD_PLACEHOLDER_START = ["Al Amin's Tajweed instruction", 'His IT support is flawless', 'A dedicated teacher who truly cares'];

const SEEDS: Seed[] = [
  {
    // Craft International Institute: new full website (ciidemo) replaces the old link; Maharat Model Madrasah website added.
    id: '2026-10-ciidemo-mmmdemo',
    apply: list => {
      const ids = new Set(SEED_PROJECTS.map(p => p.id));
      const top = SEED_PROJECTS.map(p => {
        const old = list.find(x => x.id === p.id);
        return old ? { ...old, ...p, visible: old.visible, image: old.image || p.image } : p;
      });
      return [...top, ...list.filter(x => !ids.has(x.id))];
    },
  },
  {
    // Sample reviews: two per service in three languages replace the three old placeholders; the owner's own reviews stay first.
    id: '2026-10-sample-reviews',
    applyReviews: list => {
      const isOldPlaceholder = (t: Testimonial) =>
        OLD_PLACEHOLDER_IDS.includes(t.id) && OLD_PLACEHOLDER_START.some(start => String(t.quote?.en || '').startsWith(start));
      const kept = list.filter(t => !isOldPlaceholder(t));
      const have = new Set(kept.map(t => t.id));
      return [...kept, ...SAMPLE_REVIEWS.filter(t => !have.has(t.id))];
    },
  },
];

/** Apply any project updates this document has not had yet. Documents without a project list (defaults) are left alone. */
export const applySeeds = <T extends SeedDoc>(doc: T): T => {
  if (!Array.isArray(doc.projects)) return doc;
  const done = new Set(doc.seeds || []);
  const todo = SEEDS.filter(s => !done.has(s.id));
  if (!todo.length) return doc;
  let projects = doc.projects as Project[];
  let testimonials = Array.isArray(doc.testimonials) ? (doc.testimonials as Testimonial[]) : null;
  for (const s of todo) {
    if (s.apply) projects = s.apply(projects);
    if (s.applyReviews && testimonials) testimonials = s.applyReviews(testimonials);
  }
  return { ...doc, projects, ...(testimonials ? { testimonials } : {}), seeds: [...done, ...todo.map(s => s.id)] };
};

/** Ids of every update, for documents that start from the built-in defaults (which already include them). */
export const ALL_SEED_IDS = SEEDS.map(s => s.id);
