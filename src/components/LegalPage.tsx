import React, { useEffect } from 'react';
import { fontClass, tl } from '../i18n';
import { ArrowLeft, FileText, ShieldCheck } from 'lucide-react';
import type { Lang, SiteSettings } from '../data/siteData';

import { UPDATED, UPDATED_AR, UPDATED_BN, customLegal, legalBlocks, type LegalKind } from '../../shared/legal';
export type { LegalKind };

export const LegalPage = ({ kind, lang, settings, exit, other }: { kind: LegalKind; lang: Lang; settings: SiteSettings; exit: () => void; other: () => void }) => {
  // Each section in the visitor's language: the owner's own text (Settings → Legal pages) when written for this
  // language, else the built-in policy (shared/legal.ts).
  const sections = legalBlocks(settings, kind, lang);
  const head = (s: { h: string }) => s.h;
  const paras = (s: { p: string[] }) => s.p;
  const own = customLegal(settings, kind, lang) && settings.legal?.updated;
  const ownDate = own ? new Intl.DateTimeFormat(lang === 'bn' ? 'bn-BD' : lang === 'ar' ? 'ar-u-nu-latn' : 'en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${own}T00:00:00Z`)) : '';
  const Icon = kind === 'terms' ? FileText : ShieldCheck;
  const title = kind === 'terms' ? (tl('Terms & Conditions', 'শর্তাবলি')) : (tl('Privacy Policy', 'গোপনীয়তা নীতি'));
  const otherTitle = kind === 'terms' ? (tl('Privacy Policy', 'গোপনীয়তা নীতি')) : (tl('Terms & Conditions', 'শর্তাবলি'));

  useEffect(() => {
    const prev = document.title;
    document.title = `${title} | AL AMIN`;
    window.scrollTo(0, 0);
    return () => { document.title = prev; };
  }, [title]);

  return (
    <main className={`min-h-screen px-6 py-12 sm:py-16 ${fontClass(lang)}`}>
      <div className="mx-auto max-w-3xl">
        <button type="button" onClick={exit} className="mb-8 inline-flex items-center gap-2 text-sm font-bold text-fuchsia-600 hover:underline dark:text-fuchsia-300"><ArrowLeft size={16} />{tl('Back to site', 'সাইটে ফিরে যান')}</button>
        <div className="rounded-3xl border border-slate-200 bg-white/80 p-6 shadow-xl backdrop-blur dark:border-fuchsia-500/20 dark:bg-[#12042b]/80 sm:p-10">
          <span className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-purple-600 to-fuchsia-600 text-white shadow-lg shadow-fuchsia-900/40"><Icon size={22} /></span>
          <h1 className="font-display text-3xl font-bold text-slate-900 dark:text-white sm:text-4xl">{title}</h1>
          <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">{tl(`Last updated: ${ownDate || UPDATED}`, `সর্বশেষ হালনাগাদ: ${ownDate || UPDATED_BN}`, `آخر تحديث: ${ownDate || UPDATED_AR}`)}</p>

          <nav aria-label={tl('Contents', 'সূচিপত্র', 'المحتويات')} className="mt-6 rounded-2xl border border-slate-200 p-4 dark:border-white/10">
            <ol className="grid gap-x-6 gap-y-1.5 text-sm sm:grid-cols-2">
              {sections.map((s, i) => (
                <li key={i}><a href={`#${kind}-${i}`} onClick={e => { e.preventDefault(); document.getElementById(`${kind}-${i}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }); }} className="text-slate-700 hover:text-fuchsia-500 dark:text-slate-300">{i + 1}. {head(s)}</a></li>
              ))}
            </ol>
          </nav>

          <div className="mt-8 space-y-8">
            {sections.map((s, i) => (
              <section key={i} id={`${kind}-${i}`} className="scroll-mt-24">
                <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white"><span className="mr-2 text-fuchsia-500">{i + 1}.</span>{head(s)}</h2>
                <div className="mt-3 space-y-3 text-base leading-[1.8] text-slate-700 dark:text-slate-200">
                  {paras(s).map((t, k) => <p key={k}>{t}</p>)}
                </div>
              </section>
            ))}
          </div>

          <section className="mt-10 rounded-2xl bg-fuchsia-500/10 p-5 text-sm leading-relaxed text-slate-700 dark:text-slate-200">
            <h2 className="mb-1 font-display text-lg font-bold text-slate-900 dark:text-white">{tl('Questions?', 'প্রশ্ন থাকলে')}</h2>
            {tl('If anything on this page is unclear, contact me:', 'এই পাতা নিয়ে কিছু জানার থাকলে যোগাযোগ করুন:')}{' '}
            <a className="font-semibold text-fuchsia-600 hover:underline dark:text-fuchsia-300" href={`mailto:${settings.email}`}>{settings.email}</a>
            {settings.phone ? <> · <a className="font-semibold text-fuchsia-600 hover:underline dark:text-fuchsia-300" href={`tel:${settings.phone.replace(/[^\d+]/g, '')}`}>{settings.phone}</a></> : null}
          </section>

          <div className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-6 text-sm dark:border-white/10">
            <button type="button" onClick={other} className="font-bold text-fuchsia-600 hover:underline dark:text-fuchsia-300">{otherTitle} →</button>
            <button type="button" onClick={exit} className="rounded-full bg-gradient-to-r from-purple-600 to-fuchsia-600 px-4 py-2 text-xs font-bold text-white hover:opacity-90">{tl('Back to home', 'হোমে ফিরুন')}</button>
          </div>
        </div>
      </div>
    </main>
  );
};
