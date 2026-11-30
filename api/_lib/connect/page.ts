/**
 * The payment result page /pay/<id> (and its Markdown twin): where SSLCommerz and Stripe send the buyer back. Private
 * (noindex, never cached, not in the sitemap); one <h1>; English, Bangla and Arabic (right to left).
 * It shows only the payment's own title, amount and status — never the buyer's details.
 */
import { toMarkdown } from '../agent.js';
import { payMoney, shownStatus, type PayRecord } from '../../../shared/connect.js';

export type PLang = 'en' | 'bn' | 'ar';
export const pLang = (v: unknown, d: PLang = 'en'): PLang => (v === 'bn' || v === 'ar' || v === 'en' ? v : d);

export const T: Record<PLang, Record<string, string>> = {
  en: {
    paid: 'Payment received', paidMsg: 'Thank you! Your payment is confirmed.', review: 'Payment received — being checked', reviewMsg: 'Your payment arrived. We check it and confirm shortly.',
    pending: 'Checking your payment…', pendingMsg: 'This takes a few seconds. The page refreshes by itself.', pendingLong: 'We have not heard from the payment provider yet. If money was taken, it will be confirmed automatically; otherwise you can try again.',
    failed: 'Payment not completed', failedMsg: 'No payment was taken. You can try again or pay another way (bKash, bank transfer, Bangla QR).',
    cancelled: 'Payment cancelled', cancelledMsg: 'You cancelled the payment. Nothing was taken. You can still pay another way.',
    expired: 'Payment not completed', amount: 'Amount', for: 'For', txn: 'Transaction', provider: 'Paid with', back: 'Continue', retry: 'Back to payment',
    test: 'Test mode: no real money is taken.', notFound: 'Payment not found', notFoundMsg: 'This payment link does not work. Please go back and try again.', home: 'Home',
    payOnline: 'Pay online', bd: 'bKash, Nagad, Rocket and cards (SSLCommerz)', intl: 'International cards (Stripe)', orManual: 'Or pay by bKash, bank transfer or Bangla QR as shown here.',
    redirecting: 'Opening the secure payment page…',
  },
  bn: {
    paid: 'পেমেন্ট পাওয়া গেছে', paidMsg: 'ধন্যবাদ! আপনার পেমেন্ট নিশ্চিত হয়েছে।', review: 'পেমেন্ট এসেছে — যাচাই চলছে', reviewMsg: 'আপনার পেমেন্ট পৌঁছেছে। যাচাই করে শিগগিরই নিশ্চিত করব।',
    pending: 'পেমেন্ট যাচাই হচ্ছে…', pendingMsg: 'কয়েক সেকেন্ড লাগবে। পাতাটি নিজে থেকেই হালনাগাদ হবে।', pendingLong: 'পেমেন্ট প্রতিষ্ঠান থেকে এখনো সাড়া পাইনি। টাকা কেটে থাকলে নিজে থেকেই নিশ্চিত হবে; না হলে আবার চেষ্টা করুন।',
    failed: 'পেমেন্ট সম্পন্ন হয়নি', failedMsg: 'কোনো টাকা কাটা হয়নি। আবার চেষ্টা করুন বা অন্যভাবে (বিকাশ, ব্যাংক ট্রান্সফার, বাংলা কিউআর) পরিশোধ করুন।',
    cancelled: 'পেমেন্ট বাতিল', cancelledMsg: 'আপনি পেমেন্ট বাতিল করেছেন। কোনো টাকা কাটা হয়নি। চাইলে অন্যভাবে পরিশোধ করতে পারেন।',
    expired: 'পেমেন্ট সম্পন্ন হয়নি', amount: 'পরিমাণ', for: 'বিষয়', txn: 'লেনদেন', provider: 'মাধ্যম', back: 'চালিয়ে যান', retry: 'পেমেন্টে ফিরে যান',
    test: 'টেস্ট মোড: আসল টাকা কাটা হয় না।', notFound: 'পেমেন্ট পাওয়া যায়নি', notFoundMsg: 'এই পেমেন্ট লিংকটি কাজ করছে না। ফিরে গিয়ে আবার চেষ্টা করুন।', home: 'হোম',
    payOnline: 'অনলাইনে পরিশোধ করুন', bd: 'বিকাশ, নগদ, রকেট ও কার্ড (SSLCommerz)', intl: 'আন্তর্জাতিক কার্ড (Stripe)', orManual: 'অথবা এখানে দেখানো বিকাশ, ব্যাংক ট্রান্সফার বা বাংলা কিউআরে পরিশোধ করুন।',
    redirecting: 'নিরাপদ পেমেন্ট পাতা খুলছে…',
  },
  ar: {
    paid: 'تم استلام الدفعة', paidMsg: 'شكرًا لك! تم تأكيد دفعتك.', review: 'تم استلام الدفعة — قيد المراجعة', reviewMsg: 'وصلت دفعتك. سنراجعها ونؤكدها قريبًا.',
    pending: 'جارٍ التحقق من دفعتك…', pendingMsg: 'يستغرق ذلك بضع ثوانٍ. ستُحدَّث الصفحة تلقائيًا.', pendingLong: 'لم يصلنا رد مزوّد الدفع بعد. إن خُصم المبلغ فسيُؤكَّد تلقائيًا، وإلا يمكنك المحاولة مرة أخرى.',
    failed: 'لم تكتمل الدفعة', failedMsg: 'لم يُخصم أي مبلغ. يمكنك المحاولة مجددًا أو الدفع بطريقة أخرى (بيكاش، تحويل بنكي، رمز QR البنغالي).',
    cancelled: 'أُلغيت الدفعة', cancelledMsg: 'ألغيت الدفع ولم يُخصم أي مبلغ. ما زال بإمكانك الدفع بطريقة أخرى.',
    expired: 'لم تكتمل الدفعة', amount: 'المبلغ', for: 'مقابل', txn: 'رقم العملية', provider: 'وسيلة الدفع', back: 'متابعة', retry: 'العودة إلى الدفع',
    test: 'وضع الاختبار: لا تُخصم أموال حقيقية.', notFound: 'الدفعة غير موجودة', notFoundMsg: 'رابط الدفع هذا لا يعمل. يرجى الرجوع والمحاولة مرة أخرى.', home: 'الرئيسية',
    payOnline: 'ادفع عبر الإنترنت', bd: 'بيكاش ونقد وروكيت والبطاقات (SSLCommerz)', intl: 'البطاقات الدولية (Stripe)', orManual: 'أو ادفع عبر بيكاش أو التحويل البنكي أو رمز QR البنغالي كما هو موضح هنا.',
    redirecting: 'جارٍ فتح صفحة الدفع الآمنة…',
  },
};

const esc = (s: unknown) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

const CSS = `:root{--bg:#030014;--card:rgba(18,4,43,.85);--line:rgba(255,255,255,.1);--muted:#a5a3c4;--f:#d946ef;--p:#9333ea}
*{box-sizing:border-box}html{overflow-x:hidden}body{margin:0;min-height:100vh;background:var(--bg);color:#e2e8f0;font:400 17px/1.7 "Plus Jakarta Sans",system-ui,sans-serif;overflow-x:hidden}
body:lang(bn){font-family:"Hind Siliguri","Plus Jakarta Sans",system-ui,sans-serif}body:lang(ar){font-family:"Noto Kufi Arabic",system-ui,sans-serif}
body::before{content:"";position:fixed;inset:0;z-index:-1;background:radial-gradient(50rem 30rem at 85% -10%,rgba(147,51,234,.35),transparent 60%),radial-gradient(40rem 26rem at -10% 20%,rgba(217,70,239,.2),transparent 60%)}
a{color:#f0abfc}.wrap{width:min(640px,100% - 2rem);margin:0 auto;padding:3rem 0}
.top{display:flex;align-items:center;justify-content:space-between;gap:1rem;margin-bottom:2rem}.brand{color:#fff;text-decoration:none;font-weight:700}
.langs{display:flex;gap:.25rem}.langs a{padding:.25rem .6rem;border-radius:999px;color:var(--muted);text-decoration:none;font-size:.85rem}.langs a[aria-current]{background:rgba(217,70,239,.18);color:#fff}
.card{background:var(--card);border:1px solid var(--line);border-radius:20px;padding:1.6rem}h1{font-family:Outfit,system-ui,sans-serif;color:#fff;font-size:clamp(1.6rem,5vw,2.2rem);line-height:1.2;margin:.6rem 0}
.icon{display:grid;place-items:center;width:3.2rem;height:3.2rem;border-radius:16px;font-size:1.6rem}.ok{background:rgba(52,211,153,.15);color:#6ee7b7}.warn{background:rgba(251,191,36,.15);color:#fde68a}.bad{background:rgba(251,113,133,.15);color:#fda4af}
dl{display:grid;grid-template-columns:auto 1fr;gap:.4rem 1rem;margin:1.2rem 0}dt{color:var(--muted);font-size:.9rem}dd{margin:0;color:#fff;overflow-wrap:anywhere}
.btn{display:inline-flex;align-items:center;justify-content:center;padding:.8rem 1.4rem;border-radius:14px;background:linear-gradient(135deg,var(--p),var(--f));color:#fff;font-weight:700;text-decoration:none}
.note{margin-top:1rem;padding:.7rem 1rem;border-radius:12px;background:rgba(251,191,36,.1);border:1px solid rgba(251,191,36,.35);color:#fde68a;font-size:.9rem}.muted{color:var(--muted)}`;

/** The page for a payment record (null record: the "not found" page). `refresh`: the address it reloads in 5 s to check again. */
export const payPage = (rec: PayRecord | null, l: PLang, origin: string, refresh = '') => {
  const u = T[l];
  const st = rec ? shownStatus(rec) : null;
  const key = !rec ? 'notFound' : st === 'expired' ? 'expired' : st!;
  const title = u[key];
  const msg = !rec ? u.notFoundMsg : st === 'pending' ? (refresh ? u.pendingMsg : u.pendingLong) : st === 'expired' ? u.failedMsg : u[`${st}Msg`];
  const tone = !rec ? 'bad' : st === 'paid' ? 'ok' : st === 'pending' || st === 'review' ? 'warn' : 'bad';
  const icon = tone === 'ok' ? '✓' : tone === 'warn' ? '…' : '✕';
  const path = (x: PLang) => `/pay/${rec?.id || ''}${x === 'en' ? '' : `?lang=${x}`}`;
  const back = rec ? rec.returnUrl : `${origin}/`;
  const rows = rec ? [[u.for, rec.title], [u.amount, payMoney(rec.minor, rec.currency)], ...(rec.txnId && (st === 'paid' || st === 'review') ? [[u.txn, rec.txnId]] : []), [u.provider, rec.provider === 'stripe' ? 'Stripe' : 'SSLCommerz']] : [];
  return `<!doctype html><html lang="${l}"${l === 'ar' ? ' dir="rtl"' : ''}><head><meta charset="utf-8" /><meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${esc(title)}</title><meta name="description" content="${esc(msg)}" /><meta name="robots" content="noindex, nofollow" /><meta name="referrer" content="no-referrer" />
<meta name="theme-color" content="#030014" />${rec ? `<link rel="canonical" href="${esc(origin + path(l))}" /><link rel="alternate" type="text/markdown" href="${esc(`${origin}/pay/${rec.id}.md`)}" />` : ''}
${refresh ? `<meta http-equiv="refresh" content="5; url=${esc(refresh)}" />` : ''}<link rel="icon" href="/favicon.ico" /><style>${CSS.replace(/\n/g, '')}</style></head>
<body><div class="wrap"><header class="top"><a class="brand" href="${esc(origin)}/">${esc(u.home)}</a>${rec ? `<nav class="langs">${(['en', 'bn', 'ar'] as PLang[]).map(x => `<a href="${esc(path(x))}" lang="${x}" hreflang="${x}"${x === l ? ' aria-current="page"' : ''}>${x === 'en' ? 'English' : x === 'bn' ? 'বাংলা' : 'العربية'}</a>`).join('')}</nav>` : ''}</header>
<main class="card"><div class="icon ${tone}" aria-hidden="true">${icon}</div><h1>${esc(title)}</h1><p role="status">${esc(msg)}</p>
${rows.length ? `<dl>${rows.map(([k, v]) => `<dt>${esc(k)}</dt><dd><bdi>${esc(v)}</bdi></dd>`).join('')}</dl>` : ''}
<a class="btn" href="${esc(back)}">${esc(rec && (st === 'failed' || st === 'cancelled' || st === 'expired') ? u.retry : u.back)}</a>
${rec?.test ? `<p class="note">${esc(u.test)}</p>` : ''}</main></div></body></html>`;
};

export const payMarkdown = (rec: PayRecord | null, l: PLang, origin: string) => {
  const u = T[l];
  if (!rec) return toMarkdown(origin, '/', u.notFound, u.notFoundMsg);
  const st = shownStatus(rec);
  const title = u[st === 'expired' ? 'expired' : st];
  return toMarkdown(origin, `/pay/${rec.id}`, title, [
    `- ${u.for}: ${rec.title}`, `- ${u.amount}: ${payMoney(rec.minor, rec.currency)}`, `- ${u.provider}: ${rec.provider === 'stripe' ? 'Stripe' : 'SSLCommerz'}`,
    ...(rec.txnId && (st === 'paid' || st === 'review') ? [`- ${u.txn}: ${rec.txnId}`] : []), '', `${u.back}: ${rec.returnUrl}`, ...(rec.test ? ['', u.test] : []),
  ].join('\n'));
};
