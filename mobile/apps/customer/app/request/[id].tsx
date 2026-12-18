/**
 * OWNER: agent "customer-market" — T-Offers: the request's offers to compare.
 * Ink header band with the floors; «N عروض · مرتبة بالسعر» + «ترتيب»; compact
 * offer rows (price on one vertical line, «سعر PRO», distance) that open T-Offer;
 * the spread between the highest and lowest price. Below: «هل اشتريت؟» (T-Deal
 * sheet), alternatives, the request details, and the lifecycle actions. Polls for new offers.
 * Params: `id` request id; optional `rate` offer id → open the rating sheet (from push 'rate-offer');
 * optional `deal=1` (push «هل اشتريت؟») → open the deal sheet.
 * Lifecycle (MARKET-CORE): edit details before the first offer, extend once, repost an ended request.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Pressable, StyleSheet, View } from 'react-native';
import { router, Stack, useFocusEffect, useLocalSearchParams } from 'expo-router';
import {
  Badge,
  Button,
  Card,
  DetailSkeleton,
  errorMessage,
  ErrorState,
  FloorIndicator,
  Icon,
  Input,
  marketApi,
  marketFloors,
  Modal,
  normalizeDigits,
  Price,
  Rise,
  Screen,
  elevation,
  Text,
  toast,
  type PartOffer,
  type ManagedOffer,
  useApi,
  useI18n,
  usePolling,
  useSession,
  useTheme,
  MarketScene,
  Arrive,
  LowestBadge,
  animateNextLayout,
  useArrivals,
  useReducedMotion,
  useMarketCopy,
} from '@montra/core';
import { SignInPrompt } from '../../src/components/SignInPrompt';
import { ContactSheet } from '../../src/features/market/ContactSheet';
import { OfferRow, sortOffersBy, type OfferSort } from '../../src/features/market/OfferRow';
import { ManagedOffers } from '../../src/features/market/ManagedOffers';
import { DealSheet } from '../../src/features/market/DealSheet';
import { SupportAboutRow } from '../../src/features/support/ref';
import { detailFloor } from '../../src/features/market/stage';
import { CompareOffers } from '../../src/features/market/CompareOffers';
import { RequestSummary } from '../../src/features/market/RequestSummary';
import { useContactFlow } from '../../src/features/market/useContactFlow';
import { ShareRequestButton } from '../../src/features/growth/ShareRequestButton';
import { looksLikeContact } from '../../src/features/market/contactHint';
import { Alternatives } from '../../src/features/market/Alternatives';
import { FocusedStatusBar } from '../../src/features/market/useScreenFocused';

/** Offers arrive within minutes; 30 s is live enough without draining data on 3G. */
const POLL_MS = 30_000;
/** The deal sheet opens by itself at most once per request per app session. */
const dealAsked = new Set<string>();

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
  const { t: mt } = useMarketCopy();
  const { id, rate, deal, sent } = useLocalSearchParams<{ id: string; rate?: string; deal?: string; sent?: string }>();
  const reach = Number(sent) > 0 ? Number(sent) : null;
  const signedIn = useSession((s) => s.status === 'signedIn');
  const { data, error, loading, refreshing, refresh, reload, setData } = useApi(() => marketApi.getMyRequest(String(id)), [id], {
    enabled: signedIn && !!id,
  });
  const flow = useContactFlow(setData);
  const [acting, setActing] = useState<'close' | 'cancel' | 'extend' | 'repost' | 'edit' | null>(null);
  const [editing, setEditing] = useState<{ title: string; description: string; brand: string; quantity: string } | null>(null);
  const rateHandled = useRef(false);
  const [comparing, setComparing] = useState(false);
  const [sort, setSort] = useState<OfferSort>('price');
  const [sortOpen, setSortOpen] = useState(false);
  const [dealOpen, setDealOpen] = useState(false);
  const [detailsOpen, setDetailsOpen] = useState(false);


  usePolling(refresh, POLL_MS, data?.status === 'OPEN');

  const offers = useMemo(() => sortOffersBy(sortOffers(data?.offers ?? []), sort), [data?.offers, sort]);
  const cheapestId = useMemo(() => sortOffers(data?.offers ?? []).find((o) => o.status === 'ACTIVE')?.id ?? null, [data?.offers]);
  const activeCount = offers.filter((o) => o.status === 'ACTIVE').length;
  const bestId = activeCount > 1 ? cheapestId : null;
  const hasDistance = offers.some((o) => o.distanceKm !== null && o.distanceKm !== undefined);
  // v7 motion (visual only): offers brought by polling slide in; a re-order glides (LayoutAnimation).
  const reduced = useReducedMotion();
  const isNew = useArrivals(offers.map((o) => o.id), !!data);
  const order = offers.map((o) => o.id).join(',');
  const lastOrder = useRef(order);
  if (lastOrder.current !== order) {
    if (lastOrder.current) animateNextLayout(reduced);
    lastOrder.current = order;
  }

  // «هل اشتريت؟»: from the push (deal=1), or once the server's ask time has passed.
  useEffect(() => {
    if (!data || dealAsked.has(data.id)) return;
    const unanswered = !data.deal || data.deal.outcome === 'NOT_YET';
    const due = deal === '1' || (!!data.dealAskAt && new Date(data.dealAskAt).getTime() <= Date.now());
    // v10: asked even without a reveal (the push carries deal=1; the sheet offers the fitting answers).
    const noReveal = !!data.dealOutcomes && !data.dealOutcomes.includes('BOUGHT');
    if (data.dealCard && unanswered && due && ((data.revealedTraders?.length ?? 0) > 0 || (noReveal && deal === '1'))) {
      dealAsked.add(data.id);
      setDealOpen(true);
    }
  }, [data, deal]);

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
      // v11: a catalog-linked request keeps its catalog name and description (locked).
      const locked = !!data?.storeItemId;
      const updated = await marketApi.updateRequest(String(id), {
        ...(locked ? {} : { title: editing.title.trim(), description: editing.description.trim() }),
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

  // Same navy header in every state; light status-bar icons while this screen is focused.
  const title = (
    <>
      <FocusedStatusBar style="light" />
      <Stack.Screen options={{ title: t('market.screens.request'), headerStyle: { backgroundColor: theme.colors.ink }, headerTintColor: theme.colors.onInk, headerShadowVisible: false }} />
    </>
  );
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

  const c = theme.colors;
  const prices = offers
    .filter((o) => o.status === 'ACTIVE')
    .map((o) => Number(o.total ?? o.minPrice))
    .filter((n) => Number.isFinite(n));
  const spread = prices.length > 1 ? Math.max(...prices) - Math.min(...prices) : 0;
  const dealAnswered = !!data.deal && data.deal.outcome !== 'NOT_YET';
  const showDealRow = !!data.dealCard || !!data.deal;
  const sorts: OfferSort[] = ['price', 'rating', ...(hasDistance ? (['distance'] as const) : []), 'delivery'];

  // One primary by stage: «هل اشتريت؟» once a trader was contacted and the deal is open;
  // «قارن العروض» while offers wait to be compared; «أعد النشر» when it expired empty.
  const contactedAny = data.offers.some((o) => o.contacted);
  const multiLine = (data.lineCount ?? 1) > 1;
  const primaryKind: 'deal' | 'compare' | 'repost' | null =
    showDealRow && !dealAnswered && (contactedAny || !!data.dealCard) ? 'deal' : !contactedAny && activeCount > 1 ? 'compare' : data.canRepost && offers.length === 0 ? 'repost' : null;
  const primary =
    primaryKind === 'deal' ? (
      <Button label={t('market.deal.title')} size="lg" icon="bag-check-outline" fullWidth onPress={() => setDealOpen(true)} />
    ) : primaryKind === 'compare' ? (
      <Button
        label={t('market.lines.compare')}
        size="lg"
        icon={multiLine ? 'grid-outline' : 'swap-vertical-outline'}
        fullWidth
        onPress={() =>
          multiLine
            ? setComparing(true)
            : cheapestId
              ? router.push({ pathname: '/request/offer/[offerId]', params: { offerId: cheapestId, requestId: data.id } })
              : undefined
        }
      />
    ) : primaryKind === 'repost' ? (
      <Button label={t('market.detail.repost')} size="lg" icon="refresh" fullWidth loading={acting === 'repost'} disabled={!!acting} onPress={() => void repost()} />
    ) : null;

  return (
    <Screen
      scroll
      refreshing={refreshing}
      onRefresh={() => void refresh()}
      padded={false}
      footer={primary ? <View style={[styles.footer, { backgroundColor: c.card, borderTopColor: c.divider }]}>{primary}</View> : undefined}
    >
      <FocusedStatusBar style="light" />
      <Stack.Screen
        options={{
          title: data.title,
          headerStyle: { backgroundColor: c.ink },
          headerTintColor: c.onInk,
          headerShadowVisible: false,
          headerRight: () => <ShareRequestButton requestId={data.id} reference={data.reference} onInk />,
        }}
      />
      <View style={[styles.band, { backgroundColor: c.ink }]}>
        <FloorIndicator steps={marketFloors(t)} current={detailFloor(data)} variant="dark" size="md" />
      </View>

      <View style={styles.body}>
        <View style={styles.listHead}>
          <View style={styles.flex}>
            <Text variant="label" accessibilityRole="header" tabular>
              {offers.length ? t('journey.offers.count', { count: activeCount, sort: t(`journey.offers.sort.${sort}`) }) : t('market.detail.offersTitle', { count: 0 })}
            </Text>
            {data.status === 'OPEN' ? (
              <View style={styles.live} accessibilityLiveRegion="polite">
                <View style={[styles.dot, { backgroundColor: c.success }]} />
                <Text variant="small" tone="muted">{t('market.detail.live')}</Text>
              </View>
            ) : null}
          </View>
          {offers.length > 1 ? (
            <Button label={t('journey.offers.sortButton')} variant="outline" size="sm" icon="swap-vertical-outline" onPress={() => setSortOpen(true)} />
          ) : null}
        </View>

        {offers.length === 0 ? (
          <Card>
            <View style={styles.empty}>
              {/* v7 motion: while open and waiting, the request is shown radiating to the area's traders. */}
              {data.status === 'OPEN' ? (
                <>
                  <MarketScene offers={false} style={styles.waitScene} />
                  {reach ? <Text variant="label" center>{mt('common.motion.live.reachedTraders', { count: reach })}</Text> : null}
                </>
              ) : (
                <Icon name="file-tray-outline" size={28} color={c.textMuted} />
              )}
              <Text variant="body" center tone="muted">
                {data.status === 'OPEN' ? mt('market.detail.noOffersOpen') : t('market.detail.noOffersClosed')}
              </Text>
              <Button
                label={data.status === 'OPEN' ? t('market.detail.noOffersAction') : t('market.detail.noOffersNewRequest')}
                variant="outline"
                fullWidth
                onPress={() => router.push(data.status === 'OPEN' ? '/shop/search' : '/request/new')}
              />
            </View>
          </Card>
        ) : null}

        {data.managed ? (
          <>
            <Button
              label={(data.unreadTotal ?? 0) > 0 ? t('common.chat.mineUnread', { n: String(data.unreadTotal) }) : t('common.chat.mine')}
              icon="chatbubbles-outline"
              variant="outline"
              fullWidth
              onPress={() => router.push('/chat')}
            />
            <ManagedOffers offers={data.offers as unknown as ManagedOffer[]} currency={data.country.currency} decimals={data.country.currencyDecimals} requestOpen={data.status === 'OPEN'} />
          </>
        ) : null}

        {(data.managed ? [] : offers).map((o, i) => (
          <Rise key={o.id} index={Math.min(i, 6)}>
            <Arrive animate={isNew(o.id)}>
              <OfferRow
                offer={o}
                decimals={data.country.currencyDecimals}
                best={o.id === bestId}
                onPress={() => router.push({ pathname: '/request/offer/[offerId]', params: { offerId: o.id, requestId: data.id } })}
              />
              {o.id === bestId ? (
                <View pointerEvents="none" style={styles.lowest}>
                  <LowestBadge keyId={bestId ?? undefined} />
                </View>
              ) : null}
            </Arrive>
          </Rise>
        ))}

        {spread > 0 ? (
          <View style={[styles.spread, { backgroundColor: c.signalSoft, borderRadius: theme.radius.md }]}>
            <Text variant="small" style={{ color: c.signalSoftText }}>
              {t('journey.offers.spreadBefore')}{' '}
              <Price amount={spread} currency={data.country.currency} decimals={data.country.currencyDecimals} variant="small" style={{ color: c.signalSoftText, fontWeight: '700' }} />
              {t('journey.offers.spreadAfter')}
            </Text>
          </View>
        ) : null}

        {multiLine && activeCount > 1 && primaryKind !== 'compare' ? (
          <Button label={t('market.lines.compare')} variant="outline" icon="grid-outline" fullWidth onPress={() => setComparing(true)} />
        ) : null}

        {showDealRow ? (
          <Pressable
            onPress={() => setDealOpen(true)}
            accessibilityRole="button"
            accessibilityLabel={dealAnswered ? t('journey.deal.answeredTitle') : t('market.deal.title')}
            style={({ pressed }) => [styles.dealRow, { backgroundColor: pressed ? c.background : c.card, borderRadius: theme.radius.lg }, elevation(1)]}
          >
            <Icon name={dealAnswered ? 'checkmark-done-outline' : 'bag-check-outline'} size={22} color={dealAnswered ? c.success : c.actionText} />
            <View style={styles.flex}>
              <Text variant="label">{dealAnswered ? t('journey.deal.answeredTitle') : t('market.deal.title')}</Text>
              <Text variant="small" tone="muted" numberOfLines={1}>
                {dealAnswered
                  ? t(`market.deal.${data.deal!.outcome}`) +
                    (data.deal!.traderId
                      ? ` — ${data.revealedTraders?.find((x) => x.id === data.deal!.traderId)?.companyName ?? ''}`
                      : data.deal!.sellerName
                        ? ` — ${data.deal!.sellerName}`
                        : '')
                  : t('journey.deal.rowHint')}
              </Text>
            </View>
            {dealAnswered ? <Badge label={t('market.deal.change')} /> : <Icon name="chevron-forward" size={20} color={c.iconFaint} flipRTL />}
          </Pressable>
        ) : null}

      {/* Store link + used listings (alternatives / no-response rescue). */}
      <Alternatives request={data} />

      <Pressable
        onPress={() => setDetailsOpen((o) => !o)}
        accessibilityRole="button"
        accessibilityState={{ expanded: detailsOpen }}
        style={[styles.toggle, { borderTopColor: c.divider }]}
      >
        <Text variant="label" style={styles.flex}>
          {t('journey.offers.details')}
        </Text>
        <Icon name={detailsOpen ? 'chevron-up' : 'chevron-down'} size={20} color={c.textMuted} />
      </Pressable>
      {detailsOpen ? <RequestSummary request={data} /> : null}

      {data.status === 'EXPIRED' && offers.length === 0 ? (
        <Card>
          <Text variant="bodyStrong">{t('market.detail.expiredNoOffersTitle')}</Text>
          <Text variant="small">{t('market.detail.expiredNoOffers')}</Text>
        </Card>
      ) : null}

      {data.canEdit || data.canExtend || data.canRepost ? (
        <View style={styles.gap}>
          {data.canRepost && primaryKind !== 'repost' ? (
            <Button label={t('market.detail.repost')} variant="outline" icon="refresh" fullWidth loading={acting === 'repost'} disabled={!!acting} onPress={() => void repost()} />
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

      <SupportAboutRow type="PART_REQUEST" id={data.id} label={t('buyer.request.ref', { reference: data.reference })} />

      </View>

      <Modal visible={sortOpen} onClose={() => setSortOpen(false)} title={t('journey.offers.sortButton')} scroll={false}>
        {sorts.map((k) => (
          <Pressable
            key={k}
            onPress={() => {
              setSort(k);
              setSortOpen(false);
            }}
            accessibilityRole="radio"
            accessibilityState={{ checked: sort === k }}
            style={styles.sortRow}
          >
            <Text variant="body" style={styles.flex}>
              {t(`journey.offers.sortBy.${k}`)}
            </Text>
            {sort === k ? <Icon name="checkmark" size={20} color={c.action} /> : null}
          </Pressable>
        ))}
      </Modal>

      <DealSheet visible={dealOpen} onClose={() => setDealOpen(false)} request={data} onDone={() => void refresh()} />

      <Modal visible={!!editing} onClose={() => setEditing(null)} title={t('market.detail.editTitle')}>
        {editing ? (
          <View style={styles.gap}>
            {data.storeItemId ? (
              <Text variant="small" tone="muted">
                {t('market.catalog.locked')}
              </Text>
            ) : (
              <>
                <Input label={t('market.new.titleLabel')} value={editing.title} maxLength={200} onChangeText={(v) => setEditing({ ...editing, title: v })} />
                <Input
                  label={t('market.detail.descriptionLabel')}
                  value={editing.description}
                  multiline
                  maxLength={4000}
                  hint={looksLikeContact(editing.description) ? mt('market.new.contactHint') : undefined}
                  onChangeText={(v) => setEditing({ ...editing, description: v })}
                />
              </>
            )}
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
  footer: { paddingHorizontal: 16, paddingTop: 12, paddingBottom: 16, borderTopWidth: StyleSheet.hairlineWidth },
  gap: { gap: 12 },
  flex: { flex: 1 },
  band: { paddingHorizontal: 16, paddingTop: 4, paddingBottom: 16 },
  body: { padding: 16, gap: 12 },
  listHead: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  waitScene: { alignSelf: 'stretch' },
  lowest: { position: 'absolute', top: -8, end: 12 },
  empty: { alignItems: 'center', gap: 12 },
  spread: { padding: 12 },
  dealRow: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16, minHeight: 64 },
  toggle: { flexDirection: 'row', alignItems: 'center', minHeight: 48, borderTopWidth: 1, paddingTop: 8 },
  sortRow: { flexDirection: 'row', alignItems: 'center', minHeight: 48, gap: 12 },
  live: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  actions: { gap: 8, borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 16 },
});
