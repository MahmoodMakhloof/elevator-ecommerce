/**
 * Heart toggle for an item: in the item screen's header, and `onPhoto` over a product card's
 * white photo (smaller, quieter, fixed colours). Guests are asked to sign in first.
 */

import { useEffect } from 'react';
import { Pressable, StyleSheet } from 'react-native';
import { Icon, lightColors, toast, useI18n, useSession, useTheme } from '@montra/core';
import { requireAuth } from '../../../lib/auth';
import { useFavorites } from './favoritesStore';

export function FavoriteButton({ itemId, returnTo, onPhoto = false, onChange }: { itemId: string; returnTo: string; onPhoto?: boolean; onChange?: (saved: boolean) => void }) {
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
      onChange?.(now);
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
      hitSlop={onPhoto ? 2 : 8}
      style={onPhoto ? styles.onPhoto : styles.btn}
    >
      <Icon
        name={saved ? 'heart' : 'heart-outline'}
        size={onPhoto ? 20 : 24}
        color={saved ? (onPhoto ? lightColors.danger : theme.colors.danger) : onPhoto ? lightColors.textMuted : theme.colors.primary}
      />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  btn: { minWidth: 48, minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  onPhoto: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
});
