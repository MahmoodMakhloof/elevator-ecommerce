/**
 * «أكواد الأعطال» in the business app: a customer writes «الكود 16» and the trader reads what it means before
 * offering a part. The same screens as the customer app (packages/core/src/faults), without the request buttons.
 */

import { router, Stack, useLocalSearchParams } from 'expo-router';
import { FaultLibraryScreen, useI18n } from '@montra/core';

export default function FaultCodesRoute() {
  const { t } = useI18n();
  // `?q=`: opened from the maintenance guide's search with what was typed there.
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
