/**
 * OWNER: agent "business-factory-shared".
 * One cabin order (or an offer) in the factory's list: model, size, lift type,
 * delivery area, your price and status. Offers show the answer countdown.
 */

import { StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { Card, formatDate, formatMoney, Text, useI18n, type cabinApi, listSeparator } from '@montra/core';
import { deliveryAreaText, dimensionsText, doorsText, elevatorTypeText, modelName } from './format';
import { OfferCountdown } from './OfferCountdown';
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
  const price = formatMoney(yourPrice ?? order.manufacturerPrice, order.currency, null, locale);
  const area = deliveryAreaText(order, locale);

  return (
    <Card
      onPress={() => router.push({ pathname: '/factory/cabin-orders/[id]', params: { id: order.id } })}
      accessibilityLabel={`${t('factory.orders.openOrderA11y', { number: order.orderNumber })}${listSeparator()}${modelName(order.design, t, locale)}${listSeparator()}${price}`}
      style={styles.card}
    >
      <View style={styles.head}>
        <Text variant="bodyStrong" style={styles.flex} numberOfLines={1}>
          {modelName(order.design, t, locale)}
        </Text>
        {isOffer ? <OfferCountdown respondBy={respondBy} /> : <OrderStatusBadge status={order.status} />}
      </View>
      <Text variant="caption" style={styles.ltrAuto}>
        #{order.orderNumber} • {formatDate(order.createdAt, locale)}
      </Text>
      <Text variant="body">
        {elevatorTypeText(order.design, t)} • {dimensionsText(order.design, t)} • {doorsText(order.design, t)}
      </Text>
      {area ? <Text variant="caption">{t('factory.detail.deliveryArea')}: {area}</Text> : null}
      <View style={styles.head}>
        <View style={styles.flex}>
          <Text variant="small">{t('factory.orders.yourPrice')}</Text>
          <Text variant="heading" tone="primary" style={styles.ltrAuto}>
            {price}
          </Text>
        </View>
        {!isOffer && order.depositStatus !== 'NOT_REQUIRED' ? <DepositBadge status={order.depositStatus} /> : null}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { gap: 6 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  flex: { flex: 1 },
  ltrAuto: { textAlign: 'auto' },
});
