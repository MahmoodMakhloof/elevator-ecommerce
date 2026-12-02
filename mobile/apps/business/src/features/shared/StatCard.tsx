/**
 * OWNER: agent "business-factory-shared".
 * One balance figure with a short explanation (finance tab grid).
 */

import { StyleSheet, View } from 'react-native';
import { Card, Icon, Text, useTheme, type IconName, type TextTone } from '@montra/core';

export interface StatCardProps {
  label: string;
  value: string;
  hint?: string;
  icon: IconName;
  tone?: TextTone;
}

export function StatCard({ label, value, hint, icon, tone = 'default' }: StatCardProps) {
  const { colors } = useTheme();
  return (
    <Card style={styles.card}>
      <View style={styles.head} accessible accessibilityLabel={`${label}: ${value}`}>
        <Icon name={icon} size={18} color={colors.textMuted} />
        <Text variant="caption" style={styles.flex} numberOfLines={2}>
          {label}
        </Text>
      </View>
      <Text variant="heading" tone={tone} style={styles.ltr}>
        {value}
      </Text>
      {hint ? <Text variant="small">{hint}</Text> : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { flexBasis: '47%', flexGrow: 1, gap: 6 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  flex: { flex: 1 },
  ltr: { writingDirection: 'ltr', textAlign: 'auto' },
});
