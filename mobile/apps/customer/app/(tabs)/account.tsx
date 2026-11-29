/**
 * OWNER: agent "customer-market" — Account tab: profile, verification, language, country, notifications, support/WhatsApp, sign out (guest: sign-in + language).
 */

import { useCallback, useState, type ReactNode } from 'react';
import { Alert, StyleSheet, View } from 'react-native';
import Constants from 'expo-constants';
import { router, useFocusEffect } from 'expo-router';
import {
  Badge,
  Card,
  Divider,
  ListItem,
  Screen,
  SectionHeader,
  Text,
  flag,
  isCustomer,
  localizedName,
  nativeName,
  notificationsApi,
  useCountries,
  useI18n,
  useSession,
  type IconName,
} from '@montra/core';
import { SignInPrompt } from '../../src/components/SignInPrompt';
import { openSupport, openWebPage, supportWhatsapp } from '../../src/features/account/links';
import { ProfileHeader } from '../../src/features/account/ProfileHeader';
import { getLastCountry } from '../../src/features/market/storage';

interface Row {
  key: string;
  icon: IconName;
  title: string;
  subtitle?: string;
  trailing?: ReactNode;
  onPress: () => void;
}

function Section({ title, rows }: { title: string; rows: Row[] }) {
  return (
    <View style={styles.section}>
      <SectionHeader title={title} />
      <Card padded={false}>
        {rows.map((r, i) => (
          <View key={r.key}>
            {i > 0 ? <Divider /> : null}
            <ListItem leading={r.icon} title={r.title} subtitle={r.subtitle} trailing={r.trailing} onPress={r.onPress} />
          </View>
        ))}
      </Card>
    </View>
  );
}

export default function TabsAccountScreen() {
  const { t, locale } = useI18n();
  const signedIn = useSession((st) => st.status === 'signedIn');
  const user = useSession((st) => st.user);
  const signOut = useSession((st) => st.signOut);
  const countries = useCountries(false);
  const [unread, setUnread] = useState(0);
  const [countryCode, setCountryCode] = useState<string | null>(null);

  // Refresh cheap things whenever the tab is shown (after reading notifications, changing country…).
  useFocusEffect(
    useCallback(() => {
      void getLastCountry().then(setCountryCode);
      if (useSession.getState().status === 'signedIn') {
        notificationsApi
          .unreadCount()
          .then((r) => setUnread(r.count))
          .catch(() => undefined);
        void useSession.getState().refreshMe().catch(() => undefined);
      }
    }, []),
  );

  const country = countries.data?.find((c) => c.code === countryCode);
  const version = Constants.expoConfig?.version;

  const confirmSignOut = () =>
    Alert.alert(t('common.signOut'), t('common.signOutConfirm'), [
      { text: t('common.cancel'), style: 'cancel' },
      { text: t('common.signOut'), style: 'destructive', onPress: () => void signOut() },
    ]);

  const settings: Row[] = [
    { key: 'lang', icon: 'language-outline', title: t('account.menu.language'), subtitle: nativeName(locale), onPress: () => router.push('/settings/language') },
    {
      key: 'country',
      icon: 'location-outline',
      title: t('account.menu.country'),
      subtitle: country ? `${flag(country.code)} ${localizedName(country, locale)}` : t('account.menu.countryUnset'),
      onPress: () => router.push('/settings/country'),
    },
  ];

  const more: Row[] = [
    ...(supportWhatsapp() ? [{ key: 'help', icon: 'logo-whatsapp' as IconName, title: t('account.menu.help'), onPress: openSupport }] : []),
    { key: 'about', icon: 'information-circle-outline', title: t('account.menu.about'), onPress: () => void openWebPage('/about') },
    { key: 'terms', icon: 'document-text-outline', title: t('account.menu.terms'), onPress: () => void openWebPage('/terms') },
    { key: 'privacy', icon: 'lock-closed-outline', title: t('account.menu.privacy'), onPress: () => void openWebPage('/privacy') },
  ];

  if (!signedIn || !user) {
    return (
      <Screen scroll>
        <View style={styles.guest}>
          <SignInPrompt title={t('account.guest')} message={t('account.guestHint')} />
        </View>
        <Section title={t('account.sections.settings')} rows={settings} />
        <Section title={t('account.sections.more')} rows={more} />
        {version ? <Text variant="small" center>{t('account.version', { version })}</Text> : null}
      </Screen>
    );
  }

  const activity: Row[] = [
    { key: 'requests', icon: 'chatbubbles-outline', title: t('account.menu.myRequests'), onPress: () => router.push('/requests') },
    {
      key: 'notifications',
      icon: 'notifications-outline',
      title: t('account.menu.notifications'),
      subtitle: unread > 0 ? t('account.unread', { count: unread }) : undefined,
      trailing: unread > 0 ? <Badge label={unread > 99 ? '99+' : String(unread)} tone="electric" /> : undefined,
      onPress: () => router.push('/notifications'),
    },
    // Verification applies to customer accounts only (the backend refuses other roles).
    ...(isCustomer(user)
      ? [
          {
            key: 'verification',
            icon: 'shield-checkmark-outline' as IconName,
            title: t('account.menu.verification'),
            subtitle: user.proType ? t('account.menu.verificationDone') : t('account.menu.verificationHint'),
            onPress: () => router.push('/settings/verification'),
          },
        ]
      : []),
  ];

  return (
    <Screen scroll>
      <ProfileHeader user={user} />
      <Section title={t('account.sections.activity')} rows={activity} />
      <Section title={t('account.sections.settings')} rows={settings} />
      <Section title={t('account.sections.more')} rows={more} />
      <Card padded={false}>
        <ListItem leading="log-out-outline" title={t('common.signOut')} destructive chevron={false} onPress={confirmSignOut} />
      </Card>
      {version ? <Text variant="small" center>{t('account.version', { version })}</Text> : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  section: { gap: 8 },
  guest: { minHeight: 280 },
});
