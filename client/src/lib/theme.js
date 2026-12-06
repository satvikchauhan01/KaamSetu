// Theme logic without React, so it can be unit-tested (R7.5). The inline script in
// index.html applies the same rules before the first paint; keep the two in step.

export const THEME_KEY = 'ks_theme';
export const THEME_PREFERENCES = ['light', 'dark', 'system'];
export const THEME_COLORS = { light: '#ffffff', dark: '#0b0a14' };

// Anything unknown (nothing saved yet, an old value, storage blocked) means "system".
export const parsePreference = (value) => (THEME_PREFERENCES.includes(value) ? value : 'system');

export const resolveTheme = (preference, systemDark) =>
  (preference === 'system' ? (systemDark ? 'dark' : 'light') : preference);

// The header toggle flips what the user sees, whatever the preference was.
export const toggledPreference = (resolved) => (resolved === 'dark' ? 'light' : 'dark');
