/**
 * A cabin order as five floors (FloorIndicator): التصميم · العربون · التصنيع ·
 * الشحن · الاستلام. Mapping from the real order fields (no invented state):
 *  - offer not accepted yet            → floor 1 (the factory reviews the design);
 *  - PENDING, deposit still due/in review → floor 2 (العربون);
 *  - PENDING with the deposit settled, CONFIRMED, PROCESSING → floor 3 (التصنيع);
 *  - SHIPPED                            → floor 4 (الشحن);
 *  - DELIVERED                          → all five floors done (5): the factory's
 *    job ends at delivery (owner decision 2026-12-06: installation is done by the
 *    customer's own technician or company, never by the factory or Montra).
 * Cancelled / failed orders show their banner instead (see the screen).
 */

import { StyleSheet, View } from 'react-native';
import { FloorIndicator, Text, useI18n, type cabinApi } from '@montra/core';
import { Surface } from '../business/dense/Surface';
import { space } from '../business/dense/tokens';

const DEPOSIT_DONE: readonly cabinApi.CabinDepositStatus[] = ['CONFIRMED', 'SETTLED', 'NOT_REQUIRED', 'WAIVED'];

export const CABIN_FLOORS = ['design', 'deposit', 'build', 'shipping', 'delivered'] as const;

/** 0-based current floor (5 = every floor done), or null when the order has no progress to show. */
export function cabinFloor(order: Pick<cabinApi.CabinOrder, 'status' | 'depositStatus'>, isOffer: boolean): number | null {
  if (isOffer) return 0;
  switch (order.status) {
    case 'PENDING':
      return DEPOSIT_DONE.includes(order.depositStatus) ? 2 : 1;
    case 'CONFIRMED':
    case 'PROCESSING':
      return 2;
    case 'SHIPPED':
      return 3;
    case 'DELIVERED':
      return CABIN_FLOORS.length;
    default:
      return null;
  }
}

export function OrderProgress({ order, isOffer = false }: { order: Pick<cabinApi.CabinOrder, 'status' | 'depositStatus'>; isOffer?: boolean }) {
  const { t } = useI18n();
  const floor = cabinFloor(order, isOffer);
  if (floor === null) return null;
  const steps = CABIN_FLOORS.map((k) => t(`factory.floors.${k}`));
  return (
    <Surface>
      <View style={styles.body}>
        <Text variant="small" tone="muted" style={styles.label}>
          {t('factory.detail.progress')}
        </Text>
        <FloorIndicator steps={steps} current={floor} digits="latin" />
      </View>
    </Surface>
  );
}

const styles = StyleSheet.create({
  body: { gap: space.s12 },
  label: { fontWeight: '600' },
});
