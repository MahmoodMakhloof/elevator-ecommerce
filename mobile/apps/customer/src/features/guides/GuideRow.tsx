/**
 * One guide in a list: category icon on actionSoft, the part or symptom
 * (before the colon of the title) and what the guide answers in one line.
 * Rows sit inside one shadow-1 card, separated by dividers (no card in card).
 */

import { Pressable, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { Divider, Icon, Text, listSeparator, useTheme } from '@montra/core';
import type { MaintenanceGuide } from './content/types';
import { splitGuideTitle } from './content/hub';
import { CATEGORY_ICON, guideHref } from './guideLinks';

export function GuideRow({ guide, index, first }: { guide: MaintenanceGuide; index?: number; first?: boolean }) {
  const theme = useTheme();
  const c = theme.colors;
  const [name, angle] = splitGuideTitle(guide.titleAr);
  return (
    <>
      {first ? null : <Divider inset={68} />}
      <Pressable
        onPress={() => router.push(guideHref(guide.slug))}
        accessibilityRole="button"
        accessibilityLabel={angle ? `${name}${listSeparator()}${angle}` : name}
        style={({ pressed }) => [styles.row, { backgroundColor: pressed ? c.background : 'transparent' }]}
      >
        {index !== undefined ? (
          <View style={[styles.badge, { borderColor: c.border, borderWidth: 1, borderRadius: theme.radius.full }]}>
            <Text variant="label" tone="link" tabular>
              {String(index + 1)}
            </Text>
          </View>
        ) : (
          <View style={[styles.badge, { backgroundColor: c.actionSoft, borderRadius: theme.radius.md }]}>
            <Icon name={CATEGORY_ICON[guide.category]} size={20} color={c.actionText} />
          </View>
        )}
        <View style={styles.body}>
          <Text variant="bodyStrong" numberOfLines={1}>
            {name}
          </Text>
          {angle ? (
            <Text variant="caption" tone="muted" numberOfLines={1}>
              {angle}
            </Text>
          ) : null}
        </View>
        <Icon name="chevron-forward" size={20} color={c.iconFaint} flipRTL />
      </Pressable>
    </>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 64, paddingHorizontal: 16, paddingVertical: 12 },
  badge: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  body: { flex: 1, gap: 2 },
});
