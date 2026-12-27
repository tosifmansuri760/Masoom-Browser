import React, { createContext, useContext, useEffect, useState } from 'react';
import type { ThemeMode, ThemePreset, WindowMode } from '@shared/types';

interface ThemeContextValue {
  theme: ThemeMode;
  preset: ThemePreset;
  resolvedTheme: 'light' | 'dark';
  accentColor: string;
  setTheme: (mode: ThemeMode) => Promise<void>;
  setAccentColor: (color: string) => Promise<void>;
}

const ThemeContext = createContext<ThemeContextValue>({
  theme: 'dark',
  preset: 'matte-graphite',
  resolvedTheme: 'dark',
  accentColor: '#9ca3af',
  setTheme: async () => {},
  setAccentColor: async () => {}
});

export const useTheme = (): ThemeContextValue => useContext(ThemeContext);

export const ThemeProvider: React.FC<{
  theme: ThemeMode;
  preset: ThemePreset;
  accentColor: string;
  windowMode: WindowMode;
  children: React.ReactNode;
}> = ({ theme, preset, accentColor, windowMode, children }) => {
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
    windowMode !== 'normal'
      ? 'dark'
      : preset === 'crisp-light'
        ? 'light'
        : theme === 'system'
          ? osDark
            ? 'dark'
            : 'light'
          : theme;

  const effectivePreset: ThemePreset =
    windowMode !== 'normal'
      ? 'matte-graphite'
      : resolvedTheme === 'light'
        ? 'crisp-light'
        : preset === 'crisp-light'
          ? 'matte-graphite'
          : preset || 'matte-graphite';

  useEffect(() => {
    const root = document.documentElement;
    root.dataset.theme = resolvedTheme;
    root.dataset.preset = effectivePreset;
    root.dataset.windowMode = windowMode;
    const effectiveAccent = windowMode === 'private' ? '#8b5cf6' : accentColor || '#9ca3af';
    root.style.setProperty('--accent', effectiveAccent);
  }, [resolvedTheme, effectivePreset, windowMode, accentColor]);

  const setTheme = async (next: ThemeMode) => {
    await window.masoomAPI.updateSettings({
      appearance: {
        theme: next,
        themePreset: next === 'light' ? 'crisp-light' : 'matte-graphite'
      }
    });
  };

  const setAccentColor = async (color: string) => {
    await window.masoomAPI.updateSettings({ appearance: { accentColor: color } });
  };

  return (
    <ThemeContext.Provider value={{ theme, preset: effectivePreset, resolvedTheme, accentColor, setTheme, setAccentColor }}>
      {children}
    </ThemeContext.Provider>
  );
};
