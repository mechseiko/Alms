/**
 * Alms design tokens: deep teal (#0F4C4A), warm gold (#C9A227),
 * off-white (#F7F9F8) light background, and #101515 dark background.
 */

const colors = {
  light: {
    text: '#101515',
    tint: '#0F4C4A',

    background: '#F7F9F8',
    foreground: '#101515',

    card: '#FFFFFF',
    cardForeground: '#101515',

    primary: '#0F4C4A',
    primaryForeground: '#FFFFFF',

    secondary: '#EBF1F0',
    secondaryForeground: '#0F4C4A',

    muted: '#EEF2F1',
    mutedForeground: '#596968',

    accent: '#C9A227',
    accentForeground: '#101515',
    accentSoft: '#FBF5E2',
    accentText: '#7D6009',

    destructive: '#B5382E',
    destructiveForeground: '#FFFFFF',

    border: '#DCE5E3',
    input: '#DCE5E3',

    brandTeal: '#0F4C4A',
    brandGold: '#C9A227',
    badgeUnverifiedBg: '#EEF2F1',
    badgeUnverifiedText: '#596968',
  },

  dark: {
    text: '#F2F6F5',
    tint: '#C9A227',

    background: '#101515',
    foreground: '#F2F6F5',

    card: '#172020',
    cardForeground: '#F2F6F5',

    primary: '#196B68',
    primaryForeground: '#FFFFFF',

    secondary: '#1E2A2A',
    secondaryForeground: '#D8E6E5',

    muted: '#1C2626',
    mutedForeground: '#94A6A4',

    accent: '#C9A227',
    accentForeground: '#101515',
    accentSoft: '#29220F',
    accentText: '#E5C358',

    destructive: '#D9534F',
    destructiveForeground: '#FFFFFF',

    border: '#263434',
    input: '#263434',

    brandTeal: '#0F4C4A',
    brandGold: '#C9A227',
    badgeUnverifiedBg: '#222E2E',
    badgeUnverifiedText: '#94A6A4',
  },

  radius: 14,
};

export type AppColorPalette = typeof colors.light & { radius: number };

export default colors;
