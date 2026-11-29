/**
 * The public landing page (/lp/<slug>, ?lang=bn|ar), rendered on the server as one self-contained HTML page:
 * no app bundle to download, so it opens fast from an ad. It uses the site's look (dark purple, fuchsia accents,
 * the same fonts), one <h1>, structured data, a Markdown twin for agents, and right-to-left layout in Arabic.
 * The dashboard's live preview renders through the same function, so what the owner sees is what visitors get.
 */
import { renderMarkdown } from '../../shared/markdown.js';
import { currencyOf } from '../../shared/billing.js';
import { isGaId } from '../../shared/legal.js';
import { moduleOn } from '../../shared/modules.js';
import { addressIn } from '../../shared/seo.js';
import { AR } from '../../src/i18n/ar.js';
import { withServiceExtras, type ServiceItem, type TeachingPlan } from '../../src/data/content.js';
import { defaultSiteData, type SiteSettings, type Testimonial } from '../../src/data/siteData.js';
import { normalizeSettings, loadSiteDoc } from './booking.js';
import { loadAgentData, toMarkdown } from './agent.js';
import { isConfigured } from './store.js';
import { isTestCopy } from './integrations.js';
import {
  LP_LANGS, lpPath, offerEnded, savePercent, tx, txList,
  type LandingPage, type LpCtaKind, type LpLang,
} from '../../shared/landing.js';

/* ---------------- what the page needs from the rest of the site ---------------- */

export type LandingCtx = {
  settings: SiteSettings;
  services: ServiceItem[];
  plans: TeachingPlan[];
  planCurrency: string;
  testimonials: Testimonial[];
  /** Active booking types (ids). */
  bookTypes: string[];
  bookingsOn: boolean;
  leadsOn: boolean;
  tz: string;
};

export const loadLandingCtx = async (): Promise<LandingCtx> => {
  const d = await loadAgentData();
  const doc = isConfigured() ? (await loadSiteDoc().catch(() => null))?.data : null;
  const a = normalizeSettings(doc?.appointments);
  const testimonials = (Array.isArray(doc?.testimonials) ? doc!.testimonials as Testimonial[] : defaultSiteData.testimonials);
  return {
    settings: d.settings,
    services: d.content.services.map(withServiceExtras),
    plans: d.content.teaching.plans.filter(p => p.visible),
    planCurrency: d.content.teaching.settings.currency || '$',
    // Built-in samples are never shown on an ad page: only real, published reviews.
    testimonials: moduleOn(d.settings, 'reviews') ? testimonials.filter(r => r.visible && !r.sample) : [],
    bookTypes: a.enabled && moduleOn(d.settings, 'bookings') ? a.types.filter(t => t.active).map(t => t.id) : [],
    bookingsOn: a.enabled && moduleOn(d.settings, 'bookings'),
    leadsOn: moduleOn(d.settings, 'leads'),
    tz: a.timezone || 'Asia/Dhaka',
  };
};

/* ---------------- text ---------------- */

const UI = {
  en: {
    skip: 'Skip to content', home: 'Home', book: 'Book a session', whatsapp: 'Chat on WhatsApp', contact: 'Send an enquiry',
    ends: 'Offer ends in', ended: 'This offer has ended', d: 'days', h: 'hrs', m: 'min', s: 'sec', save: (n: number) => `Save ${n}%`,
    was: 'Regular price', included: 'What’s included', code: 'Promo code', copy: 'Copy', copied: 'Copied',
    codeNote: 'Mention it when you book or message — it is added to the link for you.',
    services: 'Services in this offer', plans: 'Plans', perMonth: 'per month', week: (n: number) => `${n} days a week`, lessons: (n: number) => `${n} lessons`,
    reviews: 'What people say', faq: 'Frequently asked questions', ready: 'Ready to start?',
    readyText: 'Pick a time that suits you or send a message. Replies in English, Bangla or Arabic.',
    name: 'Your name', email: 'Email', wa: 'WhatsApp number', msg: 'Message (optional)', consent: 'I agree to be contacted about this offer.',
    send: 'Send enquiry', sending: 'Sending…', thanks: 'Thank you! Your enquiry has arrived. You will get a reply soon, in sha Allah.',
    fail: 'Could not send. Please try again or use WhatsApp.', noscript: 'The form needs JavaScript. Please write to',
    privacy: 'Privacy policy', terms: 'Terms', phone: 'Phone', reviewsOf: (avg: string, n: number) => `${avg} from ${n} review${n === 1 ? '' : 's'}`,
    preview: 'Preview — this page is a draft and is not public yet.', menu: 'Languages', free: 'Free',
    waHello: (offer: string) => `Assalamu alaikum. I am interested in "${offer}".`, waCode: (c: string) => `Promo code: ${c}`,
    by: 'Al Amin', country: 'Bangladesh',
  },
  bn: {
    skip: 'মূল অংশে যান', home: 'হোম', book: 'সেশন বুক করুন', whatsapp: 'WhatsApp-এ কথা বলুন', contact: 'যোগাযোগের অনুরোধ পাঠান',
    ends: 'অফার শেষ হতে বাকি', ended: 'এই অফারের মেয়াদ শেষ', d: 'দিন', h: 'ঘণ্টা', m: 'মিনিট', s: 'সেকেন্ড', save: (n: number) => `${n}% সাশ্রয়`,
    was: 'নিয়মিত মূল্য', included: 'যা যা থাকছে', code: 'প্রোমো কোড', copy: 'কপি', copied: 'কপি হয়েছে',
    codeNote: 'বুকিং বা মেসেজের সময় কোডটি উল্লেখ করুন — লিংকে এটি নিজে থেকেই যুক্ত থাকে।',
    services: 'এই অফারের সার্ভিস', plans: 'প্ল্যান', perMonth: 'প্রতি মাসে', week: (n: number) => `সপ্তাহে ${n} দিন`, lessons: (n: number) => `${n}টি পাঠ`,
    reviews: 'যারা কাজ করেছেন তারা যা বলেন', faq: 'সচরাচর জিজ্ঞাসা', ready: 'শুরু করতে প্রস্তুত?',
    readyText: 'আপনার সুবিধামতো একটি সময় বেছে নিন অথবা মেসেজ পাঠান। বাংলা, ইংরেজি বা আরবিতে উত্তর পাবেন।',
    name: 'আপনার নাম', email: 'ইমেইল', wa: 'WhatsApp নম্বর', msg: 'বার্তা (ঐচ্ছিক)', consent: 'এই অফার সম্পর্কে আমার সাথে যোগাযোগে আমি সম্মত।',
    send: 'অনুরোধ পাঠান', sending: 'পাঠানো হচ্ছে…', thanks: 'ধন্যবাদ! আপনার অনুরোধ পৌঁছেছে। ইনশাআল্লাহ শিগগিরই উত্তর পাবেন।',
    fail: 'পাঠানো যায়নি। আবার চেষ্টা করুন অথবা WhatsApp ব্যবহার করুন।', noscript: 'ফর্মটির জন্য JavaScript দরকার। লিখুন এখানে:',
    privacy: 'গোপনীয়তা নীতি', terms: 'শর্তাবলি', phone: 'ফোন', reviewsOf: (avg: string, n: number) => `${n}টি রিভিউতে ${avg}`,
    preview: 'প্রিভিউ — পেজটি এখনো খসড়া, সবার জন্য প্রকাশিত নয়।', menu: 'ভাষা', free: 'ফ্রি',
    waHello: (offer: string) => `আসসালামু আলাইকুম। আমি "${offer}" বিষয়ে আগ্রহী।`, waCode: (c: string) => `প্রোমো কোড: ${c}`,
    by: 'আল আমিন', country: 'বাংলাদেশ',
  },
  ar: {
    skip: 'انتقل إلى المحتوى', home: 'الرئيسية', book: 'احجز جلسة', whatsapp: 'تواصل عبر واتساب', contact: 'أرسل استفسارًا',
    ends: 'ينتهي العرض خلال', ended: 'انتهى هذا العرض', d: 'يوم', h: 'ساعة', m: 'دقيقة', s: 'ثانية', save: (n: number) => `وفّر ${n}٪`,
    was: 'السعر المعتاد', included: 'ما يشمله العرض', code: 'رمز الخصم', copy: 'نسخ', copied: 'تم النسخ',
    codeNote: 'اذكره عند الحجز أو المراسلة — يُضاف إلى الرابط تلقائيًا.',
    services: 'الخدمات في هذا العرض', plans: 'الخطط', perMonth: 'شهريًا', week: (n: number) => `${n} أيام في الأسبوع`, lessons: (n: number) => `${n} دروس`,
    reviews: 'ماذا يقول العملاء', faq: 'الأسئلة الشائعة', ready: 'جاهز للبدء؟',
    readyText: 'اختر الموعد المناسب لك أو أرسل رسالة. الرد بالعربية أو الإنجليزية أو البنغالية.',
    name: 'اسمك', email: 'البريد الإلكتروني', wa: 'رقم واتساب', msg: 'رسالة (اختياري)', consent: 'أوافق على التواصل معي بخصوص هذا العرض.',
    send: 'أرسل الاستفسار', sending: 'جارٍ الإرسال…', thanks: 'شكرًا لك! وصل استفسارك، وسيصلك الرد قريبًا إن شاء الله.',
    fail: 'تعذّر الإرسال. حاول مرة أخرى أو استخدم واتساب.', noscript: 'يحتاج النموذج إلى JavaScript. راسلنا على',
    privacy: 'سياسة الخصوصية', terms: 'الشروط', phone: 'الهاتف', reviewsOf: (avg: string, n: number) => `${avg} من ${n} تقييمات`,
    preview: 'معاينة — هذه الصفحة مسودة وليست منشورة بعد.', menu: 'اللغات', free: 'مجانًا',
    waHello: (offer: string) => `السلام عليكم. أنا مهتم بـ"${offer}".`, waCode: (c: string) => `رمز الخصم: ${c}`,
    by: 'الأمين', country: 'بنغلاديش',
  },
} satisfies Record<LpLang, Record<string, unknown>>;

const LANG_NAME: Record<LpLang, string> = { en: 'English', bn: 'বাংলা', ar: 'العربية' };
const OG_LOCALE: Record<LpLang, string> = { en: 'en_US', bn: 'bn_BD', ar: 'ar_AR' };
const SITE_NAME: Record<LpLang, string> = { en: 'Al Amin', bn: 'আল আমিন', ar: 'الأمين' };

const esc = (s: string) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
const jsonLd = (o: unknown) => JSON.stringify(o).replace(/</g, '\\u003c');
const abs = (origin: string, u: string) => (!u ? '' : /^https?:\/\//i.test(u) ? u : origin + (u.startsWith('/') ? u : '/' + u));
/** Site text in a language: its own Arabic, else the site's Arabic dictionary, else English. */
const bi = (b: { en: string; bn: string; ar?: string } | undefined, l: LpLang) => {
  if (!b) return '';
  if (l === 'ar') return (b.ar || '').trim() || AR[b.en] || AR[b.en?.trim()] || b.en;
  return (l === 'bn' ? b.bn : b.en)?.trim() || b.en || b.bn;
};
const biList = (b: { en: string[]; bn: string[]; ar?: string[] } | undefined, l: LpLang) => {
  if (!b) return [];
  if (l === 'ar') return b.ar?.length ? b.ar : b.en.map(s => AR[s] || s);
  return (l === 'bn' && b.bn.length ? b.bn : b.en).filter(Boolean);
};
/** Markdown sections start at ##; shift them one level down so they sit under the section's own h2. */
const md = (s: string) => renderMarkdown(s.replace(/^(#{1,4}) /gm, (_, h: string) => `${'#'.repeat(Math.min(6, h.length + 1))} `));
const clip = (s: string, n: number) => { const t = s.replace(/\s+/g, ' ').trim(); return t.length <= n ? t : `${t.slice(0, n - 1).replace(/\s+\S*$/, '')}…`; };
const plain = (s: string) => s.replace(/!\[[^\]]*\]\([^)]*\)/g, ' ').replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').replace(/[#*_>`~]/g, ' ').replace(/\s+/g, ' ').trim();

/** "৳15,000" / "$49.99" / "QAR 200": whole amounts without decimals. */
export const price = (minor: number, code: string) => {
  const c = currencyOf(code);
  const major = minor / 10 ** c.decimals;
  const n = new Intl.NumberFormat('en-US', { minimumFractionDigits: Number.isInteger(major) ? 0 : c.decimals, maximumFractionDigits: c.decimals }).format(major);
  return `${c.symbol === c.code ? `${c.code} ` : c.symbol}${n}`;
};

/* ---------------- calls to action ---------------- */

type Cta = { kind: LpCtaKind; href: string; label: string; external: boolean };
const waDigits = (s: SiteSettings) => (s.whatsapp || s.phone || '').replace(/\D/g, '');

/** Where the main button leads, falling back when that channel is off (bookings closed, no WhatsApp number …). */
export const ctaFor = (p: LandingPage, ctx: LandingCtx, l: LpLang, kind: LpCtaKind = p.cta.kind): Cta => {
  const u = UI[l];
  const own = kind === p.cta.kind ? tx(p.cta.label, l) : '';
  const wa = waDigits(ctx.settings);
  const q = (extra: Record<string, string>) => {
    const sp = new URLSearchParams();
    if (l !== 'en') sp.set('lang', l);
    if (p.promo) sp.set('promo', p.promo);
    for (const [k, v] of Object.entries(extra)) if (v) sp.set(k, v);
    const s = sp.toString();
    return s ? `?${s}` : '';
  };
  if (kind === 'book' && ctx.bookingsOn) {
    const type = p.cta.bookType && ctx.bookTypes.includes(p.cta.bookType) ? p.cta.bookType : '';
    return { kind, href: `/${q({ book: type, lp: p.slug })}#appointment`, label: own || u.book, external: false };
  }
  if (kind === 'whatsapp' && wa) {
    const offer = tx(p.title, l) || tx(p.headline, l);
    const text = tx(p.cta.waText, l) || u.waHello(offer);
    const full = p.promo && !text.includes(p.promo) ? `${text}\n${u.waCode(p.promo)}` : text;
    return { kind, href: `https://wa.me/${wa}?text=${encodeURIComponent(full)}`, label: own || u.whatsapp, external: true };
  }
  if (kind === 'contact' && ctx.leadsOn) return { kind, href: '#enquire', label: own || u.contact, external: false };
  // The chosen channel is not available: the next one that is.
  if (kind === 'book') return wa ? ctaFor(p, ctx, l, 'whatsapp') : ctaFor(p, ctx, l, 'contact');
  if (kind === 'whatsapp') return ctx.bookingsOn ? ctaFor(p, ctx, l, 'book') : ctaFor(p, ctx, l, 'contact');
  if (ctx.settings.email) {
    const subject = `${tx(p.title, l) || tx(p.headline, l)}${p.promo ? ` (${p.promo})` : ''}`;
    return { kind: 'contact', href: `mailto:${ctx.settings.email}?subject=${encodeURIComponent(subject)}`, label: own || u.contact, external: true };
  }
  return { kind: 'contact', href: `/${q({})}#contact`, label: own || u.contact, external: false };
};

/* ---------------- icons (inline, no requests) ---------------- */

const svg = (path: string, size = 18) => `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${path}</svg>`;
const I = {
  cal: svg('<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18M9 16l2 2 4-4"/>'),
  wa: '<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M17.5 14.4c-.3-.1-1.7-.8-2-.9-.3-.1-.5-.1-.7.1-.2.3-.8.9-.9 1.1-.2.2-.3.2-.6.1-.3-.1-1.2-.5-2.3-1.4-.9-.8-1.4-1.7-1.6-2-.2-.3 0-.5.1-.6l.4-.5c.2-.2.2-.3.3-.5.1-.2.1-.4 0-.5l-.9-2.1c-.2-.6-.5-.5-.7-.5h-.6c-.2 0-.5.1-.8.4-.3.3-1 1-1 2.5s1.1 2.9 1.2 3.1c.1.2 2.1 3.2 5.1 4.5.7.3 1.3.5 1.7.6.7.2 1.4.2 1.9.1.6-.1 1.7-.7 2-1.4.2-.7.2-1.2.2-1.4-.1-.1-.3-.2-.6-.3zM12 21.8c-1.8 0-3.5-.5-5-1.4l-.4-.2-3.7 1 1-3.6-.2-.4A9.8 9.8 0 1 1 12 21.8zM12 0a12 12 0 0 0-10.3 18L0 24l6.2-1.6A12 12 0 1 0 12 0z"/></svg>',
  mail: svg('<rect x="2" y="4" width="20" height="16" rx="2"/><path d="m22 7-10 6L2 7"/>'),
  check: svg('<circle cx="12" cy="12" r="10"/><path d="m8 12 3 3 5-6"/>', 18),
  clock: svg('<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>', 16),
  tag: svg('<path d="M20.6 13.4 13.4 20.6a2 2 0 0 1-2.8 0L2 12V2h10l8.6 8.6a2 2 0 0 1 0 2.8z"/><circle cx="7" cy="7" r="1.5"/>', 16),
  star: '<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="m12 2 3.1 6.3 6.9 1-5 4.9 1.2 6.8L12 17.8 5.8 21l1.2-6.8-5-4.9 6.9-1z"/></svg>',
  phone: svg('<path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1.9.4 1.8.7 2.7a2 2 0 0 1-.5 2.1L8 9.8a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.7.7a2 2 0 0 1 1.7 2z"/>', 16),
  arrow: svg('<path d="M5 12h14M13 6l6 6-6 6"/>', 18),
};
const ctaIcon = (k: LpCtaKind) => (k === 'book' ? I.cal : k === 'whatsapp' ? I.wa : I.mail);

/* ---------------- styles ---------------- */

const CSS = `
:root{--bg:#030014;--bg2:#0b0220;--card:rgba(18,4,43,.78);--line:rgba(255,255,255,.1);--ink:#fff;--ink2:#e2e8f0;--muted:#a5a3c4;--f:#d946ef;--f6:#c026d3;--p:#9333ea;--amber:#fbbf24;--ok:#34d399;--r:20px}
*{box-sizing:border-box}html{scroll-behavior:smooth;-webkit-text-size-adjust:100%}
body{margin:0;background:var(--bg);color:var(--ink2);font:400 17px/1.7 "Plus Jakarta Sans",system-ui,sans-serif;overflow-x:hidden}
:lang(bn) body,body:lang(bn){font-family:"Hind Siliguri","Plus Jakarta Sans",system-ui,sans-serif}
:lang(ar) body,body:lang(ar),body:lang(ar) h1,body:lang(ar) h2,body:lang(ar) h3{font-family:"Noto Kufi Arabic",system-ui,sans-serif;letter-spacing:0!important}
body::before{content:"";position:fixed;inset:0;z-index:-1;background:radial-gradient(60rem 36rem at 85% -10%,rgba(147,51,234,.35),transparent 60%),radial-gradient(48rem 30rem at -10% 20%,rgba(217,70,239,.22),transparent 60%),radial-gradient(40rem 30rem at 50% 110%,rgba(147,51,234,.25),transparent 60%)}
a{color:#f0abfc}a:hover{color:#fff}
img{max-width:100%;height:auto}
h1,h2,h3{font-family:Outfit,"Plus Jakarta Sans",system-ui,sans-serif;color:var(--ink);line-height:1.15;letter-spacing:-.02em;margin:0}
h2{font-size:clamp(1.6rem,3.6vw,2.3rem);margin-bottom:1.2rem}h3{font-size:1.2rem}
p{margin:.4rem 0 1rem}
.wrap{width:min(1160px,100% - 2.5rem);margin-inline:auto}
.skip{position:absolute;inset-inline-start:-999px;top:8px;background:#fff;color:#000;padding:8px 12px;border-radius:8px;z-index:99}.skip:focus{inset-inline-start:8px}
.top{position:sticky;top:0;z-index:30;backdrop-filter:blur(14px);-webkit-backdrop-filter:blur(14px);background:rgba(3,0,20,.72);border-bottom:1px solid var(--line)}
.top .wrap{display:flex;align-items:center;gap:14px;min-height:64px}
.brand{display:inline-flex;align-items:center;gap:10px;color:#fff;text-decoration:none;font:700 1.05rem Outfit,sans-serif}
.brand b{display:grid;place-items:center;width:36px;height:36px;border-radius:12px;background:linear-gradient(135deg,var(--f),#f59e0b);font-size:.85rem;color:#fff}
.langs{margin-inline-start:auto;display:flex;gap:2px;border:1px solid var(--line);border-radius:999px;padding:3px}
.langs a{padding:4px 10px;border-radius:999px;font-size:.78rem;font-weight:700;color:var(--muted);text-decoration:none}
.langs a[aria-current]{background:rgba(217,70,239,.2);color:#fff}
.btn{display:inline-flex;align-items:center;justify-content:center;gap:9px;min-height:52px;padding:0 26px;border-radius:999px;border:0;font:700 1rem/1 inherit;font-family:inherit;color:#fff;text-decoration:none;cursor:pointer;background:linear-gradient(90deg,var(--p),var(--f6));box-shadow:0 12px 32px -10px rgba(192,38,211,.7);transition:transform .15s,filter .15s}
.btn:hover{transform:translateY(-2px);filter:brightness(1.1);color:#fff}.btn:focus-visible,.langs a:focus-visible,summary:focus-visible,input:focus-visible,textarea:focus-visible{outline:3px solid #f0abfc;outline-offset:2px}
.btn.ghost{background:rgba(255,255,255,.06);box-shadow:none;border:1px solid var(--line)}
.btn.wa{background:#16a34a;box-shadow:0 12px 32px -12px rgba(22,163,74,.8)}
.btn.ghost.wa{background:rgba(22,163,74,.14);border:1px solid rgba(34,197,94,.45);box-shadow:none;color:#bbf7d0}
.btn.sm{min-height:40px;padding:0 16px;font-size:.85rem}
.top .btn.sm{display:none}@media(min-width:760px){.top .btn.sm{display:inline-flex}}
.hero{padding:clamp(2.5rem,7vw,5.5rem) 0 clamp(2rem,5vw,4rem)}
.hero .wrap{display:grid;gap:clamp(2rem,5vw,4rem);align-items:center}
@media(min-width:960px){.hero .wrap{grid-template-columns:1.1fr .9fr}}
.eyebrow{display:inline-flex;align-items:center;gap:8px;padding:6px 14px;border-radius:999px;background:rgba(217,70,239,.12);border:1px solid rgba(217,70,239,.35);color:#f5d0fe;font-size:.8rem;font-weight:700;letter-spacing:.04em;text-transform:uppercase}
:lang(ar) .eyebrow,:lang(bn) .eyebrow{text-transform:none;letter-spacing:0}
h1{font-size:clamp(2.1rem,5.6vw,3.7rem);font-weight:800;margin:1rem 0 1rem}
h1 .g{background:linear-gradient(90deg,#f0abfc,#c084fc,#fbbf24);-webkit-background-clip:text;background-clip:text;color:transparent}
.sub{font-size:clamp(1.05rem,2.2vw,1.25rem);color:var(--ink2);max-width:40rem;white-space:pre-line}
.ctas{display:flex;flex-wrap:wrap;gap:12px;margin-top:1.6rem}
.trust{display:flex;align-items:center;gap:8px;margin-top:1.2rem;color:var(--muted);font-size:.92rem}.trust .st{display:inline-flex;color:var(--amber)}
.promo{display:inline-flex;flex-wrap:wrap;align-items:center;gap:8px 10px;margin-top:1.3rem;padding:8px 8px 8px 14px;border:1px dashed rgba(251,191,36,.55);border-radius:14px;background:rgba(251,191,36,.08);color:#fde68a;font-size:.9rem}
.promo code{font:800 1.05rem ui-monospace,SFMono-Regular,Menlo,monospace;letter-spacing:.08em;color:#fff}
.promo button{border:0;border-radius:10px;padding:6px 12px;background:rgba(251,191,36,.2);color:#fde68a;font:700 .8rem inherit;font-family:inherit;cursor:pointer}
.promo small{flex-basis:100%;color:#fcd34d;opacity:.85;font-size:.8rem;padding-inline-end:6px}
.media{position:relative;border-radius:28px;overflow:hidden;border:1px solid var(--line);box-shadow:0 40px 80px -30px rgba(147,51,234,.55);aspect-ratio:4/3.4;background:var(--bg2)}
.media img{width:100%;height:100%;object-fit:cover;display:block}
.card{background:var(--card);border:1px solid var(--line);border-radius:var(--r);padding:clamp(1.2rem,3vw,1.8rem)}
.offer{position:relative;overflow:hidden}
.offer::before{content:"";position:absolute;inset:0 0 auto;height:4px;background:linear-gradient(90deg,var(--p),var(--f),var(--amber))}
.offer .lbl{color:#f5d0fe;font-weight:700;font-size:.85rem;text-transform:uppercase;letter-spacing:.06em}
:lang(ar) .offer .lbl,:lang(bn) .offer .lbl{text-transform:none;letter-spacing:0}
.price{display:flex;flex-wrap:wrap;align-items:baseline;gap:6px 14px;margin:.5rem 0 .2rem}
.price strong{font:800 clamp(2.2rem,5vw,3rem)/1 Outfit,sans-serif;color:#fff}
.price s{color:var(--muted);font-size:1.15rem}
.price .badge{padding:4px 10px;border-radius:999px;background:rgba(52,211,153,.15);color:var(--ok);font-weight:800;font-size:.8rem}
.note{color:var(--muted);font-size:.92rem;margin:0 0 1rem}
.timer{display:flex;align-items:center;flex-wrap:wrap;gap:10px;margin:1rem 0;padding:12px 14px;border-radius:14px;background:rgba(217,70,239,.08);border:1px solid rgba(217,70,239,.25)}
.timer .t{display:inline-flex;align-items:center;gap:6px;color:#f5d0fe;font-weight:700;font-size:.88rem}
.timer ol{display:flex;gap:8px;list-style:none;margin:0;padding:0}
.timer li{min-width:54px;text-align:center;padding:6px 4px;border-radius:10px;background:rgba(255,255,255,.06)}
.timer li b{display:block;font:800 1.35rem/1.1 Outfit,sans-serif;color:#fff;font-variant-numeric:tabular-nums}
.timer li span{font-size:.7rem;color:var(--muted)}
.timer.over{background:rgba(244,63,94,.1);border-color:rgba(244,63,94,.3);color:#fecdd3;font-weight:700}
ul.ok{list-style:none;margin:1rem 0 1.4rem;padding:0;display:grid;gap:10px}
ul.ok li{display:flex;gap:10px;align-items:flex-start}ul.ok svg{flex:none;color:var(--ok);margin-top:4px}
.offer .btn{width:100%}
section.band{padding:clamp(2.5rem,6vw,4.5rem) 0}
.prose{max-width:48rem}.prose h3{margin:1.4rem 0 .5rem}.prose ul,.prose ol{padding-inline-start:1.3rem}.prose li{margin:.3rem 0}.prose img{border-radius:16px}
.prose blockquote{margin:1rem 0;padding:.6rem 1.1rem;border-inline-start:4px solid var(--f);background:rgba(217,70,239,.07);border-radius:10px}
.secs{display:grid;gap:18px}@media(min-width:900px){.secs.two{grid-template-columns:1fr 1fr}}
.grid3{display:grid;gap:18px}@media(min-width:720px){.grid3{grid-template-columns:repeat(2,1fr)}}@media(min-width:1040px){.grid3{grid-template-columns:repeat(3,1fr)}}
.svc h3{margin-bottom:.4rem}.svc p{color:var(--muted);font-size:.95rem}
.svc ul.ok{margin:.6rem 0 0;gap:6px;font-size:.92rem}
.plan{text-align:center}.plan .pp{font:800 2rem/1.1 Outfit,sans-serif;color:#fff;margin:.4rem 0}.plan .pp small{font-size:.9rem;color:var(--muted);font-weight:500}
.plan.pop{border-color:rgba(217,70,239,.6);box-shadow:0 20px 50px -25px rgba(217,70,239,.7)}
.rev blockquote{margin:0;color:var(--ink2)}.rev .st{color:var(--amber);display:flex;gap:2px;margin-bottom:.6rem}
.rev footer{display:flex;align-items:center;gap:10px;margin-top:1rem;font-size:.9rem}.rev footer img{width:40px;height:40px;border-radius:50%;object-fit:cover}
.rev footer b{color:#fff;display:block}.rev footer span{color:var(--muted)}
details{border:1px solid var(--line);border-radius:16px;background:var(--card);margin-bottom:10px}
summary{cursor:pointer;list-style:none;padding:16px 20px;font-weight:700;color:#fff;display:flex;justify-content:space-between;gap:12px}
summary::-webkit-details-marker{display:none}summary::after{content:"+";color:var(--f);font-size:1.4rem;line-height:1}details[open] summary::after{content:"–"}
details .a{padding:0 20px 14px;color:var(--ink2)}
.final{text-align:center;background:linear-gradient(135deg,rgba(147,51,234,.25),rgba(217,70,239,.12));border:1px solid rgba(217,70,239,.35);border-radius:28px;padding:clamp(1.8rem,5vw,3.2rem)}
.final .ctas{justify-content:center}.final p{color:var(--ink2);max-width:36rem;margin-inline:auto}
form.enq{display:grid;gap:12px;max-width:34rem;margin:1.4rem auto 0;text-align:start}
form.enq label{display:grid;gap:6px;font-size:.88rem;font-weight:600;color:var(--ink2)}
form.enq input,form.enq textarea{width:100%;padding:12px 14px;border-radius:12px;border:1px solid rgba(255,255,255,.16);background:rgba(3,0,20,.6);color:#fff;font:inherit}
form.enq .chk{display:flex;gap:10px;align-items:flex-start;font-weight:500}form.enq .chk input{width:18px;height:18px;margin-top:4px;flex:none}
form.enq .hp{position:absolute;inset-inline-start:-9999px}
form.enq .msg{min-height:1.4em;font-weight:600}form.enq .msg.ok{color:var(--ok)}form.enq .msg.err{color:#fda4af}
.foot{border-top:1px solid var(--line);margin-top:3rem;padding:2rem 0 6.5rem;color:var(--muted);font-size:.9rem}
.foot .wrap{display:flex;flex-wrap:wrap;gap:12px 24px;justify-content:space-between}.foot ul{list-style:none;margin:0;padding:0;display:flex;flex-wrap:wrap;gap:8px 18px}
.foot a{color:var(--ink2);text-decoration:none}.foot a:hover{color:#fff}
@media(min-width:760px){.foot{padding-bottom:2.5rem}}
.sticky{position:fixed;inset-inline:0;bottom:0;z-index:40;padding:10px 14px calc(10px + env(safe-area-inset-bottom));background:rgba(3,0,20,.9);backdrop-filter:blur(12px);-webkit-backdrop-filter:blur(12px);border-top:1px solid var(--line);display:flex;gap:10px}
.sticky .btn{flex:1;min-width:0;min-height:48px;padding:0 14px;font-size:.95rem}.sticky .btn span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
@media(min-width:760px){.sticky{display:none}}
.pv{background:#f59e0b;color:#1f1300;text-align:center;font-weight:700;font-size:.85rem;padding:8px 12px}
bdi{unicode-bidi:isolate}
@media(prefers-reduced-motion:reduce){*{scroll-behavior:auto!important;transition:none!important}}
`;

/* ---------------- the page ---------------- */

export type RenderOpts = {
  /** 'owner': the signed-in owner opened a draft (banner, not counted). 'embed': the dashboard's live preview (links open a new tab). */
  preview?: 'owner' | 'embed';
};

const fontsFor = (l: LpLang) => {
  const fam = ['Outfit:wght@600;700;800', 'Plus+Jakarta+Sans:wght@400;600;700', ...(l === 'bn' ? ['Hind+Siliguri:wght@400;500;600;700'] : []), ...(l === 'ar' ? ['Noto+Kufi+Arabic:wght@400;600;700;800'] : [])];
  return `<link rel="preconnect" href="https://fonts.googleapis.com" /><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin /><link rel="stylesheet" href="https://fonts.googleapis.com/css2?${fam.map(f => `family=${f}`).join('&')}&display=swap" />`;
};

const stars = (n: number) => I.star.repeat(Math.max(0, Math.min(5, Math.round(n))));

/** Seconds left as "d h m s" for the countdown (server-rendered, then ticked by the script). */
const parts = (ms: number) => {
  const s = Math.max(0, Math.floor(ms / 1000));
  return [Math.floor(s / 86400), Math.floor((s % 86400) / 3600), Math.floor((s % 3600) / 60), s % 60];
};

export const renderLanding = (p: LandingPage, ctx: LandingCtx, origin: string, l: LpLang = 'en', opts: RenderOpts = {}) => {
  const u = UI[l];
  const url = `${origin}/lp/${p.slug}`;
  const pageUrl = `${origin}${lpPath(p.slug, l)}`;
  const s = ctx.settings;
  const headline = tx(p.headline, l);
  const title = tx(p.title, l);
  const sub = tx(p.subheadline, l);
  const seoT = clip(tx(p.seo.title, l) || `${headline} | ${SITE_NAME[l]}`, 70);
  const seoD = clip(tx(p.seo.description, l) || plain(sub) || plain(tx(p.sections[0]?.body, l)) || headline, 160);
  const image = abs(origin, p.seo.image || p.hero) || `${origin}/og-image.jpg`;
  // The page's own <img> keeps an uploaded photo's address relative (works on every host and in the dashboard preview).
  const hero = p.hero;
  const cta = ctaFor(p, ctx, l);
  const wa = waDigits(s);
  const second = p.cta.showWhatsApp && cta.kind !== 'whatsapp' && wa ? ctaFor(p, ctx, l, 'whatsapp') : null;
  const o = p.offer;
  const ended = o.enabled && offerEnded(o);
  const services = p.services.map(id => ctx.services.find(x => x.id === id)).filter((x): x is ServiceItem => !!x);
  const plans = p.plans.map(id => ctx.plans.find(x => x.id === id)).filter((x): x is TeachingPlan => !!x);
  const reviews = p.testimonials.map(id => ctx.testimonials.find(x => x.id === id)).filter((x): x is Testimonial => !!x);
  const avg = reviews.length ? reviews.reduce((a, r) => a + (Number(r.rating) || 5), 0) / reviews.length : 0;
  const faq = p.faq.filter(f => tx(f.q, l) && tx(f.a, l));
  const noindex = p.noindex || p.status !== 'published' || !!opts.preview;
  const live = !opts.preview;
  const ga = live && !isTestCopy() && isGaId(s.gaId) ? String(s.gaId).trim() : '';

  const btn = (c: Cta, cls = '', place = 'hero') =>
    `<a class="btn ${c.kind === 'whatsapp' ? 'wa' : ''} ${cls}" href="${esc(c.href)}" data-cta="${c.kind}" data-place="${place}"${c.external ? ' target="_blank" rel="noopener"' : ''}${c.external ? '' : ' data-fwd'}>${ctaIcon(c.kind)}<span>${esc(c.label)}</span></a>`;

  const [dd, hh, mm, ss] = parts(o.deadline ? Date.parse(o.deadline) - Date.now() : 0);
  const timer = !o.enabled || !o.deadline ? '' : ended
    ? `<div class="timer over" role="status">${I.clock} ${esc(u.ended)}</div>`
    : `<div class="timer" data-deadline="${esc(o.deadline)}" data-over="${esc(u.ended)}"><span class="t">${I.clock} ${esc(u.ends)}</span><ol aria-live="off">${[[dd, u.d], [hh, u.h], [mm, u.m], [ss, u.s]].map(([n, lab]) => `<li><b>${String(n).padStart(2, '0')}</b><span>${esc(String(lab))}</span></li>`).join('')}</ol><time class="sr" datetime="${esc(o.deadline)}" hidden>${esc(o.deadline)}</time></div>`;
  const included = txList(o.included, l);
  const offerCard = !o.enabled ? '' : `<div class="card offer" id="offer">
  ${tx(o.label, l) ? `<div class="lbl">${esc(tx(o.label, l))}</div>` : ''}
  <div class="price">${o.price > 0 ? `<strong><bdi>${esc(price(o.price, o.currency))}</bdi></strong>` : `<strong>${esc(u.free)}</strong>`}${o.oldPrice > o.price && o.price > 0 ? `<s aria-label="${esc(u.was)}"><bdi>${esc(price(o.oldPrice, o.currency))}</bdi></s><span class="badge">${esc(u.save(savePercent(o)))}</span>` : ''}</div>
  ${tx(o.note, l) ? `<p class="note">${esc(tx(o.note, l))}</p>` : ''}
  ${timer}
  ${included.length ? `<h3 style="font-size:1rem;margin-top:1rem">${esc(u.included)}</h3><ul class="ok">${included.map(x => `<li>${I.check}<span>${esc(x)}</span></li>`).join('')}</ul>` : ''}
  ${btn(cta, '', 'offer')}
</div>`;

  const promo = p.promo ? `<div class="promo">${I.tag}<span>${esc(u.code)}:</span> <code>${esc(p.promo)}</code><button type="button" data-copy="${esc(p.promo)}" data-done="${esc(u.copied)}">${esc(u.copy)}</button><small>${esc(u.codeNote)}</small></div>` : '';
  const trust = reviews.length ? `<div class="trust"><span class="st">${stars(avg)}</span><span>${esc(u.reviewsOf(avg.toFixed(1), reviews.length))}</span></div>` : '';

  const heroSide = hero
    ? `<div class="media"><img src="${esc(hero)}" alt="${esc(title || headline)}" width="1200" height="1020" fetchpriority="high" decoding="async" /></div>`
    : offerCard;

  const sections = p.sections.filter(x => tx(x.heading, l) || tx(x.body, l)).map(x =>
    `<article class="card prose">${tx(x.heading, l) ? `<h2>${esc(tx(x.heading, l))}</h2>` : ''}${md(tx(x.body, l))}</article>`).join('');

  const html = `<!doctype html>
<html lang="${l}"${l === 'ar' ? ' dir="rtl"' : ''}>
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
<title>${esc(seoT)}</title>
<meta name="description" content="${esc(seoD)}" />
<meta name="robots" content="${noindex ? 'noindex, nofollow' : 'index, follow, max-image-preview:large'}" />
<meta name="theme-color" content="#030014" />
${opts.preview === 'embed' ? '<base target="_blank" />' : ''}
<link rel="canonical" href="${esc(pageUrl)}" />
${noindex ? '' : [...LP_LANGS.map(x => `<link rel="alternate" hreflang="${x}" href="${esc(`${origin}${lpPath(p.slug, x)}`)}" />`), `<link rel="alternate" hreflang="x-default" href="${esc(url)}" />`].join('\n')}
<link rel="alternate" type="text/markdown" href="${esc(url)}.md" />
<link rel="icon" href="/favicon.ico" sizes="any" /><link rel="icon" type="image/png" sizes="32x32" href="/favicon-32.png" /><link rel="apple-touch-icon" href="/apple-touch-icon.png" />
<meta property="og:site_name" content="${esc(SITE_NAME[l])}" />
<meta property="og:type" content="website" />
<meta property="og:locale" content="${OG_LOCALE[l]}" />
<meta property="og:title" content="${esc(seoT)}" />
<meta property="og:description" content="${esc(seoD)}" />
<meta property="og:url" content="${esc(pageUrl)}" />
<meta property="og:image" content="${esc(image)}" />
<meta name="twitter:card" content="summary_large_image" />
<meta name="twitter:title" content="${esc(seoT)}" />
<meta name="twitter:description" content="${esc(seoD)}" />
<meta name="twitter:image" content="${esc(image)}" />
${hero ? `<link rel="preload" as="image" href="${esc(hero)}" />` : ''}
${fontsFor(l)}
<style>${CSS.replace(/\n/g, '')}</style>
<script type="application/ld+json">${jsonLd(landingJsonLd(p, ctx, origin, l, { title: seoT, description: seoD, image, faq }))}</script>
${ga ? `<script async src="https://www.googletagmanager.com/gtag/js?id=${esc(ga)}"></script><script>window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments)}gtag('js',new Date());gtag('config',${JSON.stringify(ga)});</script>` : ''}
${live && process.env.VERCEL ? '<script defer src="/_vercel/insights/script.js"></script>' : ''}
</head>
<body>
${p.status !== 'published' && opts.preview ? `<div class="pv" role="status">${esc(u.preview)}</div>` : ''}
<a class="skip" href="#main">${esc(u.skip)}</a>
<header class="top"><div class="wrap">
  <a class="brand" href="${esc(l === 'en' ? '/' : `/?lang=${l}`)}"><b>AA</b><span>${esc(SITE_NAME[l])}</span></a>
  <nav class="langs" aria-label="${esc(u.menu)}">${LP_LANGS.map(x => `<a href="${esc(lpPath(p.slug, x))}" hreflang="${x}" lang="${x}"${x === l ? ' aria-current="page"' : ''} data-keep>${esc(LANG_NAME[x])}</a>`).join('')}</nav>
  ${btn(cta, 'sm', 'top')}
</div></header>
<main id="main">
<section class="hero"><div class="wrap">
  <div>
    ${title ? `<span class="eyebrow">${esc(title)}</span>` : ''}
    <h1>${esc(headline)}</h1>
    ${sub ? `<p class="sub">${esc(sub)}</p>` : ''}
    <div class="ctas">${btn(cta)}${second ? btn(second, 'ghost wa') : ''}</div>
    ${promo}
    ${trust}
  </div>
  ${heroSide}
</div></section>
${hero && offerCard ? `<section class="band" style="padding-top:0"><div class="wrap" style="max-width:640px">${offerCard}</div></section>` : ''}
${sections ? `<section class="band"><div class="wrap secs${p.sections.length > 1 ? ' two' : ''}">${sections}</div></section>` : ''}
${services.length ? `<section class="band"><div class="wrap"><h2>${esc(u.services)}</h2><div class="grid3">${services.map(sv => `<article class="card svc"><h3>${esc(bi(sv.title, l))}</h3><p>${esc(bi(sv.desc, l))}</p>${biList(sv.points, l).length ? `<ul class="ok">${biList(sv.points, l).map(x => `<li>${I.check}<span>${esc(x)}</span></li>`).join('')}</ul>` : ''}</article>`).join('')}</div></div></section>` : ''}
${plans.length ? `<section class="band"><div class="wrap"><h2>${esc(u.plans)}</h2><div class="grid3">${plans.map(pl => `<article class="card plan${pl.popular ? ' pop' : ''}"><h3>${esc(pl.name)}</h3><div class="pp"><bdi>${esc(ctx.planCurrency)}${esc(String(pl.price))}</bdi> <small>${esc(u.perMonth)}</small></div><p class="note">${esc(u.week(pl.days))} · ${esc(u.lessons(pl.lessons))}</p>${btn(cta, '', 'plan')}</article>`).join('')}</div></div></section>` : ''}
${reviews.length ? `<section class="band"><div class="wrap"><h2>${esc(u.reviews)}</h2><div class="grid3">${reviews.map(r => `<figure class="card rev" style="margin:0"><div class="st" aria-label="${esc(String(r.rating))}/5">${stars(Number(r.rating) || 5)}</div><blockquote>“${esc(bi(r.quote, l))}”</blockquote><footer>${r.photo && /^\/api\/gallery\?id=[a-f0-9]{24}$/.test(r.photo) ? `<img src="${esc(r.photo)}" alt="" loading="lazy" width="40" height="40" />` : ''}<div><b>${esc(bi(r.name, l))}</b>${bi(r.role, l) ? `<span>${esc(bi(r.role, l))}</span>` : ''}</div></footer></figure>`).join('')}</div></div></section>` : ''}
${faq.length ? `<section class="band"><div class="wrap" style="max-width:820px"><h2>${esc(u.faq)}</h2>${faq.map(f => `<details><summary>${esc(tx(f.q, l))}</summary><div class="a prose">${md(tx(f.a, l))}</div></details>`).join('')}</div></section>` : ''}
<section class="band" id="act"><div class="wrap"><div class="final">
  <h2>${esc(u.ready)}</h2>
  <p>${esc(u.readyText)}</p>
  ${cta.kind === 'contact' && cta.href === '#enquire' ? '' : `<div class="ctas">${btn(cta, '', 'final')}${second ? btn(second, 'ghost wa', 'final') : ''}</div>`}
  ${cta.href === '#enquire' ? enquiryForm(p, l, s.email) : ''}
</div></div></section>
</main>
<footer class="foot"><div class="wrap">
  <div>© ${new Date().getFullYear()} ${esc(SITE_NAME[l])}${addressIn(s, l) ? ` · ${esc(addressIn(s, l))}, ${esc(u.country)}` : ''}</div>
  <ul>
    ${s.email ? `<li><a href="mailto:${esc(s.email)}">${esc(s.email)}</a></li>` : ''}
    ${s.phone ? `<li><a href="tel:${esc(s.phone.replace(/[^\d+]/g, ''))}"><bdi>${esc(s.phone)}</bdi></a></li>` : ''}
    <li><a href="${esc(l === 'en' ? '/' : `/?lang=${l}`)}">${esc(u.home)}</a></li>
    <li><a href="${esc(l === 'en' ? '/privacy' : `/privacy?lang=${l}`)}">${esc(u.privacy)}</a></li>
    <li><a href="${esc(l === 'en' ? '/terms' : `/terms?lang=${l}`)}">${esc(u.terms)}</a></li>
  </ul>
</div></footer>
<div class="sticky">${btn(cta, '', 'sticky')}${second ? btn({ ...second, label: 'WhatsApp' }, 'wa', 'sticky') : ''}</div>
<script>${script(p.slug, live, !!ga, l)}</script>
</body>
</html>`;
  return html;
};

const enquiryForm = (p: LandingPage, l: LpLang, email: string) => {
  const u = UI[l];
  return `<form class="enq" id="enquire" data-slug="${esc(p.slug)}" data-lang="${l}" data-ok="${esc(u.thanks)}" data-err="${esc(u.fail)}" data-busy="${esc(u.sending)}" novalidate>
  <label>${esc(u.name)}<input name="name" required maxlength="80" autocomplete="name" /></label>
  <label>${esc(u.email)}<input name="email" type="email" required maxlength="120" autocomplete="email" dir="ltr" /></label>
  <label>${esc(u.wa)}<input name="whatsapp" type="tel" required maxlength="24" autocomplete="tel" dir="ltr" /></label>
  <label>${esc(u.msg)}<textarea name="message" rows="3" maxlength="600"></textarea></label>
  <label class="hp" aria-hidden="true">Website<input name="website" tabindex="-1" autocomplete="off" /></label>
  <label class="chk"><input type="checkbox" name="consent" required /> <span>${esc(u.consent)}</span></label>
  <button class="btn" type="submit" data-cta="contact" data-place="form">${I.mail}<span>${esc(u.send)}</span></button>
  <p class="msg" role="status" aria-live="polite"></p>
  <noscript><p>${esc(u.noscript)} ${email ? `<a href="mailto:${esc(email)}">${esc(email)}</a>` : ''}</p></noscript>
</form>`;
};

/**
 * The page's only script: countdown, copy the promo code, keep the ad's utm_* tags on the links to the site,
 * count the visit and button clicks once per visit (navigator.sendBeacon), and send them to Google Analytics when set.
 */
const script = (slug: string, live: boolean, ga: boolean, l: LpLang) => `(function(){
var d=document,slug=${JSON.stringify(slug)},live=${live},ga=${ga};
var q=new URLSearchParams(location.search),utm=[];q.forEach(function(v,k){if(/^utm_[a-z]+$/.test(k))utm.push([k,v])});
if(utm.length)d.querySelectorAll('a[data-fwd],a[data-keep]').forEach(function(a){try{var u=new URL(a.getAttribute('href'),location.href);utm.forEach(function(p){u.searchParams.set(p[0],p[1])});a.setAttribute('href',u.pathname+u.search+u.hash)}catch(e){}});
var src=(q.get('utm_source')||'').toLowerCase().replace(/[^a-z0-9_.-]/g,'').slice(0,32);
if(!src&&document.referrer){try{var h=new URL(document.referrer).hostname.replace(/^www\\./,'');if(h&&h!==location.hostname)src=h.split('.').slice(-2,-1)[0]||''}catch(e){}}
function hit(e){if(!live)return;try{var u='/api/blog?action=landing_hit&slug='+encodeURIComponent(slug)+'&e='+e+(src?'&src='+encodeURIComponent(src):'');if(navigator.sendBeacon)navigator.sendBeacon(u);else fetch(u,{method:'POST',keepalive:true})}catch(x){}}
if(live){var k='lpv:'+slug,seen=false;try{seen=sessionStorage.getItem(k)==='1';sessionStorage.setItem(k,'1')}catch(e){}if(!seen)hit('view')}
d.addEventListener('click',function(ev){var a=ev.target.closest&&ev.target.closest('[data-cta]');if(!a||a.tagName==='BUTTON')return;var kind=a.getAttribute('data-cta');if(a.getAttribute('href')==='#enquire'){hit('contact')}else hit(kind);if(ga&&window.gtag)gtag('event','lp_cta',{lp:slug,cta:kind,place:a.getAttribute('data-place')||''})});
d.querySelectorAll('[data-copy]').forEach(function(b){b.addEventListener('click',function(){var t=b.getAttribute('data-copy'),o=b.textContent;function ok(){b.textContent=b.getAttribute('data-done');setTimeout(function(){b.textContent=o},1800)}if(navigator.clipboard)navigator.clipboard.writeText(t).then(ok,function(){});else{var i=d.createElement('input');i.value=t;d.body.appendChild(i);i.select();try{d.execCommand('copy');ok()}catch(e){}i.remove()}})});
d.querySelectorAll('.timer[data-deadline]').forEach(function(el){var end=Date.parse(el.getAttribute('data-deadline')),b=el.querySelectorAll('b');function tick(){var s=Math.max(0,Math.floor((end-Date.now())/1000)),v=[Math.floor(s/86400),Math.floor(s%86400/3600),Math.floor(s%3600/60),s%60];for(var i=0;i<4;i++)b[i].textContent=(v[i]<10?'0':'')+v[i];if(s<=0){clearInterval(t);el.className='timer over';el.textContent=el.getAttribute('data-over')}}var t=setInterval(tick,1000);tick()});
var f=d.getElementById('enquire');if(f&&f.tagName==='FORM')f.addEventListener('submit',function(ev){ev.preventDefault();var m=f.querySelector('.msg'),btn=f.querySelector('button[type=submit]');if(!f.reportValidity())return;var e=f.elements,data={slug:slug,lang:${JSON.stringify(l)},name:e.namedItem('name').value,email:e.namedItem('email').value,whatsapp:e.namedItem('whatsapp').value,message:e.namedItem('message').value,website:e.namedItem('website').value,consent:e.namedItem('consent').checked};
if(!live){m.className='msg ok';m.textContent=f.getAttribute('data-ok');return}
btn.disabled=true;m.className='msg';m.textContent=f.getAttribute('data-busy');
fetch('/api/blog?action=landing_enquiry',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)}).then(function(r){return r.json().then(function(j){if(!r.ok)throw new Error(j.error||'');return j})}).then(function(){m.className='msg ok';m.textContent=f.getAttribute('data-ok');f.reset();if(ga&&window.gtag)gtag('event','generate_lead',{lp:slug})},function(e){m.className='msg err';m.textContent=(e&&e.message)||f.getAttribute('data-err')}).then(function(){btn.disabled=false})});
})();`;

/* ---------------- structured data ---------------- */

const landingJsonLd = (p: LandingPage, ctx: LandingCtx, origin: string, l: LpLang, h: { title: string; description: string; image: string; faq: LandingPage['faq'] }) => {
  const url = `${origin}${lpPath(p.slug, l)}`;
  const o = p.offer;
  const major = (m: number) => m / 10 ** currencyOf(o.currency).decimals;
  const offer = o.enabled ? {
    '@type': 'Offer',
    price: major(o.price).toFixed(currencyOf(o.currency).decimals),
    priceCurrency: o.currency,
    ...(o.deadline ? { priceValidUntil: o.deadline.slice(0, 10) } : {}),
    availability: offerEnded(o) ? 'https://schema.org/Discontinued' : 'https://schema.org/InStock',
    url,
    seller: { '@id': `${origin}/#person` },
  } : undefined;
  const graph: Record<string, unknown>[] = [
    {
      '@type': 'WebPage', '@id': `${url}#webpage`, url, name: h.title, description: h.description, inLanguage: l,
      isPartOf: { '@id': `${origin}/#website` }, primaryImageOfPage: h.image, about: { '@id': `${url}#service` },
      ...(p.updatedAt ? { dateModified: p.updatedAt } : {}),
    },
    {
      '@type': 'Service', '@id': `${url}#service`, name: tx(p.headline, l), description: h.description, image: h.image, url,
      provider: { '@type': 'Person', '@id': `${origin}/#person`, name: 'Al Amin', url: `${origin}/` },
      areaServed: [{ '@type': 'Country', name: 'Bangladesh' }, { '@type': 'Place', name: 'Worldwide (online)' }],
      availableLanguage: ['en', 'bn', 'ar'],
      ...(offer ? { offers: offer } : {}),
    },
    {
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: UI[l].home, item: l === 'en' ? `${origin}/` : `${origin}/?lang=${l}` },
        { '@type': 'ListItem', position: 2, name: tx(p.title, l) || tx(p.headline, l), item: url },
      ],
    },
  ];
  if (h.faq.length) graph.push({
    '@type': 'FAQPage', '@id': `${url}#faq`,
    mainEntity: h.faq.map(f => ({ '@type': 'Question', name: tx(f.q, l), acceptedAnswer: { '@type': 'Answer', text: plain(tx(f.a, l)) } })),
  });
  void ctx;
  return { '@context': 'https://schema.org', '@graph': graph };
};

/* ---------------- Markdown for agents ---------------- */

export const landingMarkdown = (p: LandingPage, ctx: LandingCtx, origin: string, l: LpLang = 'en') => {
  const u = UI[l];
  const o = p.offer;
  const cta = ctaFor(p, ctx, l);
  const link = (h: string) => (h.startsWith('#') ? `${origin}${lpPath(p.slug, l)}${h}` : /^(https?:|mailto:)/.test(h) ? h : `${origin}${h}`);
  const included = txList(o.included, l);
  const body = [
    tx(p.subheadline, l),
    o.enabled ? [
      `## ${tx(o.label, l) || u.included}`,
      `- **${o.price > 0 ? price(o.price, o.currency) : u.free}**${o.oldPrice > o.price && o.price > 0 ? ` (${u.was}: ~~${price(o.oldPrice, o.currency)}~~, ${u.save(savePercent(o))})` : ''}${tx(o.note, l) ? ` — ${tx(o.note, l)}` : ''}`,
      o.deadline ? `- ${offerEnded(o) ? u.ended : `${u.ends}: ${o.deadline.slice(0, 10)}`}` : '',
      ...included.map(x => `- ${x}`),
    ].filter(Boolean).join('\n') : '',
    p.promo ? `${u.code}: **${p.promo}**` : '',
    ...p.sections.filter(s => tx(s.heading, l) || tx(s.body, l)).map(s => `${tx(s.heading, l) ? `## ${tx(s.heading, l)}\n\n` : ''}${tx(s.body, l).replace(/^(#{1,4}) /gm, (_, h: string) => `${'#'.repeat(Math.min(6, h.length + 1))} `)}`),
    p.services.length ? `## ${u.services}\n\n${p.services.map(id => ctx.services.find(x => x.id === id)).filter(Boolean).map(sv => `- **${bi(sv!.title, l)}**: ${bi(sv!.desc, l)}`).join('\n')}` : '',
    p.plans.length ? `## ${u.plans}\n\n${p.plans.map(id => ctx.plans.find(x => x.id === id)).filter(Boolean).map(pl => `- **${pl!.name}**: ${ctx.planCurrency}${pl!.price} ${u.perMonth}, ${u.week(pl!.days)}, ${u.lessons(pl!.lessons)}`).join('\n')}` : '',
    p.faq.length ? `## ${u.faq}\n\n${p.faq.filter(f => tx(f.q, l)).map(f => `### ${tx(f.q, l)}\n\n${tx(f.a, l)}`).join('\n\n')}` : '',
    `## ${u.ready}\n\n- ${cta.label}: ${link(cta.href)}${ctx.settings.email ? `\n- ${u.email}: [${ctx.settings.email}](mailto:${ctx.settings.email})` : ''}${ctx.settings.phone ? `\n- ${u.phone}: [${ctx.settings.phone}](tel:${ctx.settings.phone.replace(/[^\d+]/g, '')})` : ''}`,
  ].filter(Boolean).join('\n\n');
  return toMarkdown(origin, lpPath(p.slug, l), tx(p.headline, l), body);
};

/** A minimal page for an address that has no landing page (or a draft seen by a visitor). */
export const landingNotFound = (origin: string, l: LpLang = 'en') => {
  const t = { en: ['Offer not found', 'This offer is not available. See everything on the home page.'], bn: ['অফারটি পাওয়া যায়নি', 'এই অফারটি এখন নেই। সবকিছু হোম পেজে দেখুন।'], ar: ['العرض غير موجود', 'هذا العرض غير متاح. اطّلع على كل شيء في الصفحة الرئيسية.'] }[l];
  return `<!doctype html><html lang="${l}"${l === 'ar' ? ' dir="rtl"' : ''}><head><meta charset="utf-8" /><meta name="viewport" content="width=device-width, initial-scale=1" /><meta name="robots" content="noindex" /><title>${esc(t[0])} | ${esc(SITE_NAME[l])}</title><style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#030014;color:#e2e8f0;font:17px/1.6 system-ui,sans-serif;text-align:center;padding:24px}h1{color:#fff;font-size:2rem;margin:0 0 .5rem}a{display:inline-block;margin-top:1rem;padding:12px 22px;border-radius:999px;background:linear-gradient(90deg,#9333ea,#c026d3);color:#fff;text-decoration:none;font-weight:700}</style></head><body><main><h1>${esc(t[0])}</h1><p>${esc(t[1])}</p><a href="${esc(l === 'en' ? `${origin}/` : `${origin}/?lang=${l}`)}">${esc(UI[l].home)}</a></main></body></html>`;
};
