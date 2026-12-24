import { PixelRatio } from 'react-native';

export type Palette = {
  bg: string; // main app canvas (tinted to match theme tone)
  surface: string; // primary card surface
  surfaceHigh: string; // elevated control / chip fill
  surfaceInk: string; // feature card surface
  surfaceInkText: string; // text on surfaceInk
  surfaceInkDim: string; // muted text on surfaceInk
  border: string; // hairline separator
  borderStrong: string; // crisp card / rim border
  text: string; // primary label
  textDim: string; // secondary label
  accent: string; // primary brand accent (soft pastel)
  accentText: string; // legible text/icon on accent fill
  accentSoft: string; // subtle accent tint fill
  danger: string;
  dangerSoft: string;
  scrim: string; // translucent overlay fill
  glass: string; // frosted glass fill
  glassBorder: string; // crisp rim around glass
  orb: string; // soft atmospheric glow orb
};

export type ThemeId = 'forest' | 'dusk' | 'plum' | 'clay' | 'mist';

export type ThemePreset = {
  id: ThemeId;
  name: string;
  isDark: boolean;
  swatch: string;
  colors: Palette;
};

// 5 soft, pastel, fully-tinted themes designed for Liquid Glass.
// Every theme tints the entire background & surface family — not just the accent.
export const THEMES: ThemePreset[] = [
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
      textDim: 'rgba(241,246,237,0.64)',
      accent: '#B7D39E',
      accentText: '#0E1B14',
      accentSoft: 'rgba(183,211,158,0.16)',
      danger: '#E88A8A',
      dangerSoft: 'rgba(232,138,138,0.16)',
      scrim: 'rgba(23,40,31,0.74)',
      glass: 'rgba(23,40,31,0.70)',
      glassBorder: 'rgba(183,211,158,0.22)',
      orb: '#8EB373',
    },
  },
  {
    id: 'dusk',
    name: 'Dusk',
    isDark: true,
    swatch: '#A4C4E0',
    colors: {
      bg: '#0F1822',
      surface: '#182534',
      surfaceHigh: 'rgba(164,196,224,0.12)',
      surfaceInk: '#0B121A',
      surfaceInkText: '#EEF4FA',
      surfaceInkDim: 'rgba(238,244,250,0.58)',
      border: 'rgba(255,255,255,0.09)',
      borderStrong: 'rgba(164,196,224,0.22)',
      text: '#EEF4FA',
      textDim: 'rgba(238,244,250,0.64)',
      accent: '#A4C4E0',
      accentText: '#0F1822',
      accentSoft: 'rgba(164,196,224,0.16)',
      danger: '#E88A96',
      dangerSoft: 'rgba(232,138,150,0.16)',
      scrim: 'rgba(24,37,52,0.74)',
      glass: 'rgba(24,37,52,0.70)',
      glassBorder: 'rgba(164,196,224,0.22)',
      orb: '#7DA8CC',
    },
  },
  {
    id: 'plum',
    name: 'Plum',
    isDark: true,
    swatch: '#CEB4DF',
    colors: {
      bg: '#191320',
      surface: '#241C2E',
      surfaceHigh: 'rgba(206,180,223,0.12)',
      surfaceInk: '#120D17',
      surfaceInkText: '#F5EFF8',
      surfaceInkDim: 'rgba(245,239,248,0.58)',
      border: 'rgba(255,255,255,0.09)',
      borderStrong: 'rgba(206,180,223,0.22)',
      text: '#F5EFF8',
      textDim: 'rgba(245,239,248,0.64)',
      accent: '#CEB4DF',
      accentText: '#191320',
      accentSoft: 'rgba(206,180,223,0.16)',
      danger: '#EC939F',
      dangerSoft: 'rgba(236,147,159,0.16)',
      scrim: 'rgba(36,28,46,0.74)',
      glass: 'rgba(36,28,46,0.70)',
      glassBorder: 'rgba(206,180,223,0.22)',
      orb: '#B493CB',
    },
  },
  {
    id: 'clay',
    name: 'Clay',
    isDark: true,
    swatch: '#E4BAA4',
    colors: {
      bg: '#1C1411',
      surface: '#281E19',
      surfaceHigh: 'rgba(228,186,164,0.12)',
      surfaceInk: '#140E0C',
      surfaceInkText: '#F8F1EC',
      surfaceInkDim: 'rgba(248,241,236,0.58)',
      border: 'rgba(255,255,255,0.09)',
      borderStrong: 'rgba(228,186,164,0.22)',
      text: '#F8F1EC',
      textDim: 'rgba(248,241,236,0.64)',
      accent: '#E4BAA4',
      accentText: '#1C1411',
      accentSoft: 'rgba(228,186,164,0.16)',
      danger: '#EE8F86',
      dangerSoft: 'rgba(238,143,134,0.16)',
      scrim: 'rgba(40,30,25,0.74)',
      glass: 'rgba(40,30,25,0.70)',
      glassBorder: 'rgba(228,186,164,0.22)',
      orb: '#CE997E',
    },
  },
  {
    id: 'mist',
    name: 'Mist',
    isDark: false,
    swatch: '#5F876D',
    colors: {
      bg: '#E6EEE8',
      surface: '#F6FAF7',
      surfaceHigh: 'rgba(24,42,31,0.07)',
      surfaceInk: '#F6FAF7',
      surfaceInkText: '#182A1F',
      surfaceInkDim: 'rgba(24,42,31,0.58)',
      border: 'rgba(24,42,31,0.10)',
      borderStrong: 'rgba(24,42,31,0.18)',
      text: '#182A1F',
      textDim: 'rgba(24,42,31,0.60)',
      accent: '#5F876D',
      accentText: '#FFFFFF',
      accentSoft: 'rgba(95,135,109,0.14)',
      danger: '#B85454',
      dangerSoft: 'rgba(184,84,84,0.12)',
      scrim: 'rgba(246,250,247,0.82)',
      glass: 'rgba(246,250,247,0.76)',
      glassBorder: 'rgba(24,42,31,0.12)',
      orb: '#8FB59B',
    },
  },
];

export const DEFAULT_THEME_ID: ThemeId = 'forest';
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
