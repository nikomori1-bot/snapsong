import { useState } from 'react';
import {
  LayoutAnimation,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  UIManager,
  View,
} from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { useTheme } from '../lib/theme';

if (Platform.OS === 'android' && UIManager.setLayoutAnimationEnabledExperimental) {
  UIManager.setLayoutAnimationEnabledExperimental(true);
}

const LINE_HEIGHT = 20;
const COLLAPSED_HEIGHT = 33; // 1 full line + fading peek of line 2

export function ExpandableCaption({
  caption,
  overMedia = false,
}: {
  caption?: string | null;
  overMedia?: boolean;
}) {
  const { colors } = useTheme();
  const [expanded, setExpanded] = useState(false);
  const [isMultiLine, setIsMultiLine] = useState(false);

  const text = caption?.trim();
  if (!text) return null;

  const textColor = overMedia ? '#FFFFFF' : colors.text;
  const fadeColor = overMedia ? '#000000' : colors.surface;

  function toggle() {
    if (!isMultiLine && !expanded) return;
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setExpanded((prev) => !prev);
  }

  return (
    <Pressable
      onPress={toggle}
      disabled={!isMultiLine && !expanded}
      accessibilityRole={isMultiLine ? 'button' : undefined}
      accessibilityLabel={expanded ? 'Collapse caption' : 'Expand caption'}
      style={[
        styles.wrap,
        !overMedia && styles.wrapCard,
      ]}
    >
      <View style={!expanded && isMultiLine ? { maxHeight: COLLAPSED_HEIGHT, overflow: 'hidden' } : undefined}>
        <Text
          onTextLayout={(e) => {
            if (e.nativeEvent.lines.length > 1 && !isMultiLine) {
              setIsMultiLine(true);
            }
          }}
          style={[
            styles.text,
            { color: textColor },
            overMedia && styles.textShadow,
          ]}
        >
          {text}
        </Text>

        {!expanded && isMultiLine ? (
          <View pointerEvents="none" style={styles.fadeOverlay}>
            <Svg width="100%" height={20} viewBox="0 0 100 20" preserveAspectRatio="none">
              <Defs>
                <LinearGradient id="capFade" x1="0" y1="0" x2="0" y2="1">
                  <Stop offset="0" stopColor={fadeColor} stopOpacity="0" />
                  <Stop offset="1" stopColor={fadeColor} stopOpacity={overMedia ? '0.88' : '1'} />
                </LinearGradient>
              </Defs>
              <Rect x="0" y="0" width="100" height="20" fill="url(#capFade)" />
            </Svg>
          </View>
        ) : null}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wrap: {
    paddingHorizontal: 4,
    paddingTop: 4,
  },
  wrapCard: {
    paddingHorizontal: 2,
    paddingTop: 0,
  },
  text: {
    fontSize: 14,
    lineHeight: LINE_HEIGHT,
    fontWeight: '400',
  },
  textShadow: {
    textShadowColor: 'rgba(0,0,0,0.65)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 4,
  },
  fadeOverlay: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: 20,
  },
});
