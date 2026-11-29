/**
 * OWNER: agent "customer-store".
 * − n + stepper with 48 dp targets. The number itself is not editable: a
 * technician orders a handful of units, so taps beat the keyboard.
 */

import { Pressable, StyleSheet, View } from 'react-native';
import { Icon, Text, useI18n, useTheme } from '@montra/core';

export interface QuantityStepperProps {
  value: number;
  onChange: (v: number) => void;
  min?: number;
  max?: number;
  compact?: boolean;
}

export function QuantityStepper({ value, onChange, min = 1, max = 10000, compact }: QuantityStepperProps) {
  const { t } = useI18n();
  const theme = useTheme();
  const size = compact ? 40 : 48;
  const btn = (icon: 'remove' | 'add', next: number, disabled: boolean, label: string) => (
    <Pressable
      onPress={() => onChange(next)}
      disabled={disabled}
      hitSlop={compact ? 4 : 0}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      style={({ pressed }) => [
        styles.btn,
        { width: size, height: size, borderColor: theme.colors.border, opacity: disabled ? 0.4 : pressed ? 0.7 : 1 },
      ]}
    >
      <Icon name={icon} size={20} color={theme.colors.text} />
    </Pressable>
  );
  return (
    // Numbers read left-to-right in both languages; − stays on the left.
    <View style={[styles.row, { borderColor: theme.colors.border, borderRadius: theme.radius.md }]} accessibilityLabel={t('store.qty.label', { count: value })}>
      {btn('remove', Math.max(min, value - 1), value <= min, t('store.qty.decrease'))}
      <Text variant="bodyStrong" style={[styles.value, { minWidth: compact ? 32 : 44 }]} accessibilityLiveRegion="polite">
        {value}
      </Text>
      {btn('add', Math.min(max, value + 1), value >= max, t('store.qty.increase'))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', direction: 'ltr', alignItems: 'center', borderWidth: 1, alignSelf: 'flex-start' },
  btn: { alignItems: 'center', justifyContent: 'center' },
  value: { textAlign: 'center' },
});
