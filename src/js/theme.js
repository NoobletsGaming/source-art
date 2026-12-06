import { createIcon, Moon, Sun } from './icons.js';

const storageKey = 'asset-browser-theme';
const themeColor = document.querySelector('meta[name="theme-color"]');
const siteHeader = document.querySelector('.site-header');

export function mountTheme(button) {
  const preference = window.matchMedia('(prefers-color-scheme: dark)');
  let chosenTheme;
  try {
    const savedTheme = localStorage.getItem(storageKey);
    if (savedTheme === 'light' || savedTheme === 'dark') chosenTheme = savedTheme;
  } catch {
    // The browser can deny storage; the control still works for this visit.
  }

  function render() {
    const theme = chosenTheme || (preference.matches ? 'dark' : 'light');
    if (chosenTheme) document.documentElement.dataset.theme = chosenTheme;
    else delete document.documentElement.dataset.theme;
    const headerColor = siteHeader && getComputedStyle(siteHeader).backgroundColor;
    if (headerColor) themeColor?.setAttribute('content', headerColor);
    const label = `Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`;
    button.setAttribute('aria-label', label);
    button.title = label;
    button.replaceChildren(createIcon(theme === 'dark' ? Sun : Moon, 'site-header__theme-icon'));
  }

  button.addEventListener('click', () => {
    const isDark = chosenTheme ? chosenTheme === 'dark' : preference.matches;
    chosenTheme = isDark ? 'light' : 'dark';
    try {
      localStorage.setItem(storageKey, chosenTheme);
    } catch {
      // Keep the chosen theme in memory when storage is unavailable.
    }
    render();
  });
  preference.addEventListener('change', render);
  render();
}
