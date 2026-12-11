import { PixelRatio } from 'react-native';

export const colors = {
  bg: '#0B0B0C',
  surface: '#17171A',
  surfaceHigh: '#222226',
  text: '#F4F2EE',
  textDim: '#9C9A95',
  accent: '#FFB547',
  danger: '#FF6B5E',
  scrim: 'rgba(0,0,0,0.55)',
};

// React Native sizes are density-independent units, not pixels. Spacing grows with the
// user's font-size setting so the layout keeps its proportions at larger text sizes.
const fs = Math.min(PixelRatio.getFontScale(), 1.4);
export const space = (n: number) => Math.round(n * 4 * fs);

export const type = {
  title: { fontSize: 26, fontWeight: '700' as const, color: colors.text, letterSpacing: -0.3 },
  heading: { fontSize: 18, fontWeight: '600' as const, color: colors.text },
  body: { fontSize: 15, color: colors.text },
  small: { fontSize: 13, color: colors.textDim },
};
