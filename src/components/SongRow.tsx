import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import Svg, { Path, Rect } from 'react-native-svg';
import { useAudio } from '../lib/audio';
import { spotifySearchUrl } from '../lib/itunes';
import { colors, radius, space } from '../theme';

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
  const { current, toggle } = useAudio();
  const playing = current === playKey;

  return (
    <View style={styles.wrap}>
      <Pressable
        onPress={() => toggle(playKey, previewUrl)}
        style={({ pressed }) => [
          styles.row,
          playing && styles.rowPlaying,
          pressed && { opacity: 0.92, transform: [{ scale: 0.99 }] },
        ]}
        accessibilityRole="button"
        accessibilityLabel={`${playing ? 'Pause' : 'Play'} ${trackName} by ${artistName}`}
      >
        {artworkUrl ? (
          <Image source={{ uri: artworkUrl }} style={styles.art} />
        ) : (
          <View style={styles.art} />
        )}
        <View style={{ flex: 1 }}>
          <Text numberOfLines={1} style={[styles.track, playing && { color: colors.accent }]}>
            {trackName}
          </Text>
          <Text numberOfLines={1} style={styles.artist}>
            {artistName}
          </Text>
        </View>
        <View style={[styles.playBtn, playing && { backgroundColor: colors.accent }]}>
          {playing ? (
            <Svg width={14} height={14} viewBox="0 0 14 14">
              <Rect x={2.5} y={2} width={3} height={10} rx={1} fill={colors.bg} />
              <Rect x={8.5} y={2} width={3} height={10} rx={1} fill={colors.bg} />
            </Svg>
          ) : (
            <Svg width={14} height={14} viewBox="0 0 14 14">
              <Path d="M4 2.2 L12 7 L4 11.8 Z" fill={colors.text} />
            </Svg>
          )}
        </View>
      </Pressable>
      {showLinks ? (
        <View style={styles.links}>
          <Pressable
            onPress={() => Linking.openURL(spotifySearchUrl(trackName, artistName))}
            style={({ pressed }) => [styles.linkChip, pressed && { opacity: 0.75 }]}
            hitSlop={6}
          >
            <Text style={styles.link}>Spotify</Text>
          </Pressable>
          {trackViewUrl ? (
            <Pressable
              onPress={() => Linking.openURL(trackViewUrl)}
              style={({ pressed }) => [styles.linkChip, pressed && { opacity: 0.75 }]}
              hitSlop={6}
            >
              <Text style={styles.link}>Apple Music</Text>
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
    backgroundColor: colors.scrim,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.borderStrong,
    padding: space(2),
    paddingRight: space(3),
  },
  rowPlaying: {
    borderColor: 'rgba(255,181,71,0.55)',
  },
  art: {
    width: 48,
    height: 48,
    borderRadius: radius.sm,
    backgroundColor: colors.surfaceHigh,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
  },
  track: { color: colors.text, fontSize: 15, fontWeight: '600', letterSpacing: -0.1 },
  artist: { color: colors.textDim, fontSize: 13, marginTop: 2 },
  playBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.surfaceHigh,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.borderStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  links: { flexDirection: 'row', gap: space(2), paddingHorizontal: space(1) },
  linkChip: {
    paddingHorizontal: space(3),
    paddingVertical: space(1),
    borderRadius: radius.pill,
    backgroundColor: colors.scrim,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.borderStrong,
  },
  link: { color: colors.text, fontSize: 12, fontWeight: '600' },
});
