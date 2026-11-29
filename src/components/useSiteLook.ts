import { useEffect, useState } from 'react';
import type { ThemeChoice } from '../../shared/siteLook';

/**
 * The site look's CSS (colours and background, shared/siteLook.ts lookCss) in a <style> tag while the public website
 * is on screen; removed again for the dashboard, which keeps its own colours. Nothing is added for the default look.
 */
export const useLookStyle = (css: string, enabled: boolean) => {
  useEffect(() => {
    if (!enabled || !css) return;
    const el = document.createElement('style');
    el.id = 'site-look';
    el.textContent = css;
    document.head.appendChild(el);
    return () => el.remove();
  }, [css, enabled]);
};

const THEME_KEY = 'site-theme';
/** The owner's default, remembered so a returning visitor does not see the other theme flash while the site loads. */
const DEFAULT_KEY = 'site-theme-default';
const read = (k: string): ThemeChoice | null => {
  try { const v = localStorage.getItem(k); return v === 'light' || v === 'dark' || v === 'system' ? v : null; } catch { return null; }
};
const darkQuery = () => (typeof window !== 'undefined' && window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null);

/**
 * Light / dark / same as the device. The visitor's own pick (header theme menu) wins; else the owner's default
 * (Settings → Site look → Theme for visitors).
 */
export const useSiteTheme = (ownerDefault: ThemeChoice, loaded: boolean) => {
  const [pick, setPick] = useState<ThemeChoice | null>(() => read(THEME_KEY));
  const [cached] = useState<ThemeChoice | null>(() => read(DEFAULT_KEY));
  const [sys, setSys] = useState(() => !!darkQuery()?.matches);
  useEffect(() => {
    const m = darkQuery();
    if (!m) return;
    const on = () => setSys(m.matches);
    m.addEventListener?.('change', on);
    return () => m.removeEventListener?.('change', on);
  }, []);
  useEffect(() => { if (loaded) try { localStorage.setItem(DEFAULT_KEY, ownerDefault); } catch { /* private mode */ } }, [loaded, ownerDefault]);
  const choice: ThemeChoice = pick ?? (loaded ? ownerDefault : cached ?? ownerDefault);
  const dark = choice === 'system' ? sys : choice === 'dark';
  const set = (c: ThemeChoice) => { setPick(c); try { localStorage.setItem(THEME_KEY, c); } catch { /* private mode */ } };
  return { choice, dark, set };
};

const SIZE_KEY = 'site-text-size';
/** Text size 0 small · 1 normal · 2 large, remembered for the visitor. */
export const useTextSize = () => {
  const [size, setSize] = useState(() => { try { const v = localStorage.getItem(SIZE_KEY); return v === '0' ? 0 : v === '2' ? 2 : 1; } catch { return 1; } });
  useEffect(() => {
    document.documentElement.style.setProperty('--fs-scale', String([0.9, 1, 1.12][size]));
    try { localStorage.setItem(SIZE_KEY, String(size)); } catch { /* private mode */ }
  }, [size]);
  return [size, setSize] as const;
};
