/** OWNER: agent "PROVIDERS". Reviews of my profile (GET /provider/reviews). */

import { FlatList, StyleSheet, View } from 'react-native';
import { Stack } from 'expo-router';
import { Card, EmptyState, ErrorState, ListSkeleton, Screen, Stars, Text, formatDate, servicesApi, usePagedList, useI18n, useTheme } from '@montra/core';
import { signedInOnly } from '../../src/components/signedInOnly';

function ProviderReviewsScreen() {
  const { t, locale } = useI18n();
  const theme = useTheme();
  const list = usePagedList((page, signal) => servicesApi.myReviews({ page, limit: 20 }, signal), []);
  return (
    <Screen padded={false}>
      <Stack.Screen options={{ title: t('provider.screens.reviews') }} />
      {list.error && !list.items.length ? (
        <ErrorState error={list.error} onRetry={list.reload} />
      ) : (
        <FlatList
          data={list.items}
          keyExtractor={(r) => r.id}
          contentContainerStyle={{ padding: theme.spacing.lg, gap: theme.spacing.sm }}
          renderItem={({ item }) => (
            <Card>
              <View style={styles.gap}>
                <View style={styles.row}>
                  <Stars rating={item.rating} size={14} />
                  <Text variant="small" tone="muted">
                    {formatDate(item.createdAt, locale)}
                  </Text>
                </View>
                {item.comment ? <Text>{item.comment}</Text> : null}
              </View>
            </Card>
          )}
          ListEmptyComponent={list.loading ? <ListSkeleton /> : <EmptyState icon="star-outline" title={t('provider.profile.noReviews')} />}
          onEndReached={() => void list.loadMore()}
          refreshing={list.refreshing}
          onRefresh={() => void list.refresh()}
        />
      )}
    </Screen>
  );
}

export default signedInOnly('provider.screens.reviews', ProviderReviewsScreen);

const styles = StyleSheet.create({ gap: { gap: 6 }, row: { flexDirection: 'row', alignItems: 'center', gap: 8 } });
