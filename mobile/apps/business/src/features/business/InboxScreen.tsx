/**
 * «الصندوق» — the first tab of both modes (docs/UX_IA.md §2): a navy header (assistant, bell,
 * the business's name, the type filters with their counts), then white cards of rows that say
 * what is asked of the user (سعّر، جهّز للشحن، ارفع الإيصال…).
 *
 * A trader with requests to price opens on «ينتظر سعرك»: the newest one as the first card
 * (InboxRequestCard: «سعّر الآن» / «غير متوفر» in place), the others under «بانتظار سعرك أيضًا»,
 * then whatever else waits (store orders, returns, tenders, dues), a few rows per type. With
 * nothing to price, and always for a factory, it opens on «الكل»: «بانتظار ردّك» first and
 * «قيد التنفيذ» after it.
 *
 * Sources: GET /business/inbox (status NEW, then ACTIVE; quote requests, shop orders,
 * cabin orders, supply tenders — the server decides which by the business's
 * capabilities), returns on my orders (GET /returns/trader) and unpaid dues invoices
 * (GET /trader/commissions/position) added here, and the open-market inbox
 * (GET /trader/market/requests) to enrich quote-request rows with photo, place,
 * quantity and requester type. Finished / closed items live in each type's full
 * list (search, history, every status), linked under the list.
 * The team role narrows it: ACCOUNTS sees only the money, SALES everything but the money.
 * Above the list: the unverified / credit banners (StatusBanners, portal parity) and the next
 * start step (StartStep). Under it: every list in full, then the maintenance guide (HomeGuide).
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FlatList, Pressable, StyleSheet, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { Tabs, router, useFocusEffect } from 'expo-router';
import {
  Button,
  EmptyState,
  Arrive,
  ErrorState,
  HomeGuide,
  Icon,
  useArrivals,
  Loading,
  Text,
  businessApi,
  cabinApi,
  elevation,
  errorMessage,
  formatDate,
  formatMoney,
  joinList,
  marketApi,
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
import { AssistantButton } from '../assistant/AssistantButton';
import { homeGuide } from '../shared/guideNav';
import { DeclineSheet } from '../trader/market/DeclineSheet';
import { InboxCardRow, InboxSkeleton } from './InboxCardRow';
import { InboxRequestCard } from './InboxRequestCard';
import { NotificationsBell } from './NotificationsBell';
import { StartStep } from './StartStep';
import { StatusBanners } from './StatusBanners';
import { Enter } from './dense/Enter';
import { ListFooter } from '../trader/shared/PagedListParts';
import { InkFilters, InkHeader, type InkFilter } from './dense/InkHeader';
import { space } from './dense/tokens';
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
import { shortPlace } from './inboxPlace';
import { rowView } from './inboxView';

/** 'PART_REQUEST' is the «ينتظر سعرك» chip: unpriced quote requests only (status NEW). */
type KindFilter = 'all' | InboxKind;
type ListItem =
  | { type: 'section'; key: string; label: string; count: number | null; more?: () => void }
  | { type: 'card'; key: string; row: InboxRow }
  | { type: 'row'; key: string; row: InboxRow; index: number; first: boolean; last: boolean }
  | { type: 'note'; key: string; text: string }
  | { type: 'error'; key: string; error: unknown; retry: () => void };

/**
 * The GET /business/home chip behind each server kind (docs/API_V2.md §5): counts are
 * open work (NEW + ACTIVE), except «ينتظر سعرك» = quote requests not priced yet (NEW);
 * priced, still-open requests (ACTIVE) are listed under «الكل» only. null = hide the chip.
 */
const HOME_FILTER: Record<businessApi.InboxKind, keyof businessApi.BusinessHome['filters']> = {
  PART_REQUEST: 'awaitingPrice',
  PART_ORDER: 'storeOrders',
  CABIN_ORDER: 'cabinOrders',
  TENDER: 'tenders',
};

const PAGE_SIZE = 20;
const RETURNS_LIMIT = 50;
const MARKET_LIMIT = 50;
/** Rows of each other type under the requests to price; the type's filter has the rest. */
const OTHERS_LIMIT = 3;
const POLL_MS = 30_000;
const OPEN_RETURNS = [...(returnStatusesFor('NEW') ?? []), ...(returnStatusesFor('ACTIVE') ?? [])];

export default function InboxScreen() {
  const { t, locale } = useI18n();
  const theme = useTheme();
  const c = theme.colors;
  const mode = useBusinessMode();
  const profile = useSession((s) => s.traderProfile);
  const { role, capabilities, businessName } = useTeamRole();
  /** The filter the user tapped; null = the screen picks (below). */
  const [chosen, setChosen] = useState<KindFilter | null>(null);
  /** Requests to price, as the last summary counted them (undefined until it answers). */
  const [toPrice, setToPrice] = useState<number | undefined>(undefined);
  const [declining, setDeclining] = useState<string | null>(null);
  /** Declined here: gone at once, before the lists are read again. */
  const [declined, setDeclined] = useState<ReadonlySet<string>>(new Set());
  const [focused, setFocused] = useState(true);

  // What this business receives (server capabilities; the mode until /business/me answers).
  const supplier = capabilities ? capabilities.supplier : mode === 'trader';
  const factory = capabilities ? capabilities.cabinManufacturer : mode === 'factory';
  const work = canSeeWork(role);
  const money = canSeeMoney(role);
  const kind: KindFilter = chosen ?? (mode === 'trader' && work && supplier && toPrice !== 0 ? 'PART_REQUEST' : 'all');
  /** «ينتظر سعرك»: the requests to price, then a few rows of everything else that waits. */
  const pricing = kind === 'PART_REQUEST';

  const kinds = useMemo(() => {
    const out: InboxKind[] = [];
    if (work && supplier) out.push('PART_REQUEST', 'PART_ORDER', 'RETURN');
    if (work && factory) out.push('CABIN_ORDER');
    // Supply tenders for parts traders; cabin design requests for quotes for factories.
    if (work && (supplier || factory)) out.push('TENDER');
    if (money) out.push('INVOICE');
    return out;
  }, [work, money, supplier, factory]);

  const wants = (k: InboxKind) => kinds.includes(k) && (kind === 'all' || kind === k);
  const serverKinds = kinds.filter(isServerKind);
  const serverOn = work && (kind === 'all' ? serverKinds.length > 0 : isServerKind(kind) && kinds.includes(kind));
  const serverKind = kind !== 'all' && isServerKind(kind) ? kind : undefined;
  // «ينتظر سعرك» lists unpriced requests only; every other chip lists NEW then ACTIVE.
  const activeWanted = !pricing;
  const returnsOn = supplier && (wants('RETURN') || (pricing && kinds.includes('RETURN')));
  const invoicesOn = wants('INVOICE') || (pricing && kinds.includes('INVOICE'));
  const marketOn = work && supplier && wants('PART_REQUEST');

  // «بانتظار ردّك» first; «قيد التنفيذ» loads once the waiting list is complete.
  const waitingList = usePagedList<businessApi.InboxItem>(
    (page, signal) => businessApi.inbox({ page, limit: PAGE_SIZE, status: 'NEW', kind: serverKind }, undefined, signal),
    [serverKind],
    { enabled: serverOn },
  );
  const activeOn = serverOn && activeWanted && !waitingList.loading && !waitingList.error && !waitingList.hasMore;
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

  // Chip counts (GET /business/home `filters`, same numbers as the lists), the tab badge
  // (waiting for you = NEW only) and the unpaid invoices.
  const summary = useApi(
    async (signal) => {
      const counts: Partial<Record<InboxKind, number>> = {};
      /** Waiting for the user (NEW) per server kind. */
      const waiting: Partial<Record<InboxKind, number>> = {};
      const hidden: InboxKind[] = [];
      let badge = 0;
      let all = 0;
      const home = work && serverKinds.length ? await businessApi.home(undefined, signal).catch(() => null) : null;
      const totalOf = (k: businessApi.InboxKind, status: businessApi.InboxBucket) =>
        businessApi.inbox({ page: 1, limit: 1, status, kind: k }, undefined, signal).then((p) => p.total);
      const [fallback, returnTotals, position] = await Promise.all([
        // Older servers without /business/home: one limit=1 page per type and status.
        work && !home
          ? Promise.all(serverKinds.map((k) => Promise.all([totalOf(k, 'NEW'), totalOf(k, 'ACTIVE')]).then(([n, a]) => ({ k, n, a })).catch(() => null)))
          : [],
        work && supplier
          ? Promise.all([
              traderApi.listReturnsPage({ page: 1, limit: 1, status: RETURN_NEEDS_REPLY }, signal),
              traderApi.listReturnsPage({ page: 1, limit: 1, status: OPEN_RETURNS }, signal),
            ]).catch(() => null)
          : null,
        // Money-only (ACCOUNTS): a failed position is the screen's error, not an empty inbox.
        money ? cabinApi.getPosition(signal).catch((err) => (work ? null : Promise.reject(err))) : null,
      ]);
      if (home) {
        for (const k of serverKinds) {
          const n = home.filters[HOME_FILTER[k]];
          if (n === null || n === undefined) hidden.push(k);
          else counts[k] = n;
          waiting[k] = home.byKind[k]?.NEW ?? 0;
          badge += waiting[k] ?? 0;
        }
        all += home.filters.all;
      } else {
        for (const e of fallback) {
          if (!e) continue;
          counts[e.k] = e.k === 'PART_REQUEST' ? e.n : e.n + e.a;
          waiting[e.k] = e.n;
          badge += e.n;
          all += e.n + e.a;
        }
      }
      if (returnTotals) {
        counts.RETURN = returnTotals[1].total;
        badge += returnTotals[0].total;
        all += returnTotals[1].total;
      }
      const invoices = position?.unpaidInvoices ?? [];
      if (money) {
        counts.INVOICE = invoices.length;
        badge += invoices.length;
        all += invoices.length;
      }
      return { counts, waiting, hidden, badge, all, invoices };
    },
    [work, money, supplier, serverKinds.join(',')],
  );

  // Chips the server says this business does not have (null) are hidden.
  const hiddenKinds = summary.data?.hidden;
  const shownKinds = useMemo(() => (hiddenKinds ? kinds.filter((k) => !hiddenKinds.includes(k)) : kinds), [kinds, hiddenKinds]);
  useEffect(() => {
    if (chosen && chosen !== 'all' && !shownKinds.includes(chosen)) setChosen(null);
  }, [chosen, shownKinds]);
  const priceCount = summary.data?.waiting.PART_REQUEST;
  useEffect(() => {
    if (priceCount !== undefined) setToPrice(priceCount);
  }, [priceCount]);

  // Under the requests to price: a few rows of each other type that waits.
  const otherKinds = pricing ? shownKinds.filter(isServerKind).filter((k) => k !== 'PART_REQUEST' && (summary.data?.waiting[k] ?? 0) > 0) : [];
  const others = useApi(
    async (signal) => {
      const pages = await Promise.all(
        otherKinds.map((k) => businessApi.inbox({ page: 1, limit: OTHERS_LIMIT, status: 'NEW', kind: k }, undefined, signal).catch(() => null)),
      );
      return pages.flatMap((p) => p?.items ?? []).map(serverRow);
    },
    [otherKinds.join(',')],
    { enabled: otherKinds.length > 0 },
  );

  const setInboxCount = useInboxCount((s) => s.set);
  const waiting = summary.data?.badge;
  useEffect(() => {
    if (waiting !== undefined) setInboxCount(waiting);
  }, [waiting, setInboxCount]);

  const latest = useRef({ waitingList, activeList, returns, summary, market, others });
  latest.current = { waitingList, activeList, returns, summary, market, others };
  const quietRefresh = useCallback(() => {
    const l = latest.current;
    void l.waitingList.silentRefresh();
    void l.activeList.silentRefresh();
    void l.returns.refresh();
    void l.summary.refresh();
    void l.market.refresh();
    void l.others.refresh();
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
    const invoices = invoicesOn ? (summary.data?.invoices ?? []).map((inv) => invoiceRow(inv, cabinApi.PLATFORM_CURRENCY)) : [];
    const out: ListItem[] = [];
    let index = 0;
    const addRows = (rows: InboxRow[]) =>
      rows.forEach((row, i) => out.push({ type: 'row', key: row.id, row, index: index++, first: i === 0, last: i === rows.length - 1 }));

    if (pricing) {
      const [newest, ...rest] = waitingList.items.map(serverRow).filter((r) => !declined.has(r.sourceId));
      if (newest) {
        out.push({ type: 'card', key: newest.id, row: newest });
        index++;
      }
      if (rest.length) {
        out.push({ type: 'section', key: 'sec-price', label: t('business.inbox.alsoWaiting'), count: null });
        addRows(rest);
      }
      // The rest of what waits, once every request to price is on screen (no jumping order).
      if (!waitingList.hasMore) {
        const waits: Array<{ kind: InboxKind; rows: InboxRow[]; total: number }> = [
          ...otherKinds.map((k) => ({ kind: k as InboxKind, rows: (others.data ?? []).filter((r) => r.kind === k), total: summary.data?.waiting[k] ?? 0 })),
          { kind: 'RETURN', rows: openReturns.filter((r) => r.bucket === 'NEW'), total: openReturns.filter((r) => r.bucket === 'NEW').length },
          { kind: 'INVOICE', rows: invoices, total: invoices.length },
        ];
        const shown = waits.filter((w) => w.rows.length > 0);
        if (!newest && shown.length) out.push({ type: 'note', key: 'nothing-to-price', text: t('business.inbox.nothingToPrice') });
        for (const w of shown) {
          out.push({
            type: 'section',
            key: `sec-${w.kind}`,
            label: t(`business.inbox.filters.${w.kind}`),
            count: null,
            more: w.total > OTHERS_LIMIT ? () => setChosen(w.kind) : undefined,
          });
          addRows(w.rows.slice(0, OTHERS_LIMIT));
        }
      }
      return out;
    }

    const newExtra = [...openReturns.filter((r) => r.bucket === 'NEW'), ...invoices];
    const activeExtra = openReturns.filter((r) => r.bucket === 'ACTIVE');
    const newRows = mergeRows(serverOn ? waitingList.items.map(serverRow) : [], newExtra, !serverOn || !waitingList.hasMore).filter((r) => !declined.has(r.sourceId));
    const activeRows = mergeRows(activeOn ? activeList.items.map(serverRow) : [], activeExtra, !activeOn || !activeList.hasMore);
    // Section counts are the lists' totals (server total + the app-side rows), not what is loaded so far.
    if (newRows.length) {
      const count = (serverOn ? waitingList.total : 0) + newExtra.length;
      out.push({ type: 'section', key: 'sec-NEW', label: t('business.inbox.buckets.NEW'), count });
      addRows(newRows);
    }
    // «قيد التنفيذ» only after the whole waiting list is on screen (no jumping order).
    if (!serverOn || !waitingList.hasMore) {
      const activeError = activeOn ? activeList.error : null;
      if (activeRows.length || activeError) {
        const count = activeError ? null : (activeOn ? activeList.total : 0) + activeExtra.length;
        out.push({ type: 'section', key: 'sec-ACTIVE', label: t('business.inbox.buckets.ACTIVE'), count });
        addRows(activeRows);
        if (activeError) out.push({ type: 'error', key: 'err-ACTIVE', error: activeError, retry: () => void activeList.reload() });
      }
    }
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [returns.data, summary.data, others.data, declined, pricing, invoicesOn, serverOn, activeOn, waitingList.items, waitingList.hasMore, waitingList.total, activeList.items, activeList.hasMore, activeList.total, activeList.error, t]);

  const filters = useMemo<InkFilter<KindFilter>[]>(
    () => {
      const all: InkFilter<KindFilter> = { key: 'all', label: t('business.inbox.all'), count: summary.data?.all };
      const types = shownKinds.map((k) => ({ key: k as KindFilter, label: t(`business.inbox.filters.${k}`), count: summary.data?.counts[k] }));
      // An empty type is noise (its history is linked under the list), unless it is the open one.
      const shown = types.filter((o) => o.count !== 0 || o.key === kind);
      // While there is something to price, its filter leads; otherwise «الكل» does.
      return mode === 'trader' && supplier && toPrice !== 0 ? [...shown, all] : [all, ...shown];
    },
    [shownKinds, summary.data, kind, toPrice, mode, supplier, t],
  );

  // The requests to price do not wait for the other types: those come in under them.
  const loading = (serverOn && waitingList.loading) || (!pricing && ((returnsOn && returns.loading) || (invoicesOn && summary.loading)));
  const error = (serverOn ? waitingList.error : null) ?? (returnsOn && !pricing ? returns.error : null) ?? (invoicesOn && !work ? summary.error : null);
  const retry = () => {
    void waitingList.reload();
    void activeList.reload();
    void returns.reload();
    void summary.reload();
    void market.reload();
    void others.reload();
  };

  // The mode is worth a word only for a business that is both a trader and a factory.
  const both = !!capabilities?.supplier && !!capabilities.cabinManufacturer;
  const aside = [businessName ?? profile?.companyName ?? null, both ? t(mode === 'factory' ? 'business.inbox.roleFactory' : 'business.inbox.roleTrader') : null].filter(Boolean).join(' · ');
  const home = profile?.countryCode;
  const viewDeps = useMemo(
    () => ({
      t,
      locale,
      place: (m: MarketInboxItem) => shortPlace(m, home, locale),
      date: (iso: string, withTime: boolean) => formatDate(iso, locale, withTime),
      money: (amount: number, currency: string, decimals: number | null) => formatMoney(amount, currency, decimals, locale),
    }),
    [t, locale, home],
  );

  // v7 motion (visual only): rows that polling brings after the first load slide in.
  const unseen = useArrivals(
    items.filter((x) => x.type === 'row' || x.type === 'card').map((x) => x.key),
    !loading,
  );
  // Rows also come in late from a filter, another page or another source: only what was created
  // since the screen opened is an arrival (a minute of room for the phone's clock).
  const openedAt = useRef(Date.now() - 60_000).current;
  const arrived = (key: string, row: InboxRow) => unseen(key) && row.bucket === 'NEW' && Date.parse(row.createdAt) >= openedAt;

  const renderItem = ({ item }: { item: ListItem }) => {
    if (item.type === 'section') {
      return (
        <View style={styles.section}>
          <Text variant="subheading" accessibilityRole="header" style={styles.flex} tabular>
            {item.count === null ? item.label : `${item.label} · ${item.count}`}
          </Text>
          {item.more ? (
            <Pressable onPress={item.more} accessibilityRole="button" accessibilityLabel={`${t('business.inbox.showAll')}: ${item.label}`} style={styles.more}>
              <Text variant="label" tone="link">
                {t('business.inbox.showAll')}
              </Text>
            </Pressable>
          ) : null}
        </View>
      );
    }
    if (item.type === 'note') {
      return (
        <Text variant="caption" tone="muted" style={styles.note}>
          {item.text}
        </Text>
      );
    }
    if (item.type === 'error') {
      // «قيد التنفيذ» failed while «بانتظار ردّك» is on screen: say so in place, with a retry.
      return (
        <View style={[styles.inlineError, { backgroundColor: c.card, borderRadius: theme.radius.lg }, elevation(1)]} accessibilityLiveRegion="polite">
          <Text variant="small" style={{ color: c.textMuted, flex: 1 }}>
            {errorMessage(item.error, t)}
          </Text>
          <Button label={t('common.retry')} size="sm" variant="outline" icon="refresh" onPress={item.retry} />
        </View>
      );
    }
    const row = item.row;
    const v = rowView(row, row.kind === 'PART_REQUEST' ? market.data?.get(row.sourceId) : undefined, viewDeps);
    const when = row.kind === 'INVOICE' ? null : relativeTime(row.createdAt, t);
    const open = () => router.push(rowHref(row));
    if (item.type === 'card') {
      return (
        <Enter index={0} style={styles.card}>
          <Arrive animate={arrived(item.key, row)} pill={t('common.motion.inbox.newRequest')}>
            <InboxRequestCard
              title={v.title}
              when={when}
              detail={v.cardFacts.join(' · ') || null}
              fresh={v.fresh}
              image={v.image}
              icon={v.icon}
              onOpen={open}
              onDecline={() => setDeclining(row.sourceId)}
            />
          </Arrive>
        </Enter>
      );
    }
    const action = row.kind === 'PART_REQUEST' && row.bucket === 'NEW' ? t('business.inbox.actions.price') : null;
    return (
      <Enter index={item.index}>
        <Arrive animate={arrived(item.key, row)} pill={t('common.motion.inbox.newRequest')}>
          <InboxCardRow
            title={v.title}
            ask={v.ask}
            detail={[...v.facts, when].filter(Boolean).join(' · ') || null}
            fresh={v.fresh}
            image={v.image}
            icon={v.icon}
            action={action}
            first={item.first}
            last={item.last}
            onPress={open}
            accessibilityLabel={joinList([v.title, v.ask, ...v.facts, when], locale)}
            accessibilityHint={v.fresh ? t('business.inbox.freshA11y') : undefined}
          />
        </Arrive>
      </Enter>
    );
  };

  const fullLists = (kind === 'all' || pricing ? shownKinds : shownKinds.filter((k) => k === kind)).map((k, i) => (
    <Pressable
      key={k}
      onPress={() => router.push(FULL_LIST[k])}
      accessibilityRole="link"
      accessibilityLabel={t(`business.inbox.fullList.${k}`)}
      style={({ pressed }) => [styles.fullRow, i > 0 && { borderTopWidth: 1, borderTopColor: c.divider }, pressed && { opacity: 0.6 }]}
    >
      <Text variant="label" style={{ flex: 1, color: c.text }}>
        {t(`business.inbox.fullList.${k}`)}
      </Text>
      <Icon name="chevron-forward" size={20} color={c.iconFaint} flipRTL />
    </Pressable>
  ));

  const footer = (
    <View style={styles.footer}>
      {waitingList.loadingMore || activeList.loadingMore ? (
        <Loading inline />
      ) : waitingList.moreError || activeList.moreError ? (
        <ListFooter
          loadingMore={false}
          moreError={waitingList.moreError ?? activeList.moreError}
          onRetry={() => void (waitingList.moreError ? waitingList.loadMore() : activeList.loadMore())}
        />
      ) : null}
      {!waitingList.hasMore && !activeList.hasMore && fullLists.length ? (
        <View style={{ gap: space.s12 }}>
          <Text variant="subheading" accessibilityRole="header" style={styles.footerTitle}>
            {t('business.inbox.historyTitle')}
          </Text>
          <View style={[styles.fullLists, { backgroundColor: c.card, borderRadius: theme.radius.lg }, elevation(1)]}>{fullLists}</View>
        </View>
      ) : null}
      {/* Under the work: what the part a customer asks for does, and where it sits. */}
      {!waitingList.hasMore && !activeList.hasMore ? (
        <View style={styles.guide}>
          <HomeGuide reader="trader" go={homeGuide} inset={space.s16} />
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
        aside={aside}
        end={
          <>
            <AssistantButton />
            <NotificationsBell />
          </>
        }
      >
        {shownKinds.length > 1 && filters.length > 1 ? <InkFilters options={filters} value={kind} onChange={setChosen} label={t('business.inbox.filterLabel')} /> : null}
      </InkHeader>
      {loading && items.length === 0 ? (
        <InboxSkeleton label={t('common.a11y.loading')} card={pricing} />
      ) : error && items.length === 0 ? (
        <ErrorState error={error} onRetry={retry} />
      ) : (
        <FlatList
          style={styles.flex}
          contentContainerStyle={styles.list}
          data={items}
          keyExtractor={(x) => x.key}
          ListHeaderComponent={
            mode && mode !== 'unsupported' ? (
              <View style={styles.top}>
                <StatusBanners factory={mode === 'factory'} money={money} />
                {role === 'OWNER' ? <StartStep mode={mode} /> : null}
              </View>
            ) : null
          }
          refreshing={waitingList.refreshing || returns.refreshing}
          onRefresh={retry}
          onEndReached={() => void (waitingList.hasMore ? waitingList.loadMore() : activeOn ? activeList.loadMore() : undefined)}
          onEndReachedThreshold={0.4}
          ListFooterComponent={footer}
          ListEmptyComponent={
            kind === 'all' ? (
              // Nothing waiting: a plain, truthful empty state. (The old sample-cards «طلب جديد» demo
              // played here and read as a real request; real arrivals are animated in the rows below.)
              <View style={styles.waiting}>
                <EmptyState icon="checkmark-done-outline" title={t('business.inbox.emptyWaiting')} message={t('business.inbox.emptyWaitingHint')} />
              </View>
            ) : (
              <EmptyState icon="checkmark-done-outline" title={t('business.inbox.emptyFiltered')} />
            )
          }
          renderItem={renderItem}
        />
      )}
      <DeclineSheet
        requestId={declining}
        onClose={() => setDeclining(null)}
        onDeclined={(id) => {
          setDeclining(null);
          setDeclined((prev) => new Set(prev).add(id));
          quietRefresh();
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  list: { flexGrow: 1, paddingBottom: space.s24 },
  // Each block brings the space above it, so a hidden banner or step leaves none behind.
  top: { paddingHorizontal: space.s16, paddingTop: space.s12, gap: space.s12 },
  card: { paddingHorizontal: space.s16, paddingTop: space.s16 },
  waiting: { paddingHorizontal: space.s16, paddingTop: space.s8 },
  section: { flexDirection: 'row', alignItems: 'center', gap: space.s8, paddingHorizontal: space.s16, paddingTop: space.s20, paddingBottom: space.s12 },
  // 44 to touch without making the title row taller.
  more: { minHeight: 44, minWidth: 44, marginVertical: -10, justifyContent: 'center', alignItems: 'flex-end' },
  note: { paddingHorizontal: space.s16, paddingTop: space.s16 },
  footer: { paddingTop: space.s24, gap: space.s16 },
  footerTitle: { paddingHorizontal: space.s16 },
  guide: { paddingHorizontal: space.s16, paddingTop: space.s8 },
  inlineError: { flexDirection: 'row', alignItems: 'center', gap: space.s12, marginHorizontal: space.s16, paddingHorizontal: space.s16, paddingVertical: space.s12 },
  fullLists: { marginHorizontal: space.s16 },
  fullRow: { flexDirection: 'row', alignItems: 'center', minHeight: 48, paddingHorizontal: space.s16, gap: space.s8 },
});
