/**
 * OWNER: agent "USED-MARKET". «مطلوب»: ads that fit my listings/categories
 * (sellers), all open ads, and my own ads (buyers).
 */
import { useState } from 'react';
import { FlatList, StyleSheet, View } from 'react-native';
import { Stack, router, useLocalSearchParams, type Href } from 'expo-router';
import { Button, EmptyState, ErrorState, ListSkeleton, Screen, SegmentedTabs, Text, useI18n, usePagedList, usedApi } from '@montra/core';
import { WantedCard, useSignedInUser } from '../../../src/features/used/kit';
import { GuestGate } from '../../../src/components/GuestGate';

type Tab = 'matching' | 'all' | 'mine';

export default function WantedListScreen() {
  const { t } = useI18n();
  const user = useSignedInUser();
  // ?tab= from the used-market home: «مطلوب» on the buy side opens «طلباتي», «طلبات المشترين» on the sell side «تناسب قطعي».
  const params = useLocalSearchParams<{ tab?: string }>();
  const [tab, setTab] = useState<Tab>(params.tab === 'mine' || params.tab === 'all' ? params.tab : 'matching');
  const list = usePagedList(
    (page, signal) => (tab === 'mine' ? usedApi.wantedMine({ page, limit: 20 }, signal) : usedApi.wantedBrowse({ matching: tab === 'matching', page, limit: 20 }, signal)),
    [tab, user?.id],
    { enabled: !!user },
  );
  if (!user) return <GuestGate title={t('used.wanted.title')} />;
  return (
    <Screen
      padded={false}
      edges={['bottom']}
      footer={<Button label={t('used.wanted.new')} icon="megaphone-outline" fullWidth onPress={() => router.push('/used/wanted/new' as Href)} />}
    >
      <Stack.Screen options={{ title: t('used.wanted.title') }} />
      <FlatList
        contentContainerStyle={styles.list}
        data={list.items}
        keyExtractor={(x) => x.id}
        refreshing={list.refreshing}
        onRefresh={list.refresh}
        onEndReached={() => void list.loadMore()}
        ListHeaderComponent={
          <View style={styles.gap}>
            <Text variant="caption" tone="muted">{t('used.wanted.intro')}</Text>
            <SegmentedTabs<Tab>
              options={[
                { key: 'matching', label: t('used.wanted.tabMatching') },
                { key: 'all', label: t('used.wanted.tabAll') },
                { key: 'mine', label: t('used.wanted.tabMine') },
              ]}
              value={tab}
              onChange={setTab}
            />
          </View>
        }
        ListEmptyComponent={
          list.loading ? <ListSkeleton /> : list.error ? <ErrorState error={list.error} onRetry={list.reload} /> : <EmptyState icon="megaphone-outline" title={tab === 'mine' ? t('used.wanted.emptyMine') : t('used.wanted.empty')} />
        }
        renderItem={({ item }) => <WantedCard w={item} />}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  list: { padding: 16, gap: 12 },
  gap: { gap: 12 },
});
