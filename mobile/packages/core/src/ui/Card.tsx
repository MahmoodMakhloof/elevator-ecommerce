import type { ReactNode } from 'react';
import { Pressable, View, type StyleProp, type ViewStyle } from 'react-native';
import { useTheme } from './theme';

export interface CardProps {
  children: ReactNode;
  onPress?: () => void;
  /** Required when pressable: what the card opens. */
  accessibilityLabel?: string;
  padded?: boolean;
  style?: StyleProp<ViewStyle>;
}

/** Bordered surface (flat: shadows are costly and muddy on low-end Android). */
export function Card({ children, onPress, accessibilityLabel, padded = true, style }: CardProps) {
  const theme = useTheme();
  const base: ViewStyle = {
    backgroundColor: theme.colors.card,
    borderColor: theme.colors.border,
    borderWidth: 1,
    borderRadius: theme.radius.lg,
    padding: padded ? theme.spacing.lg : 0,
    overflow: 'hidden',
  };
  if (!onPress) return <View style={[base, style]}>{children}</View>;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      style={({ pressed }) => [base, pressed && { opacity: 0.9, backgroundColor: theme.colors.muted }, style]}
    >
      {children}
    </Pressable>
  );
}
