/**
 * Three-language support (English is the main language, then Bangla, then Arabic).
 *
 * Content is stored as { en, bn, ar? }. Arabic falls back to the built-in dictionary
 * (keyed by the English text) and then to English, so every screen always has text.
 */
/** The Arabic dictionary (~86 KB) is its own file, loaded only when the site is shown in Arabic (loadAr). */
let AR: Record<string, string> = {};
let arLoading: Promise<void> | null = null;
export const loadAr = () => (arLoading ??= import('./ar').then(m => { AR = m.AR; }).catch(e => { arLoading = null; throw e; }));

/** The language a visit starts in: ?lang= in the address (a shared or indexed language version), else the last choice. */
// Read when this module loads, before any old-address redirect (/contact → /#contact) can drop the query.
const URL_LANG: Lang | null = (() => {
  try { const q = new URLSearchParams(window.location.search).get('lang'); return q === 'bn' || q === 'ar' || q === 'en' ? q : null; } catch { return null; }
})();
export const initialLang = (): Lang => {
  try {
    if (URL_LANG) return URL_LANG;
    const l = localStorage.getItem('site-lang');
    return l === 'bn' || l === 'ar' ? l : 'en';
  } catch { return 'en'; }
};

export type Lang = 'en' | 'bn' | 'ar';
export const LANGS: Lang[] = ['en', 'bn', 'ar'];
export const nextLang = (l: Lang): Lang => LANGS[(LANGS.indexOf(l) + 1) % LANGS.length];
export const LANG_LABEL: Record<Lang, string> = { en: 'English', bn: 'বাংলা', ar: 'العربية' };
export const isRtl = (l: Lang) => l === 'ar';
export const fontClass = (l: Lang) => (l === 'bn' ? 'font-bengali' : l === 'ar' ? 'font-arabic' : 'font-sans');

/** Intl locale per language (Arabic keeps the Gregorian calendar and Western digits). */
export const localeOf = (l: Lang) => (l === 'bn' ? 'bn-BD' : l === 'ar' ? 'ar-u-ca-gregory-nu-latn' : 'en-GB');

const misses = new Set<string>();
/** Arabic for an English UI/content string (falls back to the English). */
export const toAr = (en: string): string => {
  if (!en) return en;
  const hit = AR[en] ?? AR[en.trim()];
  if (hit === undefined && import.meta.env.DEV) { misses.add(en); (window as any).__arMisses = misses; }
  return hit ?? en;
};

/** The language the site is showing; App sets it on every render. */
let current: Lang = 'en';
export const setLang = (l: Lang) => { current = l; };
export const getLang = () => current;

/** Inline text in three languages: tl('English', 'বাংলা', 'العربية'?). Arabic defaults to the dictionary. */
export const tl = (en: string, bn: string, ar?: string): string => (current === 'bn' ? bn : current === 'ar' ? (ar ?? toAr(en)) : en);

type Tri<T = string> = { en: T; bn: T; ar?: T };
/** Pick a stored value for a language: the language itself, then English, then Bangla. */
export const pickL = (b: Tri | undefined | null, l: Lang = current): string => {
  if (!b) return '';
  if (l === 'ar') return b.ar?.trim() || toAr(b.en || '') || b.bn;
  return b[l]?.trim() ? b[l] : b.en?.trim() ? b.en : b.bn;
};

/** Deep copy of data where every { en, bn } pair also has an `ar` (stored Arabic, else dictionary, else English). */
export const fillAr = <T,>(data: T): T => {
  const walk = (v: any): any => {
    if (Array.isArray(v)) return v.map(walk);
    if (!v || typeof v !== 'object') return v;
    const out: any = {};
    for (const k of Object.keys(v)) out[k] = walk(v[k]);
    if ('en' in v && 'bn' in v) {
      if (typeof v.en === 'string') out.ar = typeof v.ar === 'string' && v.ar.trim() ? v.ar : toAr(v.en);
      else if (Array.isArray(v.en)) out.ar = Array.isArray(v.ar) && v.ar.length ? v.ar : v.en.map((s: unknown) => (typeof s === 'string' ? toAr(s) : s));
    }
    return out;
  };
  return walk(data);
};

/** Deep copy where every string is replaced by its Arabic (for the English UI text table). */
export const arabize = <T,>(data: T): T => {
  const walk = (v: any): any => (typeof v === 'string' ? toAr(v) : Array.isArray(v) ? v.map(walk) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, walk(x)])) : v);
  return walk(data);
};
