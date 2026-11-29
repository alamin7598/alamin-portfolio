/**
 * Public pages of the newsletter, rendered on the server as small self-contained HTML in the website's look (like
 * /programs): /newsletter with the signup form (?lang=bn|ar, right-to-left in Arabic), the confirmation result and
 * the unsubscribe page (never indexed), and the Markdown twin of /newsletter for agents.
 */
import { toMarkdown } from '../agent.js';
import { OUT_LANGS, type OutLang } from '../../../shared/outreach.js';

const esc = (s: unknown) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
const jsonLd = (o: unknown) => JSON.stringify(o).replace(/</g, '\\u003c');
const LANG_NAME: Record<OutLang, string> = { en: 'English', bn: 'বাংলা', ar: 'العربية' };

export const UI = {
  en: {
    title: 'Newsletter', sub: 'New articles, classes and updates by email. No spam — unsubscribe any time with one click.',
    email: 'Email', name: 'Name (optional)', consent: 'I agree to get the newsletter by email.', send: 'Subscribe', sending: 'Sending…',
    sent: 'Almost done! We sent you an email: open it and tap the link to confirm your subscription.', fail: 'Could not subscribe. Please try again.',
    privacy: 'We only use your email for this newsletter. See the', privacyLink: 'privacy policy',
    confirmed: 'Your subscription is confirmed', already: 'You are already subscribed', expired: 'This link has expired', invalid: 'This link is not valid',
    expiredText: 'Confirmation links work for 7 days. Please subscribe again and we will send a new link.', invalidText: 'The link may be incomplete or already used. You can subscribe again below.',
    unsubTitle: 'Unsubscribe', unsubAsk: 'Do you want to stop getting the newsletter at', unsubBtn: 'Yes, unsubscribe me',
    unsubDone: 'You are unsubscribed', unsubDoneText: 'You will not get the newsletter any more. Changed your mind?', resub: 'Subscribe again',
    resubDone: 'Welcome back! You are subscribed again.', home: 'Back to the website', skip: 'Skip to content', menu: 'Languages', site: 'Website',
  },
  bn: {
    title: 'নিউজলেটার', sub: 'নতুন লেখা, ক্লাস ও আপডেট ইমেইলে। কোনো স্প্যাম নয় — এক ক্লিকে যেকোনো সময় আনসাবস্ক্রাইব।',
    email: 'ইমেইল', name: 'নাম (ঐচ্ছিক)', consent: 'ইমেইলে নিউজলেটার পেতে আমি সম্মত।', send: 'সাবস্ক্রাইব', sending: 'পাঠানো হচ্ছে…',
    sent: 'প্রায় শেষ! আপনাকে একটি ইমেইল পাঠানো হয়েছে: সেটি খুলে লিংকে চাপ দিয়ে সাবস্ক্রিপশন নিশ্চিত করুন।', fail: 'সাবস্ক্রাইব করা যায়নি। আবার চেষ্টা করুন।',
    privacy: 'আপনার ইমেইল শুধু এই নিউজলেটারের জন্য ব্যবহার হবে। দেখুন', privacyLink: 'গোপনীয়তা নীতি',
    confirmed: 'আপনার সাবস্ক্রিপশন নিশ্চিত হয়েছে', already: 'আপনি আগেই সাবস্ক্রাইব করেছেন', expired: 'লিংকটির মেয়াদ শেষ', invalid: 'লিংকটি সঠিক নয়',
    expiredText: 'নিশ্চিতকরণ লিংক ৭ দিন কাজ করে। আবার সাবস্ক্রাইব করুন, নতুন লিংক পাঠানো হবে।', invalidText: 'লিংকটি অসম্পূর্ণ বা আগেই ব্যবহৃত হতে পারে। নিচে আবার সাবস্ক্রাইব করতে পারেন।',
    unsubTitle: 'আনসাবস্ক্রাইব', unsubAsk: 'আপনি কি এই ঠিকানায় নিউজলেটার পাওয়া বন্ধ করতে চান:', unsubBtn: 'হ্যাঁ, আনসাবস্ক্রাইব করুন',
    unsubDone: 'আপনি আনসাবস্ক্রাইব করেছেন', unsubDoneText: 'আর নিউজলেটার পাবেন না। মত বদলেছেন?', resub: 'আবার সাবস্ক্রাইব করুন',
    resubDone: 'আবার স্বাগতম! আপনি আবার সাবস্ক্রাইব করেছেন।', home: 'ওয়েবসাইটে ফিরে যান', skip: 'মূল অংশে যান', menu: 'ভাষা', site: 'ওয়েবসাইট',
  },
  ar: {
    title: 'النشرة البريدية', sub: 'مقالات ودروس وتحديثات جديدة بالبريد. بلا رسائل مزعجة — ألغِ الاشتراك في أي وقت بنقرة واحدة.',
    email: 'البريد الإلكتروني', name: 'الاسم (اختياري)', consent: 'أوافق على تلقي النشرة بالبريد الإلكتروني.', send: 'اشترك', sending: 'جارٍ الإرسال…',
    sent: 'بقيت خطوة! أرسلنا إليك رسالة: افتحها واضغط الرابط لتأكيد اشتراكك.', fail: 'تعذّر الاشتراك. حاول مرة أخرى.',
    privacy: 'نستخدم بريدك لهذه النشرة فقط. راجع', privacyLink: 'سياسة الخصوصية',
    confirmed: 'تم تأكيد اشتراكك', already: 'أنت مشترك بالفعل', expired: 'انتهت صلاحية هذا الرابط', invalid: 'هذا الرابط غير صالح',
    expiredText: 'روابط التأكيد صالحة لمدة 7 أيام. اشترك مرة أخرى وسنرسل رابطًا جديدًا.', invalidText: 'قد يكون الرابط ناقصًا أو مستخدمًا من قبل. يمكنك الاشتراك مجددًا أدناه.',
    unsubTitle: 'إلغاء الاشتراك', unsubAsk: 'هل تريد إيقاف النشرة البريدية على العنوان', unsubBtn: 'نعم، ألغِ اشتراكي',
    unsubDone: 'تم إلغاء اشتراكك', unsubDoneText: 'لن تصلك النشرة بعد الآن. هل غيّرت رأيك؟', resub: 'اشترك مجددًا',
    resubDone: 'أهلًا بعودتك! تم تجديد اشتراكك.', home: 'العودة إلى الموقع', skip: 'انتقل إلى المحتوى', menu: 'اللغات', site: 'الموقع',
  },
} satisfies Record<OutLang, Record<string, string>>;

const fonts = (l: OutLang) => {
  const fam = ['Outfit:wght@600;700;800', 'Plus+Jakarta+Sans:wght@400;600;700', ...(l === 'bn' ? ['Hind+Siliguri:wght@400;500;600;700'] : []), ...(l === 'ar' ? ['Noto+Kufi+Arabic:wght@400;600;700'] : [])];
  return `<link rel="preconnect" href="https://fonts.googleapis.com" /><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin /><link rel="stylesheet" href="https://fonts.googleapis.com/css2?${fam.map(f => `family=${f}`).join('&')}&display=swap" />`;
};

const CSS = `:root{--bg:#030014;--card:rgba(18,4,43,.8);--line:rgba(255,255,255,.1);--ink:#fff;--ink2:#e2e8f0;--muted:#a5a3c4;--f:#d946ef;--p:#9333ea;--r:20px;color-scheme:dark}
*{box-sizing:border-box}html{overflow-x:hidden}body{margin:0;background:var(--bg);color:var(--ink2);font:400 17px/1.7 "Plus Jakarta Sans",system-ui,sans-serif;overflow-x:hidden;min-height:100vh;display:flex;flex-direction:column}
body:lang(bn){font-family:"Hind Siliguri","Plus Jakarta Sans",system-ui,sans-serif}body:lang(ar),body:lang(ar) h1{font-family:"Noto Kufi Arabic",system-ui,sans-serif;letter-spacing:0!important}
body::before{content:"";position:fixed;inset:0;z-index:-1;background:radial-gradient(60rem 36rem at 85% -10%,rgba(147,51,234,.35),transparent 60%),radial-gradient(48rem 30rem at -10% 20%,rgba(217,70,239,.22),transparent 60%)}
a{color:#f0abfc}a:hover{color:#fff}h1{font-family:Outfit,"Plus Jakarta Sans",system-ui,sans-serif;color:var(--ink);line-height:1.15;letter-spacing:-.02em;font-size:clamp(1.9rem,5vw,3rem);margin:.4rem 0 .8rem}
.wrap{width:min(1160px,100% - 2rem);margin-inline:auto}.skip{position:absolute;inset-inline-start:0;top:0;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}.skip:focus{width:auto;height:auto;clip-path:none;inset-inline-start:1rem;top:1rem;background:#fff;color:#000;padding:.5rem 1rem;z-index:9}
.top{position:sticky;top:0;z-index:5;backdrop-filter:blur(14px);background:rgba(3,0,20,.72);border-bottom:1px solid var(--line)}.top .wrap{display:flex;align-items:center;gap:1rem;min-height:64px}
.brand{display:flex;align-items:center;gap:.6rem;color:#fff;text-decoration:none;font-weight:700;min-width:0}.brand b{display:grid;place-items:center;width:36px;height:36px;flex:none;border-radius:12px;background:linear-gradient(135deg,var(--p),var(--f));font-family:Outfit}
.brand span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.langs{margin-inline-start:auto;display:flex;gap:.25rem}.langs a{padding:.3rem .6rem;border-radius:999px;color:var(--muted);text-decoration:none;font-size:.85rem}.langs a[aria-current]{background:rgba(217,70,239,.18);color:#fff}
main{flex:1;padding:3rem 0}.box{max-width:560px;margin-inline:auto}.card{background:var(--card);border:1px solid var(--line);border-radius:var(--r);padding:1.5rem;backdrop-filter:blur(8px)}
.sub{color:var(--muted);font-size:1.08rem;margin:0 0 1.5rem}.eyebrow{display:inline-flex;padding:.3rem .8rem;border-radius:999px;background:rgba(217,70,239,.14);color:#f5d0fe;font-size:.78rem;font-weight:700;text-transform:uppercase;letter-spacing:.08em}
form{display:grid;gap:.9rem}label{display:grid;gap:.3rem;font-size:.88rem;color:var(--muted)}input{width:100%;padding:.75rem .9rem;border-radius:12px;border:1px solid rgba(255,255,255,.16);background:rgba(255,255,255,.05);color:#fff;font:inherit}
input:focus{outline:2px solid var(--f);outline-offset:1px}.chk{display:flex;gap:.6rem;align-items:flex-start;font-size:.9rem;color:var(--ink2)}.chk input{width:1.1rem;height:1.1rem;margin-top:.3rem;flex:none}
.btn{display:inline-flex;align-items:center;justify-content:center;gap:.5rem;padding:.85rem 1.4rem;border-radius:14px;border:0;background:linear-gradient(135deg,var(--p),var(--f));color:#fff;font:700 1rem inherit;font-family:inherit;text-decoration:none;cursor:pointer}
.btn:hover{color:#fff;filter:brightness(1.1)}.btn[disabled]{opacity:.6;cursor:wait}.btn.ghost{background:transparent;border:1px solid var(--line)}.btn:focus-visible{outline:2px solid #fff;outline-offset:2px}
.hp{position:absolute;width:1px;height:1px;opacity:0;overflow:hidden;clip-path:inset(50%);pointer-events:none}.muted{color:var(--muted);font-size:.85rem}
.msg{padding:.9rem 1rem;border-radius:14px;font-size:.95rem}.msg:empty{display:none}.msg.ok{background:rgba(52,211,153,.12);border:1px solid rgba(52,211,153,.35);color:#a7f3d0}.msg.bad{background:rgba(251,113,133,.1);border:1px solid rgba(251,113,133,.35);color:#fecdd3}
.icon{width:64px;height:64px;border-radius:20px;display:grid;place-items:center;font-size:30px;background:linear-gradient(135deg,var(--p),var(--f));margin-bottom:1rem}.row{display:flex;flex-wrap:wrap;gap:.6rem;margin-top:1.2rem}
footer{border-top:1px solid var(--line);padding:1.5rem 0;color:var(--muted);font-size:.85rem}`;

const page = (o: { l: OutLang; title: string; desc: string; origin: string; path: string; site: string; noindex?: boolean; body: string; script?: string; ld?: unknown; md?: string }) => {
  const u = UI[o.l];
  const href = (x: OutLang) => `${o.path}${o.path.includes('?') ? '&' : '?'}lang=${x}`.replace(/\?lang=en$|&lang=en$/, '');
  const canonical = `${o.origin}${o.l === 'en' ? o.path : href(o.l)}`;
  return `<!doctype html>
<html lang="${o.l}"${o.l === 'ar' ? ' dir="rtl"' : ''}><head><meta charset="utf-8" /><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
<title>${esc(o.title)} | ${esc(o.site)}</title><meta name="description" content="${esc(o.desc)}" /><meta name="robots" content="${o.noindex ? 'noindex, nofollow' : 'index, follow'}" />
<meta name="theme-color" content="#030014" /><link rel="canonical" href="${esc(canonical)}" />
${o.noindex ? '' : [...OUT_LANGS.map(x => `<link rel="alternate" hreflang="${x}" href="${esc(o.origin + href(x))}" />`), `<link rel="alternate" hreflang="x-default" href="${esc(o.origin + o.path)}" />`].join('')}
${o.md ? `<link rel="alternate" type="text/markdown" href="${esc(o.md)}" />` : ''}<link rel="icon" href="/favicon.ico" sizes="any" />
<meta property="og:type" content="website" /><meta property="og:title" content="${esc(o.title)}" /><meta property="og:description" content="${esc(o.desc)}" /><meta property="og:url" content="${esc(canonical)}" />
<meta property="og:image" content="${esc(o.origin)}/og-image.jpg" /><meta name="twitter:card" content="summary_large_image" />
${fonts(o.l)}<style>${CSS.replace(/\n/g, '')}</style>${o.ld ? `<script type="application/ld+json">${jsonLd(o.ld)}</script>` : ''}</head>
<body><a class="skip" href="#main">${esc(u.skip)}</a><header class="top"><div class="wrap">
<a class="brand" href="${o.l === 'en' ? '/' : `/?lang=${o.l}`}"><b>${esc(o.site.slice(0, 2).toUpperCase())}</b><span>${esc(o.site)}</span></a>
<nav class="langs" aria-label="${esc(u.menu)}">${OUT_LANGS.map(x => `<a href="${esc(href(x))}" hreflang="${x}" lang="${x}"${x === o.l ? ' aria-current="page"' : ''}>${esc(LANG_NAME[x])}</a>`).join('')}</nav></div></header>
<main id="main"><div class="wrap"><div class="box">${o.body}</div></div></main>
<footer><div class="wrap">© ${new Date().getUTCFullYear()} ${esc(o.site)} · <a href="${o.l === 'en' ? '/' : `/?lang=${o.l}`}">${esc(u.site)}</a> · <a href="/privacy">${esc(u.privacyLink)}</a></div></footer>
${o.script ? `<script>${o.script}</script>` : ''}</body></html>`;
};

/** The signup form (used on /newsletter and under a failed confirmation). */
const form = (l: OutLang) => {
  const u = UI[l];
  return `<form id="nl" novalidate><label>${esc(u.email)}<input type="email" name="email" required maxlength="160" autocomplete="email" inputmode="email" dir="ltr" /></label>
<label>${esc(u.name)}<input name="name" maxlength="80" autocomplete="name" /></label>
<label class="hp" aria-hidden="true">Website<input name="website" tabindex="-1" autocomplete="off" /></label>
<label class="chk"><input type="checkbox" name="consent" required /><span>${esc(u.consent)}</span></label>
<button class="btn" type="submit">${esc(u.send)}</button><p class="msg" id="nl-msg" role="status" aria-live="polite"></p>
<p class="muted">${esc(u.privacy)} <a href="/privacy">${esc(u.privacyLink)}</a>.</p></form>`;
};
const FORM_ERR: Record<OutLang, Record<string, string>> = {
  en: { bad_email: 'Please enter a valid email address.', rate_limited: 'Too many signups from here. Please try again later.', daily_limit: 'Signups are paused for today. Please try again tomorrow.' },
  bn: { bad_email: 'সঠিক ইমেইল ঠিকানা দিন।', rate_limited: 'এখান থেকে অনেকবার চেষ্টা হয়েছে। পরে আবার চেষ্টা করুন।', daily_limit: 'আজকের মতো সাবস্ক্রিপশন বন্ধ। আগামীকাল চেষ্টা করুন।' },
  ar: { bad_email: 'يُرجى إدخال بريد إلكتروني صحيح.', rate_limited: 'محاولات كثيرة من هنا. حاول لاحقًا.', daily_limit: 'الاشتراك متوقف اليوم. حاول غدًا.' },
};
const formScript = (l: OutLang) => {
  const u = UI[l];
  return `(function(){var f=document.getElementById('nl');if(!f)return;var m=document.getElementById('nl-msg');f.addEventListener('submit',function(e){e.preventDefault();var b=f.querySelector('button[type=submit]');
if(!f.email.value||!f.email.checkValidity()){f.email.focus();f.email.reportValidity&&f.email.reportValidity();return}if(!f.consent.checked){f.consent.focus();f.consent.reportValidity&&f.consent.reportValidity();return}
b.disabled=true;b.textContent=${JSON.stringify(u.sending)};m.className='msg';m.textContent='';
fetch('/api/blog?action=newsletter_subscribe',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:f.email.value,name:f.name.value,website:f.website.value,consent:f.consent.checked,lang:${JSON.stringify(l)},source:'page'})})
.then(function(r){return r.json().then(function(j){return{ok:r.ok,j:j}})}).then(function(x){if(x.ok){m.className='msg ok';m.textContent=${JSON.stringify(u.sent)};f.reset()}else{m.className='msg bad';var E=${JSON.stringify(FORM_ERR[l])};m.textContent=(x.j&&E[x.j.code])||${JSON.stringify(u.fail)}}})
.catch(function(){m.className='msg bad';m.textContent=${JSON.stringify(u.fail)}}).then(function(){b.disabled=false;b.textContent=${JSON.stringify(u.send)}})})})();`.replace(/<\//g, '<\\/');
};

export const renderSignupPage = (l: OutLang, origin: string, site: string) => {
  const u = UI[l];
  return page({
    l, title: u.title, desc: u.sub, origin, path: '/newsletter', site, md: `${origin}/newsletter.md`,
    ld: { '@context': 'https://schema.org', '@type': 'WebPage', name: `${u.title} — ${site}`, url: `${origin}/newsletter`, description: u.sub, inLanguage: l, isPartOf: { '@type': 'WebSite', url: `${origin}/`, name: site } },
    body: `<span class="eyebrow">✉️ ${esc(u.title)}</span><h1>${esc(u.title)}</h1><p class="sub">${esc(u.sub)}</p><div class="card">${form(l)}</div>`,
    script: formScript(l),
  });
};

/** Confirmation, unsubscribe and "subscribe again" results (noindex). */
export const renderResultPage = (o: { l: OutLang; origin: string; site: string; path: string; status: number; kind: 'confirmed' | 'already' | 'expired' | 'invalid' | 'unsub_ask' | 'unsub_done' | 'resub_done'; email?: string; welcome?: string; token?: string; canResub?: boolean }) => {
  const u = UI[o.l];
  const home = `<div class="row"><a class="btn ghost" href="${o.l === 'en' ? '/' : `/?lang=${o.l}`}">${esc(u.home)}</a></div>`;
  const action = (extra = '') => `${o.path.split('?')[0]}?t=${encodeURIComponent(o.token || '')}${extra}${o.l === 'en' ? '' : `&lang=${o.l}`}`;
  let title = '', icon = '✅', inner = '', script = '';
  switch (o.kind) {
    case 'confirmed': title = u.confirmed; inner = `${o.welcome ? `<p style="white-space:pre-line">${esc(o.welcome)}</p>` : ''}${home}`; break;
    case 'already': title = u.already; inner = home; break;
    case 'expired': title = u.expired; icon = '⏳'; inner = `<p>${esc(u.expiredText)}</p>${form(o.l)}`; script = formScript(o.l); break;
    case 'invalid': title = u.invalid; icon = '⚠️'; inner = `<p>${esc(u.invalidText)}</p>${form(o.l)}`; script = formScript(o.l); break;
    case 'unsub_ask': title = u.unsubTitle; icon = '✉️'; inner = `<p>${esc(u.unsubAsk)} <b dir="ltr">${esc(o.email)}</b>?</p><form method="post" action="${esc(action())}"><button class="btn" type="submit">${esc(u.unsubBtn)}</button></form>${home}`; break;
    case 'unsub_done': title = u.unsubDone; icon = '👋'; inner = `<p>${esc(u.unsubDoneText)}</p>${o.canResub ? `<form method="post" action="${esc(action('&do=resubscribe'))}"><button class="btn" type="submit">${esc(u.resub)}</button></form>` : ''}${home}`; break;
    case 'resub_done': title = u.resubDone; inner = home; break;
  }
  return page({ l: o.l, title, desc: title, origin: o.origin, path: o.path, site: o.site, noindex: true, body: `<div class="card"><div class="icon" aria-hidden="true">${icon}</div><h1>${esc(title)}</h1>${inner}</div>`, script });
};

export const signupMarkdown = (origin: string) => toMarkdown(origin, '/newsletter', UI.en.title,
  `${UI.en.sub}\n\nSubscribe on the web page with your email address; a confirmation email follows (double opt-in). Every email has a one-click unsubscribe link.\n\nAvailable in English, বাংলা and العربية: ${origin}/newsletter?lang=bn · ${origin}/newsletter?lang=ar`);
