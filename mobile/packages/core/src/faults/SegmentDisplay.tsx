/**
 * A seven-segment display as the elevator card shows it: lit bars in amber on the navy panel (the web's
 * SegmentDisplay in frontend-client/components/fault-codes). With `onToggle` every bar is a switch with a
 * finger-sized area; without it, one picture.
 */
import { useEffect, useRef } from 'react';
import { Animated, Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { useReducedMotion } from '../ui/motion';
import { useTheme } from '../ui/theme';
import { BARS, DISPLAY_BOX, FLASHING_DIGIT, type BarId } from './reader';

export interface SegmentDisplayProps {
  /** Lit bars, e.g. "ABF". */
  lit: string;
  /** The floor number that appears and disappears, instead of a fixed shape. */
  flashing?: boolean;
  /** Height of the bars themselves, in dp; the touch areas reach a little past them. */
  height: number;
  label: string;
  onToggle?: (bar: BarId) => void;
  /** Name of a bar for screen readers (with onToggle). */
  barName?: (bar: (typeof BARS)[number]) => string;
  style?: StyleProp<ViewStyle>;
}

export function SegmentDisplay({ lit, flashing = false, height, label, onToggle, barName, style }: SegmentDisplayProps) {
  const c = useTheme().colors;
  const opacity = useFlash(flashing);
  const k = height / DISPLAY_BOX.height;
  const [padX, padY] = onToggle ? [DISPLAY_BOX.touchX, DISPLAY_BOX.touchY] : [0, 0];
  const bars = flashing ? FLASHING_DIGIT : lit;
  const box = { width: (DISPLAY_BOX.width + 2 * padX) * k, height: (DISPLAY_BOX.height + 2 * padY) * k };
  return (
    <Animated.View
      accessible={!onToggle}
      accessibilityRole={onToggle ? undefined : 'image'}
      accessibilityLabel={onToggle ? undefined : label}
      style={[styles.box, box, { opacity }, style]}
    >
      {BARS.map((b) => {
        const on = bars.includes(b.id);
        const [x, y, w, h] = b.bar;
        const bar = { width: w * k, height: h * k, borderRadius: Math.max(1.5, 5 * k), backgroundColor: on ? c.signal : c.ink3 };
        if (!onToggle) return <View key={b.id} style={[styles.abs, bar, { start: x * k, top: y * k }]} />;
        const [tx, ty, tw, th] = b.touch;
        return (
          <Pressable
            key={b.id}
            onPress={() => onToggle(b.id)}
            accessibilityRole="switch"
            accessibilityState={{ checked: on }}
            accessibilityLabel={barName?.(b)}
            style={[styles.abs, { start: (tx + padX) * k, top: (ty + padY) * k, width: tw * k, height: th * k }]}
          >
            {({ pressed }) => <View style={[styles.abs, bar, { start: (x - tx) * k, top: (y - ty) * k, opacity: pressed ? 0.7 : 1 }]} />}
          </Pressable>
        );
      })}
    </Animated.View>
  );
}

/** The slow blink of a floor number that comes and goes; steady when the phone asks for less motion. */
function useFlash(on: boolean) {
  const reduce = useReducedMotion();
  const opacity = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    if (!on || reduce) {
      opacity.setValue(1);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, { toValue: 0.35, duration: 700, useNativeDriver: true }),
        Animated.timing(opacity, { toValue: 1, duration: 700, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => {
      loop.stop();
      opacity.setValue(1);
    };
  }, [on, opacity, reduce]);
  return opacity;
}

/** The display as a small tile next to a code. */
export function SegmentTile({ lit, flashing, label }: { lit: string; flashing?: boolean; label: string }) {
  const theme = useTheme();
  return (
    <View style={[styles.tile, { backgroundColor: theme.colors.ink, borderRadius: theme.radius.md }]}>
      <SegmentDisplay lit={lit} flashing={flashing} label={label} height={46} />
    </View>
  );
}

const styles = StyleSheet.create({
  // The bars are a drawing: left to right in Arabic too, so `start` below is the left side.
  box: { direction: 'ltr' },
  abs: { position: 'absolute' },
  tile: { width: 48, height: 64, alignItems: 'center', justifyContent: 'center' },
});
