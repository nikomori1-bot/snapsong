import { useEffect, useRef } from 'react';
import { Animated, Easing, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

export type FlameState = 'lit' | 'dwindling' | 'out';

/**
 * Animated living flame representing streak vitality:
 * - 'lit': bright, warm flickering multi-layer fire (posted today)
 * - 'dwindling': smaller, fading ember gently flickering (streak at risk!)
 * - 'out': calm unlit outline (no active streak)
 */
export function LivingFlame({
  state,
  size = 28,
}: {
  state: FlameState;
  size?: number;
}) {
  const pulse = useRef(new Animated.Value(0)).current;
  const sway = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    pulse.stopAnimation();
    sway.stopAnimation();

    if (state === 'out') {
      pulse.setValue(0);
      sway.setValue(0);
      return;
    }

    const pulseDur = state === 'lit' ? 680 : 1200;
    const swayDur = state === 'lit' ? 920 : 1800;

    const pLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, {
          toValue: 1,
          duration: pulseDur,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(pulse, {
          toValue: 0,
          duration: pulseDur,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ]),
    );

    const sLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(sway, {
          toValue: 1,
          duration: swayDur,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(sway, {
          toValue: -1,
          duration: swayDur,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(sway, {
          toValue: 0,
          duration: swayDur / 2,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ]),
    );

    pLoop.start();
    sLoop.start();
    return () => {
      pLoop.stop();
      sLoop.stop();
    };
  }, [state, pulse, sway]);

  const scaleY =
    state === 'lit'
      ? pulse.interpolate({ inputRange: [0, 1], outputRange: [0.94, 1.12] })
      : state === 'dwindling'
        ? pulse.interpolate({ inputRange: [0, 1], outputRange: [0.72, 0.86] })
        : 1;

  const scaleX =
    state === 'lit'
      ? pulse.interpolate({ inputRange: [0, 1], outputRange: [1.03, 0.94] })
      : state === 'dwindling'
        ? pulse.interpolate({ inputRange: [0, 1], outputRange: [0.82, 0.75] })
        : 1;

  const rotate =
    state === 'out'
      ? '0deg'
      : sway.interpolate({
          inputRange: [-1, 1],
          outputRange: state === 'lit' ? ['-5deg', '5deg'] : ['-2.5deg', '2.5deg'],
        });

  const opacity =
    state === 'lit'
      ? 1
      : state === 'dwindling'
        ? pulse.interpolate({ inputRange: [0, 1], outputRange: [0.46, 0.82] })
        : 0.35;

  const outerColor =
    state === 'lit' ? '#FF6A1A' : state === 'dwindling' ? '#C96D4B' : '#7C8780';
  const innerColor =
    state === 'lit' ? '#FFD166' : state === 'dwindling' ? '#E8A87C' : 'transparent';

  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'flex-end' }}>
      <Animated.View
        style={{
          opacity,
          transform: [
            { scaleX },
            { scaleY },
            { rotate },
          ],
        }}
      >
        <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          <Path
            d="M12.2 2c.7 3.2 4.8 5.2 4.8 10.2a5 5 0 1 1-10 0c0-1.9.7-3.4 1.8-4.7-.1 1.4.5 2.4 1.5 2.9-.3-3.1.6-6.2 1.9-8.4Z"
            fill={state === 'out' ? 'none' : outerColor}
            stroke={state === 'out' ? outerColor : 'none'}
            strokeWidth={state === 'out' ? 1.8 : 0}
            strokeLinejoin="round"
          />
          {state !== 'out' ? (
            <Path
              d="M12 10.2c1 1.6 2.3 2.5 2.3 4.6a2.3 2.3 0 1 1-4.6 0c0-1.7 1.3-3 2.3-4.6Z"
              fill={innerColor}
            />
          ) : null}
        </Svg>
      </Animated.View>
    </View>
  );
}
