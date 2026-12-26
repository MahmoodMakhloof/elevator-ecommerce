/**
 * The platform's tools a technician or a company uses in its own work: a tile each, at the end of their Home. The guide
 * has its own block above (HomeGuide); tenders and jobs are not here because the Home already has them (shortcut, tile,
 * «شغل قريب منك»), nor is a tool the hero's shortcuts already open.
 *
 * Worded for the trade, not for a building owner. Year-1 truth: Montra does not install or maintain; a verified factory
 * makes the cabin and the customer's technician installs it.
 */

import { Pressable, StyleSheet, View } from 'react-native';
import { router, type Href } from 'expo-router';
import { Icon, Text, elevation, pilotApi, useI18n, useTheme, type IconName, type PilotSection, type ProType } from '@montra/core';
import { SectionTitle } from './HomeParts';
import { usePilot } from './usePilot';

type ToolKey = 'cabin' | 'used' | 'calculator' | 'bom' | 'faults';

const TOOLS: Array<{ key: ToolKey; href: Href; icon: IconName; section?: PilotSection; for?: ProType }> = [
  { key: 'cabin', href: '/project/studio', icon: 'color-palette-outline', section: 'studio' },
  { key: 'used', href: '/used', icon: 'pricetag-outline', section: 'used' },
  { key: 'calculator', href: '/project/calculator', icon: 'calculator-outline' },
  { key: 'bom', href: '/project/tool', icon: 'list-outline', for: 'TECHNICIAN' },
  { key: 'faults', href: '/fault-codes', icon: 'hardware-chip-outline', for: 'COMPANY' },
];

export function HomeFeatures({ role }: { role: ProType }) {
  const { t } = useI18n();
  const theme = useTheme();
  const c = theme.colors;
  const pilot = usePilot();
  const tools = TOOLS.filter((x) => (!x.section || pilotApi.isSectionOpen(pilot, x.section)) && (!x.for || x.for === role));
  return (
    <View style={styles.block}>
      <SectionTitle title={t(`roleHome.tools.title${role}`)} />
      <View style={styles.grid}>
        {tools.map((x) => (
          <Pressable
            key={x.key}
            onPress={() => router.push(x.href)}
            accessibilityRole="button"
            accessibilityLabel={`${t(`roleHome.tools.${x.key}.tag`)}. ${t(`roleHome.tools.${x.key}.title`)}`}
            style={({ pressed }) => [styles.tile, { backgroundColor: pressed ? c.background : c.card, borderRadius: theme.radius.lg }, elevation(1)]}
          >
            <View style={[styles.icon, { backgroundColor: c.actionSoft, borderRadius: theme.radius.md }]}>
              <Icon name={x.icon} size={20} color={c.actionText} />
            </View>
            <View style={styles.words}>
              <Text variant="bodyStrong" numberOfLines={1} style={styles.title}>
                {t(`roleHome.tools.${x.key}.tag`)}
              </Text>
              <Text variant="small" tone="muted" numberOfLines={2}>
                {t(`roleHome.tools.${x.key}.title`)}
              </Text>
            </View>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  block: { gap: 12 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  tile: { flexBasis: '45%', flexGrow: 1, padding: 14, gap: 10 },
  icon: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  words: { gap: 2 },
  title: { fontWeight: '700' },
});
