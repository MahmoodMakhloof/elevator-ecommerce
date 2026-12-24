/**
 * Alternatives around a request (COMPLETE-MARKET): the store link «القطعة دي
 * موجودة في المتجر بسعر X» + «اشتري الآن» (storefront prices, EG store only),
 * and matching used listings (shown when the customer accepts used parts or
 * when the no-response rescue ran). Data: GET /market/requests/:id/alternatives.
 */
import { Image, Pressable, StyleSheet, View } from 'react-native';
import { router, type Href } from 'expo-router';
import { Button, Card, SectionHeader, Text, assetUrl, formatMoney, marketApi, useApi, useI18n, useTheme, type PartRequestDetail } from '@montra/core';

export function Alternatives({ request }: { request: PartRequestDetail }) {
  const { t, locale } = useI18n();
  const theme = useTheme();
  const noOffers = (request.offers ?? []).filter((o) => o.status === 'ACTIVE').length === 0;
  const { data } = useApi((signal) => marketApi.requestAlternatives(request.id), [request.id, request.rescueAt]);
  if (!data) return null;
  const showUsed = data.used.length > 0 && (data.acceptUsed || !!data.rescueAt || noOffers);
  if (!data.store.length && !showUsed) return null;
  return (
    <View style={styles.gap} nativeID="alternatives">
      <SectionHeader title={t('market.alt.title')} />
      {data.rescueAt && noOffers ? <Text variant="small" tone="warning">{t('market.alt.rescue')}</Text> : null}
      {data.store.map((m) => (
        <Card key={`${m.line}-${m.item.id}`}>
          <View style={styles.row}>
            {m.item.image ? <Image source={{ uri: assetUrl(m.item.image) ?? undefined }} style={[styles.thumb, { borderRadius: theme.radius.sm, backgroundColor: theme.colors.photo }]} /> : null}
            <View style={styles.flex}>
              <Text variant="bodyStrong" numberOfLines={2}>{(locale === 'ar' ? m.item.nameAr : null) || m.item.name}</Text>
              <Text variant="small" tone="success">{t('market.alt.inStore', { price: formatMoney(m.item.price, m.item.currency, 2, locale) })}</Text>
            </View>
            <Button
              label={t('market.alt.buyNow')}
              size="sm"
              variant="electric"
              onPress={() => router.push({ pathname: '/shop/item/[id]', params: { id: m.item.slug || m.item.id } } as Href)}
            />
          </View>
        </Card>
      ))}
      {showUsed ? (
        <View style={styles.gap}>
          <Text variant="label">{t('market.alt.usedTitle')}</Text>
          {data.acceptUsed ? <Text variant="small" tone="muted">{t('market.alt.usedHint')}</Text> : null}
          {data.used.map((l) => (
            <Pressable key={l.id} onPress={() => router.push({ pathname: '/used/[id]', params: { id: l.id } } as Href)} accessibilityRole="button" accessibilityLabel={l.title}>
              <Card>
                <View style={styles.row}>
                  {l.image ? <Image source={{ uri: assetUrl(l.image) ?? undefined }} style={[styles.thumb, { borderRadius: theme.radius.sm }]} /> : null}
                  <View style={styles.flex}>
                    <Text variant="bodyStrong" numberOfLines={2}>{l.title}</Text>
                    <Text variant="small" tone="primary">
                      {l.price != null ? formatMoney(l.price, l.currency, l.currencyDecimals, locale) : ''}
                      {l.priceMode === 'NEGOTIABLE' ? ` · ${t('market.alt.negotiable')}` : ''}
                    </Text>
                  </View>
                </View>
              </Card>
            </Pressable>
          ))}
          {data.usedWantedId ? (
            <Button label={t('market.alt.wanted')} size="sm" variant="ghost" onPress={() => router.push({ pathname: '/used/wanted/[id]', params: { id: data.usedWantedId! } } as Href)} />
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  gap: { gap: 10 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  flex: { flex: 1, gap: 2 },
  thumb: { width: 56, height: 56 },
});
