import React, { useEffect } from 'react';
import type { Lang } from '../data/siteData';
import { MAINTENANCE_DEFAULT } from '../../shared/controls';

/**
 * Settings → Maintenance mode, in the app: what visitors see while the owner works on the site (the server-rendered
 * pages answer the same "Back soon" page, api/_lib/maintenance.ts). The owner's own browser never gets here.
 */
const TITLE: Record<Lang, string> = { en: 'Back soon', bn: 'শিগগির ফিরছি', ar: 'سنعود قريبًا' };

export const MaintenanceScreen = ({ message, lang }: { message: { en: string; bn: string; ar: string }; lang: Lang }) => {
  const text = (l: Lang) => (message?.[l] || '').trim() || MAINTENANCE_DEFAULT[l];
  useEffect(() => { document.title = TITLE[lang]; }, [lang]);
  const others = (['en', 'bn', 'ar'] as Lang[]).filter(l => l !== lang);
  return (
    <main dir={lang === 'ar' ? 'rtl' : 'ltr'} className="grid min-h-screen place-items-center bg-[#030014] px-6 py-16 text-center text-slate-200">
      <div className="max-w-xl">
        <div aria-hidden className="mx-auto mb-5 grid h-16 w-16 place-items-center rounded-2xl bg-gradient-to-br from-purple-600 to-fuchsia-600 text-3xl shadow-xl shadow-fuchsia-900/40">🛠️</div>
        <h1 className="font-display text-3xl font-bold text-white sm:text-4xl">{TITLE[lang]}</h1>
        <p className="mt-3 text-lg leading-relaxed">{text(lang)}</p>
        <div className="mt-8 space-y-2 border-t border-white/10 pt-5 text-sm text-slate-400">
          {others.map(l => <p key={l} lang={l} dir={l === 'ar' ? 'rtl' : 'ltr'}><b>{TITLE[l]}</b> · {text(l)}</p>)}
        </div>
      </div>
    </main>
  );
};
