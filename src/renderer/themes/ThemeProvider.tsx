import React, { createContext, useContext, useEffect, useState } from 'react';
import type { ThemeMode, WindowMode } from '@shared/types';

interface ThemeContextValue {
  theme: ThemeMode;
  resolvedTheme: 'light' | 'dark';
  accentColor: string;
  setTheme: (mode: ThemeMode) => Promise<void>;
  setAccentColor: (color: string) => Promise<void>;
}

const ThemeContext = createContext<ThemeContextValue>({
  theme: 'system',
  resolvedTheme: 'dark',
  accentColor: '#6366f1',
  setTheme: async () => {},
  setAccentColor: async () => {}
});

export const useTheme = (): ThemeContextValue => useContext(ThemeContext);

export const ThemeProvider: React.FC<{
  theme: ThemeMode;
  accentColor: string;
  windowMode: WindowMode;
  children: React.ReactNode;
}> = ({ theme, accentColor, windowMode, children }) => {
  const [osDark, setOsDark] = useState<boolean>(() =>
    window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? true
  );

  useEffect(() => {
    const mq = window.matchMedia?.('(prefers-color-scheme: dark)');
    if (!mq) return;
    const handler = (e: MediaQueryListEvent) => setOsDark(e.matches);
    mq.addEventListener('change', handler);
    return () => mq.removeEventListener('change', handler);
  }, []);

  const resolvedTheme: 'light' | 'dark' =
    windowMode !== 'normal' ? 'dark' : theme === 'system' ? (osDark ? 'dark' : 'light') : theme;

  useEffect(() => {
    const root = document.documentElement;
    root.dataset.theme = resolvedTheme;
    root.dataset.windowMode = windowMode;
    const effectiveAccent =
      windowMode === 'tor' ? '#a855f7' : windowMode === 'private' ? '#8b5cf6' : accentColor || '#6366f1';
    root.style.setProperty('--accent', effectiveAccent);
  }, [resolvedTheme, windowMode, accentColor]);

  const setTheme = async (next: ThemeMode) => {
    await window.masoomAPI.updateSettings({ appearance: { theme: next } });
  };

  const setAccentColor = async (color: string) => {
    await window.masoomAPI.updateSettings({ appearance: { accentColor: color } });
  };

  return (
    <ThemeContext.Provider value={{ theme, resolvedTheme, accentColor, setTheme, setAccentColor }}>
      {children}
    </ThemeContext.Provider>
  );
};
