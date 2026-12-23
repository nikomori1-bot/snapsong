import { PixelRatio } from 'react-native';

export type Palette = {
  bg: string; // main app canvas
  surface: string; // primary card surface
  surfaceHigh: string; // elevated control / chip fill
  surfaceInk: string; // high-contrast bento feature card (obsidian / deep charcoal)
  surfaceInkText: string; // text on surfaceInk
  surfaceInkDim: string; // muted text on surfaceInk
  border: string; // hairline separator
  borderStrong: string; // crisp card / rim border
  text: string; // primary label
  textDim: string; // secondary label
  accent: string; // primary brand accent
  accentText: string; // legible text/icon on accent fill
  accentSoft: string; // subtle accent tint fill
  danger: string;
  dangerSoft: string;
  scrim: string; // translucent overlay fill
  glass: string; // frosted glass fill
  glassBorder: string; // crisp rim around glass
  orb: string; // soft atmospheric glow orb (Sign-In, headers)
};

export type ThemeId =
  | 'ember'
  | 'forest'
  | 'amber'
  | 'blue'
  | 'mint'
  | 'rose'
  | 'violet'
  | 'paper';

export type ThemePreset = {
  id: ThemeId;
  name: string;
  isDark: boolean;
  swatch: string;
  colors: Palette;
};

// Inspired by warm frosted glass + vermilion bento widgets (Ember) and botanical glass (Forest).
export const THEMES: ThemePreset[] = [
  {
    id: 'ember',
    name: 'Ember',
    isDark: false,
    swatch: '#FF4D1A',
    colors: {
      bg: '#EDEAE4',
      surface: '#FFFFFF',
      surfaceHigh: 'rgba(15,15,16,0.06)',
      surfaceInk: '#0F0F10',
      surfaceInkText: '#FFFFFF',
      surfaceInkDim: 'rgba(255,255,255,0.62)',
      border: 'rgba(15,15,16,0.08)',
      borderStrong: 'rgba(15,15,16,0.16)',
      text: '#0F0F10',
      textDim: 'rgba(15,15,16,0.56)',
      accent: '#FF4D1A',
      accentText: '#FFFFFF',
      accentSoft: 'rgba(255,77,26,0.12)',
      danger: '#E53935',
      dangerSoft: 'rgba(229,57,53,0.10)',
      scrim: 'rgba(255,255,255,0.82)',
      glass: 'rgba(255,255,255,0.74)',
      glassBorder: 'rgba(15,15,16,0.10)',
      orb: '#FF6B1A',
    },
  },
  {
    id: 'forest',
    name: 'Forest',
    isDark: true,
    swatch: '#B7D39E',
    colors: {
      bg: '#0E1B14',
      surface: '#17281F',
      surfaceHigh: 'rgba(183,211,158,0.12)',
      surfaceInk: '#0A140F',
      surfaceInkText: '#F1F6ED',
      surfaceInkDim: 'rgba(241,246,237,0.58)',
      border: 'rgba(255,255,255,0.09)',
      borderStrong: 'rgba(183,211,158,0.22)',
      text: '#F1F6ED',
      textDim: 'rgba(241,246,237,0.62)',
      accent: '#B7D39E',
      accentText: '#0E1B14',
      accentSoft: 'rgba(183,211,158,0.16)',
      danger: '#FF6B6B',
      dangerSoft: 'rgba(255,107,107,0.16)',
      scrim: 'rgba(23,40,31,0.72)',
      glass: 'rgba(23,40,31,0.70)',
      glassBorder: 'rgba(183,211,158,0.22)',
      orb: '#8EB373',
    },
  },
  {
    id: 'amber',
    name: 'Amber',
    isDark: true,
    swatch: '#FFB547',
    colors: {
      bg: '#0A0A0B',
      surface: '#171719',
      surfaceHigh: 'rgba(255,255,255,0.08)',
      surfaceInk: '#1F1F22',
      surfaceInkText: '#FFFFFF',
      surfaceInkDim: 'rgba(255,255,255,0.60)',
      border: 'rgba(255,255,255,0.09)',
      borderStrong: 'rgba(255,255,255,0.18)',
      text: '#FFFFFF',
      textDim: 'rgba(235,235,245,0.60)',
      accent: '#FFB547',
      accentText: '#0A0A0B',
      accentSoft: 'rgba(255,181,71,0.16)',
      danger: '#FF453A',
      dangerSoft: 'rgba(255,69,58,0.16)',
      scrim: 'rgba(23,23,25,0.72)',
      glass: 'rgba(23,23,25,0.72)',
      glassBorder: 'rgba(255,255,255,0.18)',
      orb: '#FF9F0A',
    },
  },
  {
    id: 'blue',
    name: 'Blue',
    isDark: true,
    swatch: '#0A84FF',
    colors: {
      bg: '#0A0A0B',
      surface: '#171719',
      surfaceHigh: 'rgba(255,255,255,0.08)',
      surfaceInk: '#1C2230',
      surfaceInkText: '#FFFFFF',
      surfaceInkDim: 'rgba(255,255,255,0.60)',
      border: 'rgba(255,255,255,0.09)',
      borderStrong: 'rgba(255,255,255,0.18)',
      text: '#FFFFFF',
      textDim: 'rgba(235,235,245,0.60)',
      accent: '#0A84FF',
      accentText: '#FFFFFF',
      accentSoft: 'rgba(10,132,255,0.18)',
      danger: '#FF453A',
      dangerSoft: 'rgba(255,69,58,0.16)',
      scrim: 'rgba(23,23,25,0.72)',
      glass: 'rgba(23,23,25,0.72)',
      glassBorder: 'rgba(255,255,255,0.18)',
      orb: '#0A84FF',
    },
  },
  {
    id: 'mint',
    name: 'Mint',
    isDark: true,
    swatch: '#34D399',
    colors: {
      bg: '#0A0A0B',
      surface: '#171719',
      surfaceHigh: 'rgba(255,255,255,0.08)',
      surfaceInk: '#13241E',
      surfaceInkText: '#FFFFFF',
      surfaceInkDim: 'rgba(255,255,255,0.60)',
      border: 'rgba(255,255,255,0.09)',
      borderStrong: 'rgba(255,255,255,0.18)',
      text: '#FFFFFF',
      textDim: 'rgba(235,235,245,0.60)',
      accent: '#34D399',
      accentText: '#0A0A0B',
      accentSoft: 'rgba(52,211,153,0.16)',
      danger: '#FF453A',
      dangerSoft: 'rgba(255,69,58,0.16)',
      scrim: 'rgba(23,23,25,0.72)',
      glass: 'rgba(23,23,25,0.72)',
      glassBorder: 'rgba(255,255,255,0.18)',
      orb: '#34D399',
    },
  },
  {
    id: 'rose',
    name: 'Rose',
    isDark: true,
    swatch: '#FF375F',
    colors: {
      bg: '#0A0A0B',
      surface: '#171719',
      surfaceHigh: 'rgba(255,255,255,0.08)',
      surfaceInk: '#26141A',
      surfaceInkText: '#FFFFFF',
      surfaceInkDim: 'rgba(255,255,255,0.60)',
      border: 'rgba(255,255,255,0.09)',
      borderStrong: 'rgba(255,255,255,0.18)',
      text: '#FFFFFF',
      textDim: 'rgba(235,235,245,0.60)',
      accent: '#FF375F',
      accentText: '#FFFFFF',
      accentSoft: 'rgba(255,55,95,0.16)',
      danger: '#FF453A',
      dangerSoft: 'rgba(255,69,58,0.16)',
      scrim: 'rgba(23,23,25,0.72)',
      glass: 'rgba(23,23,25,0.72)',
      glassBorder: 'rgba(255,255,255,0.18)',
      orb: '#FF375F',
    },
  },
  {
    id: 'violet',
    name: 'Violet',
    isDark: true,
    swatch: '#BF5AF2',
    colors: {
      bg: '#0A0A0B',
      surface: '#171719',
      surfaceHigh: 'rgba(255,255,255,0.08)',
      surfaceInk: '#21162B',
      surfaceInkText: '#FFFFFF',
      surfaceInkDim: 'rgba(255,255,255,0.60)',
      border: 'rgba(255,255,255,0.09)',
      borderStrong: 'rgba(255,255,255,0.18)',
      text: '#FFFFFF',
      textDim: 'rgba(235,235,245,0.60)',
      accent: '#BF5AF2',
      accentText: '#FFFFFF',
      accentSoft: 'rgba(191,90,242,0.18)',
      danger: '#FF453A',
      dangerSoft: 'rgba(255,69,58,0.16)',
      scrim: 'rgba(23,23,25,0.72)',
      glass: 'rgba(23,23,25,0.72)',
      glassBorder: 'rgba(255,255,255,0.18)',
      orb: '#BF5AF2',
    },
  },
  {
    id: 'paper',
    name: 'Paper',
    isDark: false,
    swatch: '#0F0F10',
    colors: {
      bg: '#F4F4F2',
      surface: '#FFFFFF',
      surfaceHigh: 'rgba(15,15,16,0.06)',
      surfaceInk: '#0F0F10',
      surfaceInkText: '#FFFFFF',
      surfaceInkDim: 'rgba(255,255,255,0.62)',
      border: 'rgba(15,15,16,0.09)',
      borderStrong: 'rgba(15,15,16,0.16)',
      text: '#0F0F10',
      textDim: 'rgba(15,15,16,0.56)',
      accent: '#D97706',
      accentText: '#FFFFFF',
      accentSoft: 'rgba(217,119,6,0.12)',
      danger: '#DC2626',
      dangerSoft: 'rgba(220,38,38,0.10)',
      scrim: 'rgba(255,255,255,0.84)',
      glass: 'rgba(255,255,255,0.78)',
      glassBorder: 'rgba(0,0,0,0.10)',
      orb: '#F59E0B',
    },
  },
];

export const DEFAULT_THEME_ID: ThemeId = 'ember';
export const colors: Palette = THEMES[0].colors;

// Translucent dark dimming layer for clear glass over photography.
export const MEDIA_GLASS_BG = 'rgba(0,0,0,0.34)';
export const MEDIA_GLASS_BORDER = 'rgba(255,255,255,0.22)';

// Bottom floating capsule tab bar clearance for scrollable screens.
export const TAB_BAR_CLEARANCE = 104;

export function getTheme(id: ThemeId): ThemePreset {
  return THEMES.find((t) => t.id === id) ?? THEMES[0];
}

// Soft bento widget radii.
export const radius = {
  sm: 14,
  md: 18,
  lg: 24,
  sheet: 30,
  pill: 999,
};

const fs = Math.min(PixelRatio.getFontScale(), 1.4);
export const space = (n: number) => Math.round(n * 4 * fs);

export const type = {
  title: { fontSize: 34, fontWeight: '700' as const, color: colors.text, letterSpacing: -0.9 },
  heading: { fontSize: 17, fontWeight: '600' as const, color: colors.text, letterSpacing: -0.2 },
  body: { fontSize: 16, color: colors.text, lineHeight: 22 },
  small: { fontSize: 13, color: colors.textDim, lineHeight: 18 },
  caption: { fontSize: 12, color: colors.textDim, fontWeight: '600' as const, letterSpacing: 0.3 },
};
