import React, { useState } from 'react';
import { CHANGELOG, type ChangeKind } from '../../shared/changelog';
import { Card, PageHead, Pill } from './ui';
import { useT } from './i18n';

/** Dashboard → What's new: every update of the site, newest first (shared/changelog.ts). */
export const SEEN_KEY = 'admin-seen-version';

const KIND: Record<ChangeKind, { label: string; tone: 'green' | 'amber' | 'red' }> = {
  feature: { label: 'New feature', tone: 'green' }, improved: { label: 'Improved', tone: 'amber' }, fix: { label: 'Fixed', tone: 'red' },
};

export const WhatsNewPage = () => {
  const t = useT();
  const [kind, setKind] = useState<ChangeKind | 'all'>('all');
  const list = CHANGELOG.filter(c => kind === 'all' || c.kind === kind);
  return (
    <>
      <PageHead title={t("What's new")} sub={t('Every update of this site, newest first.')} />
      <div className="mb-5 flex flex-wrap gap-1.5">
        {(['all', 'feature', 'improved', 'fix'] as const).map(k => (
          <button key={k} onClick={() => setKind(k)} className={`rounded-full px-3.5 py-1.5 text-sm font-semibold ${kind === k ? 'bg-a-hover text-a-ink' : 'text-a-muted hover:text-a-ink'}`}>{k === 'all' ? t('All') : t(KIND[k].label)}</button>
        ))}
      </div>
      <div className="space-y-4">
        {list.map(c => (
          <Card key={c.version} title={<span className="flex flex-wrap items-center gap-2"><span className="font-mono text-base text-fuchsia-600">v{c.version}</span>{c.title[t.lang]}</span>}
            hint={<span className="flex flex-wrap items-center gap-2"><Pill tone={KIND[c.kind].tone}>{t(KIND[c.kind].label)}</Pill>{new Date(`${c.date}T00:00:00Z`).toLocaleDateString(t.lang === 'bn' ? 'bn-BD' : t.lang === 'ar' ? 'ar-u-nu-latn' : 'en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })}{c.pr ? <a className="underline" href={`https://github.com/alaminbd7598/portfolio/pull/${c.pr}`} target="_blank" rel="noopener">#{c.pr}</a> : null}</span>}>
            <ul className="list-disc space-y-1.5 ps-5 text-[0.95rem] text-a-ink-2">{c.points[t.lang].map((x, i) => <li key={i}>{x}</li>)}</ul>
          </Card>
        ))}
      </div>
    </>
  );
};
