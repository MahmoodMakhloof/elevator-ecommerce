import type { ReactNode } from 'react';
import { Pressable, View, type StyleProp, type ViewStyle } from 'react-native';
import { useReducedMotion, useTheme } from '@montra/core';
import { radii, shadow, space } from './tokens';

export interface SurfaceProps {
  children: ReactNode;
  /** 1 = cards and lists, 2 = the screen's hero / a sticky bar. */
  level?: 1 | 2;
  /** `ink` = the navy hero (at most once per screen, ≤ a third of it). */
  tone?: 'card' | 'ink';
  padded?: boolean;
  onPress?: () => void;
  accessibilityLabel?: string;
  accessibilityHint?: string;
  style?: StyleProp<ViewStyle>;
}

/**
 * Premium surface: white, radius 16 (hero 20), padding 16, shadow and NO border
 * (rule 2: a border or a shadow, never both). Pressable surfaces shrink to .98
 * while pressed (plain opacity with «reduce motion»).
 */
export function Surface({ children, level = 1, tone = 'card', padded = true, onPress, accessibilityLabel, accessibilityHint, style }: SurfaceProps) {
  const theme = useTheme();
  const reduce = useReducedMotion();
  const c = theme.colors;
  const base: ViewStyle = {
    backgroundColor: tone === 'ink' ? c.ink : c.card,
    borderRadius: level === 2 || tone === 'ink' ? radii.hero : radii.card,
    padding: padded ? space.s16 : 0,
    ...shadow(level, c.ink),
  };
  if (!onPress) return <View style={[base, style]}>{children}</View>;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityHint={accessibilityHint}
      style={({ pressed }) => [base, pressed ? (reduce ? { opacity: 0.85 } : { transform: [{ scale: 0.98 }] }) : null, style]}
    >
      {children}
    </Pressable>
  );
}
