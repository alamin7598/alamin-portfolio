import React from 'react';
import { History, Languages } from 'lucide-react';
import { Card, Pill, Toggle, btnGhost } from './ui';
import { useT } from './i18n';
import type { SiteDocT } from './pages';
import { siteLangsOf, whatsNewOf } from '../../shared/promotions';
import { CHANGELOG, CURRENT_VERSION } from '../../shared/changelog';

type P = { doc: SiteDocT; update: (patch: Partial<SiteDocT>) => void };

/** Settings → Website → Languages: which languages the visitor's language button offers (English is always on). */
export const LanguagesCard = ({ doc, update }: P) => {
  const t = useT();
  const l = siteLangsOf(doc.settings);
  const set = (k: 'bn' | 'ar', on: boolean) => update({ settings: { ...doc.settings, siteLangs: { ...l, [k]: on } } });
  return (
    <Card title={<span className="flex items-center gap-2"><Languages size={18} className="text-fuchsia-600" aria-hidden />{t('Website languages')}</span>}
      hint={t('The language button on the website switches between the languages switched on here. A visitor who had chosen a language that is now off sees English. Your texts in that language are kept.')}>
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-xl border border-a-line p-3.5"><Toggle checked onChange={() => undefined}><span className="font-semibold text-a-ink">English</span></Toggle><p className="mt-1.5 ps-14 text-xs text-a-faint">{t('Main language, always on')}</p></div>
        <div className="rounded-xl border border-a-line p-3.5"><Toggle checked={l.bn} onChange={v => set('bn', v)}><span className="font-semibold text-a-ink" lang="bn">বাংলা</span></Toggle></div>
        <div className="rounded-xl border border-a-line p-3.5"><Toggle checked={l.ar} onChange={v => set('ar', v)}><span className="font-semibold text-a-ink" lang="ar">العربية</span></Toggle></div>
      </div>
    </Card>
  );
};

/** Settings → Website → Version & what's new: the current version, the latest changes and the dashboard badge. */
export const WhatsNewCard = ({ doc, update, onOpen }: P & { onOpen?: () => void }) => {
  const t = useT();
  const w = whatsNewOf(doc.settings);
  const latest = CHANGELOG[0];
  return (
    <Card title={<span className="flex flex-wrap items-center gap-2"><History size={18} className="text-fuchsia-600" aria-hidden />{t("Version & what's new")} <Pill tone="fuchsia">v{CURRENT_VERSION}</Pill></span>}
      hint={t('Every update of this site is listed on the What’s new page. After an update, a “new” badge shows next to the version in the dashboard menu until you open it.')}
      action={onOpen && <button type="button" className={btnGhost} onClick={onOpen}>{t("Open What's new")}</button>}>
      <div className="space-y-4">
        <Toggle checked={w.badge} onChange={badge => update({ settings: { ...doc.settings, whatsNew: { ...w, badge } } })}>{t('Show the “new” badge in the dashboard menu after an update')}</Toggle>
        {latest && (
          <div className="rounded-xl border border-a-line p-3.5">
            <p className="text-sm font-bold text-a-ink"><span className="font-mono text-fuchsia-600">v{latest.version}</span> · {latest.title[t.lang === 'ar' ? 'en' : t.lang]}</p>
            <ul className="mt-2 list-disc space-y-1 ps-5 text-sm text-a-ink-2">{latest.points[t.lang === 'ar' ? 'en' : t.lang].slice(0, 4).map((x, i) => <li key={i}>{x}</li>)}</ul>
          </div>
        )}
      </div>
    </Card>
  );
};
