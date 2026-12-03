import { useEffect, useState } from 'react';
import { THEME_CHOICES, applyTheme, getThemeChoice, setThemeChoice } from '../theme';

const LABELS = { light: 'Light', dark: 'Dark', system: 'System' };

/** Light / Dark / System switch for the header. "System" follows the device and updates live. */
export default function ThemeToggle() {
  const [choice, setChoice] = useState(getThemeChoice);

  useEffect(() => {
    if (choice !== 'system' || typeof window.matchMedia !== 'function') return undefined;
    const query = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = () => applyTheme('system');
    query.addEventListener('change', onChange);
    return () => query.removeEventListener('change', onChange);
  }, [choice]);

  const pick = (next) => {
    setChoice(next);
    setThemeChoice(next);
  };

  return (
    <div className="theme-toggle" role="group" aria-label="Colour theme">
      {THEME_CHOICES.map((c) => (
        <button key={c} type="button" aria-pressed={choice === c} onClick={() => pick(c)}>
          {LABELS[c]}
        </button>
      ))}
    </div>
  );
}
