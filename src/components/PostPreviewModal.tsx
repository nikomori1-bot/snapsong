import { useRef, type ComponentRef } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { BlurTargetView } from 'expo-blur';
import { Image } from 'expo-image';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import type { Track } from '../lib/itunes';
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
  onShare,
  onClose,
}: {
  visible: boolean;
  photoUri: string | null;
  track: Track | null;
  caption?: string | null;
  me?: Profile | null;
  posting?: boolean;
  onShare?: () => void;
  onClose: () => void;
}) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const targetRef = useRef<ComponentRef<typeof View> | null>(null);

  return (
    <Modal
      visible={visible && !!photoUri}
      animationType="fade"
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={onClose}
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
            <Svg width="100%" height={240} viewBox="0 0 100 240" preserveAspectRatio="none">
              <Defs>
                <LinearGradient id="prevBotGrad" x1="0" y1="0" x2="0" y2="1">
                  <Stop offset="0" stopColor="#000000" stopOpacity="0" />
                  <Stop offset="1" stopColor="#000000" stopOpacity="0.72" />
                </LinearGradient>
              </Defs>
              <Rect x="0" y="0" width="100" height="240" fill="url(#prevBotGrad)" />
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
                onPress={onClose}
                style={({ pressed }) => [styles.closeBtn, pressed && { opacity: 0.78 }]}
                hitSlop={6}
              >
                <Text style={styles.closeText}>Close</Text>
              </Pressable>
            </GlassView>
          </View>

          <View style={[styles.bottom, { bottom: Math.max(insets.bottom, 16) + 12 }]}>
            {track?.previewUrl ? (
              <SongRow
                playKey={`post-preview-${track.trackId}`}
                trackName={track.trackName}
                artistName={track.artistName}
                artworkUrl={track.artworkUrl100}
                previewUrl={track.previewUrl}
                trackViewUrl={track.trackViewUrl}
                overMedia
              />
            ) : null}
            <ExpandableCaption caption={caption} overMedia />
            {onShare && track?.previewUrl ? (
              <Button
                label="Share with friends"
                onPress={() => {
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
  bottomScrim: { position: 'absolute', bottom: 0, left: 0, right: 0, height: 240 },
  top: {
    position: 'absolute',
    left: 14,
    right: 14,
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
  },
});
