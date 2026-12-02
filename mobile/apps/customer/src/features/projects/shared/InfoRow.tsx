import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { Text, useTheme } from '@montra/core';

/** "Label ........ value" row for specs, totals and bank details. `ltr` keeps numbers/codes readable in RTL. */
export function InfoRow({ label, value, ltr, selectable }: { label: string; value: ReactNode; ltr?: boolean; selectable?: boolean }) {
  const theme = useTheme();
  return (
    <View style={[styles.row, { gap: theme.spacing.md }]}>
      <Text variant="caption" style={styles.label}>
        {label}
      </Text>
      {typeof value === 'string' || typeof value === 'number' ? (
        <Text variant="bodyStrong" selectable={selectable} style={[styles.value, ltr && { writingDirection: 'ltr' }]}>
          {String(value)}
        </Text>
      ) : (
        value
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 32 },
  label: { flexShrink: 1 },
  value: { flexShrink: 1, textAlign: 'right' },
});
