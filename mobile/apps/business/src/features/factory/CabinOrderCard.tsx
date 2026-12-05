/**
 * One cabin order (or an offer) in the factory's list, v2 dense: model and
 * status, number · date, lift type · size · doors, delivery area, the five
 * floors (التصميم · العربون · التصنيع · الشحن · التركيب) and «سعرك» as the
 * card's one big number (Price, Latin digits, LTR). Offers show the countdown.
 */

import { StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { FloorIndicator, Price, Text, formatDate, formatMoney, joinList, useI18n, type cabinApi } from '@montra/core';
import { Surface } from '../business/dense/Surface';
import { space } from '../business/dense/tokens';
import { deliveryAreaText, dimensionsText, doorsText, elevatorTypeText, modelName } from './format';
import { OfferCountdown } from './OfferCountdown';
import { CABIN_FLOORS, cabinFloor } from './OrderProgress';
import { DepositBadge, OrderStatusBadge } from './StatusBadges';

export interface CabinOrderCardProps {
  order: cabinApi.CabinOrder;
  /** Set for an offer: shows the deadline instead of the order status. */
  respondBy?: string | null;
  yourPrice?: number;
}

export function CabinOrderCard({ order, respondBy, yourPrice }: CabinOrderCardProps) {
  const { t, locale } = useI18n();
  const isOffer = respondBy !== undefined;
  const amount = yourPrice ?? order.manufacturerPrice;
  const area = deliveryAreaText(order, locale);
  const floor = cabinFloor(order, isOffer);

  return (
    <Surface
      onPress={() => router.push({ pathname: '/factory/cabin-orders/[id]', params: { id: order.id } })}
      accessibilityLabel={joinList([
        t('factory.orders.openOrderA11y', { number: order.orderNumber }),
        modelName(order.design, t, locale),
        formatMoney(amount, order.currency, null, locale),
      ])}
    >
      <View style={styles.body}>
        <View style={styles.head}>
          <Text variant="bodyStrong" style={styles.flex} numberOfLines={1}>
            {modelName(order.design, t, locale)}
          </Text>
          {isOffer ? <OfferCountdown respondBy={respondBy} /> : <OrderStatusBadge status={order.status} />}
        </View>
        <Text variant="small" tone="muted" tabular>
          {`#${order.orderNumber} · ${formatDate(order.createdAt, locale)}`}
        </Text>
        <Text variant="caption" tone="muted" numberOfLines={2}>
          {[elevatorTypeText(order.design, t), dimensionsText(order.design, t), doorsText(order.design, t), area].filter(Boolean).join(' · ')}
        </Text>
        {floor !== null && order.status !== 'CANCELLED' ? (
          <FloorIndicator steps={CABIN_FLOORS.map((k) => t(`factory.floors.${k}`))} current={floor} digits="latin" style={styles.floors} />
        ) : null}
        <View style={styles.head}>
          <View style={styles.flex}>
            <Text variant="small" tone="muted">
              {t('factory.orders.yourPrice')}
            </Text>
            <Price amount={amount} currency={order.currency} variant="heading" currencyStyle={{ fontSize: 12 }} />
          </View>
          {!isOffer && order.depositStatus !== 'NOT_REQUIRED' ? <DepositBadge status={order.depositStatus} /> : null}
        </View>
      </View>
    </Surface>
  );
}

const styles = StyleSheet.create({
  body: { gap: space.s8 },
  head: { flexDirection: 'row', alignItems: 'center', gap: space.s8 },
  flex: { flex: 1 },
  floors: { marginVertical: space.s4 },
});
