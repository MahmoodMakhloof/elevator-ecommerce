/**
 * OWNER: agent "customer-market" — Request detail with offers (cheapest first), close/cancel, polling for new offers.
 * Params: `id` request id; optional `rate` offer id → open the rating sheet (from push 'rate-offer')
 * Lifecycle (MARKET-CORE): edit details before the first offer, extend once, repost an ended request.
 */

import { useEffect, useMemo, useRef, useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { Button, Card, DetailSkeleton, errorMessage, ErrorState, Input, marketApi, Modal, normalizeDigits, Screen, SectionHeader, Text, toast, type PartOffer, useApi, useI18n, usePolling, useSession, useTheme } from '@montra/core';
import { SignInPrompt } from '../../src/components/SignInPrompt';
import { ContactSheet } from '../../src/features/market/ContactSheet';
import { OfferCard } from '../../src/features/market/OfferCard';
import { CompareOffers } from '../../src/features/market/CompareOffers';
import { RequestSummary } from '../../src/features/market/RequestSummary';
import { useContactFlow } from '../../src/features/market/useContactFlow';
import { ShareRequestButton } from '../../src/features/growth/ShareRequestButton';
import { looksLikeContact } from '../../src/features/market/contactHint';
import { DealCard } from '../../src/features/market/DealCard';
import { Alternatives } from '../../src/features/market/Alternatives';

/** Offers arrive within minutes; 30 s is live enough without draining data on 3G. */
const POLL_MS = 30_000;

/**
 * Active first, keeping the server's order otherwise (cheapest total first, and
 * subscribed traders first when the profit switch is in SUBSCRIPTION).
 */
function sortOffers(offers: PartOffer[]): PartOffer[] {
  return offers
    .map((o, i) => ({ o, i }))
    .sort((a, b) => (a.o.status === 'ACTIVE' ? 0 : 1) - (b.o.status === 'ACTIVE' ? 0 : 1) || a.i - b.i)
    .map((x) => x.o);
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
  const [acting, setActing] = useState<'close' | 'cancel' | 'extend' | 'repost' | 'edit' | null>(null);
  const [editing, setEditing] = useState<{ title: string; description: string; brand: string; quantity: string } | null>(null);
  const rateHandled = useRef(false);
  const [comparing, setComparing] = useState(false);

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

  const extend = async () => {
    setActing('extend');
    try {
      await marketApi.extendRequest(String(id));
      toast.success(t('market.detail.extended'));
      void refresh();
    } catch (err) {
      toast.error(`${t('market.detail.actionFailed')} ${errorMessage(err, t)}`);
    } finally {
      setActing(null);
    }
  };

  const repost = async () => {
    setActing('repost');
    try {
      const created = await marketApi.repostRequest(String(id));
      toast.success(t('market.detail.reposted'));
      router.replace({ pathname: '/request/[id]', params: { id: created.id } });
    } catch (err) {
      toast.error(`${t('market.detail.actionFailed')} ${errorMessage(err, t)}`);
    } finally {
      setActing(null);
    }
  };

  const saveEdit = async () => {
    if (!editing) return;
    setActing('edit');
    try {
      const updated = await marketApi.updateRequest(String(id), {
        title: editing.title.trim(),
        description: editing.description.trim(),
        brand: editing.brand.trim(),
        quantity: Math.min(10000, Math.max(1, Number(normalizeDigits(editing.quantity)) || 1)),
      });
      setData(() => updated);
      setEditing(null);
      toast.success(t('market.detail.saved'));
    } catch (err) {
      toast.error(`${t('market.detail.actionFailed')} ${errorMessage(err, t)}`);
    } finally {
      setActing(null);
    }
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
        <DetailSkeleton />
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
      <Stack.Screen
        options={{
          title: t('market.screens.request'),
          headerRight: () => <ShareRequestButton requestId={data.id} reference={data.reference} />,
        }}
      />
      <RequestSummary request={data} />

      {/* «هل اشتريت؟ ممّن؟ وبكم تقريبًا؟» after a contact reveal (deal confirmation). */}
      <DealCard request={data} onAnswered={() => void refresh()} />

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
            <Button
              label={data.status === 'OPEN' ? t('market.detail.noOffersAction') : t('market.detail.noOffersNewRequest')}
              variant="outline"
              fullWidth
              onPress={() => router.push(data.status === 'OPEN' ? '/shop/search' : '/request/new')}
            />
          </Card>
        ) : null}
        {(data.lineCount ?? 1) > 1 && activeCount > 1 ? (
          <Button label={t('market.lines.compare')} variant="outline" icon="grid-outline" fullWidth onPress={() => setComparing(true)} />
        ) : null}
        {offers.map((o) => (
          <OfferCard
            key={o.id}
            offer={o}
            lines={data.lines}
            place={data}
            best={o.id === bestId}
            revealing={flow.revealing === o.id}
            onContact={() => void flow.reveal(o)}
          />
        ))}
      </View>

      {/* Store link + used listings (alternatives / no-response rescue). */}
      <Alternatives request={data} />

      {data.status === 'EXPIRED' && offers.length === 0 ? (
        <Card>
          <Text variant="bodyStrong">{t('market.detail.expiredNoOffersTitle')}</Text>
          <Text variant="small">{t('market.detail.expiredNoOffers')}</Text>
        </Card>
      ) : null}

      {data.canEdit || data.canExtend || data.canRepost ? (
        <View style={styles.gap}>
          {data.canRepost ? (
            <Button label={t('market.detail.repost')} variant="electric" icon="refresh" fullWidth loading={acting === 'repost'} disabled={!!acting} onPress={() => void repost()} />
          ) : null}
          {data.canExtend ? (
            <Button
              label={t(data.status === 'OPEN' ? 'market.detail.extend' : 'market.detail.reopen')}
              variant="outline"
              icon="calendar-outline"
              fullWidth
              loading={acting === 'extend'}
              disabled={!!acting}
              onPress={() => void extend()}
            />
          ) : null}
          {data.canEdit ? (
            <Button
              label={t('market.detail.edit')}
              variant="outline"
              icon="create-outline"
              fullWidth
              disabled={!!acting}
              onPress={() =>
                setEditing({ title: data.title, description: data.description ?? '', brand: data.brand ?? '', quantity: String(data.quantity) })
              }
            />
          ) : null}
        </View>
      ) : null}

      {data.status === 'OPEN' ? (
        <View style={[styles.actions, { borderTopColor: theme.colors.border }]}>
          <Button label={t('market.detail.close')} variant="outline" icon="checkmark-done" fullWidth loading={acting === 'close'} disabled={!!acting} onPress={() => runAction('close')} />
          <Button label={t('market.detail.cancel')} variant="ghost" fullWidth loading={acting === 'cancel'} disabled={!!acting} onPress={() => runAction('cancel')} />
        </View>
      ) : (
        <Button label={t('market.detail.requestAgain')} variant="outline" icon="camera" fullWidth onPress={() => router.push('/request/new')} />
      )}

      <Modal visible={!!editing} onClose={() => setEditing(null)} title={t('market.detail.editTitle')}>
        {editing ? (
          <View style={styles.gap}>
            <Input label={t('market.new.titleLabel')} value={editing.title} maxLength={200} onChangeText={(v) => setEditing({ ...editing, title: v })} />
            <Input
              label={t('market.detail.descriptionLabel')}
              value={editing.description}
              multiline
              maxLength={4000}
              hint={looksLikeContact(editing.description) ? t('market.new.contactHint') : undefined}
              onChangeText={(v) => setEditing({ ...editing, description: v })}
            />
            <Input label={t('market.detail.brandLabel')} value={editing.brand} maxLength={100} onChangeText={(v) => setEditing({ ...editing, brand: v })} />
            <Input
              label={t('market.detail.quantityLabel')}
              value={editing.quantity}
              keyboardType="number-pad"
              maxLength={5}
              onChangeText={(v) => setEditing({ ...editing, quantity: v })}
            />
            <Text variant="small">{t('market.detail.editHint')}</Text>
            <Button
              label={t('market.detail.save')}
              variant="electric"
              fullWidth
              loading={acting === 'edit'}
              disabled={!!acting || editing.title.trim().length < 2}
              onPress={() => void saveEdit()}
            />
          </View>
        ) : null}
      </Modal>

      <CompareOffers
        visible={comparing}
        onClose={() => setComparing(false)}
        offers={offers.filter((o) => o.status === 'ACTIVE')}
        lines={data.lines ?? []}
        decimals={data.country.currencyDecimals}
      />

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
