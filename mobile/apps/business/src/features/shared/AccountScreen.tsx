/**
 * OWNER: agent "business-factory-shared" — «حسابي» tab body shared by both modes
 * (docs/UX_IA.md §2): profile header, then titled groups — «نشاطك» (company profile and
 * opening hours, owner only), «حسابك» (notifications, WhatsApp, sign-in phone, settings),
 * «المساعدة» (support, fault codes, a short tour of the features, trust, invoices, invite, portal) —
 * then sign out and account deletion. Work screens live in the other tabs
 * (الصندوق، منتجاتي، الفلوس، الفريق).
 *
 * The unread count (shared core store, also updated by the notifications screen) and
 * the WhatsApp status are small calls refreshed whenever the tab regains focus, never
 * on a timer — the tab bar is always mounted and a poll here would run all day.
 */

import { useCallback, useState, type ReactNode } from 'react';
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
  Modal,
  Screen,
  SectionHeader,
  Text,
  unreadBadgeLabel,
  useApi,
  useI18n,
  useSession,
  useUnreadNotifications,
  type IconName,
} from '@montra/core';
import { useBusinessMode } from '../../lib/mode';
import { useTeamRole } from '../../lib/teamRole';
import { confirmSignOut } from './signOut';
import { BusinessShowcase } from '../business/BusinessShowcase';

interface Row {
  key: string;
  icon: IconName;
  title: string;
  subtitle?: string;
  trailing?: ReactNode;
  onPress: () => void;
}

/** A titled group of rows, the same as in the customer app's account. */
function Section({ title, rows }: { title: string; rows: Row[] }) {
  if (!rows.length) return null;
  return (
    <View style={styles.section}>
      <SectionHeader title={title} />
      <Card padded={false}>
        {rows.map((r, i) => (
          <View key={r.key}>
            {i > 0 ? <Divider inset={48} /> : null}
            <ListItem leading={r.icon} title={r.title} subtitle={r.subtitle} trailing={r.trailing} onPress={r.onPress} />
          </View>
        ))}
      </Card>
    </View>
  );
}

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
  const showcaseMode = mode === 'trader' || mode === 'factory' ? mode : null;
  const [tour, setTour] = useState(false);

  // What customers see of the business: the owner's to edit (owner-only on the API).
  const business: Row[] = isOwner
    ? [
        { key: 'company', icon: 'business-outline', title: t('business.company.title'), subtitle: t('business.company.rowHint'), onPress: () => router.push('/account/company') },
        ...(mode === 'trader'
          ? [{ key: 'hours', icon: 'time-outline' as IconName, title: t('trader.hours.title'), subtitle: t('trader.hours.rowHint'), onPress: () => router.push('/trader/opening-hours') }]
          : []),
      ]
    : [];

  const account: Row[] = [
    {
      key: 'notifications',
      icon: 'notifications-outline',
      title: t('shared.account.notifications'),
      trailing: unreadCount > 0 ? <Badge label={unreadBadgeLabel(unreadCount) ?? ''} tone="danger" /> : undefined,
      onPress: () => router.push('/account/notifications'),
    },
    ...(isOwner
      ? [
          {
            key: 'whatsapp',
            icon: 'logo-whatsapp' as IconName,
            title: t('shared.account.whatsapp'),
            trailing:
              linked === undefined ? undefined : (
                <Badge label={linked ? t('shared.account.whatsappLinked') : t('shared.account.whatsappNotLinked')} tone={linked ? 'success' : 'warning'} />
              ),
            onPress: () => router.push('/account/whatsapp'),
          },
        ]
      : []),
    {
      key: 'phone',
      icon: 'call-outline',
      title: t('shared.account.loginPhone'),
      subtitle: user?.loginPhone ? formatPhone(user.loginPhone) : t('shared.account.loginPhoneMissing'),
      onPress: () => router.push('/account/link-phone'),
    },
    { key: 'settings', icon: 'settings-outline', title: t('shared.account.settings'), subtitle: t('shared.account.settingsHint'), onPress: () => router.push('/account/settings') },
  ];

  const help: Row[] = [
    { key: 'support', icon: 'chatbubbles-outline', title: t('shared.account.support'), subtitle: t('shared.account.supportHint'), onPress: () => router.push('/account/support') },
    { key: 'faults', icon: 'hardware-chip-outline', title: t('common.faults.title'), subtitle: t('shared.account.faultsHint'), onPress: () => router.push('/fault-codes') },
    { key: 'guides', icon: 'book-outline', title: t('common.guides.title'), subtitle: t('shared.account.guidesHint'), onPress: () => router.push('/guides') },
    // «ما يمكنك فعله»: the account's features as short scenes, one tap away instead of half the screen.
    ...(showcaseMode ? [{ key: 'tour', icon: 'play' as IconName, title: t('common.motion.biz.title'), subtitle: t(`shared.account.tourHint.${showcaseMode}`), onPress: () => setTour(true) }] : []),
    { key: 'trust', icon: 'shield-checkmark-outline', title: t('common.trust.title'), onPress: () => router.push('/account/trust') },
    { key: 'charges', icon: 'receipt-outline', title: t('common.charges.title'), onPress: () => router.push('/account/charges') },
    { key: 'invite', icon: 'gift-outline', title: t('common.referral.menu'), subtitle: t('common.referral.menuHint'), onPress: () => router.push('/account/invite') },
    {
      key: 'portal',
      icon: 'open-outline',
      title: t('shared.account.portal'),
      subtitle: t('shared.account.portalHint'),
      onPress: () => void Linking.openURL(`${config.traderWebUrl}/dashboard`).catch(() => undefined),
    },
  ];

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

      <Section title={t('shared.account.sections.business')} rows={business} />
      <Section title={t('shared.account.sections.account')} rows={account} />
      <Section title={t('shared.account.sections.help')} rows={help} />

      <Card padded={false}>
        <ListItem leading="log-out-outline" title={t('shared.account.signOut')} destructive onPress={() => void confirmSignOut()} />
        <Divider inset={48} />
        <ListItem leading="trash-outline" title={t('common.deleteAccount.title')} destructive onPress={() => router.push('/account/delete')} />
      </Card>

      {showcaseMode ? (
        <Modal visible={tour} onClose={() => setTour(false)} title={t('common.motion.biz.title')}>
          <BusinessShowcase mode={showcaseMode} onOpen={() => setTour(false)} />
        </Modal>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  flex: { flex: 1, gap: 4 },
  section: { gap: 8 },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
});
