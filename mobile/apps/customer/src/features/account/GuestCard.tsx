/** The account tab before signing in: what an account is for, one button, and that a phone number is enough. */

import { StyleSheet, View } from 'react-native';
import { Button, Icon, Text, elevation, useI18n, useTheme } from '@montra/core';
import { useRequireAuth } from '../../lib/auth';

export function GuestCard() {
  const theme = useTheme();
  const { t } = useI18n();
  const c = theme.colors;
  const requireAuth = useRequireAuth();
  return (
    <View style={[styles.card, { backgroundColor: c.card, borderRadius: theme.radius.lg }, elevation(1)]}>
      <View style={styles.head}>
        <View style={[styles.tile, { backgroundColor: c.actionSoft }]}>
          <Icon name="person-outline" size={24} color={c.actionText} />
        </View>
        <View style={styles.flex}>
          <Text variant="subheading" accessibilityRole="header">
            {t('account.guest.title')}
          </Text>
          <Text variant="small" tone="muted">
            {t('account.guest.body')}
          </Text>
        </View>
      </View>
      <Button label={t('account.guest.action')} fullWidth onPress={() => requireAuth()} />
      <Text variant="small" tone="muted" center>
        {t('account.guest.note')}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { padding: 16, gap: 12 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  tile: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  flex: { flex: 1, minWidth: 0, gap: 2 },
});
