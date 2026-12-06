/**
 * The eight Home sections (docs/UX_IA.md §1 «الأقسام الثمانية»): every role
 * Home ends with them, so no service is more than one tap away. Premium
 * surface: white tiles on shadow-1 (no border), radius 16, padding 16.
 * Guests open every section; sign-in is asked for only when sending.
 */

import { Pressable, StyleSheet, View } from 'react-native';
import { router, type Href } from 'expo-router';
import { Icon, Text, elevation, listSeparator, useI18n, useTheme, type IconName } from '@montra/core';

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
      <Text variant="subheading" accessibilityRole="header">
        {t('nav.sections.title')}
      </Text>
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
                { borderRadius: theme.radius.lg, backgroundColor: pressed ? c.background : c.card },
                elevation(1),
              ]}
            >
              <Icon name={s.icon} size={24} color={c.actionText} />
              <Text variant="label" numberOfLines={1}>
                {title}
              </Text>
              <Text variant="small" tone="muted" numberOfLines={2}>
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
  gap: { gap: 12 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  tile: { width: '46%', flexGrow: 1, padding: 16, gap: 4, minHeight: 104 },
});
