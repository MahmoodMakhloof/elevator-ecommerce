/**
 * «شغل قريب منك» (S-Tech): «اطلب فني» jobs sent to this technician, nearest
 * first — from GET /home/technician `nearbyJobs` (API v2), or on an older API
 * servicesApi.providerInbox (tab new, the same list as /provider). Each row:
 * category tile, title, «اطلب فني · 2.3 كم · منذ 10 دقائق» (distance when the
 * API sends `distanceKm`), «قدّم عرضًا». Technicians without a provider profile
 * get one row that opens the provider area (set up / verify).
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
  isServiceProvider,
  relativeTime,
  servicesApi,
  useApi,
  useI18n,
  useSession,
  useTheme,
  type TechnicianHome,
  type UseApiResult,
} from '@montra/core';

interface Row {
  id: string;
  title: string;
  urgent: boolean;
  createdAt: string;
  distanceKm?: number | null;
}

export function NearbyJobs({ tech }: { tech: UseApiResult<TechnicianHome | null> }) {
  const theme = useTheme();
  const { t } = useI18n();
  const c = theme.colors;
  const user = useSession((s) => s.user);
  // The summary answers first; `undefined` data = still loading or the call failed.
  const summary = tech.data;
  const fromSummary = summary !== undefined && summary !== null;
  const provider = fromSummary ? !!summary.nearbyJobs : isServiceProvider(user);
  const legacy = useApi((signal) => servicesApi.providerInbox({ tab: 'new', page: 1, limit: 3 }, signal), [user?.id], {
    enabled: !tech.loading && !fromSummary && isServiceProvider(user),
  });
  const jobs = fromSummary ? tech : legacy;
  const items: Row[] = fromSummary
    ? (summary.nearbyJobs?.items ?? []).filter((j) => !j.offered).slice(0, 3)
    : (legacy.data?.items ?? []);

  const header = (
    <View style={styles.header}>
      <Text variant="subheading" accessibilityRole="header">
        {t('roleHome.tech.nearby')}
      </Text>
      {provider ? (
        <Pressable onPress={() => router.push('/provider')} accessibilityRole="link" style={styles.all}>
          <Text variant="label" tone="link">
            {t('roleHome.all')}
          </Text>
        </Pressable>
      ) : null}
    </View>
  );

  if (!provider) {
    return (
      <View style={styles.gap}>
        {header}
        <Pressable
          onPress={() => router.push('/provider')}
          accessibilityRole="button"
          style={({ pressed }) => [styles.setup, { backgroundColor: pressed ? c.background : c.card, borderRadius: theme.radius.lg }, elevation(1)]}
        >
          <View style={[styles.tile, { backgroundColor: c.actionSoft, borderRadius: theme.radius.md }]}>
            <Icon name="construct-outline" size={20} color={c.actionText} />
          </View>
          <View style={styles.flex}>
            <Text variant="label">{t('roleHome.tech.setupTitle')}</Text>
            <Text variant="small" tone="muted">
              {t('roleHome.tech.setupBody')}
            </Text>
          </View>
          <Icon name="chevron-forward" size={20} color={c.iconFaint} flipRTL />
        </Pressable>
      </View>
    );
  }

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
              t('roleHome.tech.jobKind'),
              j.distanceKm !== null && j.distanceKm !== undefined ? t('roleHome.km', { km: formatNumber(j.distanceKm, 1) }) : null,
              relativeTime(j.createdAt, t),
            ]
              .filter(Boolean)
              .join(' · ');
            return (
              <View key={j.id}>
                {i > 0 ? <Divider /> : null}
                <View style={styles.row}>
                  <View style={[styles.tile, { backgroundColor: c.actionSoft, borderRadius: theme.radius.md }]}>
                    <Icon name={j.urgent ? 'flash-outline' : 'construct-outline'} size={20} color={c.actionText} />
                  </View>
                  <View style={styles.flex}>
                    <Text variant="label" numberOfLines={1}>
                      {j.title}
                    </Text>
                    <Text variant="small" tone="muted" numberOfLines={1} tabular>
                      {meta}
                    </Text>
                  </View>
                  <Button
                    label={t('roleHome.tech.offer')}
                    variant="actionOutline"
                    size="sm"
                    accessibilityLabel={`${t('roleHome.tech.offer')}: ${j.title}`}
                    onPress={() => router.push({ pathname: '/provider/job/[id]', params: { id: j.id } })}
                  />
                </View>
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
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  all: { minHeight: 44, minWidth: 44, justifyContent: 'center', alignItems: 'flex-end' },
  list: {},
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, paddingHorizontal: 16, minHeight: 64 },
  setup: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16 },
  tile: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  flex: { flex: 1, gap: 4 },
  skelGap: { marginTop: 4 },
});
