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
import { useTheme } from '../lib/theme';
import { Button } from './ui';
import { radius, space } from '../theme';

type ThumbItem = {
  id: string;
  uri: string;
};

const PAGE_SIZE = 60;
const GAP = 2;
const COLS = 3;

export function LibraryPickerModal({
  visible,
  onSelect,
  onOpenSystemPicker,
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
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [holdPreviewUri, setHoldPreviewUri] = useState<string | null>(null);

  const fetchPage = useCallback(async (offset: number, replace: boolean) => {
    const assets = await new MediaLibrary.Query()
      .eq(MediaLibrary.AssetField.MEDIA_TYPE, MediaLibrary.MediaType.IMAGE)
      .orderBy({ key: MediaLibrary.AssetField.CREATION_TIME, ascending: false })
      .limit(PAGE_SIZE)
      .offset(offset)
      .exe();

    const mapped: ThumbItem[] = await Promise.all(
      assets.map(async (asset) => {
        try {
          const uri = await asset.getUri();
          return { id: asset.id, uri };
        } catch {
          return { id: asset.id, uri: asset.id };
        }
      }),
    );

    setHasMore(assets.length === PAGE_SIZE);
    setItems((prev) => (replace ? mapped : [...prev, ...mapped]));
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
          setError('Photo library permission is needed to browse photos.');
          return;
        }
        await fetchPage(0, true);
      })
      .catch(() => {
        if (!cancelled) setError("Couldn't load your photo library.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [visible, fetchPage]);

  async function loadMore() {
    if (loading || loadingMore || !hasMore) return;
    setLoadingMore(true);
    try {
      await fetchPage(items.length, false);
    } catch {
      setHasMore(false);
    } finally {
      setLoadingMore(false);
    }
  }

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
            <Text style={[styles.title, { color: colors.text }]}>Photos</Text>
            <Text style={{ color: colors.textDim, fontSize: 11 }}>Hold any photo to preview</Text>
          </View>
          <Pressable
            onPress={() => {
              onClose();
              onOpenSystemPicker();
            }}
            hitSlop={10}
          >
            <Text style={[styles.headerBtn, { color: colors.accent }]}>Albums</Text>
          </Pressable>
        </View>

        {loading ? (
          <View style={styles.center}>
            <ActivityIndicator color={colors.accent} />
          </View>
        ) : error ? (
          <View style={styles.center}>
            <Text style={{ color: colors.textDim, fontSize: 14, textAlign: 'center', marginBottom: space(4) }}>
              {error}
            </Text>
            <Button
              label="Open system picker"
              onPress={() => {
                onClose();
                onOpenSystemPicker();
              }}
            />
          </View>
        ) : (
          <FlatList
            data={items}
            keyExtractor={(item) => item.id}
            numColumns={COLS}
            onEndReached={loadMore}
            onEndReachedThreshold={0.5}
            contentContainerStyle={{
              padding: GAP,
              paddingBottom: Math.max(insets.bottom, space(4)),
            }}
            columnWrapperStyle={{ gap: GAP, marginBottom: GAP }}
            ListEmptyComponent={
              <View style={styles.center}>
                <Text style={{ color: colors.textDim, fontSize: 14 }}>No photos found.</Text>
              </View>
            }
            ListFooterComponent={
              loadingMore ? (
                <View style={{ paddingVertical: space(4), alignItems: 'center' }}>
                  <ActivityIndicator color={colors.accent} size="small" />
                </View>
              ) : undefined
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
  headerBtn: { fontSize: 15, fontWeight: '600' },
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
