/** One guide: the screen that fits what it teaches (GuideScreens.tsx). An unknown slug shows a not-found state. */
import { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { useI18n } from '../i18n/I18nProvider';
import { EmptyState } from '../ui/EmptyState';
import { useTheme } from '../ui/theme';
import { PartsProvider } from './BuyParts';
import { guideBySlug } from './content';
import { guideBuy, uniqueWants } from './content/buy';
import { SAFETY_LESSON, lessonOf } from './content/lessons';
import { SAFETY_GUIDE_SLUG, VISIT_GUIDE_SLUG } from './content/tech';
import { SYMPTOM_TREES } from './content/trees';
import { slugFromParam } from './guideLinks';
import { shortName } from './guideNames';
import { LessonScreen, PlainScreen, SafetyScreen, SymptomScreen, VisitScreen } from './GuideScreens';
import { GuideNavContext, type GuideNav } from './nav';

/** The part or symptom a guide is about, for the screen's title. */
export function guideName(raw: string | string[] | undefined): string | null {
  const slug = slugFromParam(raw);
  return guideBySlug(slug) ? shortName(slug) : null;
}

export function GuideArticleScreen({ slug: raw, tab, nav }: { slug?: string | string[]; /** The tab it opens on, when it has it. */ tab?: string; nav: GuideNav }) {
  const slug = slugFromParam(raw);
  const guide = useMemo(() => (slug ? guideBySlug(slug) : undefined), [slug]);
  const { t } = useI18n();
  const c = useTheme().colors;
  const lesson = lessonOf(slug);
  const tree = SYMPTOM_TREES[slug];
  /** Every part named in it: under its faults, at the end of its questions, and at its foot. */
  const wants = useMemo(() => {
    const faults = lesson?.faults ?? (slug === SAFETY_GUIDE_SLUG ? SAFETY_LESSON.faults : []);
    return uniqueWants([guideBuy(slug), ...faults.map((f) => f.buy), ...(tree?.ends ?? []).map((e) => e.buy)]);
  }, [slug, lesson, tree]);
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
      {/* A new guide in the same screen starts afresh. */}
      <PartsProvider key={slug} wants={wants} guide={shortName(slug)}>
        <View style={[styles.flex, { backgroundColor: c.background }]}>
          {lesson ? (
            <LessonScreen guide={guide} lesson={lesson} start={tab} />
          ) : tree ? (
            <SymptomScreen guide={guide} tree={tree} />
          ) : slug === SAFETY_GUIDE_SLUG ? (
            <SafetyScreen guide={guide} start={tab} />
          ) : slug === VISIT_GUIDE_SLUG ? (
            <VisitScreen guide={guide} />
          ) : (
            <PlainScreen guide={guide} />
          )}
        </View>
      </PartsProvider>
    </GuideNavContext.Provider>
  );
}

const styles = StyleSheet.create({ flex: { flex: 1 } });
