/**
 * OWNER: agent "PROVIDERS". «طلبات الشغل وعروضي» (moved from the business
 * app's «خدمات» mode): the provider inbox (GET /provider/jobs) with tabs
 * new / offered (= my offers) / closed / history on the first screen. The other
 * pages of the provider area are one strip of links above it (the account tab
 * lists them too: src/features/account/workLinks.ts), then the monthly quota
 * banner in paid phases. Unverified users see the verification card instead
 * (ProviderGate). Polls the live tabs every 30 s.
 */

import { useCallback, useState } from 'react';
import { FlatList, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Stack, router, useFocusEffect } from 'expo-router';
import {
  DetailSkeleton,
  EmptyState,
  ErrorState,
  Icon,
  ListSkeleton,
  Screen,
  SegmentedTabs,
  Text,
  servicesApi,
  useApi,
  useSession,
  usePagedList,
  usePolling,
  useJobEvents,
  useI18n,
  useTheme,
} from '@montra/core';
import { workLinks } from '../../src/features/account/workLinks';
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
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.links} contentContainerStyle={styles.linksRow}>
              {workLinks(t, isCompany).map((l) => (
                <Pressable
                  key={l.key}
                  onPress={() => router.push(l.href)}
                  accessibilityRole="link"
                  style={({ pressed }) => [styles.link, { backgroundColor: pressed ? theme.colors.background : theme.colors.card, borderColor: theme.colors.border }]}
                >
                  <Icon name={l.icon} size={18} color={theme.colors.actionText} />
                  <Text variant="label" style={styles.linkText}>
                    {l.title}
                  </Text>
                </Pressable>
              ))}
            </ScrollView>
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

const styles = StyleSheet.create({
  // Edge to edge: the strip scrolls under the page's side padding.
  links: { marginHorizontal: -16 },
  linksRow: { gap: 8, paddingHorizontal: 16 },
  link: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44, paddingHorizontal: 12, borderRadius: 12, borderWidth: 1 },
  linkText: { fontSize: 13, fontWeight: '500' },
});
