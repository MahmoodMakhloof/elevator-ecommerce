/**
 * T-Offers row: trader name (+ «سعر PRO», action tone: amber is kept for the screen's ≤ 2 signals), the price on one vertical line
 * (18/700, LTR, tabular), then rating · confirmed deals · distance, and the
 * availability («متوفر اليوم» in success). The cheapest active offer carries the
 * 2 px action border. The whole row opens the offer (T-Offer).
 */

import { Pressable, StyleSheet, View } from 'react-native';
import { Badge, Icon, Price, Text, elevation, formatMoney, formatNumber, useI18n, useMarketCopy, useReducedMotion, useTheme, type PartOffer, type TFunction } from '@montra/core';

export function availabilityText(o: Pick<PartOffer, 'deliveryDays'>, t: TFunction): string | null {
  if (o.deliveryDays === null || o.deliveryDays === undefined) return null;
  if (o.deliveryDays === 0) return t('journey.offers.today');
  return t('journey.offers.within', { duration: t('common.units.days', { count: o.deliveryDays }) });
}

export function OfferRow({ offer, decimals, best, onPress }: { offer: PartOffer; decimals: number; best: boolean; onPress: () => void }) {
  const theme = useTheme();
  const reduce = useReducedMotion();
  const { t, locale } = useI18n();
  const { t: mt } = useMarketCopy();
  const c = theme.colors;
  const active = offer.status === 'ACTIVE';
  const eta = availabilityText(offer, t);
  const meta = [
    offer.trader.rating > 0 ? `${formatNumber(offer.trader.rating, 1)}${offer.trader.ratingCount ? ` (${offer.trader.ratingCount})` : ''}` : mt('market.offer.newTrader'),
    offer.trader.confirmedDeals ? t('journey.offers.deals', { count: offer.trader.confirmedDeals }) : null,
    offer.trader.isFoundingTrader ? mt('market.offer.founding') : null,
    offer.featured ? t('market.offer.featured') : null,
    offer.distanceKm !== null && offer.distanceKm !== undefined ? t('roleHome.km', { km: offer.distanceKm }) : null,
  ].filter(Boolean) as string[];
  const price = offer.total ?? Number(offer.minPrice);

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={[
        offer.trader.companyName,
        Number.isFinite(price) ? t('journey.offers.priceA11y', { price: formatMoney(price, offer.currency, decimals, locale) }) : null,
        best ? t('journey.offers.bestA11y') : null,
        offer.proPrice ? t('journey.offers.proPrice') : null,
        ...meta,
        eta,
      ]
        .filter(Boolean)
        .join('. ')}
      style={({ pressed }) => [
        styles.card,
        {
          backgroundColor: pressed ? c.background : c.card,
          borderRadius: theme.radius.lg,
          borderColor: best ? c.action : 'transparent',
          borderWidth: 2,
          opacity: active ? 1 : 0.6,
        },
        elevation(1),
        pressed && !reduce ? { transform: [{ scale: 0.99 }] } : null,
      ]}
    >
      <View style={styles.line}>
        <View style={styles.name}>
          <Text variant="label" numberOfLines={1} style={styles.shrink}>
            {offer.trader.companyName}
          </Text>
          {offer.proPrice ? <Badge label={t('journey.offers.proPrice')} tone="primary" size="sm" /> : null}
          {!active ? <Badge label={t(offer.status === 'WITHDRAWN' ? 'market.offer.withdrawn' : 'market.offer.expired')} size="sm" /> : null}
        </View>
        <Price amount={price} currency={offer.currency} decimals={decimals} variant="subheading" style={styles.price} currencyStyle={styles.currency} />
      </View>
      <View style={styles.line}>
        <View style={styles.meta}>
          {offer.trader.rating > 0 ? <Icon name="star" size={13} color={c.star} /> : null}
          <Text variant="small" tone="muted" numberOfLines={1} tabular style={styles.shrink}>
            {meta.join(' · ')}
          </Text>
        </View>
        {eta ? (
          <Text variant="small" style={{ color: offer.deliveryDays === 0 ? c.success : c.textMuted, fontWeight: '500' }}>
            {eta}
          </Text>
        ) : null}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { paddingVertical: 10, paddingHorizontal: 14, gap: 8, minHeight: 72 },
  line: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  name: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8, minWidth: 0 },
  meta: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 4, minWidth: 0 },
  shrink: { flexShrink: 1 },
  price: { fontSize: 18, fontWeight: '700' },
  currency: { fontSize: 12 },
});

/** «ترتيب»: every sort (price too) really sorts; ties keep the server order. Inactive offers go last. */
export type OfferSort = 'price' | 'rating' | 'distance' | 'delivery';

export function sortOffersBy(offers: PartOffer[], sort: OfferSort): PartOffer[] {
  const active = (o: PartOffer) => (o.status === 'ACTIVE' ? 0 : 1);
  const key = (o: PartOffer): number => {
    switch (sort) {
      case 'rating':
        return -(o.trader.rating ?? 0);
      case 'distance':
        return o.distanceKm ?? Number.MAX_SAFE_INTEGER;
      case 'delivery':
        return o.deliveryDays ?? Number.MAX_SAFE_INTEGER;
      default: {
        const p = o.total ?? Number(o.minPrice);
        return Number.isFinite(p) ? p : Number.MAX_SAFE_INTEGER;
      }
    }
  };
  return offers
    .map((o, i) => ({ o, i }))
    .sort((a, b) => active(a.o) - active(b.o) || key(a.o) - key(b.o) || a.i - b.i)
    .map((x) => x.o);
}
