import { PixelRatio } from 'react-native';

export type Palette = {
  bg: string;
  surface: string;
  surfaceHigh: string;
  border: string;
  borderStrong: string;
  text: string;
  textDim: string;
  accent: string;
  accentSoft: string;
  danger: string;
  dangerSoft: string;
  scrim: string;
};

export type ThemeId = 'amber' | 'ocean' | 'mint' | 'rose' | 'violet' | 'paper';

export type ThemePreset = {
  id: ThemeId;
  name: string;
  isDark: boolean;
  swatch: string;
  colors: Palette;
};

export const THEMES: ThemePreset[] = [
  {
    id: 'amber',
    name: 'Midnight Amber',
    isDark: true,
    swatch: '#FFB547',
    colors: {
      bg: '#0B0B0C',
      surface: '#141417',
      surfaceHigh: '#1F1F24',
      border: 'rgba(244,242,238,0.09)',
      borderStrong: 'rgba(244,242,238,0.18)',
      text: '#F4F2EE',
      textDim: '#9C9A95',
      accent: '#FFB547',
      accentSoft: 'rgba(255,181,71,0.14)',
      danger: '#FF6B5E',
      dangerSoft: 'rgba(255,107,94,0.14)',
      scrim: 'rgba(11,11,12,0.78)',
    },
  },
  {
    id: 'ocean',
    name: 'Ocean Cyan',
    isDark: true,
    swatch: '#38BDF8',
    colors: {
      bg: '#081018',
      surface: '#0F1A26',
      surfaceHigh: '#162535',
      border: 'rgba(226,238,248,0.10)',
      borderStrong: 'rgba(226,238,248,0.20)',
      text: '#EBF4FC',
      textDim: '#8CA3B8',
      accent: '#38BDF8',
      accentSoft: 'rgba(56,189,248,0.15)',
      danger: '#FB7185',
      dangerSoft: 'rgba(251,113,133,0.15)',
      scrim: 'rgba(8,16,24,0.80)',
    },
  },
  {
    id: 'mint',
    name: 'Forest Mint',
    isDark: true,
    swatch: '#34D399',
    colors: {
      bg: '#09120E',
      surface: '#101D17',
      surfaceHigh: '#182A22',
      border: 'rgba(229,245,238,0.10)',
      borderStrong: 'rgba(229,245,238,0.20)',
      text: '#ECF7F2',
      textDim: '#8DA69B',
      accent: '#34D399',
      accentSoft: 'rgba(52,211,153,0.15)',
      danger: '#F87171',
      dangerSoft: 'rgba(248,113,113,0.15)',
      scrim: 'rgba(9,18,14,0.80)',
    },
  },
  {
    id: 'rose',
    name: 'Rose Dusk',
    isDark: true,
    swatch: '#FB7185',
    colors: {
      bg: '#130B0F',
      surface: '#1E1218',
      surfaceHigh: '#2A1A22',
      border: 'rgba(250,234,240,0.10)',
      borderStrong: 'rgba(250,234,240,0.20)',
      text: '#FAEEF2',
      textDim: '#B096A0',
      accent: '#FB7185',
      accentSoft: 'rgba(251,113,133,0.16)',
      danger: '#FF6B5E',
      dangerSoft: 'rgba(255,107,94,0.16)',
      scrim: 'rgba(19,11,15,0.80)',
    },
  },
  {
    id: 'violet',
    name: 'Violet Night',
    isDark: true,
    swatch: '#A78BFA',
    colors: {
      bg: '#0C0A16',
      surface: '#151226',
      surfaceHigh: '#201B36',
      border: 'rgba(235,230,250,0.10)',
      borderStrong: 'rgba(235,230,250,0.20)',
      text: '#F2EFFB',
      textDim: '#9E97B5',
      accent: '#A78BFA',
      accentSoft: 'rgba(167,139,250,0.16)',
      danger: '#FB7185',
      dangerSoft: 'rgba(251,113,133,0.15)',
      scrim: 'rgba(12,10,22,0.80)',
    },
  },
  {
    id: 'paper',
    name: 'Paper Light',
    isDark: false,
    swatch: '#D97706',
    colors: {
      bg: '#F7F5F0',
      surface: '#FFFFFF',
      surfaceHigh: '#EDEAE2',
      border: 'rgba(20,20,23,0.10)',
      borderStrong: 'rgba(20,20,23,0.20)',
      text: '#141417',
      textDim: '#6B6963',
      accent: '#D97706',
      accentSoft: 'rgba(217,119,6,0.12)',
      danger: '#DC2626',
      dangerSoft: 'rgba(220,38,38,0.10)',
      scrim: 'rgba(247,245,240,0.92)',
    },
  },
];

export const DEFAULT_THEME_ID: ThemeId = 'amber';
export const colors: Palette = THEMES[0].colors;

export function getTheme(id: ThemeId): ThemePreset {
  return THEMES.find((t) => t.id === id) ?? THEMES[0];
}

export const radius = {
  sm: 10,
  md: 14,
  lg: 20,
  pill: 999,
};

// React Native sizes are density-independent units, not pixels. Spacing grows with the
// user's font-size setting so the layout keeps its proportions at larger text sizes.
const fs = Math.min(PixelRatio.getFontScale(), 1.4);
export const space = (n: number) => Math.round(n * 4 * fs);

export const type = {
  title: { fontSize: 28, fontWeight: '700' as const, color: colors.text, letterSpacing: -0.6 },
  heading: { fontSize: 18, fontWeight: '600' as const, color: colors.text, letterSpacing: -0.2 },
  body: { fontSize: 15, color: colors.text, lineHeight: 21 },
  small: { fontSize: 13, color: colors.textDim, lineHeight: 18 },
  caption: { fontSize: 12, color: colors.textDim, fontWeight: '500' as const, letterSpacing: 0.2 },
};
