/**
 * OWNER: agent "customer-market" — Account tab (docs/UX_IA.md §1): profile, verification,
 * wallet, rewards, favorites, «حسابي كمقدّم خدمة» (verified providers only; others see
 * «سجّل كفني أو شركة»), language, country, help and legal, sign out (guest: sign-in + language).
 * Orders, requests and projects moved to «طلباتي»; notifications to «الرسائل».
 */

import { useCallback, useState, type ReactNode } from 'react';
import { Alert, StyleSheet, View } from 'react-native';
import Constants from 'expo-constants';
import { router, useFocusEffect } from 'expo-router';
import {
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
  const [countryCode, setCountryCode] = useState<string | null>(null);

  // Refresh cheap things whenever the tab is shown (after reading notifications, changing country…).
  useFocusEffect(
    useCallback(() => {
      void getLastCountry().then(setCountryCode);
      if (useSession.getState().status === 'signedIn') {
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

  // Help and legal («المزيد» is banned as a label: docs/UX_IA.md §0.4).
  const help: Row[] = [
    // Support tickets (same as the web /support); guests are asked to sign in there.
    { key: 'tickets', icon: 'chatbubbles-outline', title: t('account.support.title'), subtitle: t('account.support.menuHint'), onPress: () => router.push('/support') },
    ...(supportWhatsapp() ? [{ key: 'help', icon: 'logo-whatsapp' as IconName, title: t('account.menu.help'), onPress: openSupport }] : []),
    { key: 'about', icon: 'information-circle-outline', title: t('account.menu.about'), onPress: () => void openWebPage('/about') },
    { key: 'terms', icon: 'document-text-outline', title: t('account.menu.terms'), onPress: () => void openWebPage('/terms') },
    { key: 'privacy', icon: 'lock-closed-outline', title: t('account.menu.privacy'), onPress: () => void openWebPage('/privacy') },
    // Public page (Google Play asks for one): how deletion works and what is kept.
    ...(signedIn ? [] : [{ key: 'deletion-info', icon: 'information-circle-outline' as IconName, title: t('common.legal.deletion'), onPress: () => void openWebPage('/account/delete') }]),
  ];

  // Guides and service pages live on the website (in-app browser tab).
  const learn: Row[] = [
    { key: 'how', icon: 'help-circle-outline', title: t('account.learn.howItWorks'), onPress: () => void openWebPage('/how-it-works') },
    { key: 'installation', icon: 'business-outline', title: t('account.learn.installation'), onPress: () => void openWebPage('/services/installation') },
    { key: 'maintenance', icon: 'construct-outline', title: t('account.learn.maintenance'), onPress: () => void openWebPage('/services/maintenance') },
    { key: 'guides', icon: 'book-outline', title: t('account.learn.guides'), onPress: () => void openWebPage('/guides') },
    { key: 'blog', icon: 'newspaper-outline', title: t('account.learn.blog'), onPress: () => void openWebPage('/blog') },
    { key: 'warranty', icon: 'shield-checkmark-outline', title: t('account.learn.warranty'), onPress: () => void openWebPage('/warranty') },
  ];

  if (!signedIn || !user) {
    return (
      <Screen scroll>
        <View style={styles.guest}>
          <SignInPrompt title={t('account.guest')} message={t('account.guestHint')} />
        </View>
        <Section title={t('account.sections.settings')} rows={settings} />
        <Section title={t('account.sections.learn')} rows={learn} />
        <Section title={t('account.sections.help')} rows={help} />
        {version ? <Text variant="small" center>{t('account.version', { version })}</Text> : null}
      </Screen>
    );
  }

  const mine: Row[] = [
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
          // PROVIDERS: «حسابي كمقدّم خدمة» for verified technicians/companies only;
          // everyone else gets the way in (verification) instead of a missing row.
          isServiceProvider(user)
            ? {
                key: 'provider-account',
                icon: 'briefcase-outline' as IconName,
                title: t('account.menu.providerAccount'),
                subtitle: t('account.menu.providerHintVerified'),
                onPress: () => router.push('/provider'),
              }
            : {
                key: 'provider-apply',
                icon: 'briefcase-outline' as IconName,
                title: t('account.menu.providerApply'),
                subtitle: t('account.menu.providerHintApply'),
                onPress: () => router.push('/settings/verification'),
              },
        ]
      : []),
    { key: 'wallet', icon: 'wallet-outline', title: t('store.links.wallet'), onPress: () => router.push('/shop/wallet') },
    { key: 'loyalty', icon: 'ribbon-outline', title: t('store.links.loyalty'), onPress: () => router.push('/shop/loyalty') },
    { key: 'favorites', icon: 'heart-outline', title: t('store.links.favorites'), onPress: () => router.push('/shop/favorites') },
  ];

  return (
    <Screen scroll>
      <ProfileHeader user={user} />
      {/* Email sign-ups that have not entered the emailed code yet (security audit 2026-12-07). */}
      {user.email && user.emailVerifiedAt === null ? (
        <Card padded={false}>
          <ListItem leading="mail-unread-outline" title={t('onboarding.email.verifyBanner')} onPress={() => router.push('/settings/verify-email')} />
        </Card>
      ) : null}
      <Section title={t('account.sections.mine')} rows={mine} />
      <Section title={t('account.sections.settings')} rows={settings} />
      <Section title={t('account.sections.learn')} rows={learn} />
      <Section title={t('account.sections.help')} rows={help} />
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
