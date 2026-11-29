import React from 'react';
import { CURRENT_VERSION } from '../../shared/changelog';
import { whatsNewOf } from '../../shared/promotions';
import { getLang, tl } from '../i18n';

/**
 * "v0.6.0 · What's new" in the website footer, linking to the public version history (/whats-new, in the visitor's
 * language). Hidden when Settings → Version → Website is off.
 */
export const VersionBadge = ({ settings, className = '' }: { settings: { whatsNew?: unknown } | null | undefined; className?: string }) => {
  if (!whatsNewOf(settings as { whatsNew?: any }).website) return null;
  const l = getLang();
  return (
    <a href={l === 'en' ? '/whats-new' : `/whats-new?lang=${l}`} data-testid="footer-version"
      className={`inline-flex items-center gap-1.5 rounded-full border border-slate-300 px-2.5 py-0.5 text-xs font-semibold tabular-nums text-slate-500 transition-colors hover:border-fuchsia-400 hover:text-fuchsia-600 dark:border-white/15 dark:text-slate-400 dark:hover:text-fuchsia-300 ${className}`}>
      v{CURRENT_VERSION} · {tl("What's new", 'নতুন কী এসেছে', 'ما الجديد')}
    </a>
  );
};
