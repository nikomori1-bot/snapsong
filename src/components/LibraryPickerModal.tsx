import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { Image } from 'expo-image';
import * as MediaLibrary from 'expo-media-library';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { israelHourOn } from '../lib/israelTime';
import { useTheme } from '../lib/theme';
import { radius, space } from '../theme';

type ThumbItem = {
  id: string;
  uri: string;
};

const FETCH_LIMIT = 120;
const GAP = 2;
const COLS = 3;

export function LibraryPickerModal({
  visible,
  onSelect,
  onOpenSystemPicker: _onOpenSystemPicker,
  onClose,
}: {
  visible: boolean;
  onSelect: (uri: string) => void;
  onOpenSystemPicker: () => void;
  onClose: () => void;
}) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const tileSize = Math.floor((width - GAP * (COLS + 1)) / COLS);

  const [items, setItems] = useState<ThumbItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [holdPreviewUri, setHoldPreviewUri] = useState<string | null>(null);

  const loadTodayPhotos = useCallback(async () => {
    const startOfTodayMs = israelHourOn(0, 0).getTime();
    const assets = await new MediaLibrary.Query()
      .eq(MediaLibrary.AssetField.MEDIA_TYPE, MediaLibrary.MediaType.IMAGE)
      .orderBy({ key: MediaLibrary.AssetField.CREATION_TIME, ascending: false })
      .limit(FETCH_LIMIT)
      .exe();

    const todaysAssets: ThumbItem[] = [];
    for (const asset of assets) {
      const rawTime = await asset.getCreationTime();
      if (rawTime == null) continue;
      // Normalize seconds vs milliseconds across Android/iOS media stores.
      const createdMs = rawTime > 1e12 ? rawTime : rawTime * 1000;
      if (createdMs < startOfTodayMs) break; // sorted newest-first
      try {
        const uri = await asset.getUri();
        todaysAssets.push({ id: asset.id, uri });
      } catch {
        todaysAssets.push({ id: asset.id, uri: asset.id });
      }
    }

    setItems(todaysAssets);
  }, []);

  useEffect(() => {
    if (!visible) {
      setHoldPreviewUri(null);
      return;
    }
    let cancelled = false;
    setLoading(true);
    setError(null);
    MediaLibrary.requestPermissionsAsync(false)
      .then(async (perm) => {
        if (cancelled) return;
        if (!perm.granted) {
          setError('Photo library permission is needed to show photos taken today.');
          return;
        }
        await loadTodayPhotos();
      })
      .catch(() => {
        if (!cancelled) setError("Couldn't load today's photos.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [visible, loadTodayPhotos]);

  return (
    <Modal
      visible={visible}
      animationType="slide"
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={onClose}
    >
      <View style={[styles.screen, { backgroundColor: colors.bg, paddingTop: insets.top }]}>
        <View style={[styles.header, { borderBottomColor: colors.border }]}>
          <Pressable onPress={onClose} hitSlop={10}>
            <Text style={[styles.headerBtn, { color: colors.textDim }]}>Cancel</Text>
          </Pressable>
          <View style={{ alignItems: 'center' }}>
            <Text style={[styles.title, { color: colors.text }]}>Today's photos</Text>
            <Text style={{ color: colors.textDim, fontSize: 11 }}>Hold any photo to preview</Text>
          </View>
          <View style={{ width: 52 }} />
        </View>

        {loading ? (
          <View style={styles.center}>
            <ActivityIndicator color={colors.accent} />
          </View>
        ) : error ? (
          <View style={styles.center}>
            <Text style={{ color: colors.textDim, fontSize: 14, textAlign: 'center' }}>
              {error}
            </Text>
          </View>
        ) : (
          <FlatList
            data={items}
            keyExtractor={(item) => item.id}
            numColumns={COLS}
            contentContainerStyle={{
              padding: GAP,
              flexGrow: 1,
              paddingBottom: Math.max(insets.bottom, space(4)),
            }}
            columnWrapperStyle={items.length > 0 ? { gap: GAP, marginBottom: GAP } : undefined}
            ListEmptyComponent={
              <View style={styles.center}>
                <Text style={{ color: colors.text, fontSize: 16, fontWeight: '600', marginBottom: 6 }}>
                  No photos taken today
                </Text>
                <Text style={{ color: colors.textDim, fontSize: 13, textAlign: 'center', lineHeight: 19 }}>
                  Only photos taken today can be shared here. Take a new photo with the camera instead!
                </Text>
              </View>
            }
            renderItem={({ item }) => (
              <Pressable
                delayLongPress={220}
                onPress={() => {
                  if (holdPreviewUri) return;
                  onSelect(item.uri);
                  onClose();
                }}
                onLongPress={() => setHoldPreviewUri(item.uri)}
                onPressOut={() => {
                  if (holdPreviewUri) setHoldPreviewUri(null);
                }}
                style={({ pressed }) => [
                  {
                    width: tileSize,
                    height: tileSize,
                    backgroundColor: colors.surfaceHigh,
                  },
                  pressed && !holdPreviewUri && { opacity: 0.78 },
                ]}
                accessibilityRole="button"
                accessibilityLabel="Select photo or hold to preview"
              >
                <Image
                  source={{ uri: item.uri }}
                  cachePolicy="memory"
                  style={StyleSheet.absoluteFill}
                  contentFit="cover"
                />
              </Pressable>
            )}
          />
        )}

        {/* Full-screen hold-to-preview overlay (shows exact post framing without the song) */}
        {holdPreviewUri ? (
          <View pointerEvents="none" style={styles.holdOverlay}>
            <Image
              source={{ uri: holdPreviewUri }}
              style={StyleSheet.absoluteFill}
              contentFit="contain"
            />
            <View style={[styles.holdBadge, { top: insets.top + 16 }]}>
              <Text style={styles.holdBadgeText}>Post preview · Release to close</Text>
            </View>
          </View>
        ) : null}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: space(4),
    paddingVertical: space(3),
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  title: { fontSize: 16, fontWeight: '700' },
  headerBtn: { fontSize: 15, fontWeight: '600', width: 52 },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: space(6),
  },
  holdOverlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: '#000000',
    justifyContent: 'center',
    alignItems: 'center',
  },
  holdBadge: {
    position: 'absolute',
    alignSelf: 'center',
    backgroundColor: 'rgba(0,0,0,0.62)',
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: radius.pill,
  },
  holdBadgeText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '600',
  },
});
