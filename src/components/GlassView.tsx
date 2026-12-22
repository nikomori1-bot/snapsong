import { createContext, useContext, useRef, type ComponentRef, type RefObject } from 'react';
import { StyleSheet, View, type ViewStyle } from 'react-native';
import { BlurView } from 'expo-blur';
import { useTheme } from '../lib/theme';
import { MEDIA_GLASS_BG, MEDIA_GLASS_BORDER } from '../theme';

type BlurTargetRef = RefObject<ComponentRef<typeof View> | null>;

const BlurTargetCtx = createContext<BlurTargetRef | undefined>(undefined);

export function BlurTargetContextProvider({
  targetRef,
  children,
}: {
  targetRef: BlurTargetRef;
  children: React.ReactNode;
}) {
  return <BlurTargetCtx.Provider value={targetRef}>{children}</BlurTargetCtx.Provider>;
}

export function useBlurTarget(): BlurTargetRef | undefined {
  return useContext(BlurTargetCtx);
}

/**
 * Reusable Liquid Glass container using Expo SDK 58 BlurView (real native blur on Android 12+ & iOS).
 * Strictly for the functional layer (floating tab bar, top capsules, audio player, floating banners).
 */
export function GlassView({
  children,
  style,
  borderRadius = 22,
  overMedia = false,
  intensity,
  activeBorderColor,
}: {
  children: React.ReactNode;
  style?: ViewStyle | ViewStyle[];
  borderRadius?: number;
  /** Clear Liquid Glass over photos/media (35% dark dimming + bright specular rim). */
  overMedia?: boolean;
  intensity?: number;
  activeBorderColor?: string;
}) {
  const { isDark } = useTheme();
  const blurTarget = useBlurTarget();

  const resolvedIntensity = intensity ?? (overMedia ? 26 : isDark ? 45 : 55);
  const tint = overMedia ? 'dark' : isDark ? 'systemMaterialDark' : 'systemMaterialLight';
  const fillBg = overMedia
    ? MEDIA_GLASS_BG
    : isDark
      ? 'rgba(28, 28, 30, 0.56)'
      : 'rgba(255, 255, 255, 0.62)';
  const outerBorder = activeBorderColor
    ? activeBorderColor
    : overMedia
      ? MEDIA_GLASS_BORDER
      : isDark
        ? 'rgba(255, 255, 255, 0.16)'
        : 'rgba(0, 0, 0, 0.10)';
  const topHighlight = activeBorderColor
    ? activeBorderColor
    : overMedia
      ? 'rgba(255, 255, 255, 0.34)'
      : isDark
        ? 'rgba(255, 255, 255, 0.28)'
        : 'rgba(255, 255, 255, 0.92)';

  return (
    <View
      style={[
        styles.outer,
        {
          borderRadius,
          borderColor: outerBorder,
          borderTopColor: topHighlight,
        },
        style,
      ]}
    >
      <BlurView
        blurTarget={blurTarget}
        blurMethod="dimezisBlurViewSdk31Plus"
        intensity={resolvedIntensity}
        blurReductionFactor={3}
        tint={tint}
        style={[StyleSheet.absoluteFill, { borderRadius }]}
      />
      <View
        pointerEvents="none"
        style={[
          StyleSheet.absoluteFill,
          {
            backgroundColor: fillBg,
            borderRadius,
          },
        ]}
      />
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  outer: {
    overflow: 'hidden',
    borderWidth: StyleSheet.hairlineWidth,
    borderTopWidth: 0.75,
  },
});

export { useRef };
