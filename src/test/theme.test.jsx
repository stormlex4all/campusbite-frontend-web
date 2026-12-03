import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi } from 'vitest';
import ThemeToggle from '../components/ThemeToggle';

const fakeSystem = (dark) =>
  vi.spyOn(window, 'matchMedia').mockImplementation(() => ({ matches: dark, addEventListener() {}, removeEventListener() {} }));

describe('theme toggle', () => {
  beforeEach(() => document.documentElement.removeAttribute('data-theme'));

  test('defaults to System and follows the device', () => {
    fakeSystem(true);
    render(<ThemeToggle />);
    expect(screen.getByRole('button', { name: 'System' })).toHaveAttribute('aria-pressed', 'true');
  });

  test('Dark and Light override the device and are remembered', async () => {
    fakeSystem(false);
    const user = userEvent.setup();
    const { unmount } = render(<ThemeToggle />);
    await user.click(screen.getByRole('button', { name: 'Dark' }));
    expect(document.documentElement.dataset.theme).toBe('dark');
    expect(localStorage.getItem('campusbite-theme')).toBe('dark');
    unmount();

    render(<ThemeToggle />); // a later visit starts from the saved choice
    expect(screen.getByRole('button', { name: 'Dark' })).toHaveAttribute('aria-pressed', 'true');
    await user.click(screen.getByRole('button', { name: 'Light' }));
    expect(document.documentElement.dataset.theme).toBe('light');
  });

  test('System resolves to the current device setting', async () => {
    fakeSystem(true);
    const user = userEvent.setup();
    render(<ThemeToggle />);
    await user.click(screen.getByRole('button', { name: 'Light' }));
    await user.click(screen.getByRole('button', { name: 'System' }));
    expect(document.documentElement.dataset.theme).toBe('dark');
    expect(localStorage.getItem('campusbite-theme')).toBe('system');
  });
});
