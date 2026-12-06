const storageKey = 'asset-browser-theme';

/** @typedef {'light' | 'dark'} Theme */

/** @returns {Theme | null} */
export function readThemePreference() {
  try {
    const savedTheme = localStorage.getItem(storageKey);
    if (savedTheme === 'light' || savedTheme === 'dark') return savedTheme;
  } catch {
    // The browser can deny storage; the control still works for this visit.
  }
  return null;
}

/** @param {Theme} theme */
export function persistThemePreference(theme) {
  try {
    localStorage.setItem(storageKey, theme);
  } catch {
    // Keep the chosen theme in React state when storage is unavailable.
  }
}
