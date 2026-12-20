/**
 * The customer Home's hero (web v12 HomeHero parity, 2026-12): the platform's one
 * promise as the screen's only title, «اسأل مساعد مونترا» (opens the assistant with
 * the question already sent), the catalogue search as a quiet link, and the four
 * services as four tiles, one tap each. The single reassurance line closes it.
 * Entrance: each piece rises in turn (Rise, instant with «reduce motion»).
 */

import { Pressable, StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import { router, type Href } from 'expo-router';
import { Icon, Rise, Text, elevation, pilotApi, useI18n, useTheme, type IconName, type PilotSection } from '@montra/core';
import { AskField } from './AskField';
import { usePilot } from './usePilot';

type ServiceKey = 'part' | 'tech' | 'tender' | 'cabin';
// The web's service pictures (design canvas), rasterised from frontend-client ServiceArt.
const ART: Record<ServiceKey, number> = {
  part: require('../../../assets/home/service-part.png'),
  tech: require('../../../assets/home/service-tech.png'),
  tender: require('../../../assets/home/service-tender.png'),
  cabin: require('../../../assets/home/service-cabin.png'),
};
const SERVICES: Array<{ key: ServiceKey; href: Href; icon: IconName; testID: string; section?: PilotSection }> = [
  { key: 'part', href: '/request/new', icon: 'cube-outline', testID: 'home-quote-cta' },
  { key: 'tech', href: '/technicians/request', icon: 'construct-outline', testID: 'home-tech-cta', section: 'technicians' },
  { key: 'tender', href: '/tender', icon: 'business-outline', testID: 'home-tender-cta', section: 'tenders' },
  { key: 'cabin', href: '/project/studio', icon: 'layers-outline', testID: 'home-cabin-cta', section: 'studio' },
];

export function HomeHero() {
  const { t } = useI18n();
  const theme = useTheme();
  const pilot = usePilot();
  const c = theme.colors;
  const inspectTitle = t('roleHome.customer.needs.inspectTitle');
  const needs: Array<{ key: string; href: Href; icon: IconName }> = [
    { key: 'part', href: '/request/new', icon: 'cube-outline' },
    { key: 'price', href: '/project/calculator', icon: 'calculator-outline' },
    { key: 'install', href: { pathname: '/technicians/request', params: { service: 'installation' } }, icon: 'business-outline' },
    { key: 'maint', href: { pathname: '/technicians/request', params: { service: 'maintenance' } }, icon: 'construct-outline' },
    { key: 'inspect', href: { pathname: '/technicians/request', params: { service: 'repair', title: inspectTitle } }, icon: 'search-outline' },
    { key: 'tender', href: '/tender/new', icon: 'document-text-outline' },
    { key: 'cabin', href: '/project/studio', icon: 'layers-outline' },
    { key: 'used', href: '/used', icon: 'pricetags-outline' },
  ];
  const services = SERVICES.filter((s) => !s.section || pilotApi.isSectionOpen(pilot, s.section));



  return (
    <View style={styles.hero}>
      <Rise index={0} style={styles.head}>
        <Text variant="small" tone="link">
          {t('roleHome.customer.badge')}
        </Text>
        <Text variant="title" accessibilityRole="header">
          {t('roleHome.customer.title')}
        </Text>
      </Rise>

      <Rise index={1}>
        <AskField testID="home-ask" />
        {/* «ماذا تحتاج؟» (web parity, 2026-12-21): every way in, one tap each. Installation,
            maintenance and inspection reach technicians AND companies (one request). */}
        <View style={styles.needs} accessibilityRole="menu" accessibilityLabel={t('roleHome.customer.needs.title')}>
          {needs.map((n) => {
            const label = t(`roleHome.customer.needs.${n.key}`);
            return (
              <Pressable
                key={n.key}
                onPress={() => router.push(n.href)}
                accessibilityRole="button"
                accessibilityLabel={label}
                style={({ pressed }) => [styles.need, { backgroundColor: pressed ? c.actionSoft : c.card, borderColor: c.border, borderRadius: 999 }]}
              >
                <Icon name={n.icon} size={18} color={c.actionText} />
                <Text variant="small" style={styles.needText} numberOfLines={1}>
                  {label}
                </Text>
              </Pressable>
            );
          })}
        </View>
        <Pressable onPress={() => router.push('/shop/search')} accessibilityRole="search" accessibilityLabel={t('roleHome.customer.search')} style={styles.searchLink}>
          <Icon name="search-outline" size={18} color={c.actionText} />
          <Text variant="small" tone="link">
            {t('roleHome.customer.search')}
          </Text>
        </Pressable>
      </Rise>

      <Rise index={2} style={styles.servicesBlock}>
        <Text variant="subheading" accessibilityRole="header">
          {t('roleHome.customer.services.title')}
        </Text>
        {/* Design canvas: a 2×2 grid of picture cards (title + action). */}
        <View style={styles.grid}>
          {services.map((s) => {
            const label = t(`roleHome.customer.services.${s.key}`);
            return (
              <Pressable
                key={s.key}
                onPress={() => router.push(s.href)}
                accessibilityRole="button"
                accessibilityLabel={label}
                testID={s.testID}
                style={({ pressed }) => [styles.tile, { backgroundColor: pressed ? c.background : c.card, borderRadius: theme.radius.lg }, elevation(1)]}
              >
                <Image source={ART[s.key]} style={styles.art} contentFit="cover" accessible={false} />
                <View style={styles.tileBody}>
                  <Text variant="bodyStrong" numberOfLines={1}>
                    {label}
                  </Text>
                  <View style={styles.cta}>
                    <Text variant="small" tone="link" style={styles.ctaText} numberOfLines={1}>
                      {t(`roleHome.customer.services.cta.${s.key}`)}
                    </Text>
                    <Icon name="chevron-forward" size={14} color={c.actionText} flipRTL />
                  </View>
                </View>
              </Pressable>
            );
          })}
        </View>
      </Rise>

      <Rise index={3} style={styles.free}>
        <Icon name="checkmark-circle-outline" size={20} color={c.success} />
        <Text variant="small" tone="muted" style={styles.flex}>
          {t('roleHome.customer.free')}
        </Text>
      </Rise>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  hero: { gap: 20 },
  head: { gap: 8 },
  searchLink: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44, alignSelf: 'flex-start' },
  needs: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 },
  need: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44, paddingHorizontal: 12, borderWidth: 1 },
  needText: { fontWeight: '600' },
  servicesBlock: { gap: 12 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  tile: { flexBasis: '47%', flexGrow: 1, overflow: 'hidden' },
  art: { width: '100%', aspectRatio: 2 },
  tileBody: { paddingHorizontal: 12, paddingTop: 10, paddingBottom: 12, gap: 4 },
  cta: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  ctaText: { fontWeight: '600' },
  free: { flexDirection: 'row', alignItems: 'center', gap: 8 },
});
