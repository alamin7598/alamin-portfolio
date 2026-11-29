import React, { useEffect, useRef } from 'react';

type P = { x: number; y: number; z: number; hue: number };

/**
 * Fixed full-page 3D background: a slowly rotating particle network (canvas, perspective projection,
 * mouse parallax) plus floating CSS-3D shapes that drift with scroll. Pointer-events none, paused when
 * the tab is hidden, disabled for prefers-reduced-motion.
 */
/** `hues`: the site look's main and second colour (Settings → Site look); default fuchsia and violet. */
export const Background3D = ({ dark, hues = [292, 265] }: { dark: boolean; hues?: [number, number] }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const shapesRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    // The links between points: halfway between the two colours (the shorter way round the colour wheel)
    const lineHue = Math.round((hues[1] + (((hues[0] - hues[1] + 540) % 360) - 180) / 2 + 360) % 360);

    let w = 0, h = 0, dpr = 1, raf = 0, running = true;
    let pts: P[] = [];
    const mouse = { x: 0, y: 0, tx: 0, ty: 0 };
    let scrollY = window.scrollY;

    const build = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = window.innerWidth; h = window.innerHeight;
      canvas.width = w * dpr; canvas.height = h * dpr;
      canvas.style.width = w + 'px'; canvas.style.height = h + 'px';
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const n = Math.max(36, Math.min(110, Math.round(w / 15)));
      pts = Array.from({ length: n }, () => ({
        x: (Math.random() - 0.5) * 1600,
        y: (Math.random() - 0.5) * 1000,
        z: (Math.random() - 0.5) * 1200,
        hue: Math.random() < 0.18 ? 42 : Math.random() < 0.5 ? hues[0] : hues[1], // amber / main colour / second colour
      }));
    };

    let angle = 0;
    const frame = () => {
      if (!running) return;
      ctx.clearRect(0, 0, w, h);
      mouse.x += (mouse.tx - mouse.x) * 0.04;
      mouse.y += (mouse.ty - mouse.y) * 0.04;
      angle += reduce ? 0 : 0.0016;
      const ay = angle + mouse.x * 0.35;
      const ax = mouse.y * 0.2 + Math.sin(angle * 0.7) * 0.08;
      const cy = Math.cos(ay), sy = Math.sin(ay), cx = Math.cos(ax), sx = Math.sin(ax);
      const fov = 900;
      const off = scrollY * 0.12;
      const proj = pts.map(p => {
        const x1 = p.x * cy - p.z * sy;
        const z1 = p.x * sy + p.z * cy;
        const y2 = p.y * cx - z1 * sx;
        const z2 = p.y * sx + z1 * cx;
        const s = fov / (fov + z2 + 500);
        return { sx: w / 2 + x1 * s, sy: h / 2 + y2 * s - (off % h) * 0.0, s, z: z2, hue: p.hue };
      });
      const maxD = Math.min(170, w / 7);
      const baseA = dark ? 1 : 0.55;
      for (let i = 0; i < proj.length; i++) {
        const a = proj[i];
        for (let j = i + 1; j < proj.length; j++) {
          const b = proj[j];
          const dx = a.sx - b.sx, dy = a.sy - b.sy;
          const d = Math.hypot(dx, dy);
          if (d < maxD) {
            ctx.strokeStyle = `hsla(${lineHue}, 90%, ${dark ? 70 : 45}%, ${(1 - d / maxD) * 0.22 * baseA})`;
            ctx.lineWidth = 0.7;
            ctx.beginPath(); ctx.moveTo(a.sx, a.sy); ctx.lineTo(b.sx, b.sy); ctx.stroke();
          }
        }
      }
      for (const p of proj) {
        const r = Math.max(0.6, p.s * 2.6);
        const al = Math.min(1, 0.25 + p.s * 0.6) * baseA;
        ctx.fillStyle = `hsla(${p.hue}, 95%, ${dark ? 72 : 50}%, ${al})`;
        ctx.shadowColor = `hsla(${p.hue}, 95%, 65%, ${0.6 * baseA})`;
        ctx.shadowBlur = 8;
        ctx.beginPath(); ctx.arc(p.sx, p.sy, r, 0, Math.PI * 2); ctx.fill();
      }
      ctx.shadowBlur = 0;
      raf = requestAnimationFrame(frame);
    };

    const onMove = (e: PointerEvent) => { mouse.tx = e.clientX / w - 0.5; mouse.ty = e.clientY / h - 0.5; };
    const onScroll = () => {
      scrollY = window.scrollY;
      shapesRef.current?.style.setProperty('--sy', String(scrollY));
    };
    const onVis = () => {
      if (reduce) return; // reduced motion: one still frame, never animated again
      running = !document.hidden;
      if (running) raf = requestAnimationFrame(frame); else cancelAnimationFrame(raf);
    };

    build();
    onScroll();
    if (reduce) { frame(); running = false; } else raf = requestAnimationFrame(frame);
    const onResize = () => { build(); if (reduce) frame(); }; // the still frame is redrawn at the new size
    window.addEventListener('resize', onResize);
    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('scroll', onScroll, { passive: true });
    document.addEventListener('visibilitychange', onVis);
    return () => {
      running = false; cancelAnimationFrame(raf);
      window.removeEventListener('resize', onResize);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('scroll', onScroll);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [dark, hues[0], hues[1]]); // eslint-disable-line react-hooks/exhaustive-deps

  const op = dark ? 1 : 0.55;
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 -z-10 overflow-hidden" style={{ opacity: op }}>
      <canvas ref={canvasRef} className="absolute inset-0" />
      <div ref={shapesRef} className="absolute inset-0" style={{ perspective: '1100px' } as React.CSSProperties}>
        {/* glass sphere */}
        <div className="bg3d-float absolute left-[6%] top-[18%] h-36 w-36 rounded-full" style={{ ['--p' as string]: '0.06', animationDuration: '9s', background: 'radial-gradient(circle at 30% 28%, rgba(255,255,255,.55), rgba(217,70,239,.35) 35%, rgba(88,28,135,.25) 70%, transparent 72%)', boxShadow: '0 30px 80px rgba(168,85,247,.35), inset -12px -16px 30px rgba(0,0,0,.35)' }} />
        {/* ring */}
        <div className="bg3d-float absolute right-[7%] top-[34%] h-44 w-44" style={{ ['--p' as string]: '0.1', animationDuration: '12s' }}>
          <div className="h-full w-full rounded-full" style={{ border: '14px solid rgba(251,191,36,.28)', boxShadow: '0 0 60px rgba(251,191,36,.25), inset 0 0 40px rgba(251,191,36,.18)', transform: 'rotateX(68deg)' }} />
        </div>
        {/* cube */}
        <div className="bg3d-float absolute left-[10%] top-[62%]" style={{ ['--p' as string]: '0.14', animationDuration: '14s' }}>
          <div className="bg3d-cube">
            {['front', 'back', 'right', 'left', 'top', 'bottom'].map(f => <span key={f} className={`bg3d-face bg3d-${f}`} />)}
          </div>
        </div>
        {/* small sphere */}
        <div className="bg3d-float absolute right-[14%] top-[72%] h-20 w-20 rounded-full" style={{ ['--p' as string]: '0.2', animationDuration: '8s', background: 'radial-gradient(circle at 30% 28%, rgba(255,255,255,.6), rgba(99,102,241,.4) 40%, rgba(30,27,75,.3) 75%, transparent 77%)', boxShadow: '0 20px 50px rgba(99,102,241,.35)' }} />
        {/* second ring */}
        <div className="bg3d-float absolute left-[42%] top-[8%] h-24 w-24" style={{ ['--p' as string]: '0.04', animationDuration: '11s' }}>
          <div className="h-full w-full rounded-full" style={{ border: '8px solid rgba(217,70,239,.3)', boxShadow: '0 0 40px rgba(217,70,239,.3)', transform: 'rotateY(70deg)' }} />
        </div>
      </div>
    </div>
  );
};
