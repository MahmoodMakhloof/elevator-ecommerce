/**
 * T-Offers: one offer as a card that can be compared without opening it. Trader (verified
 * mark, «سعر PRO»), rating · deals · distance, the price on one vertical line, and the facts:
 * when it arrives, the warranty, the part. «تواصل» is on every active card; the rest of the
 * card opens the offer (T-Offer).
 *   lead   the first offer in the chosen order: 2 px action border (when there is something to
 *          compare), the bigger price, the facts with icons and the full button;
 *   others the price with the difference from the cheapest («يزيد 250 ج.م»).
 * «أقل سعر» stays on the cheapest offer whatever the order is.
 */

import { Pressable, StyleSheet, View } from 'react-native';
import {
  Badge,
  Button,
  Icon,
  LowestBadge,
  Price,
  Text,
  elevation,
  formatMoney,
  formatNumber,
  joinList,
  useI18n,
  useMarketCopy,
  useTheme,
  type IconName,
  type PartOffer,
} from '@montra/core';
import { availabilityText, isPartial, offerPrice, partText, warrantyText } from './offerFacts';

export interface OfferCardProps {
  offer: PartOffer;
  decimals: number;
  /** The cheapest active offer (null = nothing to compare). */
  cheapest: PartOffer | null;
  lead: boolean;
  /** «تواصل» is this screen's one primary button (lead card, nobody contacted yet). */
  primary: boolean;
  onOpen: () => void;
  onContact: () => void;
}

export function OfferCard({ offer, decimals, cheapest, lead, primary, onOpen, onContact }: OfferCardProps) {
  const theme = useTheme();
  const { t, locale } = useI18n();
  const { t: mt } = useMarketCopy();
  const c = theme.colors;
  const active = offer.status === 'ACTIVE';
  const best = cheapest?.id === offer.id;
  const price = offerPrice(offer);
  // Only against a comparable total: same currency, and the same lines priced.
  const extra = active && cheapest && !best && cheapest.currency === offer.currency && !isPartial(offer) ? price - offerPrice(cheapest) : 0;
  const eta = availabilityText(offer, t);
  const warranty = warrantyText(offer, t);
  const part = partText(offer, t);
  const partial = isPartial(offer) && offer.coverage ? t('market.lines.covers', { priced: offer.coverage.priced, of: offer.coverage.of }) : null;
  const rating = offer.trader.rating > 0 ? formatNumber(offer.trader.rating, 1) : null;
  const meta = [
    offer.trader.confirmedDeals ? t('journey.offers.deals', { count: offer.trader.confirmedDeals }) : null,
    offer.distanceKm !== null && offer.distanceKm !== undefined ? t('roleHome.km', { km: offer.distanceKm }) : null,
    offer.trader.isFoundingTrader ? mt('market.offer.founding') : null,
    offer.featured ? t('market.offer.featured') : null,
  ].filter(Boolean) as string[];
  const contact = offer.contacted ? mt('market.offer.contactAgain') : offer.montra ? t('journey.offer.contactMontra') : lead ? mt('market.offer.contact') : t('journey.offers.contact');

  const label = joinList(
    [
      offer.trader.companyName,
      offer.trader.isVerified ? mt('market.offer.verified') : null,
      t('journey.offers.priceA11y', { price: formatMoney(price, offer.currency, decimals, locale) }),
      best ? t('journey.offers.bestA11y') : null,
      offer.proPrice ? t('journey.offers.proPrice') : null,
      rating ? `${rating}${offer.trader.ratingCount ? ` (${offer.trader.ratingCount})` : ''}` : mt('market.offer.newTrader'),
      ...meta,
      eta,
      warranty,
      part,
      partial,
    ],
    locale,
  );

  const facts: Array<{ icon: IconName; text: string }> = [
    ...(eta ? [{ icon: 'car-outline' as const, text: eta }] : []),
    ...(warranty ? [{ icon: 'shield-checkmark-outline' as const, text: warranty }] : []),
    ...(part ? [{ icon: 'cube-outline' as const, text: part }] : []),
  ];

  return (
    // The whole card opens the offer; for screen readers that is the first part (labelled), then the buttons.
    <Pressable
      onPress={onOpen}
      accessible={false}
      style={[
        styles.card,
        { backgroundColor: c.card, borderRadius: theme.radius.lg, borderColor: lead && cheapest ? c.action : 'transparent', opacity: active ? 1 : 0.6 },
        lead && cheapest ? null : elevation(1),
      ]}
    >
      <Pressable onPress={onOpen} accessibilityRole="button" accessibilityLabel={label} accessibilityHint={t('journey.offers.openHint')} style={({ pressed }) => [styles.open, pressed && styles.pressed]}>
        <View style={styles.head}>
          <View style={styles.who}>
            <View style={styles.name}>
              <Text variant="bodyStrong" numberOfLines={1} style={styles.trader}>
                {offer.trader.companyName}
              </Text>
              {offer.trader.isVerified ? <Icon name="verified-outline" size={18} color={c.action} /> : null}
              {offer.proPrice ? <Badge label={t('journey.offers.proPrice')} tone="primary" size="sm" /> : null}
            </View>
            <View style={styles.meta}>
              {rating ? <Icon name="star" size={13} color={c.star} /> : null}
              <Text variant="small" tabular numberOfLines={2} style={styles.detail}>
                {rating ? <Text variant="small" style={[styles.detail, styles.strong, { color: c.text }]}>{rating}</Text> : mt('market.offer.newTrader')}
                {rating && offer.trader.ratingCount ? ` (${offer.trader.ratingCount})` : ''}
                {meta.length ? ` · ${meta.join(' · ')}` : ''}
              </Text>
            </View>
          </View>
          <View style={styles.money}>
            <Price amount={price} currency={offer.currency} decimals={decimals} variant={lead ? 'title' : 'heading'} style={lead ? styles.leadPrice : null} currencyStyle={styles.currency} />
            {!active ? (
              <Badge label={t(offer.status === 'WITHDRAWN' ? 'market.offer.withdrawn' : 'market.offer.expired')} size="sm" />
            ) : best ? (
              <LowestBadge keyId={offer.id} />
            ) : extra > 0 ? (
              <Text variant="small" tabular>
                {t('journey.offers.more', { amount: formatMoney(extra, offer.currency, decimals, locale) })}
              </Text>
            ) : null}
          </View>
        </View>

        {lead && facts.length ? (
          <View style={[styles.facts, { borderTopColor: c.divider }]}>
            {facts.map((f) => (
              <View key={f.icon} style={styles.fact}>
                <Icon name={f.icon} size={18} color={c.textMuted} />
                <Text variant="small" numberOfLines={2} style={[styles.detail, styles.medium, { color: c.text }]}>
                  {f.text}
                </Text>
              </View>
            ))}
          </View>
        ) : null}
        {partial && lead ? <Badge label={partial} tone="warning" icon="list-outline" /> : null}
      </Pressable>

      {lead ? (
        active ? (
          <View style={styles.actions}>
            <Button label={contact} variant={primary ? 'primary' : 'actionOutline'} onPress={onContact} style={styles.main} />
            <Button label={t('journey.offers.open')} variant="outline" onPress={onOpen} />
          </View>
        ) : null
      ) : facts.length || active ? (
        <View style={styles.foot}>
          <View style={styles.footText}>
            <Text variant="small" numberOfLines={3} style={[styles.detail, { color: c.text }]}>
              {[[eta, warranty].filter(Boolean).join(' · '), part].filter(Boolean).join('\n')}
            </Text>
            {partial ? <Badge label={partial} tone="warning" icon="list-outline" /> : null}
          </View>
          {active ? <Button label={contact} accessibilityLabel={`${contact}: ${offer.trader.companyName}`} variant="actionOutline" onPress={onContact} style={styles.side} /> : null}
        </View>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: 2, padding: 14, gap: 12 },
  open: { gap: 12 },
  pressed: { opacity: 0.7 },
  head: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
  who: { flex: 1, minWidth: 0, gap: 2 },
  name: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 28 },
  trader: { fontSize: 16, fontWeight: '700', flexShrink: 1 },
  meta: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  detail: { fontSize: 13, flexShrink: 1 },
  strong: { fontWeight: '700' },
  medium: { fontWeight: '500' },
  money: { alignItems: 'flex-end', gap: 2 },
  leadPrice: { fontWeight: '800' },
  currency: { fontSize: 13 },
  facts: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', columnGap: 12, rowGap: 8, borderTopWidth: 1, paddingTop: 12 },
  fact: { flexDirection: 'row', alignItems: 'center', gap: 6, flexShrink: 1 },
  actions: { flexDirection: 'row', gap: 8 },
  main: { flex: 1 },
  foot: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  footText: { flex: 1, gap: 6 },
  side: { minWidth: 104 },
});
