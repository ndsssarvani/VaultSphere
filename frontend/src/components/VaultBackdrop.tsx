import React, { useEffect, useRef } from 'react';

export const VaultBackdrop: React.FC = () => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let width = 0;
    let height = 0;
    let stars: Array<{ x: number; y: number; r: number; phase: number }> = [];
    let rafId = 0;
    let lastDraw = 0;

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = canvas.clientWidth;
      height = canvas.clientHeight;
      canvas.width = width * dpr;
      canvas.height = height * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      stars = Array.from({ length: 55 }, (_, n) => ({
        x: (((n * 371.19) % 997) / 997) * width,
        y: (((n * 193.57) % 991) / 991) * height,
        r: n % 9 === 0 ? 1.2 : 0.65,
        phase: n * 1.7,
      }));
      draw(0);
    };

    const draw = (t: number) => {
      ctx.clearRect(0, 0, width, height);
      for (const s of stars) {
        ctx.globalAlpha = 0.2 + (Math.sin(t * 0.0006 + s.phase) + 1) * 0.22;
        ctx.fillStyle = '#b3e0ed';
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
        ctx.fill();
      }
    };

    const tick = (t: number) => {
      if (!reduced && t - lastDraw > 70) {
        draw(t);
        lastDraw = t;
      }
      rafId = requestAnimationFrame(tick);
    };

    resize();
    window.addEventListener('resize', resize);
    if (!reduced) rafId = requestAnimationFrame(tick);

    return () => {
      window.removeEventListener('resize', resize);
      cancelAnimationFrame(rafId);
    };
  }, []);

  return (
    <div className="fixed inset-0 pointer-events-none overflow-hidden z-0">
      <img
        src="/landing-pages/aura-2026-11-24/21afe430796bfb11e5afeb34.webp"
        alt=""
        className="tv-nebula-drift w-full h-full object-cover opacity-35"
      />
      <img
        src="/landing-pages/aura-2026-11-24/128218fabc8ee95b5358b2e0.webp"
        alt=""
        className="tv-planet-drift absolute inset-0 w-full h-full object-cover opacity-30"
      />
      <div
        className="tv-corona-breathe absolute left-0 right-0 bottom-0 h-[42%]"
        style={{
          background:
            'radial-gradient(ellipse at 50% 100%, rgba(58, 213, 228, 0.16), transparent 68%)',
        }}
      />
      <div
        className="tv-scan-sweep absolute left-[3%] right-[3%] h-px"
        style={{
          background: 'rgba(155, 206, 212, 0.18)',
          boxShadow: '0 0 12px rgba(147, 228, 228, 0.35)',
        }}
      />
      <canvas ref={canvasRef} className="absolute inset-0 w-full h-full opacity-65" />
    </div>
  );
};
