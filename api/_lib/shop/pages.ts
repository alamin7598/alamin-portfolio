/**
 * Public pages of the shop, rendered on the server as small self-contained HTML in the website's look (like the
 * program pages): the shop (/shop, categories and search), a product (/shop/<slug>, JSON-LD Product with its offer),
 * the cart (/shop/cart) and checkout (/shop/checkout) — both kept in the browser and priced by the server — and the
 * buyer's private order page (/shop/order/<token>, never indexed). Markdown twins for agents. ?lang=bn|ar
 * (Arabic right to left). One <h1> per page; every text is escaped.
 */
import { renderMarkdown } from '../../../shared/markdown.js';
import { price } from '../landingPage.js';
import { toMarkdown } from '../agent.js';
import {
  STATUS_LABEL, S_LANGS, orderPath, productPath, shopPath, tx,
  type Order, type SLang, type ShopItem, type ShopSettings, type Tri,
} from '../../../shared/shop.js';
import type { ManualPayment } from './orders.js';

const esc = (s: unknown) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
const jsonScript = (o: unknown) => JSON.stringify(o).replace(/</g, '\\u003c').replace(new RegExp('\u2028', 'g'), '\\u2028').replace(new RegExp('\u2029', 'g'), '\\u2029');
const abs = (origin: string, u: string) => (!u ? '' : /^https?:\/\//i.test(u) ? u : origin + (u.startsWith('/') ? u : '/' + u));
const LANG_NAME: Record<SLang, string> = { en: 'English', bn: 'বাংলা', ar: 'العربية' };
const LOCALE: Record<SLang, string> = { en: 'en-GB', bn: 'bn-BD', ar: 'ar-u-nu-latn' };
const plain = (s: string) => s.replace(/!\[[^\]]*\]\([^)]*\)/g, ' ').replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').replace(/[#*_>`~]/g, ' ').replace(/\s+/g, ' ').trim();
const clip = (s: string, n: number) => (s.length <= n ? s : `${s.slice(0, n - 1).replace(/\s+\S*$/, '')}…`);
const md = (s: string) => renderMarkdown(s.replace(/^(#{1,4}) /gm, (_, h: string) => `${'#'.repeat(Math.min(6, h.length + 1))} `));
const when = (iso: string, l: SLang, tz = 'Asia/Dhaka') => { try { return new Intl.DateTimeFormat(LOCALE[l], { dateStyle: 'medium', timeStyle: 'short', timeZone: tz }).format(new Date(iso)); } catch { return iso.slice(0, 16).replace('T', ' '); } };

export const UI = {
  en: {
    shop: 'Shop', cart: 'Cart', search: 'Search products', searchBtn: 'Search', all: 'All', none: 'No products here yet. Please check again soon.', noMatch: 'Nothing matches your search.',
    add: 'Add to cart', added: 'Added to cart', view: 'View', outOfStock: 'Out of stock', left: '{n} left', digital: 'Digital download', physical: 'Delivered to you',
    qty: 'Quantity', details: 'Details', weight: 'Weight', size: 'Size', unit: 'Per', instant: 'Download links arrive as soon as the payment is confirmed.', delivery: 'Delivery',
    cartTitle: 'Your cart', empty: 'Your cart is empty.', keepShopping: 'Continue shopping', remove: 'Remove', subtotal: 'Subtotal', discount: 'Discount', total: 'Total',
    checkout: 'Checkout', checkoutTitle: 'Checkout', yourDetails: 'Your details', name: 'Full name', phone: 'Phone / WhatsApp', email: 'Email', emailDigital: 'Email (your download links go here)', emailOpt: 'Email (optional, for updates)',
    address: 'Delivery address', area: 'Delivery area', chooseArea: 'Choose your area', note: 'Note for us (optional)', promo: 'Promo code (optional)', apply: 'Apply',
    payHow: 'How you pay', payManual: 'Pay now (mobile banking, bank or QR)', payCod: 'Cash on delivery', payOnline: 'Pay online', place: 'Place order', placing: 'Placing your order…',
    free: 'Free', freeOver: 'Free delivery from {amount}', days: '{d} days', terms: 'Terms', agree: 'I agree to the terms.', fail: 'Could not place the order. Please try again.',
    changed: 'Some items changed (price or stock). Please check your cart.', gone: 'No longer available', stockOnly: 'Only {n} left', maxOnly: 'At most {n} per order',
    promoBad: 'This promo code cannot be used for this order.', promoOk: 'Promo applied: {label}',
    orderTitle: 'Order {n}', orderSub: 'Keep this page: it is your private link to this order.', status: 'Status', placed: 'Placed', items: 'Items', tracking: 'Tracking number',
    payTitle: 'Pay and send the transaction ID', payNote: 'Send {amount} with one of these, then enter the transaction ID below.', method: 'How you paid', tx: 'Transaction ID', sender: 'Sent from (number or name, optional)',
    send: 'Send payment', sending: 'Sending…', sentWait: 'Payment sent — we will confirm it soon.', payUntil: 'Please pay before', qrScan: 'Scan to pay', copy: 'Copy', copied: 'Copied',
    codInfo: 'You pay {amount} in cash when your order arrives.', paidInfo: 'Paid — thank you.', receipt: 'Receipt', downloads: 'Your downloads', download: 'Download',
    dlLeft: '{used} of {limit} downloads used · until {date}', dlOff: 'Not available', dlManual: 'We will send your files by email.', history: 'History', back: 'Back to the shop',
    notFound: 'Not found', notFoundText: 'This page does not exist or is no longer available.', orNumber: 'Your order number', reference: 'Write the order number as the reference.',
    langs: 'Languages', skip: 'Skip to content', privacy: 'Privacy',
  },
  bn: {
    shop: 'দোকান', cart: 'কার্ট', search: 'পণ্য খুঁজুন', searchBtn: 'খুঁজুন', all: 'সব', none: 'এখানে এখনো কোনো পণ্য নেই। শিগগিরই আবার দেখুন।', noMatch: 'আপনার খোঁজার সাথে কিছু মেলেনি।',
    add: 'কার্টে যোগ করুন', added: 'কার্টে যোগ হয়েছে', view: 'দেখুন', outOfStock: 'স্টকে নেই', left: 'আর {n}টি আছে', digital: 'ডিজিটাল ডাউনলোড', physical: 'আপনার কাছে পৌঁছে দেওয়া হয়',
    qty: 'পরিমাণ', details: 'বিস্তারিত', weight: 'ওজন', size: 'মাপ', unit: 'প্রতি', instant: 'পেমেন্ট নিশ্চিত হলেই ডাউনলোড লিংক পাবেন।', delivery: 'ডেলিভারি',
    cartTitle: 'আপনার কার্ট', empty: 'আপনার কার্ট খালি।', keepShopping: 'কেনাকাটা চালিয়ে যান', remove: 'সরান', subtotal: 'উপমোট', discount: 'ছাড়', total: 'সর্বমোট',
    checkout: 'চেকআউট', checkoutTitle: 'চেকআউট', yourDetails: 'আপনার তথ্য', name: 'পুরো নাম', phone: 'ফোন / WhatsApp', email: 'ইমেইল', emailDigital: 'ইমেইল (ডাউনলোড লিংক এখানে যাবে)', emailOpt: 'ইমেইল (ঐচ্ছিক, আপডেটের জন্য)',
    address: 'ডেলিভারির ঠিকানা', area: 'ডেলিভারি এলাকা', chooseArea: 'আপনার এলাকা বাছুন', note: 'আমাদের জন্য নোট (ঐচ্ছিক)', promo: 'প্রোমো কোড (ঐচ্ছিক)', apply: 'প্রয়োগ',
    payHow: 'কীভাবে পরিশোধ করবেন', payManual: 'এখনই পরিশোধ (মোবাইল ব্যাংকিং, ব্যাংক বা QR)', payCod: 'ক্যাশ অন ডেলিভারি', payOnline: 'অনলাইনে পরিশোধ', place: 'অর্ডার করুন', placing: 'অর্ডার হচ্ছে…',
    free: 'ফ্রি', freeOver: '{amount} থেকে ফ্রি ডেলিভারি', days: '{d} দিন', terms: 'শর্তাবলি', agree: 'আমি শর্তাবলিতে সম্মত।', fail: 'অর্ডার করা যায়নি। আবার চেষ্টা করুন।',
    changed: 'কিছু পণ্য বদলেছে (দাম বা স্টক)। কার্ট দেখে নিন।', gone: 'আর পাওয়া যাচ্ছে না', stockOnly: 'আর মাত্র {n}টি আছে', maxOnly: 'এক অর্ডারে সর্বোচ্চ {n}টি',
    promoBad: 'এই প্রোমো কোড এই অর্ডারে চলবে না।', promoOk: 'প্রোমো প্রয়োগ হয়েছে: {label}',
    orderTitle: 'অর্ডার {n}', orderSub: 'এই পেজটি রেখে দিন: এটি এই অর্ডারের আপনার ব্যক্তিগত লিংক।', status: 'অবস্থা', placed: 'অর্ডারের সময়', items: 'পণ্য', tracking: 'ট্র্যাকিং নম্বর',
    payTitle: 'পেমেন্ট করে ট্রানজেকশন আইডি দিন', payNote: 'নিচের যেকোনো একটিতে {amount} পাঠান, তারপর ট্রানজেকশন আইডি দিন।', method: 'কীভাবে পেমেন্ট করেছেন', tx: 'ট্রানজেকশন আইডি', sender: 'যে নম্বর/নাম থেকে পাঠিয়েছেন (ঐচ্ছিক)',
    send: 'পেমেন্ট জমা দিন', sending: 'পাঠানো হচ্ছে…', sentWait: 'পেমেন্ট জমা হয়েছে — শিগগিরই নিশ্চিত করা হবে।', payUntil: 'এর আগে পরিশোধ করুন', qrScan: 'স্ক্যান করে পরিশোধ করুন', copy: 'কপি', copied: 'কপি হয়েছে',
    codInfo: 'অর্ডার হাতে পেয়ে {amount} নগদে পরিশোধ করবেন।', paidInfo: 'পরিশোধিত — ধন্যবাদ।', receipt: 'রসিদ', downloads: 'আপনার ডাউনলোড', download: 'ডাউনলোড',
    dlLeft: '{limit} বারের মধ্যে {used} বার ডাউনলোড · {date} পর্যন্ত', dlOff: 'পাওয়া যাচ্ছে না', dlManual: 'ফাইলগুলো আমরা ইমেইলে পাঠাব।', history: 'ইতিহাস', back: 'দোকানে ফিরুন',
    notFound: 'পাওয়া যায়নি', notFoundText: 'এই পেজটি নেই অথবা আর পাওয়া যাচ্ছে না।', orNumber: 'আপনার অর্ডার নম্বর', reference: 'রেফারেন্সে অর্ডার নম্বর লিখুন।',
    langs: 'ভাষা', skip: 'মূল অংশে যান', privacy: 'গোপনীয়তা',
  },
  ar: {
    shop: 'المتجر', cart: 'السلة', search: 'ابحث عن منتج', searchBtn: 'بحث', all: 'الكل', none: 'لا توجد منتجات هنا بعد. يُرجى المراجعة قريبًا.', noMatch: 'لا شيء يطابق بحثك.',
    add: 'أضف إلى السلة', added: 'أُضيف إلى السلة', view: 'عرض', outOfStock: 'غير متوفر', left: 'بقي {n}', digital: 'تنزيل رقمي', physical: 'يُوصَّل إليك',
    qty: 'الكمية', details: 'التفاصيل', weight: 'الوزن', size: 'المقاس', unit: 'لكل', instant: 'تصلك روابط التنزيل فور تأكيد الدفع.', delivery: 'التوصيل',
    cartTitle: 'سلتك', empty: 'سلتك فارغة.', keepShopping: 'تابع التسوق', remove: 'إزالة', subtotal: 'المجموع الفرعي', discount: 'الخصم', total: 'الإجمالي',
    checkout: 'إتمام الطلب', checkoutTitle: 'إتمام الطلب', yourDetails: 'بياناتك', name: 'الاسم الكامل', phone: 'الهاتف / واتساب', email: 'البريد الإلكتروني', emailDigital: 'البريد الإلكتروني (تصلك روابط التنزيل عليه)', emailOpt: 'البريد الإلكتروني (اختياري للتحديثات)',
    address: 'عنوان التوصيل', area: 'منطقة التوصيل', chooseArea: 'اختر منطقتك', note: 'ملاحظة لنا (اختياري)', promo: 'رمز الخصم (اختياري)', apply: 'تطبيق',
    payHow: 'طريقة الدفع', payManual: 'ادفع الآن (محفظة جوال أو بنك أو QR)', payCod: 'الدفع عند الاستلام', payOnline: 'ادفع عبر الإنترنت', place: 'أرسل الطلب', placing: 'جارٍ إرسال طلبك…',
    free: 'مجانًا', freeOver: 'توصيل مجاني ابتداءً من {amount}', days: '{d} أيام', terms: 'الشروط', agree: 'أوافق على الشروط.', fail: 'تعذّر إرسال الطلب. حاول مرة أخرى.',
    changed: 'تغيّر بعض المنتجات (السعر أو المخزون). راجع سلتك.', gone: 'لم يعد متوفرًا', stockOnly: 'بقي {n} فقط', maxOnly: 'الحد الأقصى {n} لكل طلب',
    promoBad: 'لا يمكن استخدام رمز الخصم لهذا الطلب.', promoOk: 'تم تطبيق الخصم: {label}',
    orderTitle: 'الطلب {n}', orderSub: 'احتفظ بهذه الصفحة: إنها رابطك الخاص لهذا الطلب.', status: 'الحالة', placed: 'وقت الطلب', items: 'المنتجات', tracking: 'رقم التتبع',
    payTitle: 'ادفع وأرسل رقم العملية', payNote: 'أرسل {amount} بإحدى هذه الطرق، ثم أدخل رقم العملية أدناه.', method: 'طريقة الدفع', tx: 'رقم العملية', sender: 'أُرسل من (رقم أو اسم، اختياري)',
    send: 'أرسل الدفع', sending: 'جارٍ الإرسال…', sentWait: 'تم إرسال الدفع — سنؤكده قريبًا.', payUntil: 'يُرجى الدفع قبل', qrScan: 'امسح للدفع', copy: 'نسخ', copied: 'تم النسخ',
    codInfo: 'تدفع {amount} نقدًا عند وصول طلبك.', paidInfo: 'مدفوع — شكرًا لك.', receipt: 'الإيصال', downloads: 'تنزيلاتك', download: 'تنزيل',
    dlLeft: 'استُخدم {used} من {limit} · حتى {date}', dlOff: 'غير متاح', dlManual: 'سنرسل ملفاتك بالبريد الإلكتروني.', history: 'السجل', back: 'العودة إلى المتجر',
    notFound: 'غير موجود', notFoundText: 'هذه الصفحة غير موجودة أو لم تعد متاحة.', orNumber: 'رقم طلبك', reference: 'اكتب رقم الطلب في المرجع.',
    langs: 'اللغات', skip: 'انتقل إلى المحتوى', privacy: 'الخصوصية',
  },
} satisfies Record<SLang, Record<string, string>>;
export type U = typeof UI.en;
const fill = (s: string, v: Record<string, string | number>) => s.replace(/\{(\w+)\}/g, (_, k) => String(v[k] ?? ''));

export type Brand = { name: Tri; initials: string };

const fonts = (l: SLang) => {
  const fam = ['Outfit:wght@600;700;800', 'Plus+Jakarta+Sans:wght@400;600;700', ...(l === 'bn' ? ['Hind+Siliguri:wght@400;500;600;700'] : []), ...(l === 'ar' ? ['Noto+Kufi+Arabic:wght@400;600;700'] : [])];
  return `<link rel="preconnect" href="https://fonts.googleapis.com" /><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin /><link rel="stylesheet" href="https://fonts.googleapis.com/css2?${fam.map(f => `family=${f}`).join('&')}&display=swap" />`;
};

const CSS = `:root{color-scheme:dark;--bg:#030014;--card:rgba(18,4,43,.8);--line:rgba(255,255,255,.1);--ink:#fff;--ink2:#e2e8f0;--muted:#a5a3c4;--f:#d946ef;--p:#9333ea;--ok:#34d399;--r:20px}
*{box-sizing:border-box}html{overflow-x:hidden}body{margin:0;background:var(--bg);color:var(--ink2);font:400 16px/1.65 "Plus Jakarta Sans",system-ui,sans-serif;overflow-x:hidden}
body:lang(bn){font-family:"Hind Siliguri","Plus Jakarta Sans",system-ui,sans-serif}
body:lang(ar),body:lang(ar) h1,body:lang(ar) h2,body:lang(ar) h3{font-family:"Noto Kufi Arabic",system-ui,sans-serif;letter-spacing:0!important}
body::before{content:"";position:fixed;inset:0;z-index:-1;background:radial-gradient(60rem 36rem at 85% -10%,rgba(147,51,234,.32),transparent 60%),radial-gradient(48rem 30rem at -10% 20%,rgba(217,70,239,.2),transparent 60%)}
a{color:#f0abfc}a:hover{color:#fff}img{max-width:100%;height:auto}
h1,h2,h3{font-family:Outfit,"Plus Jakarta Sans",system-ui,sans-serif;color:var(--ink);line-height:1.15;letter-spacing:-.02em;margin:0}
h1{font-size:clamp(1.9rem,5vw,3rem);margin:.3rem 0 .7rem}h2{font-size:clamp(1.25rem,2.6vw,1.6rem);margin-bottom:.8rem}h3{font-size:1.05rem}
.wrap{width:min(1160px,100% - 2rem);margin-inline:auto}.skip{position:absolute;inset-inline-start:0;top:0;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}.skip:focus{width:auto;height:auto;clip-path:none;inset-inline-start:1rem;top:1rem;background:#fff;color:#000;padding:.5rem 1rem;z-index:9}
.top{position:sticky;top:0;z-index:5;backdrop-filter:blur(14px);background:rgba(3,0,20,.75);border-bottom:1px solid var(--line)}
.top .wrap{display:flex;align-items:center;gap:.6rem;min-height:62px;flex-wrap:wrap}.brand{display:flex;align-items:center;gap:.55rem;color:#fff;text-decoration:none;font-weight:700;min-width:0}
.brand b{display:grid;place-items:center;width:34px;height:34px;flex:none;border-radius:11px;background:linear-gradient(135deg,var(--p),var(--f));font-family:Outfit}.brand span{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:40vw}
.nav{margin-inline-start:auto;display:flex;align-items:center;gap:.3rem}.nav a{padding:.35rem .6rem;border-radius:999px;color:var(--muted);text-decoration:none;font-size:.88rem;white-space:nowrap}.nav a[aria-current]{background:rgba(217,70,239,.18);color:#fff}
.cartlink{display:inline-flex!important;align-items:center;gap:.35rem;border:1px solid var(--line);color:#fff!important}.count{display:inline-grid;place-items:center;min-width:1.3rem;height:1.3rem;padding:0 .3rem;border-radius:999px;background:var(--f);color:#fff;font-size:.75rem;font-weight:700}
.btn{display:inline-flex;align-items:center;justify-content:center;gap:.5rem;padding:.8rem 1.3rem;border-radius:14px;border:0;background:linear-gradient(135deg,var(--p),var(--f));color:#fff;font:700 1rem inherit;font-family:inherit;text-decoration:none;cursor:pointer;box-shadow:0 10px 30px -12px rgba(217,70,239,.6)}
.btn:hover{color:#fff;filter:brightness(1.1)}.btn[disabled]{opacity:.55;cursor:not-allowed}.btn.ghost{background:transparent;border:1px solid var(--line);box-shadow:none}.btn.sm{padding:.5rem .9rem;font-size:.9rem;border-radius:11px}.btn.block{width:100%}
.hero{padding:2.4rem 0 1.2rem}.sub{font-size:1.08rem;color:var(--muted);max-width:46rem;margin:0}
.bar{display:flex;flex-wrap:wrap;gap:.6rem;align-items:center;margin:1rem 0 1.4rem}.bar form{display:flex;gap:.5rem;flex:1 1 260px;min-width:0}.chips{display:flex;gap:.4rem;overflow-x:auto;padding-bottom:.2rem;max-width:100%}
.chip{flex:none;padding:.4rem .85rem;border-radius:999px;border:1px solid var(--line);color:var(--ink2);text-decoration:none;font-size:.88rem;white-space:nowrap}.chip[aria-current]{background:#fff;color:#12042b;border-color:#fff;font-weight:700}
.grid{display:grid;gap:1.1rem;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));padding-bottom:3rem}@media(max-width:560px){.grid{grid-template-columns:repeat(2,minmax(0,1fr));gap:.7rem}.prod .in{padding:.7rem}.prod .row{padding:0 .7rem .7rem}.prod .row .btn{width:100%}.price{font-size:1.05rem}}
.card{background:var(--card);border:1px solid var(--line);border-radius:var(--r);padding:1.25rem;backdrop-filter:blur(8px)}.card+.card{margin-top:1.2rem}
.prod{display:flex;flex-direction:column;padding:0;overflow:hidden}.prod .ph{display:block;aspect-ratio:1/1;background:rgba(255,255,255,.04)}.prod .ph img{width:100%;height:100%;object-fit:cover;display:block}
.prod .in{padding:1rem;display:grid;gap:.4rem;flex:1;align-content:start}.prod h2{font-size:1.05rem;margin:0}.prod h2 a{color:#fff;text-decoration:none}.prod .row{display:flex;align-items:center;justify-content:space-between;gap:.5rem;margin-top:auto;padding:0 1rem 1rem;flex-wrap:wrap}
.cat{font-size:.75rem;color:var(--muted);text-transform:uppercase;letter-spacing:.07em}.price{font:800 1.25rem Outfit,sans-serif;color:#fff}.price.big{font-size:2rem}
.tag{display:inline-block;padding:.15rem .6rem;border-radius:999px;font-size:.75rem;font-weight:700;background:rgba(255,255,255,.08);color:var(--ink2)}.tag.ok{background:rgba(52,211,153,.15);color:#6ee7b7}.tag.bad{background:rgba(251,113,133,.15);color:#fda4af}.tag.warn{background:rgba(251,191,36,.15);color:#fde68a}
.ph0{display:grid;place-items:center;height:100%;font:800 2.6rem Outfit,sans-serif;color:rgba(255,255,255,.25)}
.pgrid{display:grid;gap:1.6rem;grid-template-columns:1fr;padding:1.8rem 0 3rem}@media(min-width:900px){.pgrid{grid-template-columns:minmax(0,1.05fr) minmax(0,1fr)}}
.gal .main{border-radius:var(--r);overflow:hidden;border:1px solid var(--line);aspect-ratio:1/1;background:rgba(255,255,255,.04)}.gal .main img{width:100%;height:100%;object-fit:cover;display:block}
.thumbs{display:flex;gap:.5rem;margin-top:.6rem;overflow-x:auto}.thumbs button{flex:none;width:64px;height:64px;padding:0;border-radius:12px;overflow:hidden;border:2px solid transparent;background:none;cursor:pointer}.thumbs button[aria-current]{border-color:var(--f)}.thumbs img{width:100%;height:100%;object-fit:cover}
.facts{display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:.6rem;margin:1rem 0}.fact{padding:.6rem .8rem;border-radius:14px;border:1px solid var(--line);background:rgba(255,255,255,.03)}.fact span{display:block;font-size:.72rem;color:var(--muted);text-transform:uppercase;letter-spacing:.07em}.fact b{color:#fff}
.buy{display:flex;gap:.6rem;align-items:stretch;flex-wrap:wrap;margin:1rem 0}.qty{display:inline-flex;align-items:center;border:1px solid var(--line);border-radius:12px;overflow:hidden}.qty button{width:2.4rem;height:2.6rem;border:0;background:rgba(255,255,255,.05);color:#fff;font-size:1.1rem;cursor:pointer}.qty input{width:3rem;height:2.6rem;border:0;text-align:center;background:transparent;color:#fff;font:inherit;padding:0;border-radius:0}
.prose h2,.prose h3{margin:1rem 0 .5rem}.prose ul{padding-inline-start:1.2rem}
form.f{display:grid;gap:.8rem}label{display:grid;gap:.3rem;font-size:.88rem;color:var(--muted)}
input,select,textarea{width:100%;padding:.7rem .85rem;border-radius:12px;border:1px solid rgba(255,255,255,.16);background:rgba(255,255,255,.05);color:#fff;font:inherit}select option{color:#000}
input:focus,select:focus,textarea:focus,button:focus-visible,a:focus-visible{outline:2px solid var(--f);outline-offset:1px}.two{display:grid;gap:.8rem}@media(min-width:640px){.two{grid-template-columns:1fr 1fr}}
.cgrid{display:grid;gap:1.4rem;grid-template-columns:1fr;padding:1.4rem 0 3rem}@media(min-width:960px){.cgrid{grid-template-columns:minmax(0,1fr) 380px}.side{position:sticky;top:80px;align-self:start}}
.lines{list-style:none;margin:0;padding:0;display:grid;gap:.7rem}.line{display:grid;grid-template-columns:64px minmax(0,1fr) auto;gap:.8rem;align-items:center;padding:.7rem;border-radius:16px;border:1px solid var(--line);background:rgba(255,255,255,.03)}
.line img,.line .ph0{width:64px;height:64px;border-radius:12px;object-fit:cover;font-size:1.3rem;background:rgba(255,255,255,.05)}.line .t{min-width:0}.line .t a{color:#fff;text-decoration:none;font-weight:600;display:block;overflow:hidden;text-overflow:ellipsis}.line .t small{color:var(--muted);display:block}
.line .end{display:grid;gap:.35rem;justify-items:end}.link{background:none;border:0;color:var(--muted);text-decoration:underline;cursor:pointer;font:inherit;font-size:.82rem;padding:0}
.sum{display:grid;gap:.35rem;margin:.6rem 0}.sum div{display:flex;justify-content:space-between;gap:1rem}.sum .tot{border-top:1px solid var(--line);padding-top:.5rem;margin-top:.3rem;font-weight:700;color:#fff;font-size:1.1rem}
.opts{display:grid;gap:.5rem}.opt{display:flex;gap:.6rem;align-items:flex-start;padding:.7rem .85rem;border-radius:14px;border:1px solid var(--line);cursor:pointer;color:var(--ink2)}.opt input{width:auto;margin-top:.3rem}.opt:has(input:checked){border-color:var(--f);background:rgba(217,70,239,.08)}
.methods{display:grid;gap:.6rem}.meth{padding:.8rem 1rem;border-radius:14px;border:2px solid var(--line);background:rgba(255,255,255,.03)}.meth b{display:block;font-size:.78rem;text-transform:uppercase;letter-spacing:.08em}.meth .acc{display:flex;align-items:center;justify-content:space-between;gap:.6rem;flex-wrap:wrap;margin-top:.3rem}.meth .acc span{font:700 1.25rem ui-monospace,monospace;color:#fff;word-break:break-all;direction:ltr}.meth p{margin:.35rem 0 0;font-size:.85rem;color:var(--muted)}
.qr{display:flex;gap:1rem;align-items:center;flex-wrap:wrap}.qr img{width:170px;height:170px;object-fit:contain;background:#fff;border-radius:14px;padding:6px}
.msg{padding:.85rem 1rem;border-radius:14px;font-size:.95rem}.msg.ok{background:rgba(52,211,153,.12);border:1px solid rgba(52,211,153,.35);color:#a7f3d0}.msg.warn{background:rgba(251,191,36,.1);border:1px solid rgba(251,191,36,.35);color:#fde68a}.msg.bad{background:rgba(251,113,133,.1);border:1px solid rgba(251,113,133,.35);color:#fecdd3}
.muted{color:var(--muted);font-size:.9rem}.hp{position:absolute;width:1px;height:1px;opacity:0;overflow:hidden;clip-path:inset(50%);pointer-events:none}
.hist{list-style:none;margin:0;padding:0;display:grid;gap:.4rem}.hist li{display:flex;gap:.8rem;font-size:.9rem;flex-wrap:wrap}.hist time{color:var(--muted);min-width:9rem}
.dl{display:flex;justify-content:space-between;align-items:center;gap:.8rem;flex-wrap:wrap;padding:.7rem 0;border-top:1px solid var(--line)}.dl:first-of-type{border-top:0}
.toast{position:fixed;inset-inline:1rem;bottom:1rem;margin:auto;max-width:360px;padding:.8rem 1rem;border-radius:14px;background:#12042b;border:1px solid var(--f);color:#fff;z-index:20;text-align:center}
footer{border-top:1px solid var(--line);margin-top:2rem;padding:1.4rem 0;color:var(--muted);font-size:.85rem}
@media print{.top,footer,.btn{display:none}}`;

type HeadOpts = { l: SLang; title: string; desc: string; canonical: string; origin: string; image?: string; noindex?: boolean; alternates?: (x: SLang) => string; md?: string; ld?: unknown };
const head = (o: HeadOpts) => `<!doctype html>
<html lang="${o.l}"${o.l === 'ar' ? ' dir="rtl"' : ''}><head><meta charset="utf-8" /><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
<title>${esc(o.title)}</title><meta name="description" content="${esc(o.desc)}" /><meta name="robots" content="${o.noindex ? 'noindex, nofollow' : 'index, follow, max-image-preview:large'}" />
<meta name="theme-color" content="#030014" /><link rel="canonical" href="${esc(o.canonical)}" />
${!o.noindex && o.alternates ? [...S_LANGS.map(x => `<link rel="alternate" hreflang="${x}" href="${esc(o.origin + o.alternates!(x))}" />`), `<link rel="alternate" hreflang="x-default" href="${esc(o.origin + o.alternates('en'))}" />`].join('') : ''}
${o.md ? `<link rel="alternate" type="text/markdown" href="${esc(o.md)}" />` : ''}
<link rel="icon" href="/favicon.ico" sizes="any" /><meta property="og:type" content="${o.ld && (o.ld as any)['@type'] === 'Product' ? 'product' : 'website'}" /><meta property="og:title" content="${esc(o.title)}" /><meta property="og:description" content="${esc(o.desc)}" />
<meta property="og:url" content="${esc(o.canonical)}" /><meta property="og:image" content="${esc(o.image || `${o.origin}/og-image.jpg`)}" /><meta name="twitter:card" content="summary_large_image" />
${fonts(o.l)}<style>${CSS.replace(/\n/g, '')}</style>${o.ld ? `<script type="application/ld+json">${jsonScript(o.ld)}</script>` : ''}</head>`;

const topBar = (l: SLang, u: U, b: Brand, path: (x: SLang) => string, here: 'shop' | 'cart' | '') => `<a class="skip" href="#main">${esc(u.skip)}</a><header class="top"><div class="wrap">
<a class="brand" href="${l === 'en' ? '/' : `/?lang=${l}`}"><b>${esc(b.initials)}</b><span>${esc(tx(b.name, l))}</span></a>
<nav class="nav" aria-label="${esc(u.shop)}"><a href="${esc(shopPath(l))}"${here === 'shop' ? ' aria-current="page"' : ''}>${esc(u.shop)}</a><a class="cartlink" href="${esc(shopPath(l, '/cart'))}"${here === 'cart' ? ' aria-current="page"' : ''}>${esc(u.cart)} <span class="count" data-cart-count>0</span></a></nav>
<nav class="nav" aria-label="${esc(u.langs)}" style="margin-inline-start:0">${S_LANGS.map(x => `<a href="${esc(path(x))}" hreflang="${x}" lang="${x}"${x === l ? ' aria-current="true"' : ''}>${esc(LANG_NAME[x])}</a>`).join('')}</nav></div></header>`;
const foot = (l: SLang, u: U, b: Brand) => `<footer><div class="wrap">© ${new Date().getUTCFullYear()} ${esc(tx(b.name, l))} · <a href="${esc(shopPath(l))}">${esc(u.shop)}</a> · <a href="/privacy${l === 'en' ? '' : `?lang=${l}`}">${esc(u.privacy)}</a></div></footer>`;

/** Shared browser code: the cart in localStorage (ids and quantities only), the badge and "Add to cart". */
const CART_JS = `(function(){var K='shop-cart-v1';function rd(){try{var c=JSON.parse(localStorage.getItem(K)||'[]');return Array.isArray(c)?c.filter(function(x){return x&&typeof x.id==='string'&&x.qty>0}).slice(0,50):[]}catch(e){return[]}}
function wr(c){try{localStorage.setItem(K,JSON.stringify(c))}catch(e){}badge()}function badge(){var n=rd().reduce(function(s,x){return s+x.qty},0);document.querySelectorAll('[data-cart-count]').forEach(function(e){e.textContent=String(n)})}
function add(id,q,max){var c=rd(),f=null;c.forEach(function(x){if(x.id===id)f=x});if(f)f.qty=Math.min(max||99,f.qty+q);else c.push({id:id,qty:Math.min(max||99,q)});wr(c)}
function toast(t){var d=document.createElement('div');d.className='toast';d.setAttribute('role','status');d.textContent=t;document.body.appendChild(d);setTimeout(function(){d.remove()},2200)}
window.ShopCart={read:rd,write:wr,add:add,toast:toast,badge:badge};badge();window.addEventListener('storage',badge);
document.addEventListener('click',function(e){var b=e.target.closest&&e.target.closest('[data-add]');if(!b)return;e.preventDefault();var qi=document.querySelector('[data-qty]');var q=b.hasAttribute('data-use-qty')&&qi?Math.max(1,parseInt(qi.value,10)||1):1;add(b.getAttribute('data-add'),q,parseInt(b.getAttribute('data-max'),10)||99);toast(b.getAttribute('data-added')||'Added')});})();`;

const page = (o: HeadOpts & { brand: Brand; u: U; here: 'shop' | 'cart' | ''; path: (x: SLang) => string; body: string; script?: string; data?: unknown }) =>
  `${head(o)}<body>${topBar(o.l, o.u, o.brand, o.path, o.here)}<main id="main" class="wrap">${o.body}</main>${foot(o.l, o.u, o.brand)}`
  + `${o.data !== undefined ? `<script type="application/json" id="shop-data">${jsonScript(o.data)}</script>` : ''}<script>${CART_JS}</script>${o.script ? `<script>${o.script}</script>` : ''}</body></html>`;

const imgOf = (origin: string, i: ShopItem) => (i.images[0] ? abs(origin, i.images[0]) : '');
const initialsOf = (s: string) => esc((s.trim()[0] || '•').toUpperCase());
const stockTag = (i: ShopItem, u: U) => (!i.inStock ? `<span class="tag bad">${esc(u.outOfStock)}</span>` : i.left !== null && i.left <= 5 ? `<span class="tag warn">${esc(fill(u.left, { n: i.left }))}</span>` : i.kind === 'digital' ? `<span class="tag ok">${esc(u.digital)}</span>` : '');

/* ------------------------------------------------------------------ the shop */

export const renderShop = (o: { items: ShopItem[]; s: ShopSettings; origin: string; l: SLang; brand: Brand; category: string; q: string }) => {
  const { l, s, origin, brand } = o;
  const u = UI[l];
  const cats = [...new Map(o.items.map(i => [i.categoryId, i.category])).entries()];
  const needle = o.q.trim().toLowerCase();
  const shown = o.items.filter(i => (!o.category || i.categoryId === o.category)
    && (!needle || [i.title.en, i.title.bn, i.title.ar, i.detail.en, i.detail.bn, i.detail.ar, i.category.en].join(' ').toLowerCase().includes(needle)));
  const listUrl = (cat: string, x: SLang = l) => { const p = new URLSearchParams(); if (cat) p.set('category', cat); if (x !== 'en') p.set('lang', x); const q = p.toString(); return `/shop${q ? `?${q}` : ''}`; };
  const qs = (cat: string) => listUrl(cat);
  const title = tx(s.title, l) || u.shop;
  const card = (i: ShopItem) => {
    const href = productPath(i.slug, l);
    const name = tx(i.title, l);
    return `<article class="card prod"><a class="ph" href="${esc(href)}" tabindex="-1" aria-hidden="true">${i.images[0] ? `<img src="${esc(i.images[0])}" alt="" loading="lazy" width="400" height="400" />` : `<span class="ph0">${initialsOf(name)}</span>`}</a>
<div class="in"><span class="cat">${esc(tx(i.category, l))}</span><h2><a href="${esc(href)}">${esc(name)}</a></h2>${tx(i.detail, l) ? `<p class="muted" style="margin:0">${esc(clip(tx(i.detail, l), 110))}</p>` : ''}<div>${stockTag(i, u)}</div></div>
<div class="row"><span class="price">${esc(price(i.price, i.currency))}</span>${i.inStock ? `<button class="btn sm" type="button" data-add="${esc(i.id)}" data-max="${Math.min(i.maxPerOrder, i.left ?? 99)}" data-added="${esc(u.added)}">${esc(u.add)}</button>` : ''}</div></article>`;
  };
  const body = `<section class="hero"><h1>${esc(title)}</h1>${tx(s.intro, l) ? `<p class="sub">${esc(tx(s.intro, l))}</p>` : ''}</section>
<div class="bar"><form method="get" action="/shop" role="search">${l !== 'en' ? `<input type="hidden" name="lang" value="${l}" />` : ''}${o.category ? `<input type="hidden" name="category" value="${esc(o.category)}" />` : ''}<input type="search" name="q" value="${esc(o.q)}" placeholder="${esc(u.search)}" aria-label="${esc(u.search)}" maxlength="60" /><button class="btn sm" type="submit">${esc(u.searchBtn)}</button></form></div>
${cats.length > 1 ? `<nav class="chips" aria-label="${esc(u.shop)}"><a class="chip" href="${esc(qs(''))}"${!o.category ? ' aria-current="page"' : ''}>${esc(u.all)}</a>${cats.map(([id, n]) => `<a class="chip" href="${esc(qs(id))}"${o.category === id ? ' aria-current="page"' : ''}>${esc(tx(n, l))}</a>`).join('')}</nav>` : ''}
${shown.length ? `<div class="grid" style="margin-top:1.2rem">${shown.map(card).join('')}</div>` : `<p class="card muted" style="margin:1.2rem 0 3rem">${esc(o.items.length ? u.noMatch : u.none)}</p>`}`;
  const ld = {
    '@context': 'https://schema.org', '@type': 'CollectionPage', name: title, url: origin + shopPath(l), inLanguage: l,
    mainEntity: { '@type': 'ItemList', numberOfItems: o.items.length, itemListElement: o.items.slice(0, 60).map((i, n) => ({ '@type': 'ListItem', position: n + 1, url: origin + productPath(i.slug), name: tx(i.title, 'en') })) },
  };
  const filtered = !!(o.category || o.q);
  return page({
    l, u, brand, here: 'shop', title: `${title} | ${tx(brand.name, l)}`, desc: clip(tx(s.intro, l) || title, 160), origin,
    canonical: origin + shopPath(l), noindex: filtered, alternates: x => shopPath(x), md: `${origin}/shop.md`, ld, path: x => listUrl(o.category, x),
    body,
  });
};

/* ------------------------------------------------------------------ a product */

export const renderProduct = (o: { item: ShopItem; related: ShopItem[]; origin: string; l: SLang; brand: Brand }) => {
  const { item: i, l, origin, brand } = o;
  const u = UI[l];
  const name = tx(i.title, l);
  const desc = tx(i.description, l);
  const short = tx(i.detail, l) || clip(plain(desc), 160);
  const max = Math.min(i.maxPerOrder, i.left ?? 99);
  const facts = [
    [u.delivery, i.kind === 'digital' ? u.digital : u.physical],
    ...(i.unit ? [[u.unit, i.unit]] : []),
    ...(i.weight ? [[u.weight, i.weight >= 1000 ? `${(i.weight / 1000).toFixed(i.weight % 1000 ? 1 : 0)} kg` : `${i.weight} g`]] : []),
    ...(i.size ? [[u.size, i.size]] : []),
  ];
  const gallery = i.images.length
    ? `<div class="gal"><div class="main"><img id="gmain" src="${esc(i.images[0])}" alt="${esc(name)}" width="800" height="800" /></div>${i.images.length > 1 ? `<div class="thumbs">${i.images.map((src, n) => `<button type="button" data-img="${esc(src)}"${n === 0 ? ' aria-current="true"' : ''} aria-label="${esc(`${name} ${n + 1}`)}"><img src="${esc(src)}" alt="" loading="lazy" /></button>`).join('')}</div>` : ''}</div>`
    : `<div class="gal"><div class="main"><span class="ph0" style="font-size:5rem">${initialsOf(name)}</span></div></div>`;
  const body = `<div class="pgrid">${gallery}<div>
<a class="cat" href="${esc(`/shop?category=${encodeURIComponent(i.categoryId)}${l === 'en' ? '' : `&lang=${l}`}`)}">${esc(tx(i.category, l))}</a>
<h1>${esc(name)}</h1>${tx(i.detail, l) ? `<p class="sub">${esc(tx(i.detail, l))}</p>` : ''}
<p style="display:flex;align-items:center;gap:.8rem;flex-wrap:wrap;margin:1rem 0"><span class="price big">${esc(price(i.price, i.currency))}</span>${stockTag(i, u)}</p>
${i.inStock ? `<div class="buy">${i.kind === 'physical' && max > 1 ? `<div class="qty"><button type="button" data-step="-1" aria-label="−">−</button><input data-qty type="number" min="1" max="${max}" value="1" inputmode="numeric" aria-label="${esc(u.qty)}" /><button type="button" data-step="1" aria-label="+">+</button></div>` : ''}
<button class="btn" type="button" data-add="${esc(i.id)}" data-max="${max}" data-use-qty data-added="${esc(u.added)}">${esc(u.add)}</button><a class="btn ghost" href="${esc(shopPath(l, '/cart'))}">${esc(u.cart)}</a></div>` : ''}
${i.kind === 'digital' ? `<p class="muted">${esc(u.instant)}</p>` : ''}
<div class="facts">${facts.map(([k, v]) => `<div class="fact"><span>${esc(k)}</span><b>${esc(v)}</b></div>`).join('')}</div>
${desc ? `<section class="card prose" aria-label="${esc(u.details)}"><h2>${esc(u.details)}</h2>${md(desc)}</section>` : ''}
</div></div>
${o.related.length ? `<section style="padding-bottom:2rem"><h2>${esc(tx(i.category, l))}</h2><div class="grid">${o.related.slice(0, 4).map(r => `<a class="card prod" href="${esc(productPath(r.slug, l))}" style="text-decoration:none;color:inherit"><span class="ph">${r.images[0] ? `<img src="${esc(r.images[0])}" alt="" loading="lazy" width="400" height="400" />` : `<span class="ph0">${initialsOf(tx(r.title, l))}</span>`}</span><span class="in"><b style="color:#fff">${esc(tx(r.title, l))}</b><span class="price">${esc(price(r.price, r.currency))}</span></span></a>`).join('')}</div></section>` : ''}`;
  const cur = i.currency;
  const major = (i.price / 100).toFixed(2);
  const ld = {
    '@context': 'https://schema.org', '@type': 'Product', name: tx(i.title, 'en'), description: clip(plain(tx(i.description, 'en') || tx(i.detail, 'en') || tx(i.title, 'en')), 500),
    sku: i.id, category: tx(i.category, 'en'), url: origin + productPath(i.slug), ...(i.images.length ? { image: i.images.map(x => abs(origin, x)) } : {}),
    brand: { '@type': 'Brand', name: tx(brand.name, 'en') },
    ...(i.weight ? { weight: { '@type': 'QuantitativeValue', value: i.weight, unitCode: 'GRM' } } : {}),
    offers: {
      '@type': 'Offer', price: major, priceCurrency: cur, url: origin + productPath(i.slug),
      availability: i.inStock ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock', itemCondition: 'https://schema.org/NewCondition',
      seller: { '@type': 'Organization', name: tx(brand.name, 'en') },
    },
  };
  const script = `document.querySelectorAll('[data-img]').forEach(function(b){b.addEventListener('click',function(){var m=document.getElementById('gmain');if(m)m.src=b.getAttribute('data-img');document.querySelectorAll('[data-img]').forEach(function(x){x.removeAttribute('aria-current')});b.setAttribute('aria-current','true')})});
document.querySelectorAll('[data-step]').forEach(function(b){b.addEventListener('click',function(){var i=document.querySelector('[data-qty]');if(!i)return;var v=(parseInt(i.value,10)||1)+parseInt(b.getAttribute('data-step'),10);i.value=String(Math.max(1,Math.min(parseInt(i.max,10)||99,v)))})});`;
  return page({
    l, u, brand, here: 'shop', title: `${name} | ${tx(brand.name, l)}`, desc: clip(short || name, 160), origin, image: imgOf(origin, i),
    canonical: origin + productPath(i.slug, l), alternates: x => productPath(i.slug, x), md: `${origin}/shop/${i.slug}.md`, ld, path: x => productPath(i.slug, x), body, script,
  });
};

/* ------------------------------------------------------------------ cart and checkout (built in the browser) */

/** The cart (`step` 'cart') and checkout ('checkout'): the browser asks the server to price the cart (shop_quote). */
export const renderCart = (o: { step: 'cart' | 'checkout'; origin: string; l: SLang; brand: Brand; s: ShopSettings; pay: ManualPayment; gateway: boolean; promos: boolean }) => {
  const { l, origin, brand, step } = o;
  const u = UI[l];
  const title = step === 'cart' ? u.cartTitle : u.checkoutTitle;
  const terms = tx(o.s.terms, l);
  const body = `<section class="hero" style="padding-bottom:0"><h1>${esc(title)}</h1></section>
<div class="cgrid"><div id="lines" aria-live="polite"><p class="muted">…</p></div><aside class="side"><div class="card" id="summary"></div></aside></div>
${step === 'checkout' ? `<template id="tpl-form"><form class="f card" id="checkout" novalidate>
<h2>${esc(u.yourDetails)}</h2><div class="two"><label>${esc(u.name)}<input name="name" autocomplete="name" required maxlength="80" /></label><label>${esc(u.phone)}<input name="phone" type="tel" autocomplete="tel" required maxlength="30" dir="ltr" /></label></div>
<label><span data-email-label>${esc(u.emailOpt)}</span><input name="email" type="email" autocomplete="email" maxlength="120" dir="ltr" /></label>
<div data-physical hidden><label>${esc(u.address)}<textarea name="address" rows="2" maxlength="400" autocomplete="street-address"></textarea></label><label data-areas>${esc(u.area)}<select name="areaId"><option value="">${esc(u.chooseArea)}</option></select></label></div>
<label>${esc(u.note)}<textarea name="note" rows="2" maxlength="600"></textarea></label>
${o.promos ? `<label>${esc(u.promo)}<span style="display:flex;gap:.5rem"><input name="promo" maxlength="32" style="text-transform:uppercase" dir="ltr" /><button class="btn ghost sm" type="button" data-apply>${esc(u.apply)}</button></span></label>` : ''}
<fieldset style="border:0;padding:0;margin:0"><legend style="color:#fff;font-weight:700;margin-bottom:.5rem">${esc(u.payHow)}</legend><div class="opts">
<label class="opt"><input type="radio" name="payment" value="manual" checked /><span>${esc(u.payManual)}${o.pay.methods.length || o.pay.qr ? `<br /><small class="muted">${esc([...o.pay.methods.map(m => m.label), ...(o.pay.qr ? [o.pay.qr.label] : [])].join(' · '))}</small>` : ''}</span></label>
<label class="opt" data-cod hidden><input type="radio" name="payment" value="cod" /><span>${esc(u.payCod)}${tx(o.s.delivery.codNote, l) ? `<br /><small class="muted">${esc(tx(o.s.delivery.codNote, l))}</small>` : ''}</span></label>
${o.gateway ? `<label class="opt"><input type="radio" name="payment" value="online" /><span>${esc(u.payOnline)}</span></label>` : ''}
</div></fieldset>
${terms ? `<details><summary>${esc(u.terms)}</summary><div class="prose muted">${md(terms)}</div></details><label class="opt"><input type="checkbox" name="agree" required /><span>${esc(u.agree)}</span></label>` : ''}
<input class="hp" name="website" tabindex="-1" autocomplete="off" aria-hidden="true" />
<p class="msg bad" data-err role="alert" hidden></p><button class="btn block" type="submit">${esc(u.place)}</button></form></template>` : ''}`;
  const data = { step, lang: l, ui: u, cartPath: shopPath(l, '/cart'), checkoutPath: shopPath(l, '/checkout'), shopPath: shopPath(l) };
  return page({
    l, u, brand, here: 'cart', title: `${title} | ${tx(brand.name, l)}`, desc: title, origin, canonical: origin + shopPath('en', step === 'cart' ? '/cart' : '/checkout'), noindex: true,
    path: x => shopPath(x, step === 'cart' ? '/cart' : '/checkout'), body, data, script: CART_PAGE_JS,
  });
};

/** The cart and checkout pages: render lines and totals from the server's quote, place the order. */
const CART_PAGE_JS = `(function(){var D=JSON.parse(document.getElementById('shop-data').textContent),U=D.ui,C=window.ShopCart,L=document.getElementById('lines'),S=document.getElementById('summary'),Q=null,promo='',area='';
function f(s,v){return s.replace(/\\{(\\w+)\\}/g,function(_,k){return v[k]==null?'':v[k]})}
function el(t,a,k){var e=document.createElement(t);if(a)for(var x in a){if(x==='text')e.textContent=a[x];else if(x==='cls')e.className=a[x];else e.setAttribute(x,a[x])}(k||[]).forEach(function(c){if(c)e.appendChild(typeof c==='string'?document.createTextNode(c):c)});return e}
function api(action,body){return fetch('/api/blog?action='+action,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}).then(function(r){return r.json().then(function(j){if(!r.ok)throw j;return j})})}
function load(){var c=C.read();if(!c.length){Q=null;draw();return}var fm=document.getElementById('checkout');if(fm){promo=(fm.promo&&fm.promo.value||'').trim();area=fm.areaId?fm.areaId.value:''}
api('shop_quote',{lines:c,lang:D.lang,promo:promo,areaId:area}).then(function(q){Q=q;var keep=q.lines.map(function(x){return{id:x.itemId,qty:x.qty}});if(JSON.stringify(keep)!==JSON.stringify(c))C.write(keep);draw()}).catch(function(){L.textContent=U.fail})}
function row(k,v,cls){return el('div',{cls:cls||''},[el('span',{text:k}),el('span',{text:v,dir:'ltr'})])}
function draw(){var fm=document.getElementById('checkout');L.textContent='';S.textContent='';
if(!Q||!Q.lines.length){L.appendChild(el('div',{cls:'card'},[el('p',{text:U.empty}),el('a',{cls:'btn',href:D.shopPath,text:U.keepShopping})]));S.parentNode.hidden=true;if(fm)fm.remove();return}S.parentNode.hidden=false;
if(Q.problems.length)L.appendChild(el('p',{cls:'msg warn',role:'status',text:U.changed}));
var ul=el('ul',{cls:'lines'});Q.lines.forEach(function(x){var img=x.image?el('img',{src:x.image,alt:'',width:'64',height:'64'}):el('span',{cls:'ph0',text:(x.name[0]||'•').toUpperCase()});
var t=el('div',{cls:'t'},[el('a',{href:x.href,text:x.name}),el('small',{text:x.priceText+(x.kind==='digital'?' · '+U.digital:'')})]);
var end=el('div',{cls:'end'},[el('b',{text:x.amountText,dir:'ltr'})]);
if(D.step==='cart'){if(x.kind==='physical'&&x.max>1){var q=el('div',{cls:'qty'});var m=el('button',{type:'button','aria-label':'−',text:'−'}),inp=el('input',{type:'number',min:'1',max:String(x.max),value:String(x.qty),'aria-label':U.qty,inputmode:'numeric'}),p=el('button',{type:'button','aria-label':'+',text:'+'});
function set(v){var c=C.read();c.forEach(function(y){if(y.id===x.itemId)y.qty=Math.max(1,Math.min(x.max,v))});C.write(c);load()}m.onclick=function(){set(x.qty-1)};p.onclick=function(){set(x.qty+1)};inp.onchange=function(){set(parseInt(inp.value,10)||1)};q.appendChild(m);q.appendChild(inp);q.appendChild(p);end.appendChild(q)}else end.appendChild(el('small',{cls:'muted',text:'× '+x.qty}));
var rm=el('button',{type:'button',cls:'link',text:U.remove});rm.onclick=function(){C.write(C.read().filter(function(y){return y.id!==x.itemId}));load()};end.appendChild(rm)}else end.appendChild(el('small',{cls:'muted',text:'× '+x.qty}));
ul.appendChild(el('li',{cls:'line'},[img,t,end]))});L.appendChild(ul);
Q.problems.forEach(function(p){if(p.problem==='gone')L.appendChild(el('p',{cls:'muted',text:U.gone+' ('+p.id+')'}))});
S.appendChild(el('h2',{text:D.step==='cart'?U.cartTitle:U.total}));var sm=el('div',{cls:'sum'});sm.appendChild(row(U.subtotal,Q.subtotalText));
if(Q.discount)sm.appendChild(row(U.discount+(Q.promo?' ('+Q.promo.code+')':''),'−'+Q.discountText));
if(Q.needsArea)sm.appendChild(row(U.delivery,Q.area?(Q.area.charge?Q.area.chargeText:U.free):'—'));
sm.appendChild(row(U.total,Q.totalText,'tot'));S.appendChild(sm);if(Q.freeOverText)S.appendChild(el('p',{cls:'muted',text:f(U.freeOver,{amount:Q.freeOverText})}));
if(D.step==='cart')S.appendChild(el('a',{cls:'btn block',href:D.checkoutPath,text:U.checkout}));else{if(!fm){var tp=document.getElementById('tpl-form');fm=tp.content.firstElementChild.cloneNode(true);L.appendChild(fm);wire(fm)}else L.appendChild(fm);fill2(fm)}}
function fill2(fm){fm.querySelector('[data-physical]').hidden=!Q.physical;fm.address.required=Q.physical;var sel=fm.areaId;var cur=sel.value;while(sel.options.length>1)sel.remove(1);Q.areas.forEach(function(a){var o=el('option',{value:a.areaId,text:a.label});sel.appendChild(o)});sel.value=cur;fm.querySelector('[data-areas]').hidden=!Q.needsArea;
fm.querySelector('[data-email-label]').textContent=Q.digital?U.emailDigital:U.emailOpt;fm.email.required=Q.digital;var cod=fm.querySelector('[data-cod]');if(cod){cod.hidden=!Q.cod;if(!Q.cod&&fm.payment.value==='cod')fm.querySelector('input[value=manual]').checked=true}
var er=fm.querySelector('[data-err]');if(promo&&Q.promoError){er.textContent=U.promoBad;er.hidden=false}else if(promo&&Q.promo){er.hidden=true}}
function wire(fm){fm.areaId.addEventListener('change',load);var ap=fm.querySelector('[data-apply]');if(ap)ap.addEventListener('click',load);
fm.addEventListener('submit',function(e){e.preventDefault();var er=fm.querySelector('[data-err]');er.hidden=true;if(!fm.reportValidity())return;var b=fm.querySelector('button[type=submit]');b.disabled=true;b.textContent=U.placing;
var body={lines:C.read(),lang:D.lang,name:fm.name.value,phone:fm.phone.value,email:fm.email.value,address:fm.address.value,areaId:fm.areaId.value,note:fm.note.value,promo:fm.promo?fm.promo.value:'',payment:fm.payment.value,website:fm.website.value,agree:fm.agree?fm.agree.checked:true};
api('shop_order',body).then(function(r){C.write([]);location.href=r.pay&&r.pay.url?r.pay.url:r.url}).catch(function(j){er.textContent=(j&&j.code==='cart_changed')?U.changed:(j&&j.error)||U.fail;er.hidden=false;b.disabled=false;b.textContent=U.place;if(j&&(j.code==='cart_changed'||j.code==='out_of_stock'))load()})})}
load();window.addEventListener('pageshow',function(e){if(e.persisted)load()})})();`;

/* ------------------------------------------------------------------ the buyer's order page */

export const renderOrder = (o: { order: Order; origin: string; l: SLang; brand: Brand; pay: ManualPayment; gateway: boolean; tz: string; downloadsOn: boolean; s: ShopSettings }) => {
  const { order: x, l, origin, brand, pay } = o;
  const u = UI[l];
  const total = price(x.total, x.currency);
  const st = x.status;
  const tone = st === 'cancelled' || st === 'refunded' ? 'bad' : st === 'pending_payment' ? 'warn' : 'ok';
  const waiting = st === 'pending_payment' && !x.payment.paidAt;
  const lines = x.lines.map(li => `<li class="line" style="grid-template-columns:minmax(0,1fr) auto"><div class="t"><b style="color:#fff">${esc(tx(li.title, l))}</b><small>${esc(price(li.price, x.currency))} × ${li.qty}</small></div><b dir="ltr">${esc(price(li.amount, x.currency))}</b></li>`).join('');
  const sum = `<div class="sum"><div><span>${esc(u.subtotal)}</span><span dir="ltr">${esc(price(x.subtotal, x.currency))}</span></div>
${x.discount ? `<div><span>${esc(u.discount)}${x.promo ? ` (${esc(x.promo.code)})` : ''}</span><span dir="ltr">−${esc(price(x.discount, x.currency))}</span></div>` : ''}
${x.delivery ? `<div><span>${esc(u.delivery)} · ${esc(tx(x.delivery.name, l))}${x.delivery.days ? ` (${esc(fill(u.days, { d: x.delivery.days }))})` : ''}</span><span dir="ltr">${x.delivery.charge ? esc(price(x.delivery.charge, x.currency)) : esc(u.free)}</span></div>` : ''}
<div class="tot"><span>${esc(u.total)}</span><span dir="ltr">${esc(total)}</span></div></div>`;
  const copyBtn = (v: string) => `<button class="btn ghost sm" type="button" data-copy="${esc(v)}">${esc(u.copy)}</button>`;
  const payBox = waiting ? (x.payment.txId
    ? `<div class="card"><p class="msg ok" style="margin:0">${esc(u.sentWait)}</p><p class="muted">${esc(x.payment.method)} · <span dir="ltr">${esc(x.payment.txId)}</span></p></div>`
    : `<section class="card" aria-labelledby="pay-h"><h2 id="pay-h">${esc(u.payTitle)}</h2>
<p>${esc(fill(u.payNote, { amount: '@@AMOUNT@@' })).replace('@@AMOUNT@@', `<b dir="ltr">${esc(total)}</b>`)} ${copyBtn(String(x.total / 100))}</p>
<p class="muted">${esc(u.orNumber)}: <b dir="ltr">${esc(x.number)}</b> ${copyBtn(x.number)} · ${esc(u.reference)}</p>
${x.expiresAt ? `<p class="msg warn">${esc(u.payUntil)} ${esc(when(x.expiresAt, l, o.tz))}</p>` : ''}
${pay.note ? `<p class="muted">${esc(pay.note)}</p>` : ''}
<div class="methods">${pay.methods.map(m => `<div class="meth" style="border-color:${esc(m.color)}"><b style="color:${esc(m.color)}">${esc(m.label)}</b><div class="acc"><span>${esc(m.account)}</span>${copyBtn(m.account)}</div>${m.instructions ? `<p>${esc(m.instructions)}</p>` : ''}</div>`).join('')}
${pay.qr ? `<div class="meth"><b>${esc(pay.qr.label)}</b><div class="qr"><img src="${esc(pay.qr.image)}" alt="${esc(pay.qr.label)}" width="170" height="170" /><span class="muted">${esc(u.qrScan)}${pay.qr.caption ? `<br />${esc(pay.qr.caption)}` : ''}</span></div></div>` : ''}</div>
${pay.methods.length || pay.qr ? `<form class="f" id="payform" style="margin-top:1rem" novalidate><label>${esc(u.method)}<select name="method" required>${pay.methods.map(m => `<option value="${esc(m.id)}">${esc(m.label)}</option>`).join('')}${pay.qr ? `<option value="qr">${esc(pay.qr.label)}</option>` : ''}</select></label>
<div class="two"><label>${esc(u.tx)}<input name="txId" required minlength="4" maxlength="40" dir="ltr" autocomplete="off" /></label><label>${esc(u.sender)}<input name="sender" maxlength="40" dir="ltr" /></label></div>
<p class="msg bad" data-err role="alert" hidden></p><button class="btn" type="submit">${esc(u.send)}</button></form>` : ''}
${o.gateway ? `<p style="margin-top:1rem"><button class="btn ghost" type="button" id="payonline">${esc(u.payOnline)}</button></p>` : ''}</section>`)
    : x.payment.mode === 'cod' && !x.payment.paidAt && st !== 'cancelled' ? `<div class="card"><p class="msg warn" style="margin:0">${esc(fill(u.codInfo, { amount: total }))}</p></div>`
      : x.payment.paidAt ? `<div class="card"><p class="msg ok" style="margin:0">${esc(u.paidInfo)}</p>${x.payment.receiptLink ? `<p><a class="btn ghost sm" href="${esc(x.payment.receiptLink)}" rel="noreferrer">${esc(u.receipt)} ${esc(x.payment.receipt || '')}</a></p>` : ''}</div>` : '';
  const digital = x.lines.some(li => li.kind === 'digital');
  const dls = x.payment.paidAt && digital && st !== 'cancelled' && st !== 'refunded'
    ? `<section class="card"><h2>${esc(u.downloads)}</h2>${x.downloads.length ? x.downloads.map(g => {
      const ok = !g.revoked && g.used < g.limit && Date.parse(g.expiresAt) > Date.now();
      return `<div class="dl"><div><b style="color:#fff">${esc(tx(g.title, l))}</b><br /><small class="muted">${esc(fill(u.dlLeft, { used: g.used, limit: g.limit, date: when(g.expiresAt, l, o.tz) }))}</small></div>${ok ? `<a class="btn sm" href="/download/${esc(encodeURIComponent(g.token))}" rel="nofollow noreferrer">${esc(u.download)}</a>` : `<span class="tag bad">${esc(u.dlOff)}</span>`}</div>`;
    }).join('') : `<p class="muted">${esc(u.dlManual)}</p>`}</section>` : '';
  const hist = x.history.filter(h => h.status).map(h => `<li><time datetime="${esc(h.at)}">${esc(when(h.at, l, o.tz))}</time><span>${esc(tx(STATUS_LABEL[h.status!], l))}</span></li>`).join('');
  const body = `<section class="hero" style="padding-bottom:.5rem"><h1>${esc(fill(u.orderTitle, { n: x.number }))}</h1><p class="sub">${esc(u.orderSub)}</p>
<p style="display:flex;gap:.6rem;flex-wrap:wrap;align-items:center"><span class="tag ${tone}" style="font-size:.9rem">${esc(tx(STATUS_LABEL[st], l))}</span><span class="muted">${esc(u.placed)}: ${esc(when(x.createdAt, l, o.tz))}</span>${x.tracking ? `<span class="muted">${esc(u.tracking)}: <b dir="ltr">${esc(x.tracking)}</b></span>` : ''}</p></section>
<div class="cgrid"><div>${payBox}${dls}<section class="card"><h2>${esc(u.items)}</h2><ul class="lines">${lines}</ul></section></div>
<aside class="side"><div class="card"><h2>${esc(u.total)}</h2>${sum}</div>${hist ? `<div class="card"><h2>${esc(u.history)}</h2><ul class="hist">${hist}</ul></div>` : ''}<p><a href="${esc(shopPath(l))}">${esc(u.back)}</a></p></aside></div>`;
  const data = { token: x.token, ui: { sending: u.sending, send: u.send, fail: u.fail, copied: u.copied } };
  const script = `(function(){var D=JSON.parse(document.getElementById('shop-data').textContent);document.querySelectorAll('[data-copy]').forEach(function(b){b.addEventListener('click',function(){var v=b.getAttribute('data-copy');(navigator.clipboard&&navigator.clipboard.writeText?navigator.clipboard.writeText(v):Promise.reject()).then(function(){window.ShopCart.toast(D.ui.copied)},function(){})})});
function api(a,body){return fetch('/api/blog?action='+a,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}).then(function(r){return r.json().then(function(j){if(!r.ok)throw j;return j})})}
var f=document.getElementById('payform');if(f)f.addEventListener('submit',function(e){e.preventDefault();var er=f.querySelector('[data-err]');er.hidden=true;if(!f.reportValidity())return;var b=f.querySelector('button');b.disabled=true;b.textContent=D.ui.sending;
api('shop_pay',{token:D.token,method:f.method.value,txId:f.txId.value,sender:f.sender.value}).then(function(){location.reload()}).catch(function(j){er.textContent=(j&&j.error)||D.ui.fail;er.hidden=false;b.disabled=false;b.textContent=D.ui.send})});
var po=document.getElementById('payonline');if(po)po.addEventListener('click',function(){po.disabled=true;api('shop_pay_online',{token:D.token}).then(function(r){location.href=r.url}).catch(function(j){po.disabled=false;alert((j&&j.error)||D.ui.fail)})})})();`;
  return page({
    l, u, brand, here: '', title: `${fill(u.orderTitle, { n: x.number })} | ${tx(brand.name, l)}`, desc: u.orderSub, origin, canonical: origin + shopPath(), noindex: true,
    path: y => orderPath(x.token, y), body, data, script,
  });
};

export const renderNotFound = (o: { origin: string; l: SLang; brand: Brand }) => {
  const u = UI[o.l];
  return page({
    l: o.l, u, brand: o.brand, here: '', title: `${u.notFound} | ${tx(o.brand.name, o.l)}`, desc: u.notFoundText, origin: o.origin, canonical: o.origin + shopPath(), noindex: true,
    path: x => shopPath(x), body: `<section class="hero"><h1>${esc(u.notFound)}</h1><p class="sub">${esc(u.notFoundText)}</p><p><a class="btn" href="${esc(shopPath(o.l))}">${esc(u.back)}</a></p></section>`,
  });
};

/** A short page for a download link that does not work any more (expired, used up, switched off). */
export const renderDownloadProblem = (o: { origin: string; l: SLang; brand: Brand; message: string }) => {
  const u = UI[o.l];
  return page({
    l: o.l, u, brand: o.brand, here: '', title: `${u.downloads} | ${tx(o.brand.name, o.l)}`, desc: o.message, origin: o.origin, canonical: o.origin + shopPath(), noindex: true,
    path: x => shopPath(x), body: `<section class="hero"><h1>${esc(u.downloads)}</h1><p class="msg bad">${esc(o.message)}</p><p><a class="btn ghost" href="${esc(shopPath(o.l))}">${esc(u.back)}</a></p></section>`,
  });
};

/* ------------------------------------------------------------------ Markdown for agents */

export const shopMarkdown = (items: ShopItem[], s: ShopSettings, origin: string) => toMarkdown(origin, '/shop', tx(s.title, 'en') || 'Shop',
  `${tx(s.intro, 'en')}\n\n${items.length ? items.map(i => `- [${tx(i.title, 'en')}](${origin}/shop/${i.slug}.md) — ${price(i.price, i.currency)} · ${tx(i.category, 'en')} · ${i.kind === 'digital' ? 'digital download' : 'delivered'}${i.inStock ? '' : ' · out of stock'}${tx(i.detail, 'en') ? `: ${tx(i.detail, 'en')}` : ''}`).join('\n') : 'No products are published yet.'}\n\nOrders are placed by the visitor on the website (${origin}/shop).`);

export const productMarkdown = (i: ShopItem, origin: string) => toMarkdown(origin, `/shop/${i.slug}`, tx(i.title, 'en'), [
  `- Price: ${price(i.price, i.currency)}${i.unit ? ` per ${i.unit}` : ''}`,
  `- Category: ${tx(i.category, 'en')}`,
  `- Type: ${i.kind === 'digital' ? 'digital download (links after payment)' : 'physical product, delivered'}`,
  `- Availability: ${i.inStock ? 'in stock' : 'out of stock'}`,
  ...(i.weight ? [`- Weight: ${i.weight} g`] : []), ...(i.size ? [`- Size: ${i.size}`] : []),
  '', tx(i.detail, 'en'), '', tx(i.description, 'en'), '', `Buy it on the website: ${origin}/shop/${i.slug}`,
].join('\n'));
