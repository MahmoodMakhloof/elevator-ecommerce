/**
 * One fault code: native twin of the web /fault-codes/<brand>/<model>/<code> (packages/core/src/faults).
 * «اطلب القطعة» opens the part request prefilled with the part, the board brand and a note naming the card
 * and code (same note as the web, frontend-client/lib/fault-codes/request.ts); everything stays editable there.
 */

import { View } from 'react-native';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { Button, FaultCodeScreen, useI18n, type FaultCodeDetail, type FaultPart } from '@montra/core';
import { guideNav } from '../../../../src/features/services/guideNav';
import { technicianRequestHref } from '../../../../src/features/services/technicianRequest';

export default function FaultCodeRoute() {
  const { t } = useI18n();
  const p = useLocalSearchParams<{ brand: string; model: string; code: string }>();

  const requestPart = (d: FaultCodeDetail, board: string, part: FaultPart | null) =>
    router.push({
      pathname: '/request/new',
      params: {
        from: 'fault',
        title: (part?.name ?? t('guides.faultCodes.partFor', { board })).slice(0, 200),
        brand: d.brand.name.slice(0, 100),
        ...(part?.categoryId ? { categoryId: part.categoryId } : {}),
        note: t('guides.faultCodes.requestNote', { board, code: d.code }).slice(0, 500),
      },
    });

  return (
    <>
      <Stack.Screen options={{ title: t('common.faults.title') }} />
      <FaultCodeScreen
        key={p.code}
        brand={String(p.brand)}
        model={String(p.model)}
        code={String(p.code)}
        onOpen={(code) => router.replace({ pathname: '/fault-codes/[brand]/[model]/[code]', params: { brand: String(p.brand), model: String(p.model), code } })}
        onOpenGuide={(slug, tab) => router.push({ pathname: '/guides/[slug]', params: { slug, ...(tab ? { tab } : {}) } })}
        shop={{ openItem: guideNav.openItem!, openShelf: guideNav.openShelf!, ask: requestPart }}
        actions={(d, board, first) => (
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Button label={t('guides.faultCodes.requestPart')} icon="cart-outline" style={{ flex: 1 }} onPress={() => requestPart(d, board, first)} />
            <Button label={t('guides.faultCodes.hireTech')} icon="construct-outline" variant="outline" style={{ flex: 1 }} onPress={() => router.push(technicianRequestHref({ service: 'repair' }))} />
          </View>
        )}
      />
    </>
  );
}
