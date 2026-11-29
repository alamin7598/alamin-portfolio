/**
 * Terms and privacy policy text, shared by the page in the app (src/components/LegalPage.tsx) and the
 * server-rendered /terms and /privacy pages and their Markdown versions (api/_lib/agent.ts).
 * Each section: heading [en, bn] and paragraphs [en[], bn[]], plus the Arabic in `ar` (the site's third language).
 */
import { isTrackingId } from './promotions.js';

export type Section = { h: [string, string]; p: [string[], string[]]; ar?: { h: string; p: string[] } };
export type LegalKind = 'terms' | 'privacy';

export const UPDATED = '26 November 2026';
/** The same date for machines (sitemap lastmod of /privacy and /terms). Change it together with UPDATED. */
export const UPDATED_ISO = '2026-11-26';
export const UPDATED_BN = '২৬ নভেম্বর ২০২৬';
export const UPDATED_AR = '26 نوفمبر 2026';

export const TERMS: Section[] = [
  { h: ['About this website', 'এই ওয়েবসাইট সম্পর্কে'], ar: { h: "عن هذا الموقع", p: ["هذا الموقع هو الملف الشخصي والمهني لأعمال الأمين (دكا، بنغلاديش). يعرض أعمالي بصفتي قارئًا للقرآن الكريم ومعلّمًا له، ومختصًا في عمليات تقنية المعلومات والإدارة، ومهندسًا للويب، ويتيح للزوار حجز المواعيد والتواصل معي."] }, p: [
    ['This website is the personal and professional portfolio of Al Amin (Dhaka, Bangladesh). It presents my work as a Quran reciter and instructor, IT & admin operations professional and web engineer, and lets visitors book appointments and contact me.'],
    ['এই ওয়েবসাইটটি আল আমিন (ঢাকা, বাংলাদেশ)-এর ব্যক্তিগত ও পেশাগত পোর্টফোলিও। এখানে কুরআন তিলাওয়াতকারী ও শিক্ষক, আইটি ও অ্যাডমিন অপারেশনস পেশাজীবী এবং ওয়েব ইঞ্জিনিয়ার হিসেবে আমার কাজ তুলে ধরা হয়েছে এবং ভিজিটররা অ্যাপয়েন্টমেন্ট বুক ও যোগাযোগ করতে পারেন।'] ] },
  { h: ['Acceptance of terms', 'শর্ত মেনে নেওয়া'], ar: { h: "قبول الشروط", p: ["باستخدامك هذا الموقع أو حجزك جلسة، فإنك توافق على هذه الشروط. وإن لم توافق عليها، فيُرجى عدم استخدام الموقع أو خدمات الحجز فيه."] }, p: [
    ['By using this website or booking a session you agree to these terms. If you do not agree, please do not use the site or its booking features.'],
    ['এই ওয়েবসাইট ব্যবহার বা সেশন বুক করার মাধ্যমে আপনি এই শর্তাবলি মেনে নিচ্ছেন। সম্মত না হলে অনুগ্রহ করে সাইট বা বুকিং সুবিধা ব্যবহার করবেন না।'] ] },
  { h: ['Appointments & sessions', 'অ্যাপয়েন্টমেন্ট ও সেশন'], ar: { h: "المواعيد والجلسات", p: ["تُحجز الجلسات (مثل دروس القرآن والتجويد، أو الاستشارات، أو النقاشات المتعلقة بتقنية المعلومات والويب) من الأوقات المتاحة المعروضة على الموقع. تُعرض الأوقات بتوقيتك المحلي، وتُحفظ بتوقيت صاحب الموقع (آسيا/دكا).", "يُعدّ الحجز مؤكدًا عند استلامك رسالة التأكيد ورابط الاجتماع. يُرجى إدخال اسم وبريد إلكتروني صحيحين، ورقم هاتف عند طلبه، حتى أتمكن من التواصل معك.", "يمكنك الإلغاء من رابط «إدارة / إلغاء» الوارد في رسالة التأكيد. يُرجى الإلغاء في أقرب وقت ممكن ليُتاح الموعد لغيرك. وقد أُعيد جدولة جلسة أو أُلغيها إذا طرأ أمر لا يمكن تجنّبه، وسأبلغك بذلك في أسرع وقت."] }, p: [
    ['Sessions (for example Quran & Tajweed lessons, consultations or IT/web discussions) are booked from the available time slots shown on the site. Times are shown in your local time and are held in the owner’s timezone (Asia/Dhaka).',
     'A booking is confirmed once you receive the confirmation message and meeting link. Please provide a correct name, email and (where asked) phone number so I can reach you.',
     'You can cancel from the “Manage / cancel” link in your confirmation. Please cancel as early as you can so the slot can be offered to someone else. I may reschedule or cancel a session if something unavoidable comes up, and will tell you as soon as possible.'],
    ['কুরআন ও তাজবীদ শিক্ষা, পরামর্শ বা আইটি/ওয়েব আলোচনার মতো সেশন সাইটে দেখানো খালি সময় থেকে বুক করা যায়। সময় আপনার স্থানীয় সময়ে দেখানো হয় এবং মালিকের টাইমজোন (এশিয়া/ঢাকা) অনুযায়ী সংরক্ষিত থাকে।',
     'নিশ্চিতকরণ বার্তা ও মিটিং লিংক পেলেই বুকিং নিশ্চিত হয়। আপনার সাথে যোগাযোগের জন্য সঠিক নাম, ইমেইল এবং (চাইলে) ফোন নম্বর দিন।',
     'নিশ্চিতকরণ বার্তার “পরিবর্তন / বাতিল” লিংক থেকে বাতিল করতে পারবেন। অন্য কেউ যেন সময়টি পায় সেজন্য যথাসম্ভব আগে জানান। অনিবার্য কারণে আমি সেশন পরিবর্তন বা বাতিল করতে পারি এবং দ্রুত জানাব।'] ] },
  { h: ['Fees & payment', 'ফি ও পেমেন্ট'], ar: { h: "الرسوم والدفع", p: ["الأسعار، حيثما وُجدت، مدرجة في قسمَي الحجز والتعليم وقابلة للتغيير. ويُتفق معي مباشرةً على رسوم الجلسات المدفوعة أو الخطط الشهرية وطريقة دفعها قبل الجلسة (عبر واتساب مثلًا)؛ ولا يعالج هذا الموقع المدفوعات بالبطاقات."] }, p: [
    ['Prices, where shown, are listed in the booking and teaching sections and may change. Fees and the payment method for paid sessions or monthly plans are agreed directly with me (for example over WhatsApp) before the session; this website does not process card payments.'],
    ['যেখানে মূল্য দেখানো আছে তা বুকিং ও শিক্ষাদান সেকশনে পাওয়া যাবে এবং পরিবর্তিত হতে পারে। পেইড সেশন বা মাসিক প্ল্যানের ফি ও পেমেন্ট পদ্ধতি সেশনের আগে সরাসরি (যেমন হোয়াটসঅ্যাপে) ঠিক করা হয়; এই ওয়েবসাইটে কার্ডের পেমেন্ট নেওয়া হয় না।'] ] },
  { h: ['Online meetings', 'অনলাইন মিটিং'], ar: { h: "الاجتماعات عبر الإنترنت", p: ["تُعقد الجلسات عبر خدمات فيديو تابعة لجهات خارجية (Jitsi أو Google Meet أو Zoom)، وتسري شروطها وسياسات الخصوصية الخاصة بها أثناء استخدامك لها. يُرجى عدم تسجيل أي جلسة أو مشاركتها دون موافقة جميع الحاضرين."] }, p: [
    ['Sessions take place on third-party video services (Jitsi, Google Meet or Zoom). Their own terms and privacy policies apply while you use them. Please do not record or share a session without the consent of everyone present.'],
    ['সেশন তৃতীয় পক্ষের ভিডিও সেবায় (জিৎসি, গুগল মিট বা জুম) অনুষ্ঠিত হয়। ব্যবহারের সময় তাদের নিজস্ব শর্ত ও গোপনীয়তা নীতি প্রযোজ্য। উপস্থিত সবার সম্মতি ছাড়া সেশন রেকর্ড বা শেয়ার করবেন না।'] ] },
  { h: ['Religious & educational content', 'ধর্মীয় ও শিক্ষামূলক কনটেন্ট'], ar: { h: "المحتوى الديني والتعليمي", p: ["تُنشر دروس تعليم الصلاة والتلاوات وتسجيلات الدروس بغرض التعلّم والتدبّر، ولا تُغني عن فتوى عالمٍ محليٍّ مؤهَّل في المسائل الشخصية المحددة. أحرص على الدقة قدر استطاعتي، فإن لاحظت خطأً فيُرجى إبلاغي."] }, p: [
    ['Salah teaching, recitations and class recordings are shared for learning and reflection. They are not a substitute for a qualified local scholar’s ruling (fatwa) on a specific personal matter. I do my best to be accurate; please tell me if you notice a mistake.'],
    ['নামাজ শিক্ষা, তিলাওয়াত ও ক্লাস রেকর্ডিং শেখা ও চিন্তার জন্য প্রকাশিত। এগুলো ব্যক্তিগত নির্দিষ্ট বিষয়ে যোগ্য স্থানীয় আলেমের ফতোয়ার বিকল্প নয়। নির্ভুল রাখার চেষ্টা করি; কোনো ভুল চোখে পড়লে জানাবেন।'] ] },
  { h: ['Projects, links & third-party content', 'প্রজেক্ট, লিংক ও তৃতীয় পক্ষের কনটেন্ট'], ar: { h: "المشاريع والروابط ومحتوى الجهات الخارجية", p: ["قد تؤدي روابط المشاريع المعروضة إلى مواقع حيّة مملوكة لعملاء أو لجهات خارجية، وتقع ملكيتها ومحتواها وإتاحتها خارج نطاق هذا الموقع. تُضمَّن مقاطع الفيديو من يوتيوب، وقد تنقلك الروابط الخارجية إلى خارج هذا الموقع — ولست مسؤولًا عن محتوى المواقع الأخرى أو ممارساتها."] }, p: [
    ['Featured projects link to live sites that may belong to clients or third parties; their ownership, content and availability are outside this website. Videos are embedded from YouTube and external links may leave this site — I am not responsible for the content or practices of other websites.'],
    ['প্রদর্শিত প্রজেক্টের লিংক ক্লায়েন্ট বা তৃতীয় পক্ষের লাইভ সাইটে যেতে পারে; এগুলোর মালিকানা, কনটেন্ট ও সচলতা এই ওয়েবসাইটের বাইরে। ভিডিও ইউটিউব থেকে এমবেড করা এবং বাইরের লিংক অন্য সাইটে নিয়ে যেতে পারে — অন্য সাইটের কনটেন্ট বা নীতির দায় আমার নয়।'] ] },
  { h: ['Intellectual property', 'মেধাস্বত্ব'], ar: { h: "الملكية الفكرية", p: ["ما لم يُذكر خلاف ذلك، فإن النصوص والتصميم والصور ومقاطع الفيديو والتسجيلات على هذا الموقع من عملي. يُرجى عدم نسخها أو إعادة نشرها أو بيعها دون إذن كتابي. ويبقى نص القرآن الكريم وسائر المواد التابعة لجهات خارجية ملكًا لأصحابها."] }, p: [
    ['Unless stated otherwise, the text, design, photos, videos and recordings on this site are my work. Please do not copy, republish or sell them without written permission. Quran text and other third-party material remain the property of their respective owners.'],
    ['ভিন্নভাবে উল্লেখ না থাকলে এই সাইটের লেখা, ডিজাইন, ছবি, ভিডিও ও রেকর্ডিং আমার নিজস্ব কাজ। লিখিত অনুমতি ছাড়া কপি, পুনঃপ্রকাশ বা বিক্রি করবেন না। কুরআনের পাঠ ও অন্যান্য তৃতীয় পক্ষের উপকরণ সংশ্লিষ্ট মালিকের।'] ] },
  { h: ['Acceptable use', 'গ্রহণযোগ্য ব্যবহার'], ar: { h: "الاستخدام المقبول", p: ["يُرجى عدم إساءة استخدام الموقع: فلا رسائل مزعجة ولا حجوزات وهمية، ولا محاولات لتعطيل الموقع أو إثقاله أو الدخول غير المصرّح به إليه أو إلى منطقة الإدارة، ولا رسائل مسيئة أو مخالفة للقانون. ويحق لي حظر الوصول أو إلغاء الحجوزات المخالفة لهذه القواعد."] }, p: [
    ['Please do not misuse the website: no spam or fake bookings, no attempts to break, overload or gain unauthorised access to the site or its admin area, and no abusive or unlawful messages. I may block access or cancel bookings that break these rules.'],
    ['ওয়েবসাইটের অপব্যবহার করবেন না: স্প্যাম বা ভুয়া বুকিং, সাইট বা অ্যাডমিন এলাকায় অননুমোদিত প্রবেশ/ক্ষতি/অতিরিক্ত চাপ সৃষ্টি, অশালীন বা বেআইনি বার্তা নিষিদ্ধ। নিয়ম ভাঙলে প্রবেশ বন্ধ বা বুকিং বাতিল করতে পারি।'] ] },
  { h: ['Disclaimer & limitation of liability', 'দায় অস্বীকার ও দায়ের সীমা'], ar: { h: "إخلاء المسؤولية وحدودها", p: ["يُقدَّم الموقع ومحتواه «كما هو». أسعى إلى إبقاء المعلومات دقيقة والموقع متاحًا، لكني لا أستطيع ضمان استمرار الخدمة دون انقطاع. وفي الحدود التي يسمح بها القانون، لا أتحمّل المسؤولية عن أي خسارة غير مباشرة أو تبعية تنشأ عن استخدام الموقع أو عن مشكلات تقنية في خدمات الجهات الخارجية."] }, p: [
    ['The website and its content are provided “as is”. I try to keep information accurate and the site available, but I cannot guarantee uninterrupted service. To the extent allowed by law, I am not liable for indirect or consequential loss arising from the use of the website or from technical problems with third-party services.'],
    ['ওয়েবসাইট ও কনটেন্ট “যেমন আছে” ভিত্তিতে দেওয়া। তথ্য সঠিক ও সাইট সচল রাখার চেষ্টা করি, তবে নিরবচ্ছিন্ন সেবার নিশ্চয়তা দিতে পারি না। আইন অনুমোদিত সীমায়, ওয়েবসাইট ব্যবহার বা তৃতীয় পক্ষের সেবার প্রযুক্তিগত সমস্যায় সৃষ্ট পরোক্ষ ক্ষতির দায় আমার নয়।'] ] },
  { h: ['Changes & governing law', 'পরিবর্তন ও প্রযোজ্য আইন'], ar: { h: "التعديلات والقانون الحاكم", p: ["قد أُحدّث هذه الشروط من حين لآخر، ويُبيّن التاريخ المذكور أعلى الصفحة أحدث نسخة منها. وتخضع هذه الشروط لقوانين بنغلاديش."] }, p: [
    ['I may update these terms from time to time; the date at the top shows the latest version. They are governed by the laws of Bangladesh.'],
    ['এই শর্তাবলি সময়ে সময়ে হালনাগাদ হতে পারে; উপরের তারিখ সর্বশেষ সংস্করণ নির্দেশ করে। এগুলো বাংলাদেশের আইন দ্বারা পরিচালিত।'] ] },
];

const PRIVACY_BASE: Section[] = [
  { h: ['Who I am', 'আমি কে'], ar: { h: "من أنا", p: ["يدير هذا الموقعَ الأمين، من دكا في بنغلاديش، وأنا المسؤول عن البيانات الشخصية الموضحة أدناه. ويمكنك التواصل معي عبر بيانات الاتصال في أسفل هذه الصفحة."] }, p: [
    ['This website is run by Al Amin, Dhaka, Bangladesh. I am the person responsible for the personal information described below. You can reach me using the contact details at the bottom of this page.'],
    ['এই ওয়েবসাইট পরিচালনা করেন আল আমিন, ঢাকা, বাংলাদেশ। নিচে বর্ণিত ব্যক্তিগত তথ্যের দায়িত্বে আমি। এই পাতার শেষে দেওয়া যোগাযোগের মাধ্যমে আমাকে পাবেন।'] ] },
  { h: ['What I collect', 'যা সংগ্রহ করি'], ar: { h: "البيانات التي أجمعها", p: ["بيانات الحجز: عند حجزك جلسة، أحفظ اسمك وبريدك الإلكتروني ورقم هاتفك أو واتساب (اختياري)، ونوع الجلسة، والوقت الذي اخترته، ومنطقتك الزمنية، وأي ملاحظة تكتبها، إلى جانب رابط الاجتماع ورمز إدارة خاص.", "الرسائل: إذا تواصلت معي عبر البريد الإلكتروني أو واتساب، أتلقّى ما ترسله وبيانات الاتصال الخاصة بك.", "المراجعات: إذا أرسلت مراجعة عبر رابط المراجعة، أحفظ اسمك والصفة والخدمة اللتين تختارهما وتقييمك ونصك وصورتك إن أضفتها. لا يُنشر شيء قبل موافقتي، وأحذف المراجعات التي لا أنشرها. ويمكنك أن تطلب مني في أي وقت تعديل مراجعة منشورة أو حذفها.", "الدليل المجاني: إذا طلبت دليلًا مجانيًا (PDF)، أحفظ اسمك وبريدك الإلكتروني ورقم واتساب الخاص بك، والدليل الذي طلبته، وتاريخ الطلب. وبموافقتك قد أتواصل معك بشأن هذا الدليل والدروس المتصلة به، ويمكنك أن تطلب مني في أي وقت التوقف عن ذلك وحذف هذه البيانات.", "إحصاءات الزيارات: يحتفظ مزوّد الاستضافة بسجلات الخادم المعتادة (مثل عنوان IP والمتصفح والصفحات المطلوبة) لأغراض الأمان ولضمان استمرار عمل الموقع. وعندما يعمل الموقع على Vercel، تحتسب خدمة Vercel Web Analytics أيضًا مرات مشاهدة الصفحات دون ملفات تعريف الارتباط، ودون التعرّف على هويتك أو تتبّعك عبر المواقع الأخرى، ولا تقدّم لي إلا أرقامًا إجمالية، كعدد الزيارات والصفحات المعروضة والدولة ونوع الجهاز.", "لا شيء غير ذلك: لا تحتوي الصفحات العامة على ملفات تعريف ارتباط إعلانية أو تتبّعية، ويجيب مساعد المحادثة السريع بردود ثابتة مدمجة داخل متصفحك — فلا تُرسَل أسئلتك إلى أي جهة."] }, p: [
    ['Booking details: when you book a session I store your name, email, optional phone/WhatsApp number, the session type, the chosen time, your timezone and any note you write, together with the meeting link and a private management token.',
     'Messages: if you contact me by email or WhatsApp, I receive what you send and your contact details.',
     'Reviews: if you send a review through the review link, I store your name, the role and service you choose, your rating, your text and your photo if you add one. Nothing is published until I approve it, and I delete reviews I do not publish. Ask me any time to change or remove a published review.',
     'Free guide: if you request a free guide (PDF), I store your name, email address and WhatsApp number, the guide you asked for and the date. With your consent I may contact you about that guide and related lessons; ask me any time to stop and to delete these details.',
     'Visit statistics: the hosting provider keeps standard server logs (such as IP address, browser and the pages requested) for security and to keep the site running. When the site runs on Vercel, Vercel Web Analytics also counts page views without cookies, without identifying you and without following you across other websites; it only gives me totals such as visits, pages viewed, country and device type.',
     'Nothing else: the public pages have no advertising or tracking cookies, and the quick-help chat assistant answers from fixed built-in replies inside your browser — your questions are not sent anywhere.'],
    ['বুকিংয়ের তথ্য: সেশন বুক করলে আপনার নাম, ইমেইল, ঐচ্ছিক ফোন/হোয়াটসঅ্যাপ নম্বর, সেশনের ধরন, নির্বাচিত সময়, টাইমজোন, আপনার লেখা নোট, মিটিং লিংক এবং একটি গোপন ম্যানেজমেন্ট টোকেন সংরক্ষণ করি।',
     'বার্তা: ইমেইল বা হোয়াটসঅ্যাপে যোগাযোগ করলে আপনার পাঠানো বার্তা ও যোগাযোগের তথ্য আমি পাই।',
     'রিভিউ: রিভিউ লিংক থেকে রিভিউ পাঠালে আপনার নাম, বেছে নেওয়া পরিচয় ও সার্ভিস, রেটিং, লেখা এবং (দিলে) ছবি সংরক্ষণ করি। আমি অনুমোদন না করা পর্যন্ত কিছুই প্রকাশ হয় না, আর যে রিভিউ প্রকাশ করি না তা মুছে ফেলি। প্রকাশিত রিভিউ পরিবর্তন বা মুছে ফেলতে যেকোনো সময় আমাকে বলুন।',
     'ফ্রি গাইড: ফ্রি গাইড (PDF) চাইলে আপনার নাম, ইমেইল ঠিকানা, হোয়াটসঅ্যাপ নম্বর, কোন গাইড চেয়েছেন এবং তারিখ সংরক্ষণ করি। আপনার সম্মতিতে ওই গাইড ও সংশ্লিষ্ট ক্লাস নিয়ে আপনার সাথে যোগাযোগ করতে পারি; যেকোনো সময় বন্ধ করতে ও এই তথ্য মুছে ফেলতে বলতে পারেন।',
     'ভিজিটের পরিসংখ্যান: নিরাপত্তা ও সাইট সচল রাখার জন্য হোস্টিং সেবাদাতা সাধারণ সার্ভার লগ রাখে (যেমন IP ঠিকানা, ব্রাউজার ও দেখা পাতা)। সাইট Vercel-এ চললে Vercel Web Analytics কুকি ছাড়া পেজ ভিউ গোনে; এটি আপনাকে শনাক্ত করে না এবং অন্য ওয়েবসাইটে আপনাকে অনুসরণ করে না, শুধু মোট সংখ্যা দেখায়, যেমন ভিজিট, দেখা পাতা, দেশ ও ডিভাইসের ধরন।',
     'এর বাইরে কিছু নয়: পাবলিক পাতায় বিজ্ঞাপন বা ট্র্যাকিং কুকি নেই, এবং দ্রুত-সহায়তা চ্যাট সহকারী আপনার ব্রাউজারের ভেতরের নির্ধারিত উত্তর দেয় — আপনার প্রশ্ন কোথাও পাঠানো হয় না।'] ] },
  { h: ['How I use it', 'কীভাবে ব্যবহার করি'], ar: { h: "كيف أستخدم البيانات", p: ["أستخدم بياناتك فقط لإدارة موعدك: لإنشاء الاجتماع، وإرسال رسائل التأكيد عبر البريد الإلكتروني، وتمكينك من إدارة الحجز أو إلغائه، والرد عليك، وكذلك لمتابعتك بشأن الدليل المجاني إن طلبته ووافقت على ذلك. لا أبيع بياناتك، ولا أستخدمها لأغراض تسويقية دون استئذانك."] }, p: [
    ['I use your details only to run your appointment: to create the meeting, send confirmation emails, let you manage or cancel the booking, and to reply to you; and, if you requested a free guide and agreed, to follow up about it. I do not sell your information and do not use it for marketing without asking you.'],
    ['আপনার তথ্য শুধু অ্যাপয়েন্টমেন্ট পরিচালনায় ব্যবহার করি: মিটিং তৈরি, নিশ্চিতকরণ ইমেইল পাঠানো, বুকিং পরিবর্তন/বাতিলের সুযোগ দেওয়া এবং আপনাকে উত্তর দেওয়া; আর ফ্রি গাইড চেয়ে সম্মতি দিলে সে বিষয়ে ফলো-আপ করা। আপনার তথ্য বিক্রি করি না এবং জিজ্ঞাসা ছাড়া মার্কেটিংয়ে ব্যবহার করি না।'] ] },
  { h: ['Services that process data for me', 'যেসব সেবা আমার হয়ে তথ্য প্রক্রিয়া করে'], ar: { h: "الخدمات التي تعالج البيانات نيابةً عني", p: ["أعتمد في تشغيل الموقع على مزوّدين موثوقين، ولا يعالجون البيانات إلا بالقدر الذي تتطلبه خدماتهم:", "• Hostinger — الاستضافة، وشبكة توصيل المحتوى (CDN) الخاصة بها، والتخزين الخاص على خوادمها لمحتوى الموقع والحجوزات وطلبات الأدلة.", "• Vercel — الاستضافة السابقة والتخزين الخاص (Vercel Blob) للنوع نفسه من البيانات إلى حين نقلها إلى Hostinger، وإحصاءات الزيارات دون ملفات تعريف الارتباط (Web Analytics) عندما يعمل الموقع عليها.", "• Jitsi أو Google Meet / Google Calendar أو Zoom — لإنشاء اجتماعك واستضافته.", "• Resend (أو مزوّد بريد إلكتروني مماثل) — لإرسال رسائل التأكيد.", "• يوتيوب (تضمين معزَّز للخصوصية) وGoogle Fonts — لعرض مقاطع الفيديو والخطوط، وقد يتلقّى هؤلاء المزوّدون عنوان IP الخاص بك عند تحميل المحتوى.", "• واتساب — فقط إذا اخترت مراسلتي عبره."] }, p: [
    ['To run the site I rely on trusted providers, which may process data only as needed for their service:',
     '• Hostinger — hosting, its content delivery network (CDN), and private storage on its servers for site content, bookings and guide requests.',
     '• Vercel — earlier hosting and private storage (Vercel Blob) of the same kind of data until it is moved to Hostinger, and cookie-free visit statistics (Web Analytics) when the site runs there.',
     '• Jitsi, Google Meet / Google Calendar or Zoom — to create and host your meeting.',
     '• Resend (or a similar email provider) — to send confirmation emails.',
     '• YouTube (privacy-enhanced embeds) and Google Fonts — to show videos and fonts; these providers may receive your IP address when the content loads.',
     '• WhatsApp — only if you choose to message me there.'],
    ['সাইট চালাতে আমি বিশ্বস্ত সেবাদাতার ওপর নির্ভর করি; তারা শুধু নিজ সেবার প্রয়োজনে তথ্য প্রক্রিয়া করতে পারে:',
     '• Hostinger — হোস্টিং, কনটেন্ট ডেলিভারি নেটওয়ার্ক (CDN) এবং সাইট কনটেন্ট, বুকিং ও গাইড অনুরোধের প্রাইভেট স্টোরেজ (তাদের সার্ভারে)।',
     '• Vercel — Hostinger-এ সরানো পর্যন্ত একই ধরনের তথ্যের আগের হোস্টিং ও প্রাইভেট স্টোরেজ (Vercel Blob), এবং সাইট সেখানে চললে কুকি-ছাড়া ভিজিট পরিসংখ্যান (Web Analytics)।',
     '• জিৎসি, গুগল মিট / গুগল ক্যালেন্ডার বা জুম — আপনার মিটিং তৈরি ও পরিচালনা।',
     '• Resend (বা অনুরূপ ইমেইল সেবা) — নিশ্চিতকরণ ইমেইল পাঠানো।',
     '• ইউটিউব (প্রাইভেসি-বর্ধিত এমবেড) ও গুগল ফন্টস — ভিডিও ও ফন্ট দেখানো; কনটেন্ট লোডের সময় এরা আপনার আইপি ঠিকানা পেতে পারে।',
     '• হোয়াটসঅ্যাপ — শুধু আপনি সেখানে বার্তা পাঠালে।'] ] },
  { h: ['Cookies & local storage', 'কুকি ও লোকাল স্টোরেজ'], ar: { h: "ملفات تعريف الارتباط والتخزين المحلي", p: ["الزوار: لا يضع الموقع ملفات تعريف ارتباط للتتبّع أو الإعلانات. وتبقى اختياراتك للغة والمظهر وحجم الخط في متصفحك فقط، ولا تُرسَل إليّ.", "منطقة المالك: يستخدم تسجيل الدخول إلى لوحة الإدارة ملف تعريف ارتباط آمنًا واحدًا للجلسة من نوع HttpOnly، ولا يُستخدم إلا لإبقاء المالك مسجّلًا للدخول."] }, p: [
    ['Visitors: the site does not set tracking or advertising cookies. Your language, theme and text-size choices live only in your browser and are not sent to me.',
     'Owner area: the admin login uses one secure, HttpOnly session cookie that is used only to keep the owner signed in.'],
    ['ভিজিটর: সাইট ট্র্যাকিং বা বিজ্ঞাপনের কুকি সেট করে না। আপনার ভাষা, থিম ও লেখার আকারের পছন্দ শুধু আপনার ব্রাউজারে থাকে, আমার কাছে পাঠানো হয় না।',
     'মালিকের এলাকা: অ্যাডমিন লগইনে একটি নিরাপদ, HttpOnly সেশন কুকি ব্যবহৃত হয়, যা শুধু মালিককে সাইন-ইন রাখার জন্য।'] ] },
  { h: ['Retention & security', 'সংরক্ষণের সময় ও নিরাপত্তা'], ar: { h: "مدة الاحتفاظ والأمان", p: ["تُحفظ سجلات الحجز ما دامت لازمة لإدارة جلساتك ومتابعتها، ولسجلاتي الأساسية، ويمكنك أن تطلب حذفها في أي وقت. تُخزَّن البيانات في مساحة تخزين خاصة، وتُنقل عبر HTTPS، وتُحمى منطقة الإدارة بكلمة مرور وبحدٍّ لعدد محاولات تسجيل الدخول. لا يوجد نظام آمن تمامًا، لكني أبذل عناية معقولة."] }, p: [
    ['Booking records are kept while they are needed to run and follow up on your sessions, and for my basic records; you can ask me to delete them at any time. Data is stored in private storage, transferred over HTTPS, and the admin area is protected by a password and rate-limited sign-in. No system is perfectly secure, but I take reasonable care.'],
    ['বুকিংয়ের তথ্য আপনার সেশন পরিচালনা, ফলো-আপ ও আমার প্রাথমিক রেকর্ডের জন্য যতদিন দরকার ততদিন রাখা হয়; যেকোনো সময় মুছে ফেলতে বলতে পারেন। তথ্য প্রাইভেট স্টোরেজে থাকে, HTTPS-এ স্থানান্তরিত হয় এবং অ্যাডমিন এলাকা পাসওয়ার্ড ও সীমিত-চেষ্টার সাইন-ইনে সুরক্ষিত। কোনো ব্যবস্থাই পুরোপুরি নিরাপদ নয়, তবে আমি যুক্তিসঙ্গত যত্ন নিই।'] ] },
  { h: ['Your choices', 'আপনার সিদ্ধান্ত'], ar: { h: "خياراتك", p: ["يمكنك أن تطلب الاطلاع على البيانات التي أحتفظ بها عنك أو تصحيحها أو حذفها، أو إلغاء حجز، وذلك بالتواصل معي. كما يمكنك إلغاء أي حجز بنفسك من الرابط الوارد في رسالة التأكيد."] }, p: [
    ['You may ask to see, correct or delete the information I hold about you, or to cancel a booking, by contacting me. You can cancel any booking yourself from the link in your confirmation email.'],
    ['আমার কাছে থাকা আপনার তথ্য দেখতে, সংশোধন বা মুছতে অথবা বুকিং বাতিল করতে চাইলে যোগাযোগ করুন। নিশ্চিতকরণ ইমেইলের লিংক থেকে নিজেই বুকিং বাতিল করতে পারবেন।'] ] },
  { h: ['Children', 'শিশুদের তথ্য'], ar: { h: "الأطفال", p: ["قد تكون دروس القرآن مخصّصة للأطفال. وينبغي أن يتولّى حجزَ الطفل أحدُ والديه أو وليُّ أمره، ويكون مسؤولًا عن البيانات المقدَّمة."] }, p: [
    ['Quran lessons may be for children. Bookings for a child should be made by a parent or guardian, who is responsible for the details provided.'],
    ['কুরআন শিক্ষা শিশুদের জন্যও হতে পারে। শিশুর বুকিং অভিভাবক করবেন এবং দেওয়া তথ্যের দায়িত্ব তাঁর।'] ] },
  { h: ['Changes to this policy', 'এই নীতির পরিবর্তন'], ar: { h: "التعديلات على هذه السياسة", p: ["إذا غيّرتُ طريقة تعاملي مع البيانات، فسأحدّث هذه الصفحة والتاريخ المذكور أعلاه."] }, p: [
    ['If I change how I handle information, I will update this page and the date above.'],
    ['তথ্য পরিচালনার পদ্ধতি বদলালে এই পাতা ও উপরের তারিখ হালনাগাদ করব।'] ] },
];

/** Paragraphs that apply only while Google Analytics 4 is switched on in the dashboard. */
const GA_COLLECT: [string, string, string] = [
  'Google Analytics: to learn which pages are useful, the public pages use Google Analytics 4 (never the owner area). It sets its own cookies (such as _ga) and sends Google the page address, browser, device type and approximate location; Google Analytics 4 does not log or store IP addresses, and I see only totals. You can block it with your browser’s cookie or tracking settings, or with Google’s opt-out add-on (tools.google.com/dlpage/gaoptout).',
  'গুগল অ্যানালিটিক্স: কোন পাতাগুলো কাজে লাগছে বুঝতে পাবলিক পাতায় Google Analytics 4 ব্যবহার করি (মালিকের এলাকায় কখনো নয়)। এটি নিজের কুকি (যেমন _ga) সেট করে এবং গুগলকে পাতার ঠিকানা, ব্রাউজার, ডিভাইসের ধরন ও আনুমানিক অবস্থান পাঠায়; Google Analytics 4 IP ঠিকানা লগ বা সংরক্ষণ করে না, আর আমি শুধু মোট সংখ্যা দেখি। ব্রাউজারের কুকি/ট্র্যাকিং সেটিং বা গুগলের অপ্ট-আউট অ্যাড-অন (tools.google.com/dlpage/gaoptout) দিয়ে এটি বন্ধ রাখতে পারেন।',
  'Google Analytics: لمعرفة الصفحات المفيدة، تستخدم الصفحات العامة Google Analytics 4 (ولا تستخدمه منطقة المالك مطلقًا). وهو يضع ملفات تعريف الارتباط الخاصة به (مثل _ga) ويرسل إلى Google عنوان الصفحة والمتصفح ونوع الجهاز والموقع التقريبي، ولا يسجّل Google Analytics 4 عناوين IP ولا يخزّنها، ولا أرى سوى الأرقام الإجمالية. ويمكنك حظره من إعدادات ملفات تعريف الارتباط أو التتبّع في متصفحك، أو عبر إضافة إلغاء الاشتراك من Google (tools.google.com/dlpage/gaoptout).',
];
const GA_NOTHING_ELSE: [string, string, string] = [
  'Nothing else: the public pages have no advertising cookies, and the quick-help chat assistant answers from fixed built-in replies inside your browser — your questions are not sent anywhere.',
  'এর বাইরে কিছু নয়: পাবলিক পাতায় বিজ্ঞাপনের কুকি নেই, এবং দ্রুত-সহায়তা চ্যাট সহকারী আপনার ব্রাউজারের ভেতরের নির্ধারিত উত্তর দেয় — আপনার প্রশ্ন কোথাও পাঠানো হয় না।',
  'لا شيء غير ذلك: لا تحتوي الصفحات العامة على ملفات تعريف ارتباط إعلانية، ويجيب مساعد المحادثة السريع بردود ثابتة مدمجة داخل متصفحك — فلا تُرسَل أسئلتك إلى أي جهة.',
];
const GA_PROVIDER: [string, string, string] = ['• Google (Analytics 4) — visit statistics on the public pages.', '• গুগল (Analytics 4) — পাবলিক পাতার ভিজিট পরিসংখ্যান।', '• Google (Analytics 4) — إحصاءات الزيارات على الصفحات العامة.'];
const GA_COOKIES: [string, string, string] = [
  'Visitors: the site sets no advertising cookies. Google Analytics sets its own cookies only to count visits (see “What I collect”). Your language, theme and text-size choices live only in your browser and are not sent to me.',
  'ভিজিটর: সাইট কোনো বিজ্ঞাপনের কুকি সেট করে না। Google Analytics শুধু ভিজিট গোনার জন্য নিজের কুকি সেট করে (“যা সংগ্রহ করি” দেখুন)। আপনার ভাষা, থিম ও লেখার আকারের পছন্দ শুধু আপনার ব্রাউজারে থাকে, আমার কাছে পাঠানো হয় না।',
  'الزوار: لا يضع الموقع أي ملفات تعريف ارتباط إعلانية، ويضع Google Analytics ملفاته الخاصة لاحتساب الزيارات فقط (راجع «البيانات التي أجمعها»). وتبقى اختياراتك للغة والمظهر وحجم الخط في متصفحك فقط، ولا تُرسَل إليّ.',
];

/** Other tags from Settings → Integrations → Tracking: what each one is, per language (en, bn, ar). */
type Tags = { gtm?: boolean; clarity?: boolean; pixel?: boolean; ads?: boolean };
const TAG_TEXT: Record<keyof Tags, [string, string, string]> = {
  gtm: ['Google Tag Manager loads the measurement tags listed here; it stores nothing about you itself.', 'Google Tag Manager এখানে লেখা পরিমাপের ট্যাগগুলো লোড করে; নিজে আপনার কোনো তথ্য রাখে না।', 'يحمّل Google Tag Manager وسوم القياس المذكورة هنا، ولا يحفظ هو نفسه أي بيانات عنك.'],
  clarity: ['Microsoft Clarity records how pages are used (clicks, scrolling, anonymised session replays) so I can fix confusing parts; text you type in forms is masked.', 'Microsoft Clarity পাতা কীভাবে ব্যবহার হয় (ক্লিক, স্ক্রল, পরিচয়হীন সেশন রিপ্লে) রেকর্ড করে, যাতে অস্পষ্ট অংশ ঠিক করতে পারি; ফর্মে লেখা তথ্য ঢাকা থাকে।', 'يسجّل Microsoft Clarity طريقة استخدام الصفحات (النقرات والتمرير وإعادة عرض الجلسات بلا هوية) لأصلح الأجزاء المربكة، مع إخفاء ما تكتبه في النماذج.'],
  pixel: ['Meta Pixel tells Meta (Facebook, Instagram) that a visit, booking or guide request came from an ad, so I can measure my ads. Meta sets its own cookies (such as _fbp).', 'Meta Pixel মেটাকে (Facebook, Instagram) জানায় কোনো ভিজিট, বুকিং বা গাইডের অনুরোধ বিজ্ঞাপন থেকে এসেছে কি না, যাতে বিজ্ঞাপনের ফল মাপতে পারি। মেটা নিজের কুকি (যেমন _fbp) সেট করে।', 'يُعلم Meta Pixel شركة Meta (فيسبوك وإنستغرام) بأن الزيارة أو الحجز أو طلب الدليل جاء من إعلان، لأقيس نتائج إعلاناتي، وتضع Meta ملفات تعريف ارتباط خاصة بها (مثل _fbp).'],
  ads: ['Google Ads conversion tracking counts bookings that came from my Google ads. Google sets its own cookies.', 'Google Ads কনভার্শন ট্র্যাকিং আমার গুগল বিজ্ঞাপন থেকে আসা বুকিং গোনে। গুগল নিজের কুকি সেট করে।', 'يحتسب تتبّع تحويلات Google Ads الحجوزات القادمة من إعلاناتي على Google، وتضع Google ملفات تعريف ارتباط خاصة بها.'],
};
const TAG_PROVIDER: Record<keyof Tags, [string, string, string]> = {
  gtm: ['• Google (Tag Manager) — loads the measurement tags.', '• গুগল (Tag Manager) — পরিমাপের ট্যাগ লোড করে।', '• Google (Tag Manager) — تحميل وسوم القياس.'],
  clarity: ['• Microsoft (Clarity) — how the public pages are used.', '• মাইক্রোসফট (Clarity) — পাবলিক পাতা কীভাবে ব্যবহার হয়।', '• Microsoft (Clarity) — طريقة استخدام الصفحات العامة.'],
  pixel: ['• Meta (Pixel) — measuring my Facebook and Instagram ads.', '• মেটা (Pixel) — Facebook ও Instagram বিজ্ঞাপনের ফল মাপা।', '• Meta (Pixel) — قياس إعلاناتي على فيسبوك وإنستغرام.'],
  ads: ['• Google (Ads) — measuring my Google ads.', '• গুগল (Ads) — গুগল বিজ্ঞাপনের ফল মাপা।', '• Google (Ads) — قياس إعلاناتي على Google.'],
};
const ADS_NOTHING_ELSE: [string, string, string] = [
  'Nothing else: the advertising tags above are not loaded when your browser sends “Do not sell or share” (Global Privacy Control), and the quick-help chat assistant answers from fixed built-in replies inside your browser — your questions are not sent anywhere.',
  'এর বাইরে কিছু নয়: আপনার ব্রাউজার “Do not sell or share” (Global Privacy Control) পাঠালে ওপরের বিজ্ঞাপনের ট্যাগগুলো লোড হয় না, আর দ্রুত-সহায়তা চ্যাট সহকারী আপনার ব্রাউজারের ভেতরের নির্ধারিত উত্তর দেয় — আপনার প্রশ্ন কোথাও পাঠানো হয় না।',
  'لا شيء غير ذلك: لا تُحمَّل وسوم الإعلانات المذكورة أعلاه إذا أرسل متصفحك إشارة «عدم البيع أو المشاركة» (Global Privacy Control)، ويجيب مساعد المحادثة السريع بردود ثابتة مدمجة داخل متصفحك — فلا تُرسَل أسئلتك إلى أي جهة.',
];
const ADS_COOKIES: [string, string, string] = [
  'Visitors: the measurement and advertising tags listed in “What I collect” set their own cookies; browsers that send Global Privacy Control get no advertising tags. Your language, theme and text-size choices live only in your browser and are not sent to me.',
  'ভিজিটর: “যা সংগ্রহ করি” অংশে লেখা পরিমাপ ও বিজ্ঞাপনের ট্যাগগুলো নিজের কুকি সেট করে; Global Privacy Control পাঠানো ব্রাউজারে বিজ্ঞাপনের ট্যাগ লোড হয় না। আপনার ভাষা, থিম ও লেখার আকারের পছন্দ শুধু আপনার ব্রাউজারে থাকে, আমার কাছে পাঠানো হয় না।',
  'الزوار: تضع وسوم القياس والإعلانات المذكورة في «البيانات التي أجمعها» ملفات تعريف ارتباط خاصة بها، ولا تُحمَّل وسوم الإعلانات في المتصفحات التي ترسل Global Privacy Control. وتبقى اختياراتك للغة والمظهر وحجم الخط في متصفحك فقط، ولا تُرسَل إليّ.',
];
const TAG_ORDER: (keyof Tags)[] = ['gtm', 'clarity', 'pixel', 'ads'];

/** Which measurement tags are on, from the site settings (GA4 in gaId; the others in settings.tracking). */
export const privacyOpts = (s: { gaId?: string; tracking?: Record<string, string> } | null | undefined) => {
  const tr = s?.tracking || {};
  return { ga: isGaId(s?.gaId), tags: { gtm: isTrackingId('gtm', tr.gtm), clarity: isTrackingId('clarity', tr.clarity), pixel: isTrackingId('metaPixel', tr.metaPixel), ads: isTrackingId('googleAds', tr.googleAds) } };
};

/** The privacy policy as it applies right now: with or without Google Analytics and the other measurement tags. */
export const privacySections = (opts: { ga?: boolean; tags?: Tags } = {}): Section[] => {
  const tags = TAG_ORDER.filter(k => opts.tags?.[k]);
  if (!opts.ga && !tags.length) return PRIVACY_BASE;
  const adsOn = !!(opts.tags?.pixel || opts.tags?.ads);
  const col = (i: 0 | 1 | 2) => [...(opts.ga ? [GA_COLLECT[i]] : []), ...tags.map(k => TAG_TEXT[k][i])];
  const prov = (i: 0 | 1 | 2) => [...(opts.ga ? [GA_PROVIDER[i]] : []), ...tags.map(k => TAG_PROVIDER[k][i])];
  const nothing = (i: 0 | 1 | 2) => (adsOn ? ADS_NOTHING_ELSE[i] : GA_NOTHING_ELSE[i]);
  const cookies = (i: 0 | 1 | 2) => (adsOn || tags.length ? ADS_COOKIES[i] : GA_COOKIES[i]);
  return PRIVACY_BASE.map(sec => {
    const [en, bn] = sec.p;
    if (sec.h[0] === 'What I collect') {
      // "Nothing else" is the last line of each language; with tracking on it no longer says there are no tracking cookies.
      const fix = (arr: string[], i: 0 | 1 | 2) => [...arr.slice(0, -1), ...col(i), nothing(i)];
      return { ...sec, p: [fix(en, 0), fix(bn, 1)], ar: sec.ar && { h: sec.ar.h, p: fix(sec.ar.p, 2) } };
    }
    if (sec.h[0] === 'Services that process data for me') {
      const at = en.findIndex(x => x.includes('WhatsApp'));
      const ins = (arr: string[], v: string[]) => (at < 0 ? [...arr, ...v] : [...arr.slice(0, at), ...v, ...arr.slice(at)]);
      return { ...sec, p: [ins(en, prov(0)), ins(bn, prov(1))], ar: sec.ar && { h: sec.ar.h, p: ins(sec.ar.p, prov(2)) } };
    }
    if (sec.h[0] === 'Cookies & local storage') {
      return { ...sec, p: [[cookies(0), ...en.slice(1)], [cookies(1), ...bn.slice(1)]], ar: sec.ar && { h: sec.ar.h, p: [cookies(2), ...sec.ar.p.slice(1)] } };
    }
    return sec;
  });
};
export const PRIVACY: Section[] = PRIVACY_BASE;

/** A Google Analytics 4 measurement ID, e.g. G-AB12CD34EF. */
export const isGaId = (v: unknown): v is string => typeof v === 'string' && /^G-[A-Z0-9]{4,16}$/.test(v.trim());

/* ------------------------------------------------------------------ the owner's own text (Settings → Legal pages) */

export type LegalLang = 'en' | 'bn' | 'ar';
export type LegalText = { en: string; bn: string; ar: string };
/** Stored in the site settings as `legal`; an empty language uses the built-in text (above). */
export type LegalSettings = { privacy: LegalText; terms: LegalText; updated?: string };
export const LEGAL_MAX = 40_000;

const cleanText = (v: unknown) => (typeof v === 'string' ? v : '').replace(/\r\n?/g, '\n').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '').slice(0, LEGAL_MAX);
const cleanLang = (v: any): LegalText => ({ en: cleanText(v?.en), bn: cleanText(v?.bn), ar: cleanText(v?.ar) });
export const cleanLegal = (v: any): LegalSettings => {
  const out: LegalSettings = { privacy: cleanLang(v?.privacy), terms: cleanLang(v?.terms) };
  const u = typeof v?.updated === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v.updated) ? v.updated : '';
  return u ? { ...out, updated: u } : out;
};

/** One section of a policy in one language. */
export type LegalBlock = { h: string; p: string[] };

/**
 * The owner's text as sections: a line starting with "## " (or "# ") is a heading, blank lines split paragraphs.
 * Text before the first heading becomes a section with an empty heading.
 */
export const textToBlocks = (text: string): LegalBlock[] => {
  const out: LegalBlock[] = [];
  let cur: LegalBlock | null = null;
  let para: string[] = [];
  const flush = () => {
    if (!para.length) return;
    if (!cur) { cur = { h: '', p: [] }; out.push(cur); }
    cur.p.push(para.join(' '));
    para = [];
  };
  for (const raw of text.split('\n')) {
    const line = raw.trim();
    const h = /^#{1,3}\s+(.+)$/.exec(line);
    if (h) { flush(); cur = { h: h[1].trim(), p: [] }; out.push(cur); continue; }
    if (!line) { flush(); continue; }
    para.push(line);
  }
  flush();
  return out.filter(b => b.h || b.p.length);
};

const builtInBlocks = (sections: Section[], l: LegalLang): LegalBlock[] => sections.map(s => ({
  h: l === 'ar' ? s.ar?.h || s.h[0] : l === 'bn' ? s.h[1] || s.h[0] : s.h[0],
  p: l === 'ar' ? (s.ar?.p?.length ? s.ar.p : s.p[0]) : l === 'bn' ? (s.p[1]?.length ? s.p[1] : s.p[0]) : s.p[0],
}));

/** The owner's own text for this page and language, if any. */
export const customLegal = (s: { legal?: unknown } | null | undefined, kind: LegalKind, l: LegalLang): string => {
  const v = (s?.legal as any)?.[kind]?.[l];
  return typeof v === 'string' ? v.trim() : '';
};

/**
 * The policy as shown on the website, in one language: the owner's own text when written for that language,
 * else the built-in text (the privacy policy follows the measurement tags that are on).
 */
export const legalBlocks = (s: ({ legal?: unknown; gaId?: string; tracking?: Record<string, string> }) | null | undefined, kind: LegalKind, l: LegalLang): LegalBlock[] => {
  const own = customLegal(s, kind, l);
  if (own) return textToBlocks(own);
  return builtInBlocks(kind === 'terms' ? TERMS : privacySections(privacyOpts(s)), l);
};

/** The built-in text as editable text ("## Heading" + paragraphs), to start from in the dashboard. */
export const builtInLegalText = (kind: LegalKind, l: LegalLang, s?: { gaId?: string; tracking?: Record<string, string> } | null) =>
  builtInBlocks(kind === 'terms' ? TERMS : privacySections(privacyOpts(s)), l).map(b => `## ${b.h}\n\n${b.p.join('\n\n')}`).join('\n\n');
