import { View } from 'react-native';
import { Card, Price, Text, formatDate, useI18n, useTheme, type projectsApi } from '@montra/core';
import { StatusBadge } from '../shared/StatusBadge';

/** A cabin order in the list: number, date, total, order + deposit status. */
export function CabinOrderCard({ order, onPress }: { order: projectsApi.CabinOrder; onPress: () => void }) {
  const { t, locale } = useI18n();
  const theme = useTheme();
  return (
    <Card onPress={onPress} accessibilityLabel={`${order.orderNumber}, ${t(`projects.status.order.${order.status}`)}`}>
      <View style={{ gap: theme.spacing.sm }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm }}>
          <Text variant="subheading" style={{ flex: 1, writingDirection: 'ltr', textAlign: 'left' }}>
            {order.orderNumber}
          </Text>
          <StatusBadge kind="order" status={order.status} />
        </View>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: theme.spacing.sm }}>
          <Text variant="caption">{formatDate(order.createdAt, locale)}</Text>
          <Price amount={order.total} currency={order.currency} />
        </View>
        {order.depositStatus === 'PENDING' ? (
          <Text variant="label" tone="warning">
            {t('projects.cabin.depositDue')}
          </Text>
        ) : null}
      </View>
    </Card>
  );
}
