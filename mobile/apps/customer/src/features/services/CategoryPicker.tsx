/**
 * OWNER: agent "PROVIDERS". Admin-managed service categories (GET /service-categories),
 * grouped (elevator work, site works, engineering, logistics). Single choice
 * (a job, a directory filter with "all") or several (a provider's profile).
 */

import { ScrollView, StyleSheet, View } from 'react-native';
import { Chip, Loading, Text, localizedName, servicesApi, useApi, useI18n } from '@montra/core';

interface Props {
  countryCode: string | null;
  selected: string[];
  onToggle: (id: string) => void;
  /** Directory filter: an "all" chip (selected when nothing is). */
  allLabel?: string;
  onAll?: () => void;
  /** One horizontal row (filters) instead of wrapped groups (forms). */
  compact?: boolean;
}

export function CategoryPicker({ countryCode, selected, onToggle, allLabel, onAll, compact }: Props) {
  const { t, locale } = useI18n();
  const cats = useApi(() => servicesApi.categories(countryCode), [countryCode]);
  if (cats.loading && !cats.data) return <Loading />;
  const list = cats.data ?? [];
  if (compact) {
    return (
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.bleed} contentContainerStyle={styles.row}>
        {allLabel ? <Chip label={allLabel} selected={!selected.length} onPress={onAll} /> : null}
        {list.map((c) => (
          <Chip key={c.id} label={localizedName(c, locale)} selected={selected.includes(c.id)} onPress={() => onToggle(c.id)} />
        ))}
      </ScrollView>
    );
  }
  return (
    <View style={styles.gap}>
      {servicesApi.SERVICE_CATEGORY_GROUPS.map((g) => {
        const items = list.filter((c) => c.group === g);
        if (!items.length) return null;
        return (
          <View key={g} style={styles.gapSm}>
            <Text variant="caption" tone="muted">
              {t(`services.group.${g}`)}
            </Text>
            <View style={styles.wrap}>
              {items.map((c) => (
                <Chip key={c.id} label={localizedName(c, locale)} selected={selected.includes(c.id)} onPress={() => onToggle(c.id)} />
              ))}
            </View>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  // To the screen's edges (16 around the content), so the row reads as one that scrolls.
  bleed: { marginHorizontal: -16 },
  row: { gap: 8, paddingVertical: 2, paddingHorizontal: 16 },
  gap: { gap: 10 },
  gapSm: { gap: 6 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
