import { useEffect, useRef } from 'react';
import { isAdminLang, translate, type AdminLang } from './i18n';

/**
 * Unsaved work outside the autosaved site content (an invoice or quotation being written, a blog post, billing
 * settings). An editor calls useLeaveGuard(dirty); the dashboard asks before switching pages, the editor's own
 * Back button asks too, and closing the tab shows the browser's warning.
 */
const guards = new Set<() => boolean>();
export const useLeaveGuard = (dirty: boolean) => {
  const ref = useRef(dirty);
  ref.current = dirty;
  useEffect(() => {
    const g = () => ref.current;
    guards.add(g);
    return () => { guards.delete(g); };
  }, []);
};
export const hasUnsaved = () => [...guards].some(g => g());
const lang = (): AdminLang => { const l = typeof document !== 'undefined' ? document.documentElement.lang : ''; return isAdminLang(l) ? l : 'en'; };
/** true when it is fine to leave: nothing unsaved, or the owner agreed to drop it. */
export const confirmLeave = (dirty = hasUnsaved()) =>
  !dirty || window.confirm(translate(lang(), 'You have unsaved changes on this page. Leave without saving them?'));

/** A one-time request from the "New" menu to the page it opens (e.g. open the empty post editor). */
export const setIntent = (name: string) => { try { sessionStorage.setItem('admin-intent', name); } catch { /* ignore */ } };
export const takeIntent = (name: string) => {
  try { if (sessionStorage.getItem('admin-intent') !== name) return false; sessionStorage.removeItem('admin-intent'); return true; } catch { return false; }
};
