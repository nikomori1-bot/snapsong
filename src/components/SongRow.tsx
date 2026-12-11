import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { useAudio } from '../lib/audio';
import { spotifySearchUrl } from '../lib/itunes';
import { colors, space } from '../theme';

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
        style={styles.row}
        accessibilityRole="button"
        accessibilityLabel={`${playing ? 'Pause' : 'Play'} ${trackName} by ${artistName}`}
      >
        {artworkUrl ? <Image source={{ uri: artworkUrl }} style={styles.art} /> : <View style={styles.art} />}
        <View style={{ flex: 1 }}>
          <Text numberOfLines={1} style={styles.track}>
            {playing ? '♫ ' : '♪ '}
            {trackName}
          </Text>
          <Text numberOfLines={1} style={styles.artist}>
            {artistName}
          </Text>
        </View>
        <View style={[styles.playBtn, playing && { backgroundColor: colors.accent }]}>
          <Text style={[styles.playIcon, playing && { color: colors.bg }]}>{playing ? '❚❚' : '▶'}</Text>
        </View>
      </Pressable>
      {showLinks ? (
        <View style={styles.links}>
          <Pressable onPress={() => Linking.openURL(spotifySearchUrl(trackName, artistName))} hitSlop={8}>
            <Text style={styles.link}>Open in Spotify</Text>
          </Pressable>
          {trackViewUrl ? (
            <Pressable onPress={() => Linking.openURL(trackViewUrl)} hitSlop={8}>
              <Text style={styles.link}>Open in Apple Music</Text>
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
    borderRadius: 16,
    padding: space(2),
  },
  art: { width: 44, height: 44, borderRadius: 8, backgroundColor: colors.surfaceHigh },
  track: { color: colors.text, fontSize: 15, fontWeight: '600' },
  artist: { color: colors.textDim, fontSize: 13, marginTop: 2 },
  playBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.surfaceHigh,
    alignItems: 'center',
    justifyContent: 'center',
  },
  playIcon: { color: colors.text, fontSize: 14, fontWeight: '700' },
  links: { flexDirection: 'row', gap: space(5), paddingHorizontal: space(1) },
  link: { color: colors.text, fontSize: 13, fontWeight: '600', textDecorationLine: 'underline' },
});
