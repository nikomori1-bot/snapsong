import { PixelRatio } from 'react-native';

export const colors = {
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
};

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
