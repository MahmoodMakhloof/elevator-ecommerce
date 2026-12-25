/**
 * «دليل الصيانة» hub — native twin of the web /guides (frontend-client/app/guides/page.tsx),
 * same content from packages/guides (synced copy in src/features/guides/content).
 * Static data: no loading/error states; search is local and instant.
 *
 * Hero (ink, the one hero): title, one line, search. Searching replaces the page with the
 * results (matching words highlighted + what matched, or an empty state that offers a
 * technician request). Otherwise, top to bottom: «محتجز الآن؟» (the one amber element) →
 * symptom chips (same list as the web) → «اختر المجال» (audience + topic filters, every
 * guide grouped by topic) → fault codes → two reading paths → link to the web 3D model.
 */

import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useI18n } from '../i18n/I18nProvider';
import { Button } from '../ui/Button';
import { Chip } from '../ui/Chip';
import { EmptyState } from '../ui/EmptyState';
import { Icon } from '../ui/Icon';
import type { IconName } from '../ui/iconMap';
import { Text } from '../ui/Text';
import { elevation, useTheme } from '../ui/theme';
import { ALL_GUIDES, guideBySlug } from './content';
import type { GuideTopic, MaintenanceGuide } from './content/types';
import {
  GUIDE_ENTRAPMENT_SLUG,
  GUIDE_READING_PATHS,
  GUIDE_SYMPTOMS,
  GUIDE_TOPIC_ORDER,
  filterGuides,
  guideTopic,
  searchGuides,
} from './content/hub';
import { GuideRow } from './GuideRow';
import { GuideSearch } from './GuideSearch';
import { openExternal } from './ArticleParts';
import { SAFETY_GUIDE_SLUG, VISIT_GUIDE_SLUG } from './content/tech';
import { GuideNavContext, type GuideNav } from './nav';
import { config } from '../config';

type Audience = 'owner' | 'technician' | null;

export function GuidesHubScreen({ nav, technician = false }: { nav: GuideNav; /** The reader works on lifts: their tools come first. */ technician?: boolean }) {
  const theme = useTheme();
  const c = theme.colors;
  const { t, locale } = useI18n();
  const [query, setQuery] = useState('');
  const [topic, setTopic] = useState<GuideTopic | null>(null);
  const [audience, setAudience] = useState<Audience>(technician ? 'technician' : null);
  const results = useMemo(() => searchGuides(ALL_GUIDES, query), [query]);
  const searching = query.trim().length > 0;

  const filtered = useMemo(() => filterGuides(ALL_GUIDES, { topic, audience }), [topic, audience]);
  const groups = useMemo(
    () => GUIDE_TOPIC_ORDER.map((tp) => ({ topic: tp, guides: filtered.filter((g) => guideTopic(g) === tp) })).filter((x) => x.guides.length > 0),
    [filtered],
  );

  return (
    <GuideNavContext.Provider value={nav}>
    <View style={[styles.flex, { backgroundColor: c.background }]}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag">
        <View style={[styles.hero, { backgroundColor: c.ink }]}>
          <Text variant="title" accessibilityRole="header" style={[styles.heroTitle, { color: c.onInk }]}>
            {t('common.guides.hub.heroTitle')}
          </Text>
          <Text variant="caption" style={{ color: c.onInkMuted }}>
            {t('common.guides.hub.heroText')}
          </Text>
          <GuideSearch value={query} onChangeText={setQuery} />
          <Text variant="small" tabular style={{ color: c.onInkMuted }}>
            {searching ? t('common.guides.hub.results', { count: results.length }) : t('common.guides.hub.count', { count: ALL_GUIDES.length })}
          </Text>
        </View>

        <View style={styles.body}>
          {locale !== 'ar' ? (
            <Text variant="caption" tone="muted">
              {t('common.guides.hub.contentLanguage')}
            </Text>
          ) : null}

          {searching ? (
            results.length ? (
              <GuideList guides={results} query={query} />
            ) : (
              <EmptyState
                icon="search-outline"
                title={t('common.guides.hub.noResultsTitle')}
                message={t('common.guides.hub.noResultsText')}
                action={nav.hireTechnician ? { label: t('common.guides.article.cta'), icon: 'construct-outline', onPress: () => nav.hireTechnician?.() } : undefined}
              />
            )
          ) : (
            <>
              <Pressable
                onPress={() => nav.openGuide(GUIDE_ENTRAPMENT_SLUG)}
                accessibilityRole="button"
                accessibilityLabel={`${t('common.guides.hub.trappedTitle')} ${t('common.guides.hub.trappedLink')}`}
                style={({ pressed }) => [styles.trapped, { backgroundColor: c.warningSoft, borderRadius: theme.radius.lg, opacity: pressed ? 0.85 : 1 }]}
              >
                <Icon name="call-outline" size={20} color={c.warning} />
                <View style={[styles.flex, styles.gap4]}>
                  <Text variant="bodyStrong">{t('common.guides.hub.trappedTitle')}</Text>
                  <Text variant="caption">{t('common.guides.hub.trappedText')}</Text>
                  <Text variant="label" tone="link">
                    {t('common.guides.hub.trappedLink')}
                  </Text>
                </View>
              </Pressable>

              <View style={styles.section}>
                <Text variant="subheading" accessibilityRole="header">
                  {t('common.guides.hub.symptomsTitle')}
                </Text>
                <View style={styles.chips}>
                  {GUIDE_SYMPTOMS.map((s) => (
                    <Chip key={s.key} label={t(`common.guides.symptoms.${s.key}`)} onPress={() => (s.to === 'fault-codes' ? nav.openFaults() : nav.openGuide(s.slug))} />
                  ))}
                </View>
              </View>

              {/* A technician's three doors: the code on the card, the safety chain, the visit. */}
              <View style={styles.section}>
                <Text variant="subheading" accessibilityRole="header">
                  {t('common.guides.tech.start')}
                </Text>
                <View style={[{ backgroundColor: c.card, borderRadius: theme.radius.lg }, elevation(1)]}>
                  <View style={[styles.clip, { borderRadius: theme.radius.lg }]}>
                    <Tool icon="hardware-chip-outline" title={t('common.guides.faultCodes.tile')} hint={t('common.guides.faultCodes.tileHint')} onPress={nav.openFaults} />
                    <Tool icon="shield-checkmark-outline" title={t('common.guides.tech.chainLink')} hint={t('common.guides.tech.chainHint')} onPress={() => nav.openGuide(SAFETY_GUIDE_SLUG)} />
                    <Tool icon="clipboard-outline" title={t('common.guides.tech.visitLink')} hint={t('common.guides.tech.visitHint')} onPress={() => nav.openGuide(VISIT_GUIDE_SLUG)} />
                  </View>
                </View>
              </View>

              <View style={styles.section}>
                <Text variant="subheading" accessibilityRole="header">
                  {t('common.guides.hub.topicsTitle')}
                </Text>
                <Text variant="caption" tone="muted">
                  {t('common.guides.hub.topicsText')}
                </Text>
                <View style={styles.chips}>
                  <Chip label={t('common.guides.hub.audienceAll')} selected={audience === null} onPress={() => setAudience(null)} />
                  <Chip label={t('common.guides.hub.audienceOwner')} selected={audience === 'owner'} onPress={() => setAudience('owner')} />
                  <Chip label={t('common.guides.hub.audienceTech')} selected={audience === 'technician'} onPress={() => setAudience('technician')} />
                </View>
                <View style={styles.chips}>
                  <Chip label={t('common.guides.hub.audienceAll')} selected={topic === null} onPress={() => setTopic(null)} />
                  {GUIDE_TOPIC_ORDER.map((tp) => (
                    <Chip key={tp} label={t(`common.guides.topics.${tp}`)} selected={topic === tp} onPress={() => setTopic(topic === tp ? null : tp)} />
                  ))}
                </View>
                {groups.length ? (
                  groups.map(({ topic: tp, guides }) => (
                    <View key={tp} style={styles.gap8}>
                      <View style={styles.zoneHead}>
                        <Text variant="label" tone="muted" style={styles.flex}>
                          {t(`common.guides.topics.${tp}`)}
                        </Text>
                        <Text variant="small" tone="muted" tabular>
                          {t('common.guides.hub.count', { count: guides.length })}
                        </Text>
                      </View>
                      <GuideList guides={guides} />
                    </View>
                  ))
                ) : (
                  <Text variant="caption" tone="muted">
                    {t('common.guides.hub.noneInFilter')}
                  </Text>
                )}
              </View>

              <View style={styles.section}>
                <Text variant="subheading" accessibilityRole="header">
                  {t('common.guides.hub.pathsTitle')}
                </Text>
                <Text variant="caption" tone="muted">
                  {t('common.guides.hub.pathsText')}
                </Text>
                {GUIDE_READING_PATHS.map((p) => {
                  const guides = p.slugs.map((s) => guideBySlug(s)).filter((g): g is MaintenanceGuide => !!g);
                  return (
                    <View key={p.key} style={[{ backgroundColor: c.card, borderRadius: theme.radius.lg }, elevation(1)]}>
                     <View style={[styles.card, { borderRadius: theme.radius.lg }]}>
                      <View style={styles.pathHead}>
                        <View style={[styles.pathIcon, { backgroundColor: c.actionSoft, borderRadius: theme.radius.md }]}>
                          <Icon name={p.key === 'owner' ? 'people-outline' : 'construct-outline'} size={20} color={c.actionText} />
                        </View>
                        <View style={styles.flex}>
                          <Text variant="caption" tone="muted">
                            {t(`common.guides.paths.${p.key}.audience`)}
                          </Text>
                          <Text variant="bodyStrong">{t(`common.guides.paths.${p.key}.title`)}</Text>
                        </View>
                      </View>
                      {guides.map((g, i) => (
                        <GuideRow key={g.slug} guide={g} index={i} />
                      ))}
                     </View>
                    </View>
                  );
                })}
              </View>

              <View style={styles.section}>
                <Button
                  label={t('common.guides.hub.model')}
                  icon="cube-outline"
                  variant="actionOutline"
                  fullWidth
                  accessibilityHint={t('common.guides.hub.modelHint')}
                  onPress={() => void openExternal(`${config.webUrl}/guides#explore-elevator`)}
                />
                <Text variant="caption" tone="muted">
                  {t('common.guides.hub.about')}
                </Text>
              </View>
            </>
          )}
        </View>
      </ScrollView>
    </View>
    </GuideNavContext.Provider>
  );
}

function Tool({ icon, title, hint, onPress }: { icon: IconName; title: string; hint: string; onPress: () => void }) {
  const theme = useTheme();
  const c = theme.colors;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${title}. ${hint}`}
      style={({ pressed }) => [styles.tool, { backgroundColor: pressed ? c.background : 'transparent' }]}
    >
      <View style={[styles.pathIcon, { backgroundColor: c.actionSoft, borderRadius: theme.radius.md }]}>
        <Icon name={icon} size={20} color={c.actionText} />
      </View>
      <View style={styles.flex}>
        <Text variant="bodyStrong">{title}</Text>
        <Text variant="caption" tone="muted">
          {hint}
        </Text>
      </View>
      <Icon name="chevron-forward" size={20} color={c.iconFaint} flipRTL />
    </Pressable>
  );
}

function GuideList({ guides, query }: { guides: MaintenanceGuide[]; query?: string }) {
  const theme = useTheme();
  return (
    // Shadow on the outer view, clipping on the inner one (iOS drops a shadow on a clipped view).
    <View style={[{ backgroundColor: theme.colors.card, borderRadius: theme.radius.lg }, elevation(1)]}>
      <View style={[styles.clip, { borderRadius: theme.radius.lg }]}>
        {guides.map((g, i) => (
          <GuideRow key={g.slug} guide={g} first={i === 0} query={query} />
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  gap4: { gap: 4 },
  gap8: { gap: 8 },
  content: { paddingBottom: 32 },
  hero: { padding: 20, gap: 10 },
  heroTitle: { fontSize: 24, lineHeight: 34 },
  body: { padding: 16, gap: 24 },
  section: { gap: 12 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  trapped: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, padding: 16 },
  card: { overflow: 'hidden' },
  clip: { overflow: 'hidden' },
  tool: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 64, paddingHorizontal: 16, paddingVertical: 12 },
  pathHead: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16 },
  pathIcon: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  zoneHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
});
