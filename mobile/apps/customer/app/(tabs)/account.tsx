/**
 * OWNER: agent "customer-market" — Account tab (docs/UX_IA.md §1), one list per state:
 *   guest       one sign-in card, then «انضم إلى مونترا» (technician / company, trader / factory)
 *   customer    wallet, bills, rewards, invitation, favorites; at the end the way in for a
 *               technician or a company
 *   technician  first what they work with («عملي على مونترا»: jobs and offers, public profile,
 *   / company   past work, reviews, earnings; a company also tenders and contracts), then the
 *               same account rows. Not verified yet: one VerifyCard in its place
 * All end with language, country, help and legal, sign out.
 * Orders, requests and projects moved to «طلباتي»; notifications to «الرسائل».
 * Guides, warranty, about and legal pages sit behind one «المساعدة والمعلومات» row that
 * opens a sheet, so the tab stays a short list (docs/DESIGN_PREMIUM.md ق١).
 */

import { useCallback, useState, type ReactNode } from 'react';
import { Alert, StyleSheet, View } from 'react-native';
import Constants from 'expo-constants';
import { router, useFocusEffect, type Href } from 'expo-router';
import {
  Card,
  Divider,
  Modal,
  ListItem,
  Screen,
  SectionHeader,
  Text,
  isCustomer,
  isServiceProvider,
  localizedName,
  nativeName,
  useCountries,
  useI18n,
  useSession,
  type IconName,
} from '@montra/core';
import { openWebPage, useSupportChat } from '../../src/features/account/links';
import { usePendingAnswers } from '../../src/features/answers/pending';
import { CountBadge } from '../../src/features/answers/CountBadge';
import { GuestCard } from '../../src/features/account/GuestCard';
import { ProfileHeader } from '../../src/features/account/ProfileHeader';
import { VerifyCard } from '../../src/features/account/VerifyCard';
import { useProStatus } from '../../src/features/account/useProStatus';
import { workLinks } from '../../src/features/account/workLinks';
import { joinAsPro, openBusinessApp } from '../../src/features/onboarding/flow';
import { getLastCountry } from '../../src/features/market/storage';

interface Row {
  key: string;
  icon: IconName;
  title: string;
  subtitle?: string;
  trailing?: ReactNode;
  onPress: () => void;
}

function Rows({ rows }: { rows: Row[] }) {
  return (
    <Card padded={false}>
      {rows.map((r, i) => (
        <View key={r.key}>
          {i > 0 ? <Divider /> : null}
          <ListItem leading={r.icon} title={r.title} subtitle={r.subtitle} trailing={r.trailing} onPress={r.onPress} />
        </View>
      ))}
    </Card>
  );
}

function Section({ title, rows }: { title: string; rows: Row[] }) {
  return (
    <View style={styles.section}>
      <SectionHeader title={title} />
      <Rows rows={rows} />
    </View>
  );
}

export default function TabsAccountScreen() {
  const chat = useSupportChat();
  const { t, locale } = useI18n();
  const signedIn = useSession((st) => st.status === 'signedIn');
  const user = useSession((st) => st.user);
  const signOut = useSession((st) => st.signOut);
  const countries = useCountries(false);
  const [countryCode, setCountryCode] = useState<string | null>(null);
  const [infoOpen, setInfoOpen] = useState(false);
  const answers = usePendingAnswers();
  const pro = useProStatus();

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
      subtitle: country ? localizedName(country, locale) : t('account.menu.countryUnset'),
      onPress: () => router.push('/settings/country'),
    },
  ];

  // Opens a page on the website (in-app browser tab) after the sheet closes.
  const openInfo = (path: string) => () => {
    setInfoOpen(false);
    void openWebPage(path);
  };

  // Opens a native screen after the sheet closes.
  const openScreen = (path: '/guides') => () => {
    setInfoOpen(false);
    router.push(path);
  };

  // Service pages and legal live on the website, grouped in one sheet; the
  // maintenance guide is native (app/guides).
  const info: Row[] = [
    { key: 'how', icon: 'help-circle-outline', title: t('account.learn.howItWorks'), onPress: openInfo('/how-it-works') },
    { key: 'installation', icon: 'business-outline', title: t('account.learn.installation'), onPress: openInfo('/services/installation') },
    { key: 'maintenance', icon: 'construct-outline', title: t('account.learn.maintenance'), onPress: openInfo('/services/maintenance') },
    { key: 'guides', icon: 'book-outline', title: t('account.learn.guides'), onPress: openScreen('/guides') },
    { key: 'blog', icon: 'newspaper-outline', title: t('account.learn.blog'), onPress: openInfo('/blog') },
    { key: 'warranty', icon: 'shield-checkmark-outline', title: t('account.learn.warranty'), onPress: openInfo('/warranty') },
    { key: 'about', icon: 'information-circle-outline', title: t('account.menu.about'), onPress: openInfo('/about') },
    { key: 'terms', icon: 'document-text-outline', title: t('account.menu.terms'), onPress: openInfo('/terms') },
    { key: 'privacy', icon: 'lock-closed-outline', title: t('account.menu.privacy'), onPress: openInfo('/privacy') },
    // Public page (Google Play asks for one): how deletion works and what is kept.
    { key: 'deletion-info', icon: 'information-circle-outline', title: t('common.legal.deletion'), onPress: openInfo('/account/delete') },
  ];

  // Help («المزيد» is banned as a label: docs/UX_IA.md §0.4).
  const help: Row[] = [
    // Support tickets (same as the web /support); guests are asked to sign in there.
    { key: 'tickets', icon: 'chatbubbles-outline', title: t('account.support.title'), subtitle: t('account.support.menuHint'), onPress: () => router.push('/support') },
    ...(chat ? [{ key: 'help', icon: 'logo-whatsapp' as IconName, title: t('account.menu.help'), onPress: () => chat() }] : []),
    { key: 'info', icon: 'book-outline', title: t('account.menu.info'), subtitle: t('account.menu.infoHint'), onPress: () => setInfoOpen(true) },
  ];

  const infoSheet = (
    <Modal visible={infoOpen} onClose={() => setInfoOpen(false)} title={t('account.menu.info')}>
      <Rows rows={info} />
    </Modal>
  );

  const joinPro: Row = { key: 'join-pro', icon: 'construct-outline', title: t('account.menu.joinPro'), subtitle: t('account.menu.joinProHint'), onPress: () => joinAsPro(signedIn) };

  if (!signedIn || !user) {
    return (
      <Screen scroll>
        <GuestCard />
        <Section
          title={t('account.sections.join')}
          rows={[
            joinPro,
            { key: 'join-trader', icon: 'storefront-outline', title: t('account.menu.joinTrader'), subtitle: t('account.menu.joinTraderHint'), onPress: () => void openBusinessApp() },
          ]}
        />
        <Section title={t('account.sections.settings')} rows={settings} />
        <Section title={t('account.sections.help')} rows={help} />
        {version ? <Text variant="small" center>{t('account.version', { version })}</Text> : null}
        {infoSheet}
      </Screen>
    );
  }

  // A verified technician or company, or a customer who also runs a provider profile.
  const works = isCustomer(user) && isServiceProvider(user);
  const work: Row[] = [
    ...(works
      ? [{ key: 'jobs', icon: 'construct-outline' as IconName, title: t('account.menu.jobs'), subtitle: t('account.menu.jobsHint'), onPress: () => router.push('/provider') }]
      : []),
    ...workLinks(t, user.proType === 'COMPANY')
      // Before the verification only the photos of past work can be added (they go with the application).
      .filter((l) => works || l.key === 'works')
      .map((l) => ({ key: l.key, icon: l.icon, title: l.title, onPress: () => router.push(l.href as Href) })),
    ...(works
      ? [
          {
            key: 'verification',
            icon: 'shield-checkmark-outline' as IconName,
            title: t('account.menu.verification'),
            subtitle: pro.role && pro.state !== 'verified' ? undefined : t('account.menu.verificationDone'),
            onPress: () => router.push('/settings/verification'),
          },
        ]
      : []),
  ];

  const mine: Row[] = [
    // v10: «بانتظار إجابتك» — deal questions and ratings waiting for me, only while there are any.
    ...(answers.total > 0
      ? [
          {
            key: 'answers',
            icon: 'help-circle-outline' as IconName,
            title: t('buyer.answers.title'),
            subtitle: t('buyer.answers.rowWaiting', { count: answers.total }),
            trailing: <CountBadge count={answers.total} />,
            onPress: () => router.push('/answers'),
          },
        ]
      : []),
    { key: 'wallet', icon: 'wallet-outline', title: t('store.links.wallet'), onPress: () => router.push('/shop/wallet') },
    { key: 'charges', icon: 'receipt-outline', title: t('common.charges.title'), onPress: () => router.push('/charges') },
    { key: 'loyalty', icon: 'ribbon-outline', title: t('store.links.loyalty'), onPress: () => router.push('/shop/loyalty') },
    { key: 'invite', icon: 'gift-outline', title: t('common.referral.menu'), subtitle: t('common.referral.menuHint'), onPress: () => router.push('/invite') },
    { key: 'favorites', icon: 'heart-outline', title: t('store.links.favorites'), onPress: () => router.push('/shop/favorites') },
  ];

  return (
    <Screen scroll>
      <ProfileHeader user={user} pro={pro} />
      {/* Email sign-ups that have not entered the emailed code yet (security audit 2026-12-07). */}
      {user.email && user.emailVerifiedAt === null ? (
        <Card padded={false}>
          <ListItem leading="mail-unread-outline" title={t('onboarding.email.verifyBanner')} onPress={() => router.push('/settings/verify-email')} />
        </Card>
      ) : null}
      <VerifyCard pro={pro} />
      {works || pro.role ? <Section title={t('account.sections.work')} rows={work} /> : null}
      <Section title={t('account.sections.mine')} rows={mine} />
      {/* The way in stays with the customer who may also do the work (verification is for customer accounts). */}
      {isCustomer(user) && !works && !pro.role ? <Rows rows={[joinPro]} /> : null}
      <Section title={t('account.sections.settings')} rows={settings} />
      <Section title={t('account.sections.help')} rows={help} />
      <Card padded={false}>
        <ListItem leading="log-out-outline" title={t('common.signOut')} destructive chevron={false} onPress={confirmSignOut} />
        <Divider />
        {/* Self-service deletion (App Store 5.1.1(v) / Google Play) — owner: ACCOUNT */}
        <ListItem leading="trash-outline" title={t('common.deleteAccount.title')} destructive onPress={() => router.push('/settings/delete-account')} />
      </Card>
      {version ? <Text variant="small" center>{t('account.version', { version })}</Text> : null}
      {infoSheet}
    </Screen>
  );
}

const styles = StyleSheet.create({
  section: { gap: 8 },
});
