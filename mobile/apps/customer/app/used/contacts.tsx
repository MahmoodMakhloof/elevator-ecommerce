/**
 * OWNER: agent "USED-MARKET". Sellers I contacted («تواصل» on a listing or a
 * wanted-ad reply), with the rating action once it opens (24 h after contact).
 * Target of the «قيّم البائع» push (data.screen used-contacts), and of «هل اشتريت
 * هذا الإعلان؟» (deal confirmation card per contact).
 */
import { useState } from 'react';
import { FlatList, StyleSheet, View } from 'react-native';
import { Stack, router, type Href } from 'expo-router';
import { Button, Card, EmptyState, ErrorState, ListSkeleton, Stars, Text, formatDate, useI18n, usePagedList, usedApi } from '@montra/core';
import { RateSheet, SellerLine, UsedDealCard, UsedPrice, useSignedInUser } from '../../src/features/used/kit';
import { GuestGate } from '../../src/components/GuestGate';

export default function UsedContactsScreen() {
  const { t, locale } = useI18n();
  const user = useSignedInUser();
  const [rateId, setRateId] = useState<string | null>(null);
  const list = usePagedList((page, signal) => usedApi.contacts({ page, limit: 20 }, signal), [user?.id], { enabled: !!user });
  if (!user) return <GuestGate title={t('used.contacts.title')} />;
  if (list.loading && !list.items.length) return <ListSkeleton />;
  if (list.error && !list.items.length) return <ErrorState error={list.error} onRetry={list.reload} />;
  return (
    <>
      <Stack.Screen options={{ title: t('used.contacts.title') }} />
      <FlatList
        contentContainerStyle={styles.list}
        data={list.items}
        keyExtractor={(x) => x.id}
        refreshing={list.refreshing}
        onRefresh={list.refresh}
        onEndReached={() => void list.loadMore()}
        ListEmptyComponent={<EmptyState icon="chatbubbles-outline" title={t('used.contacts.empty')} message={t('used.contacts.emptyHint')} />}
        renderItem={({ item }) => {
          const open = new Date(item.rateableAt).getTime() <= Date.now();
          return (
            <Card
              onPress={item.listing ? () => router.push({ pathname: '/used/[id]', params: { id: item.listing!.id } } as Href) : undefined}
              accessibilityLabel={item.listing?.title ?? t('used.contacts.fromWanted')}
            >
              <View style={styles.gap}>
                <Text variant="bodyStrong">{item.listing?.title ?? t('used.contacts.fromWanted')}</Text>
                {item.listing ? <UsedPrice item={item.listing} /> : null}
                <SellerLine seller={item.seller} />
                <Text variant="caption" tone="muted">{formatDate(item.createdAt, locale)}</Text>
                {/* «هل اشتريت هذا الإعلان؟» (deal confirmation) */}
                <UsedDealCard row={item} onDone={() => void list.refresh()} />
                {item.review ? (
                  <Stars rating={item.review.rating} />
                ) : open ? (
                  <Button label={t('used.listing.rate')} size="sm" icon="star-outline" onPress={() => setRateId(item.id)} />
                ) : (
                  <Text variant="caption" tone="muted">{t('used.listing.rateAfter', { date: formatDate(item.rateableAt, locale, true) })}</Text>
                )}
              </View>
            </Card>
          );
        }}
      />
      <RateSheet revealId={rateId} onClose={() => setRateId(null)} onDone={() => { setRateId(null); void list.refresh(); }} />
    </>
  );
}

const styles = StyleSheet.create({ list: { padding: 16, gap: 12 }, gap: { gap: 6 } });
