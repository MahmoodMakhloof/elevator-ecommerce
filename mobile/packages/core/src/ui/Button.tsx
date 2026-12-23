import type { ReactNode } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { Icon, type IconName } from './Icon';
import { useReducedMotion } from './motion';
import { Text } from './Text';
import { useTheme, type Theme } from './theme';

/**
 * v2: `primary` / `electric` = action blue (one primary per screen), `outline` =
 * white with a 1.5 px #C9D1DE border and ink text, `ink` = navy, `signal` = amber
 * (ink text) for the rare "needs you now" action, `whatsapp` = white tile with the
 * green WhatsApp glyph (white-on-#25D366 fails contrast), `soft` = light blue tint with
 * blue text for a secondary action in a header or a dense card («طلب جديد», «+»).
 */
export type ButtonVariant = 'primary' | 'electric' | 'outline' | 'ghost' | 'destructive' | 'whatsapp' | 'ink' | 'signal' | 'actionOutline' | 'soft';
export type ButtonSize = 'sm' | 'md' | 'lg';

export interface ButtonProps {
  label: string;
  onPress?: () => void;
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  disabled?: boolean;
  /** Icon name (core icon map) shown before the label (start side). */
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

function palette(theme: Theme, variant: ButtonVariant): { bg: string; fg: string; border: string; iconColor?: string; borderWidth: number } {
  const c = theme.colors;
  switch (variant) {
    case 'outline':
      return { bg: c.card, fg: c.text, border: c.borderStrong, borderWidth: 1.5 };
    case 'actionOutline':
      return { bg: c.card, fg: c.actionText, border: c.action, borderWidth: 1.5 };
    case 'soft':
      return { bg: c.actionSoft, fg: c.actionText, border: c.actionSoft, borderWidth: 0 };
    case 'ghost':
      return { bg: 'transparent', fg: c.actionText, border: 'transparent', borderWidth: 0 };
    case 'destructive':
      return { bg: c.danger, fg: c.onDanger, border: c.danger, borderWidth: 0 };
    case 'whatsapp':
      return { bg: c.card, fg: c.text, border: c.border, iconColor: c.whatsapp, borderWidth: 1 };
    case 'ink':
      return { bg: c.ink, fg: c.onInk, border: c.ink, borderWidth: 0 };
    case 'signal':
      return { bg: c.signal, fg: c.onSignal, border: c.signal, borderWidth: 0 };
    case 'electric':
    case 'primary':
    default:
      return { bg: c.action, fg: c.onAction, border: c.action, borderWidth: 0 };
  }
}

/** sm keeps a ≥ 44 hit area via hitSlop; md 48 and lg 54 (doc: primary 48–54). */
const HEIGHTS: Record<ButtonSize, number> = { sm: 40, md: 48, lg: 54 };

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
  const reduce = useReducedMotion();
  const { bg, fg, border, iconColor, borderWidth } = palette(theme, variant);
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
      hitSlop={size === 'sm' ? 4 : undefined}
      style={({ pressed }) => [
        styles.base,
        {
          minHeight: HEIGHTS[size],
          paddingHorizontal: size === 'sm' ? theme.spacing.md : theme.spacing.lg,
          backgroundColor: bg,
          borderColor: border,
          borderWidth,
          borderRadius: size === 'sm' ? theme.radius.sm : theme.radius.md,
          opacity: inactive ? 0.5 : 1,
        },
        pressed && !inactive && !reduce ? { transform: [{ scale: theme.motion.pressScale }] } : null,
        pressed && !inactive && reduce ? { opacity: 0.85 } : null,
        fullWidth && styles.fullWidth,
        style,
      ]}
    >
      <View style={styles.row}>
        {loading ? (
          <ActivityIndicator size="small" color={fg} />
        ) : (
          iconSlot ?? (icon ? <Icon name={icon} size={iconSize} color={iconColor ?? fg} /> : null)
        )}
        <Text
          variant={size === 'sm' ? 'label' : 'bodyStrong'}
          style={{ color: fg, fontWeight: size === 'lg' ? '700' : '600', fontSize: size === 'lg' ? 16 : size === 'sm' ? 13 : 15 }}
          numberOfLines={1}
        >
          {label}
        </Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: { alignItems: 'center', justifyContent: 'center' },
  fullWidth: { alignSelf: 'stretch' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
});
