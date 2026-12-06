/**
 * «تركيب وصيانة» on the customer and company Homes: the open market for
 * installation, repair, maintenance contracts and modernization (owner model
 * 2026-12-06: Montra does not install or maintain; verified technicians and
 * companies send offers with their own fees and the customer deals with them
 * directly). Copy mirrors the web InstallationSection / MaintenanceSection.
 * One surface (shadow-1, radius 16), rows split by dividers (no card in a card),
 * and the single reassurance line under the rows (premium ق١٠).
 */

import { Fragment } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { Divider, Icon, Text, elevation, listSeparator, useI18n, useTheme, type IconName } from '@montra/core';
import { technicianRequestHref } from '../services/technicianRequest';

interface ServiceRow {
  key: 'installation' | 'repair' | 'maintenance' | 'modernization';
  icon: IconName;
}

const ROWS: ServiceRow[] = [
  { key: 'installation', icon: 'business-outline' },
  { key: 'repair', icon: 'construct-outline' },
  { key: 'maintenance', icon: 'calendar-outline' },
  { key: 'modernization', icon: 'sparkles-outline' },
];

export function HomeServices() {
  const { t } = useI18n();
  const theme = useTheme();
  const c = theme.colors;
  return (
    <View style={styles.gap}>
      <View style={styles.headingGap}>
        <Text variant="subheading" accessibilityRole="header">
          {t('roleHome.services.title')}
        </Text>
        <Text variant="small" tone="muted">
          {t('roleHome.services.subtitle')}
        </Text>
      </View>
      <View style={[styles.card, { backgroundColor: c.card, borderRadius: theme.radius.lg }, elevation(1)]}>
        {ROWS.map((r, i) => {
          const title = t(`roleHome.services.${r.key}.title`);
          const hint = t(`roleHome.services.${r.key}.hint`);
          return (
            <Fragment key={r.key}>
              {i > 0 ? <Divider inset={72} /> : null}
              <Pressable
                onPress={() => router.push(technicianRequestHref({ service: r.key }))}
                accessibilityRole="button"
                accessibilityLabel={`${title}${listSeparator()}${hint}`}
                style={({ pressed }) => [styles.row, pressed ? { backgroundColor: c.background } : null]}
              >
                <View style={[styles.tile, { backgroundColor: c.actionSoft, borderRadius: theme.radius.md }]}>
                  <Icon name={r.icon} size={22} color={c.actionText} />
                </View>
                <View style={styles.flexGap}>
                  <Text variant="label">{title}</Text>
                  <Text variant="small" tone="muted" numberOfLines={1}>
                    {hint}
                  </Text>
                </View>
                <Icon name="chevron-forward" size={20} color={c.iconFaint} flipRTL />
              </Pressable>
            </Fragment>
          );
        })}
      </View>
      <View style={styles.free}>
        <Icon name="checkmark-circle-outline" size={20} color={c.success} />
        <Text variant="small" tone="muted" style={styles.flex}>
          {t('roleHome.services.free')}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  gap: { gap: 12 },
  headingGap: { gap: 4 },
  card: { overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 12, minHeight: 72 },
  tile: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  flexGap: { flex: 1, gap: 4 },
  free: { flexDirection: 'row', alignItems: 'center', gap: 8 },
});
