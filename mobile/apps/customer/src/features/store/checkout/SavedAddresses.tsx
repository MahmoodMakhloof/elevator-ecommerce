/**
 * OWNER: agent "customer-store".
 * Saved addresses (GET/DELETE /users/addresses) as tappable cards that fill
 * the checkout form — repeat buyers type nothing.
 */

import { Alert, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Icon, Text, useI18n, useTheme, type storeApi, listSeparator } from '@montra/core';

export interface SavedAddressesProps {
  addresses: storeApi.SavedAddress[];
  onPick: (a: storeApi.SavedAddress) => void;
  onDelete: (a: storeApi.SavedAddress) => void;
}

export function SavedAddresses({ addresses, onPick, onDelete }: SavedAddressesProps) {
  const { t } = useI18n();
  const theme = useTheme();
  if (addresses.length === 0) return null;
  const confirmDelete = (a: storeApi.SavedAddress) =>
    Alert.alert(t('store.checkout.deleteAddressTitle'), a.label, [
      { text: t('common.cancel'), style: 'cancel' },
      { text: t('common.delete'), style: 'destructive', onPress: () => onDelete(a) },
    ]);
  return (
    <View style={styles.wrap}>
      <Text variant="label">{t('store.checkout.savedAddresses')}</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
        {addresses.map((a) => (
          <View key={a.id} style={[styles.card, { borderColor: theme.colors.border, backgroundColor: theme.colors.card, borderRadius: theme.radius.lg }]}>
            <Pressable onPress={() => onPick(a)} accessibilityRole="button" accessibilityLabel={t('store.checkout.useAddress', { label: a.label })} style={styles.body}>
              <Text variant="label" numberOfLines={1}>
                {a.label}
              </Text>
              <Text variant="caption" numberOfLines={2}>
                {[a.street, a.city, a.governorate].filter(Boolean).join(listSeparator())}
              </Text>
            </Pressable>
            <Pressable onPress={() => confirmDelete(a)} hitSlop={10} accessibilityRole="button" accessibilityLabel={t('store.checkout.deleteAddress', { label: a.label })} style={styles.del}>
              <Icon name="close" size={18} color={theme.colors.textMuted} />
            </Pressable>
          </View>
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 6 },
  row: { gap: 8 },
  card: { width: 200, borderWidth: 1, flexDirection: 'row' },
  body: { flex: 1, padding: 10, gap: 2, minHeight: 64 },
  del: { width: 40, alignItems: 'center', paddingTop: 10 },
});
