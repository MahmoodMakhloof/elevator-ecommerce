/**
 * OWNER: agent "customer-market" — T-Offers: the request's offers to compare.
 * Ink header band with the floors; «3 عروض» with how many traders the request reached and opened,
 * «جدول المقارنة» beside it (CompareOffers), the sorts as visible chips, then one card per offer
 * (OfferCard): everything needed to decide, and «تواصل» on each, without opening it. Below:
 * «وجدت ما أحتاجه، أغلق الطلب», «هل اشتريت؟» (T-Deal sheet), alternatives, the request details, and
 * the lifecycle actions. Polls for new offers.
 * Params: `id` request id; optional `rate` offer id → open the rating sheet (from push 'rate-offer');
 * optional `deal=1` (push «هل اشتريت؟») → open the deal sheet.
 * Lifecycle (MARKET-CORE): edit details before the first offer, extend once, repost an ended request.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { router, Stack, useFocusEffect, useLocalSearchParams } from 'expo-router';
import {
  Badge,
  Button,
  Card,
  Chip,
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
  animateNextLayout,
  useArrivals,
  useReducedMotion,
  useMarketCopy,
} from '@montra/core';
import { SignInPrompt } from '../../src/components/SignInPrompt';
import { ContactSheet } from '../../src/features/market/ContactSheet';
import { OfferCard } from '../../src/features/market/OfferCard';
import { cheapestOffer, sortOffersBy, type OfferSort } from '../../src/features/market/offerFacts';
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
  const [dealOpen, setDealOpen] = useState(false);
  const [detailsOpen, setDetailsOpen] = useState(false);

  usePolling(refresh, POLL_MS, data?.status === 'OPEN');

  // Back from an offer or its contact (opened straight from the cards): the reveal and the deal
  // question changed the request; refresh quietly.
  const focusedOnce = useRef(false);
  const refreshRef = useRef(refresh);
  refreshRef.current = refresh;
  const canLoad = signedIn && !!id;
  useFocusEffect(
    useCallback(() => {
      if (focusedOnce.current && canLoad) void refreshRef.current();
      focusedOnce.current = true;
    }, [canLoad]),
  );

  const offers = useMemo(() => sortOffersBy(sortOffers(data?.offers ?? []), sort), [data?.offers, sort]);
  const cheapest = useMemo(() => cheapestOffer(sortOffers(data?.offers ?? [])), [data?.offers]);
  const activeCount = offers.filter((o) => o.status === 'ACTIVE').length;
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
  const dealAnswered = !!data.deal && data.deal.outcome !== 'NOT_YET';
  const showDealRow = !!data.dealCard || !!data.deal;
  const sorts: OfferSort[] = ['price', 'delivery', 'rating', ...(hasDistance ? (['distance'] as const) : [])];

  // One primary by stage: «تواصل مع التاجر» on the first card while offers wait to be compared;
  // then «هل اشتريت؟» (pinned) once a trader was contacted and the deal is open; «أعد النشر» when it
  // expired empty.
  const contactedAny = data.offers.some((o) => o.contacted);
  const primaryKind: 'deal' | 'repost' | null =
    showDealRow && !dealAnswered && (contactedAny || !!data.dealCard) ? 'deal' : data.canRepost && offers.length === 0 ? 'repost' : null;
  const openOffer = (o: PartOffer) => router.push({ pathname: '/request/offer/[offerId]', params: { offerId: o.id, requestId: data.id } });
  const openContact = (o: PartOffer) => router.push({ pathname: '/request/contact/[offerId]', params: { offerId: o.id, requestId: data.id } });
  const reached = data.status === 'OPEN' && data.reach && data.reach.sentTo > 0 ? data.reach : null;
  const primary =
    primaryKind === 'deal' ? (
      <Button label={t('market.deal.title')} size="lg" icon="bag-check-outline" fullWidth onPress={() => setDealOpen(true)} />
    ) : primaryKind === 'repost' ? (
      <Button label={t('market.detail.repost')} size="lg" icon="refresh" fullWidth loading={acting === 'repost'} disabled={!!acting} onPress={() => void repost()} />
    ) : null;

  return (
    <Screen
      scroll
      refreshing={refreshing}
      onRefresh={() => void refresh()}
      padded={false}
      footer={primary ?? undefined}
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
            <Text variant="subheading" accessibilityRole="header" accessibilityLiveRegion="polite" tabular>
              {data.managed ? t('market.detail.offersTitle', { count: offers.length }) : t('journey.offers.count', { count: activeCount })}
            </Text>
            {reached ? (
              <Text variant="small" tabular testID="request-reach">
                {mt('journey.offers.reach', { count: reached.sentTo, seen: t('journey.offers.seen', { count: reached.seenBy }) })}
              </Text>
            ) : data.status === 'OPEN' ? (
              <View style={styles.live} accessibilityLiveRegion="polite">
                <View style={[styles.dot, { backgroundColor: c.success }]} />
                <Text variant="small" tone="muted">{t('market.detail.live')}</Text>
              </View>
            ) : null}
          </View>
          {!data.managed && activeCount > 1 ? (
            <Pressable onPress={() => setComparing(true)} accessibilityRole="button" style={({ pressed }) => [styles.compare, pressed && { opacity: 0.6 }]}>
              <Icon name="grid-outline" size={20} color={c.actionText} />
              <Text variant="label" tone="link" style={styles.compareText}>
                {t('market.compare.title')}
              </Text>
            </Pressable>
          ) : null}
        </View>

        {!data.managed && activeCount > 1 ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.bleed} contentContainerStyle={styles.sorts} accessibilityRole="radiogroup" accessibilityLabel={t('journey.offers.sortButton')}>
            {sorts.map((k) => (
              <Chip key={k} label={t(`journey.offers.sortBy.${k}`)} selected={sort === k} onPress={() => setSort(k)} />
            ))}
          </ScrollView>
        ) : null}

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
              <OfferCard
                offer={o}
                decimals={data.country.currencyDecimals}
                cheapest={cheapest}
                lead={i === 0}
                primary={primaryKind === null && !contactedAny}
                onOpen={() => openOffer(o)}
                onContact={() => openContact(o)}
              />
            </Arrive>
          </Rise>
        ))}

        {data.status === 'OPEN' && offers.length > 0 ? (
          <Button label={t('market.detail.close')} variant="ghost" icon="checkmark-circle-outline" fullWidth loading={acting === 'close'} disabled={!!acting} onPress={() => runAction('close')} />
        ) : null}

        {/* Pinned as the screen's button while it waits for an answer; a row afterwards (to change it). */}
        {showDealRow && primaryKind !== 'deal' ? (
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
          {offers.length === 0 ? (
            <Button label={t('market.detail.close')} variant="outline" icon="checkmark-done" fullWidth loading={acting === 'close'} disabled={!!acting} onPress={() => runAction('close')} />
          ) : null}
          <Button label={t('market.detail.cancel')} variant="ghost" fullWidth loading={acting === 'cancel'} disabled={!!acting} onPress={() => runAction('cancel')} />
        </View>
      ) : (
        <Button label={t('market.detail.requestAgain')} variant="outline" icon="camera" fullWidth onPress={() => router.push('/request/new')} />
      )}

      <SupportAboutRow type="PART_REQUEST" id={data.id} label={t('buyer.request.ref', { reference: data.reference })} />

      </View>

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
        onOpen={(o) => {
          setComparing(false);
          openOffer(o);
        }}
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
  flex: { flex: 1 },
  band: { paddingHorizontal: 16, paddingTop: 4, paddingBottom: 16 },
  body: { padding: 16, gap: 12 },
  listHead: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  compare: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 48 },
  compareText: { fontWeight: '700' },
  // The sorts run to the screen edges, the chips keep the page's inset.
  bleed: { marginHorizontal: -16 },
  sorts: { gap: 8, paddingHorizontal: 16, paddingVertical: 4 },
  waitScene: { alignSelf: 'stretch' },
  empty: { alignItems: 'center', gap: 12 },
  dealRow: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16, minHeight: 64 },
  toggle: { flexDirection: 'row', alignItems: 'center', minHeight: 48, borderTopWidth: 1, paddingTop: 8 },
  live: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  actions: { gap: 8, borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 16 },
});
