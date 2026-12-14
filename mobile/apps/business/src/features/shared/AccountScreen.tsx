/**
 * OWNER: agent "business-factory-shared" — «حسابي» tab body shared by both modes
 * (docs/UX_IA.md §2): profile header, settings (profile + language), company profile
 * (owner only, /account/company), notifications
 * (unread count), WhatsApp link status, sign-in phone, support, trust, trader
 * portal, account deletion, sign out. Work screens live in the other tabs
 * (الصندوق، منتجاتي وأسعاري، الفلوس، الفريق).
 *
 * The unread count (shared core store, also updated by the notifications screen) and
 * the WhatsApp status are small calls refreshed whenever the tab regains focus, never
 * on a timer — the tab bar is always mounted and a poll here would run all day.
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
  formatPhone,
  ListItem,
  Screen,
  Text,
  unreadBadgeLabel,
  useApi,
  useI18n,
  useSession,
  useUnreadNotifications,
} from '@montra/core';
import { useBusinessMode } from '../../lib/mode';
import { useTeamRole } from '../../lib/teamRole';
import { confirmSignOut } from './signOut';
import { BusinessShowcase } from '../business/BusinessShowcase';

export default function AccountScreen() {
  const { t } = useI18n();
  const user = useSession((s) => s.user);
  const profile = useSession((s) => s.traderProfile);
  const mode = useBusinessMode();
  const { role, businessName } = useTeamRole();
  // Opening hours and the WhatsApp link are the owner's (owner-only on the API).
  const isOwner = role === 'OWNER';

  const unreadCount = useUnreadNotifications((s) => s.count);
  const whatsapp = useApi((signal) => cabinApi.getWhatsAppStatus(signal), [], { enabled: isOwner });
  const refreshUnread = useCallback(() => useUnreadNotifications.getState().refresh(true), []);
  const whatsappRefresh = whatsapp.refresh;
  const refreshWhatsApp = useCallback(async () => {
    if (isOwner) await whatsappRefresh();
  }, [isOwner, whatsappRefresh]);

  useFocusEffect(
    useCallback(() => {
      void refreshUnread();
      void refreshWhatsApp();
    }, [refreshUnread, refreshWhatsApp]),
  );

  const linked = whatsapp.data?.linked;

  return (
    <Screen
      scroll
      refreshing={whatsapp.refreshing}
      onRefresh={() => {
        void refreshUnread();
        void refreshWhatsApp();
      }}
    >
      <Card>
        <View style={styles.header}>
          <Avatar name={profile?.companyName ?? businessName ?? user?.name} uri={assetUrl(profile?.logo ?? null)} size={56} />
          <View style={styles.flex}>
            <Text variant="heading" numberOfLines={2}>
              {profile?.companyName ?? businessName ?? user?.name ?? ''}
            </Text>
            {(profile?.companyName ?? businessName) && user?.name ? <Text variant="caption">{user.name}</Text> : null}
            <View style={styles.badges}>
              <Badge
                label={mode === 'factory' ? t('shared.account.factoryMode') : t('shared.account.traderMode')}
                tone="primary"
                icon={mode === 'factory' ? 'construct-outline' : 'storefront-outline'}
              />
              {role && role !== 'OWNER' ? <Badge label={t(`business.team.roles.${role}`)} tone="neutral" icon="person-outline" /> : null}
              {profile?.isVerified ? <Badge label={t('shared.account.verified')} tone="success" icon="shield-checkmark-outline" /> : null}
            </View>
          </View>
        </View>
      </Card>

      {/* v7 motion: «ما يمكنك فعله» — the account's features as scenes, a tap opens each. */}
      {mode === 'trader' || mode === 'factory' ? <BusinessShowcase mode={mode} /> : null}

      <Card padded={false}>
        <ListItem
          leading="settings-outline"
          title={t('shared.account.settings')}
          subtitle={t('shared.account.settingsHint')}
          chevron
          onPress={() => router.push('/account/settings')}
        />
        {role === 'OWNER' ? (
          <>
            <Divider inset={48} />
            <ListItem
              leading="business-outline"
              title={t('business.company.title')}
              subtitle={t('business.company.rowHint')}
              chevron
              onPress={() => router.push('/account/company')}
            />
          </>
        ) : null}
        {mode === 'trader' && isOwner ? (
          <>
            <Divider inset={48} />
            <ListItem
              leading="time-outline"
              title={t('trader.hours.title')}
              subtitle={t('trader.hours.rowHint')}
              chevron
              onPress={() => router.push('/trader/opening-hours')}
            />
          </>
        ) : null}
        <Divider inset={48} />
        <ListItem
          leading="notifications-outline"
          title={t('shared.account.notifications')}
          subtitle={unreadCount > 0 ? t('shared.account.unread', { count: unreadCount }) : undefined}
          trailing={unreadCount > 0 ? <Badge label={unreadBadgeLabel(unreadCount) ?? ''} tone="danger" /> : undefined}
          chevron
          onPress={() => router.push('/account/notifications')}
        />
        {isOwner ? (
          <>
            <Divider inset={48} />
            <ListItem
              leading="logo-whatsapp"
              title={t('shared.account.whatsapp')}
              trailing={
                linked === undefined ? undefined : (
                  <Badge label={linked ? t('shared.account.whatsappLinked') : t('shared.account.whatsappNotLinked')} tone={linked ? 'success' : 'warning'} />
                )
              }
              chevron
              onPress={() => router.push('/account/whatsapp')}
            />
          </>
        ) : null}
        <Divider inset={48} />
        <ListItem
          leading="call-outline"
          title={t('shared.account.loginPhone')}
          subtitle={user?.loginPhone ? formatPhone(user.loginPhone) : t('shared.account.loginPhoneMissing')}
          chevron
          onPress={() => router.push('/account/link-phone')}
        />
      </Card>

      <Card padded={false}>
        <ListItem
          leading="chatbubbles-outline"
          title={t('shared.account.support')}
          subtitle={t('shared.account.supportHint')}
          chevron
          onPress={() => router.push('/account/support')}
        />
        <Divider inset={48} />
        <ListItem leading="shield-checkmark-outline" title={t('common.trust.title')} chevron onPress={() => router.push('/account/trust')} />
        <Divider inset={48} />
        <ListItem leading="receipt-outline" title={t('common.charges.title')} chevron onPress={() => router.push('/account/charges')} />
        <ListItem leading="gift-outline" title={t('common.referral.menu')} subtitle={t('common.referral.menuHint')} chevron onPress={() => router.push('/account/invite')} />
        <Divider inset={48} />
        <ListItem
          leading="open-outline"
          title={t('shared.account.portal')}
          subtitle={t('shared.account.portalHint')}
          onPress={() => void Linking.openURL(`${config.traderWebUrl}/dashboard`).catch(() => undefined)}
        />
      </Card>

      <Card padded={false}>
        <ListItem leading="log-out-outline" title={t('shared.account.signOut')} destructive onPress={() => void confirmSignOut()} />
        <Divider inset={48} />
        <ListItem leading="trash-outline" title={t('common.deleteAccount.title')} destructive onPress={() => router.push('/account/delete')} />
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  flex: { flex: 1, gap: 4 },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
});
