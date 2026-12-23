/**
 * OWNER: agent "customer-market" — T-Offer: one offer in full. The price is the
 * hero on the one ink card (trader, rating, confirmed deals, verified as text; «سعر PRO» is its
 * one distinction), then
 * the facts (condition, availability, warranty, validity), the trader's note
 * and file, the per-line prices / options, and «تواصل مع التاجر» → T-Contact.
 * Rating (after contact) and «إبلاغ» stay here.
 * Params: `offerId`; `requestId` (to load the request). Without `requestId`
 * (rate links: there is no single-offer endpoint) it shows just the rating form,
 * like the web /market/rate page.
 */

import { useCallback, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { router, Stack, useFocusEffect, useLocalSearchParams } from 'expo-router';
import {
  Avatar,
  Badge,
  Button,
  Card,
  DetailSkeleton,
  EmptyState,
  ErrorState,
  Icon,
  Price,
  Rise,
  Screen,
  Stars,
  Text,
  elevation,
  formatDate,
  formatMoney,
  formatNumber,
  formatPhone,
  localizeCity,
  marketApi,
  relativeTime,
  useApi,
  useI18n,
  useMarketCopy,
  useSession,
  useTheme,
  type PartOffer,
} from '@montra/core';
import { SignInPrompt } from '../../../src/components/SignInPrompt';
import { MarketFiles } from '../../../src/features/market/MarketFiles';
import { CoverageBadge, OfferLines } from '../../../src/features/market/OfferLines';
import { availabilityText } from '../../../src/features/market/offerFacts';
import { callPhone, openWhatsApp } from '../../../src/features/market/contactLinks';
import { openingLine } from '../../../src/features/market/openingHours';
import { RateForm } from '../../../src/features/market/RateForm';
import { ReportButton } from '../../../src/features/reports/ReportButton';

export default function RequestOfferOfferIdScreen() {
  const theme = useTheme();
  const { t, locale } = useI18n();
  const { t: mt } = useMarketCopy();
  const c = theme.colors;
  const { offerId, requestId } = useLocalSearchParams<{ offerId: string; requestId?: string }>();
  const signedIn = useSession((s) => s.status === 'signedIn');
  const { data, error, loading, reload, refresh, refreshing, setData } = useApi(() => marketApi.getMyRequest(String(requestId)), [requestId], {
    enabled: signedIn && !!requestId,
  });
  const [ratedAlone, setRatedAlone] = useState<number | null>(null);

  // Back from T-Contact / T-Deal: the reveal, rating window and deal changed the offer; refresh quietly.
  const focusedOnce = useRef(false);
  const refreshRef = useRef(refresh);
  refreshRef.current = refresh;
  const canLoad = signedIn && !!requestId;
  useFocusEffect(
    useCallback(() => {
      if (focusedOnce.current && canLoad) void refreshRef.current();
      focusedOnce.current = true;
    }, [canLoad]),
  );

  const header = <Stack.Screen options={{ title: t('market.screens.offer') }} />;
  if (!signedIn) {
    return (
      <Screen padded={false}>
        {header}
        <SignInPrompt />
      </Screen>
    );
  }

  const thanks = (rating: number) => (
    <Card>
      <View style={styles.thanks}>
        <Icon name="checkmark-circle" size={40} color={c.success} />
        <Text variant="subheading" center>
          {t('market.rate.doneTitle')}
        </Text>
        <Stars rating={rating} size={20} />
      </View>
    </Card>
  );

  // No request id: rating only.
  if (!requestId) {
    return (
      <Screen scroll>
        {header}
        {ratedAlone ? thanks(ratedAlone) : (
          <Card>
            <RateForm offerId={String(offerId)} onDone={(r) => setRatedAlone(r.rating)} />
          </Card>
        )}
        <Button label={t('market.detail.requestAgain')} variant="outline" icon="camera-outline" fullWidth onPress={() => router.replace('/request/new')} />
      </Screen>
    );
  }

  if (loading) {
    return (
      <Screen padded={false}>
        {header}
        <DetailSkeleton blocks={3} />
      </Screen>
    );
  }
  if (error || !data) {
    return (
      <Screen padded={false}>
        {header}
        <ErrorState error={error} onRetry={() => void reload()} />
      </Screen>
    );
  }

  const offer = data.offers.find((o) => o.id === offerId);
  if (!offer) {
    return (
      <Screen padded={false}>
        {header}
        <EmptyState
          icon="search-outline"
          title={t('market.detail.offerNotFound')}
          action={{ label: t('market.rate.viewRequest'), onPress: () => router.replace({ pathname: '/request/[id]', params: { id: data.id } }) }}
        />
      </Screen>
    );
  }
  const decimals = data.country.currencyDecimals;
  const active = data.offers.filter((o) => o.status === 'ACTIVE');
  const cheapest = active.reduce<PartOffer | null>((m, o) => (!m || Number(o.total ?? o.minPrice) < Number(m.total ?? m.minPrice) ? o : m), null);
  const isBest = cheapest?.id === offer.id && active.length > 1;
  const price = offer.total ?? Number(offer.minPrice);
  const trader = offer.trader;
  const traderMeta = [
    trader.rating > 0 ? `${formatNumber(trader.rating, 1)}${trader.ratingCount ? ` (${t('journey.offer.ratings', { count: trader.ratingCount })})` : ''}` : mt('market.offer.newTrader'),
    trader.confirmedDeals ? t('journey.offer.confirmedDeals', { count: trader.confirmedDeals }) : null,
    // Verified reads as text: the hero keeps one distinction only (the «سعر PRO» badge).
    trader.isVerified ? mt('market.offer.verified') : null,
    trader.isFoundingTrader ? mt('market.offer.founding') : null,
    offer.featured ? t('market.offer.featured') : null,
    localizeCity(trader.city, locale),
  ].filter(Boolean) as string[];

  const facts: Array<{ k: string; v: string }> = [];
  if (offer.isAgent !== null) facts.push({ k: t('journey.offer.condition'), v: offer.isAgent ? t('market.offer.agent') : t('market.offer.notAgent') });
  else if (offer.origin) facts.push({ k: t('journey.offer.origin'), v: offer.origin });
  const eta = availabilityText(offer, t);
  if (eta) facts.push({ k: t('journey.offer.availability'), v: eta });
  if (offer.warrantyMonths) facts.push({ k: t('journey.offer.warranty'), v: t('common.units.months', { count: offer.warrantyMonths }) });
  facts.push({ k: t('journey.offer.validity'), v: formatDate(offer.validUntil, locale) });
  if (offer.isAgent !== null && offer.origin) facts.push({ k: t('journey.offer.origin'), v: offer.origin });
  if (offer.distanceKm !== null && offer.distanceKm !== undefined) facts.push({ k: t('journey.offer.distance'), v: t('roleHome.km', { km: offer.distanceKm }) });

  const openContact = () =>
    router.push({ pathname: '/request/contact/[offerId]', params: { offerId: offer.id, requestId: data.id } });

  return (
    <Screen
      scroll
      refreshing={refreshing}
      onRefresh={() => void refresh()}
      footer={
        offer.status === 'ACTIVE' || offer.contacted ? (
          <View style={styles.footer}>
            <Button
              label={offer.contacted ? mt('journey.offer.contactAgain') : offer.montra ? t('journey.offer.contactMontra') : mt('journey.offer.contact')}
              icon={offer.contacted ? 'call-outline' : 'chatbubble-ellipses-outline'}
              size="lg"
              fullWidth
              onPress={openContact}
            />
            <Text variant="small" tone="muted" center>
              {mt('journey.offer.direct')}
            </Text>
          </View>
        ) : undefined
      }
    >
      <Stack.Screen options={{ title: isBest ? t('journey.offer.bestTitle') : t('market.screens.offer') }} />

      <Rise>
        <View style={[styles.hero, { backgroundColor: c.ink, borderRadius: theme.radius.xl }]}>
          <View style={styles.traderRow}>
            <Avatar name={trader.companyName} uri={trader.logo} size={48} square tone="inkSoft" />
            <View style={styles.flexGap}>
              <View style={styles.nameRow}>
                <Text variant="bodyStrong" numberOfLines={1} style={[styles.shrink, { color: c.onInk, fontSize: 16 }]}>
                  {trader.companyName}
                </Text>
              </View>
              <View style={styles.nameRow}>
                {trader.rating > 0 ? <Icon name="star" size={13} color={c.star} /> : null}
                <Text variant="small" tabular numberOfLines={2} style={[styles.shrink, { color: c.onInkMuted }]}>
                  {traderMeta.join(' · ')}
                </Text>
              </View>
            </View>
          </View>
          <View style={styles.priceRow}>
            <View style={styles.priceLabel}>
              <Text variant="small" style={{ color: c.onInkMuted }}>
                {t('market.offer.price')}
              </Text>
              {offer.proPrice ? <Badge label={t('journey.offers.proPrice')} tone="signal" size="sm" /> : null}
            </View>
            <Price
              amount={price}
              currency={offer.currency}
              decimals={decimals}
              variant="display"
              style={[styles.bigPrice, { color: c.onInk }]}
              currencyStyle={{ color: c.onInkMuted, fontSize: 14 }}
            />
          </View>
        </View>
      </Rise>

      {offer.priceUpdatedAt ? (
        <View style={styles.inline}>
          <Badge label={t('market.offer.priceUpdated')} tone="warning" icon="refresh" />
          {offer.previousMinPrice != null ? (
            <Text variant="small" tone="muted" style={styles.strike}>
              {t('market.offer.previousPrice', { price: formatMoney(offer.previousMinPrice, offer.currency, decimals, locale) })}
            </Text>
          ) : null}
        </View>
      ) : null}
      {offer.status !== 'ACTIVE' ? <Badge label={t(offer.status === 'WITHDRAWN' ? 'market.offer.withdrawn' : 'market.offer.expired')} /> : null}

      {offer.contact && (offer.contact.phone || offer.contact.whatsappUrl) ? (
        // Already revealed (GET …/requests/:id offers[].contact): the number and quick actions here,
        // no second reveal. The footer still opens T-Contact for the full card.
        <Card>
          <View style={styles.gap}>
            <Text variant="label">{mt('journey.offer.contactAgain')}</Text>
            {offer.contact.phone ? (
              <Text tabular selectable style={[styles.phone, { color: c.text }]} accessibilityLabel={offer.contact.phone}>
                {formatPhone(offer.contact.phone)}
              </Text>
            ) : null}
            {openingLine(offer.contact.openingStatus, t) ? (
              <Text variant="small" tone="muted">
                {openingLine(offer.contact.openingStatus, t)}
              </Text>
            ) : null}
            <View style={styles.inline}>
              {offer.contact.phone ? (
                <Button
                  label={t('journey.contact.call')}
                  icon="call-outline"
                  variant="outline"
                  size="sm"
                  onPress={() => void callPhone(offer.contact!.phone!)}
                />
              ) : null}
              {offer.contact.whatsappUrl ? (
                <Button
                  label={t('journey.contact.whatsapp')}
                  icon="logo-whatsapp"
                  variant="outline"
                  size="sm"
                  onPress={() => void openWhatsApp(offer.contact!.whatsappUrl!, t('market.contact.whatsappMessage', { title: data.title, ref: data.reference }))}
                />
              ) : null}
            </View>
          </View>
        </Card>
      ) : null}

      <Rise index={1}>
        <View style={[styles.facts, { backgroundColor: c.card, borderRadius: theme.radius.lg }, elevation(1)]}>
          {facts.map((f, i) => (
            <View
              key={f.k}
              style={[
                styles.fact,
                i < facts.length - (facts.length % 2 === 0 ? 2 : 1) && { borderBottomWidth: 1, borderBottomColor: c.divider },
                i % 2 === 0 && i < facts.length - 1 && { borderEndWidth: 1, borderEndColor: c.divider },
              ]}
            >
              <Text variant="small" tone="muted">
                {f.k}
              </Text>
              <Text variant="label">{f.v}</Text>
            </View>
          ))}
        </View>
      </Rise>

      <CoverageBadge offer={offer} />
      {offer.lineItems && data.lines?.length ? (
        <Card>
          <OfferLines offer={offer} lines={data.lines} decimals={decimals} best={isBest} />
        </Card>
      ) : null}

      {offer.note || offer.attachment || offer.contactMasked ? (
        <Rise index={2}>
          <Card>
            <View style={styles.gap}>
              {offer.note ? (
                <Text variant="caption" tone="muted" selectable>
                  {offer.note}
                </Text>
              ) : null}
              {offer.attachment ? <MarketFiles files={[offer.attachment]} title={mt('market.lines.traderFile')} /> : null}
              {offer.contactMasked ? <Text variant="small" tone="muted">{mt('market.offer.maskedNote')}</Text> : null}
            </View>
          </Card>
        </Rise>
      ) : null}

      {offer.subscriber || offer.marketHints?.length ? (
        <View style={styles.inline}>
          {offer.subscriber ? <Badge label={mt('market.offer.subscriber')} tone="primary" icon="star-outline" /> : null}
          {offer.marketHints?.length ? <Text variant="small" tone="muted">{t('market.offer.nearMarket')}</Text> : null}
        </View>
      ) : null}
      <Text variant="small" tone="faint">
        {t('market.offer.received', { time: relativeTime(offer.createdAt, t) })}
      </Text>

      {offer.montra ? null : offer.myReview ? (
        thanks(offer.myReview.rating)
      ) : offer.contacted && offer.rateableAt && new Date(offer.rateableAt).getTime() <= Date.now() ? (
        <Card>
          <RateForm
            offerId={offer.id}
            traderName={trader.companyName}
            onDone={(review) => setData((r) => (r ? { ...r, offers: r.offers.map((o) => (o.id === offer.id ? { ...o, myReview: review } : o)) } : r))}
          />
        </Card>
      ) : null}

      {offer.montra ? null : <ReportButton offerId={offer.id} traderName={trader.companyName} />}
    </Screen>
  );
}

const styles = StyleSheet.create({
  gap: { gap: 8 },
  flexGap: { flex: 1, gap: 4 },
  shrink: { flexShrink: 1 },
  thanks: { alignItems: 'center', gap: 8, paddingVertical: 8 },
  hero: { padding: 20, gap: 16 },
  traderRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  priceRow: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: 12 },
  priceLabel: { gap: 4 },
  bigPrice: { fontSize: 34, lineHeight: 42, fontWeight: '700' },
  inline: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  strike: { textDecorationLine: 'line-through' },
  facts: { flexDirection: 'row', flexWrap: 'wrap' },
  fact: { width: '50%', paddingVertical: 12, paddingHorizontal: 16, gap: 4 },
  footer: { gap: 8 },
  phone: { fontSize: 20, fontWeight: '700', letterSpacing: 0.5, writingDirection: 'ltr' },
});
