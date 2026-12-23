/**
 * «المرحلة 2 من 5: العروض» over a thin five-part line: a quote request's floors on a card.
 * Done = action, current = signal, upcoming = border, as on the FloorIndicator, which stays
 * on the request's own screen. Read as one element, like the indicator.
 */

import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { Text, marketFloors, useI18n, useTheme } from '@montra/core';

export function StageLine({ current, style }: { current: number; style?: StyleProp<ViewStyle> }) {
  const { t } = useI18n();
  const c = useTheme().colors;
  const floors = marketFloors(t);
  const at = Math.min(Math.max(current, 0), floors.length - 1);
  const step = (label: string) => (current >= floors.length ? t('common.floors.done') : t('common.floors.a11y', { n: at + 1, total: floors.length, label }));
  return (
    <View style={[styles.box, style]} accessible accessibilityRole="progressbar" accessibilityLabel={step(floors[at] ?? '')}>
      <Text variant="small" tone="muted" numberOfLines={2} tabular style={styles.label}>
        {step('')}
        {current >= floors.length ? null : <Text variant="small" style={[styles.label, { color: c.text, fontWeight: '700' }]}>{floors[at]}</Text>}
      </Text>
      <View style={styles.line}>
        {floors.map((f, i) => (
          <View key={f} style={[styles.part, { backgroundColor: i < current ? c.action : i === current ? c.signal : c.border }]} />
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { gap: 6 },
  label: { fontSize: 13, lineHeight: 20 },
  line: { flexDirection: 'row', gap: 4 },
  part: { flex: 1, height: 4, borderRadius: 2 },
});
