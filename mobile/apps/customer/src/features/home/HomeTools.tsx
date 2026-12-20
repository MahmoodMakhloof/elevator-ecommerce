/**
 * «أدوات مجانية» on the customer Home (web v12 ToolsSection parity): the price
 * calculator, the spec → bill of materials tool, the fault codes and the
 * maintenance guides, one tap each, before any request. Design canvas (2026-12-20):
 * picture cards in a row that swipes.
 */
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import { router, type Href } from 'expo-router';
import { Icon, Text, elevation, useI18n, useTheme, type IconName } from '@montra/core';
import { SectionTitle } from './HomeParts';

type ToolKey = 'calculator' | 'bom' | 'faults' | 'guides';
const TOOLS: Array<{ key: ToolKey; href: Href; icon: IconName }> = [
  { key: 'calculator', href: '/project/calculator', icon: 'calculator-outline' },
  { key: 'bom', href: '/project/tool', icon: 'list-outline' },
  { key: 'faults', href: '/fault-codes', icon: 'hardware-chip-outline' },
  { key: 'guides', href: '/guides', icon: 'book-outline' },
];

// The web's tool pictures (design canvas), rasterised from frontend-client ToolArt.
const ART: Record<ToolKey, number> = {
  calculator: require('../../../assets/home/tool-calculator.png'),
  bom: require('../../../assets/home/tool-bom.png'),
  faults: require('../../../assets/home/tool-faults.png'),
  guides: require('../../../assets/home/tool-guides.png'),
};

export function HomeTools() {
  const { t } = useI18n();
  const theme = useTheme();
  const c = theme.colors;
  return (
    <View style={styles.block}>
      <SectionTitle title={t('roleHome.customer.tools.title')} />
      {/* Design canvas: a row of picture cards (title + action) that swipes. */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row} style={styles.bleed}>
        {TOOLS.map((tool) => {
          const label = t(`roleHome.customer.tools.${tool.key}`);
          return (
            <Pressable
              key={tool.key}
              onPress={() => router.push(tool.href)}
              accessibilityRole="button"
              accessibilityLabel={label}
              style={({ pressed }) => [styles.card, { backgroundColor: pressed ? c.background : c.card, borderRadius: theme.radius.lg }, elevation(1)]}
            >
              <Image source={ART[tool.key]} style={styles.art} contentFit="cover" accessible={false} />
              <View style={styles.body}>
                <Text variant="label" numberOfLines={2} style={styles.title}>
                  {label}
                </Text>
                <View style={styles.cta}>
                  <Text variant="small" tone="link" style={styles.ctaText}>
                    {t('roleHome.customer.tools.open')}
                  </Text>
                  <Icon name="chevron-forward" size={14} color={c.actionText} flipRTL />
                </View>
              </View>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  block: { gap: 12 },
  // The row runs to the screen edges (the Home's 20 inset), cards keep it inside.
  bleed: { marginHorizontal: -20 },
  row: { gap: 12, paddingHorizontal: 20, paddingBottom: 4 },
  card: { width: 176, overflow: 'hidden' },
  art: { width: '100%', aspectRatio: 2 },
  body: { padding: 12, gap: 6, flexGrow: 1 },
  title: { minHeight: 40 },
  cta: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  ctaText: { fontWeight: '600' },
});
