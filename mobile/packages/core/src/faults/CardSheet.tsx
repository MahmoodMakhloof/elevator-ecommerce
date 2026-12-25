/** «بطاقة الكارت»: inputs, reading the log and settings of the card whose codes are listed (cards.ts, Arabic). */
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Card } from '../ui/Card';
import { Divider } from '../ui/Divider';
import { Icon } from '../ui/Icon';
import { Text } from '../ui/Text';
import { useTheme } from '../ui/theme';
import { cardSheet } from './cards';
import { useFaultText } from './FaultLibrary';

export function CardSheetView({ brand, model }: { brand: string; model: string }) {
  const c = useTheme().colors;
  const { t } = useFaultText();
  const [open, setOpen] = useState<string | null>(null);
  const sheet = cardSheet(brand, model);
  if (!sheet) return null;
  return (
    <View style={styles.gap}>
      <Text variant="heading" accessibilityRole="header">
        {t('common.faults.sheet')}
      </Text>
      <Text variant="body" tone="muted">
        {sheet.intro}
      </Text>
      <Card padded={false}>
        {sheet.sections.map((s, i) => {
          const on = open === s.id;
          return (
            <View key={s.id}>
              {i > 0 ? <Divider /> : null}
              <Pressable
                onPress={() => setOpen(on ? null : s.id)}
                accessibilityRole="button"
                accessibilityState={{ expanded: on }}
                style={({ pressed }) => [styles.head, pressed && { backgroundColor: c.muted }]}
              >
                <Text variant="bodyStrong" style={styles.flex}>
                  {s.title}
                </Text>
                <Icon name={on ? 'chevron-up' : 'chevron-down'} size={20} color={c.textMuted} />
              </Pressable>
              {on ? (
                <View style={styles.body}>
                  {s.note ? (
                    <Text variant="caption" tone="muted">
                      {s.note}
                    </Text>
                  ) : null}
                  {s.steps?.map((x, n) => (
                    <View key={x} style={styles.row}>
                      <Text variant="bodyStrong" tabular>
                        {`${n + 1}.`}
                      </Text>
                      <Text variant="body" style={styles.flex}>
                        {x}
                      </Text>
                    </View>
                  ))}
                  {s.rows?.map((r) => (
                    <View key={r.key} style={styles.item}>
                      <View style={styles.row}>
                        <Text variant="bodyStrong" tone="link" style={styles.flex}>
                          {r.key}
                        </Text>
                        {r.value ? (
                          <Text variant="label" tone="muted" tabular>
                            {r.value}
                          </Text>
                        ) : null}
                      </View>
                      <Text variant="body">{r.text}</Text>
                    </View>
                  ))}
                </View>
              ) : null}
            </View>
          );
        })}
      </Card>
      <Text variant="small" tone="muted">
        {t('common.faults.sheetSource', { source: sheet.source })}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  gap: { gap: 12 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56, paddingHorizontal: 16, paddingVertical: 12 },
  body: { paddingHorizontal: 16, paddingBottom: 16, gap: 12 },
  row: { flexDirection: 'row', gap: 8, alignItems: 'flex-start' },
  item: { gap: 2 },
});
