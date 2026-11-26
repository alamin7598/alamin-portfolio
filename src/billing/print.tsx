import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';

/**
 * Prints one A4 document: it is rendered full size outside the app, everything else is hidden while the
 * browser's print dialog is open, and "Save as PDF" there gives the PDF. Works the same on every host.
 */
export const usePrint = () => {
  const [node, setNode] = useState<React.ReactNode>(null);
  useEffect(() => {
    if (!node) return;
    const html = document.documentElement;
    html.classList.add('ab-printing');
    const done = () => { html.classList.remove('ab-printing'); setNode(null); };
    window.addEventListener('afterprint', done, { once: true });
    const t = window.setTimeout(async () => {
      try { await (document as any).fonts?.ready; } catch { /* fonts are optional */ }
      window.print();
    }, 150);
    return () => { window.clearTimeout(t); window.removeEventListener('afterprint', done); html.classList.remove('ab-printing'); };
  }, [node]);
  const portal = node ? createPortal(<div className="ab-print-root">{node}</div>, document.body) : null;
  return { print: (n: React.ReactNode) => setNode(n), portal };
};
