/**
 * Saved items («المفضلة», backend/src/favorites). Signed-in only; items come
 * priced like the catalogue (pro price for verified pros). Removing is from
 * the heart on each card.
 */

import { useEffect } from 'react';
import { FlatList, StyleSheet, View } from 'react-native';
import { router, Stack } from 'expo-router';
import { EmptyState, ErrorState, Loading, Screen, storeApi, useApi, useI18n, useSession } from '@montra/core';
import { SignInPrompt } from '../../src/components/SignInPrompt';
import { ItemCard, ITEM_CARD_HEIGHT } from '../../src/features/store/components/ItemCard';
import { useFavorites } from '../../src/features/store/favorites/favoritesStore';

export default function ShopFavoritesScreen() {
  const { t } = useI18n();
  const userId = useSession((s) => s.user?.id ?? null);
  const { data, error, loading, refreshing, refresh, reload, setData } = useApi((signal) => storeApi.listFavorites(signal), [userId], {
    enabled: !!userId,
  });

  // Keep every heart in the app in step with this list.
  useEffect(() => {
    if (userId && data) useFavorites.getState().setFromList(userId, data);
  }, [userId, data]);

  const header = <Stack.Screen options={{ title: t('store.favorites.title') }} />;
  if (!userId) {
    return (
      <Screen padded={false}>
        {header}
        <SignInPrompt context="favorites" />
      </Screen>
    );
  }
  if (loading) {
    return (
      <Screen padded={false}>
        {header}
        <Loading />
      </Screen>
    );
  }
  if (error) {
    return (
      <Screen padded={false}>
        {header}
        <ErrorState error={error} onRetry={reload} />
      </Screen>
    );
  }

  return (
    <Screen padded={false}>
      {header}
      <FlatList
        data={data ?? []}
        numColumns={2}
        keyExtractor={(r: storeApi.FavoriteRow) => r.id}
        columnWrapperStyle={styles.columns}
        contentContainerStyle={styles.list}
        refreshing={refreshing}
        onRefresh={refresh}
        ListEmptyComponent={
          <EmptyState
            icon="heart-outline"
            title={t('store.favorites.emptyTitle')}
            message={t('store.favorites.emptyHint')}
            action={{ label: t('store.cart.browse'), onPress: () => router.push('/shop/search'), icon: 'search' }}
          />
        }
        renderItem={({ item: row }: { item: storeApi.FavoriteRow }) => (
          <View style={styles.cell}>
            <ItemCard
              item={row.item}
              onFavorite={(saved) => {
                if (!saved) setData((rows) => (rows ?? []).filter((r) => r.id !== row.id));
              }}
            />
          </View>
        )}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  list: { padding: 12, gap: 12, flexGrow: 1 },
  columns: { gap: 12 },
  cell: { flex: 1, height: ITEM_CARD_HEIGHT },
});
