/** The lines of a multi-item quote request (parts and services), as the customer posted them. */

import { StyleSheet, View } from 'react-native';
import { Badge, Divider, Text, useI18n, useTheme, type RequestLine } from '@montra/core';

export function RequestLines({ lines }: { lines: RequestLine[] }) {
  const theme = useTheme();
  const { t } = useI18n();
  return (
    <View style={styles.gap}>
      <Text variant="label">{t('market.lines.listTitle', { count: lines.length })}</Text>
      <View style={[styles.box, { borderColor: theme.colors.border, borderRadius: theme.radius.md }]}>
        {lines.map((l, i) => (
          <View key={l.no}>
            {i > 0 ? <Divider /> : null}
            <View style={styles.row}>
              <Text variant="caption" style={styles.no}>{`${l.no}.`}</Text>
              <View style={styles.flex}>
                <Text variant="body">{l.name}</Text>
                {[l.brand, l.partNumber, l.notes].filter(Boolean).length ? (
                  <Text variant="small">{[l.brand, l.partNumber, l.notes].filter(Boolean).join(' · ')}</Text>
                ) : null}
              </View>
              {l.kind === 'SERVICE' ? <Badge label={t('market.lines.service')} /> : null}
              <Text variant="caption">{`${t('market.lines.qty', { count: l.quantity })}${l.unit ? ` ${l.unit}` : ''}`}</Text>
            </View>
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  gap: { gap: 6 },
  box: { borderWidth: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 10, paddingVertical: 8, minHeight: 44 },
  no: { minWidth: 22 },
  flex: { flex: 1, gap: 2 },
});
