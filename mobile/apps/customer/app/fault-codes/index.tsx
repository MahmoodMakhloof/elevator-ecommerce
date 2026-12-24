/**
 * «أكواد الأعطال»: native twin of the web /fault-codes. The display reader and the list are shared with the
 * business app (packages/core/src/faults), on the public API (reviewed codes only, backend/src/fault-codes).
 */

import { router, Stack, useLocalSearchParams } from 'expo-router';
import { FaultLibraryScreen, useI18n } from '@montra/core';

export default function FaultCodesRoute() {
  const { t } = useI18n();
  // `?q=`: opened from the parts search with what was typed there.
  const { q } = useLocalSearchParams<{ q?: string }>();
  return (
    <>
      <Stack.Screen options={{ title: t('common.faults.title') }} />
      <FaultLibraryScreen
        initialQuery={typeof q === 'string' ? q.slice(0, 60) : ''}
        onOpen={(x) => router.push({ pathname: '/fault-codes/[brand]/[model]/[code]', params: { brand: x.brand, model: x.model, code: x.code } })}
      />
    </>
  );
}
