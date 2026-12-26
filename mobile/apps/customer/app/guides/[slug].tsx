/** One guide: native twin of the web /guides/<slug> (packages/core/src/guides). */

import { Stack, useLocalSearchParams } from 'expo-router';
import { GuideArticleScreen, guideName, useI18n } from '@montra/core';
import { guideNav } from '../../src/features/services/guideNav';

export default function GuideRoute() {
  const { t } = useI18n();
  const { slug, tab } = useLocalSearchParams<{ slug?: string; tab?: string }>();
  return (
    <>
      <Stack.Screen options={{ title: guideName(slug) ?? t('common.guides.title') }} />
      <GuideArticleScreen slug={slug} tab={tab} nav={guideNav} />
    </>
  );
}
