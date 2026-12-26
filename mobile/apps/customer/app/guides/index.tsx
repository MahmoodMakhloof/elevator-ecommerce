/** «دليل الصيانة» hub: native twin of the web /guides (packages/core/src/guides, shared with the business app). */

import { Stack, useLocalSearchParams } from 'expo-router';
import { GuidesHubScreen, useI18n } from '@montra/core';
import { guideNav } from '../../src/features/services/guideNav';

export default function GuidesRoute() {
  const { t } = useI18n();
  const { way } = useLocalSearchParams<{ way?: string }>();
  return (
    <>
      {/* The guide has one bar of its own (HubBar): the lift and its parts get the room. */}
      <Stack.Screen options={{ title: t('common.guides.title'), headerShown: false }} />
      <GuidesHubScreen nav={guideNav} start={way} />
    </>
  );
}
