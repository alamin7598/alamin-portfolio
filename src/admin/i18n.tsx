import { createContext, useContext } from 'react';
import { AR, BN } from './i18n/index';

/**
 * Dashboard language: English, Bangla or Arabic (the same three as the website), switched in the top bar. Every visible string goes through
 * t('English text'); the Bangla and Arabic come from the dictionaries in ./i18n (one file per area, so the
 * dashboard never mixes languages). `npm run check:i18n` fails when a t('…') has no Bangla or no Arabic.
 * Digits stay Latin in both languages (like most Bangla business software); names, amounts and
 * the client's own text are never translated. Everyday English terms (PDF, QR, VAT, WhatsApp, SEO,
 * Google Meet, Zoom, IP-PBX, AI) stay as they are inside the Bangla text.
 */
export type AdminLang = 'en' | 'bn' | 'ar';
export const ADMIN_LANGS: { id: AdminLang; label: string; dir: 'ltr' | 'rtl' }[] = [
  { id: 'en', label: 'English', dir: 'ltr' }, { id: 'bn', label: 'বাংলা', dir: 'ltr' }, { id: 'ar', label: 'العربية', dir: 'rtl' },
];
export const isAdminLang = (v: unknown): v is AdminLang => v === 'en' || v === 'bn' || v === 'ar';

const LangCtx = createContext<AdminLang>('en');
export const AdminLangProvider = LangCtx.Provider;

type Vars = Record<string, string | number>;
export const translate = (lang: AdminLang, en: string, vars?: Vars) => {
  let s = lang === 'bn' ? BN[en] ?? en : lang === 'ar' ? AR[en] ?? en : en;
  if (vars) s = s.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m));
  return s;
};

/** `const t = useT();` then `t('Save')`, `t('{n} unpaid invoices', { n })`; `t.lang` is the current language. */
export const useT = () => {
  const lang = useContext(LangCtx);
  const t = (en: string, vars?: Vars) => translate(lang, en, vars);
  return Object.assign(t, { lang });
};
export type T = ReturnType<typeof useT>;

/** Locale for dates in the dashboard: Bangla or Arabic month and day names with Latin digits, or English. */
export const dateLocale = () => {
  const l = typeof document !== 'undefined' ? document.documentElement.lang : 'en';
  return l === 'bn' ? 'bn-BD-u-nu-latn' : l === 'ar' ? 'ar-u-nu-latn' : 'en-GB';
};
