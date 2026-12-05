/**
 * «الصندوق» — the first tab of both modes (docs/UX_IA.md §2, reference
 * docs/design/montra-v2/S-Trader.dc.html, «dense» density): a navy header with the
 * business name and the type filters (each with its waiting count), then one list
 * of everything that needs the business, «بانتظار ردّك» first and «قيد التنفيذ»
 * after it. Every row says what is asked of the user (سعّر الآن، جهّز للشحن، ارفع
 * الإيصال…); new items carry the amber side bar; quote requests show who is asking.
 *
 * Sources: GET /business/inbox (status NEW, then ACTIVE; quote requests, shop orders,
 * cabin orders, supply tenders — the server decides which by the business's
 * capabilities), returns on my orders (GET /returns/trader) and unpaid dues invoices
 * (GET /trader/commissions/position) added here, and the open-market inbox
 * (GET /trader/market/requests) to enrich quote-request rows with photo, place,
 * quantity and requester type. Finished / closed items live in each type's full
 * list (search, history, every status), linked under the list.
 * The team role narrows it: ACCOUNTS sees only the money, SALES everything but the money.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FlatList, Pressable, StyleSheet, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { Tabs, router, useFocusEffect } from 'expo-router';
import {
  EmptyState,
  ErrorState,
  Icon,
  Loading,
  Price,
  Text,
  businessApi,
  cabinApi,
  formatDate,
  joinList,
  marketApi,
  placeLabel,
  relativeTime,
  traderApi,
  useApi,
  useI18n,
  usePagedList,
  usePolling,
  useSession,
  useTheme,
  type InboxItem as MarketInboxItem,
} from '@montra/core';
import { useBusinessMode } from '../../lib/mode';
import { useInboxCount } from '../../lib/tabs';
import { canSeeMoney, canSeeWork, useTeamRole } from '../../lib/teamRole';
import { NotificationsBell } from './NotificationsBell';
import { StartChecklist } from './StartChecklist';
import { DenseRow, DenseRowSkeleton } from './dense/DenseRow';
import { Enter } from './dense/Enter';
import { InkFilters, InkHeader, InkPill, type InkFilter } from './dense/InkHeader';
import { onInkLive, space } from './dense/tokens';
import {
  FULL_LIST,
  RETURN_NEEDS_REPLY,
  invoiceRow,
  isServerKind,
  mergeRows,
  returnRow,
  returnStatusesFor,
  rowHref,
  serverRow,
  type InboxKind,
  type InboxRow,
} from './inboxItems';
import { rowView } from './inboxView';

type KindFilter = 'all' | InboxKind;
type ListItem = { type: 'section'; key: string; label: string; count: number } | { type: 'row'; key: string; row: InboxRow; index: number };

const PAGE_SIZE = 20;
const RETURNS_LIMIT = 50;
const MARKET_LIMIT = 50;
const POLL_MS = 30_000;
const OPEN_RETURNS = [...(returnStatusesFor('NEW') ?? []), ...(returnStatusesFor('ACTIVE') ?? [])];

export default function InboxScreen() {
  const { t, locale } = useI18n();
  const theme = useTheme();
  const c = theme.colors;
  const mode = useBusinessMode();
  const profile = useSession((s) => s.traderProfile);
  const { role, capabilities, businessName } = useTeamRole();
  const [kind, setKind] = useState<KindFilter>('all');
  const [focused, setFocused] = useState(true);

  // What this business receives (server capabilities; the mode until /business/me answers).
  const supplier = capabilities ? capabilities.supplier : mode === 'trader';
  const factory = capabilities ? capabilities.cabinManufacturer : mode === 'factory';
  const work = canSeeWork(role);
  const money = canSeeMoney(role);

  const kinds = useMemo(() => {
    const out: InboxKind[] = [];
    if (work && supplier) out.push('PART_REQUEST', 'PART_ORDER', 'RETURN');
    if (work && factory) out.push('CABIN_ORDER');
    if (work && supplier) out.push('TENDER');
    if (money) out.push('INVOICE');
    return out;
  }, [work, money, supplier, factory]);

  const wants = (k: InboxKind) => kinds.includes(k) && (kind === 'all' || kind === k);
  const serverKinds = kinds.filter(isServerKind);
  const serverOn = work && (kind === 'all' ? serverKinds.length > 0 : isServerKind(kind) && kinds.includes(kind));
  const serverKind = kind !== 'all' && isServerKind(kind) ? kind : undefined;
  const returnsOn = supplier && wants('RETURN');
  const invoicesOn = wants('INVOICE');
  const marketOn = work && supplier && wants('PART_REQUEST');

  // «بانتظار ردّك» first; «قيد التنفيذ» loads once the waiting list is complete.
  const waitingList = usePagedList<businessApi.InboxItem>(
    (page, signal) => businessApi.inbox({ page, limit: PAGE_SIZE, status: 'NEW', kind: serverKind }, undefined, signal),
    [serverKind],
    { enabled: serverOn },
  );
  const activeOn = serverOn && !waitingList.loading && !waitingList.error && !waitingList.hasMore;
  const activeList = usePagedList<businessApi.InboxItem>(
    (page, signal) => businessApi.inbox({ page, limit: PAGE_SIZE, status: 'ACTIVE', kind: serverKind }, undefined, signal),
    [serverKind, activeOn],
    { enabled: activeOn },
  );

  // Open returns (capped; the full list is one tap away) — app-side source.
  const returns = useApi(
    async (signal) => (returnsOn ? (await traderApi.listReturnsPage({ page: 1, limit: RETURNS_LIMIT, status: OPEN_RETURNS }, signal)).items : []),
    [returnsOn],
  );

  // Photo, place, quantity, requester type and «seen» for quote-request rows. Optional:
  // without it the rows still render from the unified inbox.
  const market = useApi(
    async (signal) => {
      if (!marketOn) return new Map<string, MarketInboxItem>();
      void signal;
      const [fresh, offered] = await Promise.all([
        marketApi.traderInbox({ tab: 'new', page: 1, limit: MARKET_LIMIT }).catch(() => null),
        marketApi.traderInbox({ tab: 'offered', page: 1, limit: MARKET_LIMIT }).catch(() => null),
      ]);
      const map = new Map<string, MarketInboxItem>();
      for (const it of [...(offered?.items ?? []), ...(fresh?.items ?? [])]) map.set(it.id, it);
      return map;
    },
    [marketOn],
  );

  // Waiting count per type (filter labels + the tab badge) and the unpaid invoices.
  const summary = useApi(
    async (signal) => {
      const perKind: Partial<Record<InboxKind, number>> = {};
      // GET /business/home gives every type's NEW count in one call; older servers: one limit=1 page per type.
      const home = work ? await businessApi.home(undefined, signal).catch(() => null) : null;
      const [serverCounts, needReply, position] = await Promise.all([
        work && home
          ? serverKinds.map((k) => [k, home.byKind[k]?.NEW ?? 0] as const)
          : work
          ? Promise.all(
              serverKinds.map((k) =>
                businessApi
                  .inbox({ page: 1, limit: 1, status: 'NEW', kind: k }, undefined, signal)
                  .then((p) => [k, p.total] as const)
                  .catch(() => null),
              ),
            )
          : [],
        work && supplier ? traderApi.listReturnsPage({ page: 1, limit: 1, status: RETURN_NEEDS_REPLY }, signal).catch(() => null) : null,
        // Money-only (ACCOUNTS): a failed position is the screen's error, not an empty inbox.
        money ? cabinApi.getPosition(signal).catch((err) => (work ? null : Promise.reject(err))) : null,
      ]);
      for (const entry of serverCounts) if (entry) perKind[entry[0]] = entry[1];
      if (needReply) perKind.RETURN = needReply.total;
      const invoices = position?.unpaidInvoices ?? [];
      if (money) perKind.INVOICE = invoices.length;
      const waiting = Object.values(perKind).reduce<number>((a, b) => a + (b ?? 0), 0);
      return { perKind, waiting, invoices };
    },
    [work, money, supplier, serverKinds.join(',')],
  );

  const setInboxCount = useInboxCount((s) => s.set);
  const waiting = summary.data?.waiting;
  useEffect(() => {
    if (waiting !== undefined) setInboxCount(waiting);
  }, [waiting, setInboxCount]);

  const latest = useRef({ waitingList, activeList, returns, summary, market });
  latest.current = { waitingList, activeList, returns, summary, market };
  const quietRefresh = useCallback(() => {
    const l = latest.current;
    void l.waitingList.silentRefresh();
    void l.activeList.silentRefresh();
    void l.returns.refresh();
    void l.summary.refresh();
    void l.market.refresh();
  }, []);
  // Back from a detail screen (offer sent, order shipped…): re-read quietly. The first focus is the initial load.
  const firstFocus = useRef(true);
  useFocusEffect(
    useCallback(() => {
      setFocused(true);
      if (firstFocus.current) firstFocus.current = false;
      else quietRefresh();
      return () => setFocused(false);
    }, [quietRefresh]),
  );
  usePolling(quietRefresh, POLL_MS, focused);

  const items = useMemo<ListItem[]>(() => {
    const openReturns = (returns.data ?? []).map(returnRow);
    const invoices = invoicesOn ? (summary.data?.invoices ?? []).map(invoiceRow) : [];
    const newRows = mergeRows(
      serverOn ? waitingList.items.map(serverRow) : [],
      [...openReturns.filter((r) => r.bucket === 'NEW'), ...invoices],
      !serverOn || !waitingList.hasMore,
    );
    const activeRows = mergeRows(
      activeOn ? activeList.items.map(serverRow) : [],
      openReturns.filter((r) => r.bucket === 'ACTIVE'),
      !activeOn || !activeList.hasMore,
    );
    const out: ListItem[] = [];
    let index = 0;
    if (newRows.length) {
      out.push({ type: 'section', key: 'sec-NEW', label: t('business.inbox.buckets.NEW'), count: newRows.length });
      for (const row of newRows) out.push({ type: 'row', key: row.id, row, index: index++ });
    }
    // «قيد التنفيذ» only after the whole waiting list is on screen (no jumping order).
    if (activeRows.length && (!serverOn || !waitingList.hasMore)) {
      out.push({ type: 'section', key: 'sec-ACTIVE', label: t('business.inbox.buckets.ACTIVE'), count: activeRows.length });
      for (const row of activeRows) out.push({ type: 'row', key: row.id, row, index: index++ });
    }
    return out;
  }, [returns.data, summary.data, invoicesOn, serverOn, activeOn, waitingList.items, waitingList.hasMore, activeList.items, activeList.hasMore, t]);

  const filters = useMemo<InkFilter<KindFilter>[]>(
    () => [
      { key: 'all', label: t('business.inbox.all'), count: summary.data?.waiting },
      ...kinds.map((k) => ({ key: k as KindFilter, label: t(`business.inbox.filters.${k}`), count: summary.data?.perKind[k] })),
    ],
    [kinds, summary.data, t],
  );

  const loading = (serverOn && waitingList.loading) || (returnsOn && returns.loading) || (invoicesOn && summary.loading);
  const error = (serverOn ? waitingList.error : null) ?? (returnsOn ? returns.error : null) ?? (invoicesOn && !work ? summary.error : null);
  const retry = () => {
    void waitingList.reload();
    void activeList.reload();
    void returns.reload();
    void summary.reload();
    void market.reload();
  };

  const subtitle = [businessName ?? profile?.companyName ?? null, mode === 'factory' ? t('business.inbox.roleFactory') : t('business.inbox.roleTrader')]
    .filter(Boolean)
    .join(' · ');
  const viewDeps = useMemo(
    () => ({ t, locale, place: (m: MarketInboxItem) => placeLabel(m, locale), date: (iso: string, withTime: boolean) => formatDate(iso, locale, withTime) }),
    [t, locale],
  );

  const renderItem = ({ item }: { item: ListItem }) => {
    if (item.type === 'section') {
      return (
        <View style={[styles.section, { backgroundColor: c.background }]} accessibilityRole="header">
          <Text variant="small" style={{ color: c.textMuted, fontWeight: '600' }} tabular>
            {`${item.label} · ${item.count}`}
          </Text>
        </View>
      );
    }
    const row = item.row;
    const m = row.kind === 'PART_REQUEST' ? market.data?.get(row.sourceId) : undefined;
    const v = rowView(row, m, viewDeps);
    const myPrice = m?.myOffer?.status === 'ACTIVE' ? m.myOffer : null;
    const trailing =
      row.kind === 'INVOICE' && row.amount !== undefined ? (
        <Price amount={row.amount} currency={cabinApi.PLATFORM_CURRENCY} variant="label" style={{ fontWeight: '700' }} currencyStyle={{ fontSize: 12 }} />
      ) : myPrice && m ? (
        <Price amount={myPrice.minPrice} currency={myPrice.currency} decimals={m.country.currencyDecimals} variant="label" currencyStyle={{ fontSize: 12 }} />
      ) : undefined;
    return (
      <Enter index={item.index}>
        <DenseRow
          title={v.title}
          when={row.kind === 'INVOICE' ? null : relativeTime(row.createdAt, t)}
          meta={v.meta}
          tag={v.tag}
          tone={v.tone}
          who={v.who}
          fresh={v.fresh}
          image={v.image}
          icon={v.icon}
          trailing={trailing}
          onPress={() => router.push(rowHref(row))}
          accessibilityLabel={joinList([v.title, v.meta, v.tag, v.who])}
          accessibilityHint={v.fresh ? t('business.inbox.freshA11y') : undefined}
        />
      </Enter>
    );
  };

  const fullLists = (kind === 'all' ? kinds : kinds.filter((k) => k === kind)).map((k) => (
    <Pressable
      key={k}
      onPress={() => router.push(FULL_LIST[k])}
      accessibilityRole="link"
      accessibilityLabel={t(`business.inbox.fullList.${k}`)}
      style={({ pressed }) => [styles.fullRow, { backgroundColor: pressed ? c.background : c.card, borderBottomColor: c.divider }]}
    >
      <Text variant="label" style={{ flex: 1, color: c.text }}>
        {t(`business.inbox.fullList.${k}`)}
      </Text>
      <Icon name="chevron-back" size={20} color={c.iconFaint} flipRTL />
    </Pressable>
  ));

  const footer = (
    <View style={styles.footer}>
      {waitingList.loadingMore || activeList.loadingMore ? <Loading inline /> : null}
      {!waitingList.hasMore && !activeList.hasMore && fullLists.length ? (
        <View style={{ gap: space.s8 }}>
          <Text variant="small" style={[styles.footerTitle, { color: c.textMuted }]}>
            {t('business.inbox.historyTitle')}
          </Text>
          <View>{fullLists}</View>
        </View>
      ) : null}
    </View>
  );

  return (
    <View style={[styles.flex, { backgroundColor: c.background }]}>
      <Tabs.Screen options={{ headerShown: false }} />
      {focused ? <StatusBar style="light" /> : null}
      <InkHeader
        title={t('business.inbox.title')}
        subtitle={subtitle}
        end={
          <View style={styles.headerEnd}>
            {profile?.isActive ? <InkPill label={t('business.inbox.available')} dot={onInkLive} /> : null}
            <NotificationsBell tone="ink" />
          </View>
        }
      >
        {kinds.length > 1 ? <InkFilters options={filters} value={kind} onChange={setKind} label={t('business.inbox.filterLabel')} /> : null}
      </InkHeader>
      {loading && items.length === 0 ? (
        <DenseRowSkeleton label={t('common.a11y.loading')} />
      ) : error && items.length === 0 ? (
        <ErrorState error={error} onRetry={retry} />
      ) : (
        <FlatList
          style={styles.flex}
          contentContainerStyle={styles.list}
          data={items}
          keyExtractor={(x) => x.key}
          ListHeaderComponent={role === 'OWNER' && mode && mode !== 'unsupported' ? <View style={styles.checklist}><StartChecklist mode={mode} /></View> : null}
          refreshing={waitingList.refreshing || returns.refreshing}
          onRefresh={retry}
          onEndReached={() => void (waitingList.hasMore ? waitingList.loadMore() : activeList.loadMore())}
          onEndReachedThreshold={0.4}
          ListFooterComponent={footer}
          ListEmptyComponent={
            <EmptyState
              icon="checkmark-done-outline"
              title={kind === 'all' ? t('business.inbox.emptyWaiting') : t('business.inbox.emptyFiltered')}
              message={kind === 'all' ? t('business.inbox.emptyWaitingHint') : undefined}
            />
          }
          renderItem={renderItem}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  headerEnd: { flexDirection: 'row', alignItems: 'center', gap: space.s4, flexShrink: 1 },
  list: { flexGrow: 1, paddingBottom: space.s24 },
  checklist: { padding: space.s16 },
  section: { paddingHorizontal: space.s16, paddingTop: space.s16, paddingBottom: space.s8 },
  footer: { paddingTop: space.s24, gap: space.s16 },
  footerTitle: { paddingHorizontal: space.s16, fontWeight: '600' },
  fullRow: { flexDirection: 'row', alignItems: 'center', minHeight: 48, paddingHorizontal: space.s16, borderBottomWidth: 1, gap: space.s8 },
});
