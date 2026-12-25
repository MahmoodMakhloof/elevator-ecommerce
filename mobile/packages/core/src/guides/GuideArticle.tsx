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
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { formatDate } from '../format';
import { useI18n } from '../i18n/I18nProvider';
import { listSeparator } from '../i18n/list';
import { Button } from '../ui/Button';
import { EmptyState } from '../ui/EmptyState';
import { Text } from '../ui/Text';
import { elevation, useTheme } from '../ui/theme';
import { guideBySlug } from './content';
import type { MaintenanceGuide } from './content/types';
import { splitGuideTitle } from './content/hub';
import { partSearchTerms, readMinutes, slugFromParam } from './guideLinks';
import { GuideRow } from './GuideRow';
import { QuickGuide } from './QuickGuide';
import { hasGenericOwnerAction, quickOf } from './content/quick';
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
} from './ArticleParts';
import { GuideNavContext, useGuideNav, type GuideNav } from './nav';
import { VisitChecklist } from './TechParts';
import { VISIT_GUIDE_SLUG } from './content/tech';

/** The part or symptom a guide is about, for the screen's title. */
export function guideName(raw: string | string[] | undefined): string | null {
  const guide = guideBySlug(slugFromParam(raw));
  return guide ? splitGuideTitle(guide.titleAr)[0] : null;
}

export function GuideArticleScreen({ slug: raw, nav }: { slug?: string | string[]; nav: GuideNav }) {
  const slug = slugFromParam(raw);
  const guide = useMemo(() => (slug ? guideBySlug(slug) : undefined), [slug]);
  const { t } = useI18n();
  if (!guide)
    return (
      <EmptyState
        icon="book-outline"
        title={t('common.guides.article.notFoundTitle')}
        message={t('common.guides.article.notFoundText')}
        action={{ label: t('common.guides.article.backToHub'), onPress: nav.openHub }}
      />
    );
  return (
    <GuideNavContext.Provider value={nav}>
      <Article guide={guide} />
    </GuideNavContext.Provider>
  );
}

function Article({ guide }: { guide: MaintenanceGuide }) {
  const theme = useTheme();
  const c = theme.colors;
  const { t, locale } = useI18n();
  const foundational = guide.category === 'foundational';
  const related = (guide.relatedGuides ?? []).map((s) => guideBySlug(s)).filter((g): g is MaintenanceGuide => !!g);
  const minutes = readMinutes(guide);
  const insets = useSafeAreaInsets();
  const { hireTechnician } = useGuideNav();
  const quick = quickOf(guide.slug);
  const genericOwner = !!quick && hasGenericOwnerAction(guide.ownerActions);

  return (
    <View style={[styles.flex, { backgroundColor: c.background }]}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.hero}>
          <Text variant="label" tone="link">
            {t(`common.guides.categories.${guide.category}`)}
          </Text>
          <Text variant="title" accessibilityRole="header" style={styles.h1}>
            {guide.titleAr}
          </Text>
          <Text variant="caption" tone="muted" tabular>
            {[
              t('common.guides.article.readTime', { count: minutes }),
              t('common.guides.article.updated', { date: formatDate(`${guide.updatedAt}T00:00:00Z`, locale) }),
            ].join(listSeparator())}
          </Text>
          {locale !== 'ar' ? (
            <Text variant="caption" tone="muted">
              {t('common.guides.hub.contentLanguage')}
            </Text>
          ) : null}
        </View>

        {quick ? <QuickGuide guide={guide} /> : null}

        {guide.slug === VISIT_GUIDE_SLUG ? <VisitChecklist /> : null}

        {quick ? (
          <View style={styles.gap4}>
            <Text variant="subheading" accessibilityRole="header">
              {t('common.guides.article.quick.detailsTitle')}
            </Text>
            <Text variant="caption" tone="muted">
              {t('common.guides.article.quick.detailsNote')}
            </Text>
          </View>
        ) : null}
        <Paragraphs items={guide.summaryAr} muted />

        <SafetyCallout warnings={guide.safetyWarnings} />
        <StopBlock items={guide.stopConditions} />

        {/* The same «سجّل وأبلغ» sentence sits on most guides; the quick layer replaces it, a specific one stays. */}
        {genericOwner ? null : (
          <Block>
            <BlockTitle icon="people-outline">{t('common.guides.article.owner')}</BlockTitle>
            <Paragraphs items={guide.ownerActions} />
          </Block>
        )}
        {quick || !guide.symptoms.length ? null : (
          <Block>
            <BlockTitle icon="search-outline">{t('common.guides.article.symptoms')}</BlockTitle>
            <BulletList items={guide.symptoms} />
            <Text variant="caption" tone="muted">
              {t('common.guides.article.symptomsNote')}
            </Text>
          </Block>
        )}

        <View style={styles.section}>
          <BlockTitle icon="construct-outline">{foundational ? t('common.guides.article.detailTitle') : t('common.guides.article.techTitle')}</BlockTitle>
          <Text variant="caption" tone="muted">
            {foundational ? t('common.guides.article.detailNote') : t('common.guides.article.techNote')}
          </Text>
          <StepsList steps={guide.steps} />
        </View>

        {foundational ? null : <TechChecklist slug={guide.slug} />}

        <FaqList faq={guide.faq} />

        {guide.relatedPartCategories.length ? <RelatedParts terms={partSearchTerms(guide)} /> : null}

        {related.length ? (
          <View style={styles.section}>
            <BlockTitle>{t('common.guides.article.relatedTitle')}</BlockTitle>
            <Block padded={false}>
              {related.map((g, i) => (
                <GuideRow key={g.slug} guide={g} first={i === 0} />
              ))}
            </Block>
          </View>
        ) : null}

        <Block>
          <BlockTitle icon="information-circle-outline">{t('common.guides.article.correction')}</BlockTitle>
          <Paragraphs items={[guide.correctionAr]} muted />
        </Block>

        <SourcesList sources={guide.sources} />
      </ScrollView>

      {hireTechnician ? (
        <View style={[styles.footer, { backgroundColor: c.card, paddingBottom: 16 + insets.bottom }, elevation(2)]}>
          <Text variant="caption" tone="muted" center>
            {t('common.guides.article.ctaHint')}
          </Text>
          <Button label={t('common.guides.article.cta')} icon="construct-outline" variant="primary" fullWidth onPress={() => hireTechnician()} />
        </View>
      ) : null}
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
