import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { THEME_COLORS, THEME_KEY, parsePreference, resolveTheme, toggledPreference } from '../lib/theme.js';

const ThemeContext = createContext(null);
const darkQuery = () => window.matchMedia('(prefers-color-scheme: dark)');

function readPreference() {
  try {
    return parsePreference(localStorage.getItem(THEME_KEY));
  } catch {
    return 'system';
  }
}

function apply(resolved, animate) {
  const root = document.documentElement;
  if (animate) {
    root.classList.add('theme-transition');
    window.setTimeout(() => root.classList.remove('theme-transition'), 320);
  }
  root.classList.toggle('dark', resolved === 'dark');
  root.style.colorScheme = resolved;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', THEME_COLORS[resolved]);
}

// Light, dark or "follow the device". The choice is a display setting kept on this
// device only; it is not personal data and never leaves the browser.
export function ThemeProvider({ children }) {
  const [preference, setPreference] = useState(readPreference);
  const [systemDark, setSystemDark] = useState(() => darkQuery().matches);
  const resolved = resolveTheme(preference, systemDark);
  const firstRun = useRef(true);

  useEffect(() => {
    const query = darkQuery();
    const onChange = (e) => setSystemDark(e.matches);
    query.addEventListener('change', onChange);
    return () => query.removeEventListener('change', onChange);
  }, []);

  // Another tab changed the theme: follow it.
  useEffect(() => {
    const onStorage = (e) => { if (e.key === THEME_KEY) setPreference(parsePreference(e.newValue)); };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  useEffect(() => {
    apply(resolved, !firstRun.current);
    firstRun.current = false;
  }, [resolved]);

  const choose = useCallback((value) => {
    const next = parsePreference(value);
    setPreference(next);
    try { localStorage.setItem(THEME_KEY, next); } catch { /* private mode: keep it for this visit */ }
  }, []);

  const value = useMemo(() => ({
    preference,
    resolved,
    choose,
    toggle: () => choose(toggledPreference(resolved)),
  }), [preference, resolved, choose]);

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme must be used inside ThemeProvider');
  return ctx;
}
