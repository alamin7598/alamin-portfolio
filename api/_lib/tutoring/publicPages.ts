/**
 * Public pages of Tutoring, rendered on the server as small self-contained HTML (like the landing pages): the programs
 * list (/programs), a program with its registration form (/programs/<slug>, ?lang=bn|ar, right-to-left in Arabic),
 * their Markdown twins for agents, and the certificate check page (/certificates/<number>, never indexed).
 * One <h1> per page, JSON-LD (Course / EducationEvent), no private data (registrations are never listed).
 */
import qrcode from 'qrcode-generator';
import { renderMarkdown } from '../../../shared/markdown.js';
import { price } from '../landingPage.js';
import { toMarkdown } from '../agent.js';
import {
  T_LANGS, closesAt, enrolState, l3, priceIn, programEnd, programPath, programStart, sortedSessions,
  type Certificate, type EnrolState, type Program, type ProgramSummary, type TLang, type TutoringSettings,
} from '../../../shared/tutoring.js';

const esc = (s: unknown) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
const jsonLd = (o: unknown) => JSON.stringify(o).replace(/</g, '\\u003c');
const abs = (origin: string, u: string) => (!u ? '' : /^https?:\/\//i.test(u) ? u : origin + (u.startsWith('/') ? u : '/' + u));
const LOCALE: Record<TLang, string> = { en: 'en-GB', bn: 'bn-BD', ar: 'ar-u-nu-latn' };
const NAME: Record<TLang, string> = { en: 'Al Amin', bn: 'আল আমিন', ar: 'الأمين' };
const LANG_NAME: Record<TLang, string> = { en: 'English', bn: 'বাংলা', ar: 'العربية' };
const when = (iso: string, tz: string, l: TLang, opts: Intl.DateTimeFormatOptions = { dateStyle: 'full', timeStyle: 'short' }) => {
  try { return new Intl.DateTimeFormat(LOCALE[l], { ...opts, timeZone: tz }).format(new Date(iso)); } catch { return iso.slice(0, 16).replace('T', ' '); }
};
const day = (iso: string, tz: string, l: TLang) => when(iso, tz, l, { dateStyle: 'long' });

const UI = {
  en: {
    programs: 'Programs & seminars', programsSub: 'Courses and online seminars you can join. Register on the page of each one.', none: 'No programs are open right now. Please check again soon.',
    course: 'Course', seminar: 'Seminar', free: 'Free', starts: 'Starts', ends: 'Ends', sessions: 'Sessions', where: 'Where', price: 'Fee', seats: 'Seats left', unlimited: 'Open',
    teacher: 'Teacher', schedule: 'Schedule', about: 'About this program', faq: 'Frequently asked questions', minutes: 'min', yourTime: 'Times are shown in',
    register: 'Register', registerTitle: 'Register now', waitlist: 'Join the waitlist', name: 'Full name', email: 'Email', phone: 'WhatsApp / phone', guardian: 'Parent or guardian (for a child)', note: 'Anything we should know? (optional)',
    currency: 'Pay in', promo: 'Promo code (optional)', send: 'Register', sending: 'Sending…', fail: 'Could not register. Please try again.',
    closesIn: 'Registration closes in', opensOn: 'Registration opens on', closed: 'Registration is closed.', full: 'All seats are taken.', notOpen: 'Registration has not opened yet.',
    d: 'days', h: 'hrs', m: 'min', s: 'sec', online: 'Online', meet: 'Google Meet', zoom: 'Zoom', inPerson: 'In person',
    okConfirmed: 'You are registered! A confirmation is on its way to your email and WhatsApp, with the join link.', okWaitlist: 'You are on the waitlist. We will tell you as soon as a seat opens.',
    okPending: 'Your seat is held. Pay below and submit the transaction ID — we confirm as soon as the payment is checked.', already: 'You are already registered with this email.',
    status: 'Your registration', st_confirmed: 'Confirmed', st_pending_payment: 'Waiting for payment', st_waitlist: 'On the waitlist', st_cancelled: 'Cancelled',
    payTitle: 'Pay and submit the transaction ID', method: 'How you paid', tx: 'Transaction ID', sender: 'Sent from (number or name, optional)', submit: 'Submit payment', submitted: 'Payment submitted — we will confirm it soon.',
    holdUntil: 'Seat held until', join: 'Join link', receipt: 'Receipt', home: 'Home', menu: 'Languages', all: 'All programs', skip: 'Skip to content', consent: 'I agree to be contacted about this program.',
    certTitle: 'Certificate check', valid: 'Valid certificate', revoked: 'This certificate was revoked', unknown: 'No certificate has this number.', certNo: 'Certificate number', issued: 'Issued on', holder: 'Awarded to', program: 'Program', print: 'Print / save as PDF',
  },
  bn: {
    programs: 'প্রোগ্রাম ও সেমিনার', programsSub: 'যেসব কোর্স ও অনলাইন সেমিনারে যোগ দিতে পারেন। প্রতিটির পেজে রেজিস্টার করুন।', none: 'এই মুহূর্তে কোনো প্রোগ্রাম খোলা নেই। শিগগিরই আবার দেখুন।',
    course: 'কোর্স', seminar: 'সেমিনার', free: 'ফ্রি', starts: 'শুরু', ends: 'শেষ', sessions: 'সেশন', where: 'কোথায়', price: 'ফি', seats: 'বাকি আসন', unlimited: 'খোলা',
    teacher: 'শিক্ষক', schedule: 'সময়সূচি', about: 'প্রোগ্রাম সম্পর্কে', faq: 'সচরাচর জিজ্ঞাসা', minutes: 'মিনিট', yourTime: 'সময় দেখানো হচ্ছে',
    register: 'রেজিস্টার', registerTitle: 'এখনই রেজিস্টার করুন', waitlist: 'অপেক্ষমাণ তালিকায় যোগ দিন', name: 'পুরো নাম', email: 'ইমেইল', phone: 'WhatsApp / ফোন', guardian: 'অভিভাবক (শিশুর জন্য)', note: 'কিছু জানাতে চান? (ঐচ্ছিক)',
    currency: 'যে মুদ্রায় দেবেন', promo: 'প্রোমো কোড (ঐচ্ছিক)', send: 'রেজিস্টার করুন', sending: 'পাঠানো হচ্ছে…', fail: 'রেজিস্টার করা যায়নি। আবার চেষ্টা করুন।',
    closesIn: 'রেজিস্ট্রেশন শেষ হতে বাকি', opensOn: 'রেজিস্ট্রেশন শুরু হবে', closed: 'রেজিস্ট্রেশন বন্ধ।', full: 'সব আসন পূর্ণ।', notOpen: 'রেজিস্ট্রেশন এখনো শুরু হয়নি।',
    d: 'দিন', h: 'ঘণ্টা', m: 'মিনিট', s: 'সেকেন্ড', online: 'অনলাইন', meet: 'Google Meet', zoom: 'Zoom', inPerson: 'সরাসরি',
    okConfirmed: 'আপনার রেজিস্ট্রেশন সম্পন্ন! যোগ দেওয়ার লিংকসহ নিশ্চিতকরণ ইমেইল ও WhatsApp-এ যাচ্ছে।', okWaitlist: 'আপনি অপেক্ষমাণ তালিকায় আছেন। আসন খালি হলেই জানানো হবে।',
    okPending: 'আপনার আসন সংরক্ষিত। নিচে পেমেন্ট করে ট্রানজেকশন আইডি দিন — যাচাই হলেই নিশ্চিত করা হবে।', already: 'এই ইমেইল দিয়ে আপনি আগেই রেজিস্টার করেছেন।',
    status: 'আপনার রেজিস্ট্রেশন', st_confirmed: 'নিশ্চিত', st_pending_payment: 'পেমেন্টের অপেক্ষায়', st_waitlist: 'অপেক্ষমাণ তালিকায়', st_cancelled: 'বাতিল',
    payTitle: 'পেমেন্ট করে ট্রানজেকশন আইডি দিন', method: 'কীভাবে পেমেন্ট করেছেন', tx: 'ট্রানজেকশন আইডি', sender: 'যে নম্বর/নাম থেকে পাঠিয়েছেন (ঐচ্ছিক)', submit: 'পেমেন্ট জমা দিন', submitted: 'পেমেন্ট জমা হয়েছে — শিগগিরই নিশ্চিত করা হবে।',
    holdUntil: 'আসন সংরক্ষিত থাকবে', join: 'যোগ দেওয়ার লিংক', receipt: 'রসিদ', home: 'হোম', menu: 'ভাষা', all: 'সব প্রোগ্রাম', skip: 'মূল অংশে যান', consent: 'এই প্রোগ্রাম সম্পর্কে আমার সাথে যোগাযোগে আমি সম্মত।',
    certTitle: 'সনদ যাচাই', valid: 'সনদটি বৈধ', revoked: 'এই সনদটি বাতিল করা হয়েছে', unknown: 'এই নম্বরে কোনো সনদ নেই।', certNo: 'সনদ নম্বর', issued: 'প্রদানের তারিখ', holder: 'প্রাপক', program: 'প্রোগ্রাম', print: 'প্রিন্ট / PDF সংরক্ষণ',
  },
  ar: {
    programs: 'البرامج والندوات', programsSub: 'دورات وندوات عبر الإنترنت يمكنك الانضمام إليها. سجّل من صفحة كل منها.', none: 'لا توجد برامج مفتوحة الآن. يُرجى المراجعة قريبًا.',
    course: 'دورة', seminar: 'ندوة', free: 'مجانًا', starts: 'يبدأ', ends: 'ينتهي', sessions: 'الجلسات', where: 'المكان', price: 'الرسوم', seats: 'المقاعد المتبقية', unlimited: 'مفتوح',
    teacher: 'المعلّم', schedule: 'الجدول', about: 'عن البرنامج', faq: 'الأسئلة الشائعة', minutes: 'دقيقة', yourTime: 'الأوقات معروضة بتوقيت',
    register: 'سجّل', registerTitle: 'سجّل الآن', waitlist: 'انضم إلى قائمة الانتظار', name: 'الاسم الكامل', email: 'البريد الإلكتروني', phone: 'واتساب / الهاتف', guardian: 'وليّ الأمر (للطفل)', note: 'هل تودّ إخبارنا بشيء؟ (اختياري)',
    currency: 'الدفع بعملة', promo: 'رمز الخصم (اختياري)', send: 'سجّل', sending: 'جارٍ الإرسال…', fail: 'تعذّر التسجيل. حاول مرة أخرى.',
    closesIn: 'يُغلق التسجيل خلال', opensOn: 'يُفتح التسجيل في', closed: 'التسجيل مغلق.', full: 'اكتملت المقاعد.', notOpen: 'لم يُفتح التسجيل بعد.',
    d: 'يوم', h: 'ساعة', m: 'دقيقة', s: 'ثانية', online: 'عبر الإنترنت', meet: 'Google Meet', zoom: 'Zoom', inPerson: 'حضوريًا',
    okConfirmed: 'تم تسجيلك! يصلك التأكيد مع رابط الانضمام على بريدك وواتساب.', okWaitlist: 'أنت على قائمة الانتظار، وسنخبرك فور توفر مقعد.',
    okPending: 'مقعدك محجوز. ادفع أدناه وأرسل رقم العملية — نؤكّد فور التحقق من الدفع.', already: 'أنت مسجّل بالفعل بهذا البريد.',
    status: 'تسجيلك', st_confirmed: 'مؤكَّد', st_pending_payment: 'بانتظار الدفع', st_waitlist: 'على قائمة الانتظار', st_cancelled: 'ملغى',
    payTitle: 'ادفع وأرسل رقم العملية', method: 'طريقة الدفع', tx: 'رقم العملية', sender: 'أُرسل من (رقم أو اسم، اختياري)', submit: 'أرسل الدفع', submitted: 'تم إرسال الدفع — سنؤكّده قريبًا.',
    holdUntil: 'المقعد محجوز حتى', join: 'رابط الانضمام', receipt: 'الإيصال', home: 'الرئيسية', menu: 'اللغات', all: 'كل البرامج', skip: 'انتقل إلى المحتوى', consent: 'أوافق على التواصل معي بخصوص هذا البرنامج.',
    certTitle: 'التحقق من الشهادة', valid: 'شهادة صالحة', revoked: 'أُلغيت هذه الشهادة', unknown: 'لا توجد شهادة بهذا الرقم.', certNo: 'رقم الشهادة', issued: 'تاريخ الإصدار', holder: 'مُنحت إلى', program: 'البرنامج', print: 'طباعة / حفظ PDF',
  },
} satisfies Record<TLang, Record<string, string>>;
type U = typeof UI.en;

export const fonts = (l: TLang) => {
  const fam = ['Outfit:wght@600;700;800', 'Plus+Jakarta+Sans:wght@400;600;700', ...(l === 'bn' ? ['Hind+Siliguri:wght@400;500;600;700'] : []), ...(l === 'ar' ? ['Noto+Kufi+Arabic:wght@400;600;700'] : [])];
  return `<link rel="preconnect" href="https://fonts.googleapis.com" /><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin /><link rel="stylesheet" href="https://fonts.googleapis.com/css2?${fam.map(f => `family=${f}`).join('&')}&display=swap" />`;
};

export const CSS = `:root{--bg:#030014;--card:rgba(18,4,43,.8);--line:rgba(255,255,255,.1);--ink:#fff;--ink2:#e2e8f0;--muted:#a5a3c4;--f:#d946ef;--p:#9333ea;--ok:#34d399;--warn:#fbbf24;--bad:#fb7185;--r:20px}
*{box-sizing:border-box}html{overflow-x:hidden}body{margin:0;background:var(--bg);color:var(--ink2);font:400 17px/1.7 "Plus Jakarta Sans",system-ui,sans-serif;overflow-x:hidden}
:lang(bn) body,body:lang(bn){font-family:"Hind Siliguri","Plus Jakarta Sans",system-ui,sans-serif}
body:lang(ar),body:lang(ar) h1,body:lang(ar) h2,body:lang(ar) h3{font-family:"Noto Kufi Arabic",system-ui,sans-serif;letter-spacing:0!important}
body::before{content:"";position:fixed;inset:0;z-index:-1;background:radial-gradient(60rem 36rem at 85% -10%,rgba(147,51,234,.35),transparent 60%),radial-gradient(48rem 30rem at -10% 20%,rgba(217,70,239,.22),transparent 60%)}
a{color:#f0abfc}a:hover{color:#fff}img{max-width:100%;height:auto}
h1,h2,h3{font-family:Outfit,"Plus Jakarta Sans",system-ui,sans-serif;color:var(--ink);line-height:1.15;letter-spacing:-.02em;margin:0}
h1{font-size:clamp(2rem,5.2vw,3.4rem);margin:.4rem 0 .8rem}h2{font-size:clamp(1.4rem,3vw,1.9rem);margin-bottom:1rem}h3{font-size:1.1rem}
.wrap{width:min(1160px,100% - 2.5rem);margin-inline:auto}.skip{position:absolute;inset-inline-start:0;top:0;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}.skip:focus{width:auto;height:auto;clip-path:none;inset-inline-start:1rem;top:1rem;background:#fff;color:#000;padding:.5rem 1rem;z-index:9}
.top{position:sticky;top:0;z-index:5;backdrop-filter:blur(14px);background:rgba(3,0,20,.72);border-bottom:1px solid var(--line)}
.top .wrap{display:flex;align-items:center;gap:1rem;min-height:64px}.brand{display:flex;align-items:center;gap:.6rem;color:#fff;text-decoration:none;font-weight:700}
.brand b{display:grid;place-items:center;width:36px;height:36px;border-radius:12px;background:linear-gradient(135deg,var(--p),var(--f));font-family:Outfit}
.langs{margin-inline-start:auto;display:flex;gap:.25rem}.langs a{padding:.3rem .6rem;border-radius:999px;color:var(--muted);text-decoration:none;font-size:.85rem}.langs a[aria-current]{background:rgba(217,70,239,.18);color:#fff}
.btn{display:inline-flex;align-items:center;justify-content:center;gap:.5rem;padding:.85rem 1.4rem;border-radius:14px;border:0;background:linear-gradient(135deg,var(--p),var(--f));color:#fff;font:700 1rem inherit;font-family:inherit;text-decoration:none;cursor:pointer;box-shadow:0 10px 30px -10px rgba(217,70,239,.6)}
.btn:hover{color:#fff;filter:brightness(1.1)}.btn[disabled]{opacity:.6;cursor:wait}.btn.ghost{background:transparent;border:1px solid var(--line);box-shadow:none}
.hero{padding:3.2rem 0 1.5rem}.eyebrow{display:inline-flex;gap:.5rem;align-items:center;padding:.3rem .8rem;border-radius:999px;background:rgba(217,70,239,.14);color:#f5d0fe;font-size:.8rem;font-weight:700;text-transform:uppercase;letter-spacing:.08em}
.sub{font-size:1.15rem;color:var(--muted);max-width:46rem}.grid{display:grid;gap:1.5rem;grid-template-columns:1fr}@media(min-width:960px){.grid{grid-template-columns:minmax(0,1fr) 400px}.side{position:sticky;top:84px;align-self:start}}
.card{background:var(--card);border:1px solid var(--line);border-radius:var(--r);padding:1.4rem;backdrop-filter:blur(8px)}.card+.card{margin-top:1.5rem}
.facts{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:.8rem;margin:1.5rem 0}.fact{padding:.8rem 1rem;border-radius:16px;border:1px solid var(--line);background:rgba(255,255,255,.03)}
.fact span{display:block;font-size:.75rem;color:var(--muted);text-transform:uppercase;letter-spacing:.08em}.fact b{color:#fff;font-size:1rem}
.cover{border-radius:var(--r);overflow:hidden;border:1px solid var(--line);margin-bottom:1.5rem}.cover img{display:block;width:100%;aspect-ratio:16/8;object-fit:cover}
.prose h2,.prose h3{margin:1.2rem 0 .6rem}.prose ul{padding-inline-start:1.2rem}
.sched{list-style:none;margin:0;padding:0;display:grid;gap:.6rem}.sched li{display:flex;gap:1rem;align-items:center;padding:.75rem 1rem;border-radius:14px;border:1px solid var(--line);background:rgba(255,255,255,.03)}
.sched .n{display:grid;place-items:center;min-width:2.2rem;height:2.2rem;border-radius:10px;background:rgba(147,51,234,.25);color:#fff;font-weight:700}.sched small{color:var(--muted)}
details{border:1px solid var(--line);border-radius:14px;padding:.8rem 1rem;margin:.6rem 0;background:rgba(255,255,255,.03)}summary{cursor:pointer;color:#fff;font-weight:600}
form{display:grid;gap:.8rem}label{display:grid;gap:.3rem;font-size:.88rem;color:var(--muted)}
input,select,textarea{width:100%;padding:.75rem .9rem;border-radius:12px;border:1px solid rgba(255,255,255,.16);background:rgba(255,255,255,.05);color:#fff;font:inherit}
select option{color:#000}input:focus,select:focus,textarea:focus{outline:2px solid var(--f);outline-offset:1px}.chk{display:flex;gap:.6rem;align-items:flex-start;font-size:.85rem}.chk input{width:auto;margin-top:.3rem}
.price{font:800 2rem Outfit,sans-serif;color:#fff}.muted{color:var(--muted);font-size:.9rem}.hp{position:absolute;width:1px;height:1px;opacity:0;overflow:hidden;clip-path:inset(50%);pointer-events:none}
.timer{display:flex;gap:.5rem;flex-wrap:wrap;align-items:center;margin:.6rem 0 1rem}.timer ol{display:flex;gap:.4rem;list-style:none;margin:0;padding:0}.timer li{min-width:3.4rem;text-align:center;padding:.4rem;border-radius:12px;background:rgba(255,255,255,.06)}
.timer b{display:block;color:#fff;font:700 1.25rem Outfit,sans-serif}.timer span{font-size:.7rem;color:var(--muted)}
.msg{padding:.9rem 1rem;border-radius:14px;font-size:.95rem}.msg.ok{background:rgba(52,211,153,.12);border:1px solid rgba(52,211,153,.35);color:#a7f3d0}.msg.warn{background:rgba(251,191,36,.1);border:1px solid rgba(251,191,36,.35);color:#fde68a}.msg.bad{background:rgba(251,113,133,.1);border:1px solid rgba(251,113,133,.35);color:#fecdd3}
.badge{display:inline-block;padding:.2rem .7rem;border-radius:999px;font-size:.8rem;font-weight:700}.b-ok{background:rgba(52,211,153,.15);color:#6ee7b7}.b-warn{background:rgba(251,191,36,.15);color:#fde68a}.b-bad{background:rgba(251,113,133,.15);color:#fda4af}
.list{display:grid;gap:1.2rem;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));padding-bottom:3rem}.item{display:flex;flex-direction:column;text-decoration:none;color:inherit;overflow:hidden;padding:0}
.item img{width:100%;aspect-ratio:16/9;object-fit:cover}.item .in{padding:1.2rem;display:grid;gap:.5rem}.item h2{font-size:1.25rem;margin:0}
footer{border-top:1px solid var(--line);margin-top:3rem;padding:1.5rem 0;color:var(--muted);font-size:.85rem}
@media print{.top,.langs,footer{display:none}}`;

const head = (o: { l: TLang; title: string; desc: string; canonical: string; origin: string; image?: string; noindex?: boolean; alternates?: (l: TLang) => string; md?: string; ld?: unknown }) => `<!doctype html>
<html lang="${o.l}"${o.l === 'ar' ? ' dir="rtl"' : ''}><head><meta charset="utf-8" /><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
<title>${esc(o.title)}</title><meta name="description" content="${esc(o.desc)}" /><meta name="robots" content="${o.noindex ? 'noindex, nofollow' : 'index, follow, max-image-preview:large'}" />
<meta name="theme-color" content="#030014" /><link rel="canonical" href="${esc(o.canonical)}" />
${!o.noindex && o.alternates ? [...T_LANGS.map(x => `<link rel="alternate" hreflang="${x}" href="${esc(o.origin + o.alternates!(x))}" />`), `<link rel="alternate" hreflang="x-default" href="${esc(o.origin + o.alternates('en'))}" />`].join('') : ''}
${o.md ? `<link rel="alternate" type="text/markdown" href="${esc(o.md)}" />` : ''}
<link rel="icon" href="/favicon.ico" sizes="any" /><meta property="og:type" content="website" /><meta property="og:title" content="${esc(o.title)}" /><meta property="og:description" content="${esc(o.desc)}" />
<meta property="og:url" content="${esc(o.canonical)}" /><meta property="og:image" content="${esc(o.image || `${o.origin}/og-image.jpg`)}" /><meta name="twitter:card" content="summary_large_image" />
${fonts(o.l)}<style>${CSS.replace(/\n/g, '')}</style>${o.ld ? `<script type="application/ld+json">${jsonLd(o.ld)}</script>` : ''}</head>`;

const topBar = (l: TLang, u: U, path: (x: TLang) => string) => `<a class="skip" href="#main">${esc(u.skip)}</a><header class="top"><div class="wrap">
<a class="brand" href="${l === 'en' ? '/' : `/?lang=${l}`}"><b>AA</b><span>${esc(NAME[l])}</span></a>
<nav class="langs" aria-label="${esc(u.menu)}">${T_LANGS.map(x => `<a href="${esc(path(x))}" hreflang="${x}" lang="${x}"${x === l ? ' aria-current="page"' : ''}>${esc(LANG_NAME[x])}</a>`).join('')}</nav></div></header>`;
const foot = (l: TLang, u: U) => `<footer><div class="wrap">© ${new Date().getUTCFullYear()} ${esc(NAME[l])} · <a href="/programs${l === 'en' ? '' : `?lang=${l}`}">${esc(u.all)}</a> · <a href="/privacy">Privacy</a></div></footer>`;
const md = (s: string) => renderMarkdown(s.replace(/^(#{1,4}) /gm, (_, h: string) => `${'#'.repeat(Math.min(6, h.length + 1))} `));
const plain = (s: string) => s.replace(/!\[[^\]]*\]\([^)]*\)/g, ' ').replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').replace(/[#*_>`~]/g, ' ').replace(/\s+/g, ' ').trim();
const clip = (s: string, n: number) => (s.length <= n ? s : `${s.slice(0, n - 1).replace(/\s+\S*$/, '')}…`);
const priceLabel = (p: Pick<Program, 'free' | 'prices'>, u: U) => (p.free || !p.prices.length ? u.free : p.prices.map(x => price(x.amount, x.currency)).join(' · '));
const whereLabel = (p: Program, l: TLang, u: U) => (p.location.mode === 'in_person' ? (l3(p.location.address, l).split('\n')[0] || u.inPerson) : p.location.mode === 'meet' ? u.meet : p.location.mode === 'zoom' ? u.zoom : u.online);

/* ------------------------------------------------------------------ the list */

export const renderProgramList = (list: ProgramSummary[], origin: string, l: TLang, tz: string) => {
  const u = UI[l];
  const path = (x: TLang) => `/programs${x === 'en' ? '' : `?lang=${x}`}`;
  const cards = list.map(p => `<a class="card item" href="${esc(programPath(p.slug, l))}">${p.cover ? `<img src="${esc(p.cover)}" alt="" loading="lazy" width="640" height="360" />` : ''}<div class="in">
<span class="eyebrow">${esc(p.kind === 'seminar' ? u.seminar : u.course)}</span><h2>${esc(l3(p.title, l))}</h2>${l3(p.summary, l) ? `<p class="muted" style="margin:0">${esc(l3(p.summary, l))}</p>` : ''}
<div class="muted">${p.startsAt ? `${esc(u.starts)}: <b style="color:#fff">${esc(when(p.startsAt, tz, l, { dateStyle: 'medium', timeStyle: 'short' }))}</b> · ` : ''}${esc(priceLabel(p, u))}</div></div></a>`).join('');
  const ld = { '@context': 'https://schema.org', '@type': 'ItemList', name: u.programs, itemListElement: list.map((p, i) => ({ '@type': 'ListItem', position: i + 1, url: `${origin}${programPath(p.slug)}`, name: l3(p.title) })) };
  return `${head({ l, title: `${u.programs} | ${NAME[l]}`, desc: u.programsSub, canonical: `${origin}${path(l)}`, origin, alternates: path, md: `${origin}/programs.md`, ld })}<body>${topBar(l, u, path)}
<main id="main" class="wrap"><section class="hero"><span class="eyebrow">${esc(NAME[l])}</span><h1>${esc(u.programs)}</h1><p class="sub">${esc(u.programsSub)}</p></section>
${list.length ? `<div class="list">${cards}</div>` : `<div class="card"><p>${esc(u.none)}</p></div>`}</main>${foot(l, u)}</body></html>`;
};

export const programListMarkdown = (list: ProgramSummary[], origin: string) =>
  toMarkdown(origin, '/programs', 'Programs & seminars', list.length
    ? list.map(p => `- [${l3(p.title)}](${origin}/programs/${p.slug}.md) — ${p.kind === 'seminar' ? 'Seminar' : 'Course'}${p.startsAt ? `, starts ${p.startsAt.slice(0, 10)}` : ''}${p.free || !p.prices.length ? ', free' : `, ${p.prices.map(x => price(x.amount, x.currency)).join(' / ')}`}: ${l3(p.summary)}`).join('\n')
    : 'No programs are open right now.');

/* ------------------------------------------------------------------ one program */

const parts = (ms: number) => { const s = Math.max(0, Math.floor(ms / 1000)); return [Math.floor(s / 86400), Math.floor((s % 86400) / 3600), Math.floor((s % 3600) / 60), s % 60]; };

export type ProgramView = { taken: number; tz: string; methods: number; settings: TutoringSettings | null; preview?: boolean };

export const programJsonLd = (p: Program, origin: string, l: TLang) => {
  const url = `${origin}${programPath(p.slug)}`;
  const start = programStart(p);
  const end = programEnd(p);
  const offers = p.free || !p.prices.length ? [{ '@type': 'Offer', price: 0, priceCurrency: 'BDT', url, availability: 'https://schema.org/InStock' }]
    : p.prices.map(x => ({ '@type': 'Offer', price: (x.amount / 100).toFixed(2), priceCurrency: x.currency, url, availability: 'https://schema.org/InStock', ...(p.opensAt ? { validFrom: p.opensAt } : {}) }));
  const location = p.location.mode === 'in_person' ? { '@type': 'Place', name: l3(p.location.address, l).split('\n')[0] || 'In person', address: l3(p.location.address, l) } : { '@type': 'VirtualLocation', url };
  const organizer = { '@type': 'Person', name: NAME.en, url: `${origin}/` };
  const image = p.cover ? abs(origin, p.cover) : undefined;
  if (p.kind === 'seminar') {
    return { '@context': 'https://schema.org', '@type': 'EducationEvent', name: l3(p.title, l), description: plain(l3(p.summary, l) || l3(p.description, l)).slice(0, 500), url, ...(image ? { image } : {}),
      ...(start ? { startDate: start } : {}), ...(end ? { endDate: end } : {}), eventStatus: 'https://schema.org/EventScheduled',
      eventAttendanceMode: p.location.mode === 'in_person' ? 'https://schema.org/OfflineEventAttendanceMode' : 'https://schema.org/OnlineEventAttendanceMode',
      location, organizer, ...(l3(p.teacher, l) ? { performer: { '@type': 'Person', name: l3(p.teacher, l) } } : {}), offers, inLanguage: l, isAccessibleForFree: p.free || !p.prices.length };
  }
  return { '@context': 'https://schema.org', '@type': 'Course', name: l3(p.title, l), description: plain(l3(p.summary, l) || l3(p.description, l)).slice(0, 500), url, ...(image ? { image } : {}),
    provider: organizer, inLanguage: l, isAccessibleForFree: p.free || !p.prices.length, offers,
    hasCourseInstance: { '@type': 'CourseInstance', courseMode: p.location.mode === 'in_person' ? 'Onsite' : 'Online', ...(start ? { startDate: start } : {}), ...(end ? { endDate: end } : {}), location, ...(l3(p.teacher, l) ? { instructor: { '@type': 'Person', name: l3(p.teacher, l) } } : {}), courseSchedule: { '@type': 'Schedule', repeatCount: p.sessions.length } },
    ...(p.faq.length ? { hasPart: { '@type': 'FAQPage', mainEntity: p.faq.map(f => ({ '@type': 'Question', name: l3(f.q, l), acceptedAnswer: { '@type': 'Answer', text: l3(f.a, l) } })) } } : {}) };
};

export const renderProgram = (p: Program, origin: string, l: TLang, v: ProgramView) => {
  const u = UI[l];
  const now = Date.now();
  const title = l3(p.title, l);
  const summary = l3(p.summary, l);
  const state: EnrolState = enrolState(p, v.taken, now);
  const left = p.seats > 0 ? Math.max(0, p.seats - v.taken) : null;
  const start = programStart(p);
  const close = closesAt(p);
  const sessions = sortedSessions(p);
  const path = (x: TLang) => programPath(p.slug, x);
  const desc = clip(summary || plain(l3(p.description, l)) || title, 160);
  const [dd, hh, mm, ss] = parts(close ? Date.parse(close) - now : 0);
  const timer = state === 'open' || state === 'waitlist'
    ? (close ? `<div class="timer" data-deadline="${esc(close)}"><span class="muted">${esc(u.closesIn)}</span><ol aria-live="off">${[[dd, u.d], [hh, u.h], [mm, u.m], [ss, u.s]].map(([n, lab]) => `<li><b>${String(n).padStart(2, '0')}</b><span>${esc(String(lab))}</span></li>`).join('')}</ol></div>` : '')
    : state === 'not_open' ? `<p class="msg warn">${esc(u.opensOn)} <b>${esc(when(p.opensAt, v.tz, l))}</b></p>`
    : `<p class="msg bad">${esc(state === 'full' ? u.full : u.closed)}</p>`;
  const prices = p.free ? [] : p.prices;
  const form = state === 'open' || state === 'waitlist' ? `<form id="reg" novalidate data-slug="${esc(p.slug)}" data-lang="${l}">
<label>${esc(u.name)}<input name="name" required maxlength="80" autocomplete="name" /></label>
<label>${esc(u.email)}<input name="email" type="email" required maxlength="120" autocomplete="email" /></label>
<label>${esc(u.phone)}<input name="phone" type="tel" required maxlength="30" autocomplete="tel" /></label>
<label>${esc(u.guardian)}<input name="guardian" maxlength="80" /></label>
${prices.length > 1 ? `<label>${esc(u.currency)}<select name="currency">${prices.map(x => `<option value="${esc(x.currency)}">${esc(price(x.amount, x.currency))}</option>`).join('')}</select></label>` : prices.length ? `<input type="hidden" name="currency" value="${esc(prices[0].currency)}" />` : ''}
${prices.length && p.promo ? `<label>${esc(u.promo)}<input name="promo" maxlength="32" autocapitalize="characters" /></label>` : ''}
<label>${esc(u.note)}<textarea name="note" rows="2" maxlength="600"></textarea></label>
<input class="hp" name="website" tabindex="-1" autocomplete="off" aria-hidden="true" />
<label class="chk"><input type="checkbox" name="consent" required /> <span>${esc(u.consent)}</span></label>
<button class="btn" type="submit" data-busy="${esc(u.sending)}">${esc(state === 'waitlist' ? u.waitlist : u.send)}</button>
<div id="regmsg" role="status" aria-live="polite"></div></form>` : '';

  const facts = [
    start ? [u.starts, when(start, v.tz, l, { dateStyle: 'medium', timeStyle: 'short' })] : null,
    [u.sessions, String(sessions.length)],
    [u.where, whereLabel(p, l, u)],
    [u.price, priceLabel(p, u)],
    [u.seats, left === null ? u.unlimited : String(left)],
  ].filter(Boolean) as string[][];
  const faq = p.faq.filter(f => l3(f.q, l) && l3(f.a, l));
  const statusBox = `<div id="mine" class="card" hidden data-labels="${esc(JSON.stringify({ status: u.status, confirmed: u.st_confirmed, pending_payment: u.st_pending_payment, waitlist: u.st_waitlist, cancelled: u.st_cancelled, payTitle: u.payTitle, method: u.method, tx: u.tx, sender: u.sender, submit: u.submit, submitted: u.submitted, holdUntil: u.holdUntil, join: u.join, receipt: u.receipt, fail: u.fail }))}"></div>`;

  const html = `${head({ l, title: `${clip(title, 60)} | ${NAME[l]}`, desc, canonical: `${origin}${path(l)}`, origin, image: p.cover ? abs(origin, p.cover) : undefined, noindex: v.preview || p.status !== 'published', alternates: path, md: `${origin}/programs/${p.slug}.md`, ld: programJsonLd(p, origin, l) })}
<body>${topBar(l, u, path)}<main id="main" class="wrap">
<section class="hero"><span class="eyebrow">${esc(p.kind === 'seminar' ? u.seminar : u.course)}</span><h1>${esc(title)}</h1>${summary ? `<p class="sub">${esc(summary)}</p>` : ''}
<div class="facts">${facts.map(([k, val]) => `<div class="fact"><span>${esc(k)}</span><b><bdi>${esc(val)}</bdi></b></div>`).join('')}</div>
<a class="btn" href="#register">${esc(state === 'waitlist' ? u.waitlist : u.register)}</a></section>
<div class="grid"><div>
${p.cover ? `<div class="cover"><img src="${esc(p.cover)}" alt="${esc(title)}" width="1280" height="640" fetchpriority="high" /></div>` : ''}
${statusBox}
${l3(p.description, l) ? `<article class="card prose"><h2>${esc(u.about)}</h2>${md(l3(p.description, l))}</article>` : ''}
${sessions.length ? `<section class="card"><h2>${esc(u.schedule)}</h2><p class="muted">${esc(u.yourTime)} <span class="tzname">${esc(v.tz)}</span></p><ol class="sched">${sessions.map((sx, i) => `<li><span class="n">${i + 1}</span><span><b data-iso="${esc(sx.start)}" data-lang="${l}">${esc(when(sx.start, v.tz, l))}</b><br /><small>${sx.minutes} ${esc(u.minutes)}${l3(sx.title, l) ? ` · ${esc(l3(sx.title, l))}` : ''}</small></span></li>`).join('')}</ol></section>` : ''}
${l3(p.teacher, l) || p.location.mode === 'in_person' ? `<section class="card">${l3(p.teacher, l) ? `<h3>${esc(u.teacher)}</h3><p>${esc(l3(p.teacher, l))}</p>` : ''}${p.location.mode === 'in_person' && l3(p.location.address, l) ? `<h3>${esc(u.where)}</h3><p style="white-space:pre-line">${esc(l3(p.location.address, l))}</p>` : ''}</section>` : ''}
${faq.length ? `<section class="card"><h2>${esc(u.faq)}</h2>${faq.map(f => `<details><summary>${esc(l3(f.q, l))}</summary><p>${esc(l3(f.a, l))}</p></details>`).join('')}</section>` : ''}
</div><aside class="side" id="register"><div class="card"><h2>${esc(u.registerTitle)}</h2>
<div class="price">${p.free || !p.prices.length ? esc(u.free) : p.prices.map(x => `<bdi>${esc(price(x.amount, x.currency))}</bdi>`).join(' · ')}</div>${left !== null && state !== 'closed' ? `<p class="muted">${esc(u.seats)}: <b style="color:#fff">${left}</b></p>` : ''}
${timer}${form}</div></aside></div></main>${foot(l, u)}
<script>${SCRIPT.replace(/\n\s*/g, '\n')}</script></body></html>`;
  return html;
};

/** The page's own script: countdown, local times, the form, and the registrant's status / payment box (?r=token). */
const SCRIPT = `(function(){
var $=function(s,r){return (r||document).querySelector(s)};
var t=$('.timer[data-deadline]');if(t){var end=Date.parse(t.getAttribute('data-deadline'));var bs=t.querySelectorAll('b');setInterval(function(){var s=Math.max(0,Math.floor((end-Date.now())/1000));[Math.floor(s/86400),Math.floor(s%86400/3600),Math.floor(s%3600/60),s%60].forEach(function(n,i){if(bs[i])bs[i].textContent=String(n).padStart(2,'0')});if(s<=0)location.reload()},1000)}
try{var tz=Intl.DateTimeFormat().resolvedOptions().timeZone;if(tz){document.querySelectorAll('[data-iso]').forEach(function(el){var l=el.getAttribute('data-lang');el.textContent=new Intl.DateTimeFormat(l==='bn'?'bn-BD':l==='ar'?'ar-u-nu-latn':'en-GB',{dateStyle:'full',timeStyle:'short'}).format(new Date(el.getAttribute('data-iso')))});var n=$('.tzname');if(n)n.textContent=tz}}catch(e){}
var esc=function(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})};
var post=function(a,b){return fetch('/api/blog?action='+a,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(b)}).then(function(r){return r.json().then(function(j){if(!r.ok)throw new Error(j.error||'Error');return j})})};
var mine=$('#mine');var L=mine?JSON.parse(mine.getAttribute('data-labels')):{};
var token=new URLSearchParams(location.search).get('r');
function show(tok){fetch('/api/blog?action=program_reg&token='+encodeURIComponent(tok)).then(function(r){return r.ok?r.json():null}).then(function(j){if(!j||!mine)return;var g=j.reg;var cls=g.status==='confirmed'?'b-ok':g.status==='cancelled'?'b-bad':'b-warn';
var h='<h2>'+esc(L.status)+'</h2><p><b>'+esc(g.name)+'</b> · <span class="badge '+cls+'">'+esc(L[g.status]||g.status)+'</span></p>';
if(g.join)h+='<p>'+esc(L.join)+': <a href="'+esc(g.join)+'" target="_blank" rel="noopener">'+esc(g.join)+'</a></p>';
if(g.payment){h+='<p class="muted">'+esc(g.payment.amount)+(g.payment.receipt?' · '+esc(L.receipt)+' '+esc(g.payment.receipt):'')+'</p>';
if(g.status==='pending_payment'&&!g.payment.txId){h+='<p class="muted">'+esc(L.holdUntil)+' '+esc(new Date(g.payment.expiresAt).toLocaleString())+'</p><h3>'+esc(L.payTitle)+'</h3>'+g.payment.methods.map(function(m){return '<p><b>'+esc(m.label)+':</b> '+esc(m.account)+'</p>'}).join('')+'<form id="pay"><label>'+esc(L.method)+'<select name="method">'+g.payment.methods.map(function(m){return '<option value="'+esc(m.id)+'">'+esc(m.label)+'</option>'}).join('')+'</select></label><label>'+esc(L.tx)+'<input name="txId" required maxlength="40"></label><label>'+esc(L.sender)+'<input name="sender" maxlength="40"></label><button class="btn" type="submit">'+esc(L.submit)+'</button><div id="paymsg" role="status"></div></form>'}
else if(g.status==='pending_payment')h+='<p class="msg ok">'+esc(L.submitted)+'</p>'}
mine.innerHTML=h;mine.hidden=false;if(g.status==='pending_payment'&&g.payment&&!g.payment.txId)payOnline(tok);var pf=$('#pay');if(pf)pf.addEventListener('submit',function(e){e.preventDefault();var d=Object.fromEntries(new FormData(pf));d.token=tok;post('program_pay',d).then(function(){show(tok)}).catch(function(x){$('#paymsg').innerHTML='<p class="msg bad">'+esc(x.message)+'</p>'})});
if(location.hash!=='#register')mine.scrollIntoView({behavior:'smooth',block:'start'})})}
function payOnline(tok){var lg=document.documentElement.lang||'en';fetch('/api/blog?action=pay_offer&purpose=program&lang='+lg+'&k='+encodeURIComponent(tok)).then(function(r){return r.ok?r.json():null}).then(function(o){if(!o||!o.on||$('#payon'))return;var d=document.createElement('div');d.id='payon';d.innerHTML='<p><button class="btn" type="button">'+esc(o.label)+' · '+esc(o.amount)+'</button></p><p class="muted">'+esc(o.methods)+(o.test?' · '+esc(o.test_note):'')+'</p><p class="muted">'+esc(o.manual)+'</p><div role="status"></div>';var at=mine.querySelector('h3');mine.insertBefore(d,at);var b=d.querySelector('button');b.addEventListener('click',function(){b.disabled=true;b.textContent=o.busy;fetch('/api/blog?action=pay_start',{method:'POST',headers:{'Content-Type':'application/json','X-Requested-With':'portfolio-pay'},body:JSON.stringify({purpose:'program',k:tok,lang:lg})}).then(function(r){return r.json().then(function(j){if(!r.ok)throw new Error(j.error||'Error');location.href=j.url})}).catch(function(x){b.disabled=false;b.textContent=o.label+' · '+o.amount;d.querySelector('[role=status]').innerHTML='<p class="msg bad">'+esc(x.message)+'</p>'})})}).catch(function(){})}
if(token)show(token);
var f=$('#reg');if(f)f.addEventListener('submit',function(e){e.preventDefault();var m=$('#regmsg');if(!f.reportValidity())return;var b=f.querySelector('button');var label=b.textContent;b.disabled=true;b.textContent=b.getAttribute('data-busy');
var d=Object.fromEntries(new FormData(f));d.slug=f.getAttribute('data-slug');d.lang=f.getAttribute('data-lang');d.consent=!!d.consent;
post('program_register',d).then(function(j){f.reset();m.innerHTML='<p class="msg '+(j.reg.status==='confirmed'?'ok':'warn')+'">'+esc(j.message)+'</p>';if(j.token){var u=new URL(location.href);u.searchParams.set('r',j.token);history.replaceState(null,'',u);show(j.token)}})
.catch(function(x){m.innerHTML='<p class="msg bad">'+esc(x.message)+'</p>'}).finally(function(){b.disabled=false;b.textContent=label})});
})();`;

/** What the form says after registering. */
export const regMessage = (l: TLang, status: string, existing: boolean) => {
  const u = UI[l];
  return existing ? u.already : status === 'confirmed' ? u.okConfirmed : status === 'waitlist' ? u.okWaitlist : u.okPending;
};

export const programMarkdown = (p: Program, origin: string, tz: string, taken: number) => {
  const u = UI.en;
  const state = enrolState(p, taken);
  const body = [
    `${p.kind === 'seminar' ? 'Seminar' : 'Course'}${l3(p.teacher) ? ` with ${l3(p.teacher)}` : ''}.`,
    l3(p.summary) ? `> ${l3(p.summary)}` : '',
    `- Fee: ${priceLabel(p, u)}\n- Where: ${whereLabel(p, 'en', u)}\n- Sessions: ${p.sessions.length}\n- Registration: ${state === 'open' ? `open${closesAt(p) ? ` until ${closesAt(p)}` : ''}` : state === 'waitlist' ? 'full (waitlist open)' : state === 'not_open' ? `opens ${p.opensAt}` : 'closed'}${p.seats ? `\n- Seats: ${p.seats} (${Math.max(0, p.seats - taken)} left)` : ''}`,
    l3(p.description) ? `## About\n\n${l3(p.description)}` : '',
    p.sessions.length ? `## Schedule (${tz})\n\n${sortedSessions(p).map((sx, i) => `${i + 1}. ${when(sx.start, tz, 'en')} — ${sx.minutes} min${l3(sx.title) ? ` · ${l3(sx.title)}` : ''}`).join('\n')}` : '',
    p.faq.length ? `## FAQ\n\n${p.faq.map(f => `**${l3(f.q)}**\n\n${l3(f.a)}`).join('\n\n')}` : '',
    `Register on the web page: ${origin}${programPath(p.slug)}`,
  ].filter(Boolean).join('\n\n');
  return toMarkdown(origin, programPath(p.slug), l3(p.title), body);
};

export const programNotFound = (origin: string, l: TLang) => {
  const u = UI[l];
  return `${head({ l, title: `${u.closed} | ${NAME[l]}`, desc: u.none, canonical: `${origin}/programs`, origin, noindex: true })}<body>${topBar(l, u, x => `/programs${x === 'en' ? '' : `?lang=${x}`}`)}
<main id="main" class="wrap"><section class="hero"><h1>${esc(u.programs)}</h1><p class="sub">${esc(u.none)}</p><a class="btn" href="/programs${l === 'en' ? '' : `?lang=${l}`}">${esc(u.all)}</a></section></main>${foot(l, u)}</body></html>`;
};

/* ------------------------------------------------------------------ certificates */

const CT = {
  en: { title: 'Certificate', of: 'of Completion', certify: 'This is to certify that', done: 'has successfully completed', hours: (h: number) => `${h} hours`, sessions: (n: number) => `${n} sessions`, on: 'Date', no: 'No.', check: 'Check at' },
  bn: { title: 'সনদপত্র', of: 'সমাপ্তির', certify: 'এই মর্মে প্রত্যয়ন করা যাচ্ছে যে', done: 'সফলভাবে সম্পন্ন করেছেন', hours: (h: number) => `${h} ঘণ্টা`, sessions: (n: number) => `${n}টি সেশন`, on: 'তারিখ', no: 'নং', check: 'যাচাই করুন' },
  ar: { title: 'شهادة', of: 'إتمام', certify: 'نشهد بأنّ', done: 'قد أتمّ بنجاح', hours: (h: number) => `${h} ساعة`, sessions: (n: number) => `${n} جلسة`, on: 'التاريخ', no: 'رقم', check: 'تحقّق عبر' },
};

const qrSvg = (text: string) => { const q = qrcode(0, 'M'); q.addData(text); q.make(); return q.createSvgTag({ cellSize: 3, margin: 0, scalable: true }); };

/** The certificate itself (A4 landscape), shared by the check page and the dashboard's print view. */
export const certificateArt = (c: Certificate, origin: string, cfg: TutoringSettings['certificates']) => {
  const l = c.lang;
  const t = CT[l];
  const url = `${origin}/certificates/${c.number}`;
  const signer = cfg.signerName || NAME[l];
  const date = new Intl.DateTimeFormat(LOCALE[l], { dateStyle: 'long', timeZone: 'UTC' }).format(new Date(`${c.issuedOn}T00:00:00Z`));
  const meta = [c.hours ? t.hours(c.hours) : '', c.sessions ? t.sessions(c.sessions) : ''].filter(Boolean).join(' · ');
  return `<div class="cert cert-${c.template}" lang="${l}" dir="${l === 'ar' ? 'rtl' : 'ltr'}"><div class="frame">
<div class="org">${esc(cfg.org || NAME[l])}</div><div class="ct">${esc(t.title)}</div><div class="of">${esc(t.of)}</div>
<p class="certify">${esc(t.certify)}</p><div class="who">${esc(c.studentName)}</div><p class="certify">${esc(t.done)}</p>
<div class="course">${esc(l3(c.course, l))}</div>${meta ? `<p class="meta">${esc(meta)}</p>` : ''}
<div class="foot"><div class="sig">${cfg.signature ? `<img src="${esc(cfg.signature)}" alt="" />` : '<span class="line"></span>'}<b>${esc(signer)}</b>${cfg.signerTitle ? `<small>${esc(cfg.signerTitle)}</small>` : ''}</div>
<div class="when"><small>${esc(t.on)}</small><b>${esc(date)}</b><small>${esc(t.no)} ${esc(c.number)}</small></div>
<div class="qr" title="${esc(url)}">${qrSvg(url)}<small>${esc(t.check)} ${esc(url.replace(/^https?:\/\//, ''))}</small></div></div></div></div>`;
};

export const CERT_CSS = `.cert{width:297mm;max-width:100%;aspect-ratio:297/210;margin:0 auto;background:#fffdf7;color:#1e1b2e;font-family:"Plus Jakarta Sans",system-ui,sans-serif;position:relative;box-shadow:0 20px 60px -20px rgba(0,0,0,.6)}
.cert[lang=bn]{font-family:"Hind Siliguri",sans-serif}.cert[lang=ar]{font-family:"Noto Kufi Arabic",sans-serif}
.cert .frame{position:absolute;inset:5%;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;gap:.4em;font-size:clamp(9px,1.45vw,16px)}
.cert .org{font-weight:700;letter-spacing:.2em;text-transform:uppercase;font-size:.9em;color:#7e22ce}.cert .ct{font-family:Outfit,serif;font-size:3.4em;font-weight:800;line-height:1;color:#1e1b2e}
.cert .of{font-size:1.2em;letter-spacing:.3em;text-transform:uppercase;color:#a16207}.cert .certify{margin:.4em 0 0;color:#57534e}
.cert .who{font-family:Outfit,serif;font-size:2.8em;font-weight:700;color:#581c87;border-bottom:2px solid #d4af37;padding:0 1.2em .1em;margin:.1em 0}
.cert .course{font-size:1.6em;font-weight:700;color:#1e1b2e;max-width:80%}.cert .meta{color:#57534e;margin:0}
.cert .foot{position:absolute;bottom:0;left:0;right:0;display:flex;justify-content:space-between;align-items:flex-end;gap:1em}
.cert .sig,.cert .when,.cert .qr{display:flex;flex-direction:column;align-items:center;gap:.15em;min-width:9em}.cert .sig img{max-height:3.4em;max-width:10em;object-fit:contain}.cert .line{display:block;width:10em;border-bottom:1px solid #1e1b2e;height:2.6em}
.cert small{color:#78716c;font-size:.75em}.cert .qr svg{width:5.5em;height:5.5em}.cert .qr small{max-width:12em;word-break:break-all}
.cert-classic{border:10px double #b8860b;outline:2px solid #b8860b;outline-offset:-22px}.cert-classic .frame{inset:7%}
.cert-modern{background:linear-gradient(135deg,#faf5ff 0%,#fff 45%,#fdf4ff 100%);border-left:18px solid #9333ea}.cert-modern[dir=rtl]{border-left:0;border-right:18px solid #9333ea}.cert-modern .who{border-color:#d946ef}.cert-modern .of{color:#c026d3}
.cert-minimal{background:#fff;border:1px solid #e7e5e4}.cert-minimal .org,.cert-minimal .who{color:#1e1b2e}.cert-minimal .who{border-color:#1e1b2e}.cert-minimal .of{color:#78716c}
@media print{@page{size:A4 landscape;margin:0}body{background:#fff!important}body::before{display:none}.cert{width:297mm;height:210mm;box-shadow:none}.noprint{display:none!important}}`;

/** /certificates/<number>: the check page (noindex). A valid certificate also shows the certificate itself, printable. */
export const renderCertificatePage = (c: Certificate | null, number: string, origin: string, l: TLang, cfg: TutoringSettings['certificates'], print = false) => {
  const u = UI[l];
  const path = (x: TLang) => `/certificates/${number}${x === 'en' ? '' : `?lang=${x}`}`;
  const state = !c ? 'unknown' : c.status === 'revoked' ? 'revoked' : 'valid';
  const box = !c ? `<p class="msg bad">${esc(u.unknown)}</p>`
    : `<p><span class="badge ${state === 'valid' ? 'b-ok' : 'b-bad'}">${esc(state === 'valid' ? u.valid : u.revoked)}</span></p>
<dl class="facts" style="grid-template-columns:repeat(auto-fit,minmax(180px,1fr))"><div class="fact"><span>${esc(u.holder)}</span><b>${esc(c.studentName)}</b></div><div class="fact"><span>${esc(u.program)}</span><b>${esc(l3(c.course, l))}</b></div>
<div class="fact"><span>${esc(u.issued)}</span><b>${esc(day(`${c.issuedOn}T12:00:00Z`, 'UTC', l))}</b></div><div class="fact"><span>${esc(u.certNo)}</span><b dir="ltr">${esc(c.number)}</b></div></dl>`;
  return `${head({ l, title: `${u.certTitle} ${number} | ${NAME[l]}`, desc: u.certTitle, canonical: `${origin}${path('en')}`, origin, noindex: true })}<body>${print ? '' : topBar(l, u, path)}
<style>${CERT_CSS.replace(/\n/g, '')}</style><main id="main" class="wrap">${print ? '' : `<section class="hero noprint"><span class="eyebrow">${esc(u.certNo)} <bdi>${esc(number)}</bdi></span><h1>${esc(u.certTitle)}</h1>${box}${c && state === 'valid' ? `<p><button class="btn ghost" type="button" onclick="print()">${esc(u.print)}</button></p>` : ''}</section>`}
${print && c && state === 'valid' ? `<h1 class="skip">${esc(u.certTitle)}</h1>` : ''}${c && state === 'valid' ? certificateArt(c, origin, cfg) : print ? `<h1>${esc(u.certTitle)}</h1>${box}` : ''}</main>${print ? '<script>addEventListener("load",function(){setTimeout(print,400)})</script>' : foot(l, u)}</body></html>`;
};

