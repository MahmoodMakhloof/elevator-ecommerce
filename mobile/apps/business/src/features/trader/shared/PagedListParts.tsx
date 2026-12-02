/**
 * Footer and first-load placeholder for the server-paged trader lists
 * (orders, products, returns — core useServerPagedList).
 */

import { View } from 'react-native';
import { Button, Loading, Text, errorMessage, useI18n, useTheme } from '@montra/core';

/** Spinner while the next page loads; a retry when it failed (the list stays). */
export function ListFooter({ loadingMore, moreError, onRetry }: { loadingMore: boolean; moreError: unknown; onRetry: () => void }) {
  const { t } = useI18n();
  const theme = useTheme();
  if (loadingMore) return <Loading inline />;
  if (!moreError) return null;
  return (
    <View style={{ alignItems: 'center', gap: theme.spacing.sm, paddingVertical: theme.spacing.md }} accessibilityLiveRegion="polite">
      <Text variant="caption" tone="muted" style={{ textAlign: 'center' }}>
        {`${t('trader.common.loadMoreFailed')} ${errorMessage(moreError, t)}`}
      </Text>
      <Button label={t('common.retry')} size="sm" variant="outline" icon="refresh" onPress={onRetry} />
    </View>
  );
}

/** Grey placeholder cards shaped like list rows while the first page of a query loads. */
export function ListSkeleton({ rows = 5 }: { rows?: number }) {
  const { t } = useI18n();
  const theme = useTheme();
  const bar = (width: `${number}%`, height = 12) => (
    <View style={{ width, height, borderRadius: theme.radius.sm, backgroundColor: theme.colors.muted }} />
  );
  return (
    <View style={{ gap: theme.spacing.md }} accessibilityRole="progressbar" accessibilityLabel={t('common.a11y.loading')}>
      {Array.from({ length: rows }, (_, i) => (
        <View
          key={i}
          style={{
            gap: 10,
            padding: theme.spacing.md,
            borderRadius: theme.radius.lg,
            borderWidth: 1,
            borderColor: theme.colors.border,
            backgroundColor: theme.colors.card,
          }}
        >
          {bar('55%', 16)}
          {bar('80%')}
          {bar('35%')}
        </View>
      ))}
    </View>
  );
}
