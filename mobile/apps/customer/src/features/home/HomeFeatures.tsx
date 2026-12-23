/**
 * The platform's tools a technician or a company uses in its own work, once each at the end of
 * their Home: one card per tool in the core FeatureCarousel, with its native motion scene (only
 * the slide in view plays; «reduce motion» shows the final frame). A tap opens the real screen.
 * The guides card has no scene: a still guide page in the same frame, always the last slide
 * (owner feedback v11 «نزّل دليل الصيانة تحت، خليه في الآخر»).
 *
 * Worded for the trade, not for a building owner; tenders and jobs are not here because the
 * Home already has them (shortcut, tile, «شغل قريب منك»).
 *
 * Year-1 truth: Montra does not install or maintain; a verified factory makes the cabin and
 * the customer's technician installs it.
 */

import { StyleSheet, View } from 'react-native';
import { router, type Href } from 'expo-router';
import { CabinScene, FeatureCarousel, Icon, UsedScene, pilotApi, useI18n, useTheme, type FeatureSlide, type PilotSection, type ProType } from '@montra/core';
import { usePilot } from './usePilot';

type ToolKey = 'cabin' | 'used' | 'guides';

/** One height for every slide so the cards line up (the cabin scene needs the most). */
const H = 272;

const TOOLS: Array<{ key: ToolKey; href: Href; section?: PilotSection; render: FeatureSlide['render'] }> = [
  { key: 'cabin', href: '/project/studio', section: 'studio', render: (a) => <CabinScene active={a} height={H} replayable={false} /> },
  { key: 'used', href: '/used', section: 'used', render: (a) => <UsedScene active={a} height={H} replayable={false} /> },
  { key: 'guides', href: '/guides', render: () => <GuidePage /> },
];

export function HomeFeatures({ role, inset = 20 }: { role: ProType; inset?: number }) {
  const { t } = useI18n();
  const pilot = usePilot();
  const slides: FeatureSlide[] = TOOLS.filter((f) => !f.section || pilotApi.isSectionOpen(pilot, f.section)).map((f) => ({
    key: f.key,
    tag: t(`roleHome.tools.${f.key}.tag`),
    title: t(`roleHome.tools.${f.key}.title`),
    render: f.render,
    onPress: () => router.push(f.href),
  }));
  return <FeatureCarousel title={t(`roleHome.tools.title${role}`)} slides={slides} inset={inset} />;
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
      accessibilityLabel={t('roleHome.tools.guides.a11y')}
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
