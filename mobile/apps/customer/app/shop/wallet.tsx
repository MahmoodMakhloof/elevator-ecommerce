/**
 * OWNER: agent "customer-store" — Wallet balance, top-up, history.
 *
 * The wallet receives refunds, cashback and compensation, and bank/InstaPay
 * top-ups confirmed by finance (it is not a checkout payment method on the
 * backend). A negative balance blocks new orders, so it is called out.
 * Transactions page 20 at a time (`{ data, total, page, pageSize }`).
 * v10: «سحب الرصيد» (WithdrawSheet → POST /wallet/withdrawals) and the
 * «السحوبات» tab (GET /wallet/withdrawals); one pending request at a time.
 * `?tab=withdrawals` (withdrawal notice) opens that tab.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, FlatList, RefreshControl, StyleSheet, View } from 'react-native';
import { Stack, useLocalSearchParams } from 'expo-router';
import {
  apiErrorMessage,
  Button,
  Card,
  EmptyState,
  ErrorState,
  Loading,
  Screen,
  SegmentedTabs,
  storeApi,
  Text,
  toast,
  useApi,
  useI18n,
  useSession,
  useTheme,
} from '@montra/core';
import { SignInPrompt } from '../../src/components/SignInPrompt';
import { ListSkeleton } from '../../src/features/store/components/Skeleton';
import { useMoney } from '../../src/features/store/lib/format';
import { TopupRow, TransactionRow, TX_ROW_HEIGHT } from '../../src/features/store/wallet/rows';
import { TopupSheet } from '../../src/features/store/wallet/TopupSheet';
import { WithdrawSheet } from '../../src/features/store/wallet/WithdrawSheet';
import { WithdrawalRow } from '../../src/features/store/wallet/WithdrawalRow';

type Tab = 'history' | 'topups' | 'withdrawals';

export default function ShopWalletScreen() {
  const { t } = useI18n();
  const theme = useTheme();
  const money = useMoney();
  const signedIn = useSession((s) => s.status === 'signedIn');
  const summary = useApi((signal) => storeApi.wallet(signal), [signedIn], { enabled: signedIn });
  const topups = useApi((signal) => storeApi.walletTopups(signal), [signedIn], { enabled: signedIn });
  const withdrawals = useApi((signal) => storeApi.myWithdrawals(signal), [signedIn], { enabled: signedIn });
  const params = useLocalSearchParams<{ tab?: string }>();
  const [tab, setTab] = useState<Tab>(params.tab === 'withdrawals' ? 'withdrawals' : 'history');
  const [withdrawOpen, setWithdrawOpen] = useState(false);
  const [sheet, setSheet] = useState<{ open: boolean; resume: storeApi.WalletTopup | null }>({ open: false, resume: null });

  // Transactions: manual paging (different page shape from the catalogue).
  const [txs, setTxs] = useState<storeApi.WalletTransaction[]>([]);
  const [txTotal, setTxTotal] = useState(0);
  const [txPage, setTxPage] = useState(0);
  const [txLoading, setTxLoading] = useState(true);
  const [txError, setTxError] = useState<unknown>(null);
  const loadingRef = useRef(false);

  const loadTx = useCallback(async (page: number) => {
    if (loadingRef.current) return;
    loadingRef.current = true;
    setTxLoading(true);
    setTxError(null);
    try {
      const res = await storeApi.walletTransactions(page);
      setTxs((prev) => (page === 1 ? res.data : [...prev, ...res.data.filter((x) => !prev.some((p) => p.id === x.id))]));
      setTxTotal(res.total);
      setTxPage(page);
    } catch (err) {
      setTxError(err);
    } finally {
      loadingRef.current = false;
      setTxLoading(false);
    }
  }, []);

  useEffect(() => {
    if (signedIn) void loadTx(1);
  }, [signedIn, loadTx]);

  const refreshAll = () => {
    void summary.refresh();
    void topups.refresh();
    void withdrawals.refresh();
    loadingRef.current = false;
    void loadTx(1);
  };

  if (!signedIn) {
    return (
      <Screen padded={false}>
        <Stack.Screen options={{ title: t('store.screens.wallet') }} />
        <SignInPrompt context="wallet" />
      </Screen>
    );
  }
  if (summary.loading) {
    return (
      <Screen padded={false}>
        <Stack.Screen options={{ title: t('store.screens.wallet') }} />
        <Loading />
      </Screen>
    );
  }
  if (summary.error || !summary.data) {
    return (
      <Screen padded={false}>
        <Stack.Screen options={{ title: t('store.screens.wallet') }} />
        <ErrorState error={summary.error} onRetry={summary.reload} />
      </Screen>
    );
  }

  const w = summary.data;
  const currency = w.currency || storeApi.STORE_CURRENCY;
  const balance = Number(w.balance) || 0;
  const pendingWithdrawal = (withdrawals.data ?? []).find((x) => x.status === 'PENDING') ?? null;

  const cancelTopup = (tp: storeApi.WalletTopup) =>
    Alert.alert(t('store.wallet.cancelTopupTitle'), money(tp.amount, currency), [
      { text: t('common.no'), style: 'cancel' },
      {
        text: t('store.wallet.cancelTopup'),
        style: 'destructive',
        onPress: async () => {
          try {
            await storeApi.cancelTopup(tp.id);
            void topups.refresh();
          } catch (err) {
            toast.error(apiErrorMessage(err, t('common.errors.generic')));
          }
        },
      },
    ]);

  const header = (
    <View style={styles.header}>
      <Card style={[styles.balance, { backgroundColor: theme.colors.primary, borderColor: theme.colors.primary }]}>
        <Text variant="label" tone="inverse">
          {t('store.wallet.balance')}
        </Text>
        <Text variant="title" tone="inverse" accessibilityRole="header">
          {money(w.balance, currency)}
        </Text>
        <View style={styles.actions}>
          <Button label={t('store.wallet.topup')} variant="electric" icon="add-circle-outline" onPress={() => setSheet({ open: true, resume: null })} style={styles.flex} />
          {balance > 0 && !pendingWithdrawal ? (
            <Button label={t('buyer.withdraw.cta')} variant="outline" icon="arrow-up-circle" onPress={() => setWithdrawOpen(true)} style={styles.flex} />
          ) : null}
        </View>
        {pendingWithdrawal ? (
          <Text variant="caption" tone="inverse">
            {t('buyer.withdraw.pendingNote', { amount: money(pendingWithdrawal.amount, pendingWithdrawal.currency) })}
          </Text>
        ) : null}
      </Card>
      {w.isInDebt ? (
        <Card style={{ backgroundColor: theme.colors.dangerSoft, borderColor: theme.colors.dangerSoft }}>
          <Text variant="label" tone="danger">
            {t('store.wallet.inDebt')}
          </Text>
        </Card>
      ) : null}
      <Text variant="caption">{t('store.wallet.about')}</Text>
      <SegmentedTabs<Tab>
        value={tab}
        onChange={setTab}
        options={[
          { key: 'history', label: t('store.wallet.history') },
          { key: 'topups', label: t('store.wallet.topups'), badge: (topups.data ?? []).filter((x) => x.status === 'PENDING').length || undefined },
          { key: 'withdrawals', label: t('buyer.withdraw.tab'), badge: pendingWithdrawal ? 1 : undefined },
        ]}
      />
    </View>
  );

  const refreshControl = (
    <RefreshControl refreshing={summary.refreshing || topups.refreshing} onRefresh={refreshAll} tintColor={theme.colors.electric} colors={[theme.colors.electric]} />
  );

  return (
    <Screen padded={false}>
      <Stack.Screen options={{ title: t('store.screens.wallet') }} />
      {tab === 'history' ? (
        <FlatList
          data={txs}
          keyExtractor={(x: storeApi.WalletTransaction) => x.id}
          renderItem={({ item, index }: { item: storeApi.WalletTransaction; index: number }) => <TransactionRow tx={item} currency={currency} first={index === 0} last={index === txs.length - 1} />}
          ListHeaderComponent={header}
          ListEmptyComponent={
            txLoading ? <ListSkeleton rows={4} height={56} /> : txError ? <ErrorState error={txError} onRetry={() => void loadTx(1)} /> : <EmptyState icon="wallet-outline" title={t('store.wallet.noHistory')} />
          }
          ListFooterComponent={
            txs.length > 0 && txLoading ? (
              <Loading inline />
            ) : txs.length > 0 && txError ? (
              <Button label={t('common.retry')} variant="ghost" onPress={() => void loadTx(txPage + 1)} />
            ) : null
          }
          onEndReached={() => {
            if (txs.length < txTotal && !txError) void loadTx(txPage + 1);
          }}
          onEndReachedThreshold={0.5}
          refreshControl={refreshControl}
          contentContainerStyle={styles.content}
          // Rows are fixed height, but the header is not: no getItemLayout here.
          initialNumToRender={Math.ceil(800 / TX_ROW_HEIGHT)}
        />
      ) : tab === 'withdrawals' ? (
        <FlatList
          data={withdrawals.data ?? []}
          keyExtractor={(x: storeApi.WalletWithdrawal) => x.id}
          renderItem={({ item, index }: { item: storeApi.WalletWithdrawal; index: number }) => <WithdrawalRow w={item} first={index === 0} last={index === (withdrawals.data?.length ?? 0) - 1} />}
          ListHeaderComponent={header}
          ListEmptyComponent={
            withdrawals.loading ? (
              <ListSkeleton rows={3} />
            ) : withdrawals.error ? (
              <ErrorState error={withdrawals.error} onRetry={withdrawals.reload} />
            ) : (
              <EmptyState icon="arrow-up-circle" title={t('buyer.withdraw.empty')} message={t('buyer.withdraw.emptyHint')} />
            )
          }
          refreshControl={refreshControl}
          contentContainerStyle={styles.content}
        />
      ) : (
        <FlatList
          data={topups.data ?? []}
          keyExtractor={(x: storeApi.WalletTopup) => x.id}
          renderItem={({ item, index }: { item: storeApi.WalletTopup; index: number }) => (
            <TopupRow topup={item} currency={currency} first={index === 0} last={index === (topups.data?.length ?? 0) - 1} onResume={() => setSheet({ open: true, resume: item })} onCancel={() => cancelTopup(item)} />
          )}
          ListHeaderComponent={header}
          ListEmptyComponent={
            topups.loading ? <ListSkeleton rows={3} /> : topups.error ? <ErrorState error={topups.error} onRetry={topups.reload} /> : <EmptyState icon="card-outline" title={t('store.wallet.noTopups')} />
          }
          refreshControl={refreshControl}
          contentContainerStyle={styles.content}
        />
      )}
      <WithdrawSheet
        visible={withdrawOpen}
        onClose={() => setWithdrawOpen(false)}
        balance={balance}
        currency={currency}
        onRequested={() => {
          setTab('withdrawals');
          void withdrawals.refresh();
          void summary.refresh();
          loadingRef.current = false;
          void loadTx(1);
        }}
      />
      <TopupSheet
        visible={sheet.open}
        resume={sheet.resume}
        currency={currency}
        onClose={() => setSheet({ open: false, resume: null })}
        onChanged={() => {
          void topups.refresh();
          void summary.refresh();
        }}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { padding: 16, gap: 12 },
  balance: { gap: 8 },
  actions: { flexDirection: 'row', gap: 8 },
  flex: { flex: 1 },
  content: { flexGrow: 1, paddingBottom: 24 },
});
