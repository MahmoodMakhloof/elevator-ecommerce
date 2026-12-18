/**
 * S-Tech — the technician's Home. Ink header (greeting, «فني موثّق» + PRO,
 * bell) with the three quick actions: «صوّر واطلب سعرًا» (the hero: camera
 * opens the quick request), «بالصوت», «المتجر». Then «يحتاج ردك» (offers to
 * compare, on the floors), «شغل قريب منك» (provider jobs), then the platform tools once
 * (HomeFeatures: tenders, cabin studio, used, guides; no «technicians» card for a technician,
 * and no market card: the camera action is the quick request). The eight-tile index is gone:
 * it repeated the quick actions and the bottom tabs.
 */

import { Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Badge, Icon, Rise, Text, localizedName, useI18n, useReducedMotion, useSession, useTheme, type IconName } from '@montra/core';
import { BellButton, NeedsReplySection } from './HomeParts';
import { AnswersBanner, DraftBanner, VerifyBanner } from './HomeBanners';
import { HomeFeatures } from './HomeFeatures';
import { NearbyJobs } from './NearbyJobs';
import { SearchLauncher } from '../store/components/SearchBar';
import { firstName, greetingKey, type RoleHome } from './useRoleHome';

export function TechHome({ home, hasDraft }: { home: RoleHome; hasDraft: boolean }) {
  const theme = useTheme();
  const { t, locale } = useI18n();
  const c = theme.colors;
  const insets = useSafeAreaInsets();
  const user = useSession((s) => s.user);
  const name = firstName(user?.name);
  const origin = home.tech.data?.nearbyJobs?.origin;
  const city = origin ? localizedName(origin, locale) : null;
  const status = home.verified ? t('roleHome.tech.verified') : home.pending ? t('roleHome.tech.pending') : t('roleHome.tech.role');

  return (
    <ScrollView
      style={[styles.flex, { backgroundColor: c.background }]}
      contentContainerStyle={styles.content}
      refreshControl={home.signedIn ? <RefreshControl refreshing={home.requests.refreshing} onRefresh={() => void home.refresh()} tintColor={c.action} colors={[c.action]} /> : undefined}
    >
      <View style={[styles.header, { backgroundColor: c.ink, paddingTop: insets.top + 16 }]}>
        <View style={styles.headRow}>
          <View style={styles.flex}>
            <Text variant="subheading" style={{ color: c.onInk, fontSize: 17 }} accessibilityRole="header" numberOfLines={1}>
              {name ? t(`roleHome.greeting.${greetingKey()}`, { name }) : t(`roleHome.greetingNoName.${greetingKey()}`)}
            </Text>
            <View style={styles.statusRow}>
              <Text variant="small" style={{ color: c.onInkMuted }} numberOfLines={1}>
                {city ? `${status} · ${city}` : status}
              </Text>
              {home.verified ? <Badge label={t('onboarding.pro')} tone="onInk" size="sm" /> : null}
            </View>
          </View>
          <BellButton onInk />
        </View>
        {/* Search is how most visitors start: a pill that opens the store search (M-29). */}
        <SearchLauncher onPress={() => router.push('/shop/search')} />
        <View style={styles.quick}>
          <QuickAction
            primary
            icon="camera-outline"
            label={t('roleHome.tech.snap')}
            onPress={() => router.push({ pathname: '/request/new', params: { mode: 'camera' } })}
            index={0}
          />
          <QuickAction icon="mic-outline" label={t('roleHome.tech.voice')} onPress={() => router.push({ pathname: '/request/new', params: { mode: 'voice' } })} index={1} />
          <QuickAction icon="storefront-outline" label={t('roleHome.tech.store')} onPress={() => router.push('/shop')} index={2} />
        </View>
      </View>

      <View style={styles.body}>
        <AnswersBanner />
        {hasDraft ? <DraftBanner /> : null}
        {home.signedIn ? (
          <NeedsReplySection loading={home.requests.loading} needsReply={home.needsReply} open={home.open} newOffers={home.newOffers} startIndex={1} />
        ) : null}
        {!home.verified && !home.pending ? <VerifyBanner /> : null}
        {home.signedIn ? <NearbyJobs tech={home.tech} /> : null}
        <HomeFeatures exclude={['techs']} inset={16} />
      </View>
    </ScrollView>
  );
}

function QuickAction({ icon, label, onPress, primary, index }: { icon: IconName; label: string; onPress: () => void; primary?: boolean; index: number }) {
  const theme = useTheme();
  const reduce = useReducedMotion();
  const c = theme.colors;
  return (
    <Rise index={index} style={primary ? styles.quickPrimary : styles.quickItem}>
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={label}
        style={({ pressed }) => [
          styles.quickBtn,
          primary ? styles.quickBtnPrimary : styles.quickBtnSmall,
          { backgroundColor: primary ? c.action : c.ink2, borderRadius: theme.radius.md },
          pressed && !reduce ? { transform: [{ scale: theme.motion.pressScale }] } : null,
          pressed && reduce ? { opacity: 0.85 } : null,
        ]}
      >
        <Icon name={icon} size={primary ? 24 : 22} color={c.onInk} />
        <Text variant="label" numberOfLines={1} style={{ color: c.onInk, fontSize: primary ? 15 : 13 }}>
          {label}
        </Text>
      </Pressable>
    </Rise>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { flexGrow: 1, paddingBottom: 88 },
  header: { paddingHorizontal: 16, paddingBottom: 20, gap: 16 },
  headRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  statusRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 4 },
  quick: { flexDirection: 'row', gap: 8 },
  quickPrimary: { flex: 2 },
  quickItem: { flex: 1 },
  quickBtn: { height: 76, justifyContent: 'center', gap: 4 },
  quickBtnPrimary: { alignItems: 'flex-start', paddingHorizontal: 16 },
  quickBtnSmall: { alignItems: 'center', gap: 8 },
  body: { padding: 16, gap: 24 },
});
