/**
 * S-Customer — the building owner's / guest's Home: calm and guided. The
 * question as the hero («كيف نساعدك في مصعدك؟»), the illustrated ink card, three
 * paths (broken elevator → «اطلب فني», a spare part → quick request, a new
 * elevator → projects), and the trust lines. Signed-in owners also see their
 * requests that need a reply. «تركيب وصيانة» (HomeServices) opens the open-market
 * technician request per service. HomeDiscover (web home parity: categories, parts,
 * Cabin Studio, projects, brands, clients, rating) loads after the first paint.
 * Guests get «تسجيل الدخول» in the header. «جرّب مونترا» (HomeShowcase) follows
 * the paths: the features as scenes (v7 motion).
 */

import { Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { router, type Href } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button, Icon, Rise, Text, elevation, useI18n, useTheme, type IconName } from '@montra/core';
import { useRequireAuth } from '../../lib/auth';
import { CartButton } from '../store/components/CartButton';
import { ElevatorArt } from './ElevatorArt';
import { BellButton, NeedsReplySection } from './HomeParts';
import { AnswersBanner, DraftBanner } from './HomeBanners';
import { HomeSections } from './HomeSections';
import { HomeDiscover } from './HomeDiscover';
import { HomeServices } from './HomeServices';
import { HomeShowcase } from './HomeShowcase';
import type { RoleHome } from './useRoleHome';

interface Path {
  key: 'broken' | 'part' | 'build';
  icon: IconName;
  href: Href;
  tone: 'signal' | 'action' | 'muted';
}

const PATHS: Path[] = [
  { key: 'broken', icon: 'construct-outline', href: '/technicians/request', tone: 'signal' },
  { key: 'part', icon: 'camera-outline', href: '/request/new', tone: 'action' },
  { key: 'build', icon: 'business-outline', href: '/project', tone: 'muted' },
];

const TRUST = ['verified', 'free', 'private'] as const;

export function CustomerHome({ home, hasDraft, inCart }: { home: RoleHome; hasDraft: boolean; inCart: number }) {
  const theme = useTheme();
  const { t } = useI18n();
  const c = theme.colors;
  const insets = useSafeAreaInsets();
  const requireAuth = useRequireAuth();
  const tile = (tone: Path['tone']) =>
    tone === 'signal' ? { bg: c.signalSoft, fg: c.signalStrong } : tone === 'action' ? { bg: c.actionSoft, fg: c.actionText } : { bg: c.muted, fg: c.text };

  return (
    <ScrollView
      style={[styles.flex, { backgroundColor: c.background }]}
      contentContainerStyle={[styles.content, { paddingTop: insets.top + 16 }]}
      refreshControl={home.signedIn ? <RefreshControl refreshing={home.requests.refreshing} onRefresh={() => void home.refresh()} tintColor={c.action} colors={[c.action]} /> : undefined}
    >
      <View style={styles.header}>
        <Text style={[styles.wordmark, { color: c.ink }]}>{t('onboarding.brand')}</Text>
        <View style={styles.headerEnd}>
          {inCart > 0 ? <CartButton /> : null}
          {home.signedIn ? (
            <BellButton />
          ) : (
            <Button label={t('roleHome.customer.signIn')} variant="outline" size="sm" onPress={() => requireAuth()} />
          )}
        </View>
      </View>

      <View style={styles.intro}>
        <Text style={[styles.h1, { color: c.text }]} accessibilityRole="header">
          {t('roleHome.customer.title')}
        </Text>
        <Text variant="caption" tone="muted">
          {t('roleHome.customer.subtitle')}
        </Text>
      </View>

      <Rise index={0}>
        <View style={[styles.hero, { backgroundColor: c.ink, borderRadius: theme.radius.xl }]}>
          <View style={styles.heroText}>
            <Text style={[styles.heroTitle, { color: c.onInk }]}>{t('roleHome.customer.heroTitle')}</Text>
            <Text variant="small" style={{ color: c.onInkMuted }}>
              {t('roleHome.customer.heroBody')}
            </Text>
          </View>
          <View style={styles.heroArt}>
            <ElevatorArt size={136} />
          </View>
        </View>
      </Rise>

      <AnswersBanner />
      {hasDraft ? <DraftBanner /> : null}
      {home.signedIn ? <NeedsReplySection loading={home.requests.loading} needsReply={home.needsReply} open={[]} max={1} startIndex={1} /> : null}

      {PATHS.map((p, i) => {
        const look = tile(p.tone);
        const title = t(`roleHome.customer.paths.${p.key}.title`);
        const hint = t(`roleHome.customer.paths.${p.key}.hint`);
        return (
          <Rise key={p.key} index={i + 1}>
            <Pressable
              onPress={() => router.push(p.href)}
              accessibilityRole="button"
              accessibilityLabel={`${title}. ${hint}`}
              style={({ pressed }) => [styles.path, { backgroundColor: pressed ? c.background : c.card, borderRadius: theme.radius.lg }, elevation(1)]}
            >
              <View style={[styles.pathTile, { backgroundColor: look.bg, borderRadius: theme.radius.md }]}>
                <Icon name={p.icon} size={30} color={look.fg} />
              </View>
              <View style={styles.flexGap}>
                <Text variant="bodyStrong" style={styles.pathTitle}>
                  {title}
                </Text>
                <Text variant="small" tone="muted" style={styles.pathHint}>
                  {hint}
                </Text>
              </View>
              <Icon name="chevron-forward" size={20} color={c.iconFaint} flipRTL />
            </Pressable>
          </Rise>
        );
      })}

      {/* v7 motion: «جرّب مونترا» — each feature as a short scene, a tap opens it. */}
      <HomeShowcase />

      <HomeServices />

      <View style={[styles.trust, { backgroundColor: c.card, borderRadius: theme.radius.lg }, elevation(1)]}>
        {TRUST.map((k) => (
          <View key={k} style={styles.trustRow}>
            <Icon name="checkmark-circle-outline" size={20} color={c.success} />
            <Text variant="small" style={styles.flex}>
              {t(`roleHome.customer.trust.${k}`)}
            </Text>
          </View>
        ))}
      </View>

      <HomeDiscover spaced />

      <HomeSections />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  flexGap: { flex: 1, gap: 4 },
  content: { flexGrow: 1, paddingHorizontal: 20, paddingBottom: 88, gap: 12 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 44 },
  headerEnd: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  wordmark: { fontSize: 22, fontWeight: '700', lineHeight: 30 },
  intro: { gap: 8, marginTop: 12 },
  h1: { fontSize: 26, fontWeight: '700', lineHeight: 35 },
  hero: { height: 136, overflow: 'hidden', flexDirection: 'row', alignItems: 'center' },
  heroText: { flex: 1, paddingHorizontal: 20, gap: 8, maxWidth: 210 },
  heroTitle: { fontSize: 17, fontWeight: '700', lineHeight: 24 },
  heroArt: { position: 'absolute', end: 8, bottom: 0 },
  path: { flexDirection: 'row', alignItems: 'center', gap: 16, paddingVertical: 12, paddingHorizontal: 16, minHeight: 92 },
  pathTile: { width: 68, height: 68, alignItems: 'center', justifyContent: 'center' },
  pathTitle: { fontSize: 16 },
  pathHint: { fontSize: 13, lineHeight: 21 },
  trust: { padding: 16, gap: 12 },
  trustRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
});
