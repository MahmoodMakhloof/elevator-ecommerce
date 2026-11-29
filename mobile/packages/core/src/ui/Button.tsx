import type { ReactNode } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { Icon, type IconName } from './Icon';
import { Text } from './Text';
import { useTheme, type Theme } from './theme';

export type ButtonVariant = 'primary' | 'electric' | 'outline' | 'ghost' | 'destructive' | 'whatsapp';
export type ButtonSize = 'sm' | 'md' | 'lg';

export interface ButtonProps {
  label: string;
  onPress?: () => void;
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  disabled?: boolean;
  /** Ionicons name shown before the label (start side). */
  icon?: IconName;
  /** Custom leading element; wins over `icon`. */
  iconSlot?: ReactNode;
  fullWidth?: boolean;
  /** Defaults to the label. */
  accessibilityLabel?: string;
  accessibilityHint?: string;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

function palette(theme: Theme, variant: ButtonVariant): { bg: string; fg: string; border: string } {
  const c = theme.colors;
  switch (variant) {
    case 'electric':
      return { bg: c.electric, fg: c.onElectric, border: c.electric };
    case 'outline':
      return { bg: 'transparent', fg: c.primary, border: c.borderStrong };
    case 'ghost':
      return { bg: 'transparent', fg: c.primary, border: 'transparent' };
    case 'destructive':
      return { bg: c.danger, fg: c.onDanger, border: c.danger };
    case 'whatsapp':
      return { bg: c.whatsapp, fg: '#FFFFFF', border: c.whatsapp };
    case 'primary':
    default:
      return { bg: c.primary, fg: c.onPrimary, border: c.primary };
  }
}

const HEIGHTS: Record<ButtonSize, number> = { sm: 36, md: 48, lg: 56 };

export function Button({
  label,
  onPress,
  variant = 'primary',
  size = 'md',
  loading = false,
  disabled = false,
  icon,
  iconSlot,
  fullWidth = false,
  accessibilityLabel,
  accessibilityHint,
  style,
  testID,
}: ButtonProps) {
  const theme = useTheme();
  const { bg, fg, border } = palette(theme, variant);
  const inactive = disabled || loading;
  const iconSize = size === 'sm' ? 16 : 20;

  return (
    <Pressable
      testID={testID}
      onPress={onPress}
      disabled={inactive}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: inactive, busy: loading }}
      // Small buttons keep a full-size touch area.
      hitSlop={size === 'sm' ? 6 : undefined}
      style={({ pressed }) => [
        styles.base,
        {
          minHeight: HEIGHTS[size],
          paddingHorizontal: size === 'sm' ? theme.spacing.md : theme.spacing.lg,
          backgroundColor: bg,
          borderColor: border,
          borderRadius: theme.radius.md,
          opacity: inactive ? 0.55 : pressed ? 0.85 : 1,
        },
        fullWidth && styles.fullWidth,
        style,
      ]}
    >
      <View style={styles.row}>
        {loading ? (
          <ActivityIndicator size="small" color={fg} />
        ) : (
          iconSlot ?? (icon ? <Icon name={icon} size={iconSize} color={fg} /> : null)
        )}
        <Text variant={size === 'sm' ? 'label' : 'bodyStrong'} style={{ color: fg }} numberOfLines={1}>
          {label}
        </Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: { borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  fullWidth: { alignSelf: 'stretch' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
});
