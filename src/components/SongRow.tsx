import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import Svg, { Path, Rect } from 'react-native-svg';
import { useAudio } from '../lib/audio';
import { spotifySearchUrl } from '../lib/itunes';
import { useTheme } from '../lib/theme';
import { radius, space } from '../theme';

export function SongRow({
  playKey,
  trackName,
  artistName,
  artworkUrl,
  previewUrl,
  trackViewUrl,
  showLinks = true,
}: {
  playKey: string;
  trackName: string;
  artistName: string;
  artworkUrl?: string | null;
  previewUrl: string;
  trackViewUrl?: string | null;
  showLinks?: boolean;
}) {
  const { colors, isDark } = useTheme();
  const { current, toggle } = useAudio();
  const playing = current === playKey;
  const playGlyphColor = playing ? (isDark ? colors.bg : '#FFFFFF') : colors.text;

  return (
    <View style={styles.wrap}>
      <Pressable
        onPress={() => toggle(playKey, previewUrl)}
        style={({ pressed }) => [
          styles.row,
          {
            backgroundColor: colors.scrim,
            borderColor: playing ? colors.accent : colors.borderStrong,
          },
          pressed && { opacity: 0.92, transform: [{ scale: 0.99 }] },
        ]}
        accessibilityRole="button"
        accessibilityLabel={`${playing ? 'Pause' : 'Play'} ${trackName} by ${artistName}`}
      >
        {artworkUrl ? (
          <Image
            source={{ uri: artworkUrl }}
            cachePolicy="memory-disk"
            style={[styles.art, { backgroundColor: colors.surfaceHigh, borderColor: colors.border }]}
          />
        ) : (
          <View style={[styles.art, { backgroundColor: colors.surfaceHigh, borderColor: colors.border }]} />
        )}
        <View style={{ flex: 1 }}>
          <Text numberOfLines={1} style={[styles.track, { color: playing ? colors.accent : colors.text }]}>
            {trackName}
          </Text>
          <Text numberOfLines={1} style={[styles.artist, { color: colors.textDim }]}>
            {artistName}
          </Text>
        </View>
        <View
          style={[
            styles.playBtn,
            {
              backgroundColor: playing ? colors.accent : colors.surfaceHigh,
              borderColor: playing ? colors.accent : colors.borderStrong,
            },
          ]}
        >
          {playing ? (
            <Svg width={14} height={14} viewBox="0 0 14 14">
              <Rect x={2.5} y={2} width={3} height={10} rx={1} fill={playGlyphColor} />
              <Rect x={8.5} y={2} width={3} height={10} rx={1} fill={playGlyphColor} />
            </Svg>
          ) : (
            <Svg width={14} height={14} viewBox="0 0 14 14">
              <Path d="M4 2.2 L12 7 L4 11.8 Z" fill={playGlyphColor} />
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
              { backgroundColor: colors.scrim, borderColor: colors.borderStrong },
              pressed && { opacity: 0.75 },
            ]}
            hitSlop={6}
          >
            <Text style={[styles.link, { color: colors.text }]}>Spotify</Text>
          </Pressable>
          {trackViewUrl ? (
            <Pressable
              onPress={() => Linking.openURL(trackViewUrl)}
              style={({ pressed }) => [
                styles.linkChip,
                { backgroundColor: colors.scrim, borderColor: colors.borderStrong },
                pressed && { opacity: 0.75 },
              ]}
              hitSlop={6}
            >
              <Text style={[styles.link, { color: colors.text }]}>Apple Music</Text>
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
    padding: space(2),
    paddingRight: space(3),
  },
  art: {
    width: 48,
    height: 48,
    borderRadius: radius.sm,
    borderWidth: StyleSheet.hairlineWidth,
  },
  track: { fontSize: 15, fontWeight: '600', letterSpacing: -0.1 },
  artist: { fontSize: 13, marginTop: 2 },
  playBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  links: { flexDirection: 'row', gap: space(2), paddingHorizontal: space(1) },
  linkChip: {
    paddingHorizontal: space(3),
    paddingVertical: space(1),
    borderRadius: radius.pill,
    borderWidth: StyleSheet.hairlineWidth,
  },
  link: { fontSize: 12, fontWeight: '600' },
});
