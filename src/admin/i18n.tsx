import { createContext, useContext } from 'react';
import { BN } from './i18n/index';

/**
 * Dashboard language: English or Bangla, switched in the sidebar. Every visible string goes through
 * t('English text'); the Bangla comes from the dictionaries in ./i18n (one file per area, so the
 * dashboard never mixes languages). `npm run check:i18n` fails when a t('…') has no Bangla.
 * Digits stay Latin in both languages (like most Bangla business software); names, amounts and
 * the client's own text are never translated. Everyday English terms (PDF, QR, VAT, WhatsApp, SEO,
 * Google Meet, Zoom, IP-PBX, AI) stay as they are inside the Bangla text.
 */
export type AdminLang = 'en' | 'bn';

const LangCtx = createContext<AdminLang>('en');
export const AdminLangProvider = LangCtx.Provider;

type Vars = Record<string, string | number>;
export const translate = (lang: AdminLang, en: string, vars?: Vars) => {
  let s = lang === 'bn' ? BN[en] ?? en : en;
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

/** Locale for dates in the dashboard: Bangla month and day names with Latin digits, or English. */
export const dateLocale = () => (typeof document !== 'undefined' && document.documentElement.lang === 'bn' ? 'bn-BD-u-nu-latn' : 'en-GB');
