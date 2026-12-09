import { useEffect, useRef, useState } from 'react';

interface TopNavProps {
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
}

/** Unified masthead: identical markup, classes and measures to every static page in assets/eco/. */
export function TopNav({ theme, onToggleTheme }: TopNavProps) {
  const detailsRef = useRef<HTMLDetailsElement>(null);
  const [isMobile, setIsMobile] = useState(() =>
    typeof window !== 'undefined' ? window.matchMedia('(max-width: 820px)').matches : false,
  );

  useEffect(() => {
    const mq = window.matchMedia('(max-width: 820px)');
    const sync = () => {
      setIsMobile(mq.matches);
      if (detailsRef.current) detailsRef.current.open = !mq.matches;
    };
    sync();
    mq.addEventListener('change', sync);
    const onOutside = (e: MouseEvent) => {
      if (mq.matches && detailsRef.current && !detailsRef.current.contains(e.target as Node)) {
        detailsRef.current.open = false;
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && mq.matches && detailsRef.current?.open) {
        detailsRef.current.open = false;
        detailsRef.current.querySelector('summary')?.focus();
      }
    };
    document.addEventListener('click', onOutside);
    document.addEventListener('keydown', onKey);
    return () => {
      mq.removeEventListener('change', sync);
      document.removeEventListener('click', onOutside);
      document.removeEventListener('keydown', onKey);
    };
  }, []);

  return (
    <header className="eco-masthead">
      <a className="eco-lockup" href="/" aria-label="Thomas Gorisse home">
        <img src="/assets/avatar.webp" width={28} height={28} alt="" />
        <span className="eco-title">Thomas Gorisse</span>
      </a>
      <div className="eco-tools">
        <details ref={detailsRef} className="eco-switcher" open={!isMobile}>
          <summary>
            Products <span aria-hidden="true">▾</span>
          </summary>
          <nav aria-label="Products">
            <a href="https://sceneview.dev/">SceneView</a>
            <a href="/arcamera/">3D AR Viewer</a>
            <a href="/willitfit/">Will It Fit</a>
            <a href="https://sceneview.dev/shopify/">SceneView 3D for Shopify</a>
          </nav>
        </details>
        <button
          className="eco-theme"
          type="button"
          onClick={onToggleTheme}
          aria-pressed={theme === 'dark'}
          aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
        >
          {theme === 'dark' ? (
            <svg viewBox="0 0 24 24" width={18} height={18} fill="none" stroke="currentColor" strokeWidth={1.6} aria-hidden="true">
              <circle cx={12} cy={12} r={4} />
              <path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5" />
            </svg>
          ) : (
            <svg viewBox="0 0 24 24" width={18} height={18} fill="none" stroke="currentColor" strokeWidth={1.6} aria-hidden="true">
              <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
            </svg>
          )}
        </button>
      </div>
    </header>
  );
}
