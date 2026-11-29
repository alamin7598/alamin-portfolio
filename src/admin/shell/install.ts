import { useEffect, useState } from 'react';

/**
 * "Install app" (like the owner's other project): the browser offers to install a site that has a manifest by firing
 * `beforeinstallprompt`. src/main.tsx keeps that event (it can fire before the dashboard has loaded); the button shows
 * only while the browser can install, and never when the dashboard already runs as an installed app.
 * While the dashboard is open the page points at /admin.webmanifest, so the installed app opens the dashboard.
 */
type PromptEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }> };
declare global { interface Window { __installPrompt?: PromptEvent | null } }

const standalone = () => typeof window !== 'undefined' && (window.matchMedia?.('(display-mode: standalone)').matches || (navigator as any).standalone === true);

export const useInstallPrompt = () => {
  const [evt, setEvt] = useState<PromptEvent | null>(() => (standalone() ? null : window.__installPrompt || null));
  useEffect(() => {
    // The dashboard's own manifest while it is open (start page /#admin); the site's comes back on leaving.
    const link = document.querySelector<HTMLLinkElement>('link[rel="manifest"]');
    const before = link?.getAttribute('href') || '';
    if (link) link.setAttribute('href', '/admin.webmanifest');
    const onPrompt = (e: Event) => { e.preventDefault(); window.__installPrompt = e as PromptEvent; if (!standalone()) setEvt(e as PromptEvent); };
    const onInstalled = () => { window.__installPrompt = null; setEvt(null); };
    window.addEventListener('beforeinstallprompt', onPrompt);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onPrompt);
      window.removeEventListener('appinstalled', onInstalled);
      if (link && before) link.setAttribute('href', before);
    };
  }, []);
  const install = async () => {
    if (!evt) return;
    try { await evt.prompt(); const r = await evt.userChoice; if (r.outcome === 'accepted') { window.__installPrompt = null; setEvt(null); } }
    catch { /* the browser refused (already shown once): keep the button for the next try */ }
  };
  return { canInstall: !!evt, install };
};
