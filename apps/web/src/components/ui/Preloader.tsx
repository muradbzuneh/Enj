import React, { useEffect, useState } from 'react';

interface PreloaderProps {
  onComplete?: () => void;
}

const SPLASH_KEY = 'enj_splash_done';

export const Preloader: React.FC<PreloaderProps> = ({ onComplete }) => {
  const [phase, setPhase] = useState<'logo' | 'done'>(() => {
    try {
      return sessionStorage.getItem(SPLASH_KEY) === '1' ? 'done' : 'logo';
    } catch {
      return 'logo';
    }
  });

  useEffect(() => {
    if (phase === 'done') {
      onComplete?.();
      return;
    }

    const timer = setTimeout(() => {
      try {
        sessionStorage.setItem(SPLASH_KEY, '1');
      } catch {}
      setPhase('done');
      onComplete?.();
    }, 350);

    return () => clearTimeout(timer);
  }, [phase, onComplete]);

  if (phase === 'done') return null;

  return (
    <div className="fixed inset-0 z-[100] flex flex-col items-center justify-center transition-opacity duration-300 overflow-hidden"
      style={{
        background: 'linear-gradient(135deg, #FF3366 0%, #FF6B6B 35%, #FFAA00 70%, #FF3366 100%)',
      }}
    >
      {/* Animated background circles */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <div className="absolute -top-1/4 -left-1/4 w-[600px] h-[600px] rounded-full bg-white/5 animate-pulse" style={{ animationDuration: '3s' }} />
        <div className="absolute -bottom-1/4 -right-1/4 w-[500px] h-[500px] rounded-full bg-white/5 animate-pulse" style={{ animationDuration: '4s', animationDelay: '1s' }} />
      </div>

      {/* Logo */}
      <div className="relative z-10 scale-100 opacity-100">
        <div className="flex items-center gap-1">
          <span className="text-6xl sm:text-7xl font-black text-white drop-shadow-2xl tracking-tighter" style={{ fontFamily: "'Inter', 'SF Pro Display', system-ui, sans-serif", textShadow: '0 4px 30px rgba(0,0,0,0.2)' }}>
            Enj
          </span>
          <span className="text-4xl sm:text-5xl font-black text-white/90" style={{ fontFamily: "'Inter', 'SF Pro Display', system-ui, sans-serif" }}>.</span>
        </div>
        <div className="mt-2 text-center">
          <span className="text-xs sm:text-sm font-medium text-white/70 tracking-[0.3em] uppercase">
            Social Platform
          </span>
        </div>
      </div>

      {/* Footer */}
      <div className="absolute bottom-6 z-10">
        <p className="text-[10px] text-white/40 font-medium tracking-wider">
          &copy; {new Date().getFullYear()} ENJ
        </p>
      </div>
    </div>
  );
};
