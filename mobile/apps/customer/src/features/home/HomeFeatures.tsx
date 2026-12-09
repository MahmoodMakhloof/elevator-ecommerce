/**
 * «كل ما يحتاجه مصعدك في منصة واحدة» (web v11 PlatformSection parity): each tool of the
 * platform once, one card each in the core FeatureCarousel, with its native motion scene
 * (only the slide in view plays; «reduce motion» shows the final frame). A tap opens the
 * real screen. The guides card has no scene: a still guide page in the same frame.
 *
 * The open market is not a card here: it is the Home's hero («اطلب عروض أسعار»), so it
 * is said once. Role homes drop what they already show (`exclude`): the technician home
 * has no «technicians» card, the company home has its own tender tile.
 *
 * Year-1 truth: Montra does not install or maintain; technicians and companies send
 * offers with their own fees; a verified factory makes the cabin and the customer's
 * technician installs it.
 */

import { StyleSheet, View } from 'react-native';
import { router, type Href } from 'expo-router';
import {
  CabinScene,
  FeatureCarousel,
  Icon,
  TechsScene,
  TenderScene,
  UsedScene,
  useI18n,
  useTheme,
  pilotApi,
  type FeatureSlide,
  type PilotSection,
} from '@montra/core';
import { usePilot } from './usePilot';

export type FeatureKey = 'tenders' | 'cabin' | 'used' | 'techs' | 'guides';

/** Pilot section behind each card (guides belong to none and always show). */
const SECTION: Partial<Record<FeatureKey, PilotSection>> = { tenders: 'tenders', cabin: 'studio', techs: 'technicians', used: 'used' };

/** One height for every slide so the cards line up (the tender scene needs the most). */
const H = 304;

export function HomeFeatures({ exclude = [], inset = 20 }: { exclude?: FeatureKey[]; inset?: number }) {
  const { t } = useI18n();
  const pilot = usePilot();
  const all: Array<{ key: FeatureKey; href: Href; render: FeatureSlide['render'] }> = [
    { key: 'tenders', href: '/tender', render: (a) => <TenderScene active={a} height={H} replayable={false} /> },
    { key: 'cabin', href: '/project/studio', render: (a) => <CabinScene active={a} height={H} replayable={false} /> },
    { key: 'techs', href: '/technicians/request', render: (a) => <TechsScene active={a} height={H} replayable={false} /> },
    { key: 'used', href: '/used', render: (a) => <UsedScene active={a} height={H} replayable={false} /> },
    { key: 'guides', href: '/guides', render: () => <GuidePage /> },
  ];
  const slides: FeatureSlide[] = guidesLast(all)
    .filter((f) => !exclude.includes(f.key))
    .filter((f) => !SECTION[f.key] || pilotApi.isSectionOpen(pilot, SECTION[f.key]!))
    .map((f) => ({
      key: f.key,
      tag: t(`roleHome.customer.features.${f.key}.tag`),
      title: t(`roleHome.customer.features.${f.key}.title`),
      render: f.render,
      onPress: () => router.push(f.href),
    }));
  if (!slides.length) return null;
  return <FeatureCarousel title={t('roleHome.customer.features.title')} slides={slides} inset={inset} />;
}

/**
 * The guides card is always the last slide, and HomeFeatures is the last section of
 * the technician and company Homes: owner feedback v11 «نزّل دليل الصيانة تحت، خليه في الآخر».
 */
export function guidesLast<T extends { key: FeatureKey }>(list: T[]): T[] {
  return [...list.filter((f) => f.key !== 'guides'), ...list.filter((f) => f.key === 'guides')];
}

/** A guide page (title bar, three lines) with a check: identity colours, no motion to play. */
function GuidePage() {
  const theme = useTheme();
  const { t } = useI18n();
  const c = theme.colors;
  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={t('roleHome.customer.features.guidesA11y')}
      style={[styles.stage, { backgroundColor: c.background, borderRadius: theme.radius.lg }]}
    >
      <View style={[styles.page, { backgroundColor: c.card, borderColor: c.ink, borderRadius: theme.radius.sm }]}>
        <View style={[styles.head, { backgroundColor: c.ink }]} />
        {[0, 1, 2].map((i) => (
          <View key={i} style={[styles.line, { backgroundColor: c.borderStrong }]} />
        ))}
        <View style={[styles.check, { backgroundColor: c.action }]}>
          <Icon name="checkmark" size={24} color={c.onAction} />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  stage: { height: H, alignItems: 'center', justifyContent: 'center' },
  page: { width: 144, height: 176, borderWidth: 1.5, padding: 24, gap: 16 },
  head: { width: 72, height: 12, borderRadius: 6 },
  line: { height: 8, borderRadius: 4 },
  check: { position: 'absolute', end: -20, bottom: -20, width: 56, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center' },
});
