/**
 * «دليل الصيانة» article — native twin of the web /guides/<slug>
 * (frontend-client/components/guides/GuideArticle.tsx), same content from
 * packages/guides (synced copy in src/features/guides/content). Static data:
 * no loading or error state; an unknown slug shows a not-found state.
 *
 * Order: title → «الدليل السريع» (QuickGuide: stop now, symptoms, likely causes, check
 * yourself, technician-only, common parts, fault codes) → «التفاصيل الكاملة»: summary →
 * safety warnings (the only amber) → stop conditions → technician steps → checklist
 * (fault/symptom guides) → FAQ → related parts (store search) → related guides →
 * correction → sources. Pinned CTA: «تحتاج فنيًا؟ اطلب عروضًا»
 * opens the technician request (service = repair). The web 3D model and
 * hoistway drawing are not ported (the hub links to the web model).
 */

import { useMemo } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button, EmptyState, Text, elevation, formatDate, listSeparator, useI18n, useTheme } from '@montra/core';
import { guideBySlug } from '../../src/features/guides/content';
import type { MaintenanceGuide } from '../../src/features/guides/content/types';
import { splitGuideTitle } from '../../src/features/guides/content/hub';
import { partSearchTerms, readMinutes, slugFromParam } from '../../src/features/guides/guideLinks';
import { GuideRow } from '../../src/features/guides/GuideRow';
import { QuickGuide } from '../../src/features/guides/QuickGuide';
import { hasGenericOwnerAction, quickOf } from '../../src/features/guides/content/quick';
import {
  Block,
  BlockTitle,
  FaqList,
  Paragraphs,
  RelatedParts,
  SafetyCallout,
  SourcesList,
  StepsList,
  StopBlock,
  TechChecklist,
  BulletList,
} from '../../src/features/guides/ArticleParts';
import { technicianRequestHref } from '../../src/features/services/technicianRequest';

export default function GuideArticleScreen() {
  const { slug: raw } = useLocalSearchParams<{ slug?: string }>();
  const slug = slugFromParam(raw);
  const guide = useMemo(() => (slug ? guideBySlug(slug) : undefined), [slug]);
  const { t } = useI18n();

  if (!guide) {
    return (
      <View style={styles.flex}>
        <Stack.Screen options={{ title: t('guides.title') }} />
        <EmptyState
          icon="book-outline"
          title={t('guides.article.notFoundTitle')}
          message={t('guides.article.notFoundText')}
          action={{ label: t('guides.article.backToHub'), onPress: () => router.replace('/guides') }}
        />
      </View>
    );
  }
  return <Article guide={guide} />;
}

function Article({ guide }: { guide: MaintenanceGuide }) {
  const theme = useTheme();
  const c = theme.colors;
  const { t, locale } = useI18n();
  const [name] = splitGuideTitle(guide.titleAr);
  const foundational = guide.category === 'foundational';
  const related = (guide.relatedGuides ?? []).map((s) => guideBySlug(s)).filter((g): g is MaintenanceGuide => !!g);
  const minutes = readMinutes(guide);
  const insets = useSafeAreaInsets();
  const quick = quickOf(guide.slug);
  const genericOwner = !!quick && hasGenericOwnerAction(guide.ownerActions);

  return (
    <View style={[styles.flex, { backgroundColor: c.background }]}>
      <Stack.Screen options={{ title: name }} />
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.hero}>
          <Text variant="label" tone="link">
            {t(`guides.categories.${guide.category}`)}
          </Text>
          <Text variant="title" accessibilityRole="header" style={styles.h1}>
            {guide.titleAr}
          </Text>
          <Text variant="caption" tone="muted" tabular>
            {[
              t('guides.article.readTime', { count: minutes }),
              t('guides.article.updated', { date: formatDate(`${guide.updatedAt}T00:00:00Z`, locale) }),
            ].join(listSeparator())}
          </Text>
          {locale !== 'ar' ? (
            <Text variant="caption" tone="muted">
              {t('guides.hub.contentLanguage')}
            </Text>
          ) : null}
        </View>

        {quick ? <QuickGuide guide={guide} /> : null}

        {quick ? (
          <View style={styles.gap4}>
            <Text variant="subheading" accessibilityRole="header">
              {t('guides.article.quick.detailsTitle')}
            </Text>
            <Text variant="caption" tone="muted">
              {t('guides.article.quick.detailsNote')}
            </Text>
          </View>
        ) : null}
        <Paragraphs items={guide.summaryAr} muted />

        <SafetyCallout warnings={guide.safetyWarnings} />
        <StopBlock items={guide.stopConditions} />

        {/* The same «سجّل وأبلغ» sentence sits on most guides; the quick layer replaces it, a specific one stays. */}
        {genericOwner ? null : (
          <Block>
            <BlockTitle icon="people-outline">{t('guides.article.owner')}</BlockTitle>
            <Paragraphs items={guide.ownerActions} />
          </Block>
        )}
        {quick || !guide.symptoms.length ? null : (
          <Block>
            <BlockTitle icon="search-outline">{t('guides.article.symptoms')}</BlockTitle>
            <BulletList items={guide.symptoms} />
            <Text variant="caption" tone="muted">
              {t('guides.article.symptomsNote')}
            </Text>
          </Block>
        )}

        <View style={styles.section}>
          <BlockTitle icon="construct-outline">{foundational ? t('guides.article.detailTitle') : t('guides.article.techTitle')}</BlockTitle>
          <Text variant="caption" tone="muted">
            {foundational ? t('guides.article.detailNote') : t('guides.article.techNote')}
          </Text>
          <StepsList steps={guide.steps} />
        </View>

        {foundational ? null : <TechChecklist slug={guide.slug} />}

        <FaqList faq={guide.faq} />

        {guide.relatedPartCategories.length ? <RelatedParts terms={partSearchTerms(guide)} /> : null}

        {related.length ? (
          <View style={styles.section}>
            <BlockTitle>{t('guides.article.relatedTitle')}</BlockTitle>
            <Block padded={false}>
              {related.map((g, i) => (
                <GuideRow key={g.slug} guide={g} first={i === 0} />
              ))}
            </Block>
          </View>
        ) : null}

        <Block>
          <BlockTitle icon="information-circle-outline">{t('guides.article.correction')}</BlockTitle>
          <Paragraphs items={[guide.correctionAr]} muted />
        </Block>

        <SourcesList sources={guide.sources} />
      </ScrollView>

      <View style={[styles.footer, { backgroundColor: c.card, paddingBottom: 16 + insets.bottom }, elevation(2)]}>
        <Text variant="caption" tone="muted" center>
          {t('guides.article.ctaHint')}
        </Text>
        <Button label={t('guides.article.cta')} icon="construct-outline" variant="primary" fullWidth onPress={() => router.push(technicianRequestHref({ service: 'repair' }))} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { padding: 16, gap: 24, paddingBottom: 32 },
  hero: { gap: 12, paddingTop: 8 },
  h1: { fontSize: 24, lineHeight: 34 },
  gap4: { gap: 4 },
  section: { gap: 12 },
  footer: { paddingHorizontal: 16, paddingTop: 12, gap: 8 },
});
