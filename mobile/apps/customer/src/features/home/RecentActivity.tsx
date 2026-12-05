/**
 * «آخر نشاطي» on Home: the three most recently active things the signed-in user
 * asked for, with a link to the full «طلباتي» tab. Hidden when there is nothing yet.
 * The Home screen owns the load (useMyActivity with HOME_ACTIVITY_KINDS) so its
 * pull-to-refresh and focus refresh drive it.
 */

import { StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { Button, ListSkeleton, SectionHeader, Text, useI18n } from '@montra/core';
import { ActivityRow } from '../orders/ActivityRow';
import type { ActivityItem, ActivityKind } from '../orders/activity';

/** Quote requests, store orders, «اطلب فني» jobs and tenders: the everyday ones. */
export const HOME_ACTIVITY_KINDS: readonly ActivityKind[] = ['request', 'order', 'job', 'tender'];
const SHOWN = 3;

interface Props {
  items: ActivityItem[] | undefined;
  loading: boolean;
  error: unknown;
  onRetry: () => void;
}

export function RecentActivity({ items, loading, error, onRetry }: Props) {
  const { t } = useI18n();

  if (loading) return <ListSkeleton rows={1} />;
  if (error && !items) {
    return (
      <View style={styles.error}>
        <Text variant="caption" tone="danger">
          {t('nav.activity.failed')}
        </Text>
        <Button label={t('common.retry')} size="sm" variant="outline" icon="refresh" onPress={onRetry} />
      </View>
    );
  }
  const shown = (items ?? []).slice(0, SHOWN);
  if (!shown.length) return null;

  return (
    <View style={styles.gap}>
      <SectionHeader title={t('nav.activity.title')} action={{ label: t('common.seeAll'), onPress: () => router.push('/requests') }} />
      {shown.map((item) => (
        <ActivityRow key={item.key} item={item} showKind />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  gap: { gap: 10 },
  error: { gap: 8, alignItems: 'flex-start' },
});
