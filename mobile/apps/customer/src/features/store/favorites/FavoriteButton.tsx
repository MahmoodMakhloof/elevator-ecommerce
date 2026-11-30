/** Heart toggle for an item (header of the item screen). Guests are asked to sign in first. */

import { useEffect } from 'react';
import { Pressable, StyleSheet } from 'react-native';
import { Icon, toast, useI18n, useSession, useTheme } from '@montra/core';
import { requireAuth } from '../../../lib/auth';
import { useFavorites } from './favoritesStore';

export function FavoriteButton({ itemId, returnTo }: { itemId: string; returnTo: string }) {
  const { t } = useI18n();
  const theme = useTheme();
  const userId = useSession((s) => s.user?.id ?? null);
  const saved = useFavorites((s) => !!s.ids[itemId]);

  useEffect(() => {
    if (userId) void useFavorites.getState().load(userId);
    else useFavorites.getState().reset();
  }, [userId]);

  const press = async () => {
    if (!requireAuth(returnTo)) return;
    try {
      const now = await useFavorites.getState().toggle(itemId);
      toast.success(t(now ? 'store.favorites.added' : 'store.favorites.removed'));
    } catch {
      toast.error(t('store.favorites.failed'));
    }
  };

  return (
    <Pressable
      onPress={press}
      accessibilityRole="button"
      accessibilityLabel={t(saved ? 'store.favorites.remove' : 'store.favorites.add')}
      accessibilityState={{ selected: saved }}
      hitSlop={8}
      style={styles.btn}
    >
      <Icon name={saved ? 'heart' : 'heart-outline'} size={24} color={saved ? theme.colors.danger : theme.colors.primary} />
    </Pressable>
  );
}

const styles = StyleSheet.create({ btn: { minWidth: 48, minHeight: 48, alignItems: 'center', justifyContent: 'center' } });
