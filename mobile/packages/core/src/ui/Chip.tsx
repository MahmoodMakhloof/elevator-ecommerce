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

/** Toggle chip for quick answers (brand, speed, "وكيل"…) instead of typing. */
export function Chip({ label, selected = false, onPress, icon, disabled, style }: ChipProps) {
  const theme = useTheme();
  const c = theme.colors;
  const fg = selected ? c.onPrimary : c.text;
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
          gap: 6,
          minHeight: 40,
          paddingHorizontal: theme.spacing.md,
          borderRadius: theme.radius.full,
          borderWidth: 1,
          borderColor: selected ? c.primary : c.border,
          backgroundColor: selected ? c.primary : c.card,
          opacity: disabled ? 0.5 : pressed ? 0.85 : 1,
        },
        style,
      ]}
    >
      {selected ? <Icon name="checkmark" size={16} color={fg} /> : icon ? <Icon name={icon} size={16} color={fg} /> : null}
      <Text variant="label" style={{ color: fg }}>
        {label}
      </Text>
    </Pressable>
  );
}
