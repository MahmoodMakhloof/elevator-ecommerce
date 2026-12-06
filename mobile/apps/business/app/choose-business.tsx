/**
 * «اختر النشاط»: a team member (SALES / ACCOUNTS) of several businesses picks
 * the one to act for (GET /business-invitations/access, most recent first).
 * The choice is remembered for this account; the entry gate then opens that
 * business's mode with the tabs of the member's role.
 */

import { Redirect, router } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { Button, ListItem, Loading, Screen, Text, useI18n, useSession } from '@montra/core';
import { useMembership, useMembershipStore } from '../src/lib/membership';
import { SIGN_IN_ROUTE } from '../src/lib/mode';

export default function ChooseBusinessScreen() {
  const { t } = useI18n();
  const status = useSession((s) => s.status);
  const signOut = useSession((s) => s.signOut);
  const membership = useMembership();
  const choose = useMembershipStore((s) => s.choose);

  if (status === 'loading' || membership.loading) return <Loading />;
  if (status === 'signedOut') return <Redirect href={SIGN_IN_ROUTE} />;
  if (!membership.isMemberCandidate || membership.memberships.length === 0) return <Redirect href="/" />;

  return (
    <Screen scroll edges={['top', 'bottom']}>
      <View style={styles.header}>
        <Text variant="title" accessibilityRole="header">
          {t('nav.chooseBusiness.title')}
        </Text>
        <Text variant="caption">{t('nav.chooseBusiness.hint')}</Text>
      </View>
      {membership.memberships.map((m) => (
        <ListItem
          key={m.id}
          title={m.companyName}
          subtitle={t('nav.chooseBusiness.roleLine', { role: t(`business.team.roles.${m.role}`) })}
          leading="storefront-outline"
          chevron
          onPress={() => {
            choose(m.id);
            router.replace('/');
          }}
        />
      ))}
      <Button
        label={t('nav.unsupported.useAnotherAccount')}
        variant="ghost"
        onPress={async () => {
          await signOut();
          router.replace(SIGN_IN_ROUTE);
        }}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { gap: 6, marginTop: 24, marginBottom: 8 },
});
