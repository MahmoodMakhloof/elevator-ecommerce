/**
 * OWNER: agent "customer-market" — Offer detail: options, trader badge, reveal contact (call/WhatsApp), rate.
 * Params: `offerId`; `requestId` (to reload the request)
 *
 * Landing screen for "rate the trader" links. With `requestId` it shows the
 * offer with contact + rating; without it (there is no single-offer
 * endpoint) it shows just the rating form, like the web /market/rate page.
 */

import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import {
  Button,
  Card,
  EmptyState,
  ErrorState,
  Icon,
  Loading,
  Screen,
  Stars,
  Text,
  marketApi,
  useApi,
  useI18n,
  useSession,
  useTheme,
} from '@montra/core';
import { SignInPrompt } from '../../../src/components/SignInPrompt';
import { ContactSheet } from '../../../src/features/market/ContactSheet';
import { OfferCard } from '../../../src/features/market/OfferCard';
import { RateForm } from '../../../src/features/market/RateForm';
import { useContactFlow } from '../../../src/features/market/useContactFlow';
import { ReportButton } from '../../../src/features/reports/ReportButton';

export default function RequestOfferOfferIdScreen() {
  const theme = useTheme();
  const { t } = useI18n();
  const { offerId, requestId } = useLocalSearchParams<{ offerId: string; requestId?: string }>();
  const signedIn = useSession((s) => s.status === 'signedIn');
  const { data, error, loading, reload, setData } = useApi(() => marketApi.getMyRequest(String(requestId)), [requestId], {
    enabled: signedIn && !!requestId,
  });
  const flow = useContactFlow(setData);
  const [ratedAlone, setRatedAlone] = useState<number | null>(null);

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
        <Icon name="checkmark-circle" size={48} color={theme.colors.success} />
        <Text variant="heading" center>
          {t('market.rate.doneTitle')}
        </Text>
        <Stars rating={rating} size={22} />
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
        <Button label={t('market.detail.requestAgain')} variant="outline" icon="camera" fullWidth onPress={() => router.replace('/request/new')} />
      </Screen>
    );
  }

  if (loading) {
    return (
      <Screen padded={false}>
        {header}
        <Loading />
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
  const active = data.offers.filter((o) => o.status === 'ACTIVE');
  const cheapest = active.reduce<typeof offer | null>((m, o) => (!m || Number(o.minPrice) < Number(m.minPrice) ? o : m), null);

  return (
    <Screen scroll>
      {header}
      <Text variant="caption">{`${data.title} · ${t('market.detail.reference', { ref: data.reference })}`}</Text>
      <OfferCard
        offer={offer}
        lines={data.lines}
        place={data}
        best={cheapest?.id === offer.id}
        revealing={flow.revealing === offer.id}
        onContact={() => void flow.reveal(offer)}
      />
      {offer.myReview ? (
        thanks(offer.myReview.rating)
      ) : (
        <Card>
          <RateForm offerId={offer.id} traderName={offer.trader.companyName} onDone={(review) => flow.onRated(offer.id, review)} />
        </Card>
      )}
      <Button
        label={t('market.rate.viewRequest')}
        variant="outline"
        fullWidth
        onPress={() => router.replace({ pathname: '/request/[id]', params: { id: data.id } })}
      />
      <ReportButton offerId={offer.id} traderName={offer.trader.companyName} />
      <ContactSheet
        visible={!!flow.sheet}
        onClose={flow.closeSheet}
        offer={offer}
        contact={flow.sheet?.contact ?? null}
        rateOnly={flow.sheet?.rateOnly}
        request={{ title: data.title, reference: data.reference }}
        onRated={flow.onRated}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  thanks: { alignItems: 'center', gap: 10, paddingVertical: 8 },
});
