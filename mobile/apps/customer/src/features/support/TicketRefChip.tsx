/** «بخصوص: الطلب 1234» on the new-ticket form, with a 44 px remove button. */

import { Pressable, StyleSheet, View } from 'react-native';
import { Icon, Text, useI18n, useTheme } from '@montra/core';

export function TicketRefChip({ label, onRemove }: { label: string; onRemove: () => void }) {
  const { t } = useI18n();
  const theme = useTheme();
  const c = theme.colors;
  return (
    <View style={[styles.box, { backgroundColor: c.actionSoft, borderRadius: theme.radius.lg }]}>
      <Icon name="link-outline" size={20} color={c.actionText} />
      <View style={styles.flex}>
        <Text variant="caption" tone="muted">
          {t('buyer.support.about')}
        </Text>
        <Text variant="bodyStrong" numberOfLines={1}>
          {label}
        </Text>
      </View>
      <Pressable
        onPress={onRemove}
        accessibilityRole="button"
        accessibilityLabel={t('buyer.support.removeRef')}
        hitSlop={4}
        style={styles.remove}
      >
        <Icon name="close" size={20} color={c.textMuted} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingStart: 16, paddingEnd: 4, paddingVertical: 8 },
  flex: { flex: 1, gap: 2 },
  remove: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
});
