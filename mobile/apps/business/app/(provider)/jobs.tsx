/**
 * OWNER: agent "PROVIDERS". Provider inbox (GET /provider/jobs): tabs
 * new / offered / closed / history, the monthly quota banner in paid phases,
 * and the setup screen when the profile does not exist yet. Polls the live
 * tabs every 30 s while focused.
 */

import { useCallback, useState } from 'react';
import { FlatList, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import {
  EmptyState,
  ErrorState,
  Loading,
  Screen,
  SegmentedTabs,
  servicesApi,
  useApi,
  usePagedList,
  usePolling,
  useI18n,
  useTheme,
} from '@montra/core';
import { JobRow } from '../../src/features/provider/JobRow';
import { ModerationBanner, ProviderSetup } from '../../src/features/provider/ProviderGate';
import { QuotaBanner } from '../../src/features/provider/QuotaBanner';

const TABS: servicesApi.ProviderInboxTab[] = ['new', 'offered', 'closed', 'history'];

export default function ProviderJobsScreen() {
  const { t } = useI18n();
  const theme = useTheme();
  const [tab, setTab] = useState<servicesApi.ProviderInboxTab>('new');
  const [focused, setFocused] = useState(true);
  const me = useApi((signal) => servicesApi.myProvider(signal), []);
  const hasProfile = !!me.data?.profile;
  const list = usePagedList((page, signal) => servicesApi.providerInbox({ tab, page, limit: 20 }, signal), [tab, hasProfile], { enabled: hasProfile });

  const refreshMe = me.refresh;
  useFocusEffect(
    useCallback(() => {
      setFocused(true);
      void refreshMe();
      return () => setFocused(false);
    }, [refreshMe]),
  );
  usePolling(list.silentRefresh, 30_000, focused && hasProfile && (tab === 'new' || tab === 'offered'));

  if (me.loading && !me.data) return <Loading />;
  if (me.error && !me.data) return <ErrorState error={me.error} onRetry={me.reload} />;
  if (me.data && !me.data.profile) {
    return (
      <Screen>
        <ProviderSetup me={me.data} />
      </Screen>
    );
  }

  return (
    <Screen padded={false}>
      <FlatList
        data={list.items}
        keyExtractor={(j) => j.id}
        contentContainerStyle={{ padding: theme.spacing.lg, gap: theme.spacing.sm }}
        ListHeaderComponent={
          <View style={{ gap: theme.spacing.md, marginBottom: theme.spacing.sm }}>
            {me.data ? <ModerationBanner me={me.data} /> : null}
            <QuotaBanner plan={me.data?.plan ?? null} />
            <SegmentedTabs options={TABS.map((k) => ({ key: k, label: t(`provider.inbox.tabs.${k}`) }))} value={tab} onChange={setTab} />
          </View>
        }
        renderItem={({ item }) => (
          <JobRow
            job={item}
            onPress={() => {
              list.setItems((prev) => prev.map((j) => (j.id === item.id ? { ...j, seen: true } : j)));
              router.push({ pathname: '/provider/job/[id]', params: { id: item.id } });
            }}
          />
        )}
        ListEmptyComponent={
          list.loading ? (
            <Loading />
          ) : list.error ? (
            <ErrorState error={list.error} onRetry={list.reload} />
          ) : (
            <EmptyState icon="construct-outline" title={t('provider.inbox.empty')} message={tab === 'new' ? t('provider.inbox.emptyNew') : undefined} />
          )
        }
        onEndReached={() => void list.loadMore()}
        onEndReachedThreshold={0.4}
        refreshing={list.refreshing}
        onRefresh={() => {
          void list.refresh();
          void me.refresh();
        }}
      />
    </Screen>
  );
}
