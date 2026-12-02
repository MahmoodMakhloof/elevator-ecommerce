/**
 * OWNER: agent "USED-MARKET". «مطلوب»: ads that fit my listings/categories
 * (sellers), all open ads, and my own ads (buyers).
 */
import { useState } from 'react';
import { FlatList, StyleSheet, View } from 'react-native';
import { Stack, router, type Href } from 'expo-router';
import { Button, EmptyState, ErrorState, Loading, SegmentedTabs, Text, useI18n, usePagedList, usedApi } from '@montra/core';
import { WantedCard, useSignedInUser } from '../../../src/features/used/kit';

type Tab = 'matching' | 'all' | 'mine';

export default function WantedListScreen() {
  const { t } = useI18n();
  const user = useSignedInUser();
  const [tab, setTab] = useState<Tab>('matching');
  const list = usePagedList(
    (page, signal) => (tab === 'mine' ? usedApi.wantedMine({ page, limit: 20 }, signal) : usedApi.wantedBrowse({ matching: tab === 'matching', page, limit: 20 }, signal)),
    [tab, user?.id],
    { enabled: !!user },
  );
  if (!user) return <Loading />;
  return (
    <>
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
            <Button label={t('used.wanted.new')} icon="add" onPress={() => router.push('/used/wanted/new' as Href)} />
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
          list.loading ? <Loading /> : list.error ? <ErrorState error={list.error} onRetry={list.reload} /> : <EmptyState icon="search-outline" title={tab === 'mine' ? t('used.wanted.emptyMine') : t('used.wanted.empty')} />
        }
        renderItem={({ item }) => <WantedCard w={item} />}
      />
    </>
  );
}

const styles = StyleSheet.create({
  list: { padding: 16, gap: 12 },
  gap: { gap: 8 },
});
