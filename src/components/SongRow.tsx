import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import Svg, { Circle, Path, Rect } from 'react-native-svg';
import { useAudio, useAudioProgress } from '../lib/audio';
import { spotifySearchUrl } from '../lib/itunes';
import { useTheme } from '../lib/theme';
import { GlassView } from './GlassView';
import { radius, space } from '../theme';

const RING_SIZE = 44;
const RING_STROKE = 2.5;
const RING_R = (RING_SIZE - RING_STROKE) / 2;
const RING_CIRC = 2 * Math.PI * RING_R;

function ProgressRing({ trackColor, color }: { trackColor: string; color: string }) {
  const progress = useAudioProgress();
  return (
    <Svg width={RING_SIZE} height={RING_SIZE} style={styles.ringSvg}>
      <Circle
        cx={RING_SIZE / 2}
        cy={RING_SIZE / 2}
        r={RING_R}
        stroke={trackColor}
        strokeWidth={RING_STROKE}
        fill="none"
      />
      <Circle
        cx={RING_SIZE / 2}
        cy={RING_SIZE / 2}
        r={RING_R}
        stroke={color}
        strokeWidth={RING_STROKE}
        fill="none"
        strokeLinecap="round"
        strokeDasharray={`${RING_CIRC} ${RING_CIRC}`}
        strokeDashoffset={RING_CIRC * (1 - progress)}
        transform={`rotate(-90 ${RING_SIZE / 2} ${RING_SIZE / 2})`}
      />
    </Svg>
  );
}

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
  /** Use real-blur clear Liquid Glass styling when floating over a photo. */
  overMedia?: boolean;
}) {
  const { colors } = useTheme();
  const { current, toggle } = useAudio();
  const playing = current === playKey;

  const titleColor = overMedia ? '#FFFFFF' : playing ? colors.accent : colors.text;
  const artistColor = overMedia ? 'rgba(255,255,255,0.78)' : colors.textDim;
  const playBg = playing ? colors.accent : overMedia ? 'rgba(255,255,255,0.22)' : colors.surface;
  const playGlyph = playing ? colors.accentText : overMedia ? '#FFFFFF' : colors.text;

  const content = (
    <Pressable
      onPress={() => toggle(playKey, previewUrl)}
      style={({ pressed }) => [
        styles.rowInner,
        !overMedia && {
          backgroundColor: colors.surfaceHigh,
          borderRadius: radius.lg,
          borderWidth: StyleSheet.hairlineWidth,
          borderColor: playing ? colors.accent : colors.border,
        },
        pressed && { opacity: 0.88, transform: [{ scale: 0.99 }] },
      ]}
      accessibilityRole="button"
      accessibilityLabel={`${playing ? 'Pause' : 'Play'} ${trackName} by ${artistName}`}
    >
      {artworkUrl ? (
        <Image
          source={{ uri: artworkUrl }}
          cachePolicy="memory-disk"
          style={[
            styles.art,
            {
              backgroundColor: 'rgba(255,255,255,0.08)',
              borderColor: overMedia ? 'rgba(255,255,255,0.22)' : colors.border,
            },
          ]}
        />
      ) : (
        <View
          style={[
            styles.art,
            {
              backgroundColor: 'rgba(255,255,255,0.08)',
              borderColor: overMedia ? 'rgba(255,255,255,0.22)' : colors.border,
            },
          ]}
        />
      )}
      <View style={{ flex: 1 }}>
        <Text numberOfLines={1} style={[styles.track, { color: titleColor }]}>
          {trackName}
        </Text>
        <Text numberOfLines={1} style={[styles.artist, { color: artistColor }]}>
          {artistName}
        </Text>
      </View>
      <View style={styles.playBtnWrap}>
        {playing ? (
          <ProgressRing
            trackColor={overMedia ? 'rgba(255,255,255,0.28)' : colors.borderStrong}
            color={overMedia ? '#FFFFFF' : colors.accent}
          />
        ) : null}
        <View style={[styles.playBtn, { backgroundColor: playBg }]}>
          {playing ? (
            <Svg width={13} height={13} viewBox="0 0 14 14">
              <Rect x={2.5} y={2} width={3} height={10} rx={1} fill={playGlyph} />
              <Rect x={8.5} y={2} width={3} height={10} rx={1} fill={playGlyph} />
            </Svg>
          ) : (
            <Svg width={14} height={14} viewBox="0 0 14 14">
              <Path d="M4 2.2 L12 7 L4 11.8 Z" fill={playGlyph} />
            </Svg>
          )}
        </View>
      </View>
    </Pressable>
  );

  return (
    <View style={styles.wrap}>
      {overMedia ? (
        <GlassView
          borderRadius={radius.lg}
          overMedia
          intensity={30}
          activeBorderColor={playing ? colors.accent : undefined}
        >
          {content}
        </GlassView>
      ) : (
        content
      )}

      {showLinks ? (
        <View style={styles.links}>
          {overMedia ? (
            <GlassView borderRadius={radius.pill} overMedia intensity={24}>
              <Pressable
                onPress={() => Linking.openURL(spotifySearchUrl(trackName, artistName))}
                style={({ pressed }) => [styles.linkChip, pressed && { opacity: 0.72 }]}
                hitSlop={6}
              >
                <Text style={[styles.link, { color: '#FFFFFF' }]}>Spotify</Text>
              </Pressable>
            </GlassView>
          ) : (
            <Pressable
              onPress={() => Linking.openURL(spotifySearchUrl(trackName, artistName))}
              style={({ pressed }) => [
                styles.linkChip,
                { backgroundColor: colors.surfaceHigh, borderRadius: radius.pill, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border },
                pressed && { opacity: 0.72 },
              ]}
              hitSlop={6}
            >
              <Text style={[styles.link, { color: colors.text }]}>Spotify</Text>
            </Pressable>
          )}
          {trackViewUrl ? (
            overMedia ? (
              <GlassView borderRadius={radius.pill} overMedia intensity={24}>
                <Pressable
                  onPress={() => Linking.openURL(trackViewUrl)}
                  style={({ pressed }) => [styles.linkChip, pressed && { opacity: 0.72 }]}
                  hitSlop={6}
                >
                  <Text style={[styles.link, { color: '#FFFFFF' }]}>Apple Music</Text>
                </Pressable>
              </GlassView>
            ) : (
              <Pressable
                onPress={() => Linking.openURL(trackViewUrl)}
                style={({ pressed }) => [
                  styles.linkChip,
                  { backgroundColor: colors.surfaceHigh, borderRadius: radius.pill, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border },
                  pressed && { opacity: 0.72 },
                ]}
                hitSlop={6}
              >
                <Text style={[styles.link, { color: colors.text }]}>Apple Music</Text>
              </Pressable>
            )
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: space(2) },
  rowInner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space(3),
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
  playBtnWrap: {
    width: RING_SIZE,
    height: RING_SIZE,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ringSvg: {
    position: 'absolute',
    top: 0,
    left: 0,
  },
  playBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  links: { flexDirection: 'row', gap: space(2), paddingHorizontal: 2 },
  linkChip: {
    paddingHorizontal: 13,
    paddingVertical: 6,
  },
  link: { fontSize: 12, fontWeight: '600' },
});
