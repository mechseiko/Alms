import React, { createContext, useContext, useMemo } from 'react';
import { useColorScheme } from 'react-native';
import type { ThemePreference } from '@/types/alms';

interface ThemeContextValue {
  themePreference: ThemePreference;
  resolvedScheme: 'light' | 'dark';
  setThemePreference: (pref: ThemePreference) => void;
}

const ThemeContext = createContext<ThemeContextValue>({
  themePreference: 'system',
  resolvedScheme: 'light',
  setThemePreference: () => {},
});

export function ThemePreferenceProvider({
  themePreference,
  onChangePreference,
  children,
}: {
  themePreference: ThemePreference;
  onChangePreference: (pref: ThemePreference) => void;
  children: React.ReactNode;
}) {
  const systemScheme = useColorScheme();
  const resolvedScheme: 'light' | 'dark' =
    themePreference === 'system'
      ? systemScheme === 'dark'
        ? 'dark'
        : 'light'
      : themePreference;

  const value = useMemo(
    () => ({
      themePreference,
      resolvedScheme,
      setThemePreference: onChangePreference,
    }),
    [themePreference, resolvedScheme, onChangePreference]
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useThemePreference() {
  return useContext(ThemeContext);
}
