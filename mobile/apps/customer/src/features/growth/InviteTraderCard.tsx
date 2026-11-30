/**
 * «ادعُ تاجرًا»: customers invite the parts traders they know to the open
 * market. Shares the web partner application with `?ref=<userId>`; more
 * traders means more offers on every request.
 */

import { Share, StyleSheet, View } from 'react-native';
import { Button, Card, Icon, Text, useI18n, useSession, useTheme } from '@montra/core';
import { inviteTraderUrl } from './links';

export function InviteTraderCard() {
  const { t } = useI18n();
  const theme = useTheme();
  const userId = useSession((s) => s.user?.id ?? null);
  const invite = () => {
    void Share.share({ message: t('growth.invite.message', { url: inviteTraderUrl(userId) }) }).catch(() => undefined);
  };
  return (
    <Card style={styles.card}>
      <View style={styles.row}>
        <Icon name="people-outline" size={26} color={theme.colors.primary} />
        <View style={styles.flex}>
          <Text variant="subheading">{t('growth.invite.title')}</Text>
          <Text variant="caption">{t('growth.invite.hint')}</Text>
        </View>
      </View>
      <Button label={t('growth.invite.action')} variant="outline" icon="share-social-outline" onPress={invite} fullWidth />
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { gap: 12 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  flex: { flex: 1, gap: 2 },
});
