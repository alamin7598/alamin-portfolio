import React, { useEffect, useState } from 'react';
import { BookOpen, ChevronRight, Headphones, PlayCircle } from 'lucide-react';
import type { Lang } from '../i18n';
import { HOME_SECTION_RENDERERS } from './homeSections';

/**
 * Home page section "Latest lectures & books" (Knowledge; key 'knowledge' in shared/siteLook.ts HOME_SECTIONS).
 * Reads /api/blog?action=kn_latest (published only, empty while the parts are off) and draws nothing when empty.
 */
type L3 = { en: string; bn: string; ar: string };
type Latest = {
  books: { slug: string; title: L3; cover: string; role: string; year: number }[];
  lectures: { slug: string; title: L3; date: string; minutes: number; kind: string; thumb: string }[];
};
const pick = (v: L3, l: Lang) => (v[l] || v.en || v.bn || v.ar || '').trim();
const words = (l: Lang, en: string, bn: string, ar: string) => (l === 'bn' ? bn : l === 'ar' ? ar : en);
const withLang = (path: string, l: Lang) => (l === 'en' ? path : `${path}?lang=${l}`);
const dateOf = (ymd: string, l: Lang) => {
  try { return new Intl.DateTimeFormat(l === 'bn' ? 'bn-BD' : l === 'ar' ? 'ar-u-nu-latn' : 'en-GB', { dateStyle: 'medium', timeZone: 'UTC' }).format(new Date(`${ymd}T12:00:00Z`)); } catch { return ymd; }
};

const KnowledgeSection = ({ lang, heading }: { lang: Lang; heading: React.ReactNode }) => {
  const [data, setData] = useState<Latest | null>(null);
  useEffect(() => {
    let live = true;
    fetch('/api/blog?action=kn_latest').then(r => (r.ok ? r.json() : null)).then(j => { if (live && j) setData(j); }).catch(() => undefined);
    return () => { live = false; };
  }, []);
  if (!data || (!data.books.length && !data.lectures.length)) return null;
  const more = 'inline-flex items-center gap-1.5 text-sm font-bold text-fuchsia-700 hover:text-fuchsia-600 dark:text-fuchsia-300';
  return (
    <section id="knowledge" className="section-pad border-t border-fuchsia-200 dark:border-fuchsia-900/30">
      <div className="container-site">
        {heading}
        <div className={`grid gap-8 ${data.books.length && data.lectures.length ? 'lg:grid-cols-[1.25fr_1fr]' : ''}`}>
          {data.lectures.length > 0 && (
            <div>
              <h3 className="mb-4 font-display text-xl font-bold text-slate-900 dark:text-white">{words(lang, 'Latest lectures', 'সাম্প্রতিক আলোচনা', 'أحدث المحاضرات')}</h3>
              <ul className="grid gap-3">
                {data.lectures.map(x => (
                  <li key={x.slug}>
                    <a href={withLang(`/lectures/${x.slug}`, lang)} className="group flex items-center gap-4 rounded-2xl border border-slate-200 bg-white/80 p-3 transition hover:border-fuchsia-300 dark:border-white/10 dark:bg-white/[0.04] dark:hover:border-fuchsia-500/40">
                      <span className="relative grid h-16 w-28 shrink-0 place-items-center overflow-hidden rounded-xl bg-fuchsia-500/10 text-fuchsia-600 dark:text-fuchsia-300">
                        {x.thumb ? <img src={x.thumb} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover" /> : null}
                        <span className="relative grid h-9 w-9 place-items-center rounded-full bg-black/45 text-white">{x.kind === 'audio' ? <Headphones size={17} /> : <PlayCircle size={18} />}</span>
                      </span>
                      <span className="min-w-0">
                        <span className="line-clamp-2 font-semibold text-slate-900 group-hover:text-fuchsia-600 dark:text-white dark:group-hover:text-fuchsia-300">{pick(x.title, lang)}</span>
                        <span className="text-xs text-slate-500 dark:text-slate-400">{[x.date ? dateOf(x.date, lang) : '', x.minutes ? `${x.minutes} ${words(lang, 'min', 'মিনিট', 'دقيقة')}` : ''].filter(Boolean).join(' · ')}</span>
                      </span>
                    </a>
                  </li>
                ))}
              </ul>
              <a href={withLang('/lectures', lang)} className={`${more} mt-4`}>{words(lang, 'All lectures', 'সব আলোচনা', 'كل المحاضرات')}<ChevronRight size={16} className="rtl:rotate-180" /></a>
            </div>
          )}
          {data.books.length > 0 && (
            <div>
              <h3 className="mb-4 font-display text-xl font-bold text-slate-900 dark:text-white">{words(lang, 'Books', 'বই', 'الكتب')}</h3>
              <ul className="grid grid-cols-3 gap-4 sm:grid-cols-4 lg:grid-cols-3">
                {data.books.map(b => (
                  <li key={b.slug}>
                    <a href={withLang(`/books/${b.slug}`, lang)} className="group block">
                      <span className="block aspect-[2/3] overflow-hidden rounded-e-xl rounded-s-md border border-slate-200 bg-gradient-to-br from-purple-600 to-fuchsia-600 shadow-md dark:border-white/10">
                        {b.cover ? <img src={b.cover} alt="" loading="lazy" className="h-full w-full object-cover" /> : <span className="flex h-full items-end p-3 font-display text-sm font-bold text-white"><BookOpen size={14} className="me-1.5 shrink-0" />{pick(b.title, lang)}</span>}
                      </span>
                      <span className="mt-2 line-clamp-2 block text-sm font-semibold text-slate-900 group-hover:text-fuchsia-600 dark:text-white dark:group-hover:text-fuchsia-300">{pick(b.title, lang)}</span>
                    </a>
                  </li>
                ))}
              </ul>
              <a href={withLang('/books', lang)} className={`${more} mt-4`}>{words(lang, 'All books', 'সব বই', 'كل الكتب')}<ChevronRight size={16} className="rtl:rotate-180" /></a>
            </div>
          )}
        </div>
      </div>
    </section>
  );
};

HOME_SECTION_RENDERERS.knowledge = ({ lang, heading }) => (
  <KnowledgeSection lang={lang} heading={heading(words(lang, 'Knowledge', 'জ্ঞান ও প্রকাশনা', 'المعرفة'), words(lang, 'Latest lectures & books', 'সাম্প্রতিক আলোচনা ও বই', 'أحدث المحاضرات والكتب'))} />
);
