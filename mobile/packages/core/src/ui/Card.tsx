import type { ReactNode } from 'react';
import { Pressable, View, type StyleProp, type ViewStyle } from 'react-native';
import { useReducedMotion } from './motion';
import { useTheme } from './theme';

export interface CardProps {
  children: ReactNode;
  onPress?: () => void;
  /** Required when pressable: what the card opens. */
  accessibilityLabel?: string;
  accessibilityHint?: string;
  padded?: boolean;
  /** `ink` = navy hero card (radius 14, no border); `highlight` = 2 px action border (best offer). */
  tone?: 'default' | 'ink' | 'highlight';
  style?: StyleProp<ViewStyle>;
}

/** v2 surface: white, 1 px #E1E4EB border, radius 12, no shadow. */
export function Card({ children, onPress, accessibilityLabel, accessibilityHint, padded = true, tone = 'default', style }: CardProps) {
  const theme = useTheme();
  const reduce = useReducedMotion();
  const c = theme.colors;
  const base: ViewStyle = {
    backgroundColor: tone === 'ink' ? c.ink : c.card,
    borderColor: tone === 'highlight' ? c.action : tone === 'ink' ? c.ink : c.border,
    borderWidth: tone === 'highlight' ? 2 : 1,
    borderRadius: tone === 'ink' ? theme.radius.xl : theme.radius.lg,
    padding: padded ? (tone === 'ink' ? 18 : 14) : 0,
    overflow: 'hidden',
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
