/**
 * OWNER: agent "customer-store".
 * Four-step order progress (placed → confirmed → shipped → delivered), the
 * same mapping as the web order page: PROCESSING counts as confirmed and
 * DELIVERY_FAILED stays at shipped (the goods left; delivery failed).
 * Cancelled orders show a single cancelled state instead.
 */

import { StyleSheet, View } from 'react-native';
import { Icon, Text, useI18n, useTheme, type IconName, type storeApi } from '@montra/core';

const STEPS: Array<{ key: string; icon: IconName }> = [
  { key: 'placed', icon: 'time-outline' },
  { key: 'confirmed', icon: 'checkmark-circle-outline' },
  { key: 'shipped', icon: 'car-outline' },
  { key: 'delivered', icon: 'cube-outline' },
];

function stepIndex(s: storeApi.OrderStatus): number {
  switch (s) {
    case 'CONFIRMED':
    case 'PROCESSING':
      return 1;
    case 'SHIPPED':
    case 'DELIVERY_FAILED':
      return 2;
    case 'DELIVERED':
      return 3;
    default:
      return 0;
  }
}

export function OrderTimeline({ status }: { status: storeApi.OrderStatus }) {
  const { t } = useI18n();
  const theme = useTheme();
  if (status === 'CANCELLED') {
    return (
      <View style={styles.cancelled} accessibilityLabel={t('store.orderStatus.CANCELLED')}>
        <Icon name="close-circle" size={22} color={theme.colors.danger} />
        <Text variant="bodyStrong" tone="danger">
          {t('store.orderStatus.CANCELLED')}
        </Text>
      </View>
    );
  }
  const current = stepIndex(status);
  return (
    <View style={styles.row} accessibilityRole="progressbar" accessibilityLabel={t('store.timeline.a11y', { step: t(`store.timeline.${STEPS[current].key}`) })}>
      {STEPS.map((s, i) => {
        const done = i <= current;
        const color = done ? theme.colors.electric : theme.colors.borderStrong;
        return (
          <View key={s.key} style={styles.step}>
            <View style={styles.track}>
              <View style={[styles.line, { backgroundColor: i === 0 ? 'transparent' : i <= current ? theme.colors.electric : theme.colors.border }]} />
              <View style={[styles.dot, { borderColor: color, backgroundColor: done ? theme.colors.electric : theme.colors.card }]}>
                <Icon name={s.icon} size={16} color={done ? theme.colors.onElectric : theme.colors.textMuted} />
              </View>
              <View style={[styles.line, { backgroundColor: i === STEPS.length - 1 ? 'transparent' : i < current ? theme.colors.electric : theme.colors.border }]} />
            </View>
            <Text variant="small" center style={{ color: done ? theme.colors.text : theme.colors.textMuted }}>
              {t(`store.timeline.${s.key}`)}
            </Text>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row' },
  step: { flex: 1, alignItems: 'center', gap: 6 },
  track: { flexDirection: 'row', alignItems: 'center', alignSelf: 'stretch' },
  line: { flex: 1, height: 2 },
  dot: { width: 32, height: 32, borderRadius: 16, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  cancelled: { flexDirection: 'row', alignItems: 'center', gap: 8 },
});
