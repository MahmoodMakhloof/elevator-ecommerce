/**
 * Design tokens mirrored from the web brand (frontend-client/app/globals.css):
 * deep navy ink, "confident" primary blue and the electric accent used for
 * the main call to action. Radii stay small (the brand caps them at 6 px).
 */

import { useColorScheme } from 'react-native';

export interface ColorTokens {
  background: string;
  card: string;
  text: string;
  textMuted: string;
  primary: string;
  onPrimary: string;
  electric: string;
  onElectric: string;
  accent: string;
  accentText: string;
  muted: string;
  border: string;
  borderStrong: string;
  success: string;
  successSoft: string;
  warning: string;
  warningSoft: string;
  danger: string;
  dangerSoft: string;
  onDanger: string;
  overlay: string;
  whatsapp: string;
  star: string;
}

export const lightColors: ColorTokens = {
  background: '#F8F9FB',
  card: '#FFFFFF',
  text: '#0E1525',
  textMuted: '#636C7E',
  primary: '#2748A5',
  onPrimary: '#FFFFFF',
  electric: '#2081F8',
  onElectric: '#FFFFFF',
  accent: '#EAEFFB',
  accentText: '#1F3A84',
  muted: '#EDEFF2',
  border: '#DCDFE5',
  borderStrong: '#BFC4CF',
  success: '#2A845A',
  successSoft: '#E9F7F0',
  warning: '#D57E0B',
  warningSoft: '#FDF3E2',
  danger: '#C72323',
  dangerSoft: '#FCE9E9',
  onDanger: '#FFFFFF',
  overlay: 'rgba(14, 21, 37, 0.45)',
  whatsapp: '#25D366',
  star: '#F5A524',
};

export const darkColors: ColorTokens = {
  background: '#0D121B',
  card: '#141924',
  text: '#E7EBEF',
  textMuted: '#919AAC',
  primary: '#4D8BEF',
  onPrimary: '#0C1322',
  electric: '#4795F5',
  onElectric: '#0C1322',
  accent: '#1C273F',
  accentText: '#85B0F4',
  muted: '#202532',
  border: '#2A2F3C',
  borderStrong: '#3C4353',
  success: '#42B37E',
  successSoft: '#163125',
  warning: '#F1A727',
  warningSoft: '#372910',
  danger: '#DD4B4B',
  dangerSoft: '#3C1616',
  onDanger: '#FFFFFF',
  overlay: 'rgba(0, 0, 0, 0.6)',
  whatsapp: '#25D366',
  star: '#F5B83D',
};

export const spacing = { xxs: 2, xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;
export const radius = { sm: 4, md: 6, lg: 8, full: 999 } as const;
/** Body text never goes below 14: cheap screens and outdoor use. */
export const fontSize = { xs: 12, sm: 14, md: 16, lg: 18, xl: 22, xxl: 28 } as const;
export const fontWeight = { regular: '400', medium: '500', semibold: '600', bold: '700' } as const;
/** Minimum touch target (Material 48dp). */
export const touchSize = 48;

export interface Theme {
  dark: boolean;
  colors: ColorTokens;
  spacing: typeof spacing;
  radius: typeof radius;
  fontSize: typeof fontSize;
  fontWeight: typeof fontWeight;
  touchSize: number;
}

export const lightTheme: Theme = { dark: false, colors: lightColors, spacing, radius, fontSize, fontWeight, touchSize };
export const darkTheme: Theme = { dark: true, colors: darkColors, spacing, radius, fontSize, fontWeight, touchSize };

/** Follows the system light/dark setting. */
export function useTheme(): Theme {
  return useColorScheme() === 'dark' ? darkTheme : lightTheme;
}
