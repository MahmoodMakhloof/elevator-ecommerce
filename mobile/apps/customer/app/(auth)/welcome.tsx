/**
 * A-Welcome «من أنت؟» — first screen of the onboarding (shown once on the first
 * launch, and from the sign-in screen's back). The answer seeds the new account
 * (src/features/onboarding/role.ts) and the next steps: technicians and companies
 * get the PRO verification step after their profile. The Home stays the common one
 * until they sign in.
 * Traders and cabin factories are pointed to the business app.
 * The ink hero stays within a third of the screen (premium ق٢): compact spacing, and on short
 * screens the body line is dropped and the hero is capped at height / 3.
 * Params: `returnTo`, `from` (from requireAuth) and `role` pass through.
 */

import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams } from 'expo-router';
import { Button, Rise, Text, useI18n, useSession, useTheme, type IconName, useMarketCopy } from '@montra/core';
import { finish, goStep, openBusinessApp, type FlowParams } from '../../src/features/onboarding/flow';
import { RoleCard } from '../../src/features/onboarding/RoleCard';
import { parseRole, useAppRole, type AppRole } from '../../src/features/onboarding/role';

const ROLES: Array<{ role: AppRole; icon: IconName }> = [
  { role: 'TECHNICIAN', icon: 'construct-outline' },
  { role: 'COMPANY', icon: 'business-outline' },
  { role: 'OWNER', icon: 'home-outline' },
];

export default function WelcomeScreen() {
  const theme = useTheme();
  const { t } = useI18n();
  const { t: mt } = useMarketCopy();
  const c = theme.colors;
  const params = useLocalSearchParams<{ returnTo?: string; from?: string; role?: string }>();
  const flow: FlowParams = { returnTo: params.returnTo, from: params.from };
  const signedIn = useSession((s) => s.status === 'signedIn');
  const { height } = useWindowDimensions();
  const short = height < 760;
  const stored = useAppRole((s) => s.chosen);
  const [role, setRole] = useState<AppRole | null>(parseRole(params.role) ?? stored ?? null);

  useEffect(() => {
    useAppRole.getState().markWelcomeSeen();
  }, []);

  const next = () => {
    if (!role) return;
    useAppRole.getState().choose(role);
    // Already signed in (opened from the account to change the role): just apply it.
    if (signedIn) finish(flow);
    else goStep('sign-in', flow, role);
  };

  return (
    <SafeAreaView edges={['bottom']} style={[styles.flex, { backgroundColor: c.background }]}>
      <View style={[styles.hero, { backgroundColor: c.ink, maxHeight: Math.round(height / 3) }]}>
        {/* Painted first so the skip link and the title sit above it (it used to cover «لاحقًا»). */}
        <FloorsArt />
        <SafeAreaView edges={['top']} style={styles.heroTopLayer}>
          <View style={styles.heroTop}>
            <Text style={[styles.wordmark, { color: c.onInk }]} accessibilityRole="header">
              {t('onboarding.brand')}
            </Text>
            <Pressable onPress={() => finish(flow)} accessibilityRole="button" accessibilityLabel={t('onboarding.welcome.later')} hitSlop={8} style={styles.later}>
              <Text variant="label" style={{ color: c.onInk }}>
                {t('onboarding.welcome.later')}
              </Text>
            </Pressable>
          </View>
        </SafeAreaView>
        <Text style={[styles.heroTitle, { color: c.onInk }]}>{mt('onboarding.welcome.title')}</Text>
        {short ? null : (
          <Text variant="caption" style={[styles.heroBody, { color: c.onInkMuted }]}>
            {t('onboarding.welcome.body')}
          </Text>
        )}
      </View>

      <ScrollView style={styles.flex} contentContainerStyle={styles.main} accessibilityRole="radiogroup">
        <Text variant="subheading" style={styles.question}>
          {t('onboarding.welcome.question')}
        </Text>
        {ROLES.map((r, i) => (
          <Rise key={r.role} index={i + 1}>
            <RoleCard
              icon={r.icon}
              title={t(`onboarding.roles.${r.role}.title`)}
              hint={t(`onboarding.roles.${r.role}.hint`)}
              selected={role === r.role}
              onPress={() => setRole(r.role)}
            />
          </Rise>
        ))}
        <Pressable onPress={() => void openBusinessApp()} accessibilityRole="link" style={styles.business}>
          <Text variant="label" tone="link" center>
            {t('onboarding.welcome.business')}
          </Text>
        </Pressable>
      </ScrollView>

      <View style={styles.footer}>
        <Button label={t('onboarding.welcome.continue')} variant="primary" size="lg" fullWidth disabled={!role} onPress={next} />
      </View>
    </SafeAreaView>
  );
}

/** The brand's elevator-floors motif (flat, identity colours, no text): a shaft with 4 floor lights. */
function FloorsArt() {
  const c = useTheme().colors;
  return (
    <View pointerEvents="none" style={styles.art} importantForAccessibility="no-hide-descendants">
      <View style={[styles.shaft, { backgroundColor: c.ink2 }]}>
        <View style={[styles.light, { backgroundColor: c.action }]} />
        <View style={[styles.light, { backgroundColor: c.action }]} />
        <View style={[styles.light, styles.lightOn, { backgroundColor: c.signal }]} />
        <View style={[styles.light, { backgroundColor: c.ink }]} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  hero: { paddingHorizontal: 24, paddingBottom: 24, gap: 12, overflow: 'hidden' },
  heroTopLayer: { zIndex: 2 },
  heroTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingTop: 8, minHeight: 48 },
  wordmark: { fontSize: 22, fontWeight: '700', lineHeight: 30 },
  later: { minHeight: 44, minWidth: 44, justifyContent: 'center', alignItems: 'flex-end' },
  heroTitle: { fontSize: 24, fontWeight: '700', lineHeight: 34, maxWidth: 250 },
  heroBody: { maxWidth: 240, marginTop: -4 },
  art: { position: 'absolute', end: -10, top: 72, zIndex: 0, opacity: 0.9 },
  shaft: { width: 90, height: 160, alignItems: 'center', justifyContent: 'space-around', paddingVertical: 16 },
  light: { width: 24, height: 24, borderRadius: 12 },
  lightOn: { width: 30, height: 30, borderRadius: 15 },
  main: { padding: 20, gap: 12 },
  question: { fontSize: 17, marginBottom: 4 },
  business: { minHeight: 44, justifyContent: 'center', marginTop: 4 },
  footer: { paddingHorizontal: 20, paddingTop: 12, paddingBottom: 16 },
});
