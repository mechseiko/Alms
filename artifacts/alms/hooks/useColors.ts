import colors, { type AppColorPalette } from '@/constants/colors';
import { useThemePreference } from '@/context/ThemeContext';

export function useColors(): AppColorPalette {
  const { resolvedScheme } = useThemePreference();
  const palette = resolvedScheme === 'dark' ? colors.dark : colors.light;
  return { ...palette, radius: colors.radius };
}
