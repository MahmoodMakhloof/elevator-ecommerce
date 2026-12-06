/**
 * OWNER: agent "customer-store".
 * Brand logo + name, used in the Store tab strip and the brands list.
 */

import { memo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { assetUrl, Card, Icon, Text, useI18n, useTheme, type storeApi } from '@montra/core';
import { productName } from '../lib/format';
import { ProductImage } from './ProductImage';

export const BRAND_ROW_HEIGHT = 72;

function open(brand: storeApi.StoreBrand) {
  router.push({ pathname: '/shop/brand/[id]', params: { id: brand.slug } });
}

function BrandChipBase({ brand }: { brand: storeApi.StoreBrand }) {
  const { locale } = useI18n();
  const name = productName(brand, locale);
  return (
    // Premium surface (ق٢): shadow-1, radius 16, no border.
    <Card onPress={() => open(brand)} accessibilityLabel={name} padded={false} style={styles.chip}>
      <ProductImage uri={assetUrl(brand.logo)} size={48} />
      <Text variant="small" center numberOfLines={1}>
        {name}
      </Text>
    </Card>
  );
}

function BrandRowBase({ brand }: { brand: storeApi.StoreBrand }) {
  const { t, locale } = useI18n();
  const theme = useTheme();
  const name = productName(brand, locale);
  return (
    <Pressable
      onPress={() => open(brand)}
      accessibilityRole="button"
      accessibilityLabel={name}
      style={({ pressed }) => [styles.row, { borderBottomColor: theme.colors.divider, opacity: pressed ? 0.85 : 1 }]}
    >
      <ProductImage uri={assetUrl(brand.logo)} size={48} />
      <View style={styles.flex}>
        <Text variant="bodyStrong" numberOfLines={1}>
          {name}
        </Text>
        <Text variant="caption">{t('store.home.productCount', { count: brand.productCount ?? 0 })}</Text>
      </View>
      <Icon name="chevron-forward" size={20} color={theme.colors.textMuted} flipRTL />
    </Pressable>
  );
}

export const BrandChip = memo(BrandChipBase);
export const BrandRow = memo(BrandRowBase);

const styles = StyleSheet.create({
  chip: { width: 96, padding: 12, gap: 8, alignItems: 'center' },
  row: { height: BRAND_ROW_HEIGHT, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, borderBottomWidth: StyleSheet.hairlineWidth },
  flex: { flex: 1 },
});
