/**
 * OWNER: agent "USED-MARKET". A seller's public page: badge, rating, live
 * listings and reviews (never contact data: contact goes through a listing).
 */
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Stack, useLocalSearchParams } from 'expo-router';
import { Button, Card, EmptyState, ErrorState, Loading, Screen, SectionHeader, Stars, Text, TrustCard, formatDate, useApi, useI18n, usedApi } from '@montra/core';
import { ListingCard, ReportSheet, SellerLine, type ReportTarget } from '../../../src/features/used/kit';
import { useUsedGate } from '../../../src/features/used/gate';

export default function UsedSellerScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t, locale } = useI18n();
  const gate = useUsedGate();
  const [report, setReport] = useState<ReportTarget | null>(null);
  const { data, error, loading, refreshing, refresh, reload } = useApi((signal) => usedApi.sellerPage(String(id), signal), [id]);
  if (loading && !data) return <Loading />;
  if (error && !data) return <ErrorState error={error} onRetry={reload} />;
  if (!data) return null;
  return (
    <Screen scroll refreshing={refreshing} onRefresh={refresh}>
      <Stack.Screen options={{ title: data.seller.name }} />
      <Card>
        <View style={styles.gap}>
          <SellerLine seller={data.seller} />
          <Text variant="caption" tone="muted">{t('used.seller.memberSince', { date: formatDate(data.seller.memberSince, locale) })}</Text>
          <Button label={t('used.report.seller')} size="sm" variant="ghost" icon="flag-outline" onPress={() => gate() && setReport({ targetType: 'SELLER', sellerUserId: data.seller.userId })} />
        </View>
      </Card>
      <TrustCard target={{ by: 'user', id: data.seller.userId }} />
      <SectionHeader title={t('used.seller.listings')} />
      <View style={styles.gap}>
        {data.listings.length ? data.listings.map((l) => <ListingCard key={l.id} item={l} />) : <EmptyState icon="pricetag-outline" title={t('used.hub.empty')} />}
      </View>
      <SectionHeader title={t('used.seller.reviews')} />
      <View style={styles.gap}>
        {data.reviews.length ? (
          data.reviews.map((r) => (
            <Card key={r.id}>
              <Stars rating={r.rating} />
              {r.comment ? <Text>{r.comment}</Text> : null}
              <Text variant="caption" tone="muted">{[r.author, formatDate(r.createdAt, locale)].filter(Boolean).join(' · ')}</Text>
            </Card>
          ))
        ) : (
          <Text tone="muted">{t('used.seller.noReviews')}</Text>
        )}
      </View>
      <ReportSheet target={report} onClose={() => setReport(null)} />
    </Screen>
  );
}

const styles = StyleSheet.create({ gap: { gap: 10, marginVertical: 8 } });
