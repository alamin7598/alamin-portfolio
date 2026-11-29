/**
 * Public pages of Knowledge, rendered on the server as small self-contained HTML in the site's colours and theme:
 *   /books, /books/<slug>            books the owner wrote, translated or edited (JSON-LD Book)
 *   /lectures, /lectures/<slug>      lecture series and lectures with a privacy-friendly player (VideoObject / AudioObject)
 *   /events                          upcoming then past talks, and the "Invite me" form (Event)
 *   /questions, /questions/<slug>    published answers, search, categories and the "Ask a question" form (QAPage)
 * Each in English, Bangla or Arabic (?lang=, right-to-left in Arabic), one <h1>, hreflang versions, a Markdown twin.
 * Nothing private is shown: no names, phones or emails, except an asker's first name when they agreed.
 */
import { renderMarkdown } from '../../../shared/markdown.js';
import { lookColours, scaleOf, siteLookOf, mix } from '../../../shared/siteLook.js';
import { featureOn } from '../../../shared/features.js';
import { toMarkdown } from '../agent.js';
import {
  K_LANGS, KNOWLEDGE_PAGES, bookPath, categoryName, durationLabel, embedUrl, isoDuration, lecturePath, listPath, publicAsker, questionPath,
  sortInSeries, splitEvents, t3,
  type Book, type BookSummary, type KEvent, type KEventSummary, type KLang, type KnowledgePage, type KnowledgeSettings, type Lecture,
  type LectureSummary, type Question, type QuestionSummary, type Series,
} from '../../../shared/knowledge.js';

export const esc = (s: unknown) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
const jsonLd = (o: unknown) => JSON.stringify(o).replace(/</g, '\\u003c');
const abs = (origin: string, u: string) => (!u ? '' : /^https?:\/\//i.test(u) ? u : origin + (u.startsWith('/') ? u : '/' + u));
const plain = (s: string) => s.replace(/```[\s\S]*?```/g, ' ').replace(/!\[[^\]]*\]\([^)]*\)/g, ' ').replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').replace(/[#*_>`~|]/g, ' ').replace(/\s+/g, ' ').trim();
const clip = (s: string, n: number) => (s.length <= n ? s : `${s.slice(0, n - 1).replace(/\s+\S*$/, '')}…`);
const md = (s: string) => renderMarkdown(s.replace(/^(#{1,4}) /gm, (_, h: string) => `${'#'.repeat(Math.min(6, h.length + 1))} `));
const LOCALE: Record<KLang, string> = { en: 'en-GB', bn: 'bn-BD', ar: 'ar-u-nu-latn' };
const LANG_NAME: Record<KLang, string> = { en: 'English', bn: 'বাংলা', ar: 'العربية' };
const withLang = (path: string, l: KLang) => (l === 'en' ? path : `${path}${path.includes('?') ? '&' : '?'}lang=${l}`);
const ymdLabel = (ymd: string, l: KLang) => { try { return new Intl.DateTimeFormat(LOCALE[l], { dateStyle: 'long', timeZone: 'UTC' }).format(new Date(`${ymd}T12:00:00Z`)); } catch { return ymd; } };
const when = (iso: string, tz: string, l: KLang, o: Intl.DateTimeFormatOptions) => { try { return new Intl.DateTimeFormat(LOCALE[l], { ...o, timeZone: tz }).format(new Date(iso)); } catch { return iso.slice(0, 16).replace('T', ' '); } };

/* ------------------------------------------------------------------ words */

const UI = {
  en: {
    books: 'Books', lectures: 'Lectures & talks', events: 'Events & speaking', questions: 'Questions & answers', home: 'Home', privacy: 'Privacy', skip: 'Skip to content', langs: 'Languages', site: 'Knowledge',
    booksSub: 'Books I have written, translated or edited — with where to buy, read online or download.',
    lecturesSub: 'Lessons and talks in series and on their own, to watch or listen to at your own pace.',
    eventsSub: 'Where I will be speaking next, and the talks I have given. You are welcome to invite me.',
    questionsSub: 'Answers to questions people have asked. You can ask your own question too.',
    author: 'Author', translator: 'Translator', editor: 'Editor', publisher: 'Publisher', year: 'Year', pages: 'Pages', isbn: 'ISBN', language: 'Language',
    buy: 'Buy the book', read: 'Read online', pdf: 'Free PDF', aboutBook: 'About the book', all: 'All', noBooks: 'No books are listed yet.', allBooks: 'All books',
    series: 'Series', seriesN: (n: number) => `${n} ${n === 1 ? 'lecture' : 'lectures'}`, latest: 'Lectures', single: 'Single lectures', noLectures: 'No lectures are published yet.',
    partOf: 'Part of the series', part: 'Part', date: 'Date', place: 'Place', duration: 'Length', topics: 'Topics', notes: 'Notes', listen: 'Listen', watch: 'Watch',
    prev: 'Previous', next: 'Next', allLectures: 'All lectures', inSeries: 'Lectures in this series', video: 'Video', audio: 'Audio', noMedia: 'Recording coming soon.',
    upcoming: 'Upcoming', past: 'Past events', noUpcoming: 'No upcoming events right now.', noPast: 'No past events yet.', online: 'Join online', map: 'Map', cancelled: 'Cancelled', venue: 'Venue', timesIn: 'Times are in',
    invite: 'Invite me', inviteSub: 'For a lecture, a khutbah, a seminar or a programme at your institution. I will get back to you soon.', inviteClosed: 'Invitations are not being taken right now.',
    name: 'Your name', org: 'Organisation / institution', phone: 'Phone / WhatsApp', email: 'Email', prefDate: 'Preferred date', topic: 'Topic', placeF: 'Place (city, venue)', audience: 'Audience size (approx.)', message: 'Message (optional)',
    sendInvite: 'Send the invitation', inviteOk: 'Thank you! Your invitation has reached me. I will contact you soon, in shā’ Allāh.',
    ask: 'Ask a question', askSub: 'Your question goes to me privately. Some answers are published here without your name, unless you agree below.', askClosed: 'New questions are not being taken right now.',
    yourQ: 'Your question', category: 'Category', anyCat: 'Choose (optional)', qLang: 'Language of the question', nameOpt: 'Your name (optional)', emailOpt: 'Email (optional, for a private reply)',
    consent: 'You may show my first name with the published answer.', sendQ: 'Send the question', askOk: 'Thank you! Your question has been received. If it is answered publicly, it will appear on this page.',
    search: 'Search the answers', searchBtn: 'Search', noQuestions: 'No answers are published yet.', noHits: 'Nothing matches your search.', askedBy: 'Asked by', answer: 'Answer', related: 'More questions',
    allQuestions: 'All questions', sending: 'Sending…', fail: 'Something went wrong. Please try again.', required: 'required', notFound: 'Not found', notFoundText: 'This page does not exist or is not public.', min: 'min',
  },
  bn: {
    books: 'বই', lectures: 'আলোচনা ও বয়ান', events: 'অনুষ্ঠান ও দাওয়াত', questions: 'প্রশ্নোত্তর', home: 'হোম', privacy: 'গোপনীয়তা', skip: 'মূল অংশে যান', langs: 'ভাষা', site: 'জ্ঞান ও প্রকাশনা',
    booksSub: 'আমার লেখা, অনুবাদ বা সম্পাদিত বই — কোথায় কিনবেন, অনলাইনে পড়বেন বা ডাউনলোড করবেন।',
    lecturesSub: 'সিরিজ আকারে ও আলাদা আলোচনা — নিজের সুবিধামতো দেখুন বা শুনুন।',
    eventsSub: 'সামনে কোথায় আলোচনা করব, আর আগের আলোচনাগুলো। আপনিও দাওয়াত দিতে পারেন।',
    questionsSub: 'মানুষের করা প্রশ্নের উত্তর। আপনিও প্রশ্ন করতে পারেন।',
    author: 'লেখক', translator: 'অনুবাদক', editor: 'সম্পাদক', publisher: 'প্রকাশনী', year: 'সাল', pages: 'পৃষ্ঠা', isbn: 'ISBN', language: 'ভাষা',
    buy: 'বইটি কিনুন', read: 'অনলাইনে পড়ুন', pdf: 'ফ্রি পিডিএফ', aboutBook: 'বই সম্পর্কে', all: 'সব', noBooks: 'এখনো কোনো বই যোগ করা হয়নি।', allBooks: 'সব বই',
    series: 'সিরিজ', seriesN: (n: number) => `${n}টি আলোচনা`, latest: 'আলোচনা', single: 'একক আলোচনা', noLectures: 'এখনো কোনো আলোচনা প্রকাশিত হয়নি।',
    partOf: 'সিরিজের অংশ', part: 'পর্ব', date: 'তারিখ', place: 'স্থান', duration: 'দৈর্ঘ্য', topics: 'বিষয়', notes: 'নোট', listen: 'শুনুন', watch: 'দেখুন',
    prev: 'আগের', next: 'পরের', allLectures: 'সব আলোচনা', inSeries: 'এই সিরিজের আলোচনা', video: 'ভিডিও', audio: 'অডিও', noMedia: 'রেকর্ডিং শিগগিরই আসছে।',
    upcoming: 'আসন্ন', past: 'আগের অনুষ্ঠান', noUpcoming: 'এই মুহূর্তে কোনো আসন্ন অনুষ্ঠান নেই।', noPast: 'এখনো আগের কোনো অনুষ্ঠান নেই।', online: 'অনলাইনে যোগ দিন', map: 'ম্যাপ', cancelled: 'বাতিল', venue: 'স্থান', timesIn: 'সময় দেখানো হয়েছে',
    invite: 'দাওয়াত দিন', inviteSub: 'আপনার প্রতিষ্ঠানে আলোচনা, খুতবা, সেমিনার বা কোনো অনুষ্ঠানের জন্য। শিগগিরই যোগাযোগ করব।', inviteClosed: 'এই মুহূর্তে দাওয়াত নেওয়া হচ্ছে না।',
    name: 'আপনার নাম', org: 'প্রতিষ্ঠান', phone: 'ফোন / WhatsApp', email: 'ইমেইল', prefDate: 'পছন্দের তারিখ', topic: 'বিষয়', placeF: 'স্থান (শহর, ভেন্যু)', audience: 'আনুমানিক শ্রোতা', message: 'বার্তা (ঐচ্ছিক)',
    sendInvite: 'দাওয়াত পাঠান', inviteOk: 'জাযাকাল্লাহু খাইরান! আপনার দাওয়াত পৌঁছেছে। ইনশাআল্লাহ শিগগিরই যোগাযোগ করব।',
    ask: 'প্রশ্ন করুন', askSub: 'আপনার প্রশ্ন গোপনে আমার কাছে আসবে। কিছু উত্তর এখানে প্রকাশ করা হয় — আপনার নাম ছাড়া, যদি না নিচে সম্মতি দেন।', askClosed: 'এই মুহূর্তে নতুন প্রশ্ন নেওয়া হচ্ছে না।',
    yourQ: 'আপনার প্রশ্ন', category: 'বিভাগ', anyCat: 'বাছাই করুন (ঐচ্ছিক)', qLang: 'প্রশ্নের ভাষা', nameOpt: 'আপনার নাম (ঐচ্ছিক)', emailOpt: 'ইমেইল (ঐচ্ছিক, ব্যক্তিগত উত্তরের জন্য)',
    consent: 'প্রকাশিত উত্তরের সাথে আমার নামের প্রথম অংশ দেখানো যাবে।', sendQ: 'প্রশ্ন পাঠান', askOk: 'জাযাকাল্লাহু খাইরান! আপনার প্রশ্ন পৌঁছেছে। প্রকাশ্যে উত্তর দেওয়া হলে এই পাতায় দেখতে পাবেন।',
    search: 'উত্তর খুঁজুন', searchBtn: 'খুঁজুন', noQuestions: 'এখনো কোনো উত্তর প্রকাশিত হয়নি।', noHits: 'খোঁজার সাথে কিছু মেলেনি।', askedBy: 'প্রশ্ন করেছেন', answer: 'উত্তর', related: 'আরও প্রশ্ন',
    allQuestions: 'সব প্রশ্ন', sending: 'পাঠানো হচ্ছে…', fail: 'কিছু একটা সমস্যা হয়েছে। আবার চেষ্টা করুন।', required: 'আবশ্যক', notFound: 'পাওয়া যায়নি', notFoundText: 'এই পাতাটি নেই বা প্রকাশিত নয়।', min: 'মিনিট',
  },
  ar: {
    books: 'الكتب', lectures: 'المحاضرات والدروس', events: 'الفعاليات والمحاضرات العامة', questions: 'سؤال وجواب', home: 'الرئيسية', privacy: 'الخصوصية', skip: 'انتقل إلى المحتوى', langs: 'اللغات', site: 'المعرفة',
    booksSub: 'كتب ألّفتُها أو ترجمتُها أو حرّرتُها — مع أماكن الشراء والقراءة والتحميل.',
    lecturesSub: 'دروس ومحاضرات في سلاسل ومنفردة، للمشاهدة أو الاستماع في وقتك.',
    eventsSub: 'أين سأُلقي محاضراتي القادمة، والمحاضرات السابقة. ويسعدني أن تدعوني.',
    questionsSub: 'أجوبة عن أسئلة طرحها الناس، ويمكنك أن تسأل أيضًا.',
    author: 'المؤلف', translator: 'المترجم', editor: 'المحرّر', publisher: 'الناشر', year: 'السنة', pages: 'الصفحات', isbn: 'ISBN', language: 'اللغة',
    buy: 'اشترِ الكتاب', read: 'اقرأ عبر الإنترنت', pdf: 'PDF مجاني', aboutBook: 'عن الكتاب', all: 'الكل', noBooks: 'لا توجد كتب بعد.', allBooks: 'كل الكتب',
    series: 'السلاسل', seriesN: (n: number) => `${n} محاضرة`, latest: 'المحاضرات', single: 'محاضرات منفردة', noLectures: 'لم تُنشر محاضرات بعد.',
    partOf: 'جزء من سلسلة', part: 'الجزء', date: 'التاريخ', place: 'المكان', duration: 'المدة', topics: 'الموضوعات', notes: 'ملاحظات', listen: 'استمع', watch: 'شاهد',
    prev: 'السابق', next: 'التالي', allLectures: 'كل المحاضرات', inSeries: 'محاضرات هذه السلسلة', video: 'فيديو', audio: 'صوت', noMedia: 'التسجيل قريبًا.',
    upcoming: 'القادمة', past: 'فعاليات سابقة', noUpcoming: 'لا توجد فعاليات قادمة الآن.', noPast: 'لا توجد فعاليات سابقة بعد.', online: 'انضم عبر الإنترنت', map: 'الخريطة', cancelled: 'أُلغيت', venue: 'المكان', timesIn: 'الأوقات بتوقيت',
    invite: 'ادعُني', inviteSub: 'لمحاضرة أو خطبة أو ندوة أو برنامج في مؤسستك. سأتواصل معك قريبًا.', inviteClosed: 'لا تُستقبل الدعوات حاليًا.',
    name: 'اسمك', org: 'المؤسسة', phone: 'الهاتف / واتساب', email: 'البريد الإلكتروني', prefDate: 'التاريخ المفضّل', topic: 'الموضوع', placeF: 'المكان (المدينة، القاعة)', audience: 'عدد الحضور تقريبًا', message: 'رسالة (اختياري)',
    sendInvite: 'أرسل الدعوة', inviteOk: 'جزاك الله خيرًا! وصلتني دعوتك، وسأتواصل معك قريبًا إن شاء الله.',
    ask: 'اطرح سؤالًا', askSub: 'يصلني سؤالك بشكل خاص. قد تُنشر بعض الأجوبة هنا دون اسمك، إلا إذا وافقت أدناه.', askClosed: 'لا تُستقبل أسئلة جديدة حاليًا.',
    yourQ: 'سؤالك', category: 'التصنيف', anyCat: 'اختر (اختياري)', qLang: 'لغة السؤال', nameOpt: 'اسمك (اختياري)', emailOpt: 'البريد (اختياري، لرد خاص)',
    consent: 'أوافق على إظهار اسمي الأول مع الجواب المنشور.', sendQ: 'أرسل السؤال', askOk: 'جزاك الله خيرًا! وصل سؤالك. إن أُجيب علنًا فسيظهر في هذه الصفحة.',
    search: 'ابحث في الأجوبة', searchBtn: 'بحث', noQuestions: 'لم تُنشر أجوبة بعد.', noHits: 'لا نتائج مطابقة.', askedBy: 'السائل', answer: 'الجواب', related: 'أسئلة أخرى',
    allQuestions: 'كل الأسئلة', sending: 'جارٍ الإرسال…', fail: 'حدث خطأ. حاول مرة أخرى.', required: 'مطلوب', notFound: 'غير موجود', notFoundText: 'هذه الصفحة غير موجودة أو غير منشورة.', min: 'دقيقة',
  },
};
type U = typeof UI.en;
export const ui = (l: KLang): U => UI[l] as U;

/* ------------------------------------------------------------------ the shell */

export type PageCtx = { origin: string; l: KLang; settings: any; name: string; tz: string; ks: KnowledgeSettings };

const fonts = (l: KLang) => {
  const fam = ['Lora:ital,wght@0,500;0,600;0,700;1,500', 'Plus+Jakarta+Sans:wght@400;500;600;700', ...(l === 'bn' ? ['Hind+Siliguri:wght@400;500;600;700'] : []), ...(l === 'ar' ? ['Noto+Naskh+Arabic:wght@400;500;600;700'] : [])];
  return `<link rel="preconnect" href="https://fonts.googleapis.com" /><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin /><link rel="stylesheet" href="https://fonts.googleapis.com/css2?${fam.map(f => `family=${f}`).join('&')}&display=swap" />`;
};

/** Colours from Settings → Site look (main and second colour, light / dark / system theme). */
const themeCss = (settings: any) => {
  const look = siteLookOf(settings).look;
  const { primary, secondary } = lookColours(look);
  const p = scaleOf(primary), s = scaleOf(secondary);
  const light = `--bg:#fbf8f3;--bg2:#f4efe6;--card:#ffffff;--line:#e7e0d3;--ink:#1c1917;--ink2:#44403c;--muted:#78716c;--a:${p[600]};--a2:${s[600]};--aSoft:${p[50]};--aText:${p[700]};--gold:#a16207;--shadow:0 1px 2px rgb(28 25 23/.05),0 12px 32px -18px rgb(28 25 23/.25)`;
  const dark = `--bg:${mix(s[950], '#000000', 0.55)};--bg2:${mix(s[950], '#000000', 0.35)};--card:rgba(255,255,255,.045);--line:rgba(255,255,255,.11);--ink:#fafaf9;--ink2:#e7e5e4;--muted:#a8a29e;--a:${p[400]};--a2:${s[400]};--aSoft:rgba(255,255,255,.06);--aText:${p[300]};--gold:#fbbf24;--shadow:0 12px 40px -20px rgb(0 0 0/.7)`;
  const btn = `--btn:linear-gradient(135deg,${s[600]},${p[600]})`;
  const choice = look.theme;
  return `:root{${light};${btn};color-scheme:light}${choice === 'dark' ? `:root{${dark};color-scheme:dark}` : choice === 'system' ? `@media(prefers-color-scheme:dark){:root{${dark};color-scheme:dark}}` : ''}`;
};

const CSS = `*{box-sizing:border-box}html{overflow-x:hidden;-webkit-text-size-adjust:100%}
body{margin:0;background:var(--bg);color:var(--ink2);font:400 17px/1.75 "Plus Jakarta Sans",system-ui,sans-serif;overflow-x:hidden}
body:lang(bn){font-family:"Hind Siliguri","Plus Jakarta Sans",system-ui,sans-serif}body:lang(ar){font-family:"Noto Naskh Arabic",system-ui,serif;font-size:18px}
h1,h2,h3{font-family:Lora,Georgia,serif;color:var(--ink);line-height:1.2;margin:0;font-weight:600;letter-spacing:-.01em}
body:lang(bn) h1,body:lang(bn) h2,body:lang(bn) h3{font-family:"Hind Siliguri",Lora,serif;font-weight:700}body:lang(ar) h1,body:lang(ar) h2,body:lang(ar) h3{font-family:"Noto Naskh Arabic",serif;font-weight:700;letter-spacing:0}
h1{font-size:clamp(2rem,5vw,3.1rem);margin:.5rem 0 .8rem}h2{font-size:clamp(1.35rem,3vw,1.75rem);margin-bottom:1rem}h3{font-size:1.12rem}
a{color:var(--aText);text-underline-offset:3px}a:hover{color:var(--a)}img{max-width:100%;height:auto}
.wrap{width:min(1120px,100% - 2rem);margin-inline:auto}.narrow{width:min(780px,100% - 2rem);margin-inline:auto}
.skip{position:absolute;inset-inline-start:0;top:0;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}.skip:focus{width:auto;height:auto;clip-path:none;inset-inline-start:1rem;top:1rem;background:#fff;color:#000;padding:.5rem 1rem;z-index:9}
.top{position:sticky;top:0;z-index:5;background:color-mix(in srgb,var(--bg) 88%,transparent);backdrop-filter:blur(12px);border-bottom:1px solid var(--line)}
.top .wrap{display:flex;flex-wrap:wrap;align-items:center;gap:.4rem 1rem;padding:.6rem 0}
.brand{display:flex;align-items:center;gap:.55rem;color:var(--ink);text-decoration:none;font-weight:700;min-width:0}.brand svg{flex:none;color:var(--a)}.brand span{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.nav{display:flex;flex-wrap:wrap;gap:.15rem;order:3;width:100%}.nav a{padding:.3rem .65rem;border-radius:999px;color:var(--muted);text-decoration:none;font-size:.9rem;font-weight:600}.nav a[aria-current]{background:var(--aSoft);color:var(--aText)}
.langs{margin-inline-start:auto;display:flex;gap:.15rem}.langs a{padding:.25rem .55rem;border-radius:999px;color:var(--muted);text-decoration:none;font-size:.82rem}.langs a[aria-current]{background:var(--aSoft);color:var(--aText);font-weight:700}
@media(min-width:900px){.nav{order:2;width:auto}.langs{order:3}}
.hero{padding:3rem 0 1.6rem}.eyebrow{display:inline-flex;align-items:center;gap:.5rem;color:var(--gold);font-size:.78rem;font-weight:700;text-transform:uppercase;letter-spacing:.14em}
body:lang(ar) .eyebrow,body:lang(bn) .eyebrow{letter-spacing:.02em}.sub{font-size:1.12rem;color:var(--muted);max-width:44rem;margin:0}
.orn{display:flex;align-items:center;gap:.8rem;color:var(--gold);margin:2.4rem 0 1.4rem}.orn::before,.orn::after{content:"";flex:1;height:1px;background:linear-gradient(90deg,transparent,var(--line),transparent)}
.card{background:var(--card);border:1px solid var(--line);border-radius:18px;padding:1.4rem;box-shadow:var(--shadow)}
.btn{display:inline-flex;align-items:center;justify-content:center;gap:.5rem;min-height:44px;padding:.65rem 1.25rem;border-radius:12px;border:0;background:var(--btn);color:#fff;font:600 .97rem/1.2 inherit;font-family:inherit;text-decoration:none;cursor:pointer}
.btn:hover{color:#fff;filter:brightness(1.08)}.btn[disabled]{opacity:.6;cursor:wait}.btn.ghost{background:transparent;color:var(--ink);border:1px solid var(--line)}.btn.ghost:hover{border-color:var(--a);color:var(--aText)}
.chips{display:flex;flex-wrap:wrap;gap:.4rem;margin:0 0 1.4rem;padding:0;list-style:none}.chips a{display:inline-block;padding:.3rem .8rem;border-radius:999px;border:1px solid var(--line);color:var(--ink2);text-decoration:none;font-size:.88rem}
.chips a[aria-current]{background:var(--a);border-color:var(--a);color:#fff}.tag{display:inline-block;padding:.12rem .6rem;border-radius:999px;background:var(--aSoft);color:var(--aText);font-size:.78rem;font-weight:700}
.tag.bad{background:rgba(225,29,72,.12);color:#e11d48}.muted{color:var(--muted);font-size:.92rem}
.grid{display:grid;gap:1.3rem;grid-template-columns:repeat(auto-fill,minmax(min(100%,230px),1fr))}.grid.wide{grid-template-columns:repeat(auto-fill,minmax(min(100%,320px),1fr))}
.book{display:flex;flex-direction:column;gap:.7rem;text-decoration:none;color:inherit}.book:hover h3{color:var(--aText)}
.cover{aspect-ratio:2/3;border-radius:6px 14px 14px 6px;overflow:hidden;box-shadow:var(--shadow);border:1px solid var(--line);background:var(--bg2)}.cover img{width:100%;height:100%;object-fit:cover;display:block}
.cover.blank{display:flex;align-items:flex-end;padding:1.1rem;background:linear-gradient(160deg,var(--a2),var(--a));color:#fff;font:600 1.15rem/1.3 Lora,serif;position:relative}
.cover.blank::before{content:"";position:absolute;inset:10px;border:1px solid rgba(255,255,255,.35);border-radius:4px 10px 10px 4px}
.facts{display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:.7rem;margin:1.2rem 0}.fact{padding:.7rem .9rem;border-radius:12px;border:1px solid var(--line);background:var(--card)}
.fact span{display:block;font-size:.72rem;color:var(--muted);text-transform:uppercase;letter-spacing:.08em}.fact b{color:var(--ink);font-weight:600}
.split{display:grid;gap:2rem;grid-template-columns:1fr}@media(min-width:820px){.split{grid-template-columns:300px minmax(0,1fr)}.split.right{grid-template-columns:minmax(0,1fr) 360px}}
.actions{display:flex;flex-wrap:wrap;gap:.6rem;margin:1.2rem 0}.prose{max-width:46rem}.prose h2,.prose h3{margin:1.4rem 0 .6rem}.prose ul,.prose ol{padding-inline-start:1.3rem}
.prose blockquote{margin:1rem 0;padding:.6rem 1rem;border-inline-start:3px solid var(--gold);background:var(--aSoft);border-radius:0 10px 10px 0}.prose img{border-radius:12px}
.embed,.player{position:relative;aspect-ratio:16/9;border-radius:16px;overflow:hidden;background:#000;box-shadow:var(--shadow)}.embed iframe,.player iframe{position:absolute;inset:0;width:100%;height:100%;border:0}
audio{width:100%;margin:.4rem 0}.audio{padding:1.1rem;border-radius:16px;border:1px solid var(--line);background:var(--card)}
.series{display:flex;flex-direction:column;text-decoration:none;color:inherit;overflow:hidden;padding:0}.series img{width:100%;aspect-ratio:16/9;object-fit:cover}.series .in{padding:1.1rem 1.2rem;display:grid;gap:.4rem}.series:hover h3{color:var(--aText)}
.rows{list-style:none;margin:0;padding:0;display:grid;gap:.6rem}.row{display:flex;gap:1rem;align-items:center;padding:.85rem 1rem;border-radius:14px;border:1px solid var(--line);background:var(--card);text-decoration:none;color:inherit}
.row:hover{border-color:var(--a)}.row .n{display:grid;place-items:center;flex:none;width:2.4rem;height:2.4rem;border-radius:10px;background:var(--aSoft);color:var(--aText);font-weight:700}.row .t{min-width:0;flex:1}.row .t b{display:block;color:var(--ink);font-weight:600}.row small{color:var(--muted)}
.ev{display:grid;grid-template-columns:4.6rem minmax(0,1fr);gap:1.1rem;align-items:start}.day{text-align:center;border-radius:14px;border:1px solid var(--line);background:var(--card);padding:.5rem 0}
.day b{display:block;font:700 1.7rem/1 Lora,serif;color:var(--ink)}.day span{font-size:.75rem;text-transform:uppercase;letter-spacing:.08em;color:var(--gold);font-weight:700}
.ev h3{margin-bottom:.3rem}.ev .meta{display:flex;flex-wrap:wrap;gap:.3rem 1rem;font-size:.92rem;color:var(--muted)}.ev details{margin-top:.5rem}.ev summary{cursor:pointer;color:var(--aText);font-weight:600;font-size:.92rem}
.past .ev{opacity:.85}.stack{display:grid;gap:1rem}
form{display:grid;gap:.85rem}.two{display:grid;gap:.85rem;grid-template-columns:1fr}@media(min-width:560px){.two{grid-template-columns:1fr 1fr}}@media(min-width:820px){aside .two{grid-template-columns:1fr}}
label{display:grid;gap:.3rem;font-size:.88rem;color:var(--muted);font-weight:600}input,select,textarea{width:100%;padding:.7rem .85rem;border-radius:11px;border:1px solid var(--line);background:var(--bg);color:var(--ink);font:inherit;font-weight:400}
input:focus,select:focus,textarea:focus{outline:2px solid var(--a);outline-offset:1px}.chk{display:flex;gap:.6rem;align-items:flex-start;font-weight:400}.chk input{width:auto;margin-top:.35rem}
.hp{position:absolute;width:1px;height:1px;opacity:0;overflow:hidden;clip-path:inset(50%);pointer-events:none}
.msg{padding:.85rem 1rem;border-radius:12px;font-size:.95rem}.msg.ok{background:rgba(16,185,129,.12);color:#047857;border:1px solid rgba(16,185,129,.35)}.msg.bad{background:rgba(225,29,72,.1);color:#be123c;border:1px solid rgba(225,29,72,.3)}
.search{display:flex;gap:.5rem;margin:0 0 1rem}.search input{flex:1;min-width:0}.qa{display:block;text-decoration:none;color:inherit}.qa:hover h3{color:var(--aText)}.qa h3{font-size:1.08rem;margin:.3rem 0}
.crumbs{font-size:.88rem;color:var(--muted);margin:1.6rem 0 0}.crumbs a{color:var(--muted)}.pn{display:flex;justify-content:space-between;gap:1rem;flex-wrap:wrap;margin-top:2rem}
footer{border-top:1px solid var(--line);margin-top:4rem;padding:1.6rem 0;color:var(--muted);font-size:.88rem}footer .wrap{display:flex;flex-wrap:wrap;gap:.4rem 1.2rem}footer a{color:var(--muted)}
@media print{.top,footer,form{display:none}}`;

/** An eight-pointed star (khatam), the quiet ornament of these pages. */
const STAR = (size = 18) => `<svg width="${size}" height="${size}" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.4"><path d="M12 2l2.6 4.2L19 4.9l-1.3 4.5L22 12l-4.3 2.6 1.3 4.5-4.4-1.3L12 22l-2.6-4.2L5 19.1l1.3-4.5L2 12l4.3-2.6L5 4.9l4.4 1.3z"/><circle cx="12" cy="12" r="3.2"/></svg>`;
const orn = `<div class="orn" aria-hidden="true">${STAR(16)}</div>`;

/** The pages of this module that are switched on (for the top menu and the footer). */
export const pagesOn = (settings: any) => KNOWLEDGE_PAGES.filter(p => featureOn(settings, p.part)).map(p => p.page);

type HeadOpts = { title: string; desc: string; path: (l: KLang) => string; md?: string; image?: string; noindex?: boolean; ld?: unknown; current?: KnowledgePage; ogType?: string };

const shell = (c: PageCtx, o: HeadOpts, body: string, script = '') => {
  const u = ui(c.l);
  const canonical = c.origin + o.path(c.l);
  const nav = pagesOn(c.settings);
  return `<!doctype html>
<html lang="${c.l}"${c.l === 'ar' ? ' dir="rtl"' : ''}><head><meta charset="utf-8" /><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
<title>${esc(o.title)}</title><meta name="description" content="${esc(o.desc)}" /><meta name="robots" content="${o.noindex ? 'noindex, nofollow' : 'index, follow, max-image-preview:large'}" />
<link rel="canonical" href="${esc(canonical)}" />
${o.noindex ? '' : [...K_LANGS.map(x => `<link rel="alternate" hreflang="${x}" href="${esc(c.origin + o.path(x))}" />`), `<link rel="alternate" hreflang="x-default" href="${esc(c.origin + o.path('en'))}" />`].join('')}
${o.md ? `<link rel="alternate" type="text/markdown" href="${esc(o.md)}" />` : ''}
<link rel="icon" href="/favicon.ico" sizes="any" /><meta property="og:type" content="${o.ogType || 'website'}" /><meta property="og:site_name" content="${esc(c.name)}" /><meta property="og:title" content="${esc(o.title)}" />
<meta property="og:description" content="${esc(o.desc)}" /><meta property="og:url" content="${esc(canonical)}" /><meta property="og:image" content="${esc(o.image || `${c.origin}/og-image.jpg`)}" /><meta name="twitter:card" content="summary_large_image" />
${fonts(c.l)}<style>${themeCss(c.settings)}${CSS.replace(/\n/g, '')}</style>${o.ld ? `<script type="application/ld+json">${jsonLd(o.ld)}</script>` : ''}</head>
<body><a class="skip" href="#main">${esc(u.skip)}</a><header class="top"><div class="wrap">
<a class="brand" href="${c.l === 'en' ? '/' : `/?lang=${c.l}`}">${STAR(22)}<span>${esc(c.name)}</span></a>
${nav.length > 1 || !o.current ? `<nav class="nav" aria-label="${esc(u.site)}">${nav.map(p => `<a href="${esc(listPath(p, c.l))}"${p === o.current ? ' aria-current="page"' : ''}>${esc(u[p])}</a>`).join('')}</nav>` : ''}
<nav class="langs" aria-label="${esc(u.langs)}">${K_LANGS.map(x => `<a href="${esc(o.path(x))}" hreflang="${x}" lang="${x}"${x === c.l ? ' aria-current="page"' : ''}>${esc(LANG_NAME[x])}</a>`).join('')}</nav>
</div></header><main id="main">${body}</main>
<footer><div class="wrap"><span>© ${new Date().getUTCFullYear()} ${esc(c.name)}</span><a href="${c.l === 'en' ? '/' : `/?lang=${c.l}`}">${esc(u.home)}</a>${nav.map(p => `<a href="${esc(listPath(p, c.l))}">${esc(u[p])}</a>`).join('')}<a href="/privacy">${esc(u.privacy)}</a></div></footer>
${script ? `<script>${script}</script>` : ''}</body></html>`;
};

const hero = (eyebrow: string, title: string, sub: string, extra = '') => `<section class="hero wrap"><span class="eyebrow">${STAR(14)} ${esc(eyebrow)}</span><h1>${esc(title)}</h1>${sub ? `<p class="sub">${esc(sub)}</p>` : ''}${extra}</section>`;
const person = (c: PageCtx) => ({ '@type': 'Person', name: c.name, url: `${c.origin}/` });

export const notFoundPage = (c: PageCtx, back: KnowledgePage) => {
  const u = ui(c.l);
  return shell(c, { title: `${u.notFound} | ${c.name}`, desc: u.notFoundText, path: x => listPath(back, x), noindex: true, current: back },
    `${hero(u[back], u.notFound, u.notFoundText, `<p style="margin-top:1.4rem"><a class="btn" href="${esc(listPath(back, c.l))}">${esc(u[back])}</a></p>`)}`);
};

/* ------------------------------------------------------------------ books */

const roleLabel = (u: U, r: Book['role']) => (r === 'translator' ? u.translator : r === 'editor' ? u.editor : u.author);
const coverOf = (b: Pick<Book, 'cover' | 'title'>, l: KLang, eager = false) => (b.cover
  ? `<div class="cover"><img src="${esc(b.cover)}" alt="${esc(t3(b.title, l))}" width="400" height="600" ${eager ? 'fetchpriority="high"' : 'loading="lazy"'} /></div>`
  : `<div class="cover blank" aria-hidden="true"><span style="position:relative">${esc(t3(b.title, l))}</span></div>`);

export const renderBooks = (c: PageCtx, list: BookSummary[], category: string) => {
  const u = ui(c.l);
  const cats = [...new Set(list.flatMap(b => b.categories))].slice(0, 20);
  const shown = category ? list.filter(b => b.categories.includes(category)) : list;
  const path = (x: KLang) => withLang(category ? `/books?category=${encodeURIComponent(category)}` : '/books', x);
  const ld = { '@context': 'https://schema.org', '@type': 'ItemList', name: u.books, itemListElement: shown.map((b, i) => ({ '@type': 'ListItem', position: i + 1, url: `${c.origin}${bookPath(b.slug)}`, name: t3(b.title) })) };
  const body = `${hero(c.name, u.books, t3(c.ks.intro.books, c.l) || u.booksSub)}<div class="wrap">
${cats.length > 1 ? `<ul class="chips"><li><a href="${esc(withLang('/books', c.l))}"${!category ? ' aria-current="page"' : ''}>${esc(u.all)}</a></li>${cats.map(x => `<li><a href="${esc(withLang(`/books?category=${encodeURIComponent(x)}`, c.l))}"${x === category ? ' aria-current="page"' : ''}>${esc(x)}</a></li>`).join('')}</ul>` : ''}
${shown.length ? `<div class="grid">${shown.map(b => `<a class="book" href="${esc(bookPath(b.slug, c.l))}">${coverOf(b, c.l)}<div><span class="tag">${esc(roleLabel(u, b.role))}</span><h3 style="margin:.45rem 0 .2rem">${esc(t3(b.title, c.l))}</h3>${t3(b.subtitle, c.l) ? `<div class="muted">${esc(t3(b.subtitle, c.l))}</div>` : ''}<div class="muted">${esc([b.publisher, b.year || ''].filter(Boolean).join(' · '))}</div></div></a>`).join('')}</div>`
    : `<div class="card"><p style="margin:0">${esc(u.noBooks)}</p></div>`}</div>`;
  return shell(c, { title: `${u.books} | ${c.name}`, desc: t3(c.ks.intro.books, c.l) || u.booksSub, path, md: `${c.origin}/books.md`, ld, current: 'books', noindex: !!category && !cats.includes(category) }, body);
};

export const bookJsonLd = (b: Book, c: PageCtx) => {
  const who = person(c);
  return {
    '@context': 'https://schema.org', '@type': 'Book', name: t3(b.title, c.l), url: `${c.origin}${bookPath(b.slug)}`,
    ...(t3(b.subtitle, c.l) ? { alternativeHeadline: t3(b.subtitle, c.l) } : {}),
    ...(b.role === 'translator' ? { translator: who } : b.role === 'editor' ? { editor: who } : { author: who }),
    ...(t3(b.description, c.l) ? { description: clip(plain(t3(b.description, c.l)), 500) } : {}),
    ...(b.cover ? { image: abs(c.origin, b.cover) } : {}), ...(b.isbn ? { isbn: b.isbn } : {}), ...(b.pages ? { numberOfPages: b.pages } : {}),
    ...(b.publisher ? { publisher: { '@type': 'Organization', name: b.publisher } } : {}), ...(b.year ? { datePublished: String(b.year) } : {}),
    ...(b.language ? { inLanguage: b.language } : {}), ...(b.categories.length ? { genre: b.categories } : {}),
    ...(b.links.buy ? { offers: { '@type': 'Offer', url: b.links.buy, availability: 'https://schema.org/InStock' } } : {}),
    ...(b.links.pdf || b.links.read ? { workExample: [b.links.read, b.links.pdf].filter(Boolean).map(url => ({ '@type': 'Book', url, bookFormat: 'https://schema.org/EBook' })) } : {}),
  };
};

export const renderBook = (c: PageCtx, b: Book, preview = false) => {
  const u = ui(c.l);
  const title = t3(b.title, c.l);
  const desc = clip(plain(t3(b.description, c.l)) || t3(b.subtitle, c.l) || title, 160);
  const facts = [[roleLabel(u, b.role), c.name], [u.publisher, b.publisher], [u.year, b.year ? String(b.year) : ''], [u.pages, b.pages ? String(b.pages) : ''], [u.language, b.language], [u.isbn, b.isbn]].filter(x => x[1]);
  const links = [[b.links.buy, u.buy, ''], [b.links.read, u.read, ' ghost'], [b.links.pdf, u.pdf, ' ghost']].filter(x => x[0]);
  const body = `<div class="wrap"><p class="crumbs"><a href="${esc(withLang('/books', c.l))}">${esc(u.books)}</a></p>
<div class="split" style="margin-top:1.4rem"><div>${coverOf(b, c.l, true)}</div><div>
<span class="eyebrow">${STAR(14)} ${esc(roleLabel(u, b.role))}</span><h1>${esc(title)}</h1>${t3(b.subtitle, c.l) ? `<p class="sub">${esc(t3(b.subtitle, c.l))}</p>` : ''}
<div class="facts">${facts.map(([k, v]) => `<div class="fact"><span>${esc(k)}</span><b><bdi>${esc(v)}</bdi></b></div>`).join('')}</div>
${links.length ? `<div class="actions">${links.map(([href, label, cls]) => `<a class="btn${cls}" href="${esc(href)}" target="_blank" rel="noopener">${esc(label)}</a>`).join('')}</div>` : ''}
${b.categories.length ? `<p>${b.categories.map(x => `<a class="tag" style="text-decoration:none" href="${esc(withLang(`/books?category=${encodeURIComponent(x)}`, c.l))}">${esc(x)}</a>`).join(' ')}</p>` : ''}
${t3(b.description, c.l) ? `${orn}<article class="prose"><h2>${esc(u.aboutBook)}</h2>${md(t3(b.description, c.l))}</article>` : ''}
</div></div></div>`;
  return shell(c, { title: `${clip(title, 60)} | ${c.name}`, desc, path: x => bookPath(b.slug, x), md: `${c.origin}/books/${b.slug}.md`, image: b.cover ? abs(c.origin, b.cover) : undefined, noindex: preview || b.status !== 'published', ld: bookJsonLd(b, c), current: 'books', ogType: 'book' }, body);
};

export const booksMarkdown = (origin: string, list: BookSummary[], ks: KnowledgeSettings) => toMarkdown(origin, '/books', 'Books', [
  t3(ks.intro.books) || UI.en.booksSub,
  list.length ? list.map(b => `- [${t3(b.title)}](${origin}/books/${b.slug}.md) — ${roleLabel(UI.en, b.role)}${b.year ? `, ${b.year}` : ''}${b.publisher ? `, ${b.publisher}` : ''}`).join('\n') : UI.en.noBooks,
].join('\n\n'));

export const bookMarkdown = (origin: string, b: Book, name: string) => toMarkdown(origin, bookPath(b.slug), t3(b.title), [
  t3(b.subtitle) ? `> ${t3(b.subtitle)}` : '',
  [`- ${roleLabel(UI.en, b.role)}: ${name}`, b.publisher && `- Publisher: ${b.publisher}`, b.year && `- Year: ${b.year}`, b.pages && `- Pages: ${b.pages}`, b.language && `- Language: ${b.language}`,
    b.isbn && `- ISBN: ${b.isbn}`, b.categories.length && `- Categories: ${b.categories.join(', ')}`, b.links.buy && `- Buy: ${b.links.buy}`, b.links.read && `- Read online: ${b.links.read}`, b.links.pdf && `- Free PDF: ${b.links.pdf}`].filter(Boolean).join('\n'),
  t3(b.description) ? `## About the book\n\n${t3(b.description)}` : '',
].filter(Boolean).join('\n\n'));

/* ------------------------------------------------------------------ lectures */

const kindLabel = (u: U, l: Pick<Lecture, 'media'>) => (l.media.kind === 'audio' ? u.audio : l.media.kind === 'none' ? '' : u.video);
const lectureMeta = (x: LectureSummary, c: PageCtx) => [x.date ? ymdLabel(x.date, c.l) : '', durationLabel(x.minutes, c.l), kindLabel(ui(c.l), x)].filter(Boolean).join(' · ');
const lectureRow = (x: LectureSummary, c: PageCtx, n?: number) => `<li><a class="row" href="${esc(lecturePath(x.slug, c.l))}"><span class="n">${n ?? (x.media.kind === 'audio' ? '♪' : '▶')}</span><span class="t"><b>${esc(t3(x.title, c.l))}</b><small>${esc(lectureMeta(x, c))}</small></span></a></li>`;

export const renderLectures = (c: PageCtx, data: { series: Series[]; lectures: LectureSummary[] }, topic: string) => {
  const u = ui(c.l);
  const topics = [...new Set(data.lectures.flatMap(x => x.topics))].slice(0, 24);
  const path = (x: KLang) => withLang(topic ? `/lectures?topic=${encodeURIComponent(topic)}` : '/lectures', x);
  const count = (id: string) => data.lectures.filter(x => x.seriesId === id).length;
  const shown = topic ? data.lectures.filter(x => x.topics.includes(topic)) : data.lectures.filter(x => !x.seriesId);
  const ld = { '@context': 'https://schema.org', '@type': 'ItemList', name: u.lectures, itemListElement: [...data.series.map(s => ({ url: `${c.origin}${lecturePath(s.slug)}`, name: t3(s.title) })), ...shown.map(x => ({ url: `${c.origin}${lecturePath(x.slug)}`, name: t3(x.title) }))].map((x, i) => ({ '@type': 'ListItem', position: i + 1, ...x })) };
  const body = `${hero(c.name, u.lectures, t3(c.ks.intro.lectures, c.l) || u.lecturesSub)}<div class="wrap">
${topics.length ? `<ul class="chips"><li><a href="${esc(withLang('/lectures', c.l))}"${!topic ? ' aria-current="page"' : ''}>${esc(u.all)}</a></li>${topics.map(x => `<li><a href="${esc(withLang(`/lectures?topic=${encodeURIComponent(x)}`, c.l))}"${x === topic ? ' aria-current="page"' : ''}>${esc(x)}</a></li>`).join('')}</ul>` : ''}
${!topic && data.series.length ? `<h2>${esc(u.series)}</h2><div class="grid wide">${data.series.map(s => `<a class="card series" href="${esc(lecturePath(s.slug, c.l))}">${s.cover ? `<img src="${esc(s.cover)}" alt="" loading="lazy" width="640" height="360" />` : ''}<div class="in"><span class="eyebrow">${STAR(12)} ${esc(u.seriesN(count(s.id)))}</span><h3>${esc(t3(s.title, c.l))}</h3>${t3(s.summary, c.l) ? `<p class="muted" style="margin:0">${esc(t3(s.summary, c.l))}</p>` : ''}</div></a>`).join('')}</div>${shown.length ? orn : ''}` : ''}
${shown.length ? `${!topic && data.series.length ? `<h2>${esc(u.single)}</h2>` : ''}<ul class="rows">${shown.map(x => lectureRow(x, c)).join('')}</ul>` : !data.series.length || topic ? `<div class="card"><p style="margin:0">${esc(u.noLectures)}</p></div>` : ''}
</div>`;
  return shell(c, { title: `${u.lectures} | ${c.name}`, desc: t3(c.ks.intro.lectures, c.l) || u.lecturesSub, path, md: `${c.origin}/lectures.md`, ld, current: 'lectures', noindex: !!topic && !topics.includes(topic) }, body);
};

export const renderSeries = (c: PageCtx, s: Series, list: LectureSummary[]) => {
  const u = ui(c.l);
  const parts = sortInSeries(list);
  const ld = { '@context': 'https://schema.org', '@type': 'CreativeWorkSeries', name: t3(s.title, c.l), url: `${c.origin}${lecturePath(s.slug)}`, ...(s.cover ? { image: abs(c.origin, s.cover) } : {}),
    description: clip(plain(t3(s.summary, c.l) || t3(s.description, c.l)), 500), author: person(c), inLanguage: c.l,
    hasPart: parts.map((x, i) => ({ '@type': x.media.kind === 'audio' ? 'AudioObject' : x.media.kind === 'none' ? 'CreativeWork' : 'VideoObject', position: i + 1, name: t3(x.title, c.l), url: `${c.origin}${lecturePath(x.slug)}` })) };
  const body = `<div class="wrap"><p class="crumbs"><a href="${esc(withLang('/lectures', c.l))}">${esc(u.lectures)}</a></p></div>
${hero(`${u.series} · ${u.seriesN(parts.length)}`, t3(s.title, c.l), t3(s.summary, c.l))}<div class="wrap"><div class="split right"><div>
${s.cover ? `<div class="player" style="background:none;aspect-ratio:16/9;margin-bottom:1.4rem"><img src="${esc(s.cover)}" alt="" style="width:100%;height:100%;object-fit:cover" fetchpriority="high" /></div>` : ''}
${t3(s.description, c.l) ? `<article class="prose">${md(t3(s.description, c.l))}</article>` : ''}</div>
<aside><h2>${esc(u.inSeries)}</h2>${parts.length ? `<ol class="rows">${parts.map((x, i) => lectureRow(x, c, x.part || i + 1)).join('')}</ol>` : `<p class="muted">${esc(u.noLectures)}</p>`}</aside></div></div>`;
  return shell(c, { title: `${clip(t3(s.title, c.l), 60)} | ${c.name}`, desc: clip(t3(s.summary, c.l) || plain(t3(s.description, c.l)) || t3(s.title, c.l), 160), path: x => lecturePath(s.slug, x), md: `${c.origin}/lectures/${s.slug}.md`, image: s.cover ? abs(c.origin, s.cover) : undefined, ld, current: 'lectures' }, body);
};

export const lectureJsonLd = (x: Lecture, c: PageCtx, s: Series | null) => {
  const url = `${c.origin}${lecturePath(x.slug)}`;
  const base = { name: t3(x.title, c.l), description: clip(plain(t3(x.summary, c.l) || t3(x.notes, c.l)) || t3(x.title, c.l), 500), url, inLanguage: c.l, author: person(c),
    ...(x.date ? { uploadDate: x.date, datePublished: x.date } : {}), ...(x.minutes ? { duration: isoDuration(x.minutes) } : {}), ...(x.topics.length ? { keywords: x.topics.join(', ') } : {}),
    ...(s ? { partOfSeries: { '@type': 'CreativeWorkSeries', name: t3(s.title, c.l), url: `${c.origin}${lecturePath(s.slug)}` } } : {}) };
  if (x.media.kind === 'youtube' || x.media.kind === 'vimeo') {
    const thumb = x.media.kind === 'youtube' ? `https://i.ytimg.com/vi/${x.media.ref}/hqdefault.jpg` : s?.cover ? abs(c.origin, s.cover) : `${c.origin}/og-image.jpg`;
    return { '@context': 'https://schema.org', '@type': 'VideoObject', ...base, thumbnailUrl: thumb, embedUrl: embedUrl(x.media), contentUrl: x.media.url, ...(x.date ? {} : { uploadDate: x.createdAt.slice(0, 10) }) };
  }
  if (x.media.kind === 'audio') return { '@context': 'https://schema.org', '@type': 'AudioObject', ...base, contentUrl: x.media.url };
  return { '@context': 'https://schema.org', '@type': 'CreativeWork', ...base };
};

export const renderLecture = (c: PageCtx, x: Lecture, s: Series | null, siblings: LectureSummary[]) => {
  const u = ui(c.l);
  const title = t3(x.title, c.l);
  const order = s ? sortInSeries(siblings) : [];
  const at = order.findIndex(o => o.id === x.id);
  const prev = at > 0 ? order[at - 1] : null, next = at >= 0 && at < order.length - 1 ? order[at + 1] : null;
  const player = x.media.kind === 'youtube' || x.media.kind === 'vimeo'
    ? `<div class="player"><iframe src="${esc(embedUrl(x.media))}" title="${esc(title)}" loading="lazy" allow="encrypted-media; picture-in-picture; fullscreen" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe></div>`
    : x.media.kind === 'audio' ? `<div class="audio"><b>${esc(u.listen)}</b><audio controls preload="none" src="${esc(x.media.url)}"></audio></div>`
    : `<div class="card"><p class="muted" style="margin:0">${esc(u.noMedia)}</p></div>`;
  const facts = [[u.date, x.date ? ymdLabel(x.date, c.l) : ''], [u.place, t3(x.place, c.l)], [u.duration, durationLabel(x.minutes, c.l)], s ? [u.part, x.part ? String(x.part) : at >= 0 ? String(at + 1) : ''] : ['', '']].filter(f => f[0] && f[1]);
  const body = `<div class="wrap"><p class="crumbs"><a href="${esc(withLang('/lectures', c.l))}">${esc(u.lectures)}</a>${s ? ` / <a href="${esc(lecturePath(s.slug, c.l))}">${esc(t3(s.title, c.l))}</a>` : ''}</p></div>
${hero(s ? `${u.partOf}: ${t3(s.title, c.l)}` : kindLabel(u, x) || u.lectures, title, t3(x.summary, c.l))}<div class="wrap"><div class="narrow" style="width:100%;max-width:880px">
${player}
${facts.length ? `<div class="facts">${facts.map(([k, v]) => `<div class="fact"><span>${esc(k)}</span><b><bdi>${esc(v)}</bdi></b></div>`).join('')}</div>` : ''}
${x.topics.length ? `<ul class="chips">${x.topics.map(tp => `<li><a href="${esc(withLang(`/lectures?topic=${encodeURIComponent(tp)}`, c.l))}">${esc(tp)}</a></li>`).join('')}</ul>` : ''}
${t3(x.notes, c.l) ? `${orn}<article class="prose"><h2>${esc(u.notes)}</h2>${md(t3(x.notes, c.l))}</article>` : ''}
${prev || next ? `<nav class="pn">${prev ? `<a class="btn ghost" href="${esc(lecturePath(prev.slug, c.l))}" rel="prev">${c.l === 'ar' ? '→' : '←'} ${esc(u.prev)}: ${esc(clip(t3(prev.title, c.l), 40))}</a>` : '<span></span>'}${next ? `<a class="btn ghost" href="${esc(lecturePath(next.slug, c.l))}" rel="next">${esc(u.next)}: ${esc(clip(t3(next.title, c.l), 40))} ${c.l === 'ar' ? '←' : '→'}</a>` : ''}</nav>` : ''}
</div></div>`;
  const image = x.media.kind === 'youtube' ? `https://i.ytimg.com/vi/${x.media.ref}/hqdefault.jpg` : s?.cover ? abs(c.origin, s.cover) : undefined;
  return shell(c, { title: `${clip(title, 60)} | ${c.name}`, desc: clip(t3(x.summary, c.l) || plain(t3(x.notes, c.l)) || title, 160), path: p => lecturePath(x.slug, p), md: `${c.origin}/lectures/${x.slug}.md`, image, ld: lectureJsonLd(x, c, s), current: 'lectures', ogType: x.media.kind === 'audio' ? 'music.song' : x.media.kind === 'none' ? 'article' : 'video.other' }, body);
};

export const lecturesMarkdown = (origin: string, data: { series: Series[]; lectures: LectureSummary[] }, ks: KnowledgeSettings) => toMarkdown(origin, '/lectures', 'Lectures & talks', [
  t3(ks.intro.lectures) || UI.en.lecturesSub,
  data.series.length ? `## Series\n\n${data.series.map(s => `- [${t3(s.title)}](${origin}/lectures/${s.slug}.md) — ${data.lectures.filter(x => x.seriesId === s.id).length} lectures${t3(s.summary) ? `: ${t3(s.summary)}` : ''}`).join('\n')}` : '',
  data.lectures.filter(x => !x.seriesId).length ? `## Single lectures\n\n${data.lectures.filter(x => !x.seriesId).map(x => `- [${t3(x.title)}](${origin}/lectures/${x.slug}.md)${x.date ? ` (${x.date})` : ''}`).join('\n')}` : '',
  !data.series.length && !data.lectures.length ? UI.en.noLectures : '',
].filter(Boolean).join('\n\n'));

export const seriesMarkdown = (origin: string, s: Series, list: LectureSummary[]) => toMarkdown(origin, lecturePath(s.slug), t3(s.title), [
  t3(s.summary) ? `> ${t3(s.summary)}` : '', t3(s.description),
  `## Lectures\n\n${sortInSeries(list).map((x, i) => `${i + 1}. [${t3(x.title)}](${origin}/lectures/${x.slug}.md)${x.date ? ` (${x.date})` : ''}${x.minutes ? ` — ${x.minutes} min` : ''}`).join('\n') || UI.en.noLectures}`,
].filter(Boolean).join('\n\n'));

export const lectureMarkdown = (origin: string, x: Lecture, s: Series | null) => toMarkdown(origin, lecturePath(x.slug), t3(x.title), [
  t3(x.summary) ? `> ${t3(x.summary)}` : '',
  [s && `- Series: [${t3(s.title)}](${origin}/lectures/${s.slug}.md)`, x.date && `- Date: ${x.date}`, t3(x.place) && `- Place: ${t3(x.place)}`, x.minutes && `- Length: ${x.minutes} min`,
    x.media.kind !== 'none' && `- ${x.media.kind === 'audio' ? 'Audio' : 'Video'}: ${x.media.url}`, x.topics.length && `- Topics: ${x.topics.join(', ')}`].filter(Boolean).join('\n'),
  t3(x.notes) ? `## Notes\n\n${t3(x.notes)}` : '',
].filter(Boolean).join('\n\n'));

/* ------------------------------------------------------------------ events */

const mode = (e: KEventSummary) => (e.online && t3(e.venue) ? 'Mixed' : e.online ? 'Online' : 'Offline');
export const eventJsonLd = (e: KEventSummary & { description?: KEvent['description'] }, c: PageCtx) => ({
  '@type': 'Event', name: t3(e.title, c.l), startDate: e.start, ...(e.end ? { endDate: e.end } : {}), url: `${c.origin}/events#${e.slug}`,
  eventStatus: `https://schema.org/${e.cancelled ? 'EventCancelled' : 'EventScheduled'}`, eventAttendanceMode: `https://schema.org/${mode(e)}EventAttendanceMode`,
  location: [...(t3(e.venue, c.l) ? [{ '@type': 'Place', name: t3(e.venue, c.l).split('\n')[0], address: t3(e.venue, c.l).replace(/\n/g, ', ') }] : []), ...(e.online ? [{ '@type': 'VirtualLocation', url: e.online }] : [])],
  organizer: person(c), performer: person(c),
  ...(e.description && t3(e.description, c.l) ? { description: clip(plain(t3(e.description, c.l)), 400) } : {}),
});

const eventCard = (e: KEvent, c: PageCtx) => {
  const u = ui(c.l);
  const venue = t3(e.venue, c.l);
  const d = t3(e.description, c.l);
  return `<article class="card ev" id="${esc(e.slug)}"><div class="day"><b>${esc(when(e.start, c.tz, c.l, { day: 'numeric' }))}</b><span>${esc(when(e.start, c.tz, c.l, { month: 'short' }))}</span><div class="muted" style="font-size:.75rem">${esc(when(e.start, c.tz, 'en', { year: 'numeric' }))}</div></div>
<div><h3>${e.cancelled ? `<span class="tag bad">${esc(u.cancelled)}</span> ` : ''}${esc(t3(e.title, c.l))}</h3><div class="meta"><span><bdi>${esc(when(e.start, c.tz, c.l, { weekday: 'long', hour: '2-digit', minute: '2-digit' }))}${e.end ? ` – ${esc(when(e.end, c.tz, c.l, { hour: '2-digit', minute: '2-digit' }))}` : ''}</bdi></span>
${venue ? `<span>${esc(venue.split('\n').join(', '))}</span>` : ''}${e.mapUrl ? `<a href="${esc(e.mapUrl)}" target="_blank" rel="noopener">${esc(u.map)}</a>` : ''}${e.online && !e.cancelled ? `<a href="${esc(e.online)}" target="_blank" rel="noopener">${esc(u.online)}</a>` : ''}</div>
${d ? `<details><summary>${esc(clip(plain(d), 90))}</summary><div class="prose">${md(d)}</div></details>` : ''}</div></article>`;
};

const INVITE_SCRIPT = `(function(){var esc=function(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})};
document.querySelectorAll('form[data-action]').forEach(function(f){f.addEventListener('submit',function(e){e.preventDefault();if(!f.reportValidity())return;var m=f.querySelector('[role=status]');var b=f.querySelector('button[type=submit]');var label=b.textContent;b.disabled=true;b.textContent=b.getAttribute('data-busy');
var d=Object.fromEntries(new FormData(f));f.querySelectorAll('input[type=checkbox]').forEach(function(x){d[x.name]=x.checked});
fetch('/api/blog?action='+f.getAttribute('data-action'),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(d)}).then(function(r){return r.json().then(function(j){if(!r.ok)throw new Error(j.error||f.getAttribute('data-fail'));return j})})
.then(function(j){f.reset();m.innerHTML='<p class="msg ok">'+esc(j.message)+'</p>'}).catch(function(x){m.innerHTML='<p class="msg bad">'+esc(x.message||f.getAttribute('data-fail'))+'</p>'}).finally(function(){b.disabled=false;b.textContent=label})})})})();`;

const inviteForm = (c: PageCtx) => {
  const u = ui(c.l);
  const note = t3(c.ks.inviteNote, c.l);
  return `<section class="card" id="invite"><h2>${esc(u.invite)}</h2><p class="muted">${esc(note || u.inviteSub)}</p>
<form data-action="kn_invite" data-fail="${esc(u.fail)}" novalidate><input type="hidden" name="lang" value="${c.l}" /><input type="hidden" name="ui" value="${c.l}" />
<div class="two"><label>${esc(u.name)} *<input name="name" required minlength="2" maxlength="80" autocomplete="name" /></label><label>${esc(u.org)}<input name="org" maxlength="120" autocomplete="organization" /></label></div>
<div class="two"><label>${esc(u.phone)} *<input name="phone" type="tel" required maxlength="30" autocomplete="tel" /></label><label>${esc(u.email)}<input name="email" type="email" maxlength="120" autocomplete="email" /></label></div>
<label>${esc(u.topic)} *<input name="topic" required minlength="2" maxlength="200" /></label>
<div class="two"><label>${esc(u.prefDate)}<input name="preferredDate" type="date" /></label><label>${esc(u.audience)}<input name="audience" type="number" min="0" max="1000000" inputmode="numeric" /></label></div>
<label>${esc(u.placeF)}<input name="place" maxlength="200" /></label>
<label>${esc(u.message)}<textarea name="message" rows="4" maxlength="2000"></textarea></label>
<input class="hp" name="website" tabindex="-1" autocomplete="off" aria-hidden="true" />
<button class="btn" type="submit" data-busy="${esc(u.sending)}">${esc(u.sendInvite)}</button><div role="status" aria-live="polite"></div></form></section>`;
};

export const renderEvents = (c: PageCtx, list: KEvent[], now = Date.now()) => {
  const u = ui(c.l);
  const { upcoming, past } = splitEvents(list, now);
  const pastShown = past.slice(0, 40);
  const formOn = c.ks.inviteOpen;
  const ld = { '@context': 'https://schema.org', '@graph': [...upcoming, ...pastShown.slice(0, 10)].map(e => eventJsonLd(e, c)) };
  const body = `${hero(c.name, u.events, t3(c.ks.intro.events, c.l) || u.eventsSub, formOn ? `<p style="margin-top:1.3rem"><a class="btn" href="#invite">${esc(u.invite)}</a></p>` : '')}<div class="wrap"><div class="split right"><div>
<h2>${esc(u.upcoming)}</h2><p class="muted">${esc(u.timesIn)} <bdi>${esc(c.tz)}</bdi></p>${upcoming.length ? `<div class="stack">${upcoming.map(e => eventCard(e, c)).join('')}</div>` : `<div class="card"><p style="margin:0">${esc(u.noUpcoming)}</p></div>`}
${orn}<h2>${esc(u.past)}</h2>${pastShown.length ? `<div class="stack past">${pastShown.map(e => eventCard(e, c)).join('')}</div>` : `<p class="muted">${esc(u.noPast)}</p>`}
</div><aside>${formOn ? inviteForm(c) : `<div class="card"><h2>${esc(u.invite)}</h2><p class="muted" style="margin:0">${esc(u.inviteClosed)}</p></div>`}</aside></div></div>`;
  return shell(c, { title: `${u.events} | ${c.name}`, desc: t3(c.ks.intro.events, c.l) || u.eventsSub, path: x => listPath('events', x), md: `${c.origin}/events.md`, ld: ld['@graph'].length ? ld : undefined, current: 'events' }, body, formOn ? INVITE_SCRIPT : '');
};

export const eventsMarkdown = (origin: string, list: KEvent[], tz: string, ks: KnowledgeSettings, now = Date.now()) => {
  const { upcoming, past } = splitEvents(list, now);
  const line = (e: KEvent) => `- **${t3(e.title)}**${e.cancelled ? ' (cancelled)' : ''} — ${when(e.start, tz, 'en', { dateStyle: 'full', timeStyle: 'short' })} (${tz})${t3(e.venue) ? `, ${t3(e.venue).replace(/\n/g, ', ')}` : ''}${e.online ? `, online: ${e.online}` : ''}`;
  return toMarkdown(origin, '/events', 'Events & speaking', [
    t3(ks.intro.events) || UI.en.eventsSub,
    `## Upcoming\n\n${upcoming.map(line).join('\n') || UI.en.noUpcoming}`,
    `## Past events\n\n${past.slice(0, 40).map(line).join('\n') || UI.en.noPast}`,
    ks.inviteOpen ? `## Invite me\n\nSend an invitation with the form on the web page: ${origin}/events#invite` : '',
  ].filter(Boolean).join('\n\n'));
};

/* ------------------------------------------------------------------ questions */

const qTitle = (q: Pick<Question, 'title'> & { excerpt?: string; question?: string }, l: KLang) => t3(q.title, l) || q.question || q.excerpt || '';

const askForm = (c: PageCtx) => {
  const u = ui(c.l);
  const note = t3(c.ks.qaNote, c.l);
  return `<section class="card" id="ask"><h2>${esc(u.ask)}</h2><p class="muted">${esc(note || u.askSub)}</p>
<form data-action="kn_ask" data-fail="${esc(u.fail)}" novalidate><input type="hidden" name="ui" value="${c.l}" />
<label>${esc(u.yourQ)} *<textarea name="question" rows="5" required minlength="10" maxlength="2000"></textarea></label>
<div class="two">${c.ks.categories.length ? `<label>${esc(u.category)}<select name="category"><option value="">${esc(u.anyCat)}</option>${c.ks.categories.map(x => `<option value="${esc(x.id)}">${esc(t3(x.name, c.l))}</option>`).join('')}</select></label>` : ''}
<label>${esc(u.qLang)}<select name="lang">${K_LANGS.map(x => `<option value="${x}"${x === c.l ? ' selected' : ''}>${esc(LANG_NAME[x])}</option>`).join('')}</select></label></div>
<div class="two"><label>${esc(u.nameOpt)}<input name="name" maxlength="80" autocomplete="given-name" /></label><label>${esc(u.emailOpt)}<input name="email" type="email" maxlength="120" autocomplete="email" /></label></div>
<label class="chk"><input type="checkbox" name="consent" /> <span>${esc(u.consent)}</span></label>
<input class="hp" name="website" tabindex="-1" autocomplete="off" aria-hidden="true" />
<button class="btn" type="submit" data-busy="${esc(u.sending)}">${esc(u.sendQ)}</button><div role="status" aria-live="polite"></div></form></section>`;
};

export const searchQuestions = (list: QuestionSummary[], q: string, category: string) => {
  const words = q.toLowerCase().split(/\s+/).filter(Boolean).slice(0, 8);
  return list.filter(x => (!category || x.category === category) && words.every(w => x.keywords.includes(w) || t3(x.title, 'bn').toLowerCase().includes(w) || t3(x.title, 'ar').includes(w)));
};

export const renderQuestions = (c: PageCtx, all: QuestionSummary[], q: string, category: string) => {
  const u = ui(c.l);
  const shown = searchQuestions(all, q, category).slice(0, 100);
  const filtered = !!(q || category);
  const qs = (cat: string) => { const p = new URLSearchParams(); if (cat) p.set('category', cat); if (c.l !== 'en') p.set('lang', c.l); const s = p.toString(); return `/questions${s ? `?${s}` : ''}`; };
  const used = c.ks.categories.filter(x => all.some(a => a.category === x.id));
  const ld = { '@context': 'https://schema.org', '@type': 'ItemList', name: u.questions, itemListElement: shown.slice(0, 50).map((x, i) => ({ '@type': 'ListItem', position: i + 1, url: `${c.origin}${questionPath(x.slug)}`, name: clip(qTitle(x, 'en'), 110) })) };
  const body = `${hero(c.name, u.questions, t3(c.ks.intro.questions, c.l) || u.questionsSub, c.ks.qaOpen ? `<p style="margin-top:1.3rem"><a class="btn" href="#ask">${esc(u.ask)}</a></p>` : '')}<div class="wrap"><div class="split right"><div>
<form class="search" method="get" action="/questions" role="search">${c.l !== 'en' ? `<input type="hidden" name="lang" value="${c.l}" />` : ''}${category ? `<input type="hidden" name="category" value="${esc(category)}" />` : ''}<input type="search" name="q" value="${esc(q)}" maxlength="80" aria-label="${esc(u.search)}" placeholder="${esc(u.search)}" /><button class="btn ghost" type="submit">${esc(u.searchBtn)}</button></form>
${used.length ? `<ul class="chips"><li><a href="${esc(qs(''))}"${!category ? ' aria-current="page"' : ''}>${esc(u.all)}</a></li>${used.map(x => `<li><a href="${esc(qs(x.id))}"${x.id === category ? ' aria-current="page"' : ''}>${esc(t3(x.name, c.l))}</a></li>`).join('')}</ul>` : ''}
${shown.length ? `<div class="stack">${shown.map(x => `<a class="card qa" href="${esc(questionPath(x.slug, c.l))}">${x.category && categoryName(c.ks, x.category, c.l) ? `<span class="tag">${esc(categoryName(c.ks, x.category, c.l))}</span>` : ''}<h3>${esc(clip(qTitle(x, c.l), 180))}</h3><span class="muted">${esc(x.publishedAt ? ymdLabel(x.publishedAt.slice(0, 10), c.l) : '')}</span></a>`).join('')}</div>`
    : `<div class="card"><p style="margin:0">${esc(filtered ? u.noHits : u.noQuestions)}</p></div>`}
</div><aside>${c.ks.qaOpen ? askForm(c) : `<div class="card"><h2>${esc(u.ask)}</h2><p class="muted" style="margin:0">${esc(u.askClosed)}</p></div>`}</aside></div></div>`;
  return shell(c, { title: `${u.questions} | ${c.name}`, desc: t3(c.ks.intro.questions, c.l) || u.questionsSub, path: x => withLang(category ? `/questions?category=${encodeURIComponent(category)}` : '/questions', x), md: `${c.origin}/questions.md`, ld, current: 'questions', noindex: !!q }, body, c.ks.qaOpen ? INVITE_SCRIPT : '');
};

export const questionJsonLd = (x: Question, c: PageCtx) => {
  const asker = publicAsker(x);
  const url = `${c.origin}${questionPath(x.slug)}`;
  return {
    '@context': 'https://schema.org', '@type': 'QAPage',
    mainEntity: {
      '@type': 'Question', name: clip(qTitle(x, c.l), 150), text: qTitle(x, c.l), answerCount: 1, dateCreated: x.createdAt, ...(asker ? { author: { '@type': 'Person', name: asker } } : {}),
      acceptedAnswer: { '@type': 'Answer', text: plain(t3(x.answer, c.l)).slice(0, 5000), dateCreated: x.answeredAt || x.publishedAt, url, author: person(c) },
    },
  };
};

export const renderQuestion = (c: PageCtx, x: Question, related: QuestionSummary[]) => {
  const u = ui(c.l);
  const title = qTitle(x, c.l);
  const asker = publicAsker(x);
  const cat = x.category ? categoryName(c.ks, x.category, c.l) : '';
  const body = `<div class="wrap"><p class="crumbs"><a href="${esc(withLang('/questions', c.l))}">${esc(u.questions)}</a></p></div>
<section class="hero wrap"><span class="eyebrow">${STAR(14)} ${esc(cat || u.questions)}</span><h1 style="font-size:clamp(1.6rem,4vw,2.4rem)">${esc(title)}</h1>
<p class="muted">${asker ? `${esc(u.askedBy)}: <b><bdi>${esc(asker)}</bdi></b> · ` : ''}${esc(ymdLabel((x.publishedAt || x.createdAt).slice(0, 10), c.l))}</p></section>
<div class="wrap"><div class="split right"><article class="prose"><h2>${esc(u.answer)}</h2>${md(t3(x.answer, c.l))}<p class="muted">— ${esc(c.name)}</p></article>
<aside>${related.length ? `<h2>${esc(u.related)}</h2><ul class="rows">${related.map(r => `<li><a class="row" href="${esc(questionPath(r.slug, c.l))}"><span class="t"><b>${esc(clip(qTitle(r, c.l), 110))}</b></span></a></li>`).join('')}</ul>` : ''}
${c.ks.qaOpen ? `<p style="margin-top:1.4rem"><a class="btn" href="${esc(withLang('/questions', c.l))}#ask">${esc(u.ask)}</a></p>` : ''}</aside></div></div>`;
  return shell(c, { title: `${clip(title, 60)} | ${c.name}`, desc: clip(plain(t3(x.answer, c.l)), 160) || title, path: p => questionPath(x.slug, p), md: `${c.origin}/questions/${x.slug}.md`, ld: questionJsonLd(x, c), current: 'questions', ogType: 'article' }, body);
};

export const questionsMarkdown = (origin: string, list: QuestionSummary[], ks: KnowledgeSettings) => toMarkdown(origin, '/questions', 'Questions & answers', [
  t3(ks.intro.questions) || UI.en.questionsSub,
  list.length ? list.slice(0, 200).map(x => `- [${clip(qTitle(x, 'en'), 160)}](${origin}/questions/${x.slug}.md)${x.category ? ` — ${categoryName(ks, x.category)}` : ''}`).join('\n') : UI.en.noQuestions,
  ks.qaOpen ? `Ask a question with the form on the web page: ${origin}/questions#ask` : '',
].filter(Boolean).join('\n\n'));

export const questionMarkdown = (origin: string, x: Question, ks: KnowledgeSettings, name: string) => toMarkdown(origin, questionPath(x.slug), qTitle(x, 'en'), [
  [x.category && `- Category: ${categoryName(ks, x.category)}`, publicAsker(x) && `- Asked by: ${publicAsker(x)}`, x.publishedAt && `- Published: ${x.publishedAt.slice(0, 10)}`].filter(Boolean).join('\n'),
  `## Answer (${name})\n\n${t3(x.answer)}`,
].filter(Boolean).join('\n\n'));

