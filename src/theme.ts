import { PixelRatio } from 'react-native';

export type Palette = {
  bg: string; // systemGroupedBackground
  surface: string; // secondarySystemGroupedBackground (opaque cell/card)
  surfaceHigh: string; // fill-2 / elevated control fill
  border: string; // separator
  borderStrong: string; // hairline highlight
  text: string; // label
  textDim: string; // secondaryLabel
  accent: string;
  accentSoft: string;
  danger: string;
  dangerSoft: string;
  scrim: string; // translucent glass fill
  glass: string; // regular Liquid Glass fill
  glassBorder: string;
};

export type ThemeId = 'amber' | 'blue' | 'mint' | 'rose' | 'violet' | 'paper';

export type ThemePreset = {
  id: ThemeId;
  name: string;
  isDark: boolean;
  swatch: string;
  colors: Palette;
};

// Simple single-word color names. Amber is default; all themes follow Apple HIG grouped surfaces.
export const THEMES: ThemePreset[] = [
  {
    id: 'amber',
    name: 'Amber',
    isDark: true,
    swatch: '#FFB547',
    colors: {
      bg: '#000000',
      surface: '#1C1C1E',
      surfaceHigh: 'rgba(120,120,128,0.24)',
      border: 'rgba(255,255,255,0.10)',
      borderStrong: 'rgba(255,255,255,0.20)',
      text: '#FFFFFF',
      textDim: 'rgba(235,235,245,0.62)',
      accent: '#FFB547',
      accentSoft: 'rgba(255,181,71,0.16)',
      danger: '#FF453A',
      dangerSoft: 'rgba(255,69,58,0.16)',
      scrim: 'rgba(28,28,30,0.68)',
      glass: 'rgba(28,28,30,0.72)',
      glassBorder: 'rgba(255,255,255,0.20)',
    },
  },
  {
    id: 'blue',
    name: 'Blue',
    isDark: true,
    swatch: '#0A84FF',
    colors: {
      bg: '#000000',
      surface: '#1C1C1E',
      surfaceHigh: 'rgba(120,120,128,0.24)',
      border: 'rgba(255,255,255,0.10)',
      borderStrong: 'rgba(255,255,255,0.20)',
      text: '#FFFFFF',
      textDim: 'rgba(235,235,245,0.62)',
      accent: '#0A84FF',
      accentSoft: 'rgba(10,132,255,0.18)',
      danger: '#FF453A',
      dangerSoft: 'rgba(255,69,58,0.16)',
      scrim: 'rgba(28,28,30,0.68)',
      glass: 'rgba(28,28,30,0.72)',
      glassBorder: 'rgba(255,255,255,0.20)',
    },
  },
  {
    id: 'mint',
    name: 'Mint',
    isDark: true,
    swatch: '#34D399',
    colors: {
      bg: '#000000',
      surface: '#1C1C1E',
      surfaceHigh: 'rgba(120,120,128,0.24)',
      border: 'rgba(255,255,255,0.10)',
      borderStrong: 'rgba(255,255,255,0.20)',
      text: '#FFFFFF',
      textDim: 'rgba(235,235,245,0.62)',
      accent: '#34D399',
      accentSoft: 'rgba(52,211,153,0.16)',
      danger: '#FF453A',
      dangerSoft: 'rgba(255,69,58,0.16)',
      scrim: 'rgba(28,28,30,0.68)',
      glass: 'rgba(28,28,30,0.72)',
      glassBorder: 'rgba(255,255,255,0.20)',
    },
  },
  {
    id: 'rose',
    name: 'Rose',
    isDark: true,
    swatch: '#FF375F',
    colors: {
      bg: '#000000',
      surface: '#1C1C1E',
      surfaceHigh: 'rgba(120,120,128,0.24)',
      border: 'rgba(255,255,255,0.10)',
      borderStrong: 'rgba(255,255,255,0.20)',
      text: '#FFFFFF',
      textDim: 'rgba(235,235,245,0.62)',
      accent: '#FF375F',
      accentSoft: 'rgba(255,55,95,0.16)',
      danger: '#FF453A',
      dangerSoft: 'rgba(255,69,58,0.16)',
      scrim: 'rgba(28,28,30,0.68)',
      glass: 'rgba(28,28,30,0.72)',
      glassBorder: 'rgba(255,255,255,0.20)',
    },
  },
  {
    id: 'violet',
    name: 'Violet',
    isDark: true,
    swatch: '#BF5AF2',
    colors: {
      bg: '#000000',
      surface: '#1C1C1E',
      surfaceHigh: 'rgba(120,120,128,0.24)',
      border: 'rgba(255,255,255,0.10)',
      borderStrong: 'rgba(255,255,255,0.20)',
      text: '#FFFFFF',
      textDim: 'rgba(235,235,245,0.62)',
      accent: '#BF5AF2',
      accentSoft: 'rgba(191,90,242,0.18)',
      danger: '#FF453A',
      dangerSoft: 'rgba(255,69,58,0.16)',
      scrim: 'rgba(28,28,30,0.68)',
      glass: 'rgba(28,28,30,0.72)',
      glassBorder: 'rgba(255,255,255,0.20)',
    },
  },
  {
    id: 'paper',
    name: 'Paper',
    isDark: false,
    swatch: '#D97706',
    colors: {
      bg: '#F2F2F7',
      surface: '#FFFFFF',
      surfaceHigh: 'rgba(120,120,128,0.12)',
      border: 'rgba(60,60,67,0.14)',
      borderStrong: 'rgba(60,60,67,0.22)',
      text: '#000000',
      textDim: 'rgba(60,60,67,0.73)',
      accent: '#D97706',
      accentSoft: 'rgba(217,119,6,0.12)',
      danger: '#DC2626',
      dangerSoft: 'rgba(220,38,38,0.10)',
      scrim: 'rgba(255,255,255,0.82)',
      glass: 'rgba(255,255,255,0.78)',
      glassBorder: 'rgba(0,0,0,0.10)',
    },
  },
];

export const DEFAULT_THEME_ID: ThemeId = 'amber';
export const colors: Palette = THEMES[0].colors;

// Apple liquid-glass.md 35% dark dimming layer for clear glass over media.
export const MEDIA_GLASS_BG = 'rgba(0,0,0,0.35)';
export const MEDIA_GLASS_BORDER = 'rgba(255,255,255,0.22)';

// Bottom floating capsule tab bar clearance for scrollable screens.
export const TAB_BAR_CLEARANCE = 96;

export function getTheme(id: ThemeId): ThemePreset {
  return THEMES.find((t) => t.id === id) ?? THEMES[0];
}

// Concentric radii from apple-design-skill tokens.md
export const radius = {
  sm: 10,
  md: 14,
  lg: 22,
  sheet: 26,
  pill: 999,
};

const fs = Math.min(PixelRatio.getFontScale(), 1.4);
export const space = (n: number) => Math.round(n * 4 * fs);

export const type = {
  title: { fontSize: 32, fontWeight: '700' as const, color: colors.text, letterSpacing: -0.7 },
  heading: { fontSize: 17, fontWeight: '600' as const, color: colors.text, letterSpacing: -0.2 },
  body: { fontSize: 17, color: colors.text, lineHeight: 22 },
  small: { fontSize: 13, color: colors.textDim, lineHeight: 18 },
  caption: { fontSize: 12, color: colors.textDim, fontWeight: '500' as const, letterSpacing: 0.2 },
};
