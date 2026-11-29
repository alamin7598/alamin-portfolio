import React from 'react';
import { Languages } from 'lucide-react';
import { Card, Toggle } from './ui';
import { useT } from './i18n';
import type { SiteDocT } from './pages';
import { siteLangsOf } from '../../shared/promotions';
import { VersionSettings } from './whatsNew';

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

/** Settings → Website → Version & what's new: kept for the settings hub; the section is VersionSettings (./whatsNew). */
export const WhatsNewCard = (p: P & { onOpen?: () => void }) => <VersionSettings {...p} />;
