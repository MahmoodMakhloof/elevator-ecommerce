import { View } from 'react-native';
import { Card, Divider, Price, Text, formatDate, localizedName, useI18n, useTheme, type projectsApi } from '@montra/core';
import { StatusBadge } from '../shared/StatusBadge';

/**
 * Supply orders created by the award (one per supplier behind the scenes;
 * the supplier is never named). Line prices are what the customer pays and
 * add up to the order total.
 */
export function ProjectOrdersList({ orders }: { orders: projectsApi.ProjectOrder[] }) {
  const { t, locale } = useI18n();
  const theme = useTheme();
  return (
    <View style={{ gap: theme.spacing.md }}>
      {orders.map((order) => (
        <Card key={order.id}>
          <View style={{ gap: theme.spacing.sm }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm }}>
              <View style={{ flex: 1 }}>
                <Text variant="bodyStrong" style={{ writingDirection: 'ltr', alignSelf: 'flex-start' }} selectable>
                  {order.orderNumber}
                </Text>
                <Text variant="caption">{t('projects.orders.createdOn', { date: formatDate(order.createdAt, locale) })}</Text>
              </View>
              <StatusBadge kind="order" status={order.status} />
            </View>
            <Divider />
            {order.items.map((line) => (
              <View key={line.id} style={{ flexDirection: 'row', gap: theme.spacing.sm, alignItems: 'center' }}>
                <Text variant="body" style={{ flex: 1 }} numberOfLines={2}>
                  {line.item ? localizedName(line.item, locale) : t('projects.orders.item')}
                </Text>
                <Text variant="caption" style={{ writingDirection: 'ltr' }}>
                  ×{line.quantity}
                </Text>
                <Price amount={line.totalPrice} currency={order.currency} variant="label" />
              </View>
            ))}
            <Divider />
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <Text variant="bodyStrong">{t('projects.orders.total')}</Text>
              <Price amount={order.total} currency={order.currency} />
            </View>
            <Text variant="caption">{t(`projects.status.payment.${order.paymentStatus}`)}</Text>
          </View>
        </Card>
      ))}
    </View>
  );
}
