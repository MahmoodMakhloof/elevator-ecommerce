/**
 * OWNER: agent "customer-store".
 * Two-column spec rows (label at the start, value at the end).
 */

import { StyleSheet, View } from 'react-native';
import { Text, useTheme } from '@montra/core';
import type { SpecRow } from '../lib/specs';

export function SpecsTable({ rows }: { rows: SpecRow[] }) {
  const theme = useTheme();
  return (
    <View style={[styles.table, { borderColor: theme.colors.border, borderRadius: theme.radius.md }]}>
      {rows.map((r, i) => (
        <View
          key={r.key}
          accessible
          accessibilityLabel={`${r.label}: ${r.value}`}
          style={[styles.row, i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.colors.border }, i % 2 === 1 && { backgroundColor: theme.colors.muted }]}
        >
          <Text variant="label" style={styles.label}>
            {r.label}
          </Text>
          <Text variant="body" style={styles.value}>
            {r.value}
          </Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  table: { borderWidth: 1, overflow: 'hidden' },
  row: { flexDirection: 'row', paddingHorizontal: 12, paddingVertical: 10, gap: 12 },
  label: { flex: 2 },
  value: { flex: 3 },
});
