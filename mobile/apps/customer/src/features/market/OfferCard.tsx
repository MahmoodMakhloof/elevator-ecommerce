/**
 * One trader's offer: prices per line (older offers: one price), trust signals (verified, rating,
 * foreign trader), terms (agent, origin, warranty, delivery, validity) and
 * the contact action. The cheapest active offer is highlighted.
 */

import { StyleSheet, View } from 'react-native';
import {
  Avatar,
  Badge,
  Button,
  Card,
  Icon,
  Price,
  formatMoney,
  Stars,
  Text,
  flag,
  formatDate,
  localizedName,
  relativeTime,
  useCountries,
  useI18n,
  useTheme,
  type PartOffer,
  type PlaceInfo,
  type RequestLine,
} from '@montra/core';
import { MarketFiles } from './MarketFiles';
import { CoverageBadge, OfferLines } from './OfferLines';

interface Props {
  offer: PartOffer;
  /** The request's place: currency/decimals and country for the "foreign trader" hint. */
  place: PlaceInfo;
  best: boolean;
  onContact?: () => void;
  revealing?: boolean;
  /** The request's lines: a line offer is shown line by line. */
  lines?: RequestLine[];
}

export function OfferCard({ offer, place, best, onContact, revealing, lines }: Props) {
  const theme = useTheme();
  const { t, locale } = useI18n();
  const c = theme.colors;
  const active = offer.status === 'ACTIVE';
  const decimals = place.country.currencyDecimals;
  const foreign = offer.trader.countryCode && offer.trader.countryCode !== place.countryCode;
  // Cached list (all countries): only used to name a foreign trader's country.
  const countries = useCountries(true);
  const traderCountry = countries.data?.find((x) => x.code === offer.trader.countryCode);
  const traderCountryName = traderCountry ? localizedName(traderCountry, locale) : offer.trader.countryCode;

  const terms: Array<{ icon: 'shield-checkmark-outline' | 'globe-outline' | 'ribbon-outline' | 'car-outline' | 'time-outline'; text: string }> = [];
  if (offer.isAgent !== null) terms.push({ icon: 'shield-checkmark-outline', text: offer.isAgent ? t('market.offer.agent') : t('market.offer.notAgent') });
  if (offer.origin) terms.push({ icon: 'globe-outline', text: t('market.offer.origin', { origin: offer.origin }) });
  if (offer.warrantyMonths) {
    terms.push({ icon: 'ribbon-outline', text: t('market.offer.warranty', { duration: t('common.units.months', { count: offer.warrantyMonths }) }) });
  }
  if (offer.deliveryDays !== null && offer.deliveryDays !== undefined) {
    terms.push({
      icon: 'car-outline',
      text:
        offer.deliveryDays === 0
          ? t('market.offer.deliveryNow')
          : t('market.offer.delivery', { duration: t('common.units.days', { count: offer.deliveryDays }) }),
    });
  }
  terms.push({ icon: 'time-outline', text: t('market.offer.validUntil', { date: formatDate(offer.validUntil, locale, true) }) });

  return (
    <Card style={[best && { borderColor: c.electric, borderWidth: 2 }, !active && styles.inactive]}>
      <View style={styles.gap}>
        <View style={styles.header}>
          <Avatar name={offer.trader.companyName} uri={offer.trader.logo} size={44} />
          <View style={styles.flex}>
            <View style={styles.nameRow}>
              <Text variant="bodyStrong" numberOfLines={1} style={styles.shrink}>
                {offer.trader.companyName}
              </Text>
              {offer.trader.isVerified ? (
                <View accessible accessibilityLabel={t('market.offer.verified')}>
                  <Icon name="checkmark-circle" size={18} color={c.success} />
                </View>
              ) : null}
            </View>
            <View style={styles.metaRow}>
              {offer.trader.rating > 0 ? (
                <View style={styles.nameRow}>
                  <Stars rating={offer.trader.rating} size={13} />
                  {offer.trader.ratingCount ? <Text variant="small">{t('market.offer.ratingCount', { count: offer.trader.ratingCount })}</Text> : null}
                </View>
              ) : (
                <Text variant="small">{t('market.offer.newTrader')}</Text>
              )}
              <Text variant="small">{t('market.offer.received', { time: relativeTime(offer.createdAt, t) })}</Text>
            </View>
            {foreign ? (
              <Text variant="small" tone="warning">{`${flag(offer.trader.countryCode)} ${t('market.offer.foreign', { country: traderCountryName })}`}</Text>
            ) : null}
          </View>
          {best ? <Badge label={t('market.offer.best')} tone="success" icon="trending-down" /> : null}
          {!active ? <Badge label={t(offer.status === 'WITHDRAWN' ? 'market.offer.withdrawn' : 'market.offer.expired')} /> : null}
        </View>

        <CoverageBadge offer={offer} />

        {offer.subscriber || offer.trader.confirmedDeals || offer.marketHints?.length ? (
          <View style={styles.metaRow}>
            {offer.subscriber ? <Badge label={t('market.offer.subscriber')} tone="primary" icon="star" /> : null}
            {offer.trader.confirmedDeals ? <Badge label={t('market.offer.confirmedDeals', { count: offer.trader.confirmedDeals })} tone="success" icon="checkmark-done" /> : null}
            {/* «السعر قريب من متوسط السوق» (≥ 5 data points in the country). */}
            {offer.marketHints?.length ? <Text variant="caption" tone="muted">{t('market.offer.nearMarket')}</Text> : null}
          </View>
        ) : null}

        {offer.priceUpdatedAt ? (
          <View style={styles.metaRow}>
            <Badge label={t('market.offer.priceUpdated')} tone="warning" icon="refresh" />
            {offer.previousMinPrice != null ? (
              <Text variant="small" style={styles.strike}>
                {t('market.offer.previousPrice', { price: formatMoney(offer.previousMinPrice, offer.currency, decimals, locale) })}
              </Text>
            ) : null}
          </View>
        ) : null}

        {offer.lineItems && lines?.length ? (
          <OfferLines offer={offer} lines={lines} decimals={decimals} best={best} />
        ) : (
        // Older offers (legacy per-offer «options») read as one price: the total.
        <View style={[styles.options, { borderColor: c.border, borderRadius: theme.radius.md }]}>
          <View style={styles.optionRow}>
            <Text variant="body" style={styles.flex}>
              {t('market.offer.price')}
            </Text>
            <Price amount={offer.total ?? Number(offer.minPrice)} currency={offer.currency} decimals={decimals} variant="subheading" tone={best ? 'success' : 'default'} />
          </View>
        </View>
        )}

        <View style={styles.terms}>
          {terms.map((x) => (
            <View key={x.text} style={styles.term}>
              <Icon name={x.icon} size={15} color={c.textMuted} />
              <Text variant="caption">{x.text}</Text>
            </View>
          ))}
        </View>
        {offer.note ? (
          <Text variant="body" style={[styles.note, { backgroundColor: c.muted, borderRadius: theme.radius.md }]}>
            {offer.note}
          </Text>
        ) : null}
        {offer.attachment ? <MarketFiles files={[offer.attachment]} title={t('market.lines.traderFile')} /> : null}
        {offer.contactMasked ? <Text variant="small">{t('market.offer.maskedNote')}</Text> : null}

        {onContact ? (
          <Button
            label={offer.contacted ? t('market.offer.contactAgain') : t('market.offer.contact')}
            variant={best ? 'whatsapp' : 'outline'}
            icon={offer.contacted ? 'call-outline' : 'logo-whatsapp'}
            loading={revealing}
            fullWidth
            onPress={onContact}
          />
        ) : null}
        {offer.myReview ? (
          <View style={styles.metaRow}>
            <Text variant="small">{t('market.offer.yourRating')}</Text>
            <Stars rating={offer.myReview.rating} size={14} />
            {offer.confirmedDeal ? <Badge label={t('market.offer.confirmedDeal')} tone="success" /> : null}
          </View>
        ) : offer.contacted ? (
          <Text variant="small">{t('market.offer.rateHint')}</Text>
        ) : null}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  gap: { gap: 12 },
  inactive: { opacity: 0.6 },
  header: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  flex: { flex: 1, gap: 2 },
  shrink: { flexShrink: 1 },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  options: { borderWidth: 1 },
  optionRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, minHeight: 48 },
  terms: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 14, rowGap: 6 },
  term: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  note: { padding: 10 },
  strike: { textDecorationLine: 'line-through' },
});
