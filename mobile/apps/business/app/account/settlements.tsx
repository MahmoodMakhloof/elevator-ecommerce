/**
 * OWNER: agent "business-factory-shared" — Statement (ledger lines) and dues invoices.
 *
 * "Settlements" for a Montra business are the statement and the dues invoices: the
 * old /traders/me/settlements history is deprecated and always empty server-side.
 * The statement is paged (20 lines) so weak networks never fetch the whole ledger.
 */

import { useCallback, useEffect, useState } from 'react';
import { FlatList, StyleSheet, View } from 'react-native';
import { Stack, router, type Href } from 'expo-router';
import { Button, cabinApi, Divider, EmptyState, Screen, ScreenState, SegmentedTabs, toast, useApi, useI18n, useTheme } from '@montra/core';
import { useBusinessIsFactory } from '../../src/lib/teamRole';
import { InvoiceRow } from '../../src/features/shared/InvoiceRow';
import { StatementEntryRow } from '../../src/features/shared/StatementEntryRow';

type Tab = 'statement' | 'invoices';
const PAGE_SIZE = 20;

export default function AccountSettlementsScreen() {
  const { t } = useI18n();
  const [tab, setTab] = useState<Tab>('statement');
  return (
    <Screen padded={false}>
      <Stack.Screen options={{ title: t('shared.screens.settlements') }} />
      <View style={styles.tabs}>
        <SegmentedTabs<Tab>
          value={tab}
          onChange={setTab}
          options={[
            { key: 'statement', label: t('shared.statement.tabStatement') },
            { key: 'invoices', label: t('shared.statement.tabInvoices') },
          ]}
        />
      </View>
      {tab === 'statement' ? <StatementList /> : <InvoiceList onShowStatement={() => setTab('statement')} />}
    </Screen>
  );
}

function StatementList() {
  const { t } = useI18n();
  const theme = useTheme();
  const isFactory = useBusinessIsFactory();
  const first = useApi((signal) => cabinApi.getStatement(1, PAGE_SIZE, signal), []);
  const [extra, setExtra] = useState<cabinApi.StatementEntry[]>([]);
  const [page, setPage] = useState(1);
  const [loadingMore, setLoadingMore] = useState(false);

  // A refresh of page 1 restarts paging so lines are never duplicated.
  useEffect(() => {
    setExtra([]);
    setPage(1);
  }, [first.data]);

  const totalPages = first.data?.totalPages ?? 1;
  const entries = [...(first.data?.entries ?? []), ...extra];

  const loadMore = useCallback(async () => {
    if (loadingMore || page >= totalPages) return;
    setLoadingMore(true);
    try {
      const next = await cabinApi.getStatement(page + 1, PAGE_SIZE);
      setExtra((prev) => [...prev, ...next.entries]);
      setPage(page + 1);
    } catch {
      toast.error(t('shared.statement.loadMoreError'));
    } finally {
      setLoadingMore(false);
    }
  }, [loadingMore, page, totalPages, t]);

  return (
    <ScreenState loading={first.loading} error={first.data ? null : first.error} onRetry={first.reload}>
    <FlatList
      data={entries}
      keyExtractor={(e: cabinApi.StatementEntry) => e.id}
      renderItem={({ item }: { item: cabinApi.StatementEntry }) => <StatementEntryRow entry={item} isFactory={isFactory} />}
      ItemSeparatorComponent={Divider}
      contentContainerStyle={[styles.list, { padding: theme.spacing.lg }]}
      refreshing={first.refreshing}
      onRefresh={first.refresh}
      onEndReachedThreshold={0.4}
      onEndReached={() => void loadMore()}
      ListEmptyComponent={
        <EmptyState
          icon="receipt-outline"
          title={t('shared.statement.empty')}
          message={t('shared.statement.emptyHint')}
          action={{ label: t('shared.statement.emptyAction'), onPress: () => router.push((isFactory ? '/factory/cabin-orders' : '/trader/orders') as Href), icon: 'list-outline' }}
        />
      }
      ListFooterComponent={
        page < totalPages ? (
          <Button label={t('shared.statement.loadMore')} variant="ghost" loading={loadingMore} onPress={() => void loadMore()} />
        ) : null
      }
    />
    </ScreenState>
  );
}

function InvoiceList({ onShowStatement }: { onShowStatement: () => void }) {
  const { t } = useI18n();
  const theme = useTheme();
  const { data, error, loading, refreshing, refresh, reload } = useApi((signal) => cabinApi.listInvoices(undefined, signal), []);

  return (
    <ScreenState loading={loading} error={data ? null : error} onRetry={reload}>
    <FlatList
      data={data ?? []}
      keyExtractor={(i: cabinApi.InvoiceSummary) => i.id}
      renderItem={({ item }: { item: cabinApi.InvoiceSummary }) => (
        <InvoiceRow id={item.id} number={item.number || item.invoiceNumber} amount={item.amount} status={item.status} dueDate={item.dueDate} />
      )}
      ItemSeparatorComponent={Divider}
      contentContainerStyle={[styles.list, { padding: theme.spacing.lg }]}
      refreshing={refreshing}
      onRefresh={refresh}
      ListEmptyComponent={
        <EmptyState
          icon="document-text-outline"
          title={t('shared.invoices.empty')}
          message={t('shared.invoices.emptyHint')}
          action={{ label: t('shared.invoices.emptyAction'), onPress: onShowStatement, variant: 'outline', icon: 'receipt-outline' }}
        />
      }
    />
    </ScreenState>
  );
}

const styles = StyleSheet.create({
  tabs: { paddingHorizontal: 16, paddingTop: 12 },
  list: { flexGrow: 1 },
});
