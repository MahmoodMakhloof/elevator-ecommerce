/**
 * «الصندوق» — the first tab of both modes (docs/UX_IA.md §2): one list of everything
 * that needs the business's answer, newest first, with a count badge on the tab, a
 * type filter, and on every row what is asked of the user (سعّر، اقبل، اشحن، رد، ارفع إيصال).
 *
 * Sources: GET /business/inbox (quote requests, shop orders, cabin orders, supply
 * tenders — the server decides which by the business's capabilities) plus, added
 * here, returns on my orders and unpaid dues invoices (see inboxItems.ts). The team
 * role narrows it: ACCOUNTS sees only the money, SALES everything but the money.
 * A type filter also links to that type's full list (search, history, every status).
 * The bell in the header opens the notifications; «خطوات البداية» sits on top until done.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FlatList, ScrollView, StyleSheet, View } from 'react-native';
import { Tabs, router, useFocusEffect } from 'expo-router';
import {
  Badge,
  Button,
  Card,
  Chip,
  EmptyState,
  ErrorState,
  Loading,
  SegmentedTabs,
  Text,
  businessApi,
  cabinApi,
  formatDate,
  relativeTime,
  traderApi,
  usePagedList,
  useApi,
  useI18n,
  usePolling,
  type BadgeTone,
  type TFunction,
} from '@montra/core';
import { useBusinessMode } from '../../lib/mode';
import { usePlatformMoney } from '../shared/money';
import { useInboxCount } from '../../lib/tabs';
import { canSeeMoney, canSeeWork, useTeamRole } from '../../lib/teamRole';
import { NotificationsBell } from './NotificationsBell';
import { StartChecklist } from './StartChecklist';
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
  type InboxBucket,
  type InboxKind,
  type InboxRow,
} from './inboxItems';

type BucketTab = 'all' | InboxBucket;
type KindFilter = 'all' | InboxKind;

const PAGE_SIZE = 20;
const RETURNS_LIMIT = 50;
const POLL_MS = 30_000;
const BUCKET_TONE: Record<InboxBucket, BadgeTone> = { NEW: 'warning', ACTIVE: 'electric', DONE: 'success', CLOSED: 'neutral' };
const BUCKETS: readonly BucketTab[] = ['NEW', 'ACTIVE', 'DONE', 'CLOSED', 'all'];

function rowTitle(row: InboxRow, t: TFunction): string {
  if (row.kind === 'RETURN') return t('trader.returns.orderRef', { number: row.title });
  if (row.kind === 'INVOICE') return t('business.inbox.invoiceTitle', { number: row.title });
  return row.title;
}

export default function InboxScreen() {
  const { t, locale } = useI18n();
  const formatAmount = usePlatformMoney();
  const mode = useBusinessMode();
  const { role, capabilities } = useTeamRole();
  const [bucket, setBucket] = useState<BucketTab>('NEW');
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
  const serverOn = work && (kind === 'all' ? kinds.some(isServerKind) : isServerKind(kind) && kinds.includes(kind));
  const returnsOn = supplier && wants('RETURN');
  const invoicesOn = wants('INVOICE') && (bucket === 'all' || bucket === 'NEW');
  const bucketParam = bucket === 'all' ? undefined : bucket;

  const list = usePagedList<businessApi.InboxItem>(
    (page, signal) =>
      businessApi.inbox(
        { page, limit: PAGE_SIZE, status: bucketParam, kind: kind !== 'all' && isServerKind(kind) ? kind : undefined },
        undefined,
        signal,
      ),
    [bucket, kind],
    { enabled: serverOn },
  );

  // Returns in this bucket (capped; the full list is one tap away) — app-side source.
  const returns = useApi(
    async (signal) =>
      returnsOn
        ? (await traderApi.listReturnsPage({ page: 1, limit: RETURNS_LIMIT, status: returnStatusesFor(bucketParam ?? null) }, signal)).items
        : [],
    [returnsOn, bucket],
  );

  // The badge and the «waiting for you» count: server NEW + returns to answer + unpaid invoices.
  const summary = useApi(
    async (signal) => {
      const [counts, needReply, position] = await Promise.all([
        work && kinds.some(isServerKind) ? businessApi.inboxCounts(undefined, signal).catch(() => null) : null,
        work && supplier ? traderApi.listReturnsPage({ page: 1, limit: 1, status: RETURN_NEEDS_REPLY }, signal).catch(() => null) : null,
        // Money-only (ACCOUNTS): a failed position is the screen's error, not an empty inbox.
        money ? cabinApi.getPosition(signal).catch((err) => (work ? null : Promise.reject(err))) : null,
      ]);
      const invoices = position?.unpaidInvoices ?? [];
      return { waiting: (counts?.NEW ?? 0) + (needReply?.total ?? 0) + invoices.length, invoices };
    },
    [work, money, supplier, kinds.length],
  );

  const setInboxCount = useInboxCount((s) => s.set);
  const waiting = summary.data?.waiting;
  useEffect(() => {
    if (waiting !== undefined) setInboxCount(waiting);
  }, [waiting, setInboxCount]);

  const latest = useRef({ list, returns, summary });
  latest.current = { list, returns, summary };
  const quietRefresh = useCallback(() => {
    void latest.current.list.silentRefresh();
    void latest.current.returns.refresh();
    void latest.current.summary.refresh();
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

  const rows = useMemo(() => {
    const extra: InboxRow[] = [...(returns.data ?? []).map(returnRow), ...(invoicesOn ? (summary.data?.invoices ?? []).map(invoiceRow) : [])];
    return mergeRows(list.items.map(serverRow), extra, !list.hasMore);
  }, [list.items, list.hasMore, returns.data, summary.data, invoicesOn]);

  const bucketTabs = useMemo(
    () =>
      BUCKETS.map((b) => ({
        key: b,
        label: b === 'all' ? t('business.inbox.all') : t(`business.inbox.buckets.${b}`),
        badge: b === 'NEW' ? waiting : undefined,
      })),
    [t, waiting],
  );

  const loading = (serverOn && list.loading) || (returnsOn && returns.loading) || (invoicesOn && summary.loading);
  const error = (serverOn ? list.error : null) ?? (returnsOn ? returns.error : null) ?? (invoicesOn && !work ? summary.error : null);
  const filtering = kind !== 'all' || bucket !== 'NEW';

  const header = (
    <View style={styles.header}>
      {role === 'OWNER' && mode && mode !== 'unsupported' ? <StartChecklist mode={mode} /> : null}
      {kind !== 'all' ? (
        <Button
          size="sm"
          variant="ghost"
          icon="list-outline"
          label={t(`business.inbox.fullList.${kind}`)}
          onPress={() => router.push(FULL_LIST[kind])}
          style={styles.fullList}
        />
      ) : null}
    </View>
  );

  return (
    <>
      <Tabs.Screen options={{ headerRight: () => <NotificationsBell /> }} />
      <View style={styles.top}>
        <SegmentedTabs<BucketTab> options={bucketTabs} value={bucket} onChange={setBucket} />
        {kinds.length > 1 ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
            <Chip label={t('business.inbox.all')} selected={kind === 'all'} onPress={() => setKind('all')} />
            {kinds.map((k) => (
              <Chip key={k} label={t(`business.inbox.kinds.${k}`)} selected={kind === k} onPress={() => setKind(kind === k ? 'all' : k)} />
            ))}
          </ScrollView>
        ) : null}
      </View>
      {loading && rows.length === 0 ? (
        <Loading />
      ) : error && rows.length === 0 ? (
        <ErrorState
          error={error}
          onRetry={() => {
            void list.reload();
            void returns.reload();
            void summary.reload();
          }}
        />
      ) : (
        <FlatList
          contentContainerStyle={styles.list}
          data={rows}
          keyExtractor={(x) => x.id}
          ListHeaderComponent={header}
          refreshing={list.refreshing || returns.refreshing}
          onRefresh={() => {
            void list.refresh();
            void returns.refresh();
            void summary.refresh();
          }}
          onEndReached={() => void list.loadMore()}
          onEndReachedThreshold={0.4}
          ListFooterComponent={list.loadingMore ? <Loading inline /> : undefined}
          ListEmptyComponent={
            bucket === 'NEW' && kind === 'all' ? (
              <EmptyState
                icon="checkmark-done-outline"
                title={t('business.inbox.emptyWaiting')}
                message={t('business.inbox.emptyWaitingHint')}
                action={{ label: t('business.inbox.showAll'), onPress: () => setBucket('all'), variant: 'outline' }}
              />
            ) : (
              <EmptyState
                icon="file-tray-full-outline"
                title={filtering ? t('business.inbox.emptyFiltered') : t('business.inbox.empty')}
                message={filtering ? undefined : t('business.inbox.emptyHint')}
              />
            )
          }
          renderItem={({ item }: { item: InboxRow }) => (
            <Card onPress={() => router.push(rowHref(item))} accessibilityLabel={rowTitle(item, t)}>
              <View style={styles.head}>
                <Text variant="bodyStrong" style={styles.flex} numberOfLines={2}>
                  {rowTitle(item, t)}
                </Text>
                <Badge label={t(`business.inbox.buckets.${item.bucket}`)} tone={BUCKET_TONE[item.bucket]} />
              </View>
              <Text variant="caption" tone="muted" numberOfLines={2}>
                {[
                  t(`business.inbox.kinds.${item.kind}`),
                  item.reference,
                  item.amount !== undefined ? formatAmount(item.amount) : null,
                  item.kind === 'INVOICE' ? null : relativeTime(item.createdAt, t),
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </Text>
              {item.deadline ? (
                <Text variant="caption">
                  {t(item.kind === 'INVOICE' ? 'business.inbox.dueDate' : 'business.inbox.deadline', { date: formatDate(item.deadline, locale, item.kind !== 'INVOICE') })}
                </Text>
              ) : null}
              {item.action ? (
                <Text variant="label" tone="electric">
                  {t('business.inbox.needed', { action: t(`business.inbox.actions.${item.action}`) })}
                </Text>
              ) : null}
            </Card>
          )}
        />
      )}
    </>
  );
}

const styles = StyleSheet.create({
  top: { padding: 16, gap: 10 },
  chips: { gap: 8 },
  header: { gap: 12, paddingBottom: 4 },
  fullList: { alignSelf: 'flex-start' },
  list: { padding: 16, paddingTop: 0, gap: 12, flexGrow: 1 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  flex: { flex: 1 },
});
