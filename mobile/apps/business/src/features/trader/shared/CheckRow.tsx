import { Pressable, View } from 'react-native';
import { Icon, Text, joinList, useTheme } from '@montra/core';

interface CheckRowProps {
  label: string;
  checked: boolean;
  disabled?: boolean;
  hint?: string;
  indent?: boolean;
  bold?: boolean;
  /** Said at the end of the row, e.g. how many items a category holds. */
  end?: string;
  onPress: () => void;
}

/** A checkbox row ≥ 48 dp; the whole row is the target. */
export function CheckRow({ label, checked, disabled, hint, indent, bold, end, onPress }: CheckRowProps) {
  const theme = useTheme();
  const c = theme.colors;
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="checkbox"
      accessibilityLabel={joinList([label, hint, end])}
      accessibilityState={{ checked, disabled }}
      style={({ pressed }) => ({
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        gap: theme.spacing.md,
        minHeight: 48,
        paddingStart: indent ? theme.spacing.xl + theme.spacing.md : theme.spacing.sm,
        paddingEnd: theme.spacing.sm,
        opacity: disabled ? 0.6 : 1,
        backgroundColor: pressed ? c.muted : 'transparent',
      })}
    >
      <Icon name={checked ? 'checkbox' : 'square-outline'} size={22} color={checked ? c.primary : c.textMuted} />
      <View style={{ flex: 1 }}>
        <Text variant={bold ? 'bodyStrong' : 'body'}>{label}</Text>
        {hint ? <Text variant="small">{hint}</Text> : null}
      </View>
      {end ? (
        <Text variant="small" tone="muted">
          {end}
        </Text>
      ) : null}
    </Pressable>
  );
}
