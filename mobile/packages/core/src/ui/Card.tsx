import type { ReactNode } from 'react';
import { Platform, Pressable, View, type StyleProp, type ViewStyle } from 'react-native';
import { useReducedMotion } from './motion';
import { elevation, useTheme } from './theme';

export interface CardProps {
  children: ReactNode;
  onPress?: () => void;
  /** Required when pressable: what the card opens. */
  accessibilityLabel?: string;
  accessibilityHint?: string;
  padded?: boolean;
  /** `ink` = navy hero card (radius 20); `highlight` = 2 px action border (best offer / selected). */
  tone?: 'default' | 'ink' | 'highlight';
  style?: StyleProp<ViewStyle>;
}

/**
 * Premium surface (docs/DESIGN_PREMIUM.md ق٢): white on `shadow-1`, no border,
 * radius 16, padding 16. `ink` is the hero (radius 20, padding 20, no shadow).
 */
export function Card({ children, onPress, accessibilityLabel, accessibilityHint, padded = true, tone = 'default', style }: CardProps) {
  const theme = useTheme();
  const reduce = useReducedMotion();
  const c = theme.colors;
  const base: ViewStyle = {
    backgroundColor: tone === 'ink' ? c.ink : c.card,
    borderColor: tone === 'highlight' ? c.action : 'transparent',
    borderWidth: tone === 'highlight' ? 2 : 0,
    borderRadius: tone === 'ink' ? theme.radius.xl : theme.radius.lg,
    padding: padded ? (tone === 'ink' ? theme.spacing.lg + 4 : theme.spacing.lg) : 0,
    ...(tone === 'ink' || theme.dark ? null : elevation(1)),
    // iOS draws the shadow outside the view, so it must not clip; Android's elevation is not clipped.
    overflow: Platform.OS === 'ios' ? 'visible' : 'hidden',
  };
  if (!onPress) return <View style={[base, style]}>{children}</View>;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityHint={accessibilityHint}
      style={({ pressed }) => [
        base,
        pressed && (reduce ? { opacity: 0.9 } : { transform: [{ scale: 0.985 }] }),
        pressed && tone === 'default' && { backgroundColor: c.background },
        style,
      ]}
    >
      {children}
    </Pressable>
  );
}
