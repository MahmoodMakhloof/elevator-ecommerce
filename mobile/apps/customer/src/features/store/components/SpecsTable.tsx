/**
 * OWNER: agent "customer-store".
 * Two-column spec rows (label at the start, value at the end) on one card
 * surface with divider rows — no outer border, no zebra (premium ق٢).
 */

import { StyleSheet, View } from 'react-native';
import { Card, Text, useTheme } from '@montra/core';
import type { SpecRow } from '../lib/specs';

export function SpecsTable({ rows }: { rows: SpecRow[] }) {
  const theme = useTheme();
  return (
    <Card padded={false} style={styles.table}>
      {rows.map((r, i) => (
        <View
          key={r.key}
          accessible
          accessibilityLabel={`${r.label}: ${r.value}`}
          style={[styles.row, i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.colors.divider }]}
        >
          <Text variant="caption" tone="muted" style={styles.label}>
            {r.label}
          </Text>
          <Text variant="body" style={styles.value}>
            {r.value}
          </Text>
        </View>
      ))}
    </Card>
  );
}

const styles = StyleSheet.create({
  table: { paddingHorizontal: 16 },
  row: { flexDirection: 'row', paddingVertical: 12, gap: 12 },
  label: { flex: 2 },
  value: { flex: 3 },
});
