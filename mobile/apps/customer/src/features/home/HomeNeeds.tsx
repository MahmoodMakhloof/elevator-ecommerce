/**
 * «ماذا تحتاج اليوم؟»: the four services as four low tiles (text beside its picture), then
 * one row with the three quick links. The eight chips above the tiles are gone: they led to
 * the same screens («فني أو شركة» asks which service: installation, maintenance, a fault).
 * A service that is closed in the pilot area is hidden.
 */

import { Pressable, StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import { router, type Href } from 'expo-router';
import { Icon, Text, elevation, lightColors, pilotApi, useI18n, useTheme, type IconName, type PilotSection } from '@montra/core';
import { useNarrow } from './HomeParts';
import { usePilot } from './usePilot';

type NeedKey = 'part' | 'tech' | 'tender' | 'cabin';
// The web's service pictures (frontend-client ServiceArt), cropped to a tall panel; `bg` is the
// picture's own flat background (the same in dark mode), so the panel can take any width.
const ART: Record<NeedKey, { source: number; bg: string }> = {
  part: { source: require('../../../assets/home/need-part.png'), bg: lightColors.actionSoft },
  tech: { source: require('../../../assets/home/need-tech.png'), bg: lightColors.signalSoft },
  tender: { source: require('../../../assets/home/need-tender.png'), bg: lightColors.successSoft },
  cabin: { source: require('../../../assets/home/need-cabin.png'), bg: lightColors.divider },
};
const NEEDS: Array<{ key: NeedKey; href: Href; testID: string; section?: PilotSection }> = [
  { key: 'part', href: '/request/new', testID: 'home-quote-cta' },
  { key: 'tech', href: '/technicians/request', testID: 'home-tech-cta', section: 'technicians' },
  { key: 'tender', href: '/tender', testID: 'home-tender-cta', section: 'tenders' },
  { key: 'cabin', href: '/project/studio', testID: 'home-cabin-cta', section: 'studio' },
];
const LINKS: Array<{ key: 'price' | 'used' | 'faults'; href: Href; icon: IconName }> = [
  { key: 'price', href: '/project/calculator', icon: 'calculator-outline' },
  { key: 'used', href: '/used', icon: 'pricetag-outline' },
  { key: 'faults', href: '/fault-codes', icon: 'hardware-chip-outline' },
];

export function HomeNeeds() {
  const { t } = useI18n();
  const theme = useTheme();
  const pilot = usePilot();
  const narrow = useNarrow();
  const c = theme.colors;
  const needs = NEEDS.filter((n) => !n.section || pilotApi.isSectionOpen(pilot, n.section));

  return (
    <View style={styles.block}>
      <Text variant="subheading" accessibilityRole="header">
        {t('roleHome.customer.services.title')}
      </Text>
      <View style={styles.grid}>
        {needs.map((n) => {
          const label = t(`roleHome.customer.services.${n.key}`);
          const cta = t(`roleHome.customer.services.cta.${n.key}`);
          return (
            <Pressable
              key={n.key}
              onPress={() => router.push(n.href)}
              accessibilityRole="button"
              accessibilityLabel={label}
              accessibilityHint={cta}
              testID={n.testID}
              style={({ pressed }) => [styles.tile, { backgroundColor: pressed ? c.background : c.card, borderRadius: theme.radius.lg }, elevation(1)]}
            >
              <View style={[styles.text, narrow && styles.textNarrow]}>
                <Text variant="bodyStrong" numberOfLines={2} style={styles.title}>
                  {label}
                </Text>
                <Text variant="small" tone="link" numberOfLines={2} style={styles.cta}>
                  {cta}
                </Text>
              </View>
              {/* The frame clips the picture to the tile's corners; the tile itself must not clip (iOS draws its shadow outside). */}
              <View style={[styles.art, narrow && styles.artNarrow, { backgroundColor: ART[n.key].bg, borderTopEndRadius: theme.radius.lg, borderBottomEndRadius: theme.radius.lg }]}>
                <Image source={ART[n.key].source} style={styles.fill} contentFit="contain" accessible={false} />
              </View>
            </Pressable>
          );
        })}
      </View>
      <View style={[styles.links, { backgroundColor: c.card, borderRadius: theme.radius.md }, elevation(1)]}>
        {LINKS.map((l, i) => {
          const label = t(`roleHome.customer.links.${l.key}`);
          return (
            <Pressable
              key={l.key}
              onPress={() => router.push(l.href)}
              accessibilityRole="button"
              accessibilityLabel={label}
              style={({ pressed }) => [styles.link, narrow && styles.linkNarrow, i > 0 && { borderStartWidth: 1, borderStartColor: c.divider }, pressed && { opacity: 0.6 }]}
            >
              <Icon name={l.icon} size={narrow ? 16 : 18} color={c.actionText} />
              <Text variant="small" numberOfLines={2} style={[styles.linkText, { color: c.text }]}>
                {label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  block: { gap: 12 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  tile: { flexBasis: '46%', flexGrow: 1, minHeight: 84, flexDirection: 'row' },
  text: { flex: 1, paddingStart: 12, paddingVertical: 8, justifyContent: 'center' },
  title: { fontWeight: '700' },
  cta: { fontSize: 13 },
  // 360 wide: the words keep one line each.
  textNarrow: { paddingStart: 10 },
  art: { width: 58, overflow: 'hidden' },
  artNarrow: { width: 46 },
  fill: { flex: 1 },
  links: { flexDirection: 'row', minHeight: 48 },
  link: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, minHeight: 48, paddingHorizontal: 4 },
  linkNarrow: { gap: 4, paddingHorizontal: 2 },
  linkText: { fontSize: 13, fontWeight: '500', flexShrink: 1 },
});
