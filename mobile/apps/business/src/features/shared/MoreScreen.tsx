/**
 * OWNER: agent "business-factory-shared" — More tab body shared by both modes:
 * profile header, mode-specific shortcuts (trader: projects, returns, item
 * requests, market settings — screens without a tab; factory: price book),
 * notifications (unread count), support, WhatsApp link status, statement,
 * settings, trader portal, sign out.
 *
 * The unread count (shared core store, also updated by the inbox) and WhatsApp status are small calls refreshed whenever the
 * tab regains focus (coming back from the inbox or the link screen), never on
 * a timer — the tab bar is always mounted and a poll here would run all day.
 */

import { Fragment, useCallback } from 'react';
import { Linking, StyleSheet, View } from 'react-native';
import { router, useFocusEffect, type Href } from 'expo-router';
import {
  assetUrl,
  Avatar,
  Badge,
  Card,
  cabinApi,
  config,
  Divider,
  ListItem,
  Screen,
  Text,
  unreadBadgeLabel,
  useApi,
  useI18n,
  useSession,
  useUnreadNotifications,
  type BusinessMode,
  type IconName,
} from '@montra/core';
import { useBusinessMode } from '../../lib/mode';
import { confirmSignOut } from './signOut';

interface Shortcut {
  href: string;
  icon: IconName;
  /** i18n key of the destination screen's title. */
  label: string;
}

/** Screens of each mode that have no tab of their own (the portal lists them in its sidebar). */
const MODE_SHORTCUTS: Record<BusinessMode, Shortcut[]> = {
  trader: [
    // BUSINESS ACCOUNT: one inbox for every source, and the team (owner manages it)
    { href: '/inbox', icon: 'file-tray-full-outline', label: 'business.inbox.title' },
    { href: '/team', icon: 'people-outline', label: 'business.team.title' },
    { href: '/trader/returns', icon: 'return-down-back-outline', label: 'trader.screens.returns' },
    { href: '/trader/item-requests', icon: 'add-circle-outline', label: 'trader.screens.itemRequests' },
    { href: '/trader/market-settings', icon: 'options-outline', label: 'trader.screens.marketSettings' },
    // TENDERS: supply tenders traders may bid on
    { href: '/tenders', icon: 'hammer-outline', label: 'tenders.screens.list' },
    // USED-MARKET: سوق المستعمل (traders sell used/surplus stock, answer «مطلوب» ads)
    { href: '/used', icon: 'pricetags-outline', label: 'used.hub.title' },
  ],
  factory: [
    { href: '/inbox', icon: 'file-tray-full-outline', label: 'business.inbox.title' },
    { href: '/team', icon: 'people-outline', label: 'business.team.title' },
    { href: '/factory/catalog/pricing', icon: 'resize-outline', label: 'factory.screens.pricing' },
    { href: '/used', icon: 'pricetags-outline', label: 'used.hub.title' },
  ],
  unsupported: [],
};

export default function MoreScreen() {
  const { t } = useI18n();
  const user = useSession((s) => s.user);
  const profile = useSession((s) => s.traderProfile);
  const mode = useBusinessMode();

  const unreadCount = useUnreadNotifications((s) => s.count);
  const whatsapp = useApi((signal) => cabinApi.getWhatsAppStatus(signal), []);
  const refreshUnread = useCallback(() => useUnreadNotifications.getState().refresh(true), []);
  const refreshWhatsApp = whatsapp.refresh;
  const shortcuts = mode ? MODE_SHORTCUTS[mode] : [];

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

      {shortcuts.length ? (
        <Card padded={false}>
          {shortcuts.map((sc, i) => (
            <Fragment key={sc.href}>
              {i > 0 ? <Divider inset={48} /> : null}
              <ListItem leading={sc.icon} title={t(sc.label)} chevron onPress={() => router.push(sc.href as Href)} />
            </Fragment>
          ))}
        </Card>
      ) : null}

      <Card padded={false}>
        <ListItem leading="shield-checkmark-outline" title={t('common.trust.title')} chevron onPress={() => router.push('/account/trust')} />
        <Divider inset={48} />
        <ListItem
          leading="notifications-outline"
          title={t('shared.more.notifications')}
          subtitle={unreadCount > 0 ? t('shared.more.unread', { count: unreadCount }) : undefined}
          trailing={unreadCount > 0 ? <Badge label={unreadBadgeLabel(unreadCount) ?? ''} tone="danger" /> : undefined}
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
