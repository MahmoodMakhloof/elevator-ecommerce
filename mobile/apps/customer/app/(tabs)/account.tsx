/**
 * OWNER: agent "customer-market" — Account tab: profile, verification, store + project shortcuts, language, country, notifications, support/WhatsApp, sign out (guest: sign-in + language).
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
  isServiceProvider,
  localizedName,
  nativeName,
  unreadBadgeLabel,
  useCountries,
  useI18n,
  useSession,
  useUnreadNotifications,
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
  const unread = useUnreadNotifications((st) => st.count);
  const [countryCode, setCountryCode] = useState<string | null>(null);

  // Refresh cheap things whenever the tab is shown (after reading notifications, changing country…).
  useFocusEffect(
    useCallback(() => {
      void getLastCountry().then(setCountryCode);
      if (useSession.getState().status === 'signedIn') {
        void useUnreadNotifications.getState().refresh();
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
    // USED-MARKET: سوق المستعمل (guests browse; actions ask for sign-in)
    { key: 'used', icon: 'pricetags-outline', title: t('used.hub.title'), subtitle: t('used.hub.intro'), onPress: () => router.push('/used') },
    ...(supportWhatsapp() ? [{ key: 'help', icon: 'logo-whatsapp' as IconName, title: t('account.menu.help'), onPress: openSupport }] : []),
    { key: 'about', icon: 'information-circle-outline', title: t('account.menu.about'), onPress: () => void openWebPage('/about') },
    { key: 'terms', icon: 'document-text-outline', title: t('account.menu.terms'), onPress: () => void openWebPage('/terms') },
    { key: 'privacy', icon: 'lock-closed-outline', title: t('account.menu.privacy'), onPress: () => void openWebPage('/privacy') },
    // Public page (Google Play asks for one): how deletion works and what is kept.
    ...(signedIn ? [] : [{ key: 'deletion-info', icon: 'information-circle-outline' as IconName, title: t('common.legal.deletion'), onPress: () => void openWebPage('/account/delete') }]),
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

  // Shortcuts that duplicate the Store and Projects tabs on purpose: the account
  // tab is where people look for "my orders" and "my wallet".
  const purchases: Row[] = [
    { key: 'orders', icon: 'receipt-outline', title: t('store.links.orders'), onPress: () => router.push('/shop/orders') },
    { key: 'returns', icon: 'return-down-back-outline', title: t('store.links.returns'), onPress: () => router.push('/shop/returns') },
    { key: 'wallet', icon: 'wallet-outline', title: t('store.links.wallet'), onPress: () => router.push('/shop/wallet') },
    { key: 'loyalty', icon: 'ribbon-outline', title: t('store.links.loyalty'), onPress: () => router.push('/shop/loyalty') },
    { key: 'favorites', icon: 'heart-outline', title: t('store.links.favorites'), onPress: () => router.push('/shop/favorites') },
  ];

  const projects: Row[] = [
    { key: 'projects', icon: 'business-outline', title: t('projects.hub.projects'), onPress: () => router.push('/project/list') },
    // Quote requests are retired for new use; earlier ones stay under projects.hub (history).
    { key: 'cabin-orders', icon: 'cube-outline', title: t('projects.hub.cabinOrders'), onPress: () => router.push('/project/cabin-orders') },
    { key: 'services', icon: 'construct-outline', title: t('projects.hub.services'), onPress: () => router.push('/project/services') },
  ];

  const activity: Row[] = [
    { key: 'requests', icon: 'chatbubbles-outline', title: t('account.menu.myRequests'), onPress: () => router.push('/requests') },
    // PROVIDERS: «اطلب فني» jobs
    { key: 'service-jobs', icon: 'construct-outline', title: t('services.hub.mine'), onPress: () => router.push('/technicians/jobs') },
    { key: 'service-contracts', icon: 'document-text-outline', title: t('contracts.action.myContracts'), onPress: () => router.push('/technicians/contracts') },
    // PROVIDERS: «حسابي كمقدّم خدمة» (moved here from the business app). Unverified users land on the apply/status flow.
    ...(isCustomer(user)
      ? [
          {
            key: 'provider-account',
            icon: 'briefcase-outline' as IconName,
            title: t('account.menu.providerAccount'),
            subtitle: isServiceProvider(user) ? t('account.menu.providerHintVerified') : t('account.menu.providerHintApply'),
            onPress: () => router.push('/provider'),
          },
        ]
      : []),
    // TENDERS: my tenders (also in the Projects tab)
    { key: 'tenders', icon: 'hammer-outline', title: t('tenders.hub.mine'), onPress: () => router.push('/tender') },
    {
      key: 'notifications',
      icon: 'notifications-outline',
      title: t('account.menu.notifications'),
      subtitle: unread > 0 ? t('account.unread', { count: unread }) : undefined,
      trailing: unread > 0 ? <Badge label={unreadBadgeLabel(unread) ?? ''} tone="electric" /> : undefined,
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
      <Section title={t('account.sections.purchases')} rows={purchases} />
      <Section title={t('account.sections.projects')} rows={projects} />
      <Section title={t('account.sections.settings')} rows={settings} />
      <Section title={t('account.sections.more')} rows={more} />
      <Card padded={false}>
        <ListItem leading="log-out-outline" title={t('common.signOut')} destructive chevron={false} onPress={confirmSignOut} />
        <Divider />
        {/* Self-service deletion (App Store 5.1.1(v) / Google Play) — owner: ACCOUNT */}
        <ListItem leading="trash-outline" title={t('common.deleteAccount.title')} destructive onPress={() => router.push('/settings/delete-account')} />
      </Card>
      {version ? <Text variant="small" center>{t('account.version', { version })}</Text> : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  section: { gap: 8 },
  guest: { minHeight: 280 },
});
