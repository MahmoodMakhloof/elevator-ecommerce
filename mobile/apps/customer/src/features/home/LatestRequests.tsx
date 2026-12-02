/**
 * The signed-in user's open requests with their offer counts, right under the
 * camera button: most people open the app to check "did anyone answer?".
 * Hidden when there is nothing open.
 */

import { StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { Button, ListSkeleton, SectionHeader, Text, type PartRequestSummary, useI18n } from '@montra/core';
import { RequestCard } from '../market/RequestCard';

interface Props {
  items: PartRequestSummary[] | undefined;
  loading: boolean;
  error: unknown;
  onRetry: () => void;
}

export function LatestRequests({ items, loading, error, onRetry }: Props) {
  const { t } = useI18n();
  const open = (items ?? []).filter((r) => r.status === 'OPEN').slice(0, 3);

  if (loading) return <ListSkeleton rows={1} />;
  if (error && !items) {
    return (
      <View style={styles.error}>
        <Text variant="caption" tone="danger">
          {t('home.latestFailed')}
        </Text>
        <Button label={t('common.retry')} size="sm" variant="outline" icon="refresh" onPress={onRetry} />
      </View>
    );
  }
  if (!open.length) return null;

  return (
    <View style={styles.gap}>
      <SectionHeader title={t('home.latestTitle')} action={{ label: t('common.seeAll'), onPress: () => router.push('/requests') }} />
      {open.map((r) => (
        <RequestCard key={r.id} item={r} compact onPress={() => router.push({ pathname: '/request/[id]', params: { id: r.id } })} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  gap: { gap: 10 },
  error: { gap: 8, alignItems: 'flex-start' },
});
