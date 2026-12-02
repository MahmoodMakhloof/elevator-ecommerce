/** Read-only chips summarising what was asked (brand, quantity, HP, speed, agent, installation, category). */

import { StyleSheet, View } from 'react-native';
import { Badge, useI18n, type PartRequestDetail } from '@montra/core';
import { categoryName } from './categories';

export function SpecsChips({ request }: { request: PartRequestDetail }) {
  const { t, locale } = useI18n();
  const s = request.specs ?? {};
  // Older requests may hold free text such as "1 m/s": add the unit only to bare numbers.
  const speed = s.speed ? (/^[0-9.]+$/.test(s.speed) ? t('market.detail.speed', { speed: s.speed }) : s.speed) : null;
  const items: Array<{ key: string; label: string; icon?: 'pricetag-outline' | 'shield-checkmark-outline' | 'construct-outline' | 'grid-outline' }> = [
    request.category ? { key: 'cat', label: categoryName(request.category, locale), icon: 'grid-outline' as const } : null,
    request.brand ? { key: 'brand', label: request.brand, icon: 'pricetag-outline' as const } : null,
    request.quantity > 1 ? { key: 'qty', label: t('market.detail.quantity', { count: request.quantity }) } : null,
    s.horsepower ? { key: 'hp', label: t('market.detail.horsepower', { hp: s.horsepower }) } : null,
    speed ? { key: 'speed', label: speed } : null,
    s.agentOnly ? { key: 'agent', label: t('market.new.agentOnly'), icon: 'shield-checkmark-outline' as const } : null,
    s.withInstallation ? { key: 'inst', label: t('market.new.withInstallation'), icon: 'construct-outline' as const } : null,
  ].filter((x): x is NonNullable<typeof x> => !!x);

  if (!items.length) return null;
  return (
    <View style={styles.row}>
      {items.map((i) => (
        <Badge key={i.key} label={i.label} icon={i.icon} tone="primary" />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
});
