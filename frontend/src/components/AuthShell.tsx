import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';

interface AuthShellProps {
  eyebrow: string;
  titleTop: string;
  titleAccent: string;
  subtitle: string;
  children: React.ReactNode;
}

export const AuthShell: React.FC<AuthShellProps> = ({
  eyebrow,
  titleTop,
  titleAccent,
  subtitle,
  children,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [pointer, setPointer] = useState({ x: 0, y: 0 });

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
      stars = Array.from({ length: 65 }, (_, n) => ({
        x: (((n * 371.19) % 997) / 997) * width,
        y: (((n * 193.57) % 991) / 991) * height,
        r: n % 9 === 0 ? 1.3 : 0.7,
        phase: n * 1.7,
      }));
      draw(0);
    };

    const draw = (t: number) => {
      ctx.clearRect(0, 0, width, height);
      for (const s of stars) {
        ctx.globalAlpha = 0.25 + (Math.sin(t * 0.0006 + s.phase) + 1) * 0.25;
        ctx.fillStyle = '#b3e0ed';
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
        ctx.fill();
      }
    };

    const tick = (t: number) => {
      if (!reduced && t - lastDraw > 60) {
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
    <div
      className="relative min-h-screen w-full overflow-hidden bg-[#050c11] text-[#e8dfd4] flex flex-col justify-between"
      onPointerMove={(e) => {
        if (e.pointerType !== 'mouse') return;
        setPointer({
          x: (e.clientX / window.innerWidth - 0.5) * 14,
          y: (e.clientY / window.innerHeight - 0.5) * 10,
        });
      }}
      onPointerLeave={() => setPointer({ x: 0, y: 0 })}
    >
      {/* Background: Full-Screen Animated Starfield, Planet, Corona & Floating Shuttle */}
      <div className="absolute inset-0 pointer-events-none overflow-hidden">
        <div
          className="absolute inset-0"
          style={{
            transform: `translate3d(${pointer.x * 0.45}px, ${pointer.y * 0.45}px, 0)`,
            transition: 'transform 1.2s cubic-bezier(.16,1,.3,1)',
          }}
        >
          <img
            src="/landing-pages/aura-2026-11-24/21afe430796bfb11e5afeb34.webp"
            alt=""
            className="tv-nebula-drift w-full h-full object-cover opacity-90"
          />
        </div>
        <div
          className="absolute inset-0"
          style={{
            transform: `translate3d(${pointer.x * -0.55}px, ${pointer.y * -0.55}px, 0)`,
            transition: 'transform 1.4s cubic-bezier(.16,1,.3,1)',
          }}
        >
          <img
            src="/landing-pages/aura-2026-11-24/128218fabc8ee95b5358b2e0.webp"
            alt=""
            className="tv-planet-drift w-full h-full object-cover opacity-75"
          />
        </div>
        <div
          className="tv-corona-breathe absolute left-0 right-0 bottom-[10%] h-[38%]"
          style={{
            background: 'radial-gradient(ellipse at 45% 75%, rgba(58, 213, 228, 0.18), transparent 65%)',
          }}
        />
        <img
          src="/landing-pages/aura-2026-11-24/2528765bbcadd305d0cd25be.webp"
          alt=""
          className="tv-shuttle-float hidden lg:block absolute left-[12%] bottom-[6%] w-[42%] max-w-[620px] object-contain opacity-85"
          style={{ filter: 'drop-shadow(0 18px 28px rgba(1,9,13,0.75))' }}
        />
        <div
          className="tv-scan-sweep absolute left-[4%] right-[4%] h-px pointer-events-none"
          style={{
            background: 'rgba(155, 206, 212, 0.28)',
            boxShadow: '0 0 16px rgba(147, 228, 228, 0.55)',
          }}
        />
        <div
          className="absolute inset-0"
          style={{
            background:
              'linear-gradient(90deg, rgba(2,8,11,0.68) 0%, rgba(3,8,11,0.32) 50%, rgba(2,8,11,0.72) 100%)',
          }}
        />
        <canvas ref={canvasRef} className="absolute inset-0 w-full h-full opacity-75" />
      </div>

      {/* Top Header */}
      <header className="relative z-10 px-4 sm:px-10 py-4 sm:py-5 flex items-center justify-between border-b border-[rgba(216,220,213,0.14)]">
        <Link to="/" className="flex items-center gap-2.5 tv-mono text-xs sm:text-sm tracking-[0.25em] sm:tracking-[0.35em] text-[#e8dfd4]">
          <svg
            viewBox="0 0 40 60"
            className="w-6 h-9 fill-none stroke-current"
            strokeWidth="1"
            aria-hidden="true"
          >
            <ellipse cx="20" cy="29" rx="15" ry="18" />
            <ellipse cx="20" cy="29" rx="11" ry="18" />
            <path d="M20 2v56M24 9v40M16 12v35" />
          </svg>
          <span>VAULTSPHERE</span>
        </Link>

        <div className="flex items-center gap-4">
          <Link
            to="/security"
            className="tv-mono text-[11px] uppercase text-[#9ca8ac] hover:text-white transition"
          >
            Security
          </Link>
          <Link
            to="/"
            className="tv-mono text-[11px] uppercase border border-[#c9ccc8]/70 rounded-full px-4 py-1.5 hover:bg-[#e8dfd4] hover:text-[#050c11] transition"
          >
            Home ↗
          </Link>
        </div>
      </header>

      {/* Main Full-Screen Edge-to-Edge 2-Column Content */}
      <main className="relative z-10 flex-1 w-full px-4 sm:px-12 lg:px-16 py-6 sm:py-8 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
        {/* Left: Orbital Relic + Editorial Security Copy */}
        <div className="lg:col-span-6 space-y-5 sm:space-y-7 relative">
          <div className="tv-signal-1 flex items-center gap-3 tv-mono text-[10px] sm:text-xs uppercase tracking-[0.24em] text-[#9cd9dc]">
            <span className="w-2 h-2 sm:w-2.5 sm:h-2.5 rounded-full bg-[#9cd9dc] shadow-[0_0_10px_#9cd9dc]" />
            <span>{eyebrow}</span>
          </div>

          <h1 className="tv-signal-2 text-4xl sm:text-6xl xl:text-7xl font-light tracking-[-0.03em] leading-[1.03] text-[#e8dfd4]">
            {titleTop}
            <br />
            <em className="font-serif italic text-[#a6b4b5] font-normal">{titleAccent}</em>
          </h1>

          <p className="tv-signal-3 text-base sm:text-lg text-[#95a3a7] max-w-xl leading-relaxed">
            {subtitle}
          </p>

          {/* Animated 3-Ring Orbital Scene */}
          <div className="hidden sm:flex items-center gap-10 pt-3 tv-signal-3">
            <div className="relative w-36 h-36 shrink-0" style={{ perspective: '600px' }}>
              <div className="tv-orbit-1 absolute inset-0 rounded-full border border-[#c6a67e]/35" />
              <div className="tv-orbit-2 absolute inset-2.5 rounded-full border border-dashed border-[#9cd9dc]/40" />
              <div
                className="absolute inset-6 rounded-full"
                style={{
                  background: 'radial-gradient(circle at 30% 25%, #31444d99, #030a12 75%)',
                  boxShadow: '-6px -6px 30px rgba(89,153,161,0.22)',
                }}
              />
            </div>

            <dl className="grid grid-cols-2 gap-x-8 gap-y-3 tv-mono text-xs uppercase tracking-[0.14em]">
              <div>
                <dt className="text-[#819096]">Hashing</dt>
                <dd className="text-[#e8dfd4] mt-0.5">Argon2id</dd>
              </div>
              <div>
                <dt className="text-[#819096]">Gates</dt>
                <dd className="text-[#9cd9dc] mt-0.5">G1 – G5 Active</dd>
              </div>
              <div>
                <dt className="text-[#819096]">Sessions</dt>
                <dd className="text-[#e8dfd4] mt-0.5">HttpOnly + Regenerate</dd>
              </div>
              <div>
                <dt className="text-[#819096]">Audit</dt>
                <dd className="text-[#e8dfd4] mt-0.5">SHA-256 Chained</dd>
              </div>
            </dl>
          </div>
        </div>

        {/* Right: Bigger Sharp Architectural Scan-Panel Form */}
        <div className="lg:col-span-6 flex justify-center lg:justify-end">
          <div className="tv-scan-panel tv-signal-2 w-full max-w-xl p-6 sm:p-12">{children}</div>
        </div>
      </main>

      {/* Bottom Coordinates Footer */}
      <footer className="relative z-10 px-6 sm:px-10 py-4 border-t border-[rgba(216,220,213,0.14)] flex flex-wrap items-center justify-between gap-4 tv-mono text-[10px] uppercase tracking-[0.18em] text-[#819096]">
        <span>VAULTSPHERE // ZERO-TRUST DOCUMENT PROTOCOL</span>
        <span>PRIVATE STORAGE · INSTANT REVOCATION · APPEND-ONLY LEDGER</span>
      </footer>
    </div>
  );
};
