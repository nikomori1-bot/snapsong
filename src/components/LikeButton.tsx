import { Pressable, StyleSheet, Text } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { useTheme } from '../lib/theme';
import { radius, space } from '../theme';

const HEART_COLOR = '#FF375F';

export function HeartIcon({
  filled,
  color,
  size = 15,
}: {
  filled: boolean;
  color: string;
  size?: number;
}) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M12 20.5S4 15.2 4 9.5A4.6 4.6 0 0 1 8.6 5c1.5 0 2.7.7 3.4 1.9A3.9 3.9 0 0 1 15.4 5 4.6 4.6 0 0 1 20 9.5c0 5.7-8 11-8 11Z"
        stroke={filled ? HEART_COLOR : color}
        strokeWidth={2}
        strokeLinejoin="round"
        fill={filled ? HEART_COLOR : 'none'}
      />
    </Svg>
  );
}

export function LikeButton({
  liked,
  count,
  onPress,
  overMedia = false,
  minimal = false,
}: {
  liked: boolean;
  count: number;
  onPress: () => void;
  overMedia?: boolean;
  minimal?: boolean;
}) {
  const { colors } = useTheme();
  const baseColor = overMedia ? '#FFFFFF' : colors.textDim;

  if (minimal) {
    return (
      <Pressable
        onPress={onPress}
        hitSlop={8}
        accessibilityRole="button"
        accessibilityLabel={`${liked ? 'Unlike' : 'Like'} (${count})`}
        style={({ pressed }) => [styles.minimal, pressed && { opacity: 0.7, transform: [{ scale: 0.92 }] }]}
      >
        <HeartIcon filled={liked} color={baseColor} size={15} />
        {count > 0 ? (
          <Text style={[styles.countText, { color: liked ? HEART_COLOR : baseColor }]}>{count}</Text>
        ) : null}
      </Pressable>
    );
  }

  return (
    <Pressable
      onPress={onPress}
      hitSlop={6}
      accessibilityRole="button"
      accessibilityLabel={`${liked ? 'Unlike' : 'Like'} (${count})`}
      style={({ pressed }) => [
        styles.pill,
        !overMedia && {
          backgroundColor: liked ? 'rgba(255,55,95,0.14)' : colors.scrim,
          borderColor: liked ? HEART_COLOR : colors.borderStrong,
          borderWidth: StyleSheet.hairlineWidth,
        },
        pressed && { opacity: 0.78, transform: [{ scale: 0.95 }] },
      ]}
    >
      <HeartIcon filled={liked} color={baseColor} size={15} />
      <Text style={[styles.countText, { color: liked ? HEART_COLOR : overMedia ? '#FFFFFF' : colors.text }]}>
        {count}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: overMediaPadding(),
    paddingVertical: 6,
    borderRadius: radius.pill,
    minHeight: 32,
  },
  minimal: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 6,
    paddingVertical: 4,
  },
  countText: {
    fontSize: 12,
    fontWeight: '600',
  },
});

function overMediaPadding() {
  return space(3) - 1;
}
