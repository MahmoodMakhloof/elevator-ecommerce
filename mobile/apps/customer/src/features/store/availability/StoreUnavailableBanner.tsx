/**
 * Shown instead of purchase actions where the store does not ship
 * (useStoreAvailability): «المتجر متاح حاليًا في مصر فقط — اطلب القطعة من
 * السوق المفتوح», with a button to the open-market request form.
 */

import { StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { Button, Card, Icon, Text, useI18n, useTheme } from '@montra/core';

export function StoreUnavailableBanner({ compact }: { compact?: boolean }) {
  const { t } = useI18n();
  const theme = useTheme();
  return (
    <Card style={[styles.card, { backgroundColor: theme.colors.warningSoft, borderColor: theme.colors.warningSoft }]}>
      <View style={styles.row} accessibilityRole="alert">
        <Icon name="storefront-outline" size={24} color={theme.colors.warning} />
        <Text variant="label" tone="warning" style={styles.flex}>
          {t('store.availability.banner')}
        </Text>
      </View>
      {compact ? null : (
        <Button
          label={t('store.availability.openMarket')}
          variant="electric"
          icon="camera-outline"
          onPress={() => router.push('/request/new')}
          fullWidth
        />
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { gap: 12 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  flex: { flex: 1 },
});
