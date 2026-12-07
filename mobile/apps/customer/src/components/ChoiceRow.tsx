/**
 * One radio option in a sheet (v10 sheets: «مع من اتفقت؟», «لمن بعت؟», withdrawal
 * method). Same look as the deal sheet: 54 px row, 2 px action border when picked.
 */

import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Text, useTheme } from '@montra/core';

export function ChoiceRow({
  label,
  hint,
  selected,
  onPress,
  trailing,
}: {
  label: string;
  hint?: string | null;
  selected: boolean;
  onPress: () => void;
  trailing?: ReactNode;
}) {
  const theme = useTheme();
  const c = theme.colors;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ checked: selected }}
      accessibilityLabel={hint ? `${label}. ${hint}` : label}
      style={[
        styles.option,
        {
          borderRadius: theme.radius.lg,
          borderColor: selected ? c.action : c.border,
          borderWidth: selected ? 2 : 1,
          backgroundColor: selected ? c.actionSoft : c.card,
          paddingHorizontal: selected ? 15 : 16,
        },
      ]}
    >
      <View style={[styles.radio, { borderColor: selected ? c.action : c.iconFaint }]}>
        {selected ? <View style={[styles.dot, { backgroundColor: c.action }]} /> : null}
      </View>
      <View style={styles.flex}>
        <Text variant="bodyStrong" numberOfLines={1}>
          {label}
        </Text>
        {hint ? (
          <Text variant="caption" tone="muted" numberOfLines={1}>
            {hint}
          </Text>
        ) : null}
      </View>
      {trailing}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  option: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 54, paddingVertical: 8 },
  radio: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  dot: { width: 10, height: 10, borderRadius: 5 },
  flex: { flex: 1, gap: 2 },
});
