/**
 * Public pages of Community work, rendered on the server as small self-contained HTML in the look of /programs:
 * the campaigns list (/campaigns), one campaign with its progress, story, gallery, impact report, donor list and
 * donate form (/campaigns/<slug>), the printable impact report (/campaigns/<slug>/report), the general donate page
 * (/donate), the volunteer sign-up (/volunteer) and the donor's private status / receipt page (/donation?t=…).
 * ?lang=bn|ar on every page (Arabic right-to-left). One <h1> per page, JSON-LD, Markdown twins for agents.
 * Funds are shown side by side and never added together (zakat stays apart everywhere).
 */
import { renderMarkdown } from '../../../shared/markdown.js';
import { currencyOf } from '../../../shared/billing.js';
import { toMarkdown } from '../agent.js';
import {
  C_LANGS, FUNDS, campaignPath, fundBalances, fundName, fundNote, progressSegments, t3,
  type CLang, type Campaign, type CampaignSummary, type CommunitySettings, type Donation, type Fund, type FundAmounts, type PublicDonor, type Spending,
} from '../../../shared/community.js';
import { QR_METHOD, type PayInfo } from './common.js';

const esc = (s: unknown) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
const jsonLd = (o: unknown) => JSON.stringify(o).replace(/</g, '\\u003c');
const abs = (origin: string, u: string) => (!u ? '' : /^https?:\/\//i.test(u) ? u : origin + (u.startsWith('/') ? u : '/' + u));
const LOCALE: Record<CLang, string> = { en: 'en-GB', bn: 'bn-BD', ar: 'ar-u-nu-latn' };
const NAME: Record<CLang, string> = { en: 'Al Amin', bn: 'আল আমিন', ar: 'الأمين' };
const LANG_NAME: Record<CLang, string> = { en: 'English', bn: 'বাংলা', ar: 'العربية' };
const q = (l: CLang, sep = '?') => (l === 'en' ? '' : `${sep}lang=${l}`);
export const siteName = (name: string, l: CLang) => (name && name !== 'Al Amin' ? name : NAME[l]);
const day = (ymd: string, l: CLang) => { try { return new Intl.DateTimeFormat(LOCALE[l], { dateStyle: 'medium', timeZone: 'UTC' }).format(new Date(`${ymd.slice(0, 10)}T00:00:00Z`)); } catch { return ymd; } };
/** 1500.5 BDT (minor 150050) → "৳1,500.50"; whole amounts without decimals. */
export const amt = (minor: number, code: string) => {
  const c = currencyOf(code);
  const major = minor / 10 ** c.decimals;
  const n = new Intl.NumberFormat('en-US', { minimumFractionDigits: Number.isInteger(major) ? 0 : c.decimals, maximumFractionDigits: c.decimals }).format(major);
  return `${c.symbol === c.code ? `${c.code} ` : c.symbol}${n}`;
};

export const UI = {
  en: {
    campaigns: 'Campaigns', campaignsSub: 'Iftar, qurbani, winter clothes, relief — the work we do together. Every amount shown is checked money only.',
    none: 'No campaigns right now. Please check again soon.', running: 'Running', completed: 'Completed', goal: 'Goal', of: 'of', raised: 'Received so far', noGoal: 'No fixed goal',
    starts: 'Starts', ends: 'Ends', donate: 'Donate', donateTitle: 'Give to this campaign', donateNow: 'Donate now', story: 'The story', gallery: 'Photos',
    impact: 'Impact report', collected: 'Received', spent: 'Spent', balance: 'Balance', people: 'People helped', reportPrint: 'Printable report', fund: 'Fund', what: 'What', date: 'Date', amount: 'Amount',
    donors: 'Donors', anonymous: 'Anonymous', noDonors: 'Be the first to give.', closed: 'This campaign is not taking donations now.', volunteer: 'Volunteer with us', volunteerTitle: 'Become a volunteer',
    generalTitle: 'Donate', generalSub: 'Give to a campaign, or where it is needed most. Zakat is always kept in its own fund.', anyCampaign: 'Where most needed', campaign: 'Campaign',
    chooseFund: 'Choose the fund', yourAmount: 'Amount', name: 'Your name', anon: 'Give anonymously (your name is never shown)', showName: 'Show my name on the donor list',
    publicName: 'Name for the list (optional — your first name otherwise)', phone: 'Phone / WhatsApp (for the receipt)', email: 'Email (for the receipt)', message: 'Message (optional)',
    payTitle: 'How to pay', payHow: 'Send the amount with one of these, then tell us the transaction ID below.', qr: 'Scan to pay', method: 'How you paid', tx: 'Transaction ID', sender: 'Sent from (number or name, optional)',
    send: 'I have paid — send', sending: 'Sending…', online: 'Pay online', orOnline: 'Or pay online by card or mobile wallet.', fail: 'Could not send. Please try again.',
    thanks: 'Thank you! We will check your payment and send your receipt.', yourLink: 'Your donation page (keep this link)', noPay: 'Giving online is not set up yet. Please contact us to give.',
    volSub: 'Help with distributions, packing, transport and more. We will contact you on WhatsApp.', area: 'Area / city', skills: 'Skills (driving, cooking, packing …)', availability: 'When you are free',
    volCampaign: 'Campaign (optional)', anyWork: 'Any campaign', volMsg: 'Anything else? (optional)', volSend: 'Sign up', volThanks: 'Thank you for signing up! We will contact you soon.', volConsent: 'I agree to be contacted about volunteering.',
    status: 'Your donation', st_pending: 'Waiting for your payment', st_submitted: 'Payment sent — being checked', st_verified: 'Received — thank you', st_rejected: 'We could not find this payment',
    receipt: 'Donation receipt', receiptNo: 'Receipt number', donor: 'Donor', paidWith: 'Paid with', for: 'For', received: 'Received on', print: 'Print / save as PDF',
    zakatReceipt: 'ZAKAT RECEIPT', zakatLine: 'This amount was received as ZAKAT. It is kept in a separate zakat fund and given only to those eligible for zakat.',
    notZakat: 'This is not zakat; it is kept apart from the zakat fund.', reg: 'Registration', submitPay: 'Send payment details', reason: 'Note',
    home: 'Home', menu: 'Languages', all: 'All campaigns', skip: 'Skip to content', notFound: 'Not found', reportOf: 'Impact report', funds: 'Funds', sum: 'Collected per fund',
    by: 'By', share: 'Share',
  },
  bn: {
    campaigns: 'কর্মসূচি', campaignsSub: 'ইফতার, কোরবানি, শীতবস্ত্র, ত্রাণ — একসাথে আমাদের কাজ। দেখানো প্রতিটি অঙ্ক যাচাই করা টাকা।',
    none: 'এই মুহূর্তে কোনো কর্মসূচি নেই। শিগগিরই আবার দেখুন।', running: 'চলমান', completed: 'সম্পন্ন', goal: 'লক্ষ্য', of: 'এর মধ্যে', raised: 'এ পর্যন্ত এসেছে', noGoal: 'নির্দিষ্ট লক্ষ্য নেই',
    starts: 'শুরু', ends: 'শেষ', donate: 'অনুদান দিন', donateTitle: 'এই কর্মসূচিতে দান করুন', donateNow: 'এখনই দান করুন', story: 'বিস্তারিত', gallery: 'ছবি',
    impact: 'হিসাব ও প্রভাব', collected: 'এসেছে', spent: 'খরচ', balance: 'বাকি', people: 'উপকৃত মানুষ', reportPrint: 'প্রিন্টযোগ্য রিপোর্ট', fund: 'তহবিল', what: 'কী', date: 'তারিখ', amount: 'পরিমাণ',
    donors: 'দাতাগণ', anonymous: 'নাম প্রকাশে অনিচ্ছুক', noDonors: 'প্রথম দাতা হোন।', closed: 'এই কর্মসূচিতে এখন অনুদান নেওয়া হচ্ছে না।', volunteer: 'স্বেচ্ছাসেবক হোন', volunteerTitle: 'স্বেচ্ছাসেবক হিসেবে যোগ দিন',
    generalTitle: 'অনুদান দিন', generalSub: 'কোনো কর্মসূচিতে, অথবা যেখানে সবচেয়ে বেশি প্রয়োজন সেখানে দিন। যাকাত সবসময় আলাদা তহবিলে রাখা হয়।', anyCampaign: 'যেখানে বেশি প্রয়োজন', campaign: 'কর্মসূচি',
    chooseFund: 'তহবিল বেছে নিন', yourAmount: 'পরিমাণ', name: 'আপনার নাম', anon: 'নাম প্রকাশ না করে দিন (আপনার নাম কোথাও দেখানো হবে না)', showName: 'দাতাদের তালিকায় আমার নাম দেখাবেন',
    publicName: 'তালিকার জন্য নাম (ঐচ্ছিক — না দিলে আপনার নামের প্রথম অংশ)', phone: 'ফোন / WhatsApp (রসিদের জন্য)', email: 'ইমেইল (রসিদের জন্য)', message: 'বার্তা (ঐচ্ছিক)',
    payTitle: 'কীভাবে পাঠাবেন', payHow: 'নিচের যেকোনোটিতে টাকা পাঠিয়ে ট্রানজেকশন আইডি দিন।', qr: 'স্ক্যান করে পাঠান', method: 'কীভাবে পাঠিয়েছেন', tx: 'ট্রানজেকশন আইডি', sender: 'যে নম্বর/নাম থেকে পাঠিয়েছেন (ঐচ্ছিক)',
    send: 'টাকা পাঠিয়েছি — জমা দিন', sending: 'পাঠানো হচ্ছে…', online: 'অনলাইনে পেমেন্ট', orOnline: 'অথবা কার্ড বা মোবাইল ওয়ালেটে অনলাইনে দিন।', fail: 'পাঠানো যায়নি। আবার চেষ্টা করুন।',
    thanks: 'জাযাকাল্লাহু খাইরান! পেমেন্ট যাচাই করে আপনাকে রসিদ পাঠানো হবে।', yourLink: 'আপনার অনুদানের পেজ (লিংকটি রেখে দিন)', noPay: 'অনলাইনে দানের ব্যবস্থা এখনো চালু হয়নি। দান করতে যোগাযোগ করুন।',
    volSub: 'বিতরণ, প্যাকিং, পরিবহনসহ নানা কাজে সাহায্য করুন। আমরা WhatsApp-এ যোগাযোগ করব।', area: 'এলাকা / শহর', skills: 'দক্ষতা (গাড়ি চালানো, রান্না, প্যাকিং …)', availability: 'কখন সময় দিতে পারবেন',
    volCampaign: 'কর্মসূচি (ঐচ্ছিক)', anyWork: 'যেকোনো কর্মসূচি', volMsg: 'আর কিছু? (ঐচ্ছিক)', volSend: 'নাম লেখান', volThanks: 'নাম লেখানোর জন্য ধন্যবাদ! শিগগিরই যোগাযোগ করা হবে।', volConsent: 'স্বেচ্ছাসেবার বিষয়ে আমার সাথে যোগাযোগে আমি সম্মত।',
    status: 'আপনার অনুদান', st_pending: 'আপনার পেমেন্টের অপেক্ষায়', st_submitted: 'পেমেন্ট পাঠানো হয়েছে — যাচাই চলছে', st_verified: 'গৃহীত — জাযাকাল্লাহু খাইরান', st_rejected: 'এই পেমেন্টটি খুঁজে পাওয়া যায়নি',
    receipt: 'অনুদানের রসিদ', receiptNo: 'রসিদ নম্বর', donor: 'দাতা', paidWith: 'যেভাবে পাঠানো', for: 'যে কাজে', received: 'গ্রহণের তারিখ', print: 'প্রিন্ট / PDF সংরক্ষণ',
    zakatReceipt: 'যাকাতের রসিদ', zakatLine: 'এই অর্থ যাকাত হিসেবে গ্রহণ করা হয়েছে। এটি আলাদা যাকাত তহবিলে রাখা হয় এবং শুধু যাকাতের হকদারদের দেওয়া হয়।',
    notZakat: 'এটি যাকাত নয়; যাকাত তহবিল থেকে আলাদা রাখা হয়।', reg: 'নিবন্ধন', submitPay: 'পেমেন্টের তথ্য পাঠান', reason: 'মন্তব্য',
    home: 'হোম', menu: 'ভাষা', all: 'সব কর্মসূচি', skip: 'মূল অংশে যান', notFound: 'পাওয়া যায়নি', reportOf: 'হিসাব ও প্রভাবের রিপোর্ট', funds: 'তহবিল', sum: 'তহবিল অনুযায়ী আদায়',
    by: 'পরিচালনায়', share: 'শেয়ার',
  },
  ar: {
    campaigns: 'الحملات', campaignsSub: 'إفطار، أضاحي، ملابس شتوية، إغاثة — عملنا معًا. كل مبلغ معروض هو مال تم التحقق منه.',
    none: 'لا توجد حملات الآن. يُرجى المراجعة قريبًا.', running: 'جارية', completed: 'مكتملة', goal: 'الهدف', of: 'من', raised: 'المستلم حتى الآن', noGoal: 'بلا هدف محدد',
    starts: 'تبدأ', ends: 'تنتهي', donate: 'تبرّع', donateTitle: 'تبرّع لهذه الحملة', donateNow: 'تبرّع الآن', story: 'القصة', gallery: 'الصور',
    impact: 'تقرير الأثر', collected: 'المستلم', spent: 'المصروف', balance: 'الرصيد', people: 'المستفيدون', reportPrint: 'تقرير للطباعة', fund: 'الصندوق', what: 'البند', date: 'التاريخ', amount: 'المبلغ',
    donors: 'المتبرعون', anonymous: 'فاعل خير', noDonors: 'كن أول المتبرعين.', closed: 'هذه الحملة لا تستقبل تبرعات الآن.', volunteer: 'تطوّع معنا', volunteerTitle: 'كن متطوعًا',
    generalTitle: 'تبرّع', generalSub: 'تبرّع لحملة، أو حيث تشتد الحاجة. الزكاة تُحفظ دائمًا في صندوقها الخاص.', anyCampaign: 'حيث تشتد الحاجة', campaign: 'الحملة',
    chooseFund: 'اختر الصندوق', yourAmount: 'المبلغ', name: 'اسمك', anon: 'تبرّع دون ذكر اسمك (لن يظهر اسمك أبدًا)', showName: 'أظهر اسمي في قائمة المتبرعين',
    publicName: 'الاسم في القائمة (اختياري — وإلا اسمك الأول)', phone: 'الهاتف / واتساب (للإيصال)', email: 'البريد الإلكتروني (للإيصال)', message: 'رسالة (اختياري)',
    payTitle: 'طريقة الدفع', payHow: 'أرسل المبلغ بإحدى هذه الطرق ثم اكتب رقم العملية أدناه.', qr: 'امسح للدفع', method: 'طريقة الدفع', tx: 'رقم العملية', sender: 'أُرسل من (رقم أو اسم، اختياري)',
    send: 'دفعت — أرسل', sending: 'جارٍ الإرسال…', online: 'ادفع عبر الإنترنت', orOnline: 'أو ادفع عبر الإنترنت بالبطاقة أو المحفظة.', fail: 'تعذّر الإرسال. حاول مرة أخرى.',
    thanks: 'جزاكم الله خيرًا! سنتحقق من الدفع ونرسل إيصالك.', yourLink: 'صفحة تبرعك (احتفظ بهذا الرابط)', noPay: 'التبرع عبر الإنترنت غير مُعدّ بعد. تواصل معنا للتبرع.',
    volSub: 'ساعد في التوزيع والتعبئة والنقل وغيرها. سنتواصل معك عبر واتساب.', area: 'المنطقة / المدينة', skills: 'المهارات (قيادة، طبخ، تعبئة …)', availability: 'أوقات فراغك',
    volCampaign: 'الحملة (اختياري)', anyWork: 'أي حملة', volMsg: 'شيء آخر؟ (اختياري)', volSend: 'سجّل', volThanks: 'شكرًا لتسجيلك! سنتواصل معك قريبًا.', volConsent: 'أوافق على التواصل معي بخصوص التطوع.',
    status: 'تبرعك', st_pending: 'بانتظار دفعك', st_submitted: 'تم إرسال الدفع — قيد التحقق', st_verified: 'تم الاستلام — جزاكم الله خيرًا', st_rejected: 'لم نعثر على هذا الدفع',
    receipt: 'إيصال تبرع', receiptNo: 'رقم الإيصال', donor: 'المتبرع', paidWith: 'طريقة الدفع', for: 'لصالح', received: 'تاريخ الاستلام', print: 'طباعة / حفظ PDF',
    zakatReceipt: 'إيصال زكاة', zakatLine: 'استُلم هذا المبلغ زكاةً، ويُحفظ في صندوق زكاة منفصل ولا يُعطى إلا لمستحقي الزكاة.',
    notZakat: 'هذا المبلغ ليس زكاة؛ ويُحفظ بعيدًا عن صندوق الزكاة.', reg: 'رقم التسجيل', submitPay: 'أرسل بيانات الدفع', reason: 'ملاحظة',
    home: 'الرئيسية', menu: 'اللغات', all: 'كل الحملات', skip: 'انتقل إلى المحتوى', notFound: 'غير موجود', reportOf: 'تقرير الأثر', funds: 'الصناديق', sum: 'المستلم حسب الصندوق',
    by: 'بإشراف', share: 'مشاركة',
  },
} satisfies Record<CLang, Record<string, string>>;
type U = typeof UI.en;

const FUND_COLOR: Record<Fund, string> = { general: '#a855f7', sadaqah: '#38bdf8', zakat: '#34d399' };

const fonts = (l: CLang) => {
  const fam = ['Outfit:wght@600;700;800', 'Plus+Jakarta+Sans:wght@400;600;700', ...(l === 'bn' ? ['Hind+Siliguri:wght@400;500;600;700'] : []), ...(l === 'ar' ? ['Noto+Kufi+Arabic:wght@400;600;700'] : [])];
  return `<link rel="preconnect" href="https://fonts.googleapis.com" /><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin /><link rel="stylesheet" href="https://fonts.googleapis.com/css2?${fam.map(f => `family=${f}`).join('&')}&display=swap" />`;
};

const CSS = `[hidden]{display:none!important}:root{--bg:#030014;--card:rgba(18,4,43,.8);--line:rgba(255,255,255,.1);--ink:#fff;--ink2:#e2e8f0;--muted:#a5a3c4;--f:#d946ef;--p:#9333ea;--ok:#34d399;--warn:#fbbf24;--bad:#fb7185;--r:20px}
*{box-sizing:border-box}html{overflow-x:hidden}body{margin:0;background:var(--bg);color:var(--ink2);font:400 17px/1.7 "Plus Jakarta Sans",system-ui,sans-serif;overflow-x:hidden}
body:lang(bn){font-family:"Hind Siliguri","Plus Jakarta Sans",system-ui,sans-serif}
body:lang(ar),body:lang(ar) h1,body:lang(ar) h2,body:lang(ar) h3{font-family:"Noto Kufi Arabic",system-ui,sans-serif;letter-spacing:0!important}
body::before{content:"";position:fixed;inset:0;z-index:-1;background:radial-gradient(60rem 36rem at 85% -10%,rgba(147,51,234,.35),transparent 60%),radial-gradient(48rem 30rem at -10% 20%,rgba(217,70,239,.22),transparent 60%)}
a{color:#f0abfc}a:hover{color:#fff}img{max-width:100%;height:auto}
h1,h2,h3{font-family:Outfit,"Plus Jakarta Sans",system-ui,sans-serif;color:var(--ink);line-height:1.15;letter-spacing:-.02em;margin:0}
h1{font-size:clamp(2rem,5.2vw,3.4rem);margin:.4rem 0 .8rem;overflow-wrap:anywhere}h2{font-size:clamp(1.4rem,3vw,1.9rem);margin-bottom:1rem}h3{font-size:1.1rem}
.wrap{width:min(1160px,100% - 2.5rem);margin-inline:auto}.skip{position:absolute;inset-inline-start:0;top:0;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}.skip:focus{width:auto;height:auto;clip-path:none;inset-inline-start:1rem;top:1rem;background:#fff;color:#000;padding:.5rem 1rem;z-index:9}
.top{position:sticky;top:0;z-index:5;backdrop-filter:blur(14px);background:rgba(3,0,20,.72);border-bottom:1px solid var(--line)}
.top .wrap{display:flex;align-items:center;gap:1rem;min-height:64px}.brand{display:flex;align-items:center;gap:.6rem;color:#fff;text-decoration:none;font-weight:700;min-width:0}.brand span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.brand b{display:grid;place-items:center;flex:none;width:36px;height:36px;border-radius:12px;background:linear-gradient(135deg,var(--p),var(--f));font-family:Outfit}
.langs{margin-inline-start:auto;display:flex;gap:.25rem}.langs a{padding:.3rem .6rem;border-radius:999px;color:var(--muted);text-decoration:none;font-size:.85rem}.langs a[aria-current]{background:rgba(217,70,239,.18);color:#fff}
.btn{display:inline-flex;align-items:center;justify-content:center;gap:.5rem;padding:.85rem 1.4rem;border-radius:14px;border:0;background:linear-gradient(135deg,var(--p),var(--f));color:#fff;font:700 1rem inherit;font-family:inherit;text-decoration:none;cursor:pointer;box-shadow:0 10px 30px -10px rgba(217,70,239,.6)}
.btn:hover{color:#fff;filter:brightness(1.1)}.btn[disabled]{opacity:.6;cursor:wait}.btn.ghost{background:transparent;border:1px solid var(--line);box-shadow:none}.btns{display:flex;flex-wrap:wrap;gap:.6rem}
.hero{padding:3.2rem 0 1.5rem}.eyebrow{display:inline-flex;gap:.5rem;align-items:center;padding:.3rem .8rem;border-radius:999px;background:rgba(217,70,239,.14);color:#f5d0fe;font-size:.8rem;font-weight:700;text-transform:uppercase;letter-spacing:.08em}
.sub{font-size:1.15rem;color:var(--muted);max-width:46rem}.grid{display:grid;gap:1.5rem;grid-template-columns:minmax(0,1fr)}@media(min-width:960px){.grid{grid-template-columns:minmax(0,1fr) 420px}.side{position:sticky;top:84px;align-self:start}}
.card{background:var(--card);border:1px solid var(--line);border-radius:var(--r);padding:1.4rem;backdrop-filter:blur(8px);min-width:0}.card+.card{margin-top:1.5rem}
.facts{display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:.8rem;margin:1.2rem 0}.fact{padding:.8rem 1rem;border-radius:16px;border:1px solid var(--line);background:rgba(255,255,255,.03)}
.fact span{display:block;font-size:.75rem;color:var(--muted);text-transform:uppercase;letter-spacing:.08em}.fact b{color:#fff;font-size:1rem}
.cover{border-radius:var(--r);overflow:hidden;border:1px solid var(--line);margin-bottom:1.5rem}.cover img{display:block;width:100%;aspect-ratio:16/8;object-fit:cover}
.prose h2,.prose h3{margin:1.2rem 0 .6rem}.prose ul{padding-inline-start:1.2rem}.prose{overflow-wrap:anywhere}
.bar{display:flex;height:14px;border-radius:999px;background:rgba(255,255,255,.08);overflow:hidden;margin:.6rem 0}.bar i{display:block;height:100%}
.legend{list-style:none;margin:.4rem 0 0;padding:0;display:grid;gap:.3rem}.legend li{display:flex;align-items:center;gap:.5rem;font-size:.95rem}.legend li b{color:#fff;margin-inline-start:auto}.dot{width:.7rem;height:.7rem;border-radius:999px;flex:none}
.muted{color:var(--muted);font-size:.9rem}.hp{position:absolute;width:1px;height:1px;opacity:0;overflow:hidden;clip-path:inset(50%);pointer-events:none}
form{display:grid;gap:.8rem}label{display:grid;gap:.3rem;font-size:.88rem;color:var(--muted)}fieldset{border:0;margin:0;padding:0;display:grid;gap:.5rem;min-width:0}legend{font-size:.88rem;color:var(--muted);margin-bottom:.3rem}
input,select,textarea{width:100%;padding:.75rem .9rem;border-radius:12px;border:1px solid rgba(255,255,255,.16);background:rgba(255,255,255,.05);color:#fff;font:inherit}
select option{color:#000}input:focus,select:focus,textarea:focus{outline:2px solid var(--f);outline-offset:1px}.chk{display:flex;gap:.6rem;align-items:flex-start;font-size:.88rem}.chk input{width:auto;margin-top:.3rem}
.funds{display:grid;gap:.5rem}.fundopt{display:flex;gap:.7rem;align-items:flex-start;padding:.7rem .9rem;border-radius:14px;border:1px solid var(--line);background:rgba(255,255,255,.03);cursor:pointer;color:var(--ink2)}
.fundopt input{width:auto;margin-top:.35rem}.fundopt b{color:#fff;display:block}.fundopt small{color:var(--muted);display:block;line-height:1.4}.fundopt:has(input:checked){border-color:var(--f);background:rgba(217,70,239,.1)}
.quick{display:flex;flex-wrap:wrap;gap:.4rem}.quick button{padding:.45rem .8rem;border-radius:999px;border:1px solid var(--line);background:rgba(255,255,255,.05);color:#fff;font:600 .9rem inherit;font-family:inherit;cursor:pointer}.quick button[aria-pressed=true]{border-color:var(--f);background:rgba(217,70,239,.18)}
.amount{display:flex;align-items:center;gap:.5rem}.amount span{color:#fff;font-weight:700;min-width:2.5rem}
.pay{display:grid;gap:.6rem;padding:1rem;border-radius:16px;border:1px dashed rgba(255,255,255,.2)}.pay h3{font-size:1rem}.methods{list-style:none;margin:0;padding:0;display:grid;gap:.5rem}.methods li{padding:.6rem .8rem;border-radius:12px;background:rgba(255,255,255,.04);overflow-wrap:anywhere}
.methods b{color:#fff}.qr{display:flex;gap:1rem;align-items:center;flex-wrap:wrap}.qr img{width:150px;height:150px;object-fit:contain;background:#fff;border-radius:12px;padding:6px}
.msg{padding:.9rem 1rem;border-radius:14px;font-size:.95rem;overflow-wrap:anywhere}.msg.ok{background:rgba(52,211,153,.12);border:1px solid rgba(52,211,153,.35);color:#a7f3d0}.msg.warn{background:rgba(251,191,36,.1);border:1px solid rgba(251,191,36,.35);color:#fde68a}.msg.bad{background:rgba(251,113,133,.1);border:1px solid rgba(251,113,133,.35);color:#fecdd3}
.badge{display:inline-block;padding:.2rem .7rem;border-radius:999px;font-size:.8rem;font-weight:700}.b-ok{background:rgba(52,211,153,.15);color:#6ee7b7}.b-warn{background:rgba(251,191,36,.15);color:#fde68a}.b-bad{background:rgba(251,113,133,.15);color:#fda4af}
.list{display:grid;gap:1.2rem;grid-template-columns:repeat(auto-fill,minmax(min(300px,100%),1fr));padding-bottom:3rem}.item{display:flex;flex-direction:column;text-decoration:none;color:inherit;overflow:hidden;padding:0}
.item img{width:100%;aspect-ratio:16/9;object-fit:cover}.item .in{padding:1.2rem;display:grid;gap:.5rem}.item h2{font-size:1.25rem;margin:0}
.photos{display:grid;gap:.6rem;grid-template-columns:repeat(auto-fill,minmax(min(160px,100%),1fr))}.photos a{display:block;border-radius:14px;overflow:hidden;border:1px solid var(--line)}.photos img{display:block;width:100%;aspect-ratio:4/3;object-fit:cover}
table{width:100%;border-collapse:collapse;font-size:.95rem}th,td{padding:.55rem .4rem;border-bottom:1px solid var(--line);text-align:start;vertical-align:top}th{color:var(--muted);font-weight:600;font-size:.8rem;text-transform:uppercase;letter-spacing:.06em}td.n,th.n{text-align:end;white-space:nowrap}.tw{overflow-x:auto}
.donors{list-style:none;margin:0;padding:0;display:grid;gap:.4rem;grid-template-columns:repeat(auto-fill,minmax(min(200px,100%),1fr))}.donors li{padding:.5rem .8rem;border-radius:12px;background:rgba(255,255,255,.04);display:flex;justify-content:space-between;gap:.5rem}.donors li span{color:var(--muted)}
.zakat{border:2px solid var(--ok);background:rgba(52,211,153,.1);color:#a7f3d0;border-radius:14px;padding:.9rem 1rem;font-weight:600}
.receipt{background:#fff;color:#1e1b2e;border-radius:18px;padding:1.6rem;max-width:720px}.receipt h2,.receipt h3{color:#1e1b2e}.receipt .muted{color:#57534e}.receipt td,.receipt th{border-color:#e7e5e4}.receipt .zakat{color:#065f46;background:#ecfdf5;border-color:#10b981}
.rhead{display:flex;justify-content:space-between;gap:1rem;flex-wrap:wrap;border-bottom:2px solid #9333ea;padding-bottom:.8rem;margin-bottom:1rem}.rhead b{font:800 1.3rem Outfit,sans-serif}
footer{border-top:1px solid var(--line);margin-top:3rem;padding:1.5rem 0;color:var(--muted);font-size:.85rem}
@media print{.top,.langs,footer,.noprint{display:none!important}body{background:#fff!important;color:#000}body::before{display:none}.card{background:#fff;border-color:#ddd;color:#000;backdrop-filter:none}h1,h2,h3,.fact b,.legend li b{color:#000!important}.receipt{box-shadow:none;padding:0}}`;

type HeadOpts = { l: CLang; title: string; desc: string; canonical: string; origin: string; image?: string; noindex?: boolean; alternates?: (l: CLang) => string; md?: string; ld?: unknown };
const head = (o: HeadOpts) => `<!doctype html>
<html lang="${o.l}"${o.l === 'ar' ? ' dir="rtl"' : ''}><head><meta charset="utf-8" /><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
<title>${esc(o.title)}</title><meta name="description" content="${esc(o.desc)}" /><meta name="robots" content="${o.noindex ? 'noindex, nofollow' : 'index, follow, max-image-preview:large'}" />
<meta name="theme-color" content="#030014" /><link rel="canonical" href="${esc(o.canonical)}" />
${!o.noindex && o.alternates ? [...C_LANGS.map(x => `<link rel="alternate" hreflang="${x}" href="${esc(o.origin + o.alternates!(x))}" />`), `<link rel="alternate" hreflang="x-default" href="${esc(o.origin + o.alternates('en'))}" />`].join('') : ''}
${o.md ? `<link rel="alternate" type="text/markdown" href="${esc(o.md)}" />` : ''}
<link rel="icon" href="/favicon.ico" sizes="any" /><meta property="og:type" content="website" /><meta property="og:title" content="${esc(o.title)}" /><meta property="og:description" content="${esc(o.desc)}" />
<meta property="og:url" content="${esc(o.canonical)}" /><meta property="og:image" content="${esc(o.image || `${o.origin}/og-image.jpg`)}" /><meta name="twitter:card" content="summary_large_image" />
${fonts(o.l)}<style>${CSS.replace(/\n/g, '')}</style>${o.ld ? `<script type="application/ld+json">${jsonLd(o.ld)}</script>` : ''}</head>`;

const initials = (n: string) => n.split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]).join('').toUpperCase() || 'AA';
const topBar = (l: CLang, u: U, name: string, path: (x: CLang) => string) => `<a class="skip" href="#main">${esc(u.skip)}</a><header class="top"><div class="wrap">
<a class="brand" href="/${q(l)}"><b>${esc(initials(name === NAME[l] ? 'Al Amin' : name))}</b><span>${esc(name)}</span></a>
<nav class="langs" aria-label="${esc(u.menu)}">${C_LANGS.map(x => `<a href="${esc(path(x))}" hreflang="${x}" lang="${x}"${x === l ? ' aria-current="page"' : ''}>${esc(LANG_NAME[x])}</a>`).join('')}</nav></div></header>`;
const foot = (l: CLang, u: U, name: string) => `<footer><div class="wrap">© ${new Date().getUTCFullYear()} ${esc(name)} · <a href="/campaigns${q(l)}">${esc(u.all)}</a> · <a href="/privacy">Privacy</a></div></footer>`;
const md = (s: string) => renderMarkdown(s.replace(/^(#{1,4}) /gm, (_, h: string) => `${'#'.repeat(Math.min(6, h.length + 1))} `));
const plain = (s: string) => s.replace(/!\[[^\]]*\]\([^)]*\)/g, ' ').replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').replace(/[#*_>`~]/g, ' ').replace(/\s+/g, ' ').trim();
const clip = (s: string, n: number) => (s.length <= n ? s : `${s.slice(0, n - 1).replace(/\s+\S*$/, '')}…`);

/* ------------------------------------------------------------------ pieces */

/** The progress bar: one segment per fund (never one added-up number) and a line per fund. */
export const progressHtml = (c: Pick<CampaignSummary, 'goal' | 'currency'>, amounts: FundAmounts, cfg: CommunitySettings, l: CLang, u: U) => {
  const segs = progressSegments(c.goal, amounts);
  const lines = FUNDS.filter(f => (amounts[f] || 0) > 0);
  return `<div class="progress"><div class="muted">${esc(u.raised)}</div>
<div class="bar" role="img" aria-label="${esc(lines.map(f => `${fundName(cfg, f, l)}: ${amt(amounts[f]!, c.currency)}`).join(', ') || u.raised)}">${segs.map(s => `<i style="width:${s.pct}%;background:${FUND_COLOR[s.fund]}"></i>`).join('')}</div>
${lines.length ? `<ul class="legend">${lines.map(f => `<li><span class="dot" style="background:${FUND_COLOR[f]}"></span>${esc(fundName(cfg, f, l))}<b><bdi>${esc(amt(amounts[f]!, c.currency))}</bdi></b></li>`).join('')}</ul>` : ''}
<p class="muted" style="margin:.4rem 0 0">${c.goal > 0 ? `${esc(u.goal)}: <b style="color:#fff"><bdi>${esc(amt(c.goal, c.currency))}</bdi></b>` : esc(u.noGoal)}</p></div>`;
};

const datesLine = (c: Pick<CampaignSummary, 'startsOn' | 'endsOn'>, l: CLang, u: U) =>
  [c.startsOn ? `${u.starts}: ${day(c.startsOn, l)}` : '', c.endsOn ? `${u.ends}: ${day(c.endsOn, l)}` : ''].filter(Boolean).join(' · ');

const donorsHtml = (donors: PublicDonor[], l: CLang, u: U) => `<section class="card" id="donors"><h2>${esc(u.donors)}</h2>${donors.length
  ? `<ul class="donors">${donors.map(d => `<li><b style="color:#fff">${esc(d.name || u.anonymous)}</b>${d.amount !== undefined ? `<span><bdi>${esc(amt(d.amount, d.currency || 'BDT'))}</bdi></span>` : `<span>${esc(day(d.date, l))}</span>`}</li>`).join('')}</ul>`
  : `<p class="muted">${esc(u.noDonors)}</p>`}</section>`;

export type DonateView = {
  cfg: CommunitySettings; pay: PayInfo; gateway: boolean;
  /** Campaign choices (general page) or the one campaign: slug ('' = where most needed) → funds, currency. */
  options: { slug: string; title: string; funds: Fund[]; currency: string }[];
  selected: string;
};

/** The donate form: fund, amount, donor, the manual payment block (methods and the Bangla QR), "Pay online" when on. */
const donateForm = (l: CLang, u: U, v: DonateView) => {
  const canManual = v.pay.methods.length > 0 || !!v.pay.qr;
  if (!canManual && !v.gateway) return `<p class="msg warn">${esc(u.noPay)}</p>`;
  if (!v.options.length) return `<p class="msg warn">${esc(u.closed)}</p>`;
  const sel = v.options.find(o => o.slug === v.selected) || v.options[0];
  const allFunds = FUNDS.filter(f => v.options.some(o => o.funds.includes(f)));
  const choice = v.options.length > 1 || v.options[0].slug === ''
    ? `<label>${esc(u.campaign)}<select name="campaign">${v.options.map(o => `<option value="${esc(o.slug)}"${o.slug === sel.slug ? ' selected' : ''}>${esc(o.title)}</option>`).join('')}</select></label>`
    : `<input type="hidden" name="campaign" value="${esc(sel.slug)}" />`;
  const methods = [...v.pay.methods.map(m => ({ id: m.id, label: m.label })), ...(v.pay.qr ? [{ id: QR_METHOD, label: v.pay.qr.label }] : [])];
  return `<form id="donate" novalidate data-lang="${l}" data-options="${esc(JSON.stringify(v.options.map(o => ({ s: o.slug, f: o.funds, c: o.currency, sym: currencyOf(o.currency).symbol }))))}">
${choice}
<fieldset><legend>${esc(u.chooseFund)}</legend><div class="funds">${allFunds.map((f, i) => `<label class="fundopt" data-fund="${f}"${sel.funds.includes(f) ? '' : ' hidden'}><input type="radio" name="fund" value="${f}"${(sel.funds[0] || allFunds[0]) === f || (i === 0 && !sel.funds.length) ? ' checked' : ''} /><span><b>${esc(fundName(v.cfg, f, l))}</b><small>${esc(fundNote(v.cfg, f, l))}</small></span></label>`).join('')}</div></fieldset>
<fieldset><legend>${esc(u.yourAmount)}</legend>${v.cfg.quickAmounts.length ? `<div class="quick">${v.cfg.quickAmounts.map(a => `<button type="button" data-amount="${a}" aria-pressed="false"><bdi class="sym">${esc(currencyOf(sel.currency).symbol)}</bdi>${esc(new Intl.NumberFormat('en-US').format(a))}</button>`).join('')}</div>` : ''}
<div class="amount"><span class="sym" aria-hidden="true">${esc(currencyOf(sel.currency).symbol)}</span><input name="amount" inputmode="decimal" required maxlength="12" aria-label="${esc(u.yourAmount)}" dir="ltr" /></div></fieldset>
<label class="chk"><input type="checkbox" name="anonymous" /> <span>${esc(u.anon)}</span></label>
<label>${esc(u.name)}<input name="name" maxlength="80" autocomplete="name" /></label>
<label class="chk" data-when="named"><input type="checkbox" name="showName" /> <span>${esc(u.showName)}</span></label>
<label data-when="listed" hidden>${esc(u.publicName)}<input name="publicName" maxlength="40" /></label>
<label>${esc(u.phone)}<input name="phone" type="tel" maxlength="30" autocomplete="tel" dir="ltr" /></label>
<label>${esc(u.email)}<input name="email" type="email" maxlength="120" autocomplete="email" dir="ltr" /></label>
<label>${esc(u.message)}<textarea name="message" rows="2" maxlength="500"></textarea></label>
${canManual ? `<div class="pay"><h3>${esc(u.payTitle)}</h3><p class="muted" style="margin:0">${esc(u.payHow)}</p>${payBlock(l, u, v.pay)}
<label>${esc(u.method)}<select name="method">${methods.map(m => `<option value="${esc(m.id)}">${esc(m.label)}</option>`).join('')}</select></label>
<label>${esc(u.tx)}<input name="txId" maxlength="40" dir="ltr" autocomplete="off" /></label>
<label>${esc(u.sender)}<input name="sender" maxlength="40" dir="ltr" /></label></div>` : ''}
<input class="hp" name="website" tabindex="-1" autocomplete="off" aria-hidden="true" />
<div class="btns">${canManual ? `<button class="btn" type="submit" data-busy="${esc(u.sending)}">${esc(u.send)}</button>` : ''}${v.gateway ? `<button class="btn${canManual ? ' ghost' : ''}" type="submit" name="online" value="1" data-busy="${esc(u.sending)}">${esc(u.online)}</button>` : ''}</div>
${v.gateway && canManual ? `<p class="muted" style="margin:0">${esc(u.orOnline)}</p>` : ''}
<div id="donmsg" role="status" aria-live="polite"></div></form>`;
};

/** The manual ways to pay: each method with its account and instructions, and the Bangla QR. */
export const payBlock = (l: CLang, _u: U, pay: PayInfo) => `${pay.methods.length ? `<ul class="methods">${pay.methods.map(m => `<li><b>${esc(m.label)}:</b> <bdi dir="ltr">${esc(m.account)}</bdi>${(l === 'bn' ? m.instructions.bn : m.instructions.en) || m.instructions.en ? `<br /><span class="muted">${esc((l === 'bn' ? m.instructions.bn : m.instructions.en) || m.instructions.en)}</span>` : ''}</li>`).join('')}</ul>` : ''}
${pay.qr ? `<div class="qr"><img src="${esc(pay.qr.image)}" alt="${esc(pay.qr.label)}" width="150" height="150" loading="lazy" /><div><b style="color:inherit">${esc(_u.qr)}</b>${pay.qr.caption ? `<br /><span class="muted">${esc(pay.qr.caption)}</span>` : ''}</div></div>` : ''}`;

const DONATE_SCRIPT = `(function(){
var $=function(s,r){return (r||document).querySelector(s)};var $$=function(s,r){return Array.prototype.slice.call((r||document).querySelectorAll(s))};
var esc=function(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})};
var f=$('#donate');if(!f)return;var opts=JSON.parse(f.getAttribute('data-options')||'[]');
function sync(){var cs=f.elements.campaign;var s=cs?cs.value:'';var o=opts.filter(function(x){return x.s===s})[0]||opts[0];if(!o)return;
$$('.fundopt',f).forEach(function(el){var on=o.f.indexOf(el.getAttribute('data-fund'))>=0;el.hidden=!on;var i=el.querySelector('input');i.disabled=!on;if(!on)i.checked=false});
if(!$('input[name=fund]:checked',f)){var first=$('.fundopt:not([hidden]) input',f);if(first)first.checked=true}
$$('.sym',f).forEach(function(el){el.textContent=o.sym})}
if(f.elements.campaign&&f.elements.campaign.tagName==='SELECT')f.elements.campaign.addEventListener('change',sync);sync();
$$('.quick button',f).forEach(function(b){b.addEventListener('click',function(){f.elements.amount.value=b.getAttribute('data-amount');$$('.quick button',f).forEach(function(x){x.setAttribute('aria-pressed',x===b?'true':'false')})})});
function vis(){var an=f.elements.anonymous.checked;$$('[data-when=named]',f).forEach(function(el){el.hidden=an});var nm=f.elements.name.closest('label');if(nm)nm.querySelector('input').required=!an;
$$('[data-when=listed]',f).forEach(function(el){el.hidden=an||!f.elements.showName.checked})}
f.elements.anonymous.addEventListener('change',vis);f.elements.showName.addEventListener('change',vis);vis();
var sub=null;$$('button[type=submit]',f).forEach(function(b){b.addEventListener('click',function(){sub=b})});
f.addEventListener('submit',function(e){e.preventDefault();var m=$('#donmsg');var b=sub||$('button[type=submit]',f);var online=!!(b&&b.name==='online');
if(f.elements.txId)f.elements.txId.required=!online;if(!f.reportValidity())return;var label=b.textContent;b.disabled=true;b.textContent=b.getAttribute('data-busy');
var d=Object.fromEntries(new FormData(f));d.lang=f.getAttribute('data-lang');d.anonymous=!!f.elements.anonymous.checked;d.showName=!!f.elements.showName.checked;d.online=online;
fetch('/api/blog?action=com_donate',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(d)}).then(function(r){return r.json().then(function(j){if(!r.ok)throw new Error(j.error||'Error');return j})})
.then(function(j){if(j.redirect){location.href=j.redirect;return}f.reset();vis();m.innerHTML='<p class="msg ok">'+esc(j.message)+'</p>'+(j.link?'<p><a class="btn ghost" href="'+esc(j.link)+'">'+esc(j.linkLabel)+'</a></p>':'');m.scrollIntoView({behavior:'smooth',block:'center'})})
.catch(function(x){m.innerHTML='<p class="msg bad">'+esc(x.message)+'</p>'}).finally(function(){b.disabled=false;b.textContent=label;sub=null})});
})();`;

/* ------------------------------------------------------------------ the list */

export type ListItem = CampaignSummary & { amounts: FundAmounts };

export const renderCampaignList = (list: ListItem[], origin: string, l: CLang, v: { cfg: CommunitySettings; name: string; donate: boolean; volunteer: boolean }) => {
  const u = UI[l];
  const name = siteName(v.name, l);
  const path = (x: CLang) => `/campaigns${q(x)}`;
  const intro = t3(v.cfg.intro.campaigns, l) || u.campaignsSub;
  const cards = list.map(c => `<a class="card item" href="${esc(campaignPath(c.slug, l))}">${c.cover ? `<img src="${esc(c.cover)}" alt="" loading="lazy" width="640" height="360" />` : ''}<div class="in">
<span class="eyebrow">${esc(c.status === 'running' ? u.running : u.completed)}</span><h2>${esc(t3(c.title, l))}</h2>${t3(c.summary, l) ? `<p class="muted" style="margin:0">${esc(t3(c.summary, l))}</p>` : ''}
${progressHtml(c, c.amounts, v.cfg, l, u)}${datesLine(c, l, u) ? `<div class="muted">${esc(datesLine(c, l, u))}</div>` : ''}</div></a>`).join('');
  const ld = { '@context': 'https://schema.org', '@type': 'ItemList', name: u.campaigns, itemListElement: list.map((c, i) => ({ '@type': 'ListItem', position: i + 1, url: `${origin}${campaignPath(c.slug)}`, name: t3(c.title) })) };
  return `${head({ l, title: `${u.campaigns} | ${name}`, desc: clip(intro, 160), canonical: `${origin}${path(l)}`, origin, alternates: path, md: `${origin}/campaigns.md`, ld })}<body>${topBar(l, u, name, path)}
<main id="main" class="wrap"><section class="hero"><span class="eyebrow">${esc(name)}</span><h1>${esc(u.campaigns)}</h1><p class="sub">${esc(intro)}</p>
<div class="btns">${v.donate ? `<a class="btn" href="/donate${q(l)}">${esc(u.donateNow)}</a>` : ''}${v.volunteer ? `<a class="btn ghost" href="/volunteer${q(l)}">${esc(u.volunteer)}</a>` : ''}</div></section>
${list.length ? `<div class="list">${cards}</div>` : `<div class="card"><p>${esc(u.none)}</p></div>`}</main>${foot(l, u, name)}</body></html>`;
};

export const campaignsMarkdown = (list: ListItem[], origin: string, cfg: CommunitySettings) =>
  toMarkdown(origin, '/campaigns', 'Campaigns', list.length
    ? `${t3(cfg.intro.campaigns) || UI.en.campaignsSub}\n\n${list.map(c => `- [${t3(c.title)}](${origin}/campaigns/${c.slug}.md) — ${c.status}${c.goal ? `, goal ${amt(c.goal, c.currency)}` : ''}${fundLine(c.amounts, c.currency, cfg)}: ${t3(c.summary)}`).join('\n')}`
    : 'No campaigns right now.');
const fundLine = (a: FundAmounts, cur: string, cfg: CommunitySettings) => {
  const parts = FUNDS.filter(f => (a[f] || 0) > 0).map(f => `${fundName(cfg, f, 'en')} ${amt(a[f]!, cur)}`);
  return parts.length ? `; received (checked, per fund): ${parts.join(', ')}` : '';
};

/* ------------------------------------------------------------------ one campaign */

export type Books = { received: FundAmounts; spent: FundAmounts; spending: Spending[] };
export type CampaignView = {
  cfg: CommunitySettings; name: string; amounts: FundAmounts;
  donors: PublicDonor[] | null; books: Books | null; donate: DonateView | null; volunteer: boolean; preview?: boolean;
};

const impactHtml = (c: Campaign, b: Books, l: CLang, u: U, cfg: CommunitySettings) => {
  const rows = fundBalances(b.received, b.spent);
  return `<section class="card" id="impact"><h2>${esc(u.impact)}</h2>
${c.report.people ? `<div class="facts"><div class="fact"><span>${esc(u.people)}</span><b>${esc(new Intl.NumberFormat(LOCALE[l]).format(c.report.people))}</b></div></div>` : ''}
${rows.length ? `<div class="tw"><table><thead><tr><th>${esc(u.fund)}</th><th class="n">${esc(u.collected)}</th><th class="n">${esc(u.spent)}</th><th class="n">${esc(u.balance)}</th></tr></thead><tbody>${rows.map(r => `<tr><td><span class="dot" style="display:inline-block;background:${FUND_COLOR[r.fund]}"></span> ${esc(fundName(cfg, r.fund, l))}</td><td class="n"><bdi>${esc(amt(r.received, c.currency))}</bdi></td><td class="n"><bdi>${esc(amt(r.spent, c.currency))}</bdi></td><td class="n"><bdi>${esc(amt(r.balance, c.currency))}</bdi></td></tr>`).join('')}</tbody></table></div>` : ''}
${t3(c.report.text, l) ? `<div class="prose">${md(t3(c.report.text, l))}</div>` : ''}
${c.report.photos.length ? `<div class="photos" style="margin-top:1rem">${c.report.photos.map(p => `<a href="${esc(p)}" target="_blank" rel="noopener"><img src="${esc(p)}" alt="" loading="lazy" width="320" height="240" /></a>`).join('')}</div>` : ''}
<p style="margin-top:1rem"><a class="btn ghost" href="/campaigns/${esc(c.slug)}/report${q(l)}">${esc(u.reportPrint)}</a></p></section>`;
};

export const campaignJsonLd = (c: Campaign, origin: string, l: CLang, name: string) => {
  const url = `${origin}${campaignPath(c.slug)}`;
  return {
    '@context': 'https://schema.org', '@type': 'WebPage', url, name: t3(c.title, l), description: plain(t3(c.summary, l) || t3(c.story, l)).slice(0, 500), inLanguage: l,
    ...(c.cover ? { primaryImageOfPage: abs(origin, c.cover) } : {}),
    about: { '@type': 'Event', name: t3(c.title, l), ...(c.startsOn ? { startDate: c.startsOn } : {}), ...(c.endsOn ? { endDate: c.endsOn } : {}), eventStatus: 'https://schema.org/EventScheduled', organizer: { '@type': 'Organization', name, url: `${origin}/` }, ...(c.cover ? { image: abs(origin, c.cover) } : {}), location: { '@type': 'VirtualLocation', url } },
    potentialAction: { '@type': 'DonateAction', target: url, recipient: { '@type': 'Organization', name, url: `${origin}/` } },
  };
};

export const renderCampaign = (c: Campaign, origin: string, l: CLang, v: CampaignView) => {
  const u = UI[l];
  const name = siteName(v.name, l);
  const title = t3(c.title, l);
  const summary = t3(c.summary, l);
  const path = (x: CLang) => campaignPath(c.slug, x);
  const desc = clip(summary || plain(t3(c.story, l)) || title, 160);
  const facts = [[u.fund, c.funds.map(f => fundName(v.cfg, f, l)).join(' · ')], c.startsOn ? [u.starts, day(c.startsOn, l)] : null, c.endsOn ? [u.ends, day(c.endsOn, l)] : null, c.goal ? [u.goal, amt(c.goal, c.currency)] : null].filter(Boolean) as string[][];
  return `${head({ l, title: `${clip(title, 60)} | ${name}`, desc, canonical: `${origin}${path(l)}`, origin, image: c.cover ? abs(origin, c.cover) : undefined, noindex: v.preview || c.status === 'draft' || c.status === 'archived', alternates: path, md: `${origin}/campaigns/${c.slug}.md`, ld: campaignJsonLd(c, origin, l, name) })}
<body>${topBar(l, u, name, path)}<main id="main" class="wrap">
<section class="hero"><span class="eyebrow">${esc(c.status === 'running' ? u.running : c.status === 'completed' ? u.completed : c.status)}</span><h1>${esc(title)}</h1>${summary ? `<p class="sub">${esc(summary)}</p>` : ''}
<div class="facts">${facts.map(([k, val]) => `<div class="fact"><span>${esc(k)}</span><b><bdi>${esc(val)}</bdi></b></div>`).join('')}</div>
<div class="btns">${v.donate ? `<a class="btn" href="#give">${esc(u.donate)}</a>` : ''}${v.volunteer ? `<a class="btn ghost" href="/volunteer?campaign=${esc(c.slug)}${q(l, '&')}">${esc(u.volunteer)}</a>` : ''}</div></section>
<div class="grid"><div>
${c.cover ? `<div class="cover"><img src="${esc(c.cover)}" alt="${esc(title)}" width="1280" height="640" fetchpriority="high" /></div>` : ''}
<section class="card">${progressHtml(c, v.amounts, v.cfg, l, u)}</section>
${t3(c.story, l) ? `<article class="card prose"><h2>${esc(u.story)}</h2>${md(t3(c.story, l))}</article>` : ''}
${c.gallery.length ? `<section class="card"><h2>${esc(u.gallery)}</h2><div class="photos">${c.gallery.map(p => `<a href="${esc(p)}" target="_blank" rel="noopener"><img src="${esc(p)}" alt="" loading="lazy" width="320" height="240" /></a>`).join('')}</div></section>` : ''}
${v.books ? impactHtml(c, v.books, l, u, v.cfg) : ''}
${v.donors ? donorsHtml(v.donors, l, u) : ''}
</div><aside class="side" id="give">${v.donate ? `<div class="card"><h2>${esc(u.donateTitle)}</h2>${donateForm(l, u, v.donate)}</div>` : c.status !== 'running' ? '' : ''}
${v.volunteer ? `<div class="card"><h3>${esc(u.volunteerTitle)}</h3><p class="muted">${esc(t3(v.cfg.intro.volunteer, l) || u.volSub)}</p><a class="btn ghost" href="/volunteer?campaign=${esc(c.slug)}${q(l, '&')}">${esc(u.volunteer)}</a></div>` : ''}
</aside></div></main>${foot(l, u, name)}
${v.donate ? `<script>${DONATE_SCRIPT}</script>` : ''}</body></html>`;
};

export const campaignMarkdown = (c: Campaign, origin: string, v: { cfg: CommunitySettings; amounts: FundAmounts; books: Books | null; donate: boolean }) => {
  const cfg = v.cfg;
  const body = [
    t3(c.summary) ? `> ${t3(c.summary)}` : '',
    [`- Status: ${c.status}`, `- Funds accepted: ${c.funds.map(f => fundName(cfg, f, 'en')).join(', ')}`, c.goal ? `- Goal: ${amt(c.goal, c.currency)}` : '',
      c.startsOn ? `- Starts: ${c.startsOn}` : '', c.endsOn ? `- Ends: ${c.endsOn}` : '',
      `- Received (checked money, per fund — funds are never added together): ${FUNDS.filter(f => (v.amounts[f] || 0) > 0).map(f => `${fundName(cfg, f, 'en')} ${amt(v.amounts[f]!, c.currency)}`).join(', ') || 'nothing yet'}`].filter(Boolean).join('\n'),
    t3(c.story) ? `## The story\n\n${t3(c.story)}` : '',
    v.books ? `## Impact report\n\n${c.report.people ? `People helped: ${c.report.people}\n\n` : ''}${fundBalances(v.books.received, v.books.spent).map(r => `- ${fundName(cfg, r.fund, 'en')}: received ${amt(r.received, c.currency)}, spent ${amt(r.spent, c.currency)}, balance ${amt(r.balance, c.currency)}`).join('\n')}${t3(c.report.text) ? `\n\n${t3(c.report.text)}` : ''}` : '',
    v.donate ? `Donate on the web page: ${origin}${campaignPath(c.slug)}#give` : '',
  ].filter(Boolean).join('\n\n');
  return toMarkdown(origin, campaignPath(c.slug), t3(c.title), body);
};

/** /campaigns/<slug>/report: the impact report on one printable page (white, A4). */
export const renderReport = (c: Campaign, b: Books, origin: string, l: CLang, v: { cfg: CommunitySettings; name: string }) => {
  const u = UI[l];
  const name = siteName(v.name, l);
  const title = t3(c.title, l);
  const path = (x: CLang) => `/campaigns/${c.slug}/report${q(x)}`;
  const rows = fundBalances(b.received, b.spent);
  const org = t3(v.cfg.org.name, l) || name;
  return `${head({ l, title: `${u.reportOf}: ${clip(title, 50)} | ${name}`, desc: clip(t3(c.summary, l) || title, 160), canonical: `${origin}${path('en')}`, origin, noindex: true })}
<body>${topBar(l, u, name, path)}<main id="main" class="wrap" style="padding:2rem 0 3rem"><div class="receipt" style="max-width:900px;margin:auto">
<div class="rhead"><div><b>${esc(org)}</b>${v.cfg.org.reg ? `<div class="muted">${esc(u.reg)}: ${esc(v.cfg.org.reg)}</div>` : ''}${t3(v.cfg.org.address, l) ? `<div class="muted" style="white-space:pre-line">${esc(t3(v.cfg.org.address, l))}</div>` : ''}</div>
<div style="text-align:end"><div class="muted">${esc(u.reportOf)}</div>${datesLine(c, l, u) ? `<div class="muted">${esc(datesLine(c, l, u))}</div>` : ''}</div></div>
<h1 style="font-size:2rem;color:#1e1b2e">${esc(title)}</h1>
${c.report.people ? `<p><b>${esc(u.people)}:</b> ${esc(new Intl.NumberFormat(LOCALE[l]).format(c.report.people))}</p>` : ''}
<h2 style="font-size:1.2rem;margin-top:1.2rem">${esc(u.sum)}</h2>
<div class="tw"><table><thead><tr><th>${esc(u.fund)}</th><th class="n">${esc(u.collected)}</th><th class="n">${esc(u.spent)}</th><th class="n">${esc(u.balance)}</th></tr></thead><tbody>${rows.map(r => `<tr><td>${esc(fundName(v.cfg, r.fund, l))}</td><td class="n">${esc(amt(r.received, c.currency))}</td><td class="n">${esc(amt(r.spent, c.currency))}</td><td class="n">${esc(amt(r.balance, c.currency))}</td></tr>`).join('') || `<tr><td colspan="4" class="muted">—</td></tr>`}</tbody></table></div>
${FUNDS.filter(f => b.spending.some(s => s.fund === f)).map(f => `<h3 style="margin-top:1.4rem">${esc(u.spent)} — ${esc(fundName(v.cfg, f, l))}</h3><div class="tw"><table><thead><tr><th>${esc(u.date)}</th><th>${esc(u.what)}</th><th class="n">${esc(u.amount)}</th></tr></thead><tbody>${b.spending.filter(s => s.fund === f).map(s => `<tr><td style="white-space:nowrap">${esc(day(s.date, l))}</td><td>${esc(s.what)}</td><td class="n">${esc(amt(s.amount, c.currency))}</td></tr>`).join('')}</tbody></table></div>`).join('')}
${t3(c.report.text, l) ? `<div class="prose" style="margin-top:1.2rem">${md(t3(c.report.text, l))}</div>` : ''}
${c.report.photos.length ? `<div class="photos" style="margin-top:1rem">${c.report.photos.slice(0, 12).map(p => `<img src="${esc(p)}" alt="" loading="lazy" width="320" height="240" style="border-radius:10px" />`).join('')}</div>` : ''}
${t3(v.cfg.receiptFooter, l) ? `<p class="muted" style="margin-top:1.2rem;white-space:pre-line">${esc(t3(v.cfg.receiptFooter, l))}</p>` : ''}
<p class="noprint" style="margin-top:1.4rem"><button class="btn" type="button" onclick="print()">${esc(u.print)}</button> <a class="btn ghost" style="color:#581c87" href="${esc(campaignPath(c.slug, l))}">${esc(title)}</a></p>
</div></main>${foot(l, u, name)}</body></html>`;
};

/* ------------------------------------------------------------------ the general donate page */

export const renderDonate = (origin: string, l: CLang, v: { cfg: CommunitySettings; name: string; donate: DonateView; donors: PublicDonor[] | null }) => {
  const u = UI[l];
  const name = siteName(v.name, l);
  const path = (x: CLang) => `/donate${q(x)}`;
  const intro = t3(v.cfg.intro.donate, l) || u.generalSub;
  const ld = { '@context': 'https://schema.org', '@type': 'WebPage', url: `${origin}/donate`, name: u.generalTitle, description: intro, potentialAction: { '@type': 'DonateAction', target: `${origin}/donate`, recipient: { '@type': 'Organization', name, url: `${origin}/` } } };
  return `${head({ l, title: `${u.generalTitle} | ${name}`, desc: clip(intro, 160), canonical: `${origin}${path(l)}`, origin, alternates: path, md: `${origin}/donate.md`, ld })}<body>${topBar(l, u, name, path)}
<main id="main" class="wrap"><section class="hero"><span class="eyebrow">${esc(name)}</span><h1>${esc(u.generalTitle)}</h1><p class="sub">${esc(intro)}</p><a class="btn ghost" href="/campaigns${q(l)}">${esc(u.all)}</a></section>
<div class="grid"><div class="card" id="give">${donateForm(l, u, v.donate)}</div><div>${v.donors ? donorsHtml(v.donors, l, u) : ''}</div></div></main>${foot(l, u, name)}
<script>${DONATE_SCRIPT}</script></body></html>`;
};

export const donateMarkdown = (origin: string, v: { cfg: CommunitySettings; campaigns: CampaignSummary[]; pay: PayInfo }) => toMarkdown(origin, '/donate', 'Donate', [
  t3(v.cfg.intro.donate) || UI.en.generalSub,
  `Funds: ${FUNDS.map(f => `${fundName(v.cfg, f, 'en')} (${fundNote(v.cfg, f, 'en')})`).join('; ')}`,
  v.campaigns.length ? `Running campaigns:\n\n${v.campaigns.map(c => `- [${t3(c.title)}](${origin}/campaigns/${c.slug}.md)`).join('\n')}` : '',
  v.pay.methods.length ? `Ways to pay:\n\n${v.pay.methods.map(m => `- ${m.label}: ${m.account}`).join('\n')}` : '',
  `Give on the web page: ${origin}/donate`,
].filter(Boolean).join('\n\n'));

/* ------------------------------------------------------------------ volunteers */

export const renderVolunteer = (origin: string, l: CLang, v: { cfg: CommunitySettings; name: string; campaigns: { slug: string; title: string }[]; selected: string }) => {
  const u = UI[l];
  const name = siteName(v.name, l);
  const path = (x: CLang) => `/volunteer${q(x)}`;
  const intro = t3(v.cfg.intro.volunteer, l) || u.volSub;
  return `${head({ l, title: `${u.volunteerTitle} | ${name}`, desc: clip(intro, 160), canonical: `${origin}${path(l)}`, origin, alternates: path, md: `${origin}/volunteer.md` })}<body>${topBar(l, u, name, path)}
<main id="main" class="wrap"><section class="hero"><span class="eyebrow">${esc(name)}</span><h1>${esc(u.volunteerTitle)}</h1><p class="sub">${esc(intro)}</p></section>
<div class="card" style="max-width:640px"><form id="vol" novalidate data-lang="${l}">
<label>${esc(u.name)}<input name="name" required maxlength="80" autocomplete="name" /></label>
<label>${esc(u.phone.replace(/ \(.*\)$/, ''))}<input name="phone" type="tel" required maxlength="30" autocomplete="tel" dir="ltr" /></label>
<label>${esc(u.email.replace(/ \(.*\)$/, ''))}<input name="email" type="email" maxlength="120" autocomplete="email" dir="ltr" /></label>
<label>${esc(u.area)}<input name="area" maxlength="120" /></label>
<label>${esc(u.skills)}<input name="skills" maxlength="300" /></label>
<label>${esc(u.availability)}<input name="availability" maxlength="200" /></label>
${v.campaigns.length ? `<label>${esc(u.volCampaign)}<select name="campaign"><option value="">${esc(u.anyWork)}</option>${v.campaigns.map(c => `<option value="${esc(c.slug)}"${c.slug === v.selected ? ' selected' : ''}>${esc(c.title)}</option>`).join('')}</select></label>` : ''}
<label>${esc(u.volMsg)}<textarea name="message" rows="3" maxlength="600"></textarea></label>
<input class="hp" name="website" tabindex="-1" autocomplete="off" aria-hidden="true" />
<label class="chk"><input type="checkbox" name="consent" required /> <span>${esc(u.volConsent)}</span></label>
<button class="btn" type="submit" data-busy="${esc(u.sending)}">${esc(u.volSend)}</button><div id="volmsg" role="status" aria-live="polite"></div></form></div></main>${foot(l, u, name)}
<script>(function(){var f=document.getElementById('vol');var esc=function(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})};
f.addEventListener('submit',function(e){e.preventDefault();var m=document.getElementById('volmsg');if(!f.reportValidity())return;var b=f.querySelector('button');var label=b.textContent;b.disabled=true;b.textContent=b.getAttribute('data-busy');
var d=Object.fromEntries(new FormData(f));d.lang=f.getAttribute('data-lang');d.consent=!!d.consent;
fetch('/api/blog?action=com_volunteer',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(d)}).then(function(r){return r.json().then(function(j){if(!r.ok)throw new Error(j.error||'Error');return j})})
.then(function(j){f.reset();m.innerHTML='<p class="msg ok">'+esc(j.message)+'</p>'}).catch(function(x){m.innerHTML='<p class="msg bad">'+esc(x.message)+'</p>'}).finally(function(){b.disabled=false;b.textContent=label})})})();</script></body></html>`;
};

export const volunteerMarkdown = (origin: string, v: { cfg: CommunitySettings; campaigns: { slug: string; title: string }[] }) => toMarkdown(origin, '/volunteer', 'Become a volunteer', [
  t3(v.cfg.intro.volunteer) || UI.en.volSub,
  v.campaigns.length ? `Campaigns that need volunteers:\n\n${v.campaigns.map(c => `- [${c.title}](${origin}/campaigns/${c.slug}.md)`).join('\n')}` : '',
  `Sign up on the web page: ${origin}/volunteer`,
].filter(Boolean).join('\n\n'));

/* ------------------------------------------------------------------ the donor's own page: status and receipt */

export const renderDonationPage = (d: Donation, campaign: Campaign | null, origin: string, l: CLang, v: { cfg: CommunitySettings; name: string; pay: PayInfo; gateway: boolean; tz: string }) => {
  const u = UI[l];
  const name = siteName(v.name, l);
  const tokenQ = `t=${encodeURIComponent(d.token)}`;
  const path = (x: CLang) => `/donation?${tokenQ}${q(x, '&')}`;
  const fund = fundName(v.cfg, d.fund, l);
  const forWhat = campaign ? t3(campaign.title, l) : u.anyCampaign;
  const cls = d.status === 'verified' ? 'b-ok' : d.status === 'rejected' ? 'b-bad' : 'b-warn';
  const org = t3(v.cfg.org.name, l) || name;
  const when = (iso: string) => { try { return new Intl.DateTimeFormat(LOCALE[l], { dateStyle: 'long', timeZone: v.tz }).format(new Date(iso)); } catch { return iso.slice(0, 10); } };
  const methods = [...v.pay.methods.map(m => ({ id: m.id, label: m.label })), ...(v.pay.qr ? [{ id: QR_METHOD, label: v.pay.qr.label }] : [])];
  const status = `<p><span class="badge ${cls}">${esc((u as Record<string, string>)[`st_${d.status}`] || d.status)}</span></p>`;
  const rows = [[u.fund, fund], [u.amount, amt(d.amount, d.currency)], [u.for, forWhat], [u.donor, d.name || u.anonymous], ...(d.method ? [[u.paidWith, [d.method, d.txId].filter(Boolean).join(' · ')]] : [])];
  const pending = d.status === 'pending' ? `<div class="card noprint"><h2>${esc(u.payTitle)}</h2>${methods.length ? `<p class="muted">${esc(u.payHow)}</p>${payBlock(l, u, v.pay)}
<form id="pay" style="margin-top:1rem"><label>${esc(u.method)}<select name="method">${methods.map(m => `<option value="${esc(m.id)}">${esc(m.label)}</option>`).join('')}</select></label>
<label>${esc(u.tx)}<input name="txId" required maxlength="40" dir="ltr" /></label><label>${esc(u.sender)}<input name="sender" maxlength="40" dir="ltr" /></label>
<div class="btns"><button class="btn" type="submit" data-busy="${esc(u.sending)}">${esc(u.submitPay)}</button>${v.gateway ? `<button class="btn ghost" type="button" id="online" data-busy="${esc(u.sending)}">${esc(u.online)}</button>` : ''}</div><div id="paymsg" role="status" aria-live="polite"></div></form>`
    : v.gateway ? `<button class="btn" type="button" id="online" data-busy="${esc(u.sending)}">${esc(u.online)}</button><div id="paymsg" role="status" aria-live="polite"></div>` : `<p class="msg warn">${esc(u.noPay)}</p>`}</div>` : '';
  const receipt = d.status === 'verified' ? `<div class="receipt">
<div class="rhead"><div><b>${esc(org)}</b>${v.cfg.org.reg ? `<div class="muted">${esc(u.reg)}: ${esc(v.cfg.org.reg)}</div>` : ''}${t3(v.cfg.org.address, l) ? `<div class="muted" style="white-space:pre-line">${esc(t3(v.cfg.org.address, l))}</div>` : ''}${[v.cfg.org.phone, v.cfg.org.email].filter(Boolean).length ? `<div class="muted" dir="ltr">${esc([v.cfg.org.phone, v.cfg.org.email].filter(Boolean).join(' · '))}</div>` : ''}</div>
<div style="text-align:end"><b style="font-size:1.1rem">${esc(d.fund === 'zakat' ? u.zakatReceipt : u.receipt)}</b><div class="muted">${esc(u.receiptNo)}: <bdi dir="ltr">${esc(d.receipt)}</bdi></div><div class="muted">${esc(u.received)}: ${esc(when(d.verifiedAt))}</div></div></div>
${d.fund === 'zakat' ? `<p class="zakat">${esc(u.zakatLine)}</p>` : `<p class="muted">${esc(fund)} — ${esc(u.notZakat)}</p>`}
<table><tbody>${rows.map(([k, val]) => `<tr><th style="width:38%">${esc(k)}</th><td><bdi>${esc(val)}</bdi></td></tr>`).join('')}</tbody></table>
${t3(v.cfg.receiptFooter, l) ? `<p class="muted" style="margin-top:1rem;white-space:pre-line">${esc(t3(v.cfg.receiptFooter, l))}</p>` : ''}
<p class="noprint" style="margin-top:1rem"><button class="btn" type="button" onclick="print()">${esc(u.print)}</button></p></div>` : '';
  const summary = d.status === 'verified' ? '' : `<div class="card"><table><tbody>${rows.map(([k, val]) => `<tr><th style="width:38%">${esc(k)}</th><td><bdi>${esc(val)}</bdi></td></tr>`).join('')}</tbody></table>${d.status === 'rejected' && d.reason ? `<p class="msg bad">${esc(u.reason)}: ${esc(d.reason)}</p>` : ''}</div>`;
  return `${head({ l, title: `${u.status} | ${name}`, desc: u.status, canonical: `${origin}/donate`, origin, noindex: true })}<body>${topBar(l, u, name, path)}
<main id="main" class="wrap"><section class="hero noprint"><span class="eyebrow">${esc(fund)}</span><h1>${esc(d.status === 'verified' ? (d.fund === 'zakat' ? u.zakatReceipt : u.receipt) : u.status)}</h1>${status}</section>
${d.status === 'verified' ? '' : ''}${receipt}${summary}${pending}</main>${foot(l, u, name)}
${d.status === 'pending' ? `<script>(function(){var tok=${jsonLd(d.token)};var esc=function(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})};
var post=function(a,b){return fetch('/api/blog?action='+a,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(b)}).then(function(r){return r.json().then(function(j){if(!r.ok)throw new Error(j.error||'Error');return j})})};
var m=document.getElementById('paymsg');var f=document.getElementById('pay');if(f)f.addEventListener('submit',function(e){e.preventDefault();if(!f.reportValidity())return;var d=Object.fromEntries(new FormData(f));d.token=tok;post('com_pay',d).then(function(){location.reload()}).catch(function(x){m.innerHTML='<p class="msg bad">'+esc(x.message)+'</p>'})});
var o=document.getElementById('online');if(o)o.addEventListener('click',function(){o.disabled=true;post('com_checkout',{token:tok}).then(function(j){if(j.redirect)location.href=j.redirect;else{o.disabled=false;m.innerHTML='<p class="msg warn">'+esc(j.message||'')+'</p>'}}).catch(function(x){o.disabled=false;m.innerHTML='<p class="msg bad">'+esc(x.message)+'</p>'})})})();</script>` : ''}</body></html>`;
};

/* ------------------------------------------------------------------ not found */

export const communityNotFound = (origin: string, l: CLang, name: string) => {
  const u = UI[l];
  const n = siteName(name, l);
  return `${head({ l, title: `${u.notFound} | ${n}`, desc: u.none, canonical: `${origin}/campaigns`, origin, noindex: true })}<body>${topBar(l, u, n, x => `/campaigns${q(x)}`)}
<main id="main" class="wrap"><section class="hero"><h1>${esc(u.notFound)}</h1><p class="sub">${esc(u.none)}</p><a class="btn" href="/campaigns${q(l)}">${esc(u.all)}</a></section></main>${foot(l, u, n)}</body></html>`;
};

/** Messages the forms show (in the donor's language). */
export const formMessage = (l: CLang, key: 'thanks' | 'volThanks' | 'yourLink' | 'noPay') => UI[l][key];
