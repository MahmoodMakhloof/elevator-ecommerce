import { memo } from 'react';
import { Pressable, View } from 'react-native';
import { Badge, Price, Text, formatDate, traderApi, useI18n, useTheme, listSeparator } from '@montra/core';
import { StatusBadge } from '../shared/StatusBadge';
import { itemName } from '../shared/format';
import { isShippingOverdue } from './orderLogic';

/** One order card: number, customer, first item (+N), what I get and what I collect. */
export const OrderRow = memo(function OrderRow({ order, onPress, now }: { order: traderApi.TraderSubOrder; onPress: (id: string) => void; now: number }) {
  const { t, locale } = useI18n();
  const theme = useTheme();
  const c = theme.colors;
  const items = order.subOrderItems ?? [];
  const first = items.length ? itemName(items[0].orderItem?.item, locale) : '';
  const late = isShippingOverdue(order, now);
  const number = order.order?.orderNumber ?? order.orderId.slice(0, 8);
  const view = order.supplierView;

  return (
    <Pressable
      onPress={() => onPress(order.id)}
      accessibilityRole="button"
      accessibilityLabel={`${t('trader.orders.orderNumber', { number })}${listSeparator()}${order.order?.user?.name ?? ''}`}
      style={({ pressed }) => ({
        gap: 6,
        padding: theme.spacing.md,
        borderRadius: theme.radius.lg,
        borderWidth: late ? 2 : 1,
        borderColor: late ? c.warning : c.border,
        backgroundColor: pressed ? c.muted : c.card,
      })}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm }}>
        <Text variant="bodyStrong" style={{ flex: 1, writingDirection: 'ltr' }} numberOfLines={1}>
          {`#${number}`}
        </Text>
        <StatusBadge kind="subOrder" status={order.status} />
      </View>
      <Text variant="caption" numberOfLines={1}>
        {`${order.order?.user?.name || t('trader.common.customer')} · ${formatDate(order.assignedAt ?? order.createdAt, locale)}`}
      </Text>
      {first ? (
        <Text variant="body" numberOfLines={1}>
          {first}
          {items.length > 1 ? ` ${t('trader.orders.moreItems', { count: items.length - 1 })}` : ''}
        </Text>
      ) : null}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.lg, flexWrap: 'wrap' }}>
        <View style={{ flexDirection: 'row', gap: 4, alignItems: 'baseline' }}>
          <Text variant="small">{t('trader.orders.owed')}</Text>
          <Price amount={view?.amountOwedToSupplier} currency={traderApi.STORE_CURRENCY} variant="label" />
        </View>
        {view && view.amountToCollectFromCustomer > 0 ? (
          <View style={{ flexDirection: 'row', gap: 4, alignItems: 'baseline' }}>
            <Text variant="small">{t('trader.orders.collect')}</Text>
            <Price amount={view.amountToCollectFromCustomer} currency={traderApi.STORE_CURRENCY} variant="label" tone="warning" />
          </View>
        ) : null}
        {late ? <Badge label={t('trader.orders.lateShipping')} tone="warning" icon="time-outline" /> : null}
      </View>
    </Pressable>
  );
});
