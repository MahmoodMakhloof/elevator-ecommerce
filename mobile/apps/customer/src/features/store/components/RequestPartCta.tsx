/**
 * OWNER: agent "customer-store".
 * "Not in the catalogue? Request it" — the open market answers requests for
 * parts the store does not list, so every dead end in the store points there.
 */

import { StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { Button, Card, Icon, Text, useI18n, useTheme } from '@montra/core';

export function RequestPartCta({ compact }: { compact?: boolean }) {
  const { t } = useI18n();
  const theme = useTheme();
  return (
    <Card style={[styles.card, { backgroundColor: theme.colors.accent, borderColor: theme.colors.accent }]}>
      <View style={styles.row}>
        <Icon name="camera-outline" size={28} color={theme.colors.accentText} />
        <View style={styles.flex}>
          <Text variant="subheading" style={{ color: theme.colors.accentText }}>
            {t('store.requestPart.title')}
          </Text>
          {compact ? null : <Text variant="caption">{t('store.requestPart.hint')}</Text>}
        </View>
      </View>
      <Button label={t('store.requestPart.action')} variant="electric" icon="add-circle-outline" onPress={() => router.push('/request/new')} fullWidth />
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { gap: 12 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  flex: { flex: 1, gap: 2 },
});
