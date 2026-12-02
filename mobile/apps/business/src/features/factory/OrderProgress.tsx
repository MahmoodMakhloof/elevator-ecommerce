/**
 * OWNER: agent "business-factory-shared".
 * Four-step progress (placed → production → shipped → delivered). CONFIRMED and
 * PROCESSING both count as "production": accepting an offer already means the
 * factory owns the build. Cancelled orders show a banner instead (see the screen).
 */

import { StyleSheet, View } from 'react-native';
import { Card, Icon, SectionHeader, Text, useI18n, useTheme, type cabinApi } from '@montra/core';

const RANK: Partial<Record<cabinApi.CabinOrderStatus, number>> = { PENDING: 0, CONFIRMED: 1, PROCESSING: 1, SHIPPED: 2, DELIVERED: 3 };
const STEPS = ['factory.detail.stepPlaced', 'factory.detail.stepProduction', 'factory.detail.stepShipped', 'factory.detail.stepDelivered'];

export function OrderProgress({ status }: { status: cabinApi.CabinOrderStatus }) {
  const { t } = useI18n();
  const { colors } = useTheme();
  const rank = RANK[status];
  if (rank === undefined) return null;
  // Delivered is the last step and is done, not "current".
  const doneUpTo = status === 'DELIVERED' ? 3 : rank - 1;

  return (
    <Card style={styles.card}>
      <SectionHeader title={t('factory.detail.progress')} />
      {STEPS.map((key, i) => {
        const done = i <= doneUpTo;
        const current = !done && i === rank;
        const color = done ? colors.success : current ? colors.electric : colors.borderStrong;
        const state = done ? t('factory.detail.stepDone') : current ? t('factory.detail.stepCurrent') : t('factory.detail.stepUpcoming');
        return (
          <View key={key} style={styles.row} accessible accessibilityLabel={`${t(key)}: ${state}`}>
            <Icon name={done ? 'checkmark-circle' : current ? 'radio-button-on' : 'ellipse-outline'} color={color} size={22} />
            <Text variant={current ? 'bodyStrong' : 'body'} tone={done || current ? 'default' : 'muted'} style={styles.flex}>
              {t(key)}
            </Text>
            <Text variant="small">{state}</Text>
          </View>
        );
      })}
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { gap: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 32 },
  flex: { flex: 1 },
});
