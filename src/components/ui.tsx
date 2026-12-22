import { ActivityIndicator, Pressable, StyleSheet, Text, View, type ViewStyle } from 'react-native';
import { Image } from 'expo-image';
import { useTheme } from '../lib/theme';
import { radius, space } from '../theme';

export function Button({
  label,
  onPress,
  disabled,
  loading,
  variant = 'primary',
  style,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  loading?: boolean;
  variant?: 'primary' | 'secondary' | 'ghost';
  style?: ViewStyle;
}) {
  const { colors } = useTheme();
  const off = disabled || loading;
  const darkTextOnAccent = colors.accent === '#FFB547' || colors.accent === '#34D399';
  const primaryTextColor = darkTextOnAccent ? '#000000' : '#FFFFFF';
  return (
    <Pressable
      onPress={onPress}
      disabled={off}
      accessibilityRole="button"
      accessibilityState={{ disabled: off }}
      style={({ pressed }) => [
        styles.button,
        variant === 'primary' && { backgroundColor: colors.accent },
        variant === 'secondary' && {
          backgroundColor: colors.surfaceHigh,
          borderWidth: StyleSheet.hairlineWidth,
          borderColor: colors.borderStrong,
        },
        variant === 'ghost' && styles.ghost,
        off && styles.disabled,
        pressed && !off && styles.pressed,
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={variant === 'primary' ? primaryTextColor : colors.text} />
      ) : (
        <Text
          style={[
            styles.buttonText,
            { color: colors.text },
            variant === 'primary' && { color: primaryTextColor, fontWeight: '700' },
            variant === 'ghost' && { color: colors.textDim },
          ]}
        >
          {label}
        </Text>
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
          backgroundColor: colors.surfaceHigh,
          borderWidth: 1,
          borderColor: colors.borderStrong,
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
    minHeight: 50,
    paddingHorizontal: space(5),
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ghost: { backgroundColor: 'transparent', minHeight: 42 },
  disabled: { opacity: 0.4 },
  pressed: { transform: [{ scale: 0.975 }], opacity: 0.88 },
  buttonText: { fontSize: 15, fontWeight: '600', letterSpacing: -0.1 },
  avatarFallback: { alignItems: 'center', justifyContent: 'center' },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: space(8) },
  emptyTitle: { fontSize: 18, fontWeight: '600', textAlign: 'center', letterSpacing: -0.2 },
  emptyBody: { fontSize: 13, lineHeight: 18, textAlign: 'center', marginTop: space(2), maxWidth: 280 },
});
