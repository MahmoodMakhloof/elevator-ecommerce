/**
 * OWNER: agent "business-factory-shared".
 * Label / value line used by detail cards. Value wraps under the label on
 * narrow phones instead of truncating (addresses, long finish names).
 */

import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from '@montra/core';

export interface InfoRowProps {
  label: string;
  value?: string | null;
  children?: ReactNode;
  /** Numbers, phones and codes stay left-to-right inside Arabic text. */
  ltr?: boolean;
}

export function InfoRow({ label, value, children, ltr }: InfoRowProps) {
  if (!children && (value === undefined || value === null || value === '')) return null;
  return (
    <View style={styles.row} accessible accessibilityLabel={value ? `${label}: ${value}` : label}>
      <Text variant="caption" style={styles.label}>
        {label}
      </Text>
      {children ?? (
        <Text variant="bodyStrong" style={[styles.value, ltr ? styles.ltr : null]}>
          {value}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-start', gap: 8, paddingVertical: 4 },
  label: { minWidth: 110 },
  value: { flex: 1, textAlign: 'auto' },
  ltr: { writingDirection: 'ltr' },
});
