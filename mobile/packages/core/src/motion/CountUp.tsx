/**
 * Numbers and bars that animate in once (business performance screen):
 * a count-up from 0 to the real value and a bar growing from the reading
 * start. 900 ms, ease-out; «reduce motion» shows the final value at once.
 * The value itself is the caller's real data; this only animates its arrival.
 */

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Animated, Easing, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';
import { useI18n } from '../i18n/I18nProvider';
import { Text, type TextVariant } from '../ui/Text';
import { useReducedMotion } from '../ui/motion';
import { useTheme } from '../ui/theme';
import { GrowBar } from './parts';

/** 0 → `value` once on mount, then from the number shown to each new value. */
export function useCountUp(value: number, duration = 900, delay = 0): number {
  const reduced = useReducedMotion();
  const [shown, setShown] = useState(reduced ? value : 0);
  const from = useRef(0);
  useEffect(() => {
    if (reduced || !Number.isFinite(value)) {
      setShown(value);
      return;
    }
    const v = new Animated.Value(0);
    const start = from.current;
    // A value that changes on the way goes on from the number on the screen.
    const id = v.addListener(({ value: k }) => {
      from.current = start + (value - start) * k;
      setShown(from.current);
    });
    const anim = Animated.timing(v, { toValue: 1, duration, delay, easing: Easing.out(Easing.cubic), useNativeDriver: false });
    anim.start();
    return () => {
      anim.stop();
      v.removeListener(id);
    };
  }, [value, duration, delay, reduced]);
  return shown;
}

/** A counting number. `format` renders it (Latin digits, units); default: integer with thousands separators. */
export function CountUp({ value, format, variant = 'heading', style, delay }: { value: number; format?: (n: number) => string; variant?: TextVariant; style?: StyleProp<TextStyle>; delay?: number }) {
  const n = useCountUp(value, 900, delay);
  return (
    <Text variant={variant} tabular style={style}>
      {format ? format(n) : Math.round(n).toLocaleString('en-US')}
    </Text>
  );
}

/** A bar (0–1 share) growing in once. */
export function BarIn({ share, delay = 0, color, height = 8 }: { share: number; delay?: number; color?: string; height?: number }) {
  const theme = useTheme();
  const reduced = useReducedMotion();
  const v = useRef(new Animated.Value(reduced ? share : 0)).current;
  useEffect(() => {
    if (reduced) {
      v.setValue(share);
      return;
    }
    const anim = Animated.timing(v, { toValue: Math.max(0, Math.min(1, share)), duration: 700, delay, easing: Easing.out(Easing.cubic), useNativeDriver: true });
    anim.start();
    return () => anim.stop();
  }, [share, delay, reduced, v]);
  return <GrowBar progress={v} color={color ?? theme.colors.action} track={theme.colors.muted} height={height} />;
}

/**
 * A formatted value («12», «EGP 4,150», «87%») whose first number counts up
 * once; the rest of the text (currency, unit) stays. Text it cannot parse
 * (no Latin digits) is shown as is.
 */
export function CountText({ text, variant = 'heading', style, numberOfLines, adjustsFontSizeToFit }: { text: string; variant?: TextVariant; style?: StyleProp<TextStyle>; numberOfLines?: number; adjustsFontSizeToFit?: boolean }) {
  const m = /\d[\d,]*(?:\.(\d+))?/.exec(text);
  const target = m ? Number(m[0].replace(/,/g, '')) : NaN;
  const n = useCountUp(Number.isFinite(target) ? target : 0);
  let out = text;
  if (m && Number.isFinite(target)) {
    const dec = m[1]?.length ?? 0;
    const grouped = m[0].includes(',');
    const shown = n.toLocaleString('en-US', { minimumFractionDigits: dec, maximumFractionDigits: dec, useGrouping: grouped });
    out = text.slice(0, m.index) + shown + text.slice(m.index + m[0].length);
  }
  return (
    <Text variant={variant} tabular style={style} numberOfLines={numberOfLines} adjustsFontSizeToFit={adjustsFontSizeToFit}>
      {out}
    </Text>
  );
}

/**
 * Grows its box in once (bars of a chart): scale from 0 along `axis` from the
 * `origin` edge, `delay` ms after mount. Reduce motion: already full.
 */
export function GrowIn({ axis = 'y', origin = 'bottom', delay = 0, style, children }: { axis?: 'x' | 'y'; origin?: 'bottom' | 'top' | 'center' | 'start'; delay?: number; style?: StyleProp<ViewStyle>; children?: ReactNode }) {
  const reduced = useReducedMotion();
  const { isRTL } = useI18n();
  // `start`: the reading start edge (a bar fills from where the eye begins).
  const from = origin === 'start' ? (isRTL ? 'right' : 'left') : origin;
  const v = useRef(new Animated.Value(reduced ? 1 : 0)).current;
  useEffect(() => {
    if (reduced) {
      v.setValue(1);
      return;
    }
    const anim = Animated.timing(v, { toValue: 1, duration: 600, delay, easing: Easing.bezier(0.34, 1.2, 0.64, 1), useNativeDriver: true });
    anim.start();
    return () => anim.stop();
  }, [delay, reduced, v]);
  return <Animated.View style={[style, { transformOrigin: from, transform: [axis === 'y' ? { scaleY: v } : { scaleX: v }] }]}>{children}</Animated.View>;
}
