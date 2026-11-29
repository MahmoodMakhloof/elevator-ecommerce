/**
 * OWNER: agent "business-factory-shared" — More tab body shared by both modes:
 * profile header, notifications (unread count), support, WhatsApp link status,
 * statement, settings, trader portal, sign out.
 *
 * The unread count and WhatsApp status are small calls refreshed whenever the
 * tab regains focus (coming back from the inbox or the link screen), never on
 * a timer — the tab bar is always mounted and a poll here would run all day.
 */

import { useCallback } from 'react';
import { Linking, StyleSheet, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import {
  assetUrl,
  Avatar,
  Badge,
  Card,
  cabinApi,
  config,
  Divider,
  ListItem,
  notificationsApi,
  Screen,
  Text,
  useApi,
  useI18n,
  useSession,
} from '@montra/core';
import { useBusinessMode } from '../../lib/mode';
import { confirmSignOut } from './signOut';

export default function MoreScreen() {
  const { t } = useI18n();
  const user = useSession((s) => s.user);
  const profile = useSession((s) => s.traderProfile);
  const mode = useBusinessMode();

  const unread = useApi(() => notificationsApi.unreadCount(), []);
  const whatsapp = useApi((signal) => cabinApi.getWhatsAppStatus(signal), []);
  const refreshUnread = unread.refresh;
  const refreshWhatsApp = whatsapp.refresh;

  useFocusEffect(
    useCallback(() => {
      void refreshUnread();
      void refreshWhatsApp();
    }, [refreshUnread, refreshWhatsApp]),
  );

  const unreadCount = unread.data?.count ?? 0;
  const linked = whatsapp.data?.linked;

  return (
    <Screen
      scroll
      refreshing={unread.refreshing || whatsapp.refreshing}
      onRefresh={() => {
        void refreshUnread();
        void refreshWhatsApp();
      }}
    >
      <Card>
        <View style={styles.header}>
          <Avatar name={profile?.companyName ?? user?.name} uri={assetUrl(profile?.logo ?? null)} size={56} />
          <View style={styles.flex}>
            <Text variant="heading" numberOfLines={2}>
              {profile?.companyName ?? user?.name ?? ''}
            </Text>
            {profile?.companyName && user?.name ? <Text variant="caption">{user.name}</Text> : null}
            <View style={styles.badges}>
              <Badge
                label={mode === 'factory' ? t('shared.more.factoryMode') : t('shared.more.traderMode')}
                tone="primary"
                icon={mode === 'factory' ? 'construct-outline' : 'storefront-outline'}
              />
              {profile?.isVerified ? <Badge label={t('shared.more.verified')} tone="success" icon="shield-checkmark-outline" /> : null}
            </View>
          </View>
        </View>
      </Card>

      <Card padded={false}>
        <ListItem
          leading="notifications-outline"
          title={t('shared.more.notifications')}
          subtitle={unreadCount > 0 ? t('shared.more.unread', { count: unreadCount }) : undefined}
          trailing={unreadCount > 0 ? <Badge label={String(unreadCount > 99 ? '99+' : unreadCount)} tone="danger" /> : undefined}
          chevron
          onPress={() => router.push('/account/notifications')}
        />
        <Divider inset={48} />
        <ListItem
          leading="chatbubbles-outline"
          title={t('shared.more.support')}
          subtitle={t('shared.more.supportHint')}
          chevron
          onPress={() => router.push('/account/support')}
        />
        <Divider inset={48} />
        <ListItem
          leading="logo-whatsapp"
          title={t('shared.more.whatsapp')}
          trailing={
            linked === undefined ? undefined : (
              <Badge label={linked ? t('shared.more.whatsappLinked') : t('shared.more.whatsappNotLinked')} tone={linked ? 'success' : 'warning'} />
            )
          }
          chevron
          onPress={() => router.push('/account/whatsapp')}
        />
        <Divider inset={48} />
        <ListItem leading="receipt-outline" title={t('shared.more.settlements')} chevron onPress={() => router.push('/account/settlements')} />
        <Divider inset={48} />
        <ListItem
          leading="settings-outline"
          title={t('shared.more.settings')}
          subtitle={t('shared.more.settingsHint')}
          chevron
          onPress={() => router.push('/account/settings')}
        />
        <Divider inset={48} />
        <ListItem
          leading="open-outline"
          title={t('shared.more.portal')}
          subtitle={t('shared.more.portalHint')}
          onPress={() => void Linking.openURL(`${config.traderWebUrl}/dashboard`).catch(() => undefined)}
        />
      </Card>

      <Card padded={false}>
        <ListItem leading="log-out-outline" title={t('shared.more.signOut')} destructive onPress={() => void confirmSignOut()} />
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  flex: { flex: 1, gap: 4 },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
});
