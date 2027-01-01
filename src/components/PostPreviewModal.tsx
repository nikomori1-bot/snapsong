import { useEffect, useRef, type ComponentRef } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { BlurTargetView } from 'expo-blur';
import { Image } from 'expo-image';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { useAudio } from '../lib/audio';
import { largeArtwork, type Track } from '../lib/itunes';
import type { Profile } from '../lib/supabase';
import { useTheme } from '../lib/theme';
import { ExpandableCaption } from './ExpandableCaption';
import { BlurTargetContextProvider, GlassView } from './GlassView';
import { SongRow } from './SongRow';
import { Avatar, Button } from './ui';
import { radius, space } from '../theme';

export function PostPreviewModal({
  visible,
  photoUri,
  track,
  caption,
  me,
  posting = false,
  shareLabel = 'Share with friends',
  onShare,
  onClose,
}: {
  visible: boolean;
  photoUri: string | null;
  track: Track | null;
  caption?: string | null;
  me?: Profile | null;
  posting?: boolean;
  shareLabel?: string;
  onShare?: () => void;
  onClose: () => void;
}) {
  const { colors } = useTheme();
  const { play, stop } = useAudio();
  const insets = useSafeAreaInsets();
  const targetRef = useRef<ComponentRef<typeof View> | null>(null);

  const playKey = track ? `post-preview-${track.trackId}` : null;
  const previewUrl = track?.previewUrl ?? null;

  useEffect(() => {
    if (visible && photoUri && playKey && previewUrl) {
      play(playKey, previewUrl);
    } else if (!visible) {
      stop();
    }
  }, [visible, photoUri, playKey, previewUrl, play, stop]);

  const artworkUrl = track ? (largeArtwork(track.artworkUrl100) ?? track.artworkUrl100) : null;

  return (
    <Modal
      visible={visible && !!photoUri}
      animationType="fade"
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={() => {
        stop();
        onClose();
      }}
    >
      <View style={styles.screen}>
        <BlurTargetView ref={targetRef} style={StyleSheet.absoluteFill}>
          {photoUri ? (
            <Image
              source={{ uri: photoUri }}
              style={StyleSheet.absoluteFill}
              contentFit="contain"
            />
          ) : null}

          <View pointerEvents="none" style={styles.topScrim}>
            <Svg width="100%" height={140} viewBox="0 0 100 140" preserveAspectRatio="none">
              <Defs>
                <LinearGradient id="prevTopGrad" x1="0" y1="0" x2="0" y2="1">
                  <Stop offset="0" stopColor="#000000" stopOpacity="0.56" />
                  <Stop offset="1" stopColor="#000000" stopOpacity="0" />
                </LinearGradient>
              </Defs>
              <Rect x="0" y="0" width="100" height="140" fill="url(#prevTopGrad)" />
            </Svg>
          </View>
          <View pointerEvents="none" style={styles.bottomScrim}>
            <Svg width="100%" height={260} viewBox="0 0 100 260" preserveAspectRatio="none">
              <Defs>
                <LinearGradient id="prevBotGrad" x1="0" y1="0" x2="0" y2="1">
                  <Stop offset="0" stopColor="#000000" stopOpacity="0" />
                  <Stop offset="1" stopColor="#000000" stopOpacity="0.78" />
                </LinearGradient>
              </Defs>
              <Rect x="0" y="0" width="100" height="260" fill="url(#prevBotGrad)" />
            </Svg>
          </View>
        </BlurTargetView>

        <BlurTargetContextProvider targetRef={targetRef}>
          <View style={[styles.top, { top: insets.top + 14 }]}>
            <GlassView borderRadius={radius.pill} overMedia intensity={28} style={{ flexShrink: 1, minWidth: 0 }}>
              <View style={styles.authorCapsule}>
                <Avatar url={me?.avatar_url} name={me?.display_name ?? 'You'} size={30} />
                <Text style={styles.authorName} numberOfLines={1}>
                  {me?.display_name ?? 'You'}
                </Text>
                <View style={[styles.youPill, { backgroundColor: colors.accent }]}>
                  <Text style={[styles.youText, { color: colors.accentText }]}>You</Text>
                </View>
              </View>
            </GlassView>

            <GlassView borderRadius={radius.pill} overMedia intensity={28}>
              <Pressable
                onPress={() => {
                  stop();
                  onClose();
                }}
                style={({ pressed }) => [styles.closeBtn, pressed && { opacity: 0.78 }]}
                hitSlop={6}
              >
                <Text style={styles.closeText}>Close</Text>
              </Pressable>
            </GlassView>
          </View>

          <View style={[styles.bottom, { bottom: Math.max(insets.bottom, 16) + 12 }]}>
            {track ? (
              <SongRow
                playKey={playKey!}
                trackName={track.trackName}
                artistName={track.artistName}
                artworkUrl={artworkUrl}
                previewUrl={track.previewUrl ?? ''}
                trackViewUrl={track.trackViewUrl}
                overMedia
              />
            ) : (
              <GlassView borderRadius={radius.lg} overMedia intensity={26}>
                <Text style={styles.missingSongText}>Pick a song to complete your post preview.</Text>
              </GlassView>
            )}
            <ExpandableCaption caption={caption} overMedia />
            {onShare && track?.previewUrl ? (
              <Button
                label={shareLabel}
                onPress={() => {
                  stop();
                  onClose();
                  onShare();
                }}
                loading={posting}
                variant="primary"
                arrow
                style={{ marginTop: space(3) }}
              />
            ) : null}
          </View>
        </BlurTargetContextProvider>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#000000' },
  topScrim: { position: 'absolute', top: 0, left: 0, right: 0, height: 140 },
  bottomScrim: { position: 'absolute', bottom: 0, left: 0, right: 0, height: 260 },
  top: {
    position: 'absolute',
    left: 14,
    right: 14,
    zIndex: 10,
    elevation: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  authorCapsule: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 4,
    paddingLeft: 4,
    paddingRight: 12,
  },
  authorName: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '600',
    letterSpacing: -0.2,
    flexShrink: 1,
  },
  youPill: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: radius.pill,
  },
  youText: { fontSize: 11, fontWeight: '700' },
  closeBtn: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    minHeight: 36,
    justifyContent: 'center',
  },
  closeText: { color: '#FFFFFF', fontSize: 13, fontWeight: '600' },
  bottom: {
    position: 'absolute',
    left: 14,
    right: 14,
    zIndex: 10,
    elevation: 10,
  },
  missingSongText: {
    color: 'rgba(255,255,255,0.88)',
    fontSize: 13,
    fontWeight: '500',
    textAlign: 'center',
    paddingVertical: 12,
    paddingHorizontal: 14,
  },
});
