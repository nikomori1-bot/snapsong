import { useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Image } from 'expo-image';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import { savePhotoToDevice } from '../lib/savePhoto';
import { useTheme } from '../lib/theme';
import { radius, space } from '../theme';

export function PhotoViewerModal({
  visible,
  photoUrl,
  cacheKey,
  label,
  onClose,
}: {
  visible: boolean;
  photoUrl?: string | null;
  cacheKey?: string;
  label?: string;
  onClose: () => void;
}) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState<{ text: string; ok: boolean } | null>(null);

  async function saveToGallery() {
    if (!photoUrl || saving) return;
    setSaving(true);
    setStatus(null);
    try {
      const result = await savePhotoToDevice(photoUrl);
      setStatus(result);
    } catch {
      setStatus({ text: "Couldn't save photo. Try again.", ok: false });
    } finally {
      setSaving(false);
    }
  }

  function close() {
    setStatus(null);
    onClose();
  }

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={close}
    >
      <View
        style={[
          styles.backdrop,
          {
            paddingTop: insets.top + space(4),
            paddingBottom: Math.max(insets.bottom, space(4)) + space(2),
          },
        ]}
      >
        <Pressable style={StyleSheet.absoluteFill} onPress={close} />

        {/* Inset rounded card so it feels near-fullscreen while staying clearly inside the app */}
        <View
          style={[
            styles.card,
            {
              backgroundColor: colors.surface,
              borderColor: colors.borderStrong,
            },
          ]}
        >
          <View style={[styles.header, { borderBottomColor: colors.border }]}>
            <Text style={[styles.title, { color: colors.text }]} numberOfLines={1}>
              {label ?? 'Photo'}
            </Text>
            <Pressable
              onPress={close}
              hitSlop={10}
              style={[styles.closeBtn, { backgroundColor: colors.surfaceHigh }]}
              accessibilityRole="button"
              accessibilityLabel="Close photo viewer"
            >
              <Svg width={16} height={16} viewBox="0 0 24 24" fill="none">
                <Path
                  d="M6 6l12 12M18 6L6 18"
                  stroke={colors.text}
                  strokeWidth={2.2}
                  strokeLinecap="round"
                />
              </Svg>
            </Pressable>
          </View>

          <View style={styles.imageWrap}>
            {photoUrl ? (
              <Image
                source={{ uri: photoUrl, cacheKey }}
                cachePolicy="memory-disk"
                style={StyleSheet.absoluteFill}
                contentFit="contain"
              />
            ) : null}
          </View>

          <View style={[styles.footer, { borderTopColor: colors.border }]}>
            {status ? (
              <Text
                style={{
                  color: status.ok ? colors.accent : colors.danger,
                  fontSize: 13,
                  fontWeight: '600',
                  flex: 1,
                }}
                numberOfLines={1}
              >
                {status.text}
              </Text>
            ) : (
              <View style={{ flex: 1 }} />
            )}

            <Pressable
              onPress={saveToGallery}
              disabled={saving || !photoUrl}
              style={({ pressed }) => [
                styles.saveBtn,
                { backgroundColor: colors.accent },
                (saving || !photoUrl) && { opacity: 0.5 },
                pressed && { opacity: 0.85 },
              ]}
              accessibilityRole="button"
              accessibilityLabel="Save photo to gallery"
            >
              {saving ? (
                <ActivityIndicator color={colors.accentText} size="small" />
              ) : (
                <>
                  <Svg width={16} height={16} viewBox="0 0 24 24" fill="none">
                    <Path
                      d="M12 4v11m0 0-4-4m4 4 4-4M5 19h14"
                      stroke={colors.accentText}
                      strokeWidth={2.2}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </Svg>
                  <Text style={{ color: colors.accentText, fontSize: 14, fontWeight: '700' }}>
                    Save
                  </Text>
                </>
              )}
            </Pressable>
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
    paddingHorizontal: space(3),
    justifyContent: 'center',
  },
  card: {
    flex: 1,
    maxHeight: '86%',
    borderRadius: radius.sheet,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space(3),
    paddingHorizontal: space(4),
    paddingVertical: space(3),
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  title: { fontSize: 16, fontWeight: '600', flex: 1 },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  imageWrap: {
    flex: 1,
    backgroundColor: '#000000',
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space(3),
    paddingHorizontal: space(4),
    paddingVertical: space(3),
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  saveBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: space(4),
    minHeight: 40,
    borderRadius: radius.pill,
  },
});
