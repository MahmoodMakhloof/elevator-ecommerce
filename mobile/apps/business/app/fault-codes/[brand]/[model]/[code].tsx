/** One fault code in the business app (packages/core/src/faults). The maintenance guides open on the site: only the customer app has them. */

import { Linking } from 'react-native';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { config, FaultCodeScreen, useI18n } from '@montra/core';

export default function FaultCodeRoute() {
  const { t } = useI18n();
  const p = useLocalSearchParams<{ brand: string; model: string; code: string }>();
  return (
    <>
      <Stack.Screen options={{ title: t('common.faults.title') }} />
      <FaultCodeScreen
        key={p.code}
        brand={String(p.brand)}
        model={String(p.model)}
        code={String(p.code)}
        onOpen={(code) => router.replace({ pathname: '/fault-codes/[brand]/[model]/[code]', params: { brand: String(p.brand), model: String(p.model), code } })}
        onOpenGuide={(slug) => void Linking.openURL(`${config.webUrl}/guides/${encodeURIComponent(slug)}`).catch(() => undefined)}
      />
    </>
  );
}
