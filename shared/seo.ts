/**
 * Search and link-preview settings from the dashboard (Site settings & SEO), read the same way by the
 * server-rendered pages, the browser app and the read-only agent tools. Every field is optional: an empty
 * field keeps the built-in text, so a site that never opened the page looks exactly as before.
 */
type L = 'en' | 'bn' | 'ar';
type Tri = { en?: string; bn?: string; ar?: string };
export type SeoInput = {
  title?: Tri; description?: Tri; image?: string; google?: string; bing?: string;
} | undefined | null;

export const SEO_DEFAULTS = {
  title: {
    en: 'Al Amin | Hafez, Educator & AI Technologist',
    bn: 'আল আমিন | হাফেজ, শিক্ষক ও এআই প্রযুক্তিবিদ',
    ar: 'الأمين | حافظ ومعلّم وتقني ذكاء اصطناعي',
  },
  description: {
    en: 'Al Amin — Hafez, educator and AI technologist in Dhaka, Bangladesh. AI-driven web development, AI automation and IT operations, plus Quran & Tajweed teaching. Explore live projects and get in touch.',
    bn: 'আল আমিন — ঢাকার হাফেজ, শিক্ষক ও এআই প্রযুক্তিবিদ। এআই-চালিত ওয়েবসাইট, এআই অটোমেশন ও আইটি অপারেশনস, সাথে কুরআন ও তাজবীদ শিক্ষা। লাইভ প্রজেক্ট দেখুন এবং যোগাযোগ করুন।',
    ar: 'الأمين — حافظ ومعلّم وتقني ذكاء اصطناعي في دكا، بنغلاديش. تطوير مواقع بالذكاء الاصطناعي، وأتمتة، وعمليات تقنية المعلومات، مع تعليم القرآن والتجويد. تصفّح المشاريع وتواصل معي.',
  },
} as const;

export const SEO_LIMITS = { title: 70, description: 170 } as const;

const clip = (s: unknown, n: number) => (typeof s === 'string' ? s.replace(/\s+/g, ' ').trim().slice(0, n) : '');

/** Home page title in a language: the owner's text, else the built-in one. */
export const seoTitle = (seo: SeoInput, l: L = 'en') => clip(seo?.title?.[l], SEO_LIMITS.title) || SEO_DEFAULTS.title[l];
/** Home page description in a language: the owner's text, else the built-in one. */
export const seoDescription = (seo: SeoInput, l: L = 'en') => clip(seo?.description?.[l], SEO_LIMITS.description) || SEO_DEFAULTS.description[l];
/** True when the owner wrote their own description (agents then read it as the summary). */
export const hasOwnDescription = (seo: SeoInput) => !!clip(seo?.description?.en, SEO_LIMITS.description);

/** Share image as an absolute URL: an uploaded photo (/api/gallery?id=…) or an https link; else the built-in one. */
export const seoImage = (seo: SeoInput, origin: string) => {
  const u = typeof seo?.image === 'string' ? seo.image.trim() : '';
  if (/^\/api\/gallery\?id=[a-f0-9]{8,64}$/i.test(u)) return origin + u;
  if (/^https:\/\/[^\s"'<>]{4,500}$/i.test(u)) return u;
  return `${origin}/og-image.jpg`;
};

/**
 * A verification code as Search Console / Bing show it. People often paste the whole
 * <meta … content="…"> tag; take the content value from it. Only letters, digits, - and _ are kept.
 */
export const cleanVerify = (v: unknown) => {
  const s = typeof v === 'string' ? v.trim() : '';
  const m = /content\s*=\s*["']([^"']+)["']/i.exec(s);
  const code = (m ? m[1] : s).trim();
  return /^[A-Za-z0-9_-]{6,100}$/.test(code) ? code : '';
};

/** The address in a language: its own text, else the English one. */
export const addressIn = (s: { address?: string; addressBn?: string; addressAr?: string }, l: L) =>
  ((l === 'bn' ? s.addressBn : l === 'ar' ? s.addressAr : '') || '').trim() || s.address || '';
