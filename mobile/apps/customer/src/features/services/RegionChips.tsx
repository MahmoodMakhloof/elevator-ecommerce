/** OWNER: agent "PROVIDERS". Horizontal region chips for one country ("all" optional). */

import { ScrollView, StyleSheet } from 'react-native';
import { Chip, localizedName, useI18n, useRegions } from '@montra/core';

interface Props {
  countryCode: string;
  value: string | null;
  onChange: (regionId: string | null) => void;
  /** Show an "all regions" chip (filters). */
  allowAll?: boolean;
}

export function RegionChips({ countryCode, value, onChange, allowAll }: Props) {
  const { t, locale } = useI18n();
  const regions = useRegions(countryCode);
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
      {allowAll ? <Chip label={t('services.directory.allRegions')} selected={!value} onPress={() => onChange(null)} /> : null}
      {(regions.data ?? []).map((r) => (
        <Chip key={r.id} label={localizedName(r, locale)} selected={value === r.id} onPress={() => onChange(r.id)} />
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({ row: { gap: 8, paddingVertical: 4 } });
