/** «دليل الصيانة» hub: native twin of the web /guides (packages/core/src/guides, shared with the customer app). */

import { Stack } from 'expo-router';
import { GuidesHubScreen, useI18n } from '@montra/core';
import { guideNav } from '../../src/features/shared/guideNav';

export default function GuidesRoute() {
  const { t } = useI18n();
  return (
    <>
      <Stack.Screen options={{ title: t('common.guides.title') }} />
      <GuidesHubScreen nav={guideNav} technician />
    </>
  );
}
