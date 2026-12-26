import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  Modal,
  PanResponder,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
  type GestureResponderEvent,
} from 'react-native';
import { Image } from 'expo-image';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import { savePhotoToDevice } from '../lib/savePhoto';
import { useTheme } from '../lib/theme';
import { radius, space } from '../theme';

const MIN_SCALE = 1;
const MAX_SCALE = 4;
const DOUBLE_TAP_SCALE = 2.5;

function touchDistance(e: GestureResponderEvent): number {
  const touches = e.nativeEvent.touches;
  if (!touches || touches.length < 2) return 0;
  const dx = touches[0].pageX - touches[1].pageX;
  const dy = touches[0].pageY - touches[1].pageY;
  return Math.hypot(dx, dy);
}

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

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
  const [boxSize, setBoxSize] = useState({ width: 320, height: 420 });
  const boxSizeRef = useRef(boxSize);
  boxSizeRef.current = boxSize;

  // Animated transform state
  const scaleAnim = useRef(new Animated.Value(1)).current;
  const translateXAnim = useRef(new Animated.Value(0)).current;
  const translateYAnim = useRef(new Animated.Value(0)).current;

  // Mutable refs for gesture tracking without re-rendering on every frame
  const scaleRef = useRef(1);
  const txRef = useRef(0);
  const tyRef = useRef(0);
  const pinchStartDist = useRef<number | null>(null);
  const pinchStartScale = useRef(1);
  const panStartX = useRef(0);
  const panStartY = useRef(0);
  const lastTapAt = useRef(0);
  const isPinching = useRef(false);

  function animateTo(nextScale: number, nextX: number, nextY: number) {
    scaleRef.current = nextScale;
    txRef.current = nextX;
    tyRef.current = nextY;
    Animated.parallel([
      Animated.spring(scaleAnim, { toValue: nextScale, useNativeDriver: true, friction: 7, tension: 70 }),
      Animated.spring(translateXAnim, { toValue: nextX, useNativeDriver: true, friction: 7, tension: 70 }),
      Animated.spring(translateYAnim, { toValue: nextY, useNativeDriver: true, friction: 7, tension: 70 }),
    ]).start();
  }

  function resetZoom() {
    scaleRef.current = 1;
    txRef.current = 0;
    tyRef.current = 0;
    pinchStartDist.current = null;
    isPinching.current = false;
    scaleAnim.setValue(1);
    translateXAnim.setValue(0);
    translateYAnim.setValue(0);
  }

  useEffect(() => {
    if (!visible) resetZoom();
  }, [visible, photoUrl]);

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: (e, gs) =>
        e.nativeEvent.touches.length >= 2 ||
        scaleRef.current > 1.02 ||
        Math.abs(gs.dx) > 4 ||
        Math.abs(gs.dy) > 4,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: (e) => {
        const touches = e.nativeEvent.touches;
        if (touches.length >= 2) {
          isPinching.current = true;
          pinchStartDist.current = touchDistance(e);
          pinchStartScale.current = scaleRef.current;
          return;
        }
        isPinching.current = false;
        pinchStartDist.current = null;
        panStartX.current = txRef.current;
        panStartY.current = tyRef.current;
      },
      onPanResponderMove: (e, gs) => {
        const touches = e.nativeEvent.touches;
        if (touches.length >= 2) {
          const dist = touchDistance(e);
          if (!isPinching.current || !pinchStartDist.current) {
            isPinching.current = true;
            pinchStartDist.current = dist;
            pinchStartScale.current = scaleRef.current;
            return;
          }
          if (pinchStartDist.current > 0) {
            const raw = pinchStartScale.current * (dist / pinchStartDist.current);
            const nextScale = clamp(raw, 0.85, MAX_SCALE);
            scaleRef.current = nextScale;
            scaleAnim.setValue(nextScale);
          }
          return;
        }

        // Single-finger pan when zoomed in
        if (!isPinching.current && scaleRef.current > 1.02) {
          const maxX = ((scaleRef.current - 1) * boxSizeRef.current.width) / 2;
          const maxY = ((scaleRef.current - 1) * boxSizeRef.current.height) / 2;
          const nextX = clamp(panStartX.current + gs.dx, -maxX - 30, maxX + 30);
          const nextY = clamp(panStartY.current + gs.dy, -maxY - 30, maxY + 30);
          txRef.current = nextX;
          tyRef.current = nextY;
          translateXAnim.setValue(nextX);
          translateYAnim.setValue(nextY);
        }
      },
      onPanResponderRelease: (_e, gs) => {
        // Detect double-tap to toggle zoom
        const isTap = !isPinching.current && Math.abs(gs.dx) < 6 && Math.abs(gs.dy) < 6;
        if (isTap) {
          const now = Date.now();
          if (now - lastTapAt.current < 280) {
            lastTapAt.current = 0;
            if (scaleRef.current > 1.1) {
              animateTo(1, 0, 0);
            } else {
              animateTo(DOUBLE_TAP_SCALE, 0, 0);
            }
            return;
          }
          lastTapAt.current = now;
        }

        isPinching.current = false;
        pinchStartDist.current = null;

        if (scaleRef.current <= MIN_SCALE + 0.02) {
          animateTo(1, 0, 0);
          return;
        }

        const clampedScale = clamp(scaleRef.current, MIN_SCALE, MAX_SCALE);
        const maxX = ((clampedScale - 1) * boxSizeRef.current.width) / 2;
        const maxY = ((clampedScale - 1) * boxSizeRef.current.height) / 2;
        const clampedX = clamp(txRef.current, -maxX, maxX);
        const clampedY = clamp(tyRef.current, -maxY, maxY);
        animateTo(clampedScale, clampedX, clampedY);
      },
      onPanResponderTerminate: () => {
        isPinching.current = false;
        pinchStartDist.current = null;
        if (scaleRef.current < MIN_SCALE) animateTo(1, 0, 0);
      },
    }),
  ).current;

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
    resetZoom();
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

          <View
            style={[
              styles.imageWrap,
              Platform.OS === 'web'
                ? // @ts-expect-error touchAction is valid on react-native-web
                  { touchAction: 'none', userSelect: 'none' }
                : null,
            ]}
            onLayout={(e) => {
              const { width, height } = e.nativeEvent.layout;
              if (width > 0 && height > 0) setBoxSize({ width, height });
            }}
            {...panResponder.panHandlers}
          >
            {photoUrl ? (
              <Animated.View
                style={[
                  StyleSheet.absoluteFill,
                  {
                    transform: [
                      { translateX: translateXAnim },
                      { translateY: translateYAnim },
                      { scale: scaleAnim },
                    ],
                  },
                ]}
              >
                <Image
                  source={{ uri: photoUrl, cacheKey }}
                  cachePolicy="memory-disk"
                  style={StyleSheet.absoluteFill}
                  contentFit="contain"
                />
              </Animated.View>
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
              <Text style={{ color: colors.textDim, fontSize: 12, flex: 1 }} numberOfLines={1}>
                Pinch or double-tap to zoom
              </Text>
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
    overflow: 'hidden',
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
