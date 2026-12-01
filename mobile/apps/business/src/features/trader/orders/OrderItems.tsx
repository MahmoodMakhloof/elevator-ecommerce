import { View } from 'react-native';
import { Image } from 'expo-image';
import { Divider, Icon, Price, Text, assetUrl, traderApi, useI18n, useTheme } from '@montra/core';
import { itemName, toAmount } from '../shared/format';

/** Items of my sub-order at my own prices (unit × quantity), with the total. */
export function OrderItems({ items }: { items: traderApi.TraderSubOrderItem[] }) {
  const { t, locale } = useI18n();
  const theme = useTheme();
  const total = items.reduce((sum, i) => sum + toAmount(i.orderItem?.unitSupplierPrice) * (i.orderItem?.quantity ?? 0), 0);
  return (
    <View style={{ gap: theme.spacing.md }}>
      {items.map((line) => {
        const oi = line.orderItem;
        const image = oi?.item?.image;
        return (
          <View key={line.id} style={{ flexDirection: 'row', gap: theme.spacing.md, alignItems: 'center' }}>
            {image ? (
              <Image source={{ uri: assetUrl(image) ?? image }} style={{ width: 48, height: 48, borderRadius: theme.radius.md, backgroundColor: theme.colors.muted }} contentFit="cover" />
            ) : (
              <View style={{ width: 48, height: 48, borderRadius: theme.radius.md, backgroundColor: theme.colors.muted, alignItems: 'center', justifyContent: 'center' }}>
                <Icon name="cube-outline" size={20} color={theme.colors.textMuted} />
              </View>
            )}
            <View style={{ flex: 1, gap: 2 }}>
              <Text variant="body" numberOfLines={2}>
                {itemName(oi?.item, locale) || t('trader.common.notAvailable')}
              </Text>
              <Text variant="small">
                {`${t('trader.common.qtyTimes', { count: oi?.quantity ?? 0 })}`}
              </Text>
            </View>
            <View style={{ alignItems: 'flex-end' }}>
              <Price amount={toAmount(oi?.unitSupplierPrice) * (oi?.quantity ?? 0)} currency={traderApi.STORE_CURRENCY} variant="label" />
              <Price amount={oi?.unitSupplierPrice} currency={traderApi.STORE_CURRENCY} variant="small" tone="muted" />
              {oi?.priceLocked ? <Text variant="small">{t('trader.orders.agreedPrice')}</Text> : null}
            </View>
          </View>
        );
      })}
      <Divider />
      <View style={{ flexDirection: 'row' }}>
        <Text variant="bodyStrong" style={{ flex: 1 }}>
          {t('trader.common.lineTotal')}
        </Text>
        <Price amount={total} currency={traderApi.STORE_CURRENCY} />
      </View>
    </View>
  );
}
