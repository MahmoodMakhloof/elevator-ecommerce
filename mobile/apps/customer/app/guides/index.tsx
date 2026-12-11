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
import { router, Stack } from 'expo-router';
import { Button, Chip, EmptyState, Icon, Text, elevation, useI18n, useTheme } from '@montra/core';
import { ALL_GUIDES, guideBySlug } from '../../src/features/guides/content';
import type { GuideTopic, MaintenanceGuide } from '../../src/features/guides/content/types';
import {
  GUIDE_ENTRAPMENT_SLUG,
  GUIDE_READING_PATHS,
  GUIDE_SYMPTOMS,
  GUIDE_TOPIC_ORDER,
  filterGuides,
  guideTopic,
  searchGuides,
} from '../../src/features/guides/content/hub';
import { guideHref } from '../../src/features/guides/guideLinks';
import { GuideRow } from '../../src/features/guides/GuideRow';
import { GuideSearch } from '../../src/features/guides/GuideSearch';
import { openWebPage } from '../../src/features/account/links';
import { technicianRequestHref } from '../../src/features/services/technicianRequest';

type Audience = 'owner' | 'technician' | null;

export default function GuidesHubScreen() {
  const theme = useTheme();
  const c = theme.colors;
  const { t, locale } = useI18n();
  const [query, setQuery] = useState('');
  const [topic, setTopic] = useState<GuideTopic | null>(null);
  const [audience, setAudience] = useState<Audience>(null);
  const results = useMemo(() => searchGuides(ALL_GUIDES, query), [query]);
  const searching = query.trim().length > 0;

  const filtered = useMemo(() => filterGuides(ALL_GUIDES, { topic, audience }), [topic, audience]);
  const groups = useMemo(
    () => GUIDE_TOPIC_ORDER.map((tp) => ({ topic: tp, guides: filtered.filter((g) => guideTopic(g) === tp) })).filter((x) => x.guides.length > 0),
    [filtered],
  );

  return (
    <View style={[styles.flex, { backgroundColor: c.background }]}>
      <Stack.Screen options={{ title: t('guides.title') }} />
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag">
        <View style={[styles.hero, { backgroundColor: c.ink }]}>
          <Text variant="title" accessibilityRole="header" style={[styles.heroTitle, { color: c.onInk }]}>
            {t('guides.hub.heroTitle')}
          </Text>
          <Text variant="caption" style={{ color: c.onInkMuted }}>
            {t('guides.hub.heroText')}
          </Text>
          <GuideSearch value={query} onChangeText={setQuery} />
          <Text variant="small" tabular style={{ color: c.onInkMuted }}>
            {searching ? t('guides.hub.results', { count: results.length }) : t('guides.hub.count', { count: ALL_GUIDES.length })}
          </Text>
        </View>

        <View style={styles.body}>
          {locale !== 'ar' ? (
            <Text variant="caption" tone="muted">
              {t('guides.hub.contentLanguage')}
            </Text>
          ) : null}

          {searching ? (
            results.length ? (
              <GuideList guides={results} query={query} />
            ) : (
              <EmptyState
                icon="search-outline"
                title={t('guides.hub.noResultsTitle')}
                message={t('guides.hub.noResultsText')}
                action={{ label: t('guides.article.cta'), icon: 'construct-outline', onPress: () => router.push(technicianRequestHref({ service: 'repair' })) }}
              />
            )
          ) : (
            <>
              <Pressable
                onPress={() => router.push(guideHref(GUIDE_ENTRAPMENT_SLUG))}
                accessibilityRole="button"
                accessibilityLabel={`${t('guides.hub.trappedTitle')} ${t('guides.hub.trappedLink')}`}
                style={({ pressed }) => [styles.trapped, { backgroundColor: c.warningSoft, borderRadius: theme.radius.lg, opacity: pressed ? 0.85 : 1 }]}
              >
                <Icon name="call-outline" size={20} color={c.warning} />
                <View style={[styles.flex, styles.gap4]}>
                  <Text variant="bodyStrong">{t('guides.hub.trappedTitle')}</Text>
                  <Text variant="caption">{t('guides.hub.trappedText')}</Text>
                  <Text variant="label" tone="link">
                    {t('guides.hub.trappedLink')}
                  </Text>
                </View>
              </Pressable>

              <View style={styles.section}>
                <Text variant="subheading" accessibilityRole="header">
                  {t('guides.hub.symptomsTitle')}
                </Text>
                <View style={styles.chips}>
                  {GUIDE_SYMPTOMS.map((s) => (
                    <Chip key={s.key} label={t(`guides.symptoms.${s.key}`)} onPress={() => router.push(guideHref(s.slug))} />
                  ))}
                </View>
              </View>

              <View style={styles.section}>
                <Text variant="subheading" accessibilityRole="header">
                  {t('guides.hub.topicsTitle')}
                </Text>
                <Text variant="caption" tone="muted">
                  {t('guides.hub.topicsText')}
                </Text>
                <View style={styles.chips}>
                  <Chip label={t('guides.hub.audienceAll')} selected={audience === null} onPress={() => setAudience(null)} />
                  <Chip label={t('guides.hub.audienceOwner')} selected={audience === 'owner'} onPress={() => setAudience('owner')} />
                  <Chip label={t('guides.hub.audienceTech')} selected={audience === 'technician'} onPress={() => setAudience('technician')} />
                </View>
                <View style={styles.chips}>
                  <Chip label={t('guides.hub.audienceAll')} selected={topic === null} onPress={() => setTopic(null)} />
                  {GUIDE_TOPIC_ORDER.map((tp) => (
                    <Chip key={tp} label={t(`guides.topics.${tp}`)} selected={topic === tp} onPress={() => setTopic(topic === tp ? null : tp)} />
                  ))}
                </View>
                {groups.length ? (
                  groups.map(({ topic: tp, guides }) => (
                    <View key={tp} style={styles.gap8}>
                      <View style={styles.zoneHead}>
                        <Text variant="label" tone="muted" style={styles.flex}>
                          {t(`guides.topics.${tp}`)}
                        </Text>
                        <Text variant="small" tone="muted" tabular>
                          {t('guides.hub.count', { count: guides.length })}
                        </Text>
                      </View>
                      <GuideList guides={guides} />
                    </View>
                  ))
                ) : (
                  <Text variant="caption" tone="muted">
                    {t('guides.hub.noneInFilter')}
                  </Text>
                )}
              </View>

              <Pressable
                onPress={() => router.push('/fault-codes')}
                accessibilityRole="button"
                accessibilityLabel={`${t('guides.faultCodes.tile')}. ${t('guides.faultCodes.tileHint')}`}
                style={({ pressed }) => [styles.trapped, { backgroundColor: c.actionSoft, borderRadius: theme.radius.lg, opacity: pressed ? 0.85 : 1 }]}
              >
                <Icon name="hardware-chip-outline" size={20} color={c.actionText} />
                <View style={[styles.flex, styles.gap4]}>
                  <Text variant="bodyStrong">{t('guides.faultCodes.tile')}</Text>
                  <Text variant="caption">{t('guides.faultCodes.tileHint')}</Text>
                </View>
              </Pressable>

              <View style={styles.section}>
                <Text variant="subheading" accessibilityRole="header">
                  {t('guides.hub.pathsTitle')}
                </Text>
                <Text variant="caption" tone="muted">
                  {t('guides.hub.pathsText')}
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
                            {t(`guides.paths.${p.key}.audience`)}
                          </Text>
                          <Text variant="bodyStrong">{t(`guides.paths.${p.key}.title`)}</Text>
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
                  label={t('guides.hub.model')}
                  icon="cube-outline"
                  variant="actionOutline"
                  fullWidth
                  accessibilityHint={t('guides.hub.modelHint')}
                  onPress={() => void openWebPage('/guides#explore-elevator')}
                />
                <Text variant="caption" tone="muted">
                  {t('guides.hub.about')}
                </Text>
              </View>
            </>
          )}
        </View>
      </ScrollView>
    </View>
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
  pathHead: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16 },
  pathIcon: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  zoneHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
});
