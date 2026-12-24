// Light / dark theme. public/theme.js applies the saved choice before the page draws (no white flash);
// this module keeps it in sync afterwards. No saved choice = follow the system setting.
import { useState } from 'react';

const KEY = 'kc_theme';
const media = window.matchMedia('(prefers-color-scheme: dark)');

function saved() {
  try { return localStorage.getItem(KEY) || 'system'; } catch { return 'system'; }
}

export function applyTheme(pref = saved()) {
  const dark = pref === 'dark' || (pref === 'system' && media.matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#0e100f' : '#fbd24c');
}

// Follow live system changes (e.g. phone switches to dark at night) while on "System".
media.addEventListener('change', () => { if (saved() === 'system') applyTheme('system'); });

export function useTheme() {
  const [pref, setPref] = useState(saved);
  const choose = (next) => {
    try {
      if (next === 'system') localStorage.removeItem(KEY);
      else localStorage.setItem(KEY, next);
    } catch { /* private mode: applies for this visit only */ }
    setPref(next);
    applyTheme(next);
  };
  return [pref, choose];
}
