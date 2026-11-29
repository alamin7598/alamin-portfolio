/**
 * What's new: one entry per merged pull request, newest first. The dashboard shows it (sidebar → version);
 * package.json "version" is always the newest entry (tests/core.test.ts checks both).
 * Text in English, Bangla and Arabic (the dashboard's three languages).
 * feature / improved → next minor version, fix → next patch (0.x until the owner calls it 1.0).
 */
export type ChangeKind = 'feature' | 'improved' | 'fix';
type Tri = { en: string; bn: string; ar: string };
export type Change = { version: string; date: string; pr?: number; kind: ChangeKind; title: Tri; points: { en: string[]; bn: string[]; ar: string[] } };

export const CHANGELOG: Change[] = [
  {
    version: '0.5.0', date: '2026-11-29', pr: 64, kind: 'feature',
    title: { en: 'A new dashboard: three languages, top-bar menus, money pages and more', bn: 'নতুন ড্যাশবোর্ড: তিন ভাষা, টপ-বারের মেনু, টাকার পেজ ও আরও অনেক কিছু', ar: 'لوحة تحكم جديدة: ثلاث لغات، قوائم الشريط العلوي، صفحات المال والمزيد' },
    points: {
      en: [
        'The dashboard speaks English, Bangla and Arabic (right to left), like the website. Language, text size and theme open from the top bar on hover.',
        'Top bar: notification bell, search (press /), account menu and Account page, install as an app. The side menu folds away; Settings and the version sit at its foot.',
        'Overview: live clock, prayer times with a countdown, sunrise and sunset, and the weather. Place and method are in Settings → Profile & business.',
        'Money: Payments, Reports, a catalog with service and product categories, promo codes, and an audit log in Settings → Security.',
        'Settings regrouped with section chips; Integrations hub with WhatsApp automation and tracking tags; Promotions (announcement bar, pop-up); Media showcase; campaign landing pages.',
      ],
      bn: [
        'ড্যাশবোর্ড এখন ওয়েবসাইটের মতো ইংরেজি, বাংলা ও আরবি (ডান থেকে বামে) ভাষায়। ভাষা, লেখার আকার আর থিম টপ-বারে মাউস রাখলেই খোলে।',
        'টপ-বার: নোটিফিকেশন বেল, সার্চ (/ চাপুন), অ্যাকাউন্ট মেনু ও অ্যাকাউন্ট পেজ, অ্যাপ হিসেবে ইনস্টল। পাশের মেনু ভাঁজ করা যায়; নিচে সেটিংস আর ভার্সন।',
        'ওভারভিউ: চলমান ঘড়ি, কাউন্টডাউনসহ নামাজের সময়, সূর্যোদয়-সূর্যাস্ত আর আবহাওয়া। জায়গা ও পদ্ধতি সেটিংস → প্রোফাইল ও ব্যবসায়।',
        'টাকা: পেমেন্ট, রিপোর্ট, সার্ভিস ও প্রোডাক্ট ক্যাটাগরিসহ ক্যাটালগ, প্রোমো কোড, আর সেটিংস → নিরাপত্তায় অডিট লগ।',
        'সেকশন চিপসহ নতুন করে সাজানো সেটিংস; হোয়াটসঅ্যাপ অটোমেশন ও ট্র্যাকিং ট্যাগসহ ইন্টিগ্রেশন হাব; প্রোমোশন (ঘোষণা বার, পপ-আপ); মিডিয়া শোকেস; ক্যাম্পেইন ল্যান্ডিং পেজ।',
      ],
      ar: [
        'لوحة التحكم الآن بالإنجليزية والبنغالية والعربية (من اليمين إلى اليسار) مثل الموقع. تُفتح اللغة وحجم النص والمظهر من الشريط العلوي عند تمرير المؤشر.',
        'الشريط العلوي: جرس الإشعارات، البحث (اضغط /)، قائمة الحساب وصفحة الحساب، التثبيت كتطبيق. القائمة الجانبية تُطوى، وفي أسفلها الإعدادات والإصدار.',
        'نظرة عامة: ساعة حية، مواقيت الصلاة مع عدّ تنازلي، الشروق والغروب، والطقس. المكان وطريقة الحساب في الإعدادات ← الملف الشخصي والنشاط.',
        'المال: المدفوعات، التقارير، كتالوج بفئات الخدمات والمنتجات، رموز الخصم، وسجل التدقيق في الإعدادات ← الأمان.',
        'إعدادات مُعاد تنظيمها مع أزرار الأقسام؛ مركز التكاملات مع أتمتة واتساب ووسوم التتبع؛ العروض (شريط الإعلانات، النافذة المنبثقة)؛ معرض الوسائط؛ صفحات هبوط للحملات.',
      ],
    },
  },
  {
    version: '0.4.0', date: '2026-11-29', pr: 62, kind: 'feature',
    title: { en: 'Modules and What’s new', bn: 'মডিউল আর নতুন কী এসেছে', ar: 'الوحدات وما الجديد' },
    points: {
      en: [
        'Settings → Profile & business → Modules: switch off bookings, teaching, billing, blog, reviews, the free guide or media. They leave the dashboard menu and the website; nothing is deleted.',
        'This page: every update of the site, with its version.',
      ],
      bn: [
        'সেটিংস → প্রোফাইল ও ব্যবসা → মডিউল: বুকিং, শিক্ষা, বিলিং, ব্লগ, রিভিউ, ফ্রি গাইড বা মিডিয়া বন্ধ করা যায়। ড্যাশবোর্ডের মেনু আর ওয়েবসাইট থেকে সরে যায়; কিছুই মোছে না।',
        'এই পেজ: সাইটের প্রতিটি আপডেট, ভার্সনসহ।',
      ],
      ar: [
        'الإعدادات ← الملف الشخصي والنشاط ← الوحدات: إيقاف الحجوزات أو التعليم أو الفواتير أو المدونة أو التقييمات أو الدليل المجاني أو الوسائط. تختفي من قائمة لوحة التحكم ومن الموقع، ولا يُحذف شيء.',
        'هذه الصفحة: كل تحديث للموقع مع رقم إصداره.',
      ],
    },
  },
  {
    version: '0.3.0', date: '2026-11-29', pr: 61, kind: 'improved',
    title: { en: 'One Settings page and a shorter menu', bn: 'এক জায়গায় সেটিংস আর ছোট মেনু', ar: 'صفحة إعدادات واحدة وقائمة أقصر' },
    points: {
      en: [
        'Settings has tabs: Profile & business, Branding, Invoices & documents, Payments, Bookings, Reminders, Website & SEO, Integrations, Security & backup.',
        'Contact details, the logo and the payment methods are set once and used by the website, invoices and bookings.',
      ],
      bn: [
        'সেটিংসে ট্যাব: প্রোফাইল ও ব্যবসা, ব্র্যান্ডিং, ইনভয়েস ও ডকুমেন্ট, পেমেন্ট, বুকিং, রিমাইন্ডার, ওয়েবসাইট ও SEO, ইন্টিগ্রেশন, নিরাপত্তা ও ব্যাকআপ।',
        'যোগাযোগের তথ্য, লোগো আর পেমেন্ট মাধ্যম একবার দিলেই ওয়েবসাইট, ইনভয়েস আর বুকিং সবখানে ব্যবহার হয়।',
      ],
      ar: [
        'للإعدادات تبويبات: الملف الشخصي والنشاط، الهوية، الفواتير والمستندات، المدفوعات، الحجوزات، التذكيرات، الموقع وتحسين البحث، التكاملات، الأمان والنسخ الاحتياطي.',
        'بيانات التواصل والشعار وطرق الدفع تُضبط مرة واحدة ويستخدمها الموقع والفواتير والحجوزات.',
      ],
    },
  },
  {
    version: '0.2.0', date: '2026-11-29', pr: 60, kind: 'feature',
    title: { en: 'Invoice languages and pay-in-advance items', bn: 'ইনভয়েসের ভাষা আর অগ্রিম পরিশোধ', ar: 'لغات الفواتير وبنود الدفع المسبق' },
    points: {
      en: [
        'Invoices and quotations print in English by default; English + Bangla, Bangla, English + Arabic or Arabic can be chosen.',
        'Items marked “Pay in advance” get their own total; invoices list every payment; optional add-ons are marked only until chosen.',
      ],
      bn: [
        'ইনভয়েস ও কোটেশন ডিফল্টভাবে ইংরেজিতে; English + বাংলা, বাংলা, English + আরবি বা আরবি বাছা যায়।',
        '“অগ্রিম পরিশোধ” আইটেমের আলাদা হিসাব; ইনভয়েসে প্রতিটি পেমেন্টের তালিকা; ঐচ্ছিক আইটেম বাছাই না হওয়া পর্যন্তই চিহ্নিত।',
      ],
      ar: [
        'تُطبع الفواتير وعروض الأسعار بالإنجليزية افتراضيًا، ويمكن اختيار الإنجليزية + البنغالية أو البنغالية أو الإنجليزية + العربية أو العربية.',
        'لبنود «الدفع المسبق» مجموعها الخاص؛ تعرض الفواتير كل دفعة؛ وتُعلَّم الإضافات الاختيارية فقط حتى يتم اختيارها.',
      ],
    },
  },
  {
    version: '0.1.0', date: '2026-11-29', pr: 59, kind: 'fix',
    title: { en: 'Safer billing, bookings and sign-in', bn: 'আরও নিরাপদ বিলিং, বুকিং ও লগইন', ar: 'فوترة وحجوزات وتسجيل دخول أكثر أمانًا' },
    points: {
      en: [
        'Issued invoices and answered quotations keep their amounts; payments and refunds follow stricter rules.',
        'No double bookings across midnight; guests cancel only before the session; the owner cannot be locked out by others’ failed logins.',
      ],
      bn: [
        'ইস্যু করা ইনভয়েস আর উত্তর পাওয়া কোটেশনের অঙ্ক লক থাকে; পেমেন্ট ও রিফান্ডের নিয়ম আরও কড়া।',
        'মাঝরাতে একই সময়ে দুটো বুকিং হয় না; গেস্ট শুধু সেশনের আগে বাতিল করতে পারে; অন্যদের ভুল লগইনে মালিক আটকে যান না।',
      ],
      ar: [
        'الفواتير الصادرة وعروض الأسعار التي تم الرد عليها تحتفظ بمبالغها؛ وتخضع المدفوعات والمبالغ المستردة لقواعد أدق.',
        'لا حجز مزدوج عند منتصف الليل؛ يلغي الضيف فقط قبل الجلسة؛ ولا تُقفل حساب المالك محاولات دخول فاشلة من الآخرين.',
      ],
    },
  },
];

export const CURRENT_VERSION = CHANGELOG[0].version;
