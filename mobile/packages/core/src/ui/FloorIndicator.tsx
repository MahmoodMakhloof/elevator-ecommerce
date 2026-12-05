/**
 * مؤشر الطوابق — Montra's signature status: any request/deal/cabin shown as
 * numbered floors (Latin digits everywhere — docs/DESIGN_PREMIUM.md ق٦). Done = action circle + white digit;
 * current = signal circle + ink digit with the amber glow; upcoming = grey
 * (#E1E4EB fill on light, #3A5578 ring on navy). Open market stages:
 * الطلب، العروض، التواصل، الصفقة، التقييم (`marketFloors(t)`).
 *
 * The whole row is one accessible element: «المرحلة 2 من 5: العروض».
 */

import { useEffect, useRef } from 'react';
import { Animated, Platform, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { localDigits } from '../format';
import { useI18n } from '../i18n/I18nProvider';
import type { TFunction } from '../i18n/translate';
import { standardEasing, useReducedMotion } from './motion';
import { Text } from './Text';
import { signalGlow, useTheme } from './theme';

export interface FloorIndicatorProps {
  /** Labels, bottom floor first (rendered start → end). */
  steps: string[];
  /** 0-based index of the current floor; ≥ steps.length = all done; < 0 = nothing started. */
  current: number;
  /** `dark` on navy headers (T-Offers), `light` on white/grey (cards, sheets). */
  variant?: 'light' | 'dark';
  /** Circle size: sm 28 (cards, sheets), md 30 (headers), lg 38 (hero). */
  size?: 'sm' | 'md' | 'lg';
  style?: StyleProp<ViewStyle>;
  /**
   * `latin` (0–9) per docs/DESIGN_PREMIUM.md rule 6; `locale` keeps the
   * original locale digits. Default is `latin` (DESIGN_PREMIUM rule 6).
   */
  digits?: 'latin' | 'locale';
}

const SIZES = { sm: 28, md: 30, lg: 38 } as const;

export function marketFloors(t: TFunction): string[] {
  return ['request', 'offers', 'contact', 'deal', 'rating'].map((k) => t(`common.floors.market.${k}`));
}

export function FloorIndicator({ steps, current, variant = 'light', size = 'sm', style, digits = 'latin' }: FloorIndicatorProps) {
  const theme = useTheme();
  const { t, locale } = useI18n();
  const c = theme.colors;
  const d = SIZES[size];
  const dark = variant === 'dark';
  const total = steps.length;
  const num = (n: number) => (digits === 'latin' ? String(n) : localDigits(n, locale));
  const a11y =
    current >= total
      ? t('common.floors.done')
      : t('common.floors.a11y', {
          n: num(Math.max(current, 0) + 1),
          total: num(total),
          label: steps[Math.max(current, 0)] ?? '',
        });

  return (
    <View style={[styles.row, style]} accessible accessibilityRole="progressbar" accessibilityLabel={a11y}>
      {steps.map((label, i) => {
        const state = i < current ? 'done' : i === current ? 'on' : 'off';
        const bg = state === 'on' ? c.signal : state === 'done' ? c.action : dark ? 'transparent' : c.border;
        const fg = state === 'on' ? c.onSignal : state === 'done' ? c.onAction : dark ? c.onInkFaint : c.textFaint;
        const labelColor = state === 'off' ? (dark ? c.onInkFaint : c.textFaint) : dark ? c.onInk : c.text;
        return (
          <View key={`${i}-${label}`} style={styles.floor} importantForAccessibility="no-hide-descendants">
            <View style={{ width: d, height: d, alignItems: 'center', justifyContent: 'center' }}>
              {state === 'on' ? <Glow size={d} /> : null}
              <View
                style={{
                  width: d,
                  height: d,
                  borderRadius: d / 2,
                  backgroundColor: bg,
                  borderWidth: state === 'off' && dark ? 1.5 : 0,
                  borderColor: c.inkRing,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Text style={{ color: fg, fontWeight: '700', fontSize: size === 'lg' ? 15 : size === 'md' ? 13 : 12, lineHeight: d * 0.6 }}>
                  {num(i + 1)}
                </Text>
              </View>
            </View>
            <Text variant="tiny" numberOfLines={1} style={{ color: labelColor, fontSize: size === 'lg' ? 12 : 11 }}>
              {label}
            </Text>
          </View>
        );
      })}
    </View>
  );
}

/**
 * The current floor's halo: a 3 px rgba(245,165,36,.25) ring plus a soft amber
 * shadow (iOS) — a slow breathing pulse unless «reduce motion» is on.
 */
function Glow({ size }: { size: number }) {
  const theme = useTheme();
  const reduce = useReducedMotion();
  const pulse = useRef(new Animated.Value(1)).current;
  // ق١١: when the stage changes the glow "arrives" at the new floor (300 ms), then breathes.
  const appear = useRef(new Animated.Value(reduce ? 1 : 0)).current;
  useEffect(() => {
    if (reduce) {
      appear.setValue(1);
      return;
    }
    const anim = Animated.timing(appear, { toValue: 1, duration: 300, easing: standardEasing, useNativeDriver: true });
    anim.start();
    return () => anim.stop();
  }, [appear, reduce]);
  useEffect(() => {
    if (reduce) {
      pulse.setValue(1);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 0.55, duration: 1100, useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 1, duration: 1100, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [pulse, reduce]);
  const halo = size + 6;
  return (
    <Animated.View
      pointerEvents="none"
      style={{
        position: 'absolute',
        width: halo,
        height: halo,
        borderRadius: halo / 2,
        backgroundColor: signalGlow.halo,
        opacity: Animated.multiply(pulse, appear),
        transform: [{ scale: appear.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1] }) }],
        ...(Platform.OS === 'ios'
          ? { shadowColor: theme.colors.signal, shadowOpacity: 0.45, shadowRadius: 8, shadowOffset: { width: 0, height: 0 } }
          : null),
      }}
    />
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row' },
  floor: { flex: 1, alignItems: 'center', gap: 5 },
});
