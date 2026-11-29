import React, { useEffect, useRef, useState } from 'react';

/**
 * A small menu under a round button (the owner's other project calls it HoverMenu): it opens when the mouse rests
 * on the button, on a tap, or with Enter / Space / ↓, and closes when the mouse leaves (after a short pause), on
 * an outside tap or click, or with Escape. Arrow keys move between the items. Touch never relies on hover.
 */
export const HoverMenu = ({ id, label, button, buttonClassName, panelClassName, align = 'end', hover = true, onOpen, children }: {
  id: string;
  label: string;
  /** The button's content (icon, badge). */
  button: React.ReactNode;
  buttonClassName: string;
  panelClassName: string;
  align?: 'end' | 'start';
  /** false: opens on click / keyboard only (the bell and the account menu, like the owner's other project). */
  hover?: boolean;
  /** Called each time the menu opens (the bell reloads its list). */
  onOpen?: () => void;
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

  const onOpenRef = useRef(onOpen); onOpenRef.current = onOpen;
  useEffect(() => { if (open) onOpenRef.current?.(); }, [open]);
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
        <div id={`${id}-panel`} className={`absolute top-full z-50 pt-2 ${align === 'end' ? 'end-0' : 'start-0'}`} data-testid={`${id}-panel`} onKeyDown={onPanelKey}>
          <div role="menu" aria-label={label} className={panelClassName}>{children(close)}</div>
        </div>
      )}
    </div>
  );
};

/** One choice in a HoverMenu (language, text size, theme): a check mark shows the current one. */
export const menuItemCls = 'flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2 text-start text-sm font-semibold text-a-ink outline-none transition-colors hover:bg-a-hover focus-visible:bg-a-hover aria-checked:text-fuchsia-600';
export const menuPanelCls = 'min-w-48 rounded-2xl border border-a-line bg-a-surface-2 p-1.5 text-a-ink shadow-xl shadow-[#1b0b3a]/10';
