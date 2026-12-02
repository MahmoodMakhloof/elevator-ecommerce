/**
 * OWNER: agent "PROVIDERS". More tab of «خدمات» mode: notifications,
 * subscription, settings, account deletion, sign out. (The shared trader /
 * factory More screen lists trader-only rows: wallet, settlements, portal.)
 */

import { useCallback } from 'react';
import { View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { ListItem, Screen, useI18n, useUnreadNotifications } from '@montra/core';
import { confirmSignOut } from '../../src/features/shared/signOut';

export default function ProviderMoreScreen() {
  const { t } = useI18n();
  const unread = useUnreadNotifications((s) => s.count);
  useFocusEffect(
    useCallback(() => {
      void useUnreadNotifications.getState().refresh(true);
    }, []),
  );
  return (
    <Screen scroll>
      <View style={{ gap: 4 }}>
        <ListItem
          leading="notifications-outline"
          title={t('provider.more.notifications')}
          subtitle={unread > 0 ? String(unread) : undefined}
          chevron
          onPress={() => router.push('/account/notifications')}
        />
        {/* COMPLETE-SERVICES: maintenance contracts */}
        <ListItem leading="document-text-outline" title={t('contracts.screens.provider')} chevron onPress={() => router.push('/provider/contracts')} />
        {/* TENDERS: verified companies bid on customers' tenders */}
        <ListItem leading="hammer-outline" title={t('tenders.entry.title')} subtitle={t('tenders.entry.hint')} chevron onPress={() => router.push('/tenders')} />
        {/* USED-MARKET: سوق المستعمل */}
        <ListItem leading="pricetags-outline" title={t('used.hub.title')} chevron onPress={() => router.push('/used')} />
        <ListItem leading="card-outline" title={t('provider.profile.subscription')} chevron onPress={() => router.push('/provider/subscription')} />
        <ListItem leading="star-outline" title={t('provider.profile.reviews')} chevron onPress={() => router.push('/provider/reviews')} />
        <ListItem leading="settings-outline" title={t('provider.more.settings')} chevron onPress={() => router.push('/account/settings')} />
        <ListItem leading="trash-outline" title={t('provider.more.deleteAccount')} chevron onPress={() => router.push('/account/delete')} />
        <ListItem leading="log-out-outline" title={t('provider.more.signOut')} destructive onPress={() => void confirmSignOut()} />
      </View>
    </Screen>
  );
}
