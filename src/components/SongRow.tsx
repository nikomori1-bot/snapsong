import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import Svg, { Path, Rect } from 'react-native-svg';
import { useAudio } from '../lib/audio';
import { spotifySearchUrl } from '../lib/itunes';
import { useTheme } from '../lib/theme';
import { MEDIA_GLASS_BG, MEDIA_GLASS_BORDER, radius, space } from '../theme';

export function SongRow({
  playKey,
  trackName,
  artistName,
  artworkUrl,
  previewUrl,
  trackViewUrl,
  showLinks = true,
  overMedia = false,
}: {
  playKey: string;
  trackName: string;
  artistName: string;
  artworkUrl?: string | null;
  previewUrl: string;
  trackViewUrl?: string | null;
  showLinks?: boolean;
  /** Use clear Liquid Glass styling (35% dark dimming) when floating over a photo. */
  overMedia?: boolean;
}) {
  const { colors, isDark } = useTheme();
  const { current, toggle } = useAudio();
  const playing = current === playKey;

  const rowBg = overMedia ? MEDIA_GLASS_BG : colors.surfaceHigh;
  const rowBorder = playing
    ? colors.accent
    : overMedia
      ? MEDIA_GLASS_BORDER
      : colors.border;
  const titleColor = overMedia ? '#FFFFFF' : playing ? colors.accent : colors.text;
  const artistColor = overMedia ? 'rgba(255,255,255,0.78)' : colors.textDim;
  const playBg = playing ? colors.accent : overMedia ? 'rgba(255,255,255,0.20)' : colors.surface;
  const playGlyph = playing ? (isDark || colors.accent === '#0A84FF' ? (colors.accent === '#0A84FF' || colors.accent === '#FF375F' || colors.accent === '#BF5AF2' ? '#FFFFFF' : '#000000') : '#FFFFFF') : overMedia ? '#FFFFFF' : colors.text;

  return (
    <View style={styles.wrap}>
      <Pressable
        onPress={() => toggle(playKey, previewUrl)}
        style={({ pressed }) => [
          styles.row,
          { backgroundColor: rowBg, borderColor: rowBorder },
          pressed && { opacity: 0.9, transform: [{ scale: 0.985 }] },
        ]}
        accessibilityRole="button"
        accessibilityLabel={`${playing ? 'Pause' : 'Play'} ${trackName} by ${artistName}`}
      >
        {artworkUrl ? (
          <Image
            source={{ uri: artworkUrl }}
            cachePolicy="memory-disk"
            style={[styles.art, { backgroundColor: 'rgba(255,255,255,0.08)', borderColor: overMedia ? MEDIA_GLASS_BORDER : colors.border }]}
          />
        ) : (
          <View style={[styles.art, { backgroundColor: 'rgba(255,255,255,0.08)', borderColor: overMedia ? MEDIA_GLASS_BORDER : colors.border }]} />
        )}
        <View style={{ flex: 1 }}>
          <Text numberOfLines={1} style={[styles.track, { color: titleColor }]}>
            {trackName}
          </Text>
          <Text numberOfLines={1} style={[styles.artist, { color: artistColor }]}>
            {artistName}
          </Text>
        </View>
        <View style={[styles.playBtn, { backgroundColor: playBg }]}>
          {playing ? (
            <Svg width={14} height={14} viewBox="0 0 14 14">
              <Rect x={2.5} y={2} width={3} height={10} rx={1} fill={playGlyph} />
              <Rect x={8.5} y={2} width={3} height={10} rx={1} fill={playGlyph} />
            </Svg>
          ) : (
            <Svg width={14} height={14} viewBox="0 0 14 14">
              <Path d="M4 2.2 L12 7 L4 11.8 Z" fill={playGlyph} />
            </Svg>
          )}
        </View>
      </Pressable>
      {showLinks ? (
        <View style={styles.links}>
          <Pressable
            onPress={() => Linking.openURL(spotifySearchUrl(trackName, artistName))}
            style={({ pressed }) => [
              styles.linkChip,
              {
                backgroundColor: overMedia ? MEDIA_GLASS_BG : colors.surfaceHigh,
                borderColor: overMedia ? MEDIA_GLASS_BORDER : colors.border,
              },
              pressed && { opacity: 0.75 },
            ]}
            hitSlop={6}
          >
            <Text style={[styles.link, { color: overMedia ? '#FFFFFF' : colors.text }]}>Spotify</Text>
          </Pressable>
          {trackViewUrl ? (
            <Pressable
              onPress={() => Linking.openURL(trackViewUrl)}
              style={({ pressed }) => [
                styles.linkChip,
                {
                  backgroundColor: overMedia ? MEDIA_GLASS_BG : colors.surfaceHigh,
                  borderColor: overMedia ? MEDIA_GLASS_BORDER : colors.border,
                },
                pressed && { opacity: 0.75 },
              ]}
              hitSlop={6}
            >
              <Text style={[styles.link, { color: overMedia ? '#FFFFFF' : colors.text }]}>Apple Music</Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: space(2) },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space(3),
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 8,
    paddingRight: 12,
  },
  art: {
    width: 46,
    height: 46,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
  },
  track: { fontSize: 15, fontWeight: '600', letterSpacing: -0.2 },
  artist: { fontSize: 13, marginTop: 2 },
  playBtn: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: 'center',
    justifyContent: 'center',
  },
  links: { flexDirection: 'row', gap: space(2), paddingHorizontal: 2 },
  linkChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: radius.pill,
    borderWidth: StyleSheet.hairlineWidth,
  },
  link: { fontSize: 12, fontWeight: '600' },
});
