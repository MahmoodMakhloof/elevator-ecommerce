/**
 * The eight Home sections (docs/UX_IA.md §1 «الأقسام الثمانية»): Home is the
 * gateway to every service. Tiles reuse the bordered-card look of the Home
 * shortcuts (RequestActions) and the Store category grid; no new styling.
 * Guests open every section; sign-in is asked for only when sending.
 */

import { Pressable, StyleSheet, View } from 'react-native';
import { router, type Href } from 'expo-router';
import { Icon, SectionHeader, Text, listSeparator, useI18n, useTheme, type IconName } from '@montra/core';

interface Section {
  key: 'market' | 'store' | 'technicians' | 'tenders' | 'used' | 'projects' | 'studio' | 'pro';
  icon: IconName;
  href: string;
}

const SECTIONS: Section[] = [
  { key: 'market', icon: 'pricetag-outline', href: '/request/new' },
  { key: 'store', icon: 'storefront-outline', href: '/shop' },
  { key: 'technicians', icon: 'construct-outline', href: '/technicians' },
  { key: 'tenders', icon: 'hammer-outline', href: '/tender/new' },
  { key: 'used', icon: 'pricetags-outline', href: '/used' },
  { key: 'projects', icon: 'business-outline', href: '/project' },
  { key: 'studio', icon: 'cube-outline', href: '/project/studio' },
  { key: 'pro', icon: 'shield-checkmark-outline', href: '/settings/verification' },
];

export function HomeSections() {
  const { t } = useI18n();
  const theme = useTheme();
  const c = theme.colors;
  return (
    <View style={styles.gap}>
      <SectionHeader title={t('nav.sections.title')} />
      <View style={styles.grid}>
        {SECTIONS.map((s) => {
          const title = t(`nav.sections.${s.key}.title`);
          const hint = t(`nav.sections.${s.key}.hint`);
          return (
            <Pressable
              key={s.key}
              onPress={() => router.push(s.href as Href)}
              accessibilityRole="button"
              accessibilityLabel={`${title}${listSeparator()}${hint}`}
              style={({ pressed }) => [
                styles.tile,
                { borderColor: c.border, borderRadius: theme.radius.lg, backgroundColor: pressed ? c.muted : c.card },
              ]}
            >
              <Icon name={s.icon} size={24} color={c.primary} />
              <Text variant="label" numberOfLines={1}>
                {title}
              </Text>
              <Text variant="small" numberOfLines={2}>
                {hint}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  gap: { gap: 8 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  tile: { width: '48%', flexGrow: 1, borderWidth: 1, padding: 12, gap: 4, minHeight: 96 },
});
