import React, { useEffect, useRef, useState } from 'react';

/**
 * The website's small menus under a round button (language, theme, text size, call menu) — the same behaviour as the
 * dashboard's (src/admin/shell/HoverMenu.tsx): opens when the mouse rests on the button, on a tap, or with
 * Enter / Space / ↓; closes when the mouse leaves (after a short pause), on an outside tap, or with Escape (focus goes
 * back to the button). Arrow keys, Home and End move between the items. Touch never relies on hover.
 */
export const HoverMenu = ({ id, label, button, buttonClassName, panelClassName, align = 'end', side = 'bottom', hover = true, children }: {
  id: string;
  label: string;
  button: React.ReactNode;
  buttonClassName: string;
  panelClassName: string;
  align?: 'end' | 'start';
  /** 'top' opens upwards (the footer's call menu). */
  side?: 'bottom' | 'top';
  /** false: opens on click / keyboard only. */
  hover?: boolean;
  children: (close: () => void) => React.ReactNode;
}) => {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Opened by hovering: the click that usually follows keeps it open instead of closing it again.
  const byHover = useRef(false);
  const focusFirst = useRef(false);
  const close = () => { setOpen(false); byHover.current = false; };
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);

  const items = () => [...(box.current?.querySelectorAll<HTMLElement>('[role="menu"] :is(a[href], button:not([disabled]))') || [])];
  useEffect(() => {
    if (!open) return;
    if (focusFirst.current) { focusFirst.current = false; (items().find(el => el.getAttribute('aria-checked') === 'true') || items()[0])?.focus(); }
    const onDown = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) close(); };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.stopPropagation(); close(); box.current?.querySelector<HTMLButtonElement>('button')?.focus(); }
    };
    document.addEventListener('pointerdown', onDown);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('pointerdown', onDown); document.removeEventListener('keydown', onKey); };
  }, [open]);

  const enter = (e: React.PointerEvent) => {
    if (!hover || e.pointerType !== 'mouse') return;
    if (timer.current) clearTimeout(timer.current);
    if (!open) byHover.current = true;
    setOpen(true);
  };
  const leave = (e: React.PointerEvent) => {
    if (!hover || e.pointerType !== 'mouse') return;
    timer.current = setTimeout(close, 180);
  };
  const onPanelKey = (e: React.KeyboardEvent) => {
    if (e.key === 'Tab') { close(); return; }
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp' && e.key !== 'Home' && e.key !== 'End') return;
    e.preventDefault();
    const list = items();
    const i = list.indexOf(document.activeElement as HTMLElement);
    const next = e.key === 'Home' ? 0 : e.key === 'End' ? list.length - 1 : (i + (e.key === 'ArrowDown' ? 1 : -1) + list.length) % list.length;
    list[next]?.focus();
  };

  return (
    <div ref={box} className="relative" onPointerEnter={enter} onPointerLeave={leave}>
      <button type="button" className={buttonClassName} aria-label={label} title={label} aria-haspopup="menu" aria-expanded={open} aria-controls={`${id}-panel`} data-testid={id}
        onClick={() => { if (byHover.current) { byHover.current = false; setOpen(true); } else setOpen(o => !o); }}
        onKeyDown={e => { if (e.key === 'ArrowDown' || ((e.key === 'Enter' || e.key === ' ') && !open)) { e.preventDefault(); focusFirst.current = true; byHover.current = false; setOpen(true); } }}>
        {button}
      </button>
      {open && (
        <div id={`${id}-panel`} className={`absolute z-[60] ${side === 'top' ? 'bottom-full pb-2' : 'top-full pt-2'} ${align === 'end' ? 'end-0' : 'start-0'}`} data-testid={`${id}-panel`} onKeyDown={onPanelKey}>
          <div role="menu" aria-label={label} className={panelClassName}>{children(close)}</div>
        </div>
      )}
    </div>
  );
};

/** One choice in a website menu: a check mark shows the current one (aria-checked). */
export const siteMenuItem = 'flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2 text-start text-sm font-semibold text-slate-700 outline-none transition-colors hover:bg-fuchsia-50 focus-visible:bg-fuchsia-50 aria-checked:text-fuchsia-700 dark:text-slate-200 dark:hover:bg-white/[0.07] dark:focus-visible:bg-white/[0.07] dark:aria-checked:text-fuchsia-300';
export const siteMenuPanel = 'min-w-48 rounded-2xl border border-slate-200 bg-white p-1.5 shadow-xl shadow-fuchsia-950/15 dark:border-white/10 dark:bg-[#12052e] dark:shadow-black/40';
