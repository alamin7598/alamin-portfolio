import { useEffect } from 'react';
import { isGaId } from '../../shared/legal';

declare global { interface Window { dataLayer?: unknown[]; gtag?: (...a: unknown[]) => void; [k: `ga-disable-${string}`]: boolean } }

/** Never count the dashboard or private document links (their address holds a secret). */
const inAdmin = () => window.location.hash.startsWith('#admin') || window.location.pathname.startsWith('/i/');

/**
 * Google Analytics 4, switched on by a measurement ID in the dashboard (Hero & contact → Visitor statistics).
 * Works the same on every host. Never loads in the private dashboard, and stops counting if the owner
 * opens the dashboard in the same tab.
 */
export const useGoogleAnalytics = (gaId?: string) => {
  useEffect(() => {
    const id = (gaId || '').trim();
    if (!isGaId(id)) return;
    const flag = `ga-disable-${id}` as const;
    const load = () => {
      if (inAdmin() || document.querySelector(`script[data-ga="${id}"]`)) return;
      window.dataLayer = window.dataLayer || [];
      window.gtag = function gtag() { window.dataLayer!.push(arguments); };
      window.gtag('js', new Date());
      window.gtag('config', id);
      const s = document.createElement('script');
      s.async = true;
      s.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(id)}`;
      s.dataset.ga = id;
      document.head.appendChild(s);
    };
    // Opened at #admin and then back to the site in the same tab: start counting from there.
    const sync = () => { window[flag] = inAdmin(); load(); };
    sync();
    window.addEventListener('hashchange', sync);
    return () => window.removeEventListener('hashchange', sync);
  }, [gaId]);
};
