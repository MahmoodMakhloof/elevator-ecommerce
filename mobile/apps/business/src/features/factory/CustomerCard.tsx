/**
 * OWNER: agent "business-factory-shared".
 * Customer identity, phone and address — only present once this factory has
 * accepted the order (backend toManufacturerOrderView). Before that only the
 * delivery area is shown. Call / WhatsApp buttons because the factory arranges
 * delivery directly with the customer.
 */

import { Linking, StyleSheet, View } from 'react-native';
import { Button, Card, formatPhone, SectionHeader, Text, useI18n, type cabinApi } from '@montra/core';
import { InfoRow } from '../shared/InfoRow';
import { addressLines, deliveryAreaText } from './format';

function digits(phone: string): string {
  return phone.replace(/[^\d]/g, '');
}

export function CustomerCard({ order }: { order: cabinApi.CabinOrder }) {
  const { t, locale } = useI18n();
  const area = deliveryAreaText(order, locale);
  const address = addressLines(order.shippingAddress, locale);
  const addressPhone = order.shippingAddress && typeof order.shippingAddress === 'object' ? order.shippingAddress.phone : undefined;
  const phone = order.customer?.phone || (typeof addressPhone === 'string' ? addressPhone : null);

  return (
    <Card style={styles.card}>
      <SectionHeader title={t('factory.detail.customer')} />
      {area ? <InfoRow label={t('factory.detail.deliveryArea')} value={area} /> : null}
      {order.customer ? (
        <>
          <InfoRow label={t('factory.detail.customerName')} value={order.customer.name} />
          {phone ? <InfoRow label={t('factory.detail.customerPhone')} value={formatPhone(phone)} ltr /> : null}
          {address.length ? (
            <InfoRow label={t('factory.detail.address')}>
              <View style={styles.flex}>
                {address.map((line) => (
                  <Text key={line} variant="bodyStrong">
                    {line}
                  </Text>
                ))}
              </View>
            </InfoRow>
          ) : null}
          {phone ? (
            <View style={styles.actions}>
              <Button
                label={t('factory.detail.whatsappCustomer')}
                variant="whatsapp"
                icon="logo-whatsapp"
                onPress={() => void Linking.openURL(`https://wa.me/${digits(phone)}`).catch(() => undefined)}
                style={styles.flex}
              />
              <Button
                label={t('factory.detail.callCustomer')}
                variant="outline"
                icon="call-outline"
                onPress={() => void Linking.openURL(`tel:${phone}`).catch(() => undefined)}
                style={styles.flex}
              />
            </View>
          ) : null}
        </>
      ) : (
        <Text variant="caption">{t('factory.detail.customerHidden')}</Text>
      )}
      {order.notes ? (
        <View style={styles.notes}>
          <Text variant="label">{t('factory.detail.notes')}</Text>
          <Text variant="body">{order.notes}</Text>
        </View>
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { gap: 6 },
  flex: { flex: 1 },
  actions: { flexDirection: 'row', gap: 8, marginTop: 6 },
  notes: { gap: 2, marginTop: 6 },
});
