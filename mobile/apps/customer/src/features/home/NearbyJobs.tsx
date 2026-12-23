/**
 * «شغل قريب منك» (S-Tech): «اطلب فني» jobs sent to this technician, nearest
 * first — from GET /home/technician `nearbyJobs` (API v2), or on an older API
 * servicesApi.providerInbox (tab new, the same list as /provider; also how the
 * company Home gets them). Each row: a tile (amber when urgent), the full title,
 * «عاجل · 2.3 كم · منذ 10 دقائق» (distance when the API sends `distanceKm`),
 * «قدّم عرضًا». A verified technician or company without a service profile gets one row
 * that opens the profile form itself (a second «أنشئ ملفك» page in between said nothing new).
 */

import { Pressable, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import {
  Button,
  Divider,
  Icon,
  SkeletonBox,
  Text,
  elevation,
  formatNumber,
  inReadingOrder,
  relativeTime,
  servicesApi,
  useApi,
  useI18n,
  useSession,
  useTheme,
  type TechnicianHome,
  type UseApiResult,
} from '@montra/core';
import { SectionTitle } from './HomeParts';

interface Row {
  id: string;
  title: string;
  urgent: boolean;
  createdAt: string;
  distanceKm?: number | null;
}

/** `hideEmpty`: no section at all while no job waits (the company Home, where jobs are one source among others). */
export function NearbyJobs({ tech, hideEmpty = false }: { tech: UseApiResult<TechnicianHome | null>; hideEmpty?: boolean }) {
  const theme = useTheme();
  const { t, locale } = useI18n();
  const c = theme.colors;
  const user = useSession((s) => s.user);
  // The summary answers first; `undefined` data = still loading or the call failed.
  const summary = tech.data;
  const fromSummary = summary !== undefined && summary !== null;
  // With a service profile, not only verified: until it exists no job reaches the account, and this row says so.
  const provider = fromSummary ? !!summary.nearbyJobs : !!user?.serviceProviderId;
  const legacy = useApi((signal) => servicesApi.providerInbox({ tab: 'new', page: 1, limit: 3 }, signal), [user?.id], {
    enabled: !tech.loading && !fromSummary && !!user?.serviceProviderId,
  });
  const jobs = fromSummary ? tech : legacy;
  const items: Row[] = fromSummary
    ? (summary.nearbyJobs?.items ?? []).filter((j) => !j.offered).slice(0, 3)
    : (legacy.data?.items ?? []);

  const header = <SectionTitle title={t('roleHome.tech.nearby')} action={provider ? { label: t('roleHome.all'), onPress: () => router.push('/provider') } : undefined} />;

  if (!provider) {
    return (
      <View style={styles.gap}>
        {header}
        <Pressable
          onPress={() => router.push(user?.serviceProviderId ? '/provider' : '/provider/edit')}
          accessibilityRole="button"
          style={({ pressed }) => [styles.setup, { backgroundColor: pressed ? c.background : c.card, borderRadius: theme.radius.lg }, elevation(1)]}
        >
          <View style={[styles.tile, { backgroundColor: c.actionSoft, borderRadius: theme.radius.md }]}>
            <Icon name="construct-outline" size={20} color={c.actionText} />
          </View>
          <View style={styles.flex}>
            <Text variant="label">{t('roleHome.tech.setupTitle')}</Text>
            <Text variant="small" tone="muted">
              {t(user?.proType === 'COMPANY' ? 'roleHome.company.setupBody' : 'roleHome.tech.setupBody')}
            </Text>
          </View>
          <Icon name="chevron-forward" size={20} color={c.iconFaint} flipRTL />
        </Pressable>
      </View>
    );
  }

  if (hideEmpty && !items.length) return null;

  if (jobs.error) {
    return (
      <View style={styles.gap}>
        {header}
        <Pressable onPress={() => void jobs.reload()} accessibilityRole="button" style={[styles.setup, { backgroundColor: c.card, borderRadius: theme.radius.lg }, elevation(1)]}>
          <Icon name="cloud-offline-outline" size={20} color={c.textMuted} />
          <Text variant="small" tone="muted" style={styles.flex}>
            {t('roleHome.loadFailed')}
          </Text>
          <Text variant="label" tone="link">
            {t('common.retry')}
          </Text>
        </Pressable>
      </View>
    );
  }

  return (
    <View style={styles.gap}>
      {header}
      <View style={[styles.list, { backgroundColor: c.card, borderRadius: theme.radius.lg }, elevation(1)]}>
        {jobs.loading || tech.loading ? (
          [0, 1, 2].map((i) => (
            <View key={i} style={styles.row}>
              <SkeletonBox width={40} height={40} />
              <View style={styles.flex}>
                <SkeletonBox width="70%" height={14} />
                <SkeletonBox width="50%" height={12} style={styles.skelGap} />
              </View>
            </View>
          ))
        ) : items.length === 0 ? (
          <View style={styles.row}>
            <Icon name="checkmark-done-outline" size={20} color={c.textMuted} />
            <Text variant="small" tone="muted" style={styles.flex}>
              {t('roleHome.tech.noJobs')}
            </Text>
          </View>
        ) : (
          items.map((j, i) => {
            const meta = [
              j.distanceKm !== null && j.distanceKm !== undefined ? t('roleHome.km', { km: formatNumber(j.distanceKm, 1) }) : null,
              relativeTime(j.createdAt, t),
            ]
              .filter(Boolean)
              .join(' · ');
            const open = () => router.push({ pathname: '/provider/job/[id]', params: { id: j.id } });
            return (
              <View key={j.id}>
                {i > 0 ? <Divider /> : null}
                {/* The whole row opens the job; a screen reader gets the text and the one button. */}
                <Pressable onPress={open} accessible={false} style={({ pressed }) => [styles.row, pressed && { backgroundColor: c.background, borderRadius: theme.radius.lg }]}>
                  <View style={[styles.tile, { backgroundColor: j.urgent ? c.signalSoft : c.actionSoft, borderRadius: theme.radius.sm }]}>
                    <Icon name={j.urgent ? 'flash-outline' : 'construct-outline'} size={22} color={j.urgent ? c.signalSoftText : c.actionText} />
                  </View>
                  <View style={styles.text}>
                    <Text variant="bodyStrong" numberOfLines={2} style={styles.title}>
                      {inReadingOrder(j.title, locale)}
                    </Text>
                    <Text variant="small" tone="muted" numberOfLines={1} tabular style={styles.meta}>
                      {j.urgent ? (
                        <Text variant="small" style={[styles.meta, styles.urgent, { color: c.signalSoftText }]}>
                          {t('roleHome.tech.urgent')}
                        </Text>
                      ) : null}
                      {j.urgent && meta ? ' · ' : ''}
                      {meta}
                    </Text>
                  </View>
                  <Button
                    label={t('roleHome.tech.offer')}
                    variant="actionOutline"
                    size="sm"
                    accessibilityLabel={`${t('roleHome.tech.offer')}: ${j.title}`}
                    style={styles.button}
                    onPress={open}
                  />
                </Pressable>
              </View>
            );
          })
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  gap: { gap: 12 },
  list: {},
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, paddingHorizontal: 16, minHeight: 72 },
  setup: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16 },
  tile: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  flex: { flex: 1, gap: 4 },
  text: { flex: 1, minWidth: 0 },
  title: { fontWeight: '700' },
  meta: { fontSize: 13 },
  urgent: { fontWeight: '700' },
  button: { minHeight: 44, borderRadius: 12 },
  skelGap: { marginTop: 4 },
});
