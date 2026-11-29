/**
 * OWNER: agent "customer-market" — Request detail with offers (cheapest first), close/cancel, polling for new offers.
 * Params: `id` request id; optional `rate` offer id → open the rating sheet (from push 'rate-offer')
 */

import { useEffect, useMemo, useRef, useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import {
  Button,
  Card,
  ErrorState,
  Loading,
  Screen,
  SectionHeader,
  Text,
  errorMessage,
  marketApi,
  toast,
  useApi,
  useI18n,
  usePolling,
  useSession,
  useTheme,
  type PartOffer,
} from '@montra/core';
import { SignInPrompt } from '../../src/components/SignInPrompt';
import { ContactSheet } from '../../src/features/market/ContactSheet';
import { OfferCard } from '../../src/features/market/OfferCard';
import { RequestSummary } from '../../src/features/market/RequestSummary';
import { useContactFlow } from '../../src/features/market/useContactFlow';

/** Offers arrive within minutes; 30 s is live enough without draining data on 3G. */
const POLL_MS = 30_000;

/** Active first, then cheapest (the API already does this; re-sorting keeps it true after local updates). */
function sortOffers(offers: PartOffer[]): PartOffer[] {
  return [...offers].sort((a, b) => {
    const aa = a.status === 'ACTIVE' ? 0 : 1;
    const bb = b.status === 'ACTIVE' ? 0 : 1;
    return aa !== bb ? aa - bb : Number(a.minPrice) - Number(b.minPrice);
  });
}

export default function RequestIdScreen() {
  const theme = useTheme();
  const { t } = useI18n();
  const { id, rate } = useLocalSearchParams<{ id: string; rate?: string }>();
  const signedIn = useSession((s) => s.status === 'signedIn');
  const { data, error, loading, refreshing, refresh, reload, setData } = useApi(() => marketApi.getMyRequest(String(id)), [id], {
    enabled: signedIn && !!id,
  });
  const flow = useContactFlow(setData);
  const [acting, setActing] = useState<'close' | 'cancel' | null>(null);
  const rateHandled = useRef(false);

  usePolling(refresh, POLL_MS, data?.status === 'OPEN');

  const offers = useMemo(() => sortOffers(data?.offers ?? []), [data?.offers]);
  const activeCount = offers.filter((o) => o.status === 'ACTIVE').length;
  const bestId = offers[0]?.status === 'ACTIVE' ? offers[0].id : null;

  // Push "rate the trader": open the rating once the request is loaded.
  useEffect(() => {
    if (!data || !rate || rateHandled.current) return;
    rateHandled.current = true;
    const offer = data.offers.find((o) => o.id === rate);
    if (!offer) toast.info(t('market.detail.offerNotFound'));
    else if (offer.myReview) toast.info(t('market.detail.alreadyRated'));
    else flow.openRating(offer.id);
  }, [data, rate, flow, t]);

  const runAction = (kind: 'close' | 'cancel') => {
    Alert.alert(t(`market.detail.${kind}Title`), t(`market.detail.${kind}Message`), [
      { text: t('market.detail.keep'), style: 'cancel' },
      {
        text: t(`market.detail.${kind}`),
        style: kind === 'cancel' ? 'destructive' : 'default',
        onPress: async () => {
          setActing(kind);
          try {
            const res = kind === 'close' ? await marketApi.closeRequest(String(id)) : await marketApi.cancelRequest(String(id));
            setData((r) => (r ? { ...r, status: res.status } : r));
            toast.success(t(kind === 'close' ? 'market.detail.closed' : 'market.detail.cancelled'));
            void refresh();
          } catch (err) {
            toast.error(`${t('market.detail.actionFailed')} ${errorMessage(err, t)}`);
          } finally {
            setActing(null);
          }
        },
      },
    ]);
  };

  const title = <Stack.Screen options={{ title: t('market.screens.request') }} />;
  if (!signedIn) {
    return (
      <Screen padded={false}>
        {title}
        <SignInPrompt />
      </Screen>
    );
  }
  if (loading) {
    return (
      <Screen padded={false}>
        {title}
        <Loading />
      </Screen>
    );
  }
  if (error || !data) {
    return (
      <Screen padded={false}>
        {title}
        <ErrorState error={error} onRetry={() => void reload()} />
      </Screen>
    );
  }

  const sheetOffer = flow.sheet ? data.offers.find((o) => o.id === flow.sheet!.offerId) ?? null : null;

  return (
    <Screen scroll refreshing={refreshing} onRefresh={() => void refresh()}>
      {title}
      <RequestSummary request={data} />

      <View style={styles.gap}>
        <SectionHeader title={t('market.detail.offersTitle', { count: activeCount })} />
        {data.status === 'OPEN' ? (
          <View style={styles.live} accessibilityLiveRegion="polite">
            <View style={[styles.dot, { backgroundColor: theme.colors.success }]} />
            <Text variant="small">{t('market.detail.live')}</Text>
          </View>
        ) : null}
        {offers.length === 0 ? (
          <Card>
            <Text variant="body" center tone="muted">
              {data.status === 'OPEN' ? t('market.detail.noOffersOpen') : t('market.detail.noOffersClosed')}
            </Text>
          </Card>
        ) : null}
        {offers.map((o) => (
          <OfferCard
            key={o.id}
            offer={o}
            place={data}
            best={o.id === bestId}
            revealing={flow.revealing === o.id}
            onContact={() => void flow.reveal(o)}
          />
        ))}
      </View>

      {data.status === 'OPEN' ? (
        <View style={[styles.actions, { borderTopColor: theme.colors.border }]}>
          <Button label={t('market.detail.close')} variant="outline" icon="checkmark-done" fullWidth loading={acting === 'close'} disabled={!!acting} onPress={() => runAction('close')} />
          <Button label={t('market.detail.cancel')} variant="ghost" fullWidth loading={acting === 'cancel'} disabled={!!acting} onPress={() => runAction('cancel')} />
        </View>
      ) : (
        <Button label={t('market.detail.requestAgain')} variant="electric" icon="camera" fullWidth onPress={() => router.push('/request/new')} />
      )}

      <ContactSheet
        visible={!!flow.sheet}
        onClose={flow.closeSheet}
        offer={sheetOffer}
        contact={flow.sheet?.contact ?? null}
        rateOnly={flow.sheet?.rateOnly}
        request={{ title: data.title, reference: data.reference }}
        onRated={flow.onRated}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  gap: { gap: 12 },
  live: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  actions: { gap: 8, borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 16 },
});
