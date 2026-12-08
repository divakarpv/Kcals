const THEME_KEY = 'ct_theme_pref';

export function getThemePreference() {
  try {
    const val = localStorage.getItem(THEME_KEY);
    return val === 'dark' ? 'dark' : 'light';
  } catch {
    return 'light';
  }
}

export function resolveEffectiveTheme(pref = getThemePreference()) {
  if (pref === 'dark') return 'dark';
  return 'light';
}

export function prefersReducedMotion() {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function applyThemePreference(pref) {
  const cleanPref = pref === 'dark' ? 'dark' : 'light';
  try {
    localStorage.setItem(THEME_KEY, cleanPref);
  } catch {
    // Ignore storage errors
  }
  const effective = resolveEffectiveTheme(cleanPref);
  if (typeof document !== 'undefined') {
    document.documentElement.dataset.theme = effective;
    document.documentElement.style.colorScheme = effective;
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) metaTheme.setAttribute('content', effective === 'light' ? '#E8F4E9' : '#131B16');
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('ck-theme-change', { detail: { pref: cleanPref, effective } }));
  }
  return { pref: cleanPref, effective };
}
