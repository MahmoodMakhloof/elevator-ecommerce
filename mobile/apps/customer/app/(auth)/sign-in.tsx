/**
 * OWNER: agent "customer-market" (sign-in polish: branding, illustration).
 * Phone + WhatsApp code via core's PhoneOtpForm, then finishSignIn, which
 * returns to the screen that asked (the request form keeps its draft).
 * Params: `returnTo` — where to continue after signing in; `from` — the screen under the modal
 * (set by requireAuth). Same screen → the modal closes; another screen → it replaces the modal.
 */

import { StyleSheet, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Button, Icon, PhoneOtpForm, Screen, Text, toast, useI18n, useTheme, type IconName } from '@montra/core';
import { openWebPage } from '../../src/features/account/links';
import { finishSignIn } from '../../src/lib/auth';

const POINTS: Array<{ key: 'noPassword' | 'whatsapp' | 'free'; icon: IconName }> = [
  { key: 'noPassword', icon: 'key-outline' },
  { key: 'whatsapp', icon: 'logo-whatsapp' },
  { key: 'free', icon: 'pricetags-outline' },
];

export default function SignInScreen() {
  const theme = useTheme();
  const { t } = useI18n();
  const c = theme.colors;
  const { returnTo, from } = useLocalSearchParams<{ returnTo?: string; from?: string }>();

  return (
    <Screen scroll edges={['top', 'bottom']}>
      <View style={styles.closeRow}>
        <Button
          label={t('common.close')}
          variant="ghost"
          size="sm"
          icon="close"
          onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}
        />
      </View>

      <View style={styles.header}>
        <View style={[styles.logo, { backgroundColor: c.electric }]}>
          <Icon name="chatbubbles" size={32} color={c.onElectric} />
        </View>
        <Text variant="title" accessibilityRole="header" center>
          {t('account.signIn.title')}
        </Text>
        <Text variant="caption" center>
          {t('account.signIn.subtitle')}
        </Text>
      </View>

      <View style={[styles.points, { backgroundColor: c.accent, borderRadius: theme.radius.lg }]}>
        {POINTS.map((p) => (
          <View key={p.key} style={styles.point}>
            <Icon name={p.icon} size={18} color={p.key === 'whatsapp' ? c.whatsapp : c.accentText} />
            <Text variant="label" style={[styles.flex, { color: c.accentText }]}>
              {t(`account.signIn.points.${p.key}`)}
            </Text>
          </View>
        ))}
      </View>

      <PhoneOtpForm
        askName
        onSignedIn={(session) => {
          if (session.isNewUser && session.user.name) toast.success(t('common.auth.welcome', { name: session.user.name }));
          finishSignIn(returnTo, from);
        }}
      />

      <View style={styles.terms}>
        <Text variant="small" center>
          {t('account.signIn.terms')}
        </Text>
        <View style={styles.termsLinks}>
          <Button label={t('account.signIn.termsLink')} variant="ghost" size="sm" onPress={() => void openWebPage('/terms')} />
          <Text variant="small">{t('account.signIn.and')}</Text>
          <Button label={t('account.signIn.privacyLink')} variant="ghost" size="sm" onPress={() => void openWebPage('/privacy')} />
        </View>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  closeRow: { flexDirection: 'row', justifyContent: 'flex-end' },
  header: { alignItems: 'center', gap: 8 },
  logo: { width: 64, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center', marginBottom: 4 },
  points: { padding: 12, gap: 10 },
  point: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  flex: { flex: 1 },
  terms: { alignItems: 'center', gap: 2, paddingBottom: 8 },
  termsLinks: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', justifyContent: 'center' },
});
