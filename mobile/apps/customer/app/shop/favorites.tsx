/**
 * Saved items («المفضلة», backend/src/favorites). Signed-in only; items come
 * priced like the catalogue (pro price for verified pros). Removing is from
 * the heart on each card.
 */

import { useEffect } from 'react';
import { FlatList, Pressable, StyleSheet, View } from 'react-native';
import { router, Stack } from 'expo-router';
import { EmptyState, ErrorState, Icon, Loading, Screen, storeApi, toast, useApi, useI18n, useSession, useTheme } from '@montra/core';
import { SignInPrompt } from '../../src/components/SignInPrompt';
import { ItemCard, ITEM_CARD_HEIGHT } from '../../src/features/store/components/ItemCard';
import { useFavorites } from '../../src/features/store/favorites/favoritesStore';

export default function ShopFavoritesScreen() {
  const { t } = useI18n();
  const theme = useTheme();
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

  const unsave = async (itemId: string) => {
    try {
      await useFavorites.getState().toggle(itemId);
      setData((rows) => (rows ?? []).filter((r) => (r.itemId ?? r.item?.id) !== itemId));
    } catch {
      toast.error(t('store.favorites.failed'));
    }
  };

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
            <ItemCard item={row.item} />
            <Pressable
              onPress={() => void unsave(row.item.id)}
              accessibilityRole="button"
              accessibilityLabel={t('store.favorites.remove')}
              hitSlop={8}
              style={[styles.heart, { backgroundColor: theme.colors.card, borderRadius: theme.radius.full }]}
            >
              <Icon name="heart" size={20} color={theme.colors.danger} />
            </Pressable>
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
  heart: { position: 'absolute', top: 6, end: 6, width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
});
