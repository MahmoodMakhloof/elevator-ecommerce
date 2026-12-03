/**
 * OWNER: agent "customer-market" — Home tab: camera-first "اطلب قطعة" entry (photo/voice/chips) + shortcuts.
 * Order matters on a small screen: the camera button is reachable without
 * scrolling; then the user's open requests (signed in), a pending draft,
 * the 3-step explanation, and the verification invitation.
 * Guests see everything; sign-in is only asked when sending a request.
 */

import { useCallback, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { ListItem, Screen, Text, isCustomer, marketApi, useApi, useI18n, useSession } from '@montra/core';
import { hasContent, loadDraft } from '../../src/features/market/draft';
import { DraftBanner, VerifyBanner } from '../../src/features/home/HomeBanners';
import { HowItWorks } from '../../src/features/home/HowItWorks';
import { LatestRequests } from '../../src/features/home/LatestRequests';
import { RequestActions } from '../../src/features/home/RequestActions';

export default function HomeScreen() {
  const { t } = useI18n();
  const user = useSession((s) => s.user);
  const signedIn = useSession((s) => s.status === 'signedIn');
  const latest = useApi(() => marketApi.listMyRequests({ page: 1, limit: 10 }), [], { enabled: signedIn });
  const [hasDraft, setHasDraft] = useState(false);
  const focusedOnce = useRef(false);
  const latestRef = useRef(latest);
  latestRef.current = latest;
  const signedInRef = useRef(signedIn);
  signedInRef.current = signedIn;

  // Coming back from a request or the form: refresh counts and the draft hint.
  useFocusEffect(
    useCallback(() => {
      loadDraft()
        .then((d) => setHasDraft(hasContent(d)))
        .catch(() => undefined);
      if (focusedOnce.current && signedInRef.current) void latestRef.current.refresh();
      focusedOnce.current = true;
    }, []),
  );

  // Guests and unverified customers (TRADER accounts cannot apply).
  const showVerify = !signedIn || (isCustomer(user) && !user?.proType);

  return (
    <Screen scroll refreshing={latest.refreshing} onRefresh={signedIn ? () => void latest.refresh() : undefined}>
      <View style={styles.hero}>
        <Text variant="title" accessibilityRole="header">
          {t('home.heroTitle')}
        </Text>
        <Text variant="caption">{t('home.heroSubtitle')}</Text>
      </View>
      {/* «محتاج إيه؟»: one entry that routes to a quote, «اطلب فني» or a tender (no tab change: tabs are foundation-owned) */}
      <ListItem
        leading="compass-outline"
        title={t('need.homeTitle')}
        subtitle={t('need.homeHint')}
        chevron
        onPress={() => router.push('/need')}
      />
      <RequestActions />
      {/* PROVIDERS: «اطلب فني» — the directory of verified technicians and companies */}
      <ListItem
        leading="construct-outline"
        title={t('services.hub.title')}
        subtitle={t('services.hub.browse')}
        chevron
        onPress={() => router.push('/technicians')}
      />
      {hasDraft ? <DraftBanner /> : null}
      {signedIn ? (
        <LatestRequests
          items={latest.data?.items}
          loading={latest.loading}
          error={latest.error}
          onRetry={() => void latest.reload()}
        />
      ) : null}
      <HowItWorks />
      {showVerify ? <VerifyBanner /> : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  hero: { gap: 4 },
});
