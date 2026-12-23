import { ActivityIndicator, Pressable, StyleSheet, Text, View, type ViewStyle } from 'react-native';
import { Image } from 'expo-image';
import Svg, { Path } from 'react-native-svg';
import { useTheme } from '../lib/theme';
import { radius, space } from '../theme';

export function Button({
  label,
  onPress,
  disabled,
  loading,
  variant = 'primary',
  arrow = false,
  style,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  loading?: boolean;
  variant?: 'primary' | 'ink' | 'secondary' | 'ghost';
  /** Adds the signature circular trailing arrow badge. */
  arrow?: boolean;
  style?: ViewStyle;
}) {
  const { colors } = useTheme();
  const off = disabled || loading;
  const fg =
    variant === 'primary'
      ? colors.accentText
      : variant === 'ink'
        ? colors.surfaceInkText
        : variant === 'ghost'
          ? colors.textDim
          : colors.text;

  return (
    <Pressable
      onPress={onPress}
      disabled={off}
      accessibilityRole="button"
      accessibilityState={{ disabled: off }}
      style={({ pressed }) => [
        styles.button,
        variant === 'primary' && { backgroundColor: colors.accent },
        variant === 'ink' && { backgroundColor: colors.surfaceInk },
        variant === 'secondary' && {
          backgroundColor: colors.surfaceHigh,
          borderWidth: StyleSheet.hairlineWidth,
          borderColor: colors.borderStrong,
        },
        variant === 'ghost' && styles.ghost,
        arrow && styles.arrowPadding,
        off && styles.disabled,
        pressed && !off && styles.pressed,
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={fg} />
      ) : (
        <View style={styles.inner}>
          <Text
            style={[
              styles.buttonText,
              { color: fg },
              (variant === 'primary' || variant === 'ink') && { fontWeight: '700' },
            ]}
          >
            {label}
          </Text>
          {arrow ? (
            <View
              style={[
                styles.arrowChip,
                {
                  backgroundColor:
                    variant === 'primary'
                      ? 'rgba(0,0,0,0.16)'
                      : variant === 'ink'
                        ? 'rgba(255,255,255,0.16)'
                        : colors.surface,
                },
              ]}
            >
              <Svg width={14} height={14} viewBox="0 0 24 24" fill="none">
                <Path
                  d="M9 6l6 6-6 6"
                  stroke={variant === 'secondary' ? colors.text : fg}
                  strokeWidth={2.4}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </Svg>
            </View>
          ) : null}
        </View>
      )}
    </Pressable>
  );
}

export function Avatar({ url, name, size = 36 }: { url?: string | null; name: string; size?: number }) {
  const { colors } = useTheme();
  const r = { width: size, height: size, borderRadius: size / 2 };
  if (url) {
    return (
      <Image
        source={{ uri: url }}
        cachePolicy="memory-disk"
        style={[
          r,
          {
            backgroundColor: colors.surfaceHigh,
            borderWidth: 1,
            borderColor: colors.borderStrong,
          },
        ]}
      />
    );
  }
  return (
    <View
      style={[
        r,
        styles.avatarFallback,
        {
          backgroundColor: colors.accentSoft,
          borderWidth: 1,
          borderColor: colors.border,
        },
      ]}
    >
      <Text style={{ color: colors.accent, fontWeight: '700', fontSize: size * 0.42 }}>
        {name.trim().charAt(0).toUpperCase() || '?'}
      </Text>
    </View>
  );
}

export function Empty({ title, body, children }: { title: string; body?: string; children?: React.ReactNode }) {
  const { colors } = useTheme();
  return (
    <View style={styles.empty}>
      <Text style={[styles.emptyTitle, { color: colors.text }]}>{title}</Text>
      {body ? <Text style={[styles.emptyBody, { color: colors.textDim }]}>{body}</Text> : null}
      {children ? <View style={{ marginTop: space(6), alignSelf: 'stretch' }}>{children}</View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: 52,
    paddingHorizontal: space(5),
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  arrowPadding: {
    paddingRight: 8,
    paddingLeft: space(5),
  },
  inner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space(3),
  },
  arrowChip: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ghost: { backgroundColor: 'transparent', minHeight: 42 },
  disabled: { opacity: 0.4 },
  pressed: { transform: [{ scale: 0.975 }], opacity: 0.88 },
  buttonText: { fontSize: 15, fontWeight: '600', letterSpacing: -0.1 },
  avatarFallback: { alignItems: 'center', justifyContent: 'center' },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: space(8) },
  emptyTitle: { fontSize: 20, fontWeight: '700', textAlign: 'center', letterSpacing: -0.4 },
  emptyBody: { fontSize: 14, lineHeight: 20, textAlign: 'center', marginTop: space(2), maxWidth: 280 },
});
