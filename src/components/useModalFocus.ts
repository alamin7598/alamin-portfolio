import { useEffect, type RefObject } from 'react';

/**
 * A modal (service finder, project details, photo viewer) while it is open: focus moves into it and Tab stays inside,
 * Escape closes it (when onClose is given), the page behind does not scroll, and focus returns to where it was.
 */
export const useModalFocus = (ref: RefObject<HTMLElement | null>, open: boolean, onClose?: () => void, lockScroll = true) => {
  useEffect(() => {
    if (!open) return;
    const before = document.activeElement as HTMLElement | null;
    const list = () => [...(ref.current?.querySelectorAll<HTMLElement>('a[href], button:not([disabled]), input:not([disabled]), select, textarea, [tabindex]:not([tabindex="-1"])') || [])].filter(el => el.offsetParent !== null);
    const t = window.setTimeout(() => (list()[0] || ref.current)?.focus({ preventScroll: true }), 30);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && onClose) { e.stopPropagation(); onClose(); return; }
      if (e.key !== 'Tab') return;
      const els = list();
      if (!els.length) return;
      const first = els[0], last = els[els.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    };
    document.addEventListener('keydown', onKey);
    const overflow = document.body.style.overflow;
    if (lockScroll) document.body.style.overflow = 'hidden';
    return () => { window.clearTimeout(t); document.removeEventListener('keydown', onKey); if (lockScroll) document.body.style.overflow = overflow; before?.focus?.({ preventScroll: true }); };
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
};
