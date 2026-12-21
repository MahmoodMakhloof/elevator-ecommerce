/**
 * OWNER: agent "PROVIDERS". «حسابي كمقدّم خدمة» home (moved from the business
 * app's «خدمات» mode): the provider inbox (GET /provider/jobs) with tabs
 * new / offered (= my offers) / closed / history, shortcuts to profile,
 * contracts, tenders, subscription, reviews and notifications, the monthly
 * quota banner in paid phases. Unverified users see the verification status
 * and the way to apply instead (ProviderGate). Polls the live tabs every 30 s.
 */

import { useCallback, useState } from 'react';
import { FlatList, View } from 'react-native';
import { Stack, router, useFocusEffect } from 'expo-router';
import {
  Card,
  Divider,
  EmptyState,
  ErrorState,
  ListItem,
  DetailSkeleton, ListSkeleton, Screen,
  SegmentedTabs,
  servicesApi,
  useApi,
  useSession,
  usePagedList,
  usePolling,
  useJobEvents,
  useI18n,
  useTheme,
} from '@montra/core';
import { SignInPrompt } from '../../src/components/SignInPrompt';
import { JobRow } from '../../src/features/provider/JobRow';
import { ModerationBanner, ProviderSetup } from '../../src/features/provider/ProviderGate';
import { QuotaBanner } from '../../src/features/provider/QuotaBanner';
import { InstantInbox } from '../../src/features/provider/InstantInbox';

const TABS: servicesApi.ProviderInboxTab[] = ['new', 'offered', 'closed', 'history'];

export default function ProviderJobsScreen() {
  const { t } = useI18n();
  const theme = useTheme();
  const signedIn = useSession((s) => s.status === 'signedIn');
  // Maintenance contracts are a company product (owner, 2026-12-21).
  const isCompany = useSession((s) => s.user?.proType === 'COMPANY');
  const [tab, setTab] = useState<servicesApi.ProviderInboxTab>('new');
  const [focused, setFocused] = useState(true);
  const me = useApi((signal) => servicesApi.myProvider(signal), [], { enabled: signedIn });
  const hasProfile = !!me.data?.profile;
  const list = usePagedList((page, signal) => servicesApi.providerInbox({ tab, page, limit: 20 }, signal), [tab, hasProfile], { enabled: signedIn && hasProfile });

  const refreshMe = me.refresh;
  useFocusEffect(
    useCallback(() => {
      setFocused(true);
      void refreshMe();
      return () => setFocused(false);
    }, [refreshMe]),
  );
  const inboxTab = focused && hasProfile && (tab === 'new' || tab === 'offered');
  useJobEvents(inboxTab, list.silentRefresh);
  usePolling(list.silentRefresh, 30_000, inboxTab);

  const header = <Stack.Screen options={{ title: t('provider.screens.home') }} />;
  if (!signedIn) {
    return (
      <Screen>
        {header}
        <SignInPrompt title={t('provider.hub.title')} message={t('provider.hub.intro')} />
      </Screen>
    );
  }
  if (me.loading && !me.data) return <DetailSkeleton />;
  if (me.error && !me.data) return <ErrorState error={me.error} onRetry={me.reload} />;
  if (me.data && !me.data.profile) {
    return (
      <Screen scroll>
        {header}
        <ProviderSetup me={me.data} />
      </Screen>
    );
  }

  return (
    <Screen padded={false}>
      {header}
      <FlatList
        data={list.items}
        keyExtractor={(j) => j.id}
        contentContainerStyle={{ padding: theme.spacing.lg, gap: theme.spacing.sm }}
        ListHeaderComponent={
          <View style={{ gap: theme.spacing.md, marginBottom: theme.spacing.sm }}>
            {me.data ? <ModerationBanner me={me.data} /> : null}
            <InstantInbox enabled={hasProfile} focused={focused} />
            <Card padded={false}>
              <ListItem leading="person-circle-outline" title={t('provider.hub.profile')} chevron onPress={() => router.push('/provider/profile')} />
              <Divider />
              <ListItem leading="images-outline" title={t('provider.hub.works')} subtitle={t('provider.hub.worksHint')} chevron onPress={() => router.push('/provider/works')} />
              <Divider />
              {isCompany ? (
                <>
                  <ListItem leading="document-text-outline" title={t('provider.hub.contracts')} chevron onPress={() => router.push('/provider/contracts')} />
                  <Divider />
                </>
              ) : null}
              <ListItem leading="hammer-outline" title={t('provider.hub.tenders')} subtitle={t('provider.hub.tendersHint')} chevron onPress={() => router.push('/provider/tenders')} />
              <Divider />
              <ListItem leading="star-outline" title={t('provider.profile.reviews')} chevron onPress={() => router.push('/provider/reviews')} />
              <Divider />
              <ListItem leading="cash-outline" title={t('provider.hub.earnings')} chevron onPress={() => router.push('/provider/earnings')} />
              <Divider />
              <ListItem leading="card-outline" title={t('provider.profile.subscription')} chevron onPress={() => router.push('/provider/subscription')} />
              <Divider />
              <ListItem leading="notifications-outline" title={t('provider.hub.notifications')} chevron onPress={() => router.push('/inbox')} />
            </Card>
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
            <ListSkeleton rows={3} />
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
