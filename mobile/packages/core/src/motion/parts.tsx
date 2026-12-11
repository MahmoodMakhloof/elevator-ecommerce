/**
 * Building blocks of the feature scenes: the stage (tap to replay, one
 * accessible image), the sealed envelope, mini cards and radiating rings.
 * Flat, identity colours from the theme; no images, no SVG.
 */

import { useState, type ReactNode } from 'react';
import { Animated, Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { useI18n } from '../i18n/I18nProvider';
import { Icon, type IconName } from '../ui/Icon';
import { Text, type TextProps } from '../ui/Text';
import { elevation, useTheme } from '../ui/theme';
import { keys, ramp, type SceneClock } from './clock';

export interface SceneProps {
  /** False parks the scene (e.g. a carousel slide that is not shown). */
  active?: boolean;
  /** Stage height in dp. */
  height?: number;
  style?: StyleProp<ViewStyle>;
  /** False when the scene sits inside a pressable card (the card navigates; no tap-to-replay). */
  replayable?: boolean;
}


/**
 * Text for scenes: never clips Arabic. Android cuts the last glyph of a tightly measured
 * line (and descenders under a fixed box), so every scene label gets a little inline
 * padding, may shrink in the row (flexShrink) and, when it is limited to N lines, scales
 * down a little before it would ever truncate with «..».
 */
export function SceneText({ numberOfLines, style, ...rest }: TextProps) {
  return (
    <Text
      {...rest}
      numberOfLines={numberOfLines}
      adjustsFontSizeToFit={numberOfLines != null}
      minimumFontScale={0.8}
      style={[{ paddingHorizontal: 2, flexShrink: 1 }, style]}
    />
  );
}

/** The scene's frame: one accessible image; a tap replays from the start. */
export function Stage({ clock, label, height, children, style, tone = 'sunken', replayable = true }: { clock: SceneClock; label: string; height: number; children: ReactNode; style?: StyleProp<ViewStyle>; tone?: 'sunken' | 'card' | 'ink'; replayable?: boolean }) {
  const theme = useTheme();
  const { t } = useI18n();
  const c = theme.colors;
  const bg = tone === 'ink' ? c.ink : tone === 'card' ? c.card : c.background;
  const frame = [styles.stage, { height, backgroundColor: bg, borderRadius: theme.radius.lg }, style];
  const drawing = (
    <View style={StyleSheet.absoluteFill} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
      {children}
      {/* Every scene is a demo on sample data: say so, so it is never mistaken for a real request/offer/order. */}
      <View pointerEvents="none" style={[styles.example, { backgroundColor: tone === 'ink' ? 'rgba(255,255,255,0.16)' : c.card, borderColor: c.divider }]}>
        <Text variant="tiny" style={{ color: tone === 'ink' ? c.onInk : c.textMuted }}>{t('common.motion.example')}</Text>
      </View>
    </View>
  );
  if (!replayable)
    return (
      <View accessible accessibilityRole="image" accessibilityLabel={label} style={frame}>
        {drawing}
      </View>
    );
  return (
    <Pressable
      onPress={clock.replay}
      disabled={clock.reduced}
      accessibilityRole="image"
      accessibilityLabel={label}
      accessibilityHint={clock.reduced ? undefined : t('common.motion.replay')}
      style={frame}
    >
      {drawing}
    </Pressable>
  );
}

/** Sealed envelope: body, flap line, the blue seal with a lock. `open` (0→1) hides the seal and lifts the flap. */
export function Envelope({ open, width = 64 }: { open?: Animated.AnimatedInterpolation<number>; width?: number }) {
  const theme = useTheme();
  const c = theme.colors;
  const h = Math.round(width * 0.6);
  const seal = Math.round(width * 0.3);
  const fade = open ? open.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }) : 1;
  const flap = Math.round(width * 0.72);
  return (
    <View style={{ width, height: h }}>
      <View style={[styles.env, { width, height: h, backgroundColor: c.actionSoft, borderColor: c.ink }]}>
        {/* the flap: a square turned 45°, its lower half is the V inside the clipped body */}
        <Animated.View style={[styles.flap, { width: flap, height: flap, top: -flap / 2, marginStart: (width - flap) / 2 - 1.5, borderColor: c.ink, opacity: fade }]} />
      </View>
      <Animated.View
        style={[
          styles.seal,
          { width: seal, height: seal, borderRadius: seal / 2, backgroundColor: c.action, top: h * 0.62 - seal / 2, marginStart: (width - seal) / 2 },
          { opacity: fade, transform: [{ scale: open ? open.interpolate({ inputRange: [0, 1], outputRange: [1, 0.3] }) : 1 }] },
        ]}
      >
        <Icon name="lock-closed" size={Math.round(seal * 0.55)} color={c.onAction} />
      </Animated.View>
    </View>
  );
}

/** A small white card row (shadow-1, radius 12). */
export function MiniCard({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const theme = useTheme();
  return <View style={[styles.mini, { backgroundColor: theme.colors.card, borderRadius: theme.radius.md }, elevation(1), style]}>{children}</View>;
}

/** Initial in a soft circle (no faces, premium rule 7). */
export function Initial({ name, size = 28 }: { name: string; size?: number }) {
  const theme = useTheme();
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: theme.colors.actionSoft, alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ color: theme.colors.actionText, fontWeight: '700', fontSize: Math.round(size * 0.45) }}>{name.slice(0, 1)}</Text>
    </View>
  );
}

/** A round icon badge. */
export function Badge({ icon, size = 40, bg, fg }: { icon: IconName; size?: number; bg: string; fg: string }) {
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: bg, alignItems: 'center', justifyContent: 'center' }}>
      <Icon name={icon} size={Math.round(size * 0.5)} color={fg} />
    </View>
  );
}

/**
 * Rings radiating from a point (request spreading to traders, urgent pulse).
 * `count` rings staggered inside each `period` ms, from `from` to `to` ms.
 */
export function Rings({ clock, size, color, from = 0, to, period = 1800, count = 3, grow = 5 }: { clock: SceneClock; size: number; color: string; from?: number; to: number; period?: number; count?: number; grow?: number }) {
  if (clock.reduced) return null;
  const out: ReactNode[] = [];
  for (let i = 0; i < count; i++) {
    const at: number[] = [];
    const sc: number[] = [];
    const op: number[] = [];
    for (let s = from + (i * period) / count; s + period <= to + 1; s += period) {
      at.push(s, s + period * 0.98, s + period);
      sc.push(1, grow, 1);
      op.push(0.8, 0, 0);
    }
    if (!at.length) continue;
    out.push(
      <Animated.View
        key={i}
        style={[
          styles.ring,
          { width: size, height: size, borderRadius: size / 2, borderColor: color, marginTop: -size / 2, marginStart: -size / 2 },
          { opacity: keys(clock, [0, ...at], [0, ...op]), transform: [{ scale: keys(clock, [0, ...at], [1, ...sc]) }] },
        ]}
      />,
    );
  }
  return <>{out}</>;
}

/** Horizontal progress bar growing from the reading start (scaleX from the start edge). */
export function GrowBar({ progress, color, track, height = 8 }: { progress: Animated.AnimatedInterpolation<number> | Animated.Value; color: string; track: string; height?: number }) {
  const { isRTL } = useI18n();
  const [w, setW] = useWidth();
  const shift = progress.interpolate({ inputRange: [0, 1], outputRange: [(isRTL ? 1 : -1) * w, 0] });
  return (
    <View onLayout={(e) => setW(e.nativeEvent.layout.width)} style={{ height, borderRadius: height / 2, backgroundColor: track, overflow: 'hidden' }}>
      <Animated.View style={{ height, borderRadius: height / 2, backgroundColor: color, transform: [{ translateX: shift }] }} />
    </View>
  );
}

function useWidth(): [number, (w: number) => void] {
  const [w, setW] = useState(300);
  return [w, setW];
}

/** Opacity helper for a ramp that ends hidden (fade out at `at`). */
export function fadeOut(clock: SceneClock, at: number, dur = 250) {
  return ramp(clock, at, dur, [1, 0]);
}

const styles = StyleSheet.create({
  stage: { overflow: 'hidden' },
  example: { position: 'absolute', top: 8, start: 8, paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999, borderWidth: StyleSheet.hairlineWidth },
  env: { position: 'absolute', top: 0, start: 0, borderWidth: 1.5, borderRadius: 6, overflow: 'hidden' },
  flap: { position: 'absolute', start: 0, borderWidth: 1.5, borderRadius: 3, transform: [{ rotate: '45deg' }] },
  seal: { position: 'absolute', start: 0, alignItems: 'center', justifyContent: 'center' },
  mini: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, paddingVertical: 8 },
  ring: { position: 'absolute', top: '50%', start: '50%', borderWidth: 1.5 },
});
