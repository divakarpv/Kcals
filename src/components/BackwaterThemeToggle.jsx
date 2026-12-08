import { useState, useEffect, useRef } from 'react';
import {
  getThemePreference, resolveEffectiveTheme, applyThemePreference, prefersReducedMotion
} from '../data/theme';

export default function BackwaterThemeToggle({ compact = false }) {
  const [pref, setPref] = useState(getThemePreference);
  const [effective, setEffective] = useState(() => resolveEffectiveTheme(getThemePreference()));
  const [rippleKey, setRippleKey] = useState(0);
  const [animating, setAnimating] = useState(false);
  const timerRef = useRef(null);

  useEffect(() => {
    const sync = () => {
      const nextPref = getThemePreference();
      setPref(nextPref);
      setEffective(resolveEffectiveTheme(nextPref));
    };

    const media = window.matchMedia?.('(prefers-color-scheme: light)');
    const onSystemChange = () => {
      if (getThemePreference() === 'system') {
        applyThemePreference('system');
      }
    };

    window.addEventListener('ck-theme-change', sync);
    media?.addEventListener?.('change', onSystemChange);
    return () => {
      window.removeEventListener('ck-theme-change', sync);
      media?.removeEventListener?.('change', onSystemChange);
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  const handleToggle = () => {
    const nextEffective = effective === 'dark' ? 'light' : 'dark';
    const reduced = prefersReducedMotion();

    if (!reduced) {
      setRippleKey((k) => k + 1);
      setAnimating(true);
      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = setTimeout(() => setAnimating(false), 320);
    }

    const res = applyThemePreference(nextEffective);
    setPref(res.pref);
    setEffective(res.effective);
  };

  const isLight = effective === 'light';
  const nextLabel = isLight ? 'dark' : 'light';
  const modeNote = pref === 'system' ? 'system' : effective;

  return (
    <button
      type="button"
      onClick={handleToggle}
      className={`backwater-toggle ${isLight ? 'is-light' : 'is-dark'} ${animating ? 'is-animating' : ''} ${compact ? 'is-compact' : ''}`}
      aria-label={`Switch to ${nextLabel} theme (currently ${modeNote})`}
      aria-pressed={isLight}
      title={`Theme: ${effective} (${pref === 'system' ? 'System' : 'Manual'}). Tap to switch.`}
    >
      <svg
        viewBox="0 0 80 36"
        className="backwater-svg"
        aria-hidden="true"
      >
        <defs>
          <clipPath id="bw-sky-clip">
            <rect x="0" y="0" width="80" height="25.5" />
          </clipPath>
          <clipPath id="bw-pill-clip">
            <rect x="1" y="1" width="78" height="34" rx="17" />
          </clipPath>
        </defs>

        <g clipPath="url(#bw-pill-clip)">
          {/* Sky & Water backdrop */}
          <rect x="0" y="0" width="80" height="36" className="bw-sky" />
          <path d="M0 25 Q20 23.2 40 25 T80 24.8 L80 36 L0 36 Z" className="bw-water" />

          {/* Sun & Crescent Moon clipped above waterline so they rise/lower behind water */}
          <g clipPath="url(#bw-sky-clip)">
            {/* Sun */}
            <g className="bw-sun">
              <circle cx="57" cy="13.5" r="5.4" fill="#f59e0b" />
              <circle cx="57" cy="13.5" r="7.5" fill="none" stroke="#fbbf24" strokeWidth="1" strokeDasharray="2 2.4" opacity="0.7" />
            </g>

            {/* Crescent Moon */}
            <g className="bw-moon">
              <path
                d="M59.5 8.5 A5.5 5.5 0 1 0 64.5 16 A4.5 4.5 0 1 1 59.5 8.5 Z"
                fill="#e2e8f0"
              />
            </g>
          </g>

          {/* Single waterline */}
          <path
            d="M2 25.2 Q22 23.6 42 25.2 T78 25"
            fill="none"
            className="bw-waterline"
            strokeWidth="1.4"
            strokeLinecap="round"
          />

          {/* Soft green ripple triggered on toggle */}
          {rippleKey > 0 && (
            <ellipse
              key={rippleKey}
              cx="44"
              cy="28"
              rx="4"
              ry="1.8"
              fill="none"
              className={`bw-ripple ${animating ? 'play' : ''}`}
            />
          )}

          {/* Still Kerala coconut palm silhouette on left bank */}
          <g className="bw-palm" aria-hidden="true">
            <path
              d="M15 26 C16.5 21 17.8 16.5 19 12.5"
              fill="none"
              strokeWidth="2.1"
              strokeLinecap="round"
            />
            <path d="M19 12.5 C15.5 10.5 12 11.5 9.5 14" fill="none" strokeWidth="1.5" strokeLinecap="round" />
            <path d="M19 12.5 C16.5 9.2 13 8.4 10.5 9.8" fill="none" strokeWidth="1.5" strokeLinecap="round" />
            <path d="M19 12.5 C21.8 9.2 25.2 9.4 27.6 11.4" fill="none" strokeWidth="1.5" strokeLinecap="round" />
            <path d="M19 12.5 C22.8 11.5 25.8 13.4 27 16.2" fill="none" strokeWidth="1.5" strokeLinecap="round" />
            <path d="M19 12.5 C19.5 9 21 7.6 22.8 7.8" fill="none" strokeWidth="1.4" strokeLinecap="round" />
          </g>
        </g>
      </svg>
    </button>
  );
}
