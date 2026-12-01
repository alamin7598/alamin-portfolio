import { useEffect, useState } from 'react';
import { isAdminLang, type AdminLang } from '../i18n';

/**
 * This browser's dashboard preferences, kept in the 'admin-prefs' localStorage JSON (the sign-in screen reads the
 * language from it too): language, text size, light / dark / same as the device, and the folded sidebar.
 */
export type TextSize = 'm' | 'l' | 'xl';
export type ThemeChoice = 'light' | 'dark' | 'system';
export type Prefs = { lang: AdminLang; size: TextSize; theme: ThemeChoice; collapsed: boolean; autoSave: boolean };

export const PREFS_KEY = 'admin-prefs';
export const TEXT_SIZES: { id: TextSize; label: string; px: string; cls: string }[] = [
  { id: 'm', label: 'Normal', px: '16px', cls: 'text-sm' },
  { id: 'l', label: 'Large', px: '17.5px', cls: 'text-base' },
  { id: 'xl', label: 'Extra large', px: '19px', cls: 'text-lg' },
];
export const THEMES: { id: ThemeChoice; label: string }[] = [
  { id: 'light', label: 'Light' }, { id: 'dark', label: 'Dark' }, { id: 'system', label: 'Same as device' },
];

export const readPrefsRaw = (): Record<string, unknown> => {
  try { const v = JSON.parse(localStorage.getItem(PREFS_KEY) || '{}'); return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; }
  catch { return {}; }
};
export const loadPrefs = (): Prefs => {
  const p = readPrefsRaw();
  return {
    lang: isAdminLang(p.lang) ? p.lang : 'en',
    size: p.size === 'l' || p.size === 'xl' ? p.size : 'm',
    // Older saves stored only 'light' or 'dark'; nothing saved yet → light (the dashboard's look so far).
    theme: p.theme === 'dark' || p.theme === 'system' ? p.theme : 'light',
    collapsed: p.collapsed === true,
    autoSave: p.autoSave !== false,
  };
};
/** Saves the given fields, keeping anything else stored there. */
export const savePrefs = (patch: Partial<Prefs>) => {
  try { localStorage.setItem(PREFS_KEY, JSON.stringify({ ...readPrefsRaw(), ...patch })); } catch { /* private mode: this visit only */ }
};

/** The device's light / dark setting, followed live while the dashboard is open. */
export const useSystemDark = () => {
  const mq = () => (typeof window !== 'undefined' && window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null);
  const [dark, setDark] = useState(() => !!mq()?.matches);
  useEffect(() => {
    const m = mq();
    if (!m) return;
    const on = () => setDark(m.matches);
    m.addEventListener('change', on);
    return () => m.removeEventListener('change', on);
  }, []);
  return dark;
};
