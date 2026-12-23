import { Pressable, type StyleProp, type ViewStyle } from 'react-native';
import { Icon, type IconName } from './Icon';
import { Text } from './Text';
import { useTheme } from './theme';

export interface ChipProps {
  label: string;
  selected?: boolean;
  onPress?: () => void;
  icon?: IconName;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
}

/**
 * Toggle chip for quick answers (جديد / مستعمل / الكمية…) instead of typing.
 * v2 (T-Request): height 40, radius 10, 1.5 px #C9D1DE border; selected = ink fill (in dark
 * mode, where ink is the canvas, a light fill with ink text).
 * A long label wraps inside the chip (the chip grows taller), it is never cut: the chip
 * may not be wider than its row and its text may shrink and wrap.
 */
export function Chip({ label, selected = false, onPress, icon, disabled, style }: ChipProps) {
  const theme = useTheme();
  const c = theme.colors;
  const on = theme.dark ? { bg: c.text, fg: c.ink } : { bg: c.ink, fg: c.onInk };
  const fg = selected ? on.fg : c.text;
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="togglebutton"
      accessibilityLabel={label}
      accessibilityState={{ selected, checked: selected, disabled }}
      hitSlop={4}
      style={({ pressed }) => [
        {
          flexDirection: 'row',
          alignItems: 'center',
          gap: theme.spacing.sm,
          minHeight: 40,
          maxWidth: '100%',
          paddingHorizontal: theme.spacing.lg,
          paddingVertical: theme.spacing.xs,
          borderRadius: theme.radius.md,
          borderWidth: 1.5,
          borderColor: selected ? on.bg : c.borderStrong,
          backgroundColor: selected ? on.bg : c.card,
          opacity: disabled ? 0.5 : pressed ? 0.85 : 1,
        },
        style,
      ]}
    >
      {icon ? <Icon name={icon} size={16} color={fg} /> : null}
      <Text variant="label" style={{ color: fg, fontSize: 13, flexShrink: 1, textAlign: 'center' }}>
        {label}
      </Text>
    </Pressable>
  );
}
