import { useMemo } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import { israelDate } from '../lib/israelTime';
import { type Post } from '../lib/supabase';
import { useTheme } from '../lib/theme';
import { radius, space } from '../theme';

type Item = Post & { photoUrl?: string };

export function MonthlyRecapModal({
  visible,
  posts,
  streak,
  onClose,
}: {
  visible: boolean;
  posts: Item[];
  streak: number;
  onClose: () => void;
}) {
  const { colors, isDark } = useTheme();
  const insets = useSafeAreaInsets();

  const recap = useMemo(() => {
    const todayIso = israelDate();
    const ym = todayIso.slice(0, 7); // YYYY-MM
    const [y, m] = ym.split('-').map(Number);
    const monthLabel = new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString('en-US', {
      month: 'long',
      year: 'numeric',
      timeZone: 'UTC',
    });

    const monthPosts = posts.filter((p) => p.post_date.startsWith(ym));
    const artistCounts = new Map<string, number>();
    for (const p of monthPosts) {
      const name = p.artist_name?.trim();
      if (name) artistCounts.set(name, (artistCounts.get(name) ?? 0) + 1);
    }
    const topArtists = [...artistCounts.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3);

    const photos = monthPosts.filter((p) => !!p.photoUrl).slice(0, 4);
    const daysInMonth = new Date(Date.UTC(y, m, 0)).getUTCDate();
    return { monthLabel, count: monthPosts.length, daysInMonth, topArtists, photos };
  }, [posts]);

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={onClose}
    >
      <View
        style={[
          styles.backdrop,
          { paddingTop: insets.top + space(6), paddingBottom: Math.max(insets.bottom, space(6)) },
        ]}
      >
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <View
          style={[
            styles.card,
            {
              backgroundColor: colors.surfaceInk,
              borderColor: colors.borderStrong,
              borderWidth: isDark ? 1 : StyleSheet.hairlineWidth,
            },
          ]}
        >
          <View style={styles.header}>
            <View>
              <Text style={[styles.eyebrow, { color: colors.accent }]}>MONTHLY RECAP</Text>
              <Text style={[styles.title, { color: colors.surfaceInkText }]}>{recap.monthLabel}</Text>
            </View>
            <Pressable
              onPress={onClose}
              hitSlop={10}
              style={[styles.closeBtn, { backgroundColor: colors.surfaceHigh }]}
              accessibilityLabel="Close recap"
            >
              <Svg width={16} height={16} viewBox="0 0 24 24" fill="none">
                <Path d="M6 6l12 12M18 6L6 18" stroke={colors.surfaceInkText} strokeWidth={2.2} strokeLinecap="round" />
              </Svg>
            </Pressable>
          </View>

          {recap.photos.length > 0 ? (
            <View style={styles.collage}>
              {recap.photos.map((p) => (
                <View key={p.id} style={[styles.collageCell, { backgroundColor: colors.bg }]}>
                  <Image
                    source={{ uri: p.photoUrl!, cacheKey: p.photo_path }}
                    cachePolicy="memory-disk"
                    style={StyleSheet.absoluteFill}
                    contentFit="cover"
                  />
                </View>
              ))}
            </View>
          ) : null}

          <View style={[styles.statsRow, { backgroundColor: colors.surfaceHigh }]}>
            <View style={styles.stat}>
              <Text style={[styles.statVal, { color: colors.accent }]}>{recap.count}</Text>
              <Text style={[styles.statLbl, { color: colors.surfaceInkDim }]}>
                of {recap.daysInMonth} days
              </Text>
            </View>
            <View style={[styles.divider, { backgroundColor: colors.border }]} />
            <View style={styles.stat}>
              <Text style={[styles.statVal, { color: colors.surfaceInkText }]}>{streak}</Text>
              <Text style={[styles.statLbl, { color: colors.surfaceInkDim }]}>Day streak</Text>
            </View>
          </View>

          <View style={styles.artistsWrap}>
            <Text style={[styles.eyebrow, { color: colors.surfaceInkDim }]}>TOP ARTISTS</Text>
            {recap.topArtists.length === 0 ? (
              <Text style={{ color: colors.surfaceInkDim, fontSize: 13 }}>
                Share a few songs this month to build your recap.
              </Text>
            ) : (
              recap.topArtists.map(([artist, cnt], i) => (
                <View key={artist} style={styles.artistRow}>
                  <View style={[styles.rankBadge, { backgroundColor: i === 0 ? colors.accent : colors.surfaceHigh }]}>
                    <Text
                      style={{
                        color: i === 0 ? colors.accentText : colors.surfaceInkText,
                        fontSize: 12,
                        fontWeight: '700',
                      }}
                    >
                      {i + 1}
                    </Text>
                  </View>
                  <Text style={[styles.artistName, { color: colors.surfaceInkText }]} numberOfLines={1}>
                    {artist}
                  </Text>
                  <Text style={{ color: colors.surfaceInkDim, fontSize: 12, fontWeight: '600' }}>
                    {cnt}×
                  </Text>
                </View>
              ))
            )}
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.72)',
    justifyContent: 'center',
    paddingHorizontal: space(4),
  },
  card: {
    borderRadius: 28,
    padding: space(5),
    gap: space(4),
  },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: space(3),
  },
  eyebrow: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.9,
  },
  title: {
    fontSize: 26,
    fontWeight: '700',
    letterSpacing: -0.7,
    marginTop: 2,
  },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  collage: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  collageCell: {
    width: '48.8%',
    aspectRatio: 1,
    borderRadius: 16,
    overflow: 'hidden',
  },
  statsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: radius.md,
    paddingVertical: space(3),
  },
  stat: {
    flex: 1,
    alignItems: 'center',
    gap: 2,
  },
  statVal: { fontSize: 24, fontWeight: '700', letterSpacing: -0.6 },
  statLbl: { fontSize: 12, fontWeight: '600' },
  divider: { width: StyleSheet.hairlineWidth, height: 28 },
  artistsWrap: { gap: space(2) },
  artistRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space(3),
  },
  rankBadge: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  artistName: { flex: 1, fontSize: 15, fontWeight: '600' },
});
