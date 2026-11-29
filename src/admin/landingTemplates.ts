import { blankLanding, type L3, type LandingPage } from '../../shared/landing';

/**
 * Starting points for a new landing page, written for this site's own services (websites, Quran classes, AI automation).
 * Picking one fills the editor with a draft; nothing is published until the owner publishes it.
 * Prices come from the billing catalog's starting prices; the owner changes them per campaign.
 */
type Draft = Omit<LandingPage, 'id' | 'createdAt' | 'updatedAt'>;
const tri = (en: string, bn: string, ar: string): L3 => ({ en, bn, ar });
const lines = (en: string[], bn: string[], ar: string[]) => ({ en, bn, ar });
const inDays = (n: number) => { const d = new Date(Date.now() + n * 86_400_000); d.setHours(23, 59, 0, 0); return d.toISOString(); };

export type LandingTemplate = { id: string; name: L3; about: L3; make: () => Draft };

export const LANDING_TEMPLATES: LandingTemplate[] = [
  {
    id: 'website',
    name: tri('Business website offer', 'বিজনেস ওয়েবসাইট অফার', 'عرض موقع للأعمال'),
    about: tri('A price box with a countdown, what is included and a booking button.', 'কাউন্টডাউনসহ মূল্য, কী কী থাকছে আর বুকিং বাটন।', 'صندوق سعر مع عدّ تنازلي وما يشمله العرض وزر حجز.'),
    make: () => ({
      ...blankLanding(),
      slug: 'website-offer',
      title: tri('Website launch offer', 'ওয়েবসাইট লঞ্চ অফার', 'عرض إطلاق المواقع'),
      headline: tri('A fast, bilingual business website — live in 14 days', 'দ্রুত, দ্বিভাষিক বিজনেস ওয়েবসাইট — ১৪ দিনে লাইভ', 'موقع أعمال سريع بلغتين — جاهز خلال 14 يومًا'),
      subheadline: tri(
        'Designed and built with modern tools and AI-assisted workflows: mobile-friendly, ready for Google, with an admin panel you can use yourself.',
        'আধুনিক টুল ও এআই-সহায়ক ওয়ার্কফ্লোতে ডিজাইন ও তৈরি: মোবাইল-বান্ধব, Google-এর জন্য প্রস্তুত, আর এমন অ্যাডমিন প্যানেল যা আপনি নিজেই চালাতে পারবেন।',
        'تصميم وبناء بأدوات حديثة وسير عمل مدعوم بالذكاء الاصطناعي: متوافق مع الجوال، جاهز لمحرك Google، مع لوحة تحكم تديرها بنفسك.'),
      offer: {
        enabled: true,
        label: tri('Launch offer', 'লঞ্চ অফার', 'عرض الإطلاق'),
        currency: 'BDT', price: 30_000_00, oldPrice: 35_000_00,
        note: tri('One-time, domain and hosting billed separately', 'এককালীন, ডোমেইন ও হোস্টিং আলাদা', 'دفعة واحدة، النطاق والاستضافة بشكل منفصل'),
        deadline: inDays(14),
        included: lines(
          ['Up to 10 pages in Bangla and English', 'Mobile-friendly design and fast loading', 'Admin panel to change text and photos', 'Google-ready: titles, sitemap, structured data', 'WhatsApp and contact buttons', '30 days of free changes after launch'],
          ['বাংলা ও ইংরেজিতে সর্বোচ্চ ১০টি পেজ', 'মোবাইল-বান্ধব ডিজাইন ও দ্রুত লোড', 'লেখা ও ছবি বদলানোর অ্যাডমিন প্যানেল', 'Google-এর জন্য প্রস্তুত: টাইটেল, সাইটম্যাপ, স্ট্রাকচার্ড ডেটা', 'WhatsApp ও যোগাযোগ বাটন', 'লঞ্চের পর ৩০ দিন ফ্রি পরিবর্তন'],
          ['حتى 10 صفحات بالبنغالية والإنجليزية', 'تصميم متوافق مع الجوال وتحميل سريع', 'لوحة تحكم لتعديل النصوص والصور', 'جاهز لـ Google: العناوين وخريطة الموقع والبيانات المنظمة', 'أزرار واتساب والتواصل', '30 يومًا من التعديلات المجانية بعد الإطلاق']),
      },
      sections: [
        { id: 's1', heading: tri('How it works', 'যেভাবে কাজ হয়', 'كيف نعمل'), body: tri(
          '1. **A 30-minute call** — we agree the pages, the look and the content.\n2. **Design in 5 days** — you see the home page and say what to change.\n3. **Build and launch** — the full site goes live, and you get a short video on using the admin panel.',
          '১. **৩০ মিনিটের কল** — পেজ, ডিজাইন আর কনটেন্ট নিয়ে আলোচনা।\n২. **৫ দিনে ডিজাইন** — হোম পেজ দেখে কী বদলাতে হবে জানাবেন।\n৩. **তৈরি ও লঞ্চ** — পুরো সাইট লাইভ হবে, সাথে অ্যাডমিন প্যানেল ব্যবহারের ছোট ভিডিও।',
          '1. **مكالمة 30 دقيقة** — نتفق على الصفحات والشكل والمحتوى.\n2. **التصميم خلال 5 أيام** — ترى الصفحة الرئيسية وتخبرني بما تريد تغييره.\n3. **البناء والإطلاق** — يُنشر الموقع كاملًا مع فيديو قصير عن استخدام لوحة التحكم.') },
        { id: 's2', heading: tri('Who it is for', 'কাদের জন্য', 'لمن هذا العرض'), body: tri(
          'Schools and madrasas, travel and consultancy firms, shops and service businesses that need a clear, trustworthy website — without monthly platform fees.',
          'স্কুল ও মাদরাসা, ট্রাভেল ও কনসালটেন্সি প্রতিষ্ঠান, দোকান ও সার্ভিস ব্যবসা — যাদের মাসিক প্ল্যাটফর্ম ফি ছাড়াই পরিষ্কার, বিশ্বাসযোগ্য একটি ওয়েবসাইট দরকার।',
          'المدارس ودور تحفيظ القرآن، وشركات السفر والاستشارات، والمتاجر وأعمال الخدمات التي تحتاج موقعًا واضحًا موثوقًا — دون رسوم منصة شهرية.') },
      ],
      services: ['web'],
      cta: { kind: 'book', label: tri('Book a free call', 'ফ্রি কল বুক করুন', 'احجز مكالمة مجانية'), bookType: 'web-consultation', waText: tri('', '', ''), showWhatsApp: true },
      faq: [
        { id: 'f1', q: tri('Do I own the website?', 'ওয়েবসাইটের মালিক কি আমি হব?', 'هل أملك الموقع؟'), a: tri('Yes. The domain is registered in your name and you get the admin login and a full backup.', 'হ্যাঁ। ডোমেইন আপনার নামে রেজিস্টার হয়, আর অ্যাডমিন লগইন ও পূর্ণ ব্যাকআপ আপনাকে দেওয়া হয়।', 'نعم. يُسجَّل النطاق باسمك وتحصل على دخول لوحة التحكم ونسخة احتياطية كاملة.') },
        { id: 'f2', q: tri('How do I pay?', 'কীভাবে পেমেন্ট করব?', 'كيف أدفع؟'), a: tri('Half to start and half at launch, by bKash, Nagad or bank transfer.', 'শুরুতে অর্ধেক আর লঞ্চে বাকি অর্ধেক — bKash, Nagad বা ব্যাংক ট্রান্সফারে।', 'النصف عند البدء والنصف عند الإطلاق، عبر bKash أو Nagad أو تحويل بنكي.') },
        { id: 'f3', q: tri('Can you add online booking or payments later?', 'পরে অনলাইন বুকিং বা পেমেন্ট যোগ করা যাবে?', 'هل يمكن إضافة الحجز أو الدفع عبر الإنترنت لاحقًا؟'), a: tri('Yes, the site is built so features can be added when you need them.', 'হ্যাঁ, সাইটটি এমনভাবে তৈরি যে দরকার হলে নতুন ফিচার যোগ করা যায়।', 'نعم، يُبنى الموقع بحيث تُضاف الميزات عند الحاجة.') },
      ],
      seo: {
        title: tri('Business website in 14 days — launch offer | Al Amin', '১৪ দিনে বিজনেস ওয়েবসাইট — লঞ্চ অফার | আল আমিন', 'موقع أعمال خلال 14 يومًا — عرض الإطلاق | الأمين'),
        description: tri('Bilingual, mobile-friendly business website with an admin panel, ready for Google. Launch offer with a fixed price — book a free call.', 'অ্যাডমিন প্যানেলসহ দ্বিভাষিক, মোবাইল-বান্ধব বিজনেস ওয়েবসাইট, Google-এর জন্য প্রস্তুত। নির্দিষ্ট মূল্যের লঞ্চ অফার — ফ্রি কল বুক করুন।', 'موقع أعمال بلغتين متوافق مع الجوال مع لوحة تحكم وجاهز لـ Google. عرض إطلاق بسعر ثابت — احجز مكالمة مجانية.'),
        image: '',
      },
    }),
  },
  {
    id: 'quran',
    name: tri('Quran classes — free trial', 'কুরআন ক্লাস — ফ্রি ট্রায়াল', 'دروس القرآن — حصة تجريبية'),
    about: tri('Monthly plans from the Teaching page and a free trial class.', 'শিক্ষা পেজের মাসিক প্ল্যান আর একটি ফ্রি ট্রায়াল ক্লাস।', 'الخطط الشهرية من صفحة التعليم وحصة تجريبية مجانية.'),
    make: () => ({
      ...blankLanding(),
      slug: 'quran-free-trial',
      title: tri('Online Quran classes', 'অনলাইন কুরআন ক্লাস', 'دروس القرآن عبر الإنترنت'),
      headline: tri('Learn to recite the Quran with Tajweed — from home, with a Hafez', 'ঘরে বসে হাফেজের কাছে তাজবীদসহ কুরআন তিলাওয়াত শিখুন', 'تعلّم تلاوة القرآن بالتجويد — من بيتك مع حافظ'),
      subheadline: tri(
        'Live one-to-one classes for children and adults. Start with a free 30-minute trial class and a simple plan for your level.',
        'শিশু ও বড়দের জন্য লাইভ একক ক্লাস। ৩০ মিনিটের একটি ফ্রি ট্রায়াল ক্লাস আর আপনার স্তর অনুযায়ী সহজ পরিকল্পনা দিয়ে শুরু করুন।',
        'دروس مباشرة فردية للأطفال والكبار. ابدأ بحصة تجريبية مجانية مدتها 30 دقيقة وخطة بسيطة تناسب مستواك.'),
      sections: [
        { id: 's1', heading: tri('What you learn', 'যা শিখবেন', 'ماذا ستتعلم'), body: tri(
          '- Correct pronunciation (Makhraj) and Tajweed rules\n- Fluent reading from the Qaida to the Mushaf\n- Memorising short Surahs, daily Duas and Salah',
          '- সঠিক উচ্চারণ (মাখরাজ) ও তাজবীদের নিয়ম\n- কায়েদা থেকে কুরআন শরীফ সাবলীলভাবে পড়া\n- ছোট সূরা, দৈনন্দিন দোয়া ও নামাজ মুখস্থ',
          '- النطق الصحيح (المخارج) وأحكام التجويد\n- القراءة بطلاقة من القاعدة إلى المصحف\n- حفظ قصار السور والأدعية اليومية والصلاة') },
        { id: 's2', heading: tri('How classes run', 'ক্লাস যেভাবে হয়', 'كيف تسير الدروس'), body: tri(
          'Classes are live on Google Meet or Zoom at a time that suits you. Parents get a short progress note every month.',
          'আপনার সুবিধামতো সময়ে Google Meet বা Zoom-এ লাইভ ক্লাস। অভিভাবকরা প্রতি মাসে ছোট একটি অগ্রগতি নোট পান।',
          'الدروس مباشرة عبر Google Meet أو Zoom في الوقت المناسب لك، ويتلقى أولياء الأمور ملاحظة قصيرة عن التقدم كل شهر.') },
      ],
      services: ['quran'],
      plans: ['silver', 'gold', 'diamond'],
      cta: { kind: 'book', label: tri('Book a free trial class', 'ফ্রি ট্রায়াল ক্লাস বুক করুন', 'احجز حصة تجريبية مجانية'), bookType: 'trial-class', waText: tri('', '', ''), showWhatsApp: true },
      faq: [
        { id: 'f1', q: tri('Is the trial class really free?', 'ট্রায়াল ক্লাস কি সত্যিই ফ্রি?', 'هل الحصة التجريبية مجانية حقًا؟'), a: tri('Yes. There is no payment and no obligation; you decide afterwards.', 'হ্যাঁ। কোনো পেমেন্ট বা বাধ্যবাধকতা নেই; পরে আপনি সিদ্ধান্ত নেবেন।', 'نعم. لا دفع ولا التزام، وتقرر بعدها.') },
        { id: 'f2', q: tri('From what age can children join?', 'কত বছর বয়স থেকে শিশুরা ভর্তি হতে পারে?', 'من أي عمر يمكن للأطفال الانضمام؟'), a: tri('Usually from five years old, once the child can sit for a 30-minute lesson.', 'সাধারণত পাঁচ বছর বয়স থেকে, যখন শিশু ৩০ মিনিটের ক্লাসে বসতে পারে।', 'عادةً من سن الخامسة، عندما يستطيع الطفل الجلوس لدرس مدته 30 دقيقة.') },
      ],
      seo: {
        title: tri('Online Quran & Tajweed classes — free trial | Al Amin', 'অনলাইন কুরআন ও তাজবীদ ক্লাস — ফ্রি ট্রায়াল | আল আমিন', 'دروس القرآن والتجويد عبر الإنترنت — حصة مجانية | الأمين'),
        description: tri('Live one-to-one Quran and Tajweed classes with a Hafez for children and adults. Book a free 30-minute trial class.', 'শিশু ও বড়দের জন্য হাফেজের কাছে লাইভ একক কুরআন ও তাজবীদ ক্লাস। ৩০ মিনিটের ফ্রি ট্রায়াল ক্লাস বুক করুন।', 'دروس فردية مباشرة في القرآن والتجويد مع حافظ للأطفال والكبار. احجز حصة تجريبية مجانية مدتها 30 دقيقة.'),
        image: '',
      },
    }),
  },
  {
    id: 'ai',
    name: tri('AI assistant & automation', 'এআই অ্যাসিস্ট্যান্ট ও অটোমেশন', 'مساعد ذكاء اصطناعي وأتمتة'),
    about: tri('A WhatsApp-first page with an enquiry form for business owners.', 'ব্যবসায়ীদের জন্য WhatsApp-প্রধান পেজ, সাথে যোগাযোগ ফর্ম।', 'صفحة تعتمد على واتساب مع نموذج استفسار لأصحاب الأعمال.'),
    make: () => ({
      ...blankLanding(),
      slug: 'ai-assistant',
      title: tri('AI for your business', 'আপনার ব্যবসার জন্য এআই', 'الذكاء الاصطناعي لعملك'),
      headline: tri('An AI assistant that answers your customers — day and night', 'এমন এআই অ্যাসিস্ট্যান্ট যা দিন-রাত আপনার গ্রাহকদের উত্তর দেয়', 'مساعد ذكاء اصطناعي يجيب عملاءك — ليلًا ونهارًا'),
      subheadline: tri(
        'A custom GPT trained on your own services and prices, plus simple automations for bookings, follow-ups and reports.',
        'আপনার নিজের সার্ভিস ও মূল্য তালিকায় প্রশিক্ষিত কাস্টম GPT, সাথে বুকিং, ফলো-আপ ও রিপোর্টের সহজ অটোমেশন।',
        'نموذج GPT مخصّص مدرَّب على خدماتك وأسعارك، مع أتمتة بسيطة للحجوزات والمتابعة والتقارير.'),
      offer: {
        enabled: true,
        label: tri('Free AI audit', 'ফ্রি এআই অডিট', 'تدقيق ذكاء اصطناعي مجاني'),
        currency: 'BDT', price: 0, oldPrice: 0,
        note: tri('A 30-minute review of where AI saves you time', '৩০ মিনিটে দেখা — কোথায় এআই আপনার সময় বাঁচায়', 'مراجعة لمدة 30 دقيقة لمواضع توفير الوقت بالذكاء الاصطناعي'),
        deadline: '',
        included: lines(
          ['A list of tasks AI can take over', 'A demo assistant built on your own FAQ', 'A clear plan with cost and timeline'],
          ['যেসব কাজ এআই করে দিতে পারে তার তালিকা', 'আপনার নিজের FAQ দিয়ে তৈরি ডেমো অ্যাসিস্ট্যান্ট', 'খরচ ও সময়সহ পরিষ্কার পরিকল্পনা'],
          ['قائمة بالمهام التي يمكن للذكاء الاصطناعي توليها', 'مساعد تجريبي مبني على أسئلتك الشائعة', 'خطة واضحة بالتكلفة والجدول الزمني']),
      },
      services: ['ai'],
      cta: { kind: 'contact', label: tri('Ask for a free audit', 'ফ্রি অডিটের অনুরোধ করুন', 'اطلب تدقيقًا مجانيًا'), bookType: 'ai-automation', waText: tri('', '', ''), showWhatsApp: true },
      faq: [
        { id: 'f1', q: tri('Do I need technical knowledge?', 'কারিগরি জ্ঞান লাগবে কি?', 'هل أحتاج إلى معرفة تقنية؟'), a: tri('No. Everything is set up for you, and you get a short guide in Bangla or English.', 'না। সবকিছু আপনার জন্য সেটআপ করে দেওয়া হয়, সাথে বাংলা বা ইংরেজিতে ছোট গাইড।', 'لا. يُجهَّز كل شيء لك، وتحصل على دليل قصير بالعربية أو الإنجليزية.') },
        { id: 'f2', q: tri('Is my business data safe?', 'আমার ব্যবসার তথ্য কি নিরাপদ?', 'هل بيانات عملي آمنة؟'), a: tri('Your data stays in your own accounts; nothing is shared without your approval.', 'আপনার তথ্য আপনার নিজের অ্যাকাউন্টেই থাকে; অনুমতি ছাড়া কিছুই শেয়ার হয় না।', 'تبقى بياناتك في حساباتك الخاصة، ولا يُشارك شيء دون موافقتك.') },
      ],
      seo: {
        title: tri('AI assistant & automation for small businesses | Al Amin', 'ছোট ব্যবসার জন্য এআই অ্যাসিস্ট্যান্ট ও অটোমেশন | আল আমিন', 'مساعد ذكاء اصطناعي وأتمتة للأعمال الصغيرة | الأمين'),
        description: tri('A custom GPT that answers customers on your behalf, plus automations for bookings and follow-ups. Ask for a free 30-minute AI audit.', 'গ্রাহকদের হয়ে উত্তর দেওয়া কাস্টম GPT, সাথে বুকিং ও ফলো-আপের অটোমেশন। ৩০ মিনিটের ফ্রি এআই অডিটের অনুরোধ করুন।', 'نموذج GPT مخصّص يجيب العملاء نيابةً عنك، مع أتمتة للحجوزات والمتابعة. اطلب تدقيقًا مجانيًا لمدة 30 دقيقة.'),
        image: '',
      },
    }),
  },
];
