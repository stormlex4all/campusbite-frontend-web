// Colour theme: the visitor picks light, dark or system (follow the device). The choice is remembered
// in localStorage and applied as <html data-theme="light|dark">, which the CSS variables in
// styles/global.css key off. index.html runs the same logic before first paint to avoid a flash.
const KEY = 'campusbite-theme';
export const THEME_CHOICES = ['light', 'dark', 'system'];

const prefersDark = () => typeof window.matchMedia === 'function' && window.matchMedia('(prefers-color-scheme: dark)').matches;

export function getThemeChoice() {
  try {
    const saved = localStorage.getItem(KEY);
    return THEME_CHOICES.includes(saved) ? saved : 'system';
  } catch {
    return 'system';
  }
}

export function applyTheme(choice) {
  document.documentElement.dataset.theme = choice === 'system' ? (prefersDark() ? 'dark' : 'light') : choice;
}

export function setThemeChoice(choice) {
  try {
    localStorage.setItem(KEY, choice);
  } catch {
    /* private mode: the choice just lasts for this visit */
  }
  applyTheme(choice);
}
