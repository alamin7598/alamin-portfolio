import { useEffect } from 'react';
import { isGaId } from '../../shared/legal';
import { isTrackingId, type Tracking } from '../../shared/promotions';

declare global {
  interface Window {
    dataLayer?: unknown[]; gtag?: (...a: unknown[]) => void; fbq?: any; _fbq?: any; clarity?: any;
    [k: `ga-disable-${string}`]: boolean;
  }
  interface Navigator { globalPrivacyControl?: boolean }
}

/** Never count the dashboard or private document links (their address holds a secret). */
const inAdmin = () => window.location.hash.startsWith('#admin') || window.location.pathname.startsWith('/i/');
/** "Do not sell or share my data" (Global Privacy Control): no ad trackers (Meta Pixel, Google Ads) for this visitor. */
const noAds = () => navigator.globalPrivacyControl === true;

const addScript = (src: string, key: string) => {
  if (document.querySelector(`script[data-tag="${key}"]`)) return;
  const s = document.createElement('script');
  s.async = true; s.src = src; s.dataset.tag = key;
  document.head.appendChild(s);
};
const gtagInit = () => {
  window.dataLayer = window.dataLayer || [];
  if (!window.gtag) { window.gtag = function gtag() { window.dataLayer!.push(arguments); }; window.gtag('js', new Date()); }
};

/**
 * Google Analytics 4, switched on by a measurement ID in the dashboard (Settings → Integrations → Tracking).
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
      gtagInit();
      window.gtag!('config', id);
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

/**
 * The other tags from Settings → Integrations → Tracking, with the same rules as Google Analytics: public pages only
 * (never the dashboard or a client's invoice link; a test copy gets no IDs from the server), loaded once, after the
 * page is shown. Ad trackers (Meta Pixel, Google Ads) are skipped for visitors whose browser sends Global Privacy Control.
 */
export const useSiteTracking = (tracking?: Partial<Tracking>) => {
  const key = JSON.stringify(tracking || {});
  useEffect(() => {
    const tr = tracking || {};
    const ok = (k: keyof Tracking) => isTrackingId(k, tr[k]) ? String(tr[k]).trim() : '';
    const load = () => {
      if (inAdmin()) return;
      const gtm = ok('gtm');
      if (gtm && !document.querySelector(`script[data-tag="gtm"]`)) {
        window.dataLayer = window.dataLayer || [];
        window.dataLayer.push({ 'gtm.start': Date.now(), event: 'gtm.js' });
        addScript(`https://www.googletagmanager.com/gtm.js?id=${encodeURIComponent(gtm)}`, 'gtm');
      }
      const clarity = ok('clarity');
      if (clarity && !window.clarity) {
        window.clarity = function clarity() { (window.clarity.q = window.clarity.q || []).push(arguments); };
        addScript(`https://www.clarity.ms/tag/${encodeURIComponent(clarity)}`, 'clarity');
      }
      if (noAds()) return;
      const pixel = ok('metaPixel');
      if (pixel && !window.fbq) {
        const f: any = function fbq() { f.callMethod ? f.callMethod.apply(f, arguments) : f.queue.push(arguments); };
        f.push = f; f.loaded = true; f.version = '2.0'; f.queue = [];
        window.fbq = f; window._fbq = f;
        addScript('https://connect.facebook.net/en_US/fbevents.js', 'fbq');
        window.fbq('init', pixel);
        window.fbq('track', 'PageView');
      }
      const ads = ok('googleAds');
      if (ads && !document.querySelector(`script[data-tag="ads"]`)) {
        gtagInit();
        window.gtag!('config', ads);
        addScript(`https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(ads)}`, 'ads');
      }
    };
    load();
    window.addEventListener('hashchange', load);
    return () => window.removeEventListener('hashchange', load);
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
};

let conversionCfg: Partial<Tracking> = {};
/** Remembered by App, so the booking and lead forms can report a conversion without knowing the settings. */
export const setConversionTracking = (t?: Partial<Tracking>) => { conversionCfg = t || {}; };
/** A booking or free-guide request: told to every tracker that is loaded (nothing happens when none is). */
export const trackConversion = (kind: 'booking' | 'lead') => {
  try {
    if (inAdmin()) return;
    window.dataLayer?.push({ event: kind === 'booking' ? 'booking_made' : 'lead_made' });
    if (window.gtag) window.gtag('event', kind === 'booking' ? 'book_appointment' : 'generate_lead');
    if (window.fbq) window.fbq('track', kind === 'booking' ? 'Schedule' : 'Lead');
    const ads = isTrackingId('googleAds', conversionCfg.googleAds) ? conversionCfg.googleAds!.trim() : '';
    const label = isTrackingId('googleAdsLabel', conversionCfg.googleAdsLabel) ? conversionCfg.googleAdsLabel!.trim() : '';
    if (kind === 'booking' && ads && label && window.gtag && !noAds()) window.gtag('event', 'conversion', { send_to: `${ads}/${label}` });
  } catch { /* tracking must never break the page */ }
};
