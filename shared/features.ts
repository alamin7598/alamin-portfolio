/**
 * Modules and their parts ("Modules Store" in Settings): the building blocks of this site, so a site for another
 * person (a scholar, a teacher, a service business, a shop) can be made by switching modules on or off here and
 * exporting only those (Settings → Design export).
 *
 * Three levels:
 *  - a module (Tutoring, Services & Clients, …) has one main switch;
 *  - a required part (🔒) is always on while its module is on;
 *  - an optional part (☑) can be switched off on its own.
 * A part can need other parts (`needs`): it is off while any of them is off. Switching a module or part off hides
 * its dashboard pages, its website sections, pages and forms; nothing is deleted.
 *
 * Stored in the site settings as `features: { off: string[] }` (module ids and "module.part" ids). Sites saved
 * before this used `modulesOff` with the old module names; `featuresOff()` reads both.
 */
export type Tri = { en: string; bn: string; ar: string };
const tri = (en: string, bn: string, ar: string): Tri => ({ en, bn, ar });

export type FeatureModuleId = 'tutoring' | 'services' | 'knowledge' | 'community' | 'store' | 'team' | 'portfolio' | 'marketing' | 'communication';

export type FeaturePart = {
  /** Unique inside its module; the full id is "module.part". */
  id: string;
  name: Tri;
  what: Tri;
  /** Always on while the module is on. */
  required?: boolean;
  /** Full ids of other parts this one needs. */
  needs?: string[];
  /** Dashboard pages (src/admin/Dashboard.tsx PageId) that belong to it. */
  pages?: string[];
  /** The phase of the work it arrives in (2 and 3: listed, not built yet). */
  phase?: 1 | 2 | 3;
};

export type FeatureModule = { id: FeatureModuleId; icon: string; name: Tri; what: Tri; parts: FeaturePart[]; phase?: 1 | 2 | 3 };

const p = (id: string, name: Tri, what: Tri, more: Partial<FeaturePart> = {}): FeaturePart => ({ id, name, what, ...more });

export const FEATURE_MODULES: FeatureModule[] = [
  {
    id: 'tutoring', icon: 'GraduationCap',
    name: tri('Tutoring', 'শিক্ষা (টিউটরিং)', 'التدريس'),
    what: tri('Classes, students, fees and attendance.', 'ক্লাস, শিক্ষার্থী, ফি ও উপস্থিতি।', 'الحصص والطلاب والرسوم والحضور.'),
    parts: [
      p('students', tri('Students', 'শিক্ষার্থী', 'الطلاب'), tri('Enrolled students and their status.', 'ভর্তি হওয়া শিক্ষার্থী ও তাদের অবস্থা।', 'الطلاب المسجّلون وحالتهم.'), { required: true, pages: ['students'] }),
      p('enquiries', tri('Enquiries', 'আগ্রহী', 'الاستفسارات'), tri('People who asked or booked a trial, not enrolled yet.', 'যাঁরা জানতে চেয়েছেন বা ট্রায়াল নিয়েছেন, এখনো ভর্তি হননি।', 'من سأل أو حجز حصة تجريبية ولم يسجّل بعد.'), { pages: ['enquiries'] }),
      p('programs', tri('Programs & seminars', 'প্রোগ্রাম ও সেমিনার', 'البرامج والندوات'), tri('Free or paid course batches and online seminars with an enrolment window.', 'ভর্তির সময়সীমাসহ ফ্রি বা টাকার কোর্স ব্যাচ ও অনলাইন সেমিনার।', 'دفعات دورات وندوات إلكترونية مجانية أو مدفوعة بفترة تسجيل.'), { pages: ['programs'] }),
      p('certificates', tri('Certificates', 'সনদ', 'الشهادات'), tri('Certificates for students who finish a program or course, with a public check page.', 'প্রোগ্রাম বা কোর্স শেষ করা শিক্ষার্থীদের সনদ, যাচাইয়ের পাবলিক পেজসহ।', 'شهادات لمن يُتمّ برنامجًا أو دورة، مع صفحة تحقق عامة.'), { needs: [] }),
      p('class-bookings', tri('Class bookings', 'ক্লাসের বুকিং', 'حجوزات الحصص'), tri('Online booking of trial and regular classes.', 'ট্রায়াল ও নিয়মিত ক্লাসের অনলাইন বুকিং।', 'الحجز الإلكتروني للحصص التجريبية والمنتظمة.'), { pages: ['class-bookings'] }),
      p('plans', tri('Plans & courses', 'প্ল্যান ও কোর্স', 'الخطط والدورات'), tri('Courses and monthly plans shown on the website.', 'ওয়েবসাইটে দেখানো কোর্স ও মাসিক প্ল্যান।', 'الدورات والخطط الشهرية المعروضة في الموقع.'), { pages: ['teaching'] }),
      p('fees', tri('Fees & packages', 'ফি ও প্যাকেজ', 'الرسوم والباقات'), tri('Monthly fees, dues, receipts and reminders.', 'মাসিক ফি, বকেয়া, রসিদ ও মনে করিয়ে দেওয়া।', 'الرسوم الشهرية والمستحقات والإيصالات والتذكيرات.'), { pages: ['fees'] }),
      p('schedule', tri('Class schedule', 'ক্লাসের সময়সূচি', 'جدول الحصص'), tri('The week\'s classes on a calendar.', 'সপ্তাহের ক্লাস ক্যালেন্ডারে।', 'حصص الأسبوع في تقويم.'), { pages: ['class-schedule'] }),
      p('attendance', tri('Attendance', 'উপস্থিতি', 'الحضور'), tri('Present or absent for each class, monthly report.', 'প্রতি ক্লাসে উপস্থিত বা অনুপস্থিত, মাসিক রিপোর্ট।', 'الحضور والغياب لكل حصة وتقرير شهري.'), { pages: ['attendance'] }),
      p('student-reviews', tri('Student reviews', 'শিক্ষার্থীদের মতামত', 'آراء الطلاب'), tri('Reviews from students and parents.', 'শিক্ষার্থী ও অভিভাবকদের মতামত।', 'آراء الطلاب وأولياء الأمور.'), { pages: ['student-reviews'] }),
      p('portal', tri('Student portal', 'শিক্ষার্থী পোর্টাল', 'بوابة الطالب'), tri('A private link for each student to see classes and fees.', 'প্রত্যেক শিক্ষার্থীর নিজের ক্লাস ও ফি দেখার গোপন লিংক।', 'رابط خاص لكل طالب لرؤية حصصه ورسومه.'), { phase: 3 }),
    ],
  },
  {
    id: 'services', icon: 'Briefcase',
    name: tri('Services & clients', 'সেবা ও ক্লায়েন্ট', 'الخدمات والعملاء'),
    what: tri('Leads, clients, quotations, invoices, jobs and maintenance contracts.', 'লিড, ক্লায়েন্ট, কোটেশন, ইনভয়েস, কাজ ও রক্ষণাবেক্ষণ চুক্তি।', 'العملاء المحتملون والعملاء وعروض الأسعار والفواتير والأعمال وعقود الصيانة.'),
    parts: [
      p('clients', tri('Clients', 'ক্লায়েন্ট', 'العملاء'), tri('The people and companies you work for.', 'যাঁদের জন্য আপনি কাজ করেন।', 'الأشخاص والشركات التي تعمل لها.'), { required: true, pages: ['clients'] }),
      p('leads', tri('Leads', 'লিড (আগ্রহী)', 'العملاء المحتملون'), tri('Interested people from forms and offers.', 'ফর্ম ও অফার থেকে আসা আগ্রহী মানুষ।', 'المهتمون القادمون من النماذج والعروض.'), { pages: ['leads'] }),
      p('service-bookings', tri('Service bookings', 'সেবার বুকিং', 'حجوزات الخدمات'), tri('Online booking of consultations.', 'পরামর্শ সেশনের অনলাইন বুকিং।', 'الحجز الإلكتروني للاستشارات.'), { pages: ['service-bookings'] }),
      p('quotations', tri('Quotations', 'কোটেশন', 'عروض الأسعار'), tri('Price offers clients accept online.', 'ক্লায়েন্ট অনলাইনে গ্রহণ করেন এমন দামের প্রস্তাব।', 'عروض أسعار يقبلها العميل عبر الإنترنت.'), { pages: ['quotations'] }),
      p('invoices', tri('Invoices & receipts', 'ইনভয়েস ও রসিদ', 'الفواتير والإيصالات'), tri('Invoices, payments and receipts.', 'ইনভয়েস, পেমেন্ট ও রসিদ।', 'الفواتير والمدفوعات والإيصالات.'), { pages: ['invoices', 'receipts'] }),
      p('jobs', tri('Active jobs', 'চলমান কাজ', 'الأعمال الجارية'), tri('Work in progress after a quotation is accepted.', 'কোটেশন গ্রহণের পর চলমান কাজ।', 'العمل الجاري بعد قبول عرض السعر.'), { pages: ['jobs'] }),
      p('renewals', tri('Renewals', 'নবায়ন', 'التجديدات'), tri('Domains, hosting and other yearly renewals.', 'ডোমেইন, হোস্টিং ও অন্যান্য বাৎসরিক নবায়ন।', 'تجديد النطاقات والاستضافة وغيرها سنويًا.'), { pages: ['renewals'], needs: ['services.invoices'] }),
      p('amc', tri('AMC plans', 'রক্ষণাবেক্ষণ চুক্তি (এএমসি)', 'عقود الصيانة'), tri('Maintenance contracts with a monthly work log.', 'মাসিক কাজের হিসাবসহ রক্ষণাবেক্ষণ চুক্তি।', 'عقود صيانة مع سجل عمل شهري.'), { pages: ['amc'], needs: ['services.invoices'] }),
      p('client-reviews', tri('Client reviews', 'ক্লায়েন্টদের মতামত', 'آراء العملاء'), tri('Reviews from clients.', 'ক্লায়েন্টদের মতামত।', 'آراء العملاء.'), { pages: ['client-reviews'] }),
    ],
  },
  {
    id: 'knowledge', icon: 'BookOpen', phase: 2,
    name: tri('Knowledge', 'জ্ঞান ও প্রকাশনা', 'المعرفة'),
    what: tri('Books, lectures, events and questions & answers (for scholars and authors).', 'বই, আলোচনা, অনুষ্ঠান ও প্রশ্নোত্তর (আলেম ও লেখকদের জন্য)।', 'الكتب والمحاضرات والفعاليات والأسئلة والأجوبة (للعلماء والمؤلفين).'),
    parts: [
      p('books', tri('Books', 'বই', 'الكتب'), tri('Published books with where to buy or read.', 'প্রকাশিত বই, কোথায় কিনবেন বা পড়বেন।', 'الكتب المنشورة وأين تُشترى أو تُقرأ.'), { pages: ['books'], phase: 2 }),
      p('lectures', tri('Lectures & talks', 'আলোচনা ও বয়ান', 'المحاضرات والدروس'), tri('Audio and video lectures in series.', 'সিরিজ আকারে অডিও ও ভিডিও আলোচনা।', 'محاضرات صوتية ومرئية في سلاسل.'), { pages: ['lectures'], phase: 2 }),
      p('events', tri('Events & speaking', 'অনুষ্ঠান ও দাওয়াত', 'الفعاليات والمحاضرات العامة'), tri('Talk schedule and invitation requests.', 'আলোচনার সময়সূচি ও দাওয়াতের অনুরোধ।', 'جدول المحاضرات وطلبات الدعوة.'), { pages: ['events'], phase: 2 }),
      p('qa', tri('Q&A', 'প্রশ্নোত্তর', 'سؤال وجواب'), tri('Questions from people, published answers.', 'মানুষের প্রশ্ন, প্রকাশিত উত্তর।', 'أسئلة الناس وأجوبة منشورة.'), { pages: ['questions'], phase: 2 }),
    ],
  },
  {
    id: 'community', icon: 'HandHeart', phase: 2,
    name: tri('Community work', 'সমাজসেবা', 'العمل الخيري'),
    what: tri('Campaigns, donations, volunteers and impact reports (iftar, qurbani, winter clothes, relief).', 'কর্মসূচি, অনুদান, স্বেচ্ছাসেবক ও হিসাব (ইফতার, কোরবানি, শীতবস্ত্র, ত্রাণ)।', 'الحملات والتبرعات والمتطوعون وتقارير الأثر (إفطار، أضاحي، ملابس شتوية، إغاثة).'),
    parts: [
      p('campaigns', tri('Campaigns', 'কর্মসূচি', 'الحملات'), tri('Ongoing and past campaigns with their story and goal.', 'চলমান ও সম্পন্ন কর্মসূচি, গল্প ও লক্ষ্যসহ।', 'الحملات الجارية والسابقة بقصتها وهدفها.'), { pages: ['campaigns'], required: true, phase: 2 }),
      p('donations', tri('Donations', 'অনুদান', 'التبرعات'), tri('Donations checked by you, with a thank-you receipt.', 'আপনার যাচাই করা অনুদান, ধন্যবাদ রসিদসহ।', 'تبرعات تتحقق منها مع إيصال شكر.'), { pages: ['donations'], phase: 2 }),
      p('zakat', tri('Separate zakat fund', 'যাকাতের আলাদা হিসাব', 'صندوق زكاة منفصل'), tri('Zakat kept apart from sadaqah and general gifts.', 'যাকাত সাদাকা ও সাধারণ অনুদান থেকে আলাদা।', 'الزكاة منفصلة عن الصدقة والتبرعات العامة.'), { needs: ['community.donations'], phase: 2 }),
      p('donor-list', tri('Public donor list', 'দাতাদের তালিকা', 'قائمة المتبرعين'), tri('Donors who agree are shown on the website.', 'সম্মতি দেওয়া দাতাদের ওয়েবসাইটে দেখানো।', 'عرض المتبرعين الموافقين في الموقع.'), { needs: ['community.donations'], phase: 2 }),
      p('volunteers', tri('Volunteers', 'স্বেচ্ছাসেবক', 'المتطوعون'), tri('Sign-ups for events and their tasks.', 'অনুষ্ঠানের নিবন্ধন ও কাজ ভাগ।', 'التسجيل في الفعاليات ومهامهم.'), { pages: ['volunteers'], phase: 2 }),
      p('reports', tri('Impact reports', 'হিসাব ও প্রভাব', 'تقارير الأثر'), tri('Collected, spent, people helped, photos.', 'কত এল, কত খরচ, কতজন উপকৃত, ছবি।', 'المجموع والمصروف والمستفيدون والصور.'), { pages: ['impact'], phase: 2 }),
      p('home', tri('Home page section', 'হোম পেজের অংশ', 'قسم الصفحة الرئيسية'), tri('Ongoing campaigns and totals on the home page.', 'হোম পেজে চলমান কর্মসূচি ও মোট প্রভাব।', 'الحملات الجارية والإجمالي في الرئيسية.'), { phase: 2 }),
    ],
  },
  {
    id: 'store', icon: 'ShoppingBag',
    name: tri('Store', 'স্টোর', 'المتجر'),
    what: tri('Price list of services and products, and online orders.', 'সেবা ও পণ্যের মূল্য তালিকা এবং অনলাইন অর্ডার।', 'قائمة أسعار الخدمات والمنتجات والطلبات الإلكترونية.'),
    parts: [
      p('catalog', tri('Catalog & categories', 'মূল্য তালিকা ও ক্যাটাগরি', 'الكتالوج والفئات'), tri('Services, physical and digital products with prices.', 'সেবা, ভৌত ও ডিজিটাল পণ্য, দামসহ।', 'الخدمات والمنتجات المادية والرقمية بأسعارها.'), { required: true, pages: ['catalog'] }),
      p('orders', tri('Orders', 'অর্ডার', 'الطلبات'), tri('Orders from the online shop.', 'অনলাইন দোকানের অর্ডার।', 'طلبات المتجر الإلكتروني.'), { pages: ['orders'], phase: 2 }),
      p('physical', tri('Physical products', 'ভৌত পণ্য', 'منتجات مادية'), tri('Devices and items you deliver.', 'যন্ত্র ও জিনিস যা আপনি পৌঁছে দেন।', 'أجهزة وأغراض تُسلَّم.')),
      p('digital', tri('Digital products', 'ডিজিটাল পণ্য', 'منتجات رقمية'), tri('PDFs, e-books and files.', 'PDF, ই-বুক ও ফাইল।', 'ملفات PDF وكتب إلكترونية وملفات.')),
      p('courses', tri('Online courses', 'অনলাইন কোর্স', 'دورات إلكترونية'), tri('Courses sold online.', 'অনলাইনে বিক্রির কোর্স।', 'دورات تُباع عبر الإنترنت.'), { pages: ['courses'], phase: 3 }),
      p('delivery', tri('Delivery', 'ডেলিভারি', 'التوصيل'), tri('Delivery charges and areas.', 'ডেলিভারি খরচ ও এলাকা।', 'رسوم التوصيل والمناطق.'), { needs: ['store.physical'], phase: 2 }),
      p('downloads', tri('Secure downloads', 'নিরাপদ ডাউনলোড', 'تنزيل آمن'), tri('Download links after payment.', 'পেমেন্টের পর ডাউনলোড লিংক।', 'روابط التنزيل بعد الدفع.'), { needs: ['store.digital'], phase: 2 }),
    ],
  },
  {
    id: 'team', icon: 'UsersRound',
    name: tri('Team', 'টিম', 'الفريق'),
    what: tri('Assistants, staff and helpers: their work and their pay.', 'সহযোগী, স্টাফ ও সহকারী: তাঁদের কাজ ও বিনিময়।', 'المساعدون والموظفون: أعمالهم وأجورهم.'),
    parts: [
      p('members', tri('Team members', 'টিমের সদস্য', 'أعضاء الفريق'), tri('People who work with you and their roles.', 'যাঁরা আপনার সাথে কাজ করেন ও তাঁদের দায়িত্ব।', 'من يعمل معك وأدوارهم.'), { required: true, pages: ['team'] }),
      p('assignments', tri('Assignments', 'কাজ ভাগ', 'المهام'), tri('Who does which job, class or event.', 'কে কোন কাজ, ক্লাস বা অনুষ্ঠান করবেন।', 'من يقوم بأي عمل أو حصة أو فعالية.'), { pages: ['assignments'] }),
      p('pay', tri('Pay & payouts', 'বিনিময় ও পরিশোধ', 'الأجور والمدفوعات'), tri('Agreements, monthly dues and payouts.', 'চুক্তি, মাসিক পাওনা ও পরিশোধ।', 'الاتفاقات والمستحقات الشهرية والدفعات.'), { pages: ['payouts'] }),
      p('website', tri('"My team" on the website', 'ওয়েবসাইটে "আমার টিম"', '"فريقي" في الموقع'), tri('Show chosen members on the website.', 'বাছাই করা সদস্যদের ওয়েবসাইটে দেখানো।', 'عرض أعضاء مختارين في الموقع.')),
      p('logins', tri('Staff logins', 'স্টাফ লগইন', 'دخول الموظفين'), tri('Members sign in and see only their own work.', 'সদস্যরা লগইন করে শুধু নিজের কাজ দেখবেন।', 'يدخل الأعضاء ويرون أعمالهم فقط.'), { pages: ['users'], phase: 3 }),
    ],
  },
  {
    id: 'portfolio', icon: 'LayoutTemplate',
    name: tri('Portfolio', 'পোর্টফোলিও', 'معرض الأعمال'),
    what: tri('Projects, services, skills and the rest of your story.', 'প্রজেক্ট, সেবা, দক্ষতা ও আপনার পরিচয়ের বাকি অংশ।', 'المشاريع والخدمات والمهارات وبقية قصتك.'),
    parts: [
      p('projects', tri('Projects', 'প্রজেক্ট', 'المشاريع'), tri('Work you have done.', 'আপনার করা কাজ।', 'الأعمال التي أنجزتها.'), { pages: ['projects'] }),
      p('services-showcase', tri('Services showcase', 'সেবার পরিচিতি', 'عرض الخدمات'), tri('The services section of the website.', 'ওয়েবসাইটের সেবা অংশ।', 'قسم الخدمات في الموقع.'), { pages: ['services'] }),
      p('journey', tri('Journey & skills', 'অভিজ্ঞতা ও দক্ষতা', 'المسيرة والمهارات'), tri('Current focus, timeline and skills.', 'বর্তমান কাজ, সময়রেখা ও দক্ষতা।', 'التركيز الحالي والمسيرة والمهارات.'), { pages: ['journey'] }),
      p('platforms', tri('Platforms', 'প্ল্যাটফর্ম', 'المنصات'), tri('Platforms and workflows you use.', 'যে প্ল্যাটফর্ম ও ওয়ার্কফ্লো ব্যবহার করেন।', 'المنصات وسير العمل التي تستخدمها.'), { pages: ['platforms'] }),
      p('automations', tri('Automations', 'অটোমেশন', 'الأتمتة'), tri('The AI automation showcase.', 'এআই অটোমেশনের পরিচিতি।', 'عرض أتمتة الذكاء الاصطناعي.'), { pages: ['automations'] }),
      p('faq', tri('FAQ', 'প্রশ্নোত্তর (FAQ)', 'الأسئلة الشائعة'), tri('Frequently asked questions.', 'সাধারণ প্রশ্ন ও উত্তর।', 'الأسئلة المتكررة.'), { pages: ['faq'] }),
      p('cv', tri('CV / resume', 'সিভি / জীবনবৃত্তান্ত', 'السيرة الذاتية'), tri('A link to your CV.', 'আপনার সিভির লিংক।', 'رابط سيرتك الذاتية.')),
    ],
  },
  {
    id: 'marketing', icon: 'Megaphone',
    name: tri('Marketing', 'মার্কেটিং', 'التسويق'),
    what: tri('Blog, media, pages, landing pages, promo codes and offers.', 'ব্লগ, মিডিয়া, পাতা, ক্যাম্পেইন পাতা, প্রোমো কোড ও অফার।', 'المدونة والوسائط والصفحات وصفحات الهبوط وأكواد الخصم والعروض.'),
    parts: [
      p('blog', tri('Blog', 'ব্লগ', 'المدونة'), tri('Articles, the home page articles and the RSS feed.', 'লেখা, হোম পেজের লেখা ও RSS ফিড।', 'المقالات وقسمها في الرئيسية وموجز RSS.'), { pages: ['blog'] }),
      p('media', tri('Media showcase', 'ভিডিও ও ছবি', 'معرض الوسائط'), tri('Videos and photos by category.', 'ক্যাটাগরি অনুযায়ী ভিডিও ও ছবি।', 'مقاطع وصور حسب الفئة.'), { pages: ['media'] }),
      p('pages', tri('Pages', 'পাতা', 'الصفحات'), tri('Your own pages, their order in the menu.', 'নিজের পাতা ও মেনুতে তাদের ক্রম।', 'صفحاتك الخاصة وترتيبها في القائمة.'), { pages: ['pages'] }),
      p('landing', tri('Landing pages', 'ক্যাম্পেইন পাতা', 'صفحات الهبوط'), tri('Campaign pages for ads and offers.', 'বিজ্ঞাপন ও অফারের পাতা।', 'صفحات الحملات للإعلانات والعروض.'), { pages: ['landing'] }),
      p('promos', tri('Promo codes', 'প্রোমো কোড', 'أكواد الخصم'), tri('Discount codes for bookings, invoices and the store.', 'বুকিং, ইনভয়েস ও স্টোরের ছাড়ের কোড।', 'أكواد خصم للحجوزات والفواتير والمتجر.'), { pages: ['promos'] }),
      p('free-guide', tri('Free guide', 'ফ্রি গাইড', 'الدليل المجاني'), tri('A free PDF offer that collects leads.', 'লিড সংগ্রহের ফ্রি PDF অফার।', 'عرض PDF مجاني لجمع المهتمين.'), { needs: ['services.leads'] }),
      p('newsletter', tri('Newsletter', 'নিউজলেটার', 'النشرة البريدية'), tri('Email updates to subscribers.', 'গ্রাহকদের ইমেইলে আপডেট।', 'تحديثات بالبريد للمشتركين.'), { pages: ['newsletter'], phase: 3 }),
    ],
  },
  {
    id: 'communication', icon: 'MessageCircle',
    name: tri('Communication', 'যোগাযোগ', 'التواصل'),
    what: tri('WhatsApp messages, the WhatsApp button and notifications.', 'হোয়াটসঅ্যাপ বার্তা, হোয়াটসঅ্যাপ বোতাম ও নোটিফিকেশন।', 'رسائل واتساب وزر واتساب والإشعارات.'),
    parts: [
      p('whatsapp-automation', tri('WhatsApp automation', 'হোয়াটসঅ্যাপ অটোমেশন', 'أتمتة واتساب'), tri('Automatic WhatsApp messages.', 'স্বয়ংক্রিয় হোয়াটসঅ্যাপ বার্তা।', 'رسائل واتساب تلقائية.')),
      p('whatsapp-button', tri('WhatsApp button', 'হোয়াটসঅ্যাপ বোতাম', 'زر واتساب'), tri('The floating WhatsApp button on the website.', 'ওয়েবসাইটের ভাসমান হোয়াটসঅ্যাপ বোতাম।', 'زر واتساب العائم في الموقع.')),
      p('notifications', tri('Notifications', 'নোটিফিকেশন', 'الإشعارات'), tri('Which events alert you, and how.', 'কোন ঘটনায় কীভাবে আপনাকে জানাবে।', 'أي الأحداث تُنبّهك وكيف.')),
      p('assistant', tri('Website assistant', 'ওয়েবসাইট সহকারী', 'مساعد الموقع'), tri('An AI chat helper on the website.', 'ওয়েবসাইটে এআই চ্যাট সহকারী।', 'مساعد دردشة بالذكاء الاصطناعي في الموقع.'), { pages: ['chats'], phase: 3 }),
    ],
  },
];

/** Pages every site has (not a module): Dashboard, Calendar, Hero & About, Settings… */
export const CORE_PAGES = ['overview', 'calendar', 'hero', 'settings', 'account', 'search', 'whats-new'];
/** Payments and Reports show when any money part is on. */
export const MONEY_PAGES = ['payments', 'reports'];

export const partKey = (m: FeatureModuleId, part: string) => `${m}.${part}`;
const MODULE_IDS = new Set<string>(FEATURE_MODULES.map(m => m.id));
const PART_IDS = new Set<string>(FEATURE_MODULES.flatMap(m => m.parts.map(x => partKey(m.id, x.id))));
const PART = new Map<string, { m: FeatureModule; part: FeaturePart }>(FEATURE_MODULES.flatMap(m => m.parts.map(part => [partKey(m.id, part.id), { m, part }] as const)));

/** What the site settings carry. */
export type FeatureSettings = { features?: { off?: unknown; v?: unknown } | null; modulesOff?: unknown } | null | undefined;

/** The old module names (before the Modules Store) and what each one switched off. */
const LEGACY_OFF: Record<string, string[]> = {
  bookings: ['tutoring.class-bookings', 'services.service-bookings'],
  teaching: ['tutoring'],
  billing: ['services.quotations', 'services.invoices', 'services.renewals'],
  blog: ['marketing.blog'],
  reviews: ['tutoring.student-reviews', 'services.client-reviews'],
  leads: ['services.leads', 'marketing.free-guide'],
  media: ['marketing.media'],
  landing: ['marketing.landing'],
};

/** Parts that start switched off on a site that has never saved its modules (the owner turns them on). */
export const DEFAULT_OFF = ['team.website'];

/** Module and part ids that are switched off (new setting, else translated from the old one). */
export const featuresOff = (s: FeatureSettings): Set<string> => {
  const f = s?.features as { off?: unknown; v?: unknown } | null | undefined;
  // Saved before phases 2 and 3 were built: their modules and parts stay off until the owner turns them on, so a
  // working site never grows new menus or public pages by itself after a deploy (FEATURES_VERSION).
  const later = Number(f?.v) >= FEATURES_VERSION ? [] : LATER_IDS;
  if (f && Array.isArray(f.off)) return new Set([...later, ...f.off.filter((x): x is string => typeof x === 'string' && (MODULE_IDS.has(x) || PART_IDS.has(x)))]);
  const old = Array.isArray(s?.modulesOff) ? s!.modulesOff : [];
  return new Set([...DEFAULT_OFF, ...later, ...old.flatMap(x => (typeof x === 'string' ? LEGACY_OFF[x] || [] : []))]);
};

/**
 * `settings.features.v`: the Modules Store saves FEATURES_VERSION with its list. A list without it was saved before
 * phases 2 and 3, so the modules and parts of those phases (LATER_IDS) count as off on top of it.
 */
export const FEATURES_VERSION = 3;
export const LATER_IDS: string[] = FEATURE_MODULES.flatMap(m => (m.phase && m.phase > 1
  ? [m.id]
  : m.parts.filter(x => x.phase && x.phase > 1).map(x => partKey(m.id, x.id))));
/** The saved shape of `settings.features` (only known ids; the version is kept only when the Modules Store sent it). */
export const cleanFeatures = (v: unknown): { off: string[]; v?: number } => {
  const f = (v && typeof v === 'object' ? v : {}) as { off?: unknown; v?: unknown };
  return { off: cleanFeaturesOff(f.off), ...(Number(f.v) === FEATURES_VERSION ? { v: FEATURES_VERSION } : {}) };
};

/**
 * Is this module ("tutoring") or part ("tutoring.attendance") on? A part is on when its module is on and it is
 * required or not switched off, and every part it needs is on. Parts of later phases count as off until built.
 */
export const featureOn = (s: FeatureSettings, id: string, off: Set<string> = featuresOff(s), seen = new Set<string>()): boolean => {
  if (MODULE_IDS.has(id)) return !off.has(id);
  const hit = PART.get(id);
  if (!hit || seen.has(id)) return false;
  if (hit.part.phase && hit.part.phase > CURRENT_PHASE) return false;
  if (off.has(hit.m.id)) return false;
  if (!hit.part.required && off.has(id)) return false;
  seen.add(id);
  return (hit.part.needs || []).every(n => featureOn(s, n, off, seen));
};

/** The work phase this code has reached; parts of later phases are listed in the Modules Store but stay off. */
export const CURRENT_PHASE = 3;

/** Parts that go off with this one (they need it), for the "this also switches off …" warning. */
export const dependents = (id: string): string[] => {
  const out = new Set<string>();
  const walk = (x: string) => {
    for (const [k, v] of PART) if ((v.part.needs || []).includes(x) && !out.has(k)) { out.add(k); walk(k); }
  };
  if (MODULE_IDS.has(id)) for (const part of FEATURE_MODULES.find(m => m.id === id)!.parts) walk(partKey(id as FeatureModuleId, part.id));
  else walk(id);
  return [...out];
};

/** Is any money part on (Payments and Reports show)? */
export const moneyOn = (s: FeatureSettings, off: Set<string> = featuresOff(s)) =>
  ['tutoring.fees', 'services.invoices', 'store.orders', 'team.pay', 'community.donations', 'store.courses'].some(x => featureOn(s, x, off));

/** The part a dashboard page belongs to (none for core pages). */
export const featureOfPage = (page: string): string | undefined => {
  for (const [k, v] of PART) if (v.part.pages?.includes(page)) return k;
  return undefined;
};

/** Is this dashboard page shown? */
export const pageOn = (s: FeatureSettings, page: string, off: Set<string> = featuresOff(s)) => {
  if (MONEY_PAGES.includes(page)) return moneyOn(s, off);
  const f = featureOfPage(page);
  return !f || featureOn(s, f, off);
};

/** Only known ids, once each, never a required part (for saving). */
export const cleanFeaturesOff = (v: unknown): string[] =>
  Array.isArray(v) ? [...new Set(v.filter((x): x is string => typeof x === 'string' && (MODULE_IDS.has(x) || (PART_IDS.has(x) && !PART.get(x)!.part.required))))] : [];

/* ------------------------------------------------------------------ identity and presets */

/** Who the site is for: a person (a scholar, a teacher, a freelancer) or an organisation. Words follow it. */
export type Identity = 'person' | 'organization';
export const identityOf = (s: { identity?: unknown } | null | undefined): Identity => (s?.identity === 'organization' ? 'organization' : 'person');

export type PresetId = 'scholar' | 'teacher' | 'service' | 'shop' | 'everything';
export type Preset = { id: PresetId; icon: string; name: Tri; what: Tri; identity: Identity; off: string[] };

export const PRESETS: Preset[] = [
  { id: 'scholar', icon: '🕌', identity: 'person',
    name: tri('Scholar / Alem', 'আলেম / বিশিষ্ট ব্যক্তি', 'عالم / شيخ'),
    what: tri('Books, lectures, events, classes and appointments.', 'বই, আলোচনা, অনুষ্ঠান, ক্লাস ও অ্যাপয়েন্টমেন্ট।', 'الكتب والمحاضرات والفعاليات والحصص والمواعيد.'),
    off: ['services', 'portfolio.platforms', 'portfolio.automations', 'store.physical'] }, // community and team on
  { id: 'teacher', icon: '🎓', identity: 'person',
    name: tri('Teacher / tutor', 'শিক্ষক / টিউটর', 'معلم / مدرس'),
    what: tri('Classes, students, fees, courses and a blog.', 'ক্লাস, শিক্ষার্থী, ফি, কোর্স ও ব্লগ।', 'الحصص والطلاب والرسوم والدورات والمدونة.'),
    off: ['services', 'knowledge', 'community', 'store.physical', 'portfolio.platforms', 'portfolio.automations', 'team.pay'] },
  { id: 'service', icon: '💼', identity: 'organization',
    name: tri('Service business', 'সেবা প্রতিষ্ঠান', 'شركة خدمات'),
    what: tri('Leads, clients, quotations, invoices, jobs and contracts.', 'লিড, ক্লায়েন্ট, কোটেশন, ইনভয়েস, কাজ ও চুক্তি।', 'العملاء المحتملون والعملاء وعروض الأسعار والفواتير والأعمال والعقود.'),
    off: ['tutoring', 'knowledge', 'community'] },
  { id: 'shop', icon: '🛒', identity: 'organization',
    name: tri('Online shop', 'অনলাইন দোকান', 'متجر إلكتروني'),
    what: tri('A product catalog, orders and marketing.', 'পণ্যের তালিকা, অর্ডার ও মার্কেটিং।', 'كتالوج المنتجات والطلبات والتسويق.'),
    off: ['tutoring', 'knowledge', 'community', 'services.service-bookings', 'services.jobs', 'services.amc', 'portfolio', 'team.assignments', 'team.pay'] },
  { id: 'everything', icon: '✨', identity: 'person',
    name: tri('Everything', 'সবকিছু', 'كل شيء'),
    what: tri('Every module (this site).', 'সব মডিউল (এই সাইট)।', 'كل الوحدات (هذا الموقع).'),
    off: [] },
];
