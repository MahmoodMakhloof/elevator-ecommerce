/**
 * «دليل الصيانة» hub — native twin of the web /guides (frontend-client/app/guides/page.tsx),
 * same content from packages/guides (synced copy in src/features/guides/content).
 * Static data: no loading/error states; search is local and instant.
 *
 * Hero (ink, the one hero): title, one line, search. Searching replaces the
 * page with the results (or an empty state that offers a technician request).
 * Otherwise: symptom chips (same list as the web) → «محتجز الآن؟» (the one amber
 * element) → two reading paths («للمالك والراكب» / «للفني المؤهل») → every guide
 * grouped by where it sits (GUIDE_ZONES) → link to the web 3D model.
 */

import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { router, Stack } from 'expo-router';
import { Button, Chip, EmptyState, Icon, Text, elevation, useI18n, useTheme } from '@montra/core';
import { ALL_GUIDES, guideBySlug } from '../../src/features/guides/content';
import { GUIDE_ZONES, type MaintenanceGuide } from '../../src/features/guides/content/types';
import { GUIDE_ENTRAPMENT_SLUG, GUIDE_READING_PATHS, GUIDE_SYMPTOMS, searchGuides } from '../../src/features/guides/content/hub';
import { guideHref } from '../../src/features/guides/guideLinks';
import { GuideRow } from '../../src/features/guides/GuideRow';
import { GuideSearch } from '../../src/features/guides/GuideSearch';
import { openWebPage } from '../../src/features/account/links';
import { technicianRequestHref } from '../../src/features/services/technicianRequest';

export default function GuidesHubScreen() {
  const theme = useTheme();
  const c = theme.colors;
  const { t, locale } = useI18n();
  const [query, setQuery] = useState('');
  const results = useMemo(() => searchGuides(ALL_GUIDES, query), [query]);
  const searching = query.trim().length > 0;

  const zones = useMemo(
    () => GUIDE_ZONES.map((zone) => ({ zone, guides: ALL_GUIDES.filter((g) => g.zone === zone) })).filter((z) => z.guides.length > 0),
    [],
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
              <GuideList guides={results} />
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
                  {t('guides.hub.symptomsTitle')}
                </Text>
                <View style={styles.chips}>
                  {GUIDE_SYMPTOMS.map((s) => (
                    <Chip key={s.key} label={t(`guides.symptoms.${s.key}`)} onPress={() => router.push(guideHref(s.slug))} />
                  ))}
                </View>
              </View>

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
                <Text variant="subheading" accessibilityRole="header">
                  {t('guides.hub.zonesTitle')}
                </Text>
                {zones.map(({ zone, guides }) => (
                  <View key={zone} style={styles.gap8}>
                    <View style={styles.zoneHead}>
                      <Text variant="label" tone="muted" style={styles.flex}>
                        {t(`guides.zones.${zone}`)}
                      </Text>
                      <Text variant="small" tone="muted" tabular>
                        {t('guides.hub.count', { count: guides.length })}
                      </Text>
                    </View>
                    <GuideList guides={guides} />
                  </View>
                ))}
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

function GuideList({ guides }: { guides: MaintenanceGuide[] }) {
  const theme = useTheme();
  return (
    // Shadow on the outer view, clipping on the inner one (iOS drops a shadow on a clipped view).
    <View style={[{ backgroundColor: theme.colors.card, borderRadius: theme.radius.lg }, elevation(1)]}>
      <View style={[styles.clip, { borderRadius: theme.radius.lg }]}>
        {guides.map((g, i) => (
          <GuideRow key={g.slug} guide={g} first={i === 0} />
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  gap4: { gap: 4 },
  gap8: { gap: 8 },
  content: { paddingBottom: 48 },
  hero: { paddingHorizontal: 16, paddingTop: 20, paddingBottom: 20, gap: 12 },
  heroTitle: { fontSize: 24, lineHeight: 34 },
  body: { padding: 16, gap: 24 },
  section: { gap: 12 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  trapped: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, padding: 16 },
  card: { paddingTop: 16, gap: 4, overflow: 'hidden' },
  pathHead: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingBottom: 8 },
  pathIcon: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  zoneHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  clip: { overflow: 'hidden' },
});
