/**
 * «دليل الصيانة» on a home screen: the lift itself, the ways into it, and its parts one swipe away. One block for every
 * role, worded for who reads: a technician works with it, a building owner comes to it with a complaint, a trader reads
 * what a part he is asked for does.
 */
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import { useI18n } from '../i18n/I18nProvider';
import { Icon } from '../ui/Icon';
import type { IconName } from '../ui/iconMap';
import { Text } from '../ui/Text';
import { elevation, useTheme } from '../ui/theme';
import { GUIDE_SYMPTOMS, HOME_PARTS } from './content/hub';
import { SAFETY_GUIDE_SLUG, VISIT_GUIDE_SLUG } from './content/tech';
import { partCard, type PartCard } from './guideNames';
import type { GuideWay } from './GuidesHub';

const LIFT = require('../../assets/guide-lift.webp');

/** The complaints most owners have; the guide's own list has the rest. */
const COMPLAINTS = GUIDE_SYMPTOMS.filter((s) => ['notMoving', 'doorWontClose', 'stuckBetween', 'loudNoise', 'vibration', 'buttons'].includes(s.key));
const PARTS: PartCard[] = HOME_PARTS.map((slug) => partCard(slug)).filter((x): x is PartCard => !!x);

export interface HomeGuideLinks {
  hub: (way?: GuideWay) => void;
  guide: (slug: string) => void;
}

export function HomeGuide({ reader, go, inset = 16 }: { reader: 'technician' | 'company' | 'owner' | 'trader'; go: HomeGuideLinks; /** The home's own margin: the parts run to the screen's edges. */ inset?: number }) {
  const theme = useTheme();
  const c = theme.colors;
  const { t } = useI18n();
  const say = (key: string) => t(`common.guides.home.${reader}.${key}`);
  const owner = reader === 'owner';
  const enter = () => go.hub(owner ? 'faults' : undefined);
  const links: { icon: IconName; label: string; onPress: () => void }[] = [
    { icon: 'warning-outline', label: t('common.guides.home.faults'), onPress: () => go.hub('faults') },
    { icon: 'shield-checkmark-outline', label: t('common.guides.tech.chainLink'), onPress: () => go.guide(SAFETY_GUIDE_SLUG) },
    { icon: 'clipboard-outline', label: t('common.guides.tech.visitLink'), onPress: () => go.guide(VISIT_GUIDE_SLUG) },
  ];

  return (
    <View style={styles.block}>
      <View style={styles.head}>
        <Text variant="subheading" accessibilityRole="header" style={styles.flex}>
          {say('title')}
        </Text>
        <Pressable onPress={() => go.hub()} accessibilityRole="link" style={styles.all}>
          <Text variant="label" tone="link">
            {t('common.guides.home.open')}
          </Text>
        </Pressable>
      </View>

      <View style={[styles.card, { backgroundColor: c.ink, borderRadius: theme.radius.lg }]}>
        <Pressable onPress={enter} accessibilityRole="button" accessibilityLabel={`${say('lead')}. ${say('body')}`} style={({ pressed }) => [styles.lead, { opacity: pressed ? 0.85 : 1 }]}>
          <View style={styles.words}>
            <Text variant="heading" style={{ color: c.onInk }}>
              {say('lead')}
            </Text>
            <Text variant="caption" style={{ color: c.onInkMuted }}>
              {say('body')}
            </Text>
            {owner ? null : (
              <View style={[styles.enter, { backgroundColor: c.action, borderRadius: theme.radius.md }]}>
                <Icon name="cube-outline" size={18} color={c.onAction} />
                <Text variant="label" style={{ color: c.onAction, fontWeight: '700' }}>
                  {t('common.guides.home.enter')}
                </Text>
              </View>
            )}
          </View>
          <Image source={LIFT} style={owner ? styles.liftSmall : styles.lift} contentFit="contain" accessible={false} />
        </Pressable>
        {owner ? (
          <View style={styles.chips}>
            {[...COMPLAINTS.map((s) => ({ key: s.key, label: t(`common.guides.symptoms.${s.key}`), open: () => go.guide(s.slug) })), { key: 'other', label: t('common.guides.home.other'), open: () => go.hub('faults') }].map((x) => (
              <Pressable
                key={x.key}
                onPress={x.open}
                accessibilityRole="button"
                style={({ pressed }) => [styles.chip, { backgroundColor: pressed ? c.ink3 : c.ink2, borderRadius: theme.radius.full }]}
              >
                <Text variant="label" style={{ color: c.onInk }}>
                  {x.label}
                </Text>
              </Pressable>
            ))}
          </View>
        ) : reader === 'trader' ? null : (
          <View style={[styles.links, { borderTopColor: c.ink3 }]}>
            {links.map((x, i) => (
              <Pressable
                key={x.label}
                onPress={x.onPress}
                accessibilityRole="button"
                style={({ pressed }) => [styles.link, i > 0 && { borderStartWidth: StyleSheet.hairlineWidth, borderStartColor: c.ink3 }, { opacity: pressed ? 0.7 : 1 }]}
              >
                <Icon name={x.icon} size={20} color={c.onInk} />
                <Text variant="small" center numberOfLines={1} style={{ color: c.onInk, fontWeight: '600' }}>
                  {x.label}
                </Text>
              </Pressable>
            ))}
          </View>
        )}
      </View>

      {owner ? null : (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -inset }} contentContainerStyle={[styles.rail, { paddingHorizontal: inset }]}>
          {PARTS.map((p) => (
            <Pressable
              key={p.slug}
              onPress={() => go.guide(p.slug)}
              accessibilityRole="button"
              accessibilityLabel={p.nameAr}
              style={({ pressed }) => [styles.part, { borderRadius: theme.radius.md, backgroundColor: pressed ? c.muted : c.card }, elevation(1)]}
            >
              <View style={[styles.photo, { backgroundColor: c.photo, borderTopStartRadius: theme.radius.md, borderTopEndRadius: theme.radius.md }]}>
                <Image source={{ uri: p.thumb }} style={styles.fill} contentFit="contain" cachePolicy="disk" />
              </View>
              <View style={styles.name}>
                <Text variant="label" center numberOfLines={2}>
                  {p.nameAr}
                </Text>
              </View>
            </Pressable>
          ))}
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  fill: { flex: 1 },
  block: { gap: 12 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  all: { minHeight: 44, minWidth: 44, marginVertical: -10, justifyContent: 'center', alignItems: 'flex-end' },
  card: { overflow: 'hidden' },
  lead: { flexDirection: 'row', paddingStart: 16, paddingEnd: 12, gap: 12 },
  words: { flex: 1, minWidth: 0, gap: 6, paddingVertical: 16, justifyContent: 'center' },
  enter: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 40, paddingHorizontal: 14, marginTop: 8 },
  lift: { width: 92, height: 196, marginTop: 8, marginBottom: 4 },
  liftSmall: { width: 60, height: 124, marginTop: 8 },
  links: { flexDirection: 'row', borderTopWidth: StyleSheet.hairlineWidth },
  link: { flex: 1, minHeight: 60, alignItems: 'center', justifyContent: 'center', gap: 4, paddingHorizontal: 4 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingHorizontal: 16, paddingBottom: 16 },
  chip: { minHeight: 40, justifyContent: 'center', paddingHorizontal: 14 },
  rail: { gap: 8, paddingBottom: 6 },
  part: { width: 112 },
  photo: { height: 80, overflow: 'hidden' },
  name: { minHeight: 48, justifyContent: 'center', paddingHorizontal: 6, paddingVertical: 4 },
});
